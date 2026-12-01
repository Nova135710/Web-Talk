-- =====================================================================
-- WebTalk RLS pre-flight   (READ-ONLY: it only counts, it changes nothing)
-- Run in the SQL Editor of the NEW project BEFORE pushing the migrations.
--
-- What you want to see:
--   usernames outside 1-30 characters ........ 0
--   profiles with status NULL ................ 0
--   profiles by status ....................... true = <everyone you expect>
--                                              (false = deactivated; after the
--                                               hardening they can't message)
--   friends by status ........................ only accepted and pending
--
-- If the first two are not 0, send me the result before pushing: those users
-- would not be able to rename or deactivate themselves under the new rules.
-- =====================================================================
select 'usernames outside 1-30 characters (want 0)' as check,
       count(*)::text as result
  from public.profiles
 where char_length(btrim(username)) not between 1 and 30
union all
select 'profiles with status NULL (want 0)',
       count(*)::text
  from public.profiles
 where status is null
union all
select 'profiles by status (true = active)',
       coalesce(string_agg(s || ' = ' || n, ', ' order by s), 'none')
  from (select coalesce(status::text, 'NULL') as s, count(*) as n
          from public.profiles group by 1) x
union all
select 'friends by status (want only accepted / pending)',
       coalesce(string_agg(s || ' = ' || n, ', ' order by s), 'none')
  from (select coalesce(status, 'NULL') as s, count(*) as n
          from public.friends group by 1) x;
