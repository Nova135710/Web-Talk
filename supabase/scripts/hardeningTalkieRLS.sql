begin;

alter table public.talkie_messages enable row level security;

-- Remove existing/default client privileges, then grant only required actions.
revoke all on table public.talkie_messages from public, anon, authenticated;
grant select, insert, delete on table public.talkie_messages to authenticated;

-- The server may need to read history and insert assistant replies.
-- Keep its secret/service key strictly server-side.
grant select, insert on table public.talkie_messages to service_role;

drop policy if exists "talkie_select_own" on public.talkie_messages;
create policy "talkie_select_own"
on public.talkie_messages
for select
to authenticated
using ((select auth.uid()) = user_id);

-- Browser clients may submit user messages, but may not impersonate Talkie.
drop policy if exists "talkie_insert_own_user_message" on public.talkie_messages;
create policy "talkie_insert_own_user_message"
on public.talkie_messages
for insert
to authenticated
with check (
    (select auth.uid()) = user_id
    and role = 'user'
);

-- Used by Reset Chat. Users can delete only their own rows.
drop policy if exists "talkie_delete_own" on public.talkie_messages;
create policy "talkie_delete_own"
on public.talkie_messages
for delete
to authenticated
using ((select auth.uid()) = user_id);

commit;