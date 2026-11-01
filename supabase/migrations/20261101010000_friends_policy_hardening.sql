-- =====================================================================
-- friends: tighten who can create and who can change a friendship
--
-- BEFORE
--   * any logged-in user could INSERT a friendship that is already 'accepted'
--     with anyone (then message them, skipping the request step)
--   * a friendship could be UPDATED on any column by either side, so the sender
--     of a request could accept their own request, or rewrite who it is between
--
-- AFTER (matches exactly what appState.js does)
--   insert : only as yourself, only status 'pending', only between two active users
--   update : only the RECEIVER (friend_id), only 'pending' -> 'accepted',
--            and only the status column can be changed
--   delete : unchanged (either side: cancel, decline, unfriend)
--   select : unchanged (either side can see the row)
-- =====================================================================

alter policy "Insert Policy" on public.friends
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and exists (select 1 from public.profiles p where p.id = auth.uid()          and p.status = true)
    and exists (select 1 from public.profiles p where p.id = friends.friend_id   and p.status = true)
  );

alter policy "update policy" on public.friends
  using      (auth.uid() = friend_id and status = 'pending')
  with check (auth.uid() = friend_id and status = 'accepted');

-- Column-level permission: even a policy mistake can never let a user rewrite
-- user_id / friend_id / created_at. Only "status" stays updatable.
revoke update on public.friends from anon, authenticated;
grant  update (status) on public.friends to authenticated;
