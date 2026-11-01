-- =====================================================================
-- WebTalk RLS self-test        (READ-ONLY: it saves nothing)
--
-- HOW TO USE
--   1. Open the SQL Editor of the NEW project (check the address bar!).
--   2. New empty query tab, paste this WHOLE file, click Run.
--      If a "destructive operations" box appears, it is only because the
--      test text contains the words delete/update. Everything is undone
--      inside the same run. Click "Run this query".
--   3. The result is one table. Look at the "verdict" column.
--        PASS = the database did what we want
--        FAIL = a security hole (or a broken app feature) - tell Claude the row
--        SKIP = your data had no suitable rows for that check (fine)
--
-- WHAT IT DOES
--   It picks real users from your data (two accepted friends and one stranger),
--   then pretends to be each of them, one attempt at a time, exactly the way the
--   browser does (the "authenticated" role + their user id). Normal actions must
--   be "allowed", attacks must be "blocked". After every attempt the change is
--   rolled back, and the last row proves your row counts did not change.
--
-- Needs: at least one accepted friendship between two active users.
-- =====================================================================

drop table if exists pg_temp.rls_results;
create temp table rls_results (
  n       serial primary key,
  area    text,
  test    text,
  expect  text,
  got     text,
  verdict text
);

-- JWT claims for a user, the same shape the Supabase API sets
create or replace function pg_temp.claims(p_uid uuid) returns text
language sql as $fn$
  select json_build_object(
           'sub',   p_uid,
           'role',  'authenticated',
           'email', (select u.email from auth.users u where u.id = p_uid)
         )::text
$fn$;

-- Run a list of steps in one sub-transaction, report what the LAST step did,
-- and ALWAYS undo everything afterwards.
--   'ADMIN:<sql>'            setup step, runs with full rights
--   'AS <uuid>:<sql>'        runs as that logged-in user
--   'ANON:<sql>'             runs as a logged-out visitor
--   'COUNT ' before the last step: report how many rows the SELECT count(*) returns
create or replace function pg_temp.attempt(steps text[]) returns text
language plpgsql as $fn$
declare
  i        int;
  last_i   int := array_length(steps, 1);
  s        text;
  is_count boolean;
  uid      uuid;
  rc       bigint;
  cnt      bigint;
  outcome  text;
begin
  begin
    for i in 1 .. last_i loop
      s := steps[i];
      is_count := false;
      if s like 'COUNT %' then
        is_count := true;
        s := substr(s, 7);
      end if;

      if s like 'ADMIN:%' then
        reset role;
        s := substr(s, 7);
      elsif s like 'ANON:%' then
        reset role;
        perform set_config('request.jwt.claims', '', true);
        set local role anon;
        s := substr(s, 6);
      elsif s like 'AS %' then
        uid := substr(s, 4, 36)::uuid;
        reset role;
        perform set_config('request.jwt.claims', pg_temp.claims(uid), true);
        set local role authenticated;
        s := substr(s, 41);
      end if;

      if i < last_i then
        execute s;
      elsif is_count then
        execute s into cnt;
        outcome := cnt::text || ' rows';
      else
        execute s;
        get diagnostics rc = row_count;
        outcome := case when rc = 0 then 'no rows affected'
                        else 'allowed (' || rc || ' row)' end;
      end if;
    end loop;
    raise exception using message = '__undo__';
  exception when others then
    if sqlerrm <> '__undo__' then
      outcome := 'blocked: ' || left(sqlerrm, 90);
    end if;
  end;
  reset role;
  return outcome;
end
$fn$;

create or replace function pg_temp.rec(p_area text, p_test text, p_expect text, p_got text)
returns void language plpgsql as $fn$
begin
  insert into pg_temp.rls_results (area, test, expect, got, verdict)
  values (p_area, p_test, p_expect, p_got,
    case
      when p_got like 'SKIP%'                                              then 'SKIP'
      when p_expect = 'allowed'   and p_got like 'allowed%'                then 'PASS'
      when p_expect = 'blocked'   and (p_got like 'blocked%'
                                    or p_got like 'no rows%')              then 'PASS'
      when p_expect = 'some rows' and p_got <> '0 rows'                    then 'PASS'
      when p_expect = p_got                                                then 'PASS'
      else 'FAIL'
    end);
