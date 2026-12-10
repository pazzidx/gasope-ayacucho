-- Ejecutar únicamente con las cuentas y la estación QA activas. Debe terminar en ROLLBACK.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

DO $$
DECLARE
  station constant uuid := '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed';
  qa_owner uuid;
  supervisor_id uuid;
  driver_id uuid;
  second_driver_id uuid;
  subscription_id uuid;
  report_id uuid;
  observed_at timestamptz;
  first_end timestamptz;
BEGIN
  SELECT id INTO STRICT qa_owner FROM public.profiles WHERE email = 'gasope-r2-qa-grifo-8722@example.com' AND role = 'ADMIN_GRIFO';
  SELECT id INTO STRICT supervisor_id FROM public.profiles WHERE email = 'gasope-r2-qa-supervisor-8722@example.com' AND role = 'SUPER_ADMIN';
  SELECT id INTO STRICT driver_id FROM public.profiles WHERE email = 'gasope-r2-qa-conductor-8722@example.com' AND role = 'CONDUCTOR';
  SELECT id INTO STRICT second_driver_id FROM public.profiles WHERE email = 'gasope-release2-qa-f5e260d6@example.com' AND role = 'CONDUCTOR';
  IF NOT EXISTS (SELECT 1 FROM public.gas_stations AS s WHERE s.id = station
    AND s.owner_id = qa_owner AND s.name = '[QA R2 8722] ESTACIÓN NO COMERCIAL'
    AND s.ruc = '00000008722' AND s.status = 'PENDIENTE') THEN
    RAISE EXCEPTION 'La estación no coincide con el registro QA privado';
  END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions WHERE station_id = station AND plan = 'BASICO') THEN
    RAISE EXCEPTION 'Ya existe una suscripción Básico para la estación QA';
  END IF;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', qa_owner::text, true);
  INSERT INTO public.fuel_prices (station_id, fuel_type, price, in_stock)
  VALUES (station, 'REGULAR', 17.82, true)
  ON CONFLICT (station_id, fuel_type) DO UPDATE SET price = excluded.price, in_stock = true
  RETURNING updated_at INTO observed_at;

  PERFORM set_config('request.jwt.claim.sub', supervisor_id::text, true);
  PERFORM public.manage_release_2_station(station, 'APROBADO', NULL, 'QA R2 8722', 'Fixture transaccional');
  IF public.get_release_2_managed_seal(station) IS DISTINCT FROM 'SIN_CONFIRMACIONES' THEN
    RAISE EXCEPTION 'Estado inicial del sello inesperado';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', driver_id::text, true);
  IF public.submit_price_feedback(station, 'REGULAR', observed_at, true, NULL) <> 0 THEN
    RAISE EXCEPTION 'Falló la confirmación inicial';
  END IF;
  IF public.submit_price_feedback(station, 'REGULAR', observed_at, true, NULL) NOT BETWEEN 359 AND 360 THEN
    RAISE EXCEPTION 'Falló la ventana antispam de confirmaciones';
  END IF;
  IF public.report_release_2_station(station, 'HORARIO', 'Prueba transaccional de horario') <> 0 THEN
    RAISE EXCEPTION 'Falló el reporte inicial';
  END IF;
  IF public.report_release_2_station(station, 'HORARIO', 'Segundo reporte transaccional') NOT BETWEEN 359 AND 360 THEN
    RAISE EXCEPTION 'Falló la ventana antispam de reportes';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', second_driver_id::text, true);
  IF public.submit_price_feedback(station, 'REGULAR', observed_at, true, NULL) <> 0 THEN
    RAISE EXCEPTION 'Falló la segunda confirmación';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', qa_owner::text, true);
  INSERT INTO public.subscriptions (user_id, station_id, plan, price_pen, status)
  VALUES (qa_owner, station, 'BASICO', 10, 'PENDIENTE') RETURNING id INTO subscription_id;

  PERFORM set_config('request.jwt.claim.sub', supervisor_id::text, true);
  IF public.get_release_2_managed_seal(station) IS DISTINCT FROM 'VIGENTE' THEN
    RAISE EXCEPTION 'Las confirmaciones no concedieron el sello';
  END IF;
  PERFORM public.manage_release_2_station(station, 'SUSPENDER_SELLO', 'Prueba de suspensión');
  IF public.get_release_2_managed_seal(station) IS DISTINCT FROM 'SUSPENDIDO' THEN
    RAISE EXCEPTION 'Falló la suspensión del sello';
  END IF;
  PERFORM public.manage_release_2_station(station, 'REEVALUAR_SELLO', 'Prueba de reevaluación');
  IF public.get_release_2_managed_seal(station) IS DISTINCT FROM 'VIGENTE' THEN
    RAISE EXCEPTION 'Falló la recuperación del sello';
  END IF;
  SELECT id INTO STRICT report_id FROM public.station_information_reports WHERE station_id = station AND resolved_at IS NULL;
  PERFORM public.resolve_release_2_station_report(report_id, 'Resolución de prueba');
  IF NOT EXISTS (SELECT 1 FROM public.station_information_reports WHERE id = report_id AND resolved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Falló la resolución del reporte';
  END IF;
  PERFORM public.manage_release_2_subscription(subscription_id, 'ACTIVAR');
  SELECT ends_at INTO STRICT first_end FROM public.subscriptions WHERE id = subscription_id AND status = 'ACTIVA';
  PERFORM public.manage_release_2_subscription(subscription_id, 'RENOVAR');
  IF NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE id = subscription_id AND ends_at > first_end) THEN
    RAISE EXCEPTION 'Falló la renovación de la suscripción';
  END IF;
  PERFORM public.manage_release_2_subscription(subscription_id, 'CANCELAR');
  IF NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE id = subscription_id AND status = 'CANCELADA') THEN
    RAISE EXCEPTION 'Falló la cancelación de la suscripción';
  END IF;
END;
$$;

ROLLBACK;
SELECT jsonb_build_object(
  'pruebas', 'confirmaciones, antispam, reportes, sello y suscripción de pago',
  'estacion_visible_despues', public.release_2_station_is_public('3e12d68f-c1dd-4cc8-aa55-8722bd4128ed')
) AS qa_transaccional;
