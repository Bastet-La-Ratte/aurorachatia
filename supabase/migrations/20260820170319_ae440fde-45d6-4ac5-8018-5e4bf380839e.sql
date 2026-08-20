CREATE TYPE public.plan_tier AS ENUM ('free','pro','ultra');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  plan public.plan_tier NOT NULL DEFAULT 'free',
  ai_name TEXT NOT NULL DEFAULT 'Aurora',
  ai_tone TEXT NOT NULL DEFAULT 'equilibre',
  ai_length TEXT NOT NULL DEFAULT 'moyen',
  custom_instructions TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own profile select" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE public.daily_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day DATE NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  messages INTEGER NOT NULL DEFAULT 0,
  images INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

GRANT SELECT ON public.daily_usage TO authenticated;
GRANT ALL ON public.daily_usage TO service_role;
ALTER TABLE public.daily_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own usage select" ON public.daily_usage FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1), ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.profiles (id, display_name)
SELECT id, COALESCE(split_part(email, '@', 1), '') FROM auth.users
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.plan_quota(_plan public.plan_tier, _kind TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _plan = 'ultra' THEN NULL
    WHEN _kind = 'message' AND _plan = 'free' THEN 1000
    WHEN _kind = 'message' AND _plan = 'pro' THEN 10000
    WHEN _kind = 'image' AND _plan = 'free' THEN 1
    WHEN _kind = 'image' AND _plan = 'pro' THEN 50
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
  IF _kind NOT IN ('message','image') THEN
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

  SELECT CASE WHEN _kind = 'message' THEN messages ELSE images END
  INTO _used FROM public.daily_usage WHERE user_id = _user_id AND day = _today FOR UPDATE;

  IF _limit IS NOT NULL AND _used >= _limit THEN
    RETURN jsonb_build_object('allowed', false, 'used', _used, 'limit', _limit, 'plan', _plan);
  END IF;

  IF _kind = 'message' THEN
    UPDATE public.daily_usage SET messages = messages + 1 WHERE user_id = _user_id AND day = _today;
  ELSE
    UPDATE public.daily_usage SET images = images + 1 WHERE user_id = _user_id AND day = _today;
  END IF;

  RETURN jsonb_build_object('allowed', true, 'used', _used + 1, 'limit', _limit, 'plan', _plan);
END; $$;

REVOKE ALL ON FUNCTION public.consume_quota(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_quota(UUID, TEXT) TO service_role;