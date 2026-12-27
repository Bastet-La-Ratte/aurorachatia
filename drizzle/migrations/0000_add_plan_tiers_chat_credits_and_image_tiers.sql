ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_tier text;

UPDATE public.profiles
SET plan_tier = plan::text
WHERE plan_tier IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN plan_tier SET DEFAULT 'free';
ALTER TABLE public.profiles
  ALTER COLUMN plan_tier SET NOT NULL;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_plan_tier_check
  CHECK (plan_tier IN ('free', 'plus', 'pro', 'ultra', 'titan'));

COMMENT ON COLUMN public.profiles.plan IS 'DEPRECATED: kept for the previously deployed app; new code uses plan_tier.';

CREATE FUNCTION public.plan_quota_v2(_plan text, _kind text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _kind = 'message' THEN
      CASE _plan WHEN 'free' THEN 1000 WHEN 'plus' THEN 5000 WHEN 'pro' THEN 10000 ELSE NULL END
    WHEN _kind = 'image' THEN
      CASE _plan WHEN 'free' THEN 1 WHEN 'plus' THEN 30 WHEN 'pro' THEN 200 WHEN 'ultra' THEN 500 ELSE NULL END
    WHEN _kind = 'upload' THEN
      CASE _plan WHEN 'free' THEN 10 WHEN 'plus' THEN 150 WHEN 'pro' THEN 1000 ELSE NULL END
    ELSE 0
  END;
$$;

CREATE FUNCTION public.plan_chat_credit_limit(_plan text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE _plan
    WHEN 'free' THEN 100
    WHEN 'plus' THEN 800
    WHEN 'pro' THEN 2500
    WHEN 'ultra' THEN 5000
    WHEN 'titan' THEN NULL
    ELSE 100
  END;
$$;

CREATE OR REPLACE FUNCTION public.consume_quota(_user_id uuid, _kind text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _plan text;
  _limit integer;
  _used integer;
  _today date := (now() AT TIME ZONE 'utc')::date;
BEGIN
  IF _kind NOT IN ('message', 'image', 'upload') THEN
    RAISE EXCEPTION 'invalid kind';
  END IF;

  SELECT plan_tier INTO _plan FROM public.profiles WHERE id = _user_id;
  IF _plan IS NULL THEN
    INSERT INTO public.profiles (id) VALUES (_user_id) ON CONFLICT (id) DO NOTHING;
    _plan := 'free';
  END IF;

  _limit := public.plan_quota_v2(_plan, _kind);

  INSERT INTO public.daily_usage (user_id, day) VALUES (_user_id, _today)
  ON CONFLICT (user_id, day) DO NOTHING;

  SELECT CASE WHEN _kind = 'message' THEN messages WHEN _kind = 'image' THEN images ELSE uploads END
  INTO _used FROM public.daily_usage WHERE user_id = _user_id AND day = _today FOR UPDATE;

  IF _limit IS NOT NULL AND _used >= _limit THEN
    RETURN jsonb_build_object('allowed', false, 'used', _used, 'limit', _limit, 'plan', _plan);
  END IF;

  IF _kind = 'message' THEN
    UPDATE public.daily_usage SET messages = messages + 1 WHERE user_id = _user_id AND day = _today;
  ELSIF _kind = 'image' THEN
    UPDATE public.daily_usage SET images = images + 1 WHERE user_id = _user_id AND day = _today;
  ELSE
    UPDATE public.daily_usage SET uploads = uploads + 1 WHERE user_id = _user_id AND day = _today;
  END IF;

  RETURN jsonb_build_object('allowed', true, 'used', _used + 1, 'limit', _limit, 'plan', _plan);
END;
$$;

ALTER TABLE public.daily_usage
  ADD COLUMN IF NOT EXISTS chat_credits integer NOT NULL DEFAULT 0;

CREATE TABLE public.chat_model_usage (
  user_id uuid NOT NULL,
  day date NOT NULL DEFAULT ((now() AT TIME ZONE 'utc')::date),
  model text NOT NULL,
  messages integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, model)
);
GRANT ALL ON public.chat_model_usage TO service_role;
ALTER TABLE public.chat_model_usage ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_rate_usage (
  user_id uuid NOT NULL,
  window_start timestamptz NOT NULL,
  requests integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, window_start)
);
GRANT ALL ON public.chat_rate_usage TO service_role;
ALTER TABLE public.chat_rate_usage ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.consume_chat_credits(_user_id uuid, _model text, _cost integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _plan text;
  _limit integer;
  _used integer;
  _today date := (now() AT TIME ZONE 'utc')::date;
  _rate_count integer;
  _model_messages integer;
BEGIN
  IF _cost < 1 OR _cost > 25 OR length(_model) = 0 THEN
    RAISE EXCEPTION 'invalid chat credit request';
  END IF;

  SELECT plan_tier INTO _plan FROM public.profiles WHERE id = _user_id;
  IF _plan IS NULL THEN
    INSERT INTO public.profiles (id) VALUES (_user_id) ON CONFLICT (id) DO NOTHING;
    _plan := 'free';
  END IF;

  INSERT INTO public.chat_rate_usage (user_id, window_start, requests)
  VALUES (_user_id, date_trunc('minute', now()), 1)
  ON CONFLICT (user_id, window_start)
  DO UPDATE SET requests = public.chat_rate_usage.requests + 1
  RETURNING requests INTO _rate_count;

  IF _rate_count > 20 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'rate', 'used', 0, 'limit', 20, 'plan', _plan);
  END IF;

  _limit := public.plan_chat_credit_limit(_plan);

  INSERT INTO public.daily_usage (user_id, day) VALUES (_user_id, _today)
  ON CONFLICT (user_id, day) DO NOTHING;

  SELECT chat_credits INTO _used
  FROM public.daily_usage
  WHERE user_id = _user_id AND day = _today
  FOR UPDATE;

  IF _limit IS NOT NULL AND _used + _cost > _limit THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'credits', 'used', _used, 'limit', _limit, 'plan', _plan);
  END IF;

  IF _plan = 'titan' AND _cost = 25 AND _model IN ('openai/gpt-6-astra', 'anthropic/claude-fable-5-1') THEN
    INSERT INTO public.chat_model_usage (user_id, day, model)
    VALUES (_user_id, _today, _model)
    ON CONFLICT (user_id, day, model) DO NOTHING;

    SELECT messages INTO _model_messages
    FROM public.chat_model_usage
    WHERE user_id = _user_id AND day = _today AND model = _model
    FOR UPDATE;

    IF _model_messages >= 1000 THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'model_cap', 'used', _model_messages, 'limit', 1000, 'plan', _plan);
    END IF;

    UPDATE public.chat_model_usage
    SET messages = messages + 1
    WHERE user_id = _user_id AND day = _today AND model = _model;
  END IF;

  UPDATE public.daily_usage
  SET chat_credits = chat_credits + _cost,
      messages = messages + 1
  WHERE user_id = _user_id AND day = _today;

  RETURN jsonb_build_object('allowed', true, 'reason', 'ok', 'used', _used + _cost, 'limit', _limit, 'plan', _plan);
