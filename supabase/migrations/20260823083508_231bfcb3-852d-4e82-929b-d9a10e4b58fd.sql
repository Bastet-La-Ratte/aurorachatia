REVOKE ALL ON public.daily_usage FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.daily_usage FROM authenticated;
GRANT SELECT ON public.daily_usage TO authenticated;
GRANT ALL ON public.daily_usage TO service_role;
REVOKE EXECUTE ON FUNCTION public.consume_quota(uuid, text) FROM anon, authenticated, public;