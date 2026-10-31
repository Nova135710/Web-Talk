SET local check_function_bodies = off;

CREATE TABLE "public"."account deactivation requests" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "user_id"    uuid,
  "user_email" character varying,
  "message"    text,
  CONSTRAINT "account deletion requests_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."account deactivation requests"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."friends" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "user_id"    uuid,
  "friend_id"  uuid,
  "status"     character varying,
  CONSTRAINT "friends_no_self_check" CHECK ((user_id <> friend_id)),
  CONSTRAINT "friends_pkey" PRIMARY KEY (id),
  CONSTRAINT "friends_status_check"
    CHECK
    (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('accepted'::character varying)::text, ('rejected'::character varying)::text, ('blocked'::character
    varying)::text])))
);

ALTER TABLE "public"."friends"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."messages" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "sender_id"       uuid,
  "receiver_id"     uuid,
  "message"         text,
  "conversation_id" text,
  "file_path"       text,
  "type"            text,
  "file_name"       text,
  "storage_path"    text,
  CONSTRAINT "messages_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."messages"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."messages"
  REPLICA IDENTITY FULL;

CREATE TABLE "public"."profiles" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "email"      character varying        NOT NULL,
  "username"   character varying        NOT NULL,
  "status"     boolean,
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_username_key" UNIQUE (email)
);

ALTER TABLE "public"."profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."support" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "user_id"    uuid,
  "user_email" character varying,
  "message"    text,
  CONSTRAINT "support_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."support"
  ENABLE ROW LEVEL SECURITY;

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

CREATE UNIQUE INDEX friends_unique_active_pair ON public.friends USING btree (LEAST(user_id, friend_id), GREATEST(user_id, friend_id))
  WHERE ((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('accepted'::character varying)::text]));

CREATE UNIQUE INDEX friends_unique_pending_direction ON public.friends USING btree (user_id, friend_id)
  WHERE ((status)::text = 'pending'::text);

CREATE INDEX idx_messages_conversation_id ON public.messages USING btree (conversation_id);

CREATE POLICY "Insert Policy" ON "public"."account deactivation requests"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Delete Policy" ON "public"."friends"
  FOR DELETE
  TO "authenticated"
  USING (((auth.uid() = user_id) OR (auth.uid() = friend_id)));

CREATE POLICY "Insert Policy" ON "public"."friends"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Select Policy" ON "public"."friends"
  FOR SELECT
  TO "authenticated"
  USING (((auth.uid() = user_id) OR (auth.uid() = friend_id)));

CREATE POLICY "update policy" ON "public"."friends"
  FOR UPDATE
  TO "authenticated"
  USING (((auth.uid() = user_id) OR (auth.uid() = friend_id)))
  WITH CHECK (((auth.uid() = user_id) OR (auth.uid() = friend_id)));

CREATE POLICY "delete" ON "public"."messages"
  FOR DELETE
  TO "authenticated"
  USING ((auth.uid() = sender_id));

CREATE POLICY "insert" ON "public"."messages"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((auth.uid() = sender_id) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = messages.receiver_id) AND (profiles.status = true)))) AND (EXISTS ( SELECT 1
   FROM public.friends
  WHERE
    (((friends.status)::text = 'accepted'::text) AND (((friends.user_id = auth.uid()) AND (friends.friend_id = messages.receiver_id)) OR ((friends.friend_id = auth.uid()) AND
    (friends.user_id = messages.receiver_id))))))));

CREATE POLICY "select" ON "public"."messages"
  FOR SELECT
  TO "authenticated"
  USING (((auth.uid() = sender_id) OR (auth.uid() = receiver_id)));

CREATE POLICY "update" ON "public"."messages"
  FOR UPDATE
  TO "authenticated"
  USING ((auth.uid() = sender_id))
  WITH CHECK ((auth.uid() = sender_id));

CREATE POLICY "Insert Policy" ON "public"."profiles"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = id));

CREATE POLICY "Select Policy" ON "public"."profiles"
  FOR SELECT
  TO "authenticated"
  USING (true);

CREATE POLICY "Update Policy" ON "public"."profiles"
  FOR UPDATE
  TO "authenticated"
  USING ((auth.uid() = id))
  WITH CHECK ((auth.uid() = id));

CREATE POLICY "Insert Policy" ON "public"."support"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = user_id));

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

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."account deactivation requests" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."account deactivation requests" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."account deactivation requests" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."account deactivation requests" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."friends" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."friends" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."friends" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."friends" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."messages" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."messages" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."messages" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."messages" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."profiles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."support" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."support" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."support" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."support" TO "service_role";

