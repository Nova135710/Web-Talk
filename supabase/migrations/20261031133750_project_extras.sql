insert into storage.buckets (id, name, public)
values ('chat_files', 'chat_files', false)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    create event trigger ensure_rls on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.rls_auto_enable();
  end if;
exception when insufficient_privilege then
  raise notice 'Skipped event trigger ensure_rls (not permitted here).';
end $$;