END;
$$;

CREATE FUNCTION public.consume_image_quota(_user_id uuid, _tier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _plan text;
  _limit integer;
  _used integer;
  _today date := (now() AT TIME ZONE 'utc')::date;
BEGIN
  IF _tier NOT IN ('fast', 'standard', 'hd') THEN
    RAISE EXCEPTION 'invalid image tier';
  END IF;

  SELECT plan_tier INTO _plan FROM public.profiles WHERE id = _user_id;
  IF _plan IS NULL THEN
    INSERT INTO public.profiles (id) VALUES (_user_id) ON CONFLICT (id) DO NOTHING;
    _plan := 'free';
  END IF;

  IF _plan = 'ultra' AND _tier <> 'hd' THEN
    _limit := NULL;
  ELSE
    _limit := public.plan_quota_v2(_plan, 'image');
  END IF;

  INSERT INTO public.daily_usage (user_id, day) VALUES (_user_id, _today)
  ON CONFLICT (user_id, day) DO NOTHING;

  SELECT images INTO _used
  FROM public.daily_usage
  WHERE user_id = _user_id AND day = _today
  FOR UPDATE;

  IF _limit IS NOT NULL AND _used >= _limit THEN
    RETURN jsonb_build_object('allowed', false, 'used', _used, 'limit', _limit, 'plan', _plan);
  END IF;

  IF _limit IS NOT NULL THEN
    UPDATE public.daily_usage
    SET images = images + 1
    WHERE user_id = _user_id AND day = _today;
    _used := _used + 1;
  END IF;

  RETURN jsonb_build_object('allowed', true, 'used', _used, 'limit', _limit, 'plan', _plan);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_chat_credits(uuid, text, integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.consume_image_quota(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_chat_credits(uuid, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_image_quota(uuid, text) TO service_role;
