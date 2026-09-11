ALTER TABLE public.daily_usage ADD COLUMN IF NOT EXISTS uploads INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.plan_quota(_plan public.plan_tier, _kind TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _plan = 'ultra' THEN NULL
    WHEN _kind = 'message' AND _plan = 'free' THEN 1000
    WHEN _kind = 'message' AND _plan = 'pro' THEN 10000
    WHEN _kind = 'image' AND _plan = 'free' THEN 1
    WHEN _kind = 'image' AND _plan = 'pro' THEN 50
    WHEN _kind = 'upload' AND _plan = 'free' THEN 10
    WHEN _kind = 'upload' AND _plan = 'pro' THEN 200
    ELSE 0
  END;
$$;

CREATE OR REPLACE FUNCTION public.consume_quota(_user_id UUID, _kind TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _plan public.plan_tier;
  _limit INTEGER;
  _used INTEGER;
  _today DATE := (now() AT TIME ZONE 'utc')::date;
BEGIN
  IF _kind NOT IN ('message','image','upload') THEN
    RAISE EXCEPTION 'invalid kind';
  END IF;

  SELECT plan INTO _plan FROM public.profiles WHERE id = _user_id;
  IF _plan IS NULL THEN
    INSERT INTO public.profiles (id) VALUES (_user_id) ON CONFLICT (id) DO NOTHING;
    _plan := 'free';
  END IF;

  _limit := public.plan_quota(_plan, _kind);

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
END; $$;

REVOKE ALL ON FUNCTION public.consume_quota(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_quota(UUID, TEXT) TO service_role;