-- Migration unit 1: schema_changes
-- Transaction mode: transactional
-- Boundary reason: default

ALTER TABLE public.friends
  DROP CONSTRAINT friends_status_check;

DROP INDEX public.friends_unique_active_pair;

DROP POLICY "Insert Policy" ON public."account deletion requests";

DROP TABLE public."account deletion requests";

DROP POLICY insert ON public.messages;

CREATE TABLE public."account deactivation requests" (
  id         uuid                     DEFAULT gen_random_uuid() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  user_id    uuid,
  user_email character varying,
  message    text
);

ALTER TABLE public."account deactivation requests"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."account deactivation requests"
  ADD CONSTRAINT "account deletion requests_pkey" PRIMARY KEY (id);

GRANT ALL ON public."account deactivation requests" TO anon;

GRANT ALL ON public."account deactivation requests" TO authenticated;

GRANT ALL ON public."account deactivation requests" TO service_role;

CREATE POLICY "Insert Policy" ON public."account deactivation requests"
  FOR INSERT
  TO authenticated
  WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.friends
  ADD CONSTRAINT friends_status_check
    CHECK (status::text = ANY (ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'blocked'::character varying]::text[]));

CREATE UNIQUE INDEX friends_unique_active_pair ON public.friends (LEAST(user_id, friend_id), GREATEST(user_id, friend_id))
  WHERE status::text = ANY (ARRAY['pending'::character varying, 'accepted'::character varying]::text[]);

CREATE POLICY insert ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (((auth.uid() = sender_id) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = messages.receiver_id) AND (profiles.status = true)))) AND (EXISTS ( SELECT 1
   FROM public.friends
  WHERE
    (((friends.status)::text = 'accepted'::text) AND (((friends.user_id = auth.uid()) AND (friends.friend_id = messages.receiver_id)) OR ((friends.friend_id = auth.uid()) AND
    (friends.user_id = messages.receiver_id))))))));
