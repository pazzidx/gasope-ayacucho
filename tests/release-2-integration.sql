-- PostgreSQL/PostGIS aislado con schema.sql y las cuatro migraciones aplicadas.
-- Todos los registros son datos de prueba y se revierten al terminar.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('02000000-0000-4000-8000-000000000001', 'release-owner@example.test'),
  ('02000000-0000-4000-8000-000000000002', 'release-admin@example.test'),
  ('02000000-0000-4000-8000-000000000003', 'release-driver-a@example.test'),
  ('02000000-0000-4000-8000-000000000004', 'release-driver-b@example.test'),
  ('02000000-0000-4000-8000-000000000005', 'release-driver-c@example.test');
UPDATE public.profiles SET role = 'ADMIN_GRIFO' WHERE id = '02000000-0000-4000-8000-000000000001';
UPDATE public.profiles SET role = 'SUPER_ADMIN' WHERE id = '02000000-0000-4000-8000-000000000002';
INSERT INTO public.gas_stations (id, owner_id, ruc, name, address, district, status, latitude, longitude) VALUES
  ('02000000-0000-4000-8000-000000000010', '02000000-0000-4000-8000-000000000001', '00000000210',
    'Grifo de prueba vigente', 'Dirección de prueba 10', 'Ayacucho', 'APROBADO', -13.16, -74.225),
  ('02000000-0000-4000-8000-000000000011', '02000000-0000-4000-8000-000000000001', '00000000211',
    'Grifo de prueba pendiente', 'Dirección de prueba 11', 'Ayacucho', 'PENDIENTE', -13.16, -74.225),
  ('02000000-0000-4000-8000-000000000012', '02000000-0000-4000-8000-000000000001', '00000000212',
    'Grifo de prueba histórico', 'Dirección de prueba 12', 'Ayacucho', 'APROBADO', -13.16, -74.226);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000001', true);
INSERT INTO public.fuel_prices (station_id, fuel_type, price, in_stock)
VALUES ('02000000-0000-4000-8000-000000000010', 'REGULAR', 15, true)
ON CONFLICT (station_id, fuel_type) DO UPDATE SET price = excluded.price, in_stock = excluded.in_stock;
INSERT INTO public.fuel_prices (station_id, fuel_type, price)
VALUES ('02000000-0000-4000-8000-000000000012', 'REGULAR', 14.50);
INSERT INTO storage.objects (bucket_id, name)
VALUES ('gasope-media', 'stations/02000000-0000-4000-8000-000000000010/02000000-0000-4000-8000-000000000099.png');
INSERT INTO public.subscriptions (user_id, station_id, plan, price_pen, status)
VALUES ('02000000-0000-4000-8000-000000000001', '02000000-0000-4000-8000-000000000010', 'BASICO', 10, 'PENDIENTE');
DO $$
BEGIN
  IF (SELECT updated_by FROM public.fuel_prices
      WHERE station_id = '02000000-0000-4000-8000-000000000010') IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'No se registró el autor del precio';
  END IF;
  BEGIN
    UPDATE public.gas_stations SET status = 'APROBADO' WHERE status = 'PENDIENTE';
    RAISE EXCEPTION 'Un propietario pudo autoaprobar';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.gas_stations (owner_id, ruc, name, address, district, latitude, longitude)
    VALUES (auth.uid(), '00000000213', ' GRIFO DE PRUEBA VIGENTE ', ' DIRECCIÓN DE PRUEBA 10 ', 'Ayacucho', -13.16, -74.225);
    RAISE EXCEPTION 'Se admitió un duplicado normalizado';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 2 THEN
    RAISE EXCEPTION 'El catálogo debutó ocultando aprobaciones históricas';
  END IF;
  IF public.get_release_2_station('02000000-0000-4000-8000-000000000011') IS NOT NULL THEN
    RAISE EXCEPTION 'La ficha pendiente es visible';
  END IF;
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'gasope-media') <> 0 THEN
    RAISE EXCEPTION 'Fotos sin verificación visibles';
  END IF;
  BEGIN
    PERFORM ruc FROM public.gas_stations;
    RAISE EXCEPTION 'Acceso anónimo a RUC privados';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000002', true);
SELECT public.manage_release_2_station('02000000-0000-4000-8000-000000000010', 'APROBADO',
  registry_reference => 'registro-local-10', identity_source => 'Fuente de prueba aislada');
SELECT public.set_release_2_user_role('02000000-0000-4000-8000-000000000003', 'CONDUCTOR');
UPDATE public.release_2_settings SET require_verified_identity = true WHERE singleton;
DO $$
DECLARE
  target uuid;
  original_end timestamptz;
