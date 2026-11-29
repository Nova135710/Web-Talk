


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."ping_keepalive"() RETURNS timestamp with time zone
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  new_ts timestamptz;
BEGIN
  UPDATE public.keepalive
  SET pinged_at = now()
  WHERE id = 1
  RETURNING pinged_at INTO new_ts;

  IF NOT FOUND THEN
    INSERT INTO public.keepalive (id, pinged_at)
    VALUES (1, now())
    RETURNING pinged_at INTO new_ts;
  END IF;

  RETURN new_ts;
END;
$$;


ALTER FUNCTION "public"."ping_keepalive"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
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
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."account deactivation requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "user_id" "uuid",
    "user_email" character varying,
    "message" "text"
);


ALTER TABLE "public"."account deactivation requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."friends" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "user_id" "uuid",
    "friend_id" "uuid",
    "status" character varying,
    CONSTRAINT "friends_no_self_check" CHECK (("user_id" <> "friend_id")),
    CONSTRAINT "friends_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('accepted'::character varying)::"text", ('rejected'::character varying)::"text", ('blocked'::character varying)::"text"])))
);


ALTER TABLE "public"."friends" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."keepalive" (
    "id" integer NOT NULL,
    "pinged_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."keepalive" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sender_id" "uuid",
    "receiver_id" "uuid",
    "message" "text",
    "conversation_id" "text",
    "type" "text",
    "file_name" "text",
    "storage_path" "text"
);

ALTER TABLE ONLY "public"."messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email" character varying NOT NULL,
    "username" character varying NOT NULL,
    "status" boolean
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."support" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "user_id" "uuid",
    "user_email" character varying,
    "message" "text"
);


ALTER TABLE "public"."support" OWNER TO "postgres";


ALTER TABLE ONLY "public"."account deactivation requests"
    ADD CONSTRAINT "account deletion requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."friends"
    ADD CONSTRAINT "friends_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."keepalive"
    ADD CONSTRAINT "keepalive_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."support"
    ADD CONSTRAINT "support_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "friends_unique_active_pair" ON "public"."friends" USING "btree" (LEAST("user_id", "friend_id"), GREATEST("user_id", "friend_id")) WHERE (("status")::"text" = ANY (ARRAY[('pending'::character varying)::"text", ('accepted'::character varying)::"text"]));



CREATE UNIQUE INDEX "friends_unique_pending_direction" ON "public"."friends" USING "btree" ("user_id", "friend_id") WHERE (("status")::"text" = 'pending'::"text");



CREATE INDEX "idx_messages_conversation_id" ON "public"."messages" USING "btree" ("conversation_id");



CREATE POLICY "Delete Policy" ON "public"."friends" FOR DELETE TO "authenticated" USING ((("auth"."uid"() = "user_id") OR ("auth"."uid"() = "friend_id")));



CREATE POLICY "Insert Policy" ON "public"."account deactivation requests" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_id") AND ("lower"(("user_email")::"text") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) AND (("char_length"("btrim"("message")) >= 3) AND ("char_length"("btrim"("message")) <= 2000))));



CREATE POLICY "Insert Policy" ON "public"."friends" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_id") AND (("status")::"text" = 'pending'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE (("p"."id" = "auth"."uid"()) AND ("p"."status" = true)))) AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE (("p"."id" = "friends"."friend_id") AND ("p"."status" = true))))));



CREATE POLICY "Insert Policy" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "id") AND ("status" = true) AND ("lower"(("email")::"text") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) AND (("char_length"("btrim"(("username")::"text")) >= 1) AND ("char_length"("btrim"(("username")::"text")) <= 30))));



CREATE POLICY "Insert Policy" ON "public"."support" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_id") AND ("lower"(("user_email")::"text") = "lower"(("auth"."jwt"() ->> 'email'::"text"))) AND (("char_length"("btrim"("message")) >= 3) AND ("char_length"("btrim"("message")) <= 2000))));



CREATE POLICY "Select Policy" ON "public"."friends" FOR SELECT TO "authenticated" USING ((("auth"."uid"() = "user_id") OR ("auth"."uid"() = "friend_id")));



CREATE POLICY "Select Policy" ON "public"."profiles" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Update Policy" ON "public"."profiles" FOR UPDATE TO "authenticated" USING ((("auth"."uid"() = "id") AND ("status" IS TRUE))) WITH CHECK ((("auth"."uid"() = "id") AND ("status" IS NOT NULL) AND (("char_length"("btrim"(("username")::"text")) >= 1) AND ("char_length"("btrim"(("username")::"text")) <= 30))));



ALTER TABLE "public"."account deactivation requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "anon can read keepalive" ON "public"."keepalive" FOR SELECT TO "anon" USING (true);



