-- GAS-11 — Aplicar después del parche base y del endurecimiento de fechas.
-- Ajusta la autorización de altas y de gestión. Conserva las filas existentes.

BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.subscriptions IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.subscriptions'::regclass AND relrowsecurity
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.subscriptions'::regclass
      AND tgname = 'trg_subscriptions_request_conflict' AND tgenabled IN ('O', 'A')
  ) OR NOT pg_catalog.has_table_privilege('authenticated', 'public.subscriptions', 'SELECT')
    OR pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'starts_at', 'INSERT')
    OR pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'ends_at', 'INSERT')
    OR EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(ARRAY['user_id', 'station_id', 'plan', 'price_pen', 'status']) AS required(column_name)
      WHERE NOT pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', column_name, 'INSERT')
    )
  THEN
    RAISE EXCEPTION 'GAS-11: aplicar y verificar el parche base y el endurecimiento de fechas antes de restringir el alta.';
  END IF;

  -- HU-12 aún no dispone de una operación que valide transiciones y vigencia de forma atómica.
  IF pg_catalog.has_any_column_privilege('authenticated', 'public.subscriptions', 'UPDATE') THEN
    RAISE EXCEPTION 'GAS-11: authenticated tiene UPDATE efectivo sobre subscriptions. Revisar los permisos antes de aplicar.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.gas_stations'::regclass AND relrowsecurity
  ) OR NOT pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'SELECT')
    OR pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'INSERT')
    OR pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'UPDATE')
  THEN
    RAISE EXCEPTION 'GAS-11: gas_stations requiere RLS y status de solo lectura para authenticated.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'subscriptions'
      AND cmd IN ('INSERT', 'UPDATE', 'ALL')
      AND policyname NOT IN (
        'subscriptions_insert_own_or_admin', 'subscriptions_admin_update',
        'subscriptions_grifo_self_service', 'subscriptions_paid_approved_station',
        'subscriptions_eligible_management_target'
      )
  ) THEN
    RAISE EXCEPTION 'GAS-11: revisar las políticas adicionales de escritura antes de aplicar.';
  END IF;
END;
$$;

DROP POLICY IF EXISTS "subscriptions_insert_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own_or_admin"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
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
        WHERE gs.id = subscriptions.station_id AND gs.owner_id = auth.uid()
      )
    )
  );

-- La autorización por rol también limita cualquier política permisiva de alta.
DROP POLICY IF EXISTS "subscriptions_grifo_self_service" ON public.subscriptions;
CREATE POLICY "subscriptions_grifo_self_service"
  ON public.subscriptions AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
    )
  );

-- Política separada para que un parche anterior no pueda reabrir el alta pagada.
DROP POLICY IF EXISTS "subscriptions_paid_approved_station" ON public.subscriptions;
CREATE POLICY "subscriptions_paid_approved_station"
  ON public.subscriptions AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (
    plan = 'GRATUITO'
    OR EXISTS (
      SELECT 1 FROM public.gas_stations gs
      WHERE gs.id = subscriptions.station_id
        AND gs.owner_id = auth.uid()
        AND gs.status = 'APROBADO'
    )
  );

DROP POLICY IF EXISTS "subscriptions_admin_update" ON public.subscriptions;
CREATE POLICY "subscriptions_admin_update"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- HU-12 puede cerrar registros históricos de cuentas que ya no son elegibles.
-- Esta política filtra filas. Los permisos de escritura se definen aparte.
DROP POLICY IF EXISTS "subscriptions_eligible_management_target" ON public.subscriptions;
CREATE POLICY "subscriptions_eligible_management_target"
  ON public.subscriptions AS RESTRICTIVE
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (
    status IN ('CANCELADA', 'VENCIDA')
    OR (
      EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = subscriptions.user_id AND p.role = 'ADMIN_GRIFO'
      )
      AND (
        plan = 'GRATUITO'
        OR EXISTS (
          SELECT 1 FROM public.gas_stations gs
          WHERE gs.id = subscriptions.station_id
            AND gs.owner_id = subscriptions.user_id
            AND gs.status = 'APROBADO'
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
  IF NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
  ) THEN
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

COMMIT;