BEGIN
  SELECT id INTO STRICT target FROM public.subscriptions
    WHERE station_id = '02000000-0000-4000-8000-000000000010';
  PERFORM public.manage_release_2_subscription(target, 'ACTIVAR');
  SELECT ends_at INTO original_end FROM public.subscriptions WHERE id = target AND status = 'ACTIVA';
  IF original_end IS NULL THEN RAISE EXCEPTION 'No se activó el plan pagado'; END IF;
  PERFORM public.manage_release_2_subscription(target, 'RENOVAR');
  IF (SELECT ends_at FROM public.subscriptions WHERE id = target) <= original_end THEN
    RAISE EXCEPTION 'Renovación sin ampliación de vigencia';
  END IF;
  PERFORM public.manage_release_2_subscription(target, 'CANCELAR');
  IF (SELECT status FROM public.subscriptions WHERE id = target) <> 'CANCELADA' THEN
    RAISE EXCEPTION 'Cancelación no persistida';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000003', true);
DO $$
DECLARE
  station CONSTANT uuid := '02000000-0000-4000-8000-000000000010';
  updated timestamptz;
BEGIN
  IF public.set_initial_registration_role('ADMIN_GRIFO') <> 'CONDUCTOR' THEN
    RAISE EXCEPTION 'Una asignación administrativa pudo cambiarse por el flujo de alta';
  END IF;
  SELECT updated_at INTO STRICT updated FROM public.get_public_fuel_prices('REGULAR') WHERE station_id = station;
  BEGIN
    PERFORM public.submit_price_feedback(station, 'REGULAR', updated - interval '1 second', true, 15);
    RAISE EXCEPTION 'Se confirmó una versión obsoleta';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  IF public.submit_price_feedback(station, 'REGULAR', updated, true, 999) <> 0
    OR public.submit_price_feedback(station, 'REGULAR', updated, false, 14) NOT BETWEEN 359 AND 360 THEN
    RAISE EXCEPTION 'No se registró la confirmación o falló la espera de seis horas';
  END IF;
  IF public.report_release_2_station(station, 'HORARIO', 'Horario ficticio a corregir') <> 0
    OR public.report_release_2_station(station, 'HORARIO', 'Segundo reporte de prueba') NOT BETWEEN 359 AND 360 THEN
    RAISE EXCEPTION 'No se aplicó el límite de reportes de ficha';
  END IF;
  IF public.get_release_2_station(station) #>> '{prices,0,indicator}' <> 'CONFIRMADO' THEN
    RAISE EXCEPTION 'El indicador público no refleja la confirmación';
  END IF;
  BEGIN
    UPDATE public.profiles SET role = 'SUPER_ADMIN' WHERE id = auth.uid();
    RAISE EXCEPTION 'Escalamiento de roles permitido';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.manage_release_2_station(station, 'SUSPENDER_SELLO', 'intento de prueba');
    RAISE EXCEPTION 'Un conductor pudo suspender el sello';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('gasope-media', 'stations/02000000-0000-4000-8000-000000000010/02000000-0000-4000-8000-000000000098.jpg');
    RAISE EXCEPTION 'Un conductor pudo subir una foto a otro grifo';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000004', true);
DO $$
DECLARE station CONSTANT uuid := '02000000-0000-4000-8000-000000000010';
BEGIN
  IF public.get_release_2_station(station) ->> 'seal' <> 'SIN_CONFIRMACIONES' THEN
    RAISE EXCEPTION 'Sello concedido sin dos conductores';
  END IF;
  PERFORM public.submit_price_feedback(station, 'REGULAR',
    (SELECT updated_at FROM public.get_public_fuel_prices('REGULAR') WHERE station_id = station), true, 15);
  IF public.get_release_2_station(station) ->> 'seal' <> 'VIGENTE' THEN RAISE EXCEPTION 'Sello no concedido'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000005', true);
DO $$
DECLARE
  station CONSTANT uuid := '02000000-0000-4000-8000-000000000010';
  advert uuid;
BEGIN
  PERFORM public.submit_price_feedback(station, 'REGULAR',
    (SELECT updated_at FROM public.get_public_fuel_prices('REGULAR') WHERE station_id = station), false, 15.20, 'Discrepancia de prueba');
  IF public.get_release_2_station(station) ->> 'seal' <> 'CON_REPORTES' THEN RAISE EXCEPTION 'Sello activo pese al reporte'; END IF;
  IF (SELECT count(*) FROM public.price_confirmations) <> 1 THEN RAISE EXCEPTION 'Se filtró la actividad privada de otras cuentas'; END IF;
  advert := public.submit_release_2_ad('Taller de prueba', 'TALLER', NULL, 'Dirección de prueba 20', 'Ayacucho',
    -13.16, -74.225, NULL, NULL, NULL, NULL, now() - interval '1 minute', now() + interval '1 week');
  IF EXISTS (SELECT FROM public.get_release_2_ads() WHERE id = advert) THEN RAISE EXCEPTION 'Anuncio pendiente público'; END IF;
  BEGIN
    PERFORM public.review_release_2_ad(advert, 'APROBADO', 'prueba de acceso');
    RAISE EXCEPTION 'El anunciante pudo aprobar su anuncio';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO storage.objects (bucket_id, name)
    VALUES ('gasope-media', 'ads/' || advert || '/02000000-0000-4000-8000-000000000097.jpg');
