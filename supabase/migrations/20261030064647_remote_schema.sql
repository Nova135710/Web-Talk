SET local check_function_bodies = off;

DROP INDEX "public"."friends_unique_active_pair";

ALTER TABLE "public"."friends"
  DROP CONSTRAINT "friends_status_check";

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
  RETURNS event_trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog'
  AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

ALTER TABLE "public"."friends"
  ADD CONSTRAINT "friends_status_check"
    CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'blocked'::character varying])::text[])));

CREATE UNIQUE INDEX friends_unique_active_pair ON public.friends USING btree (LEAST(user_id, friend_id), GREATEST(user_id, friend_id))
  WHERE ((status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying])::text[]));

CREATE POLICY "owner can delete" ON "storage"."objects"
  FOR DELETE
  TO "authenticated"
  USING (((bucket_id = 'chat_files'::text) AND (OWNER = auth.uid())));

CREATE POLICY "owner can insert" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'chat_files'::text) AND (owner = auth.uid())));

CREATE POLICY "participant can view" ON "storage"."objects"
  FOR SELECT
  TO "authenticated"
  USING (((bucket_id = 'chat_files'::text) AND ((OWNER = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.messages m
  WHERE ((m.storage_path = objects.name) AND ((m.sender_id = auth.uid()) OR (m.receiver_id = auth.uid()))))))));

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."friends";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."messages";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."profiles";