CREATE POLICY "delete" ON "public"."messages" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "sender_id"));



ALTER TABLE "public"."friends" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "insert" ON "public"."messages" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "sender_id") AND ("conversation_id" = ((LEAST((("sender_id")::"text" COLLATE "C"), (("receiver_id")::"text" COLLATE "C")) || '_'::"text") || GREATEST((("sender_id")::"text" COLLATE "C"), (("receiver_id")::"text" COLLATE "C")))) AND true AND ((("type" = 'text'::"text") AND ("storage_path" IS NULL) AND ("file_name" IS NULL) AND (NULLIF("btrim"("message"), ''::"text") IS NOT NULL) AND ("char_length"("message") <= 4000)) OR (("type" = ANY (ARRAY['image'::"text", 'video'::"text", 'audio'::"text", 'file'::"text"])) AND ("message" IS NULL) AND ("file_name" IS NOT NULL) AND ("char_length"("file_name") <= 255) AND ("storage_path" IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM "storage"."objects" "o"
  WHERE (("o"."bucket_id" = 'chat_files'::"text") AND ("o"."name" = "messages"."storage_path") AND ("o"."owner" = "auth"."uid"())))))) AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE (("p"."id" = "auth"."uid"()) AND ("p"."status" = true)))) AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE (("p"."id" = "messages"."receiver_id") AND ("p"."status" = true)))) AND (EXISTS ( SELECT 1
   FROM "public"."friends" "f"
  WHERE ((("f"."status")::"text" = 'accepted'::"text") AND ((("f"."user_id" = "auth"."uid"()) AND ("f"."friend_id" = "messages"."receiver_id")) OR (("f"."friend_id" = "auth"."uid"()) AND ("f"."user_id" = "messages"."receiver_id"))))))));



ALTER TABLE "public"."keepalive" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "select" ON "public"."messages" FOR SELECT TO "authenticated" USING ((("auth"."uid"() = "sender_id") OR ("auth"."uid"() = "receiver_id")));



ALTER TABLE "public"."support" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "update policy" ON "public"."friends" FOR UPDATE TO "authenticated" USING ((("auth"."uid"() = "friend_id") AND (("status")::"text" = 'pending'::"text"))) WITH CHECK ((("auth"."uid"() = "friend_id") AND (("status")::"text" = 'accepted'::"text")));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."friends";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."messages";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."profiles";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































REVOKE ALL ON FUNCTION "public"."ping_keepalive"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ping_keepalive"() TO "anon";
GRANT ALL ON FUNCTION "public"."ping_keepalive"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."ping_keepalive"() TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";


















GRANT ALL ON TABLE "public"."account deactivation requests" TO "anon";
GRANT ALL ON TABLE "public"."account deactivation requests" TO "authenticated";
GRANT ALL ON TABLE "public"."account deactivation requests" TO "service_role";



GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."friends" TO "anon";
GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."friends" TO "authenticated";
GRANT ALL ON TABLE "public"."friends" TO "service_role";



GRANT UPDATE("status") ON TABLE "public"."friends" TO "authenticated";



GRANT ALL ON TABLE "public"."keepalive" TO "anon";
GRANT ALL ON TABLE "public"."keepalive" TO "authenticated";
GRANT ALL ON TABLE "public"."keepalive" TO "service_role";



GRANT ALL ON TABLE "public"."messages" TO "anon";
GRANT ALL ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "anon";
GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT UPDATE("username") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("status") ON TABLE "public"."profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."support" TO "anon";
GRANT ALL ON TABLE "public"."support" TO "authenticated";
GRANT ALL ON TABLE "public"."support" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";




































--
-- Dumped schema changes for auth and storage
--

CREATE POLICY "owner can delete" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'chat_files'::"text") AND ("owner" = "auth"."uid"())));



CREATE POLICY "owner can insert" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'chat_files'::"text") AND ("owner" = "auth"."uid"())));



CREATE POLICY "participant can view" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'chat_files'::"text") AND (("owner" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "public"."messages" "m"
  WHERE (("m"."storage_path" = "objects"."name") AND (("m"."sender_id" = "auth"."uid"()) OR ("m"."receiver_id" = "auth"."uid"()))))))));

INSERT INTO "storage"."buckets" ("id", "name", "public")
VALUES ('chat_files', 'chat_files', false)
ON CONFLICT ("id") DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtname = 'ensure_rls') THEN
    CREATE EVENT TRIGGER "ensure_rls" ON ddl_command_end
      WHEN tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      EXECUTE FUNCTION "public"."rls_auto_enable"();
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Skipped event trigger ensure_rls (not permitted here).';
END $$;