end
$fn$;

do $test$
declare
  uid_a   uuid;  -- user 1 of an accepted friendship
  uid_b   uuid;  -- user 2 of that friendship
  uid_c   uuid;  -- a stranger to both (may be missing)
  mail_a  text;
  file_a  text;  -- a file uploaded by A
  file_b  text;  -- a file uploaded by B
  conv    text;  -- conversation id of A and B
  conv_ac text;  -- conversation id of A and C
  ua      text;
  ub      text;
  uc      text;
  before_counts text;
  after_counts  text;
begin
  before_counts := concat_ws(',',
    (select count(*) from public.friends),
    (select count(*) from public.messages),
    (select count(*) from public.profiles),
    (select count(*) from public.support),
    (select count(*) from public."account deactivation requests"),
    (select count(*) from storage.objects));

  select f.user_id, f.friend_id
    into uid_a, uid_b
    from public.friends f
    join public.profiles pa on pa.id = f.user_id   and pa.status = true
    join public.profiles pb on pb.id = f.friend_id and pb.status = true
   where f.status = 'accepted'
   order by f.created_at, f.id
   limit 1;

  if uid_a is null then
    raise exception 'Need at least one accepted friendship between two active users to run this test';
  end if;

  select p.id into uid_c
    from public.profiles p
   where p.status = true
     and p.id not in (uid_a, uid_b)
     and not exists (select 1 from public.friends f
                      where (f.user_id in (uid_a, uid_b) and f.friend_id = p.id)
                         or (f.friend_id in (uid_a, uid_b) and f.user_id = p.id))
   order by p.created_at, p.id
   limit 1;

  select u.email into mail_a from auth.users u where u.id = uid_a;
  select o.name into file_a from storage.objects o where o.bucket_id = 'chat_files' and o.owner = uid_a order by o.created_at, o.name limit 1;
  select o.name into file_b from storage.objects o where o.bucket_id = 'chat_files' and o.owner = uid_b order by o.created_at, o.name limit 1;

  conv := least(uid_a::text collate "C", uid_b::text collate "C") || '_' || greatest(uid_a::text collate "C", uid_b::text collate "C");
  if uid_c is not null then
    conv_ac := least(uid_a::text collate "C", uid_c::text collate "C") || '_' || greatest(uid_a::text collate "C", uid_c::text collate "C");
  end if;

  ua := 'AS ' || uid_a || ':';
  ub := 'AS ' || uid_b || ':';
  uc := 'AS ' || coalesce(uid_c::text, '00000000-0000-0000-0000-000000000000') || ':';

  ---------------------------------------------------------------- friends
  perform pg_temp.rec('friends', 'send a friend request to a stranger', 'allowed',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      ua || format('insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'create a friendship that is already ACCEPTED', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      ua || format('insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'accepted')
    ]) end);

  perform pg_temp.rec('friends', 'send a request in someone else''s name', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      ua || format('insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_b, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'send a request to a user that does not exist', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.friends (user_id, friend_id, status) values (%L, gen_random_uuid(), %L)', uid_a, 'pending')
    ]));

  perform pg_temp.rec('friends', 'send a request to a deactivated user', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:update public.profiles set status = false where id = %L', uid_c),
      ua || format('insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'SENDER accepts their own request', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      ua || format('update public.friends set status = %L where user_id = %L and friend_id = %L', 'accepted', uid_a, uid_c)
    ]) end);

  perform pg_temp.rec('friends', 'RECEIVER accepts a pending request (normal use)', 'allowed',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      uc || format('update public.friends set status = %L where user_id = %L and friend_id = %L and status = %L', 'accepted', uid_a, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'receiver rewrites who the friendship is between', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      uc || format('update public.friends set user_id = %L where user_id = %L and friend_id = %L', uid_b, uid_a, uid_c)
    ]) end);

  perform pg_temp.rec('friends', 'receiver sets any other status (blocked)', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      uc || format('update public.friends set status = %L where user_id = %L and friend_id = %L', 'blocked', uid_a, uid_c)
    ]) end);

  perform pg_temp.rec('friends', 'edit an already accepted friendship', 'blocked',
    pg_temp.attempt(array[
      ua || format('update public.friends set status = %L where user_id = %L and friend_id = %L', 'pending', uid_a, uid_b)
    ]));

  perform pg_temp.rec('friends', 'sender cancels own pending request (normal use)', 'allowed',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      ua || format('delete from public.friends where user_id = %L and friend_id = %L and status = %L', uid_a, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'receiver declines a pending request (normal use)', 'allowed',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.friends (user_id, friend_id, status) values (%L, %L, %L)', uid_a, uid_c, 'pending'),
      uc || format('delete from public.friends where user_id = %L and friend_id = %L and status = %L', uid_a, uid_c, 'pending')
    ]) end);

  perform pg_temp.rec('friends', 'unfriend an accepted friend (normal use)', 'allowed',
    pg_temp.attempt(array[
      ub || format('delete from public.friends where user_id = %L and friend_id = %L and status = %L', uid_a, uid_b, 'accepted')
    ]));

  perform pg_temp.rec('friends', 'stranger deletes two other people''s friendship', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      uc || format('delete from public.friends where user_id = %L and friend_id = %L', uid_a, uid_b)
    ]) end);

  perform pg_temp.rec('friends', 'stranger can SEE two other people''s friendship', '0 rows',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      'COUNT ' || uc || format('select count(*) from public.friends where user_id = %L and friend_id = %L', uid_a, uid_b)
    ]) end);

  ---------------------------------------------------------------- messages
  perform pg_temp.rec('messages', 'text message to an accepted friend (normal use)', 'allowed',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'text message to someone who is NOT a friend', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_c, 'hello', conv_ac, 'text')
    ]) end);

  perform pg_temp.rec('messages', 'message filed under another chat''s conversation_id', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', 'some_other_chat', 'text')
    ]));

  perform pg_temp.rec('messages', 'message sent in someone else''s name', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_b, uid_a, 'hello', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'text longer than 4000 characters', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, repeat(%L, 4001), %L, %L)', uid_a, uid_b, 'x', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'empty text', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, '   ', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'made-up message type', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'script')
    ]));

  perform pg_temp.rec('messages', 'fills the unused file_path column', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type, file_path) values (%L, %L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'text', 'https://evil.example/x')
    ]));

  perform pg_temp.rec('messages', 'file message using MY OWN uploaded file (normal use)', 'allowed',
    case when file_a is null then 'SKIP (user A has no uploaded file)' else pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, conversation_id, type, file_name, storage_path) values (%L, %L, %L, %L, %L, %L)', uid_a, uid_b, conv, 'image', 'mine.png', file_a)
    ]) end);

  perform pg_temp.rec('messages', 'file message using SOMEONE ELSE''S file', 'blocked',
    case when file_b is null then 'SKIP (user B has no uploaded file)' else pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, conversation_id, type, file_name, storage_path) values (%L, %L, %L, %L, %L, %L)', uid_a, uid_b, conv, 'image', 'stolen.png', file_b)
    ]) end);

  perform pg_temp.rec('messages', 'file message pointing at a file that does not exist', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, conversation_id, type, file_name, storage_path) values (%L, %L, %L, %L, %L, %L)', uid_a, uid_b, conv, 'image', 'ghost.png', 'uploads/does-not-exist.png')
    ]));

  perform pg_temp.rec('messages', 'text message that smuggles in a storage_path', 'blocked',
    case when file_b is null then 'SKIP (user B has no uploaded file)' else pg_temp.attempt(array[
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type, storage_path) values (%L, %L, %L, %L, %L, %L)', uid_a, uid_b, 'hi', conv, 'text', file_b)
    ]) end);

  perform pg_temp.rec('messages', 'deactivated user sends a message', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:update public.profiles set status = false where id = %L', uid_a),
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'message to a deactivated user', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:update public.profiles set status = false where id = %L', uid_b),
      ua || format('insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'text')
    ]));

  perform pg_temp.rec('messages', 'edit the text of a message I sent', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'original', conv, 'text'),
      ua || format('update public.messages set message = %L where sender_id = %L and receiver_id = %L', 'edited', uid_a, uid_b)
    ]));

  perform pg_temp.rec('messages', 'redirect a sent message to another receiver', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'original', conv, 'text'),
      ua || format('update public.messages set receiver_id = %L where sender_id = %L and receiver_id = %L', uid_c, uid_a, uid_b)
    ]) end);

  perform pg_temp.rec('messages', 'delete a message I sent (normal use)', 'allowed',
    pg_temp.attempt(array[
      format('ADMIN:insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'to delete', conv, 'text'),
      ua || format('delete from public.messages where sender_id = %L and receiver_id = %L and message = %L', uid_a, uid_b, 'to delete')
    ]));

  perform pg_temp.rec('messages', 'delete a message my friend sent me', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_b, uid_a, 'from b', conv, 'text'),
      ua || format('delete from public.messages where sender_id = %L and receiver_id = %L and message = %L', uid_b, uid_a, 'from b')
    ]));

  perform pg_temp.rec('messages', 'stranger can READ the chat of two other users', '0 rows',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      'COUNT ' || uc || format('select count(*) from public.messages where conversation_id = %L', conv)
    ]) end);

  ---------------------------------------------------------------- files (storage)
  perform pg_temp.rec('files', 'stranger can OPEN a private file of user A', '0 rows',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      'COUNT ' || uc || format($q$select count(*) from storage.objects o
                                   where o.bucket_id = 'chat_files' and o.owner = %L
                                     and not exists (select 1 from public.messages m
                                                      where m.storage_path = o.name
                                                        and (m.sender_id = %L or m.receiver_id = %L))$q$, uid_a, uid_c, uid_c)
    ]) end);

  perform pg_temp.rec('files', 'friend can still OPEN a file I sent them (normal use)', 'some rows',
    case when not exists (select 1 from storage.objects o join public.messages m on m.storage_path = o.name
                           where o.bucket_id = 'chat_files' and o.owner = uid_a and m.receiver_id = uid_b)
         then 'SKIP (no file from A to B in your data)' else pg_temp.attempt(array[
      'COUNT ' || ub || format($q$select count(*) from storage.objects o
                                   where o.bucket_id = 'chat_files' and o.owner = %L
                                     and exists (select 1 from public.messages m where m.storage_path = o.name and m.receiver_id = %L)$q$, uid_a, uid_b)
    ]) end);

  ---------------------------------------------------------------- profiles
  perform pg_temp.rec('profiles', 'change my own username (normal use)', 'allowed',
    pg_temp.attempt(array[
      ua || format('update public.profiles set username = %L where id = %L', 'new_name', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'username empty', 'blocked',
    pg_temp.attempt(array[
      ua || format('update public.profiles set username = %L where id = %L', '   ', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'username longer than 30 characters', 'blocked',
    pg_temp.attempt(array[
      ua || format('update public.profiles set username = repeat(%L, 31) where id = %L', 'x', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'change SOMEONE ELSE''S username', 'blocked',
    pg_temp.attempt(array[
      ua || format('update public.profiles set username = %L where id = %L', 'hacked', uid_b)
    ]));

  perform pg_temp.rec('profiles', 'change my own email', 'blocked',
    pg_temp.attempt(array[
      ua || format('update public.profiles set email = %L where id = %L', 'someone-else@example.com', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'deactivate my own account (normal use)', 'allowed',
    pg_temp.attempt(array[
      ua || format('update public.profiles set status = false where id = %L', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'deactivated user REACTIVATES themselves', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:update public.profiles set status = false where id = %L', uid_a),
      ua || format('update public.profiles set status = true where id = %L', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'deactivated user renames themselves', 'blocked',
    pg_temp.attempt(array[
      format('ADMIN:update public.profiles set status = false where id = %L', uid_a),
      ua || format('update public.profiles set username = %L where id = %L', 'still_here', uid_a)
    ]));

  perform pg_temp.rec('profiles', 'create a profile for a made-up user id', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.profiles (id, email, username, status) values (gen_random_uuid(), %L, %L, true)', 'fake@example.com', 'fake')
    ]));

  perform pg_temp.rec('profiles', 'create my own profile on first login (normal use)', 'allowed',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:delete from public.profiles where id = %L', uid_c),
      uc || format('insert into public.profiles (id, email, username, status) values (%L, (select auth.jwt() ->> %L), %L, true)', uid_c, 'email', 'newbie')
    ]) end);

  perform pg_temp.rec('profiles', 'create my profile with someone else''s email', 'blocked',
    case when uid_c is null then 'SKIP (no stranger user found)' else pg_temp.attempt(array[
      format('ADMIN:delete from public.profiles where id = %L', uid_c),
      uc || format('insert into public.profiles (id, email, username, status) values (%L, %L, %L, true)', uid_c, 'someone-else@example.com', 'newbie')
    ]) end);

  perform pg_temp.rec('profiles', 'other users can still see my username (needed by the app)', '1 rows',
    pg_temp.attempt(array[
      'COUNT ' || ub || format('select count(*) from public.profiles where id = %L', uid_a)
    ]));

  ---------------------------------------------------------------- support + deactivation forms
  perform pg_temp.rec('forms', 'send a support message (normal use)', 'allowed',
    pg_temp.attempt(array[
      ua || format('insert into public.support (user_id, user_email, message) values (%L, %L, %L)', uid_a, mail_a, 'help me please')
    ]));

  perform pg_temp.rec('forms', 'support message in someone else''s name', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.support (user_id, user_email, message) values (%L, %L, %L)', uid_b, mail_a, 'help me please')
    ]));

  perform pg_temp.rec('forms', 'support message with a forged email', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.support (user_id, user_email, message) values (%L, %L, %L)', uid_a, 'ceo@bank.example', 'help me please')
    ]));

  perform pg_temp.rec('forms', 'support message over 2000 characters', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public.support (user_id, user_email, message) values (%L, %L, repeat(%L, 2001))', uid_a, mail_a, 'x')
    ]));

  perform pg_temp.rec('forms', 'deactivation request (normal use)', 'allowed',
    pg_temp.attempt(array[
      ua || format('insert into public."account deactivation requests" (user_id, user_email, message) values (%L, %L, %L)', uid_a, mail_a, 'leaving for now')
    ]));

  perform pg_temp.rec('forms', 'deactivation request with a forged email', 'blocked',
    pg_temp.attempt(array[
      ua || format('insert into public."account deactivation requests" (user_id, user_email, message) values (%L, %L, %L)', uid_a, 'ceo@bank.example', 'leaving for now')
    ]));

  perform pg_temp.rec('forms', 'a user reads the support table', '0 rows',
    pg_temp.attempt(array[
      'COUNT ' || ua || 'select count(*) from public.support'
    ]));

  ---------------------------------------------------------------- logged-out visitors
  perform pg_temp.rec('logged out', 'read profiles', '0 rows',
    pg_temp.attempt(array['COUNT ANON:select count(*) from public.profiles']));
  perform pg_temp.rec('logged out', 'read friends', '0 rows',
    pg_temp.attempt(array['COUNT ANON:select count(*) from public.friends']));
  perform pg_temp.rec('logged out', 'read messages', '0 rows',
    pg_temp.attempt(array['COUNT ANON:select count(*) from public.messages']));
  perform pg_temp.rec('logged out', 'write a message', 'blocked',
    pg_temp.attempt(array[
      format('ANON:insert into public.messages (sender_id, receiver_id, message, conversation_id, type) values (%L, %L, %L, %L, %L)', uid_a, uid_b, 'hello', conv, 'text')
    ]));

  ---------------------------------------------------------------- proof nothing was saved
  after_counts := concat_ws(',',
    (select count(*) from public.friends),
    (select count(*) from public.messages),
    (select count(*) from public.profiles),
    (select count(*) from public.support),
    (select count(*) from public."account deactivation requests"),
    (select count(*) from storage.objects));
  perform pg_temp.rec('safety', 'this test saved nothing (row counts before = after)', before_counts, after_counts);
end
$test$;

select 0 as n, 'SUMMARY' as area,
       count(*) filter (where verdict = 'FAIL') || ' FAIL  /  '
         || count(*) filter (where verdict = 'PASS') || ' PASS  /  '
         || count(*) filter (where verdict = 'SKIP') || ' SKIP' as test,
       '' as expect, '' as got,
       case when count(*) filter (where verdict = 'FAIL') = 0 then 'ALL GOOD' else 'LOOK AT THE FAIL ROWS' end as verdict
  from pg_temp.rls_results
union all
select n, area, test, expect, got, verdict from pg_temp.rls_results
order by n;