END $$;

SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000002', true);
DO $$
DECLARE
  station CONSTANT uuid := '02000000-0000-4000-8000-000000000010';
  advert uuid;
BEGIN
  PERFORM public.resolve_release_2_report(
    (SELECT id FROM public.price_confirmations WHERE station_id = station AND NOT is_accurate), 'Verificación de prueba');
  PERFORM public.resolve_release_2_station_report(
    (SELECT id FROM public.station_information_reports WHERE station_id = station), 'Horario comprobado');
  IF public.get_release_2_managed_seal(station) <> 'VIGENTE' THEN RAISE EXCEPTION 'Sello no recuperado'; END IF;
  PERFORM public.manage_release_2_station(station, 'SUSPENDER_SELLO', 'Auditoría de prueba');
  IF public.get_release_2_managed_seal(station) <> 'SUSPENDIDO' THEN RAISE EXCEPTION 'Sello no suspendido'; END IF;
  PERFORM public.manage_release_2_station(station, 'REEVALUAR_SELLO', 'Observaciones revisadas');
  IF public.get_release_2_managed_seal(station) <> 'VIGENTE' THEN RAISE EXCEPTION 'Sello no reevaluado'; END IF;
  SELECT id INTO STRICT advert FROM public.route_ads WHERE business_name = 'Taller de prueba';
  PERFORM public.review_release_2_ad(advert, 'APROBADO', 'Aprobación manual de prueba');
  IF (SELECT weekly_price FROM public.route_ads WHERE id = advert) <> 2
    OR NOT EXISTS (SELECT FROM public.get_release_2_ads(-13.16, -74.225) WHERE id = advert)
    OR EXISTS (SELECT FROM public.get_release_2_ads(-13.20, -74.225) WHERE id = advert) THEN
    RAISE EXCEPTION 'Tarifa, publicación o radio incorrectos';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 1
    OR (SELECT count(*) FROM public.get_release_2_stations() WHERE verified) <> 1 THEN
      RAISE EXCEPTION 'La puerta de verificación no filtró el catálogo';
  END IF;
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'gasope-media') <> 2 THEN
    RAISE EXCEPTION 'Acceso público a fotografías aprobadas incorrecto';
  END IF;
END $$;
RESET ROLE;
UPDATE public.route_ads SET starts_at = now() - interval '1 week', ends_at = now() - interval '1 second'
WHERE business_name = 'Taller de prueba';
ALTER TABLE public.fuel_prices DISABLE TRIGGER release_2_stamp_price;
UPDATE public.fuel_prices SET updated_at = now() - interval '80 hours'
WHERE station_id = '02000000-0000-4000-8000-000000000010';
ALTER TABLE public.fuel_prices ENABLE TRIGGER release_2_stamp_price;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.get_release_2_ads() WHERE business_name = 'Taller de prueba')
    OR public.get_release_2_station('02000000-0000-4000-8000-000000000010') ->> 'seal' <> 'PRECIOS_DESACTUALIZADOS' THEN
    RAISE EXCEPTION 'No se aplicó el vencimiento o la caducidad del sello';
  END IF;
END $$;
-- La versión desplegada de Sprint 1 envía los seis campos originales.
INSERT INTO public.fuel_prices (station_id, fuel_type, price)
VALUES ('02000000-0000-4000-8000-000000000010', 'DIESEL', 14);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '02000000-0000-4000-8000-000000000003', true);
DO $$
DECLARE
  station CONSTANT uuid := '02000000-0000-4000-8000-000000000010';
  price_version timestamptz;
  was_rejected boolean := false;
BEGIN
  SELECT updated_at INTO STRICT price_version FROM public.get_public_fuel_prices('DIESEL');
  INSERT INTO public.price_confirmations (station_id, fuel_type, user_id, reported_price, is_accurate, comment)
  VALUES (station, 'DIESEL', auth.uid(), 14, true, 'Cliente Sprint 1');
  IF NOT EXISTS (SELECT FROM public.price_confirmations
    WHERE station_id = station AND fuel_type = 'DIESEL' AND observed_price_at IS NULL)
    OR public.submit_price_feedback(station, 'DIESEL', price_version, true, 14) NOT BETWEEN 359 AND 360
    OR has_column_privilege(current_user, 'public.price_confirmations', 'observed_price_at', 'INSERT')
    OR has_function_privilege(current_user,
      'public.release_2_feedback_delay(uuid,uuid,public.fuel_type,timestamptz)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Falló la compatibilidad segura con Sprint 1';
  END IF;
  BEGIN
    INSERT INTO public.price_confirmations (station_id, fuel_type, user_id, reported_price, is_accurate, comment)
    VALUES (station, 'DIESEL', auth.uid(), 14, true, NULL);
  EXCEPTION WHEN raise_exception THEN was_rejected := true;
  END;
  IF NOT was_rejected THEN RAISE EXCEPTION 'El cliente Sprint 1 eludió el intervalo de espera'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
