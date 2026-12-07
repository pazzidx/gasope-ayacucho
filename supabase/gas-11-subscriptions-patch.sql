-- GAS-11 — Permisos y políticas de public.subscriptions en una base existente.
-- Revisar el catálogo antes de ejecutar. Requiere autorización del equipo.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, public;

LOCK TABLE public.subscriptions IN ACCESS EXCLUSIVE MODE;
LOCK TABLE public.profiles, public.gas_stations IN ACCESS SHARE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'subscriptions'
      AND policyname NOT IN (
        'subscriptions_select_own_or_admin',
        'subscriptions_insert_own_or_admin',
        'subscriptions_admin_update'
      )
  ) THEN
    RAISE EXCEPTION 'GAS-11: hay políticas adicionales en public.subscriptions. Revisarlas antes de aplicar el cambio.';
  END IF;

  IF NOT (
    pg_catalog.has_schema_privilege('authenticated', 'public', 'USAGE')
    AND pg_catalog.has_function_privilege('authenticated', 'public.is_super_admin()', 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'GAS-11: authenticated necesita USAGE en public y EXECUTE en is_super_admin().';
  END IF;

  -- Validar el límite de visibilidad antes de conceder lectura de columnas.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid IN ('public.profiles'::regclass, 'public.gas_stations'::regclass)
      AND NOT relrowsecurity
  ) THEN
    RAISE EXCEPTION 'GAS-11: se requiere RLS activo en profiles y gas_stations.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'profiles_select_own_or_admin' AND cmd = 'SELECT'
      AND permissive = 'PERMISSIVE' AND roles = ARRAY['authenticated']::name[]
      AND qual = '((id = auth.uid()) OR is_super_admin())'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'gas_stations'
      AND policyname = 'gas_stations_public_read' AND cmd = 'SELECT'
      AND permissive = 'PERMISSIVE'
      AND roles @> ARRAY['anon', 'authenticated']::name[]
      AND roles <@ ARRAY['anon', 'authenticated']::name[]
      AND qual = '((status = ''APROBADO''::station_status) OR (owner_id = auth.uid()) OR is_super_admin())'
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND cmd IN ('SELECT', 'ALL')
      AND ((tablename = 'profiles' AND policyname <> 'profiles_select_own_or_admin')
        OR (tablename = 'gas_stations' AND policyname <> 'gas_stations_public_read'))
  ) THEN
    RAISE EXCEPTION 'GAS-11: las políticas de lectura de profiles o gas_stations difieren del esquema revisado.';
  END IF;
END;
$$;

-- 5.6 Policies: subscriptions
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
-- Proyecciones que utiliza HU-03. Las filas siguen filtradas por 5.1 y 5.2.
GRANT SELECT (id, role, full_name) ON TABLE public.profiles TO authenticated;
GRANT SELECT (id, owner_id, name, district, status, created_at)
  ON TABLE public.gas_stations TO authenticated;
GRANT SELECT ON TABLE public.subscriptions TO authenticated;
GRANT INSERT (user_id, station_id, plan, price_pen, status, starts_at, ends_at)
  ON TABLE public.subscriptions TO authenticated;

DROP POLICY IF EXISTS "subscriptions_select_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own_or_admin"
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "subscriptions_insert_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own_or_admin"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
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

DROP POLICY IF EXISTS "subscriptions_admin_update" ON public.subscriptions;
CREATE POLICY "subscriptions_admin_update"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Serializa las altas de un usuario para validar el alcance con datos confirmados.
-- PostgREST ejecuta las escrituras con READ COMMITTED por defecto.
CREATE OR REPLACE FUNCTION public.check_subscription_request_conflict()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() OR public.is_super_admin() THEN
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
