-- GAS-11 — Endurecimiento posterior a gas-11-subscriptions-patch.sql.
-- Aplicar después de desplegar la Server Action que omite las fechas de alta.

BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.subscriptions IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.subscriptions'::regclass AND relrowsecurity
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'subscriptions'
      AND cmd IN ('INSERT', 'ALL')
      AND policyname <> 'subscriptions_insert_own_or_admin'
  ) THEN
    RAISE EXCEPTION 'GAS-11: revisar RLS y las políticas de inserción de subscriptions antes de aplicar.';
  END IF;
END;
$$;

ALTER TABLE public.subscriptions
  ALTER COLUMN starts_at SET DEFAULT now(),
  ALTER COLUMN ends_at DROP DEFAULT;

REVOKE INSERT (starts_at, ends_at) ON TABLE public.subscriptions FROM authenticated;

DO $$
BEGIN
  IF pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'starts_at', 'INSERT')
    OR pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'ends_at', 'INSERT')
  THEN
    RAISE EXCEPTION 'GAS-11: authenticated conserva permisos de inserción para las fechas. Revisar los grants efectivos.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY['user_id', 'station_id', 'plan', 'price_pen', 'status']) AS required(column_name)
    WHERE NOT pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', column_name, 'INSERT')
  ) THEN
    RAISE EXCEPTION 'GAS-11: faltan permisos del parche base para registrar solicitudes.';
  END IF;
END;
$$;

DROP POLICY IF EXISTS "subscriptions_insert_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own_or_admin"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (user_id <> auth.uid() AND public.is_super_admin())
    OR (
      user_id = auth.uid()
      AND ends_at IS NULL
      AND (
        (plan = 'GRATUITO' AND price_pen = 0.00 AND status = 'ACTIVA')
        OR (plan = 'BASICO' AND price_pen = 10.00 AND status = 'PENDIENTE')
        OR (plan = 'PRO' AND price_pen = 21.00 AND status = 'PENDIENTE')
        OR (plan = 'CORPORATIVO' AND price_pen = 39.00 AND status = 'PENDIENTE')
      )
      AND (
        station_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.gas_stations gs
          JOIN public.profiles p ON p.id = gs.owner_id
          WHERE gs.id = subscriptions.station_id
            AND gs.owner_id = auth.uid()
            AND p.role = 'ADMIN_GRIFO'
        )
      )
    )
  );

-- Serializa las altas de un usuario para validar el alcance con datos confirmados.
-- PostgREST ejecuta las escrituras con READ COMMITTED por defecto.
CREATE OR REPLACE FUNCTION public.check_subscription_request_conflict()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('gasope:subscriptions:' || NEW.user_id::text, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.user_id = NEW.user_id
      AND s.station_id IS NOT DISTINCT FROM NEW.station_id
      AND (
        s.status = 'PENDIENTE'
        OR (
          s.status = 'ACTIVA'
          AND (s.ends_at IS NULL OR s.ends_at > pg_catalog.statement_timestamp())
          AND (s.plan = NEW.plan OR NEW.plan = 'GRATUITO')
        )
      )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = 'Ya existe una suscripción activa o pendiente en este alcance';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscriptions_request_conflict ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_request_conflict
  BEFORE INSERT ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.check_subscription_request_conflict();

COMMIT;
