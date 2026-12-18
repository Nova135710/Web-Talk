-- 1. Indexes for rate limiting and paginated message loading
CREATE INDEX IF NOT EXISTS idx_messages_sender_created_at
  ON public.messages (sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_id
  ON public.messages (conversation_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_talkie_messages_user_created_id
  ON public.talkie_messages (user_id, created_at DESC, id DESC);


-- 2A. Force server-assigned created_at so clients cannot spoof timestamps
CREATE OR REPLACE FUNCTION public.set_message_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.created_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_set_created_at ON public.messages;
CREATE TRIGGER trg_messages_set_created_at
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_message_created_at();

-- 2B. Enforce per-sender burst (5 / 10s) and sustained (30 / 1m) limits
CREATE OR REPLACE FUNCTION public.enforce_message_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sender RECORD;
  v_burst_count integer;
  v_minute_count integer;
  v_now timestamptz;
BEGIN
  FOR v_sender IN
    SELECT DISTINCT sender_id
    FROM new_rows
    WHERE sender_id IS NOT NULL
    ORDER BY sender_id
  LOOP
    -- Serialize concurrent inserts from the same sender
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext('messages_rate_limit'),
      pg_catalog.hashtext(v_sender.sender_id::text)
    );

    v_now := pg_catalog.clock_timestamp();

    -- One index scan over the last 1 minute; FILTER computes the 10s burst count in the same pass
    SELECT
      count(*) FILTER (WHERE m.created_at >= v_now - interval '10 seconds')::integer,
      count(*)::integer
    INTO v_burst_count, v_minute_count
    FROM public.messages AS m
    WHERE m.sender_id = v_sender.sender_id
      AND m.created_at >= v_now - interval '1 minute';

    IF v_burst_count > 5 THEN
      RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED'
        USING ERRCODE = 'P0001',
              DETAIL = 'Burst limit exceeded: max 5 messages per 10 seconds.',
              HINT = 'Wait a few seconds before sending more messages.';
    END IF;

    IF v_minute_count > 30 THEN
      RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED'
        USING ERRCODE = 'P0001',
              DETAIL = 'Sustained limit exceeded: max 30 messages per minute.',
              HINT = 'You are sending messages too quickly. Please wait a minute.';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_rate_limit ON public.messages;
CREATE TRIGGER trg_messages_rate_limit
  AFTER INSERT ON public.messages
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.enforce_message_rate_limit();


-- 3. Server-only quota tracker for Talkie AI (5 prompts / min, 25 prompts / hour)
CREATE TABLE IF NOT EXISTS public.talkie_rate_limits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  minute_window_start timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  minute_count integer NOT NULL DEFAULT 0,
  hour_window_start timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  hour_count integer NOT NULL DEFAULT 0
);

ALTER TABLE public.talkie_rate_limits ENABLE ROW LEVEL SECURITY;

-- Important: project default privileges grant ALL on new tables to anon/authenticated,
-- so revoke client access explicitly; only service_role (Edge Function) touches this.
REVOKE ALL ON TABLE public.talkie_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.talkie_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_talkie_quota(p_user_id uuid)
RETURNS TABLE (
  allowed boolean,
  retry_after_seconds integer,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_row public.talkie_rate_limits%ROWTYPE;
  v_new_minute_start timestamptz;
  v_new_minute_count integer;
  v_new_hour_start timestamptz;
  v_new_hour_count integer;
  v_retry integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN QUERY SELECT false, 0, 'Missing user id.'::text;
    RETURN;
  END IF;

  INSERT INTO public.talkie_rate_limits (user_id, minute_window_start, minute_count, hour_window_start, hour_count)
  VALUES (p_user_id, v_now, 0, v_now, 0)
  ON CONFLICT (user_id) DO NOTHING;

  -- Lock just this user's quota row until this transaction finishes
  SELECT *
  INTO v_row
  FROM public.talkie_rate_limits AS rl
  WHERE rl.user_id = p_user_id
  FOR UPDATE;

  IF (v_now - v_row.minute_window_start) >= interval '1 minute' THEN
    v_new_minute_start := v_now;
    v_new_minute_count := 1;
  ELSE
    v_new_minute_start := v_row.minute_window_start;
    v_new_minute_count := v_row.minute_count + 1;
  END IF;

  IF (v_now - v_row.hour_window_start) >= interval '1 hour' THEN
    v_new_hour_start := v_now;
    v_new_hour_count := 1;
  ELSE
    v_new_hour_start := v_row.hour_window_start;
    v_new_hour_count := v_row.hour_count + 1;
  END IF;

  IF v_new_minute_count > 5 THEN
    v_retry := pg_catalog.greatest(
      1,
      pg_catalog.ceil(EXTRACT(EPOCH FROM (v_row.minute_window_start + interval '1 minute' - v_now)))::integer
    );
    RETURN QUERY SELECT false, v_retry, 'You are messaging Talkie too quickly. Please wait a moment.'::text;
    RETURN;
  END IF;

  IF v_new_hour_count > 25 THEN
    v_retry := pg_catalog.greatest(
      1,
      pg_catalog.ceil(EXTRACT(EPOCH FROM (v_row.hour_window_start + interval '1 hour' - v_now)))::integer
    );
    RETURN QUERY SELECT false, v_retry, 'Hourly Talkie limit reached. Please try again later.'::text;
    RETURN;
  END IF;

  UPDATE public.talkie_rate_limits
  SET minute_window_start = v_new_minute_start,
      minute_count        = v_new_minute_count,
      hour_window_start   = v_new_hour_start,
      hour_count          = v_new_hour_count
  WHERE user_id = p_user_id;

  RETURN QUERY SELECT true, 0, NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_talkie_quota(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_talkie_quota(uuid) TO service_role;

-- 4. Match messages RLS validation on direct user inserts into talkie_messages
DROP POLICY IF EXISTS "talkie_insert_own_user_message" ON public.talkie_messages;
CREATE POLICY "talkie_insert_own_user_message" ON "public"."talkie_messages"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND role = 'user'
    AND NULLIF(pg_catalog.btrim(message), '') IS NOT NULL
    AND pg_catalog.char_length(message) <= 4000
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.status = true
    )
  );


