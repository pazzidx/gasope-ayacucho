BEGIN;
SET LOCAL lock_timeout = '5s';

-- El invocador queda sometido a las políticas de administración de GAS-11.
REVOKE UPDATE ON public.subscriptions FROM PUBLIC, anon, authenticated;
GRANT UPDATE (status, starts_at, ends_at) ON public.subscriptions TO authenticated;

CREATE FUNCTION public.manage_release_2_subscription(target uuid, decision text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  current_subscription public.subscriptions%ROWTYPE;
  activation_at timestamptz := now();
  ends timestamptz;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF decision IS NULL OR decision NOT IN ('ACTIVAR', 'RENOVAR', 'CANCELAR') THEN
    RAISE EXCEPTION 'Decisión inválida' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO current_subscription FROM public.subscriptions WHERE id = target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suscripción no encontrada' USING ERRCODE = 'P0002'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gasope:subscriptions:' || current_subscription.user_id::text, 0));
  SELECT * INTO current_subscription FROM public.subscriptions WHERE id = target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suscripción no encontrada' USING ERRCODE = 'P0002'; END IF;
  IF decision = 'CANCELAR' THEN
    UPDATE public.subscriptions SET status = 'CANCELADA' WHERE id = target AND status IN ('ACTIVA', 'PENDIENTE');
    IF NOT FOUND THEN RAISE EXCEPTION 'Estado incompatible' USING ERRCODE = '22023'; END IF;
    RETURN;
  END IF;
  IF (decision = 'ACTIVAR' AND current_subscription.status <> 'PENDIENTE')
    OR (decision = 'RENOVAR' AND (current_subscription.status NOT IN ('ACTIVA', 'VENCIDA')
      OR current_subscription.plan = 'GRATUITO')) THEN
    RAISE EXCEPTION 'Estado incompatible' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.id <> target AND s.user_id = current_subscription.user_id
    AND s.station_id IS NOT DISTINCT FROM current_subscription.station_id AND s.plan = current_subscription.plan
    AND s.status = 'ACTIVA' AND (s.ends_at IS NULL OR s.ends_at > activation_at)) THEN
    RAISE EXCEPTION 'Existe otra suscripción vigente' USING ERRCODE = '23505';
  END IF;
  IF current_subscription.plan <> 'GRATUITO' THEN
    ends := ((CASE WHEN decision = 'RENOVAR' THEN greatest(activation_at, current_subscription.ends_at)
      ELSE activation_at END AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC';
  END IF;
  UPDATE public.subscriptions SET status = 'ACTIVA',
    starts_at = CASE WHEN decision = 'RENOVAR' AND current_subscription.ends_at > activation_at
      THEN current_subscription.starts_at ELSE activation_at END,
    ends_at = ends WHERE id = target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suscripción no disponible' USING ERRCODE = '42501'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_release_2_subscription(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_release_2_subscription(uuid, text) TO authenticated;
COMMIT;
