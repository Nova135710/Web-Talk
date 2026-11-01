-- =====================================================================
-- EMERGENCY UNDO for the three hardening migrations.
-- Puts every policy and permission back exactly as it was in your baseline.
-- Run it in the SQL Editor of the NEW project only if something in the app
-- breaks and you need it working again right now. Then tell Claude what failed.
-- (Afterwards run:  npx supabase db pull --linked --schema public,storage
--  so the undo is written into your migrations folder too.)
-- =====================================================================

-- friends
alter policy "Insert Policy" on public.friends
  with check (auth.uid() = user_id);
alter policy "update policy" on public.friends
  using      ((auth.uid() = user_id) or (auth.uid() = friend_id))
  with check ((auth.uid() = user_id) or (auth.uid() = friend_id));
revoke update (status) on public.friends from authenticated;
grant  update on public.friends to anon, authenticated;

-- messages
alter policy "insert" on public.messages
  with check (
    (auth.uid() = sender_id)
    and exists (select 1 from public.profiles
                 where profiles.id = messages.receiver_id and profiles.status = true)
    and exists (select 1 from public.friends
                 where friends.status::text = 'accepted'
                   and ((friends.user_id = auth.uid() and friends.friend_id = messages.receiver_id)
                     or (friends.friend_id = auth.uid() and friends.user_id = messages.receiver_id)))
  );
drop policy if exists "update" on public.messages;
create policy "update" on public.messages
  for update to authenticated
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id);

-- profiles
alter policy "Insert Policy" on public.profiles
  with check (auth.uid() = id);
alter policy "Update Policy" on public.profiles
  using (auth.uid() = id)
  with check (auth.uid() = id);
revoke update (username, status) on public.profiles from authenticated;
grant  update on public.profiles to anon, authenticated;

-- support + deactivation requests
alter policy "Insert Policy" on public.support
  with check (auth.uid() = user_id);
alter policy "Insert Policy" on public."account deactivation requests"
  with check (auth.uid() = user_id);
