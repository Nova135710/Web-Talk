-- =====================================================================
-- profiles + support + account deactivation requests
--
-- BEFORE
--   * a user could update ANY column of their own profile, including
--     status: false -> true, so "email me to reactivate" could be skipped,
--     and including email, which should always match the login email
--   * a deactivated user could keep renaming themselves
--   * support / deactivation forms trusted user_email from the browser, so a
--     ticket could claim to come from someone else, and had no length limit
--
-- AFTER (matches exactly what settings.js and createProfile.js do)
--   profiles insert : only your own row, email = your login email, status true,
--                     username 1..30 characters
--   profiles update : only while ACTIVE (a deactivated account is frozen until
--                     you reactivate it by hand), only username and status can
--                     be changed, username 1..30 characters
--   profiles select : unchanged (everyone logged in can see every profile)
--   support / deactivation insert : user_id and user_email must be yours,
--                     message 3..2000 characters
-- =====================================================================

alter policy "Insert Policy" on public.profiles
  with check (
    auth.uid() = id
    and status = true
    and lower(email) = lower(auth.jwt() ->> 'email')
    and char_length(btrim(username)) between 1 and 30
  );

alter policy "Update Policy" on public.profiles
  using      (auth.uid() = id and status is true)
  with check (auth.uid() = id
              and status is not null
              and char_length(btrim(username)) between 1 and 30);

-- Only username and status are editable from the browser.
revoke update on public.profiles from anon, authenticated;
grant  update (username, status) on public.profiles to authenticated;

alter policy "Insert Policy" on public.support
  with check (
    auth.uid() = user_id
    and lower(user_email) = lower(auth.jwt() ->> 'email')
    and char_length(btrim(message)) between 3 and 2000
  );

alter policy "Insert Policy" on public."account deactivation requests"
  with check (
    auth.uid() = user_id
    and lower(user_email) = lower(auth.jwt() ->> 'email')
    and char_length(btrim(message)) between 3 and 2000
  );
