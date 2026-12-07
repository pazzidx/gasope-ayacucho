-- Ejecutar solo en una base de pruebas desechable con el parche de GAS-13.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('13000000-0000-4000-8000-000000000001', 'gas13-owner@example.test'),
  ('13000000-0000-4000-8000-000000000002', 'gas13-admin@example.test');
INSERT INTO public.profiles (id, email, role) VALUES
  ('13000000-0000-4000-8000-000000000001', 'gas13-owner@example.test', 'ADMIN_GRIFO'),
  ('13000000-0000-4000-8000-000000000002', 'gas13-admin@example.test', 'SUPER_ADMIN')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;

INSERT INTO public.gas_stations (id, owner_id, ruc, name, address, district, status, latitude, longitude)
SELECT id::uuid, '13000000-0000-4000-8000-000000000001', ruc, name, 'Direccion de prueba', district,
       status::public.station_status, -13.160, longitude
FROM (VALUES
  ('13000000-0000-4000-8000-000000000011', '00000000011', 'Grifo de prueba A', 'Ayacucho', 'APROBADO', -74.245),
  ('13000000-0000-4000-8000-000000000012', '00000000012', 'Grifo de prueba B', 'San Juan Bautista', 'APROBADO', -74.221),
  ('13000000-0000-4000-8000-000000000013', '00000000013', 'Grifo de prueba C', 'Ayacucho', 'PENDIENTE', -74.224),
  ('13000000-0000-4000-8000-000000000014', '00000000014', 'Grifo de prueba D', 'Ayacucho', 'APROBADO', -74.229),
  ('13000000-0000-4000-8000-000000000015', '00000000015', 'Grifo de prueba E', 'Ayacucho', 'RECHAZADO', -74.230),
  ('13000000-0000-4000-8000-000000000016', '00000000016', 'Grifo de prueba F', 'Ayacucho', 'SUSPENDIDO', -74.231)
) AS fixture(id, ruc, name, district, status, longitude);

INSERT INTO public.fuel_prices (station_id, fuel_type, price, in_stock, updated_at) VALUES
  ('13000000-0000-4000-8000-000000000011', 'REGULAR', 14.50, true, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000012', 'REGULAR', 14.90, true, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000013', 'REGULAR', 10.10, true, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000014', 'REGULAR', 12.90, false, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000015', 'REGULAR', 10.15, true, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000016', 'REGULAR', 10.16, true, '2026-01-01T12:00:00Z'),
  ('13000000-0000-4000-8000-000000000012', 'GNV', 4.91, true, '2026-01-01T12:00:00Z');

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 3
    OR (SELECT count(*) FROM public.get_public_fuel_prices('GNV')) <> 1
    OR EXISTS (SELECT 1 FROM public.get_public_fuel_prices('PREMIUM')) THEN
    RAISE EXCEPTION 'Proyeccion publica incorrecta';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.get_public_fuel_prices('REGULAR') AS result
    WHERE to_jsonb(result) ?| ARRAY['ruc','owner_id','updated_by','qr_code_token','phone','reviewed_by']
  ) THEN RAISE EXCEPTION 'Campos privados en la proyeccion'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.get_public_fuel_prices('REGULAR') AS result
    WHERE result.station_id IN ('13000000-0000-4000-8000-000000000013',
      '13000000-0000-4000-8000-000000000015','13000000-0000-4000-8000-000000000016')
  ) THEN RAISE EXCEPTION 'Estacion no aprobada en la proyeccion'; END IF;
  IF has_function_privilege(current_user, 'public.notify_public_fuel_prices()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Ejecucion publica inesperada del trigger';
  END IF;
END;
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '13000000-0000-4000-8000-000000000001', true);
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 3 THEN
    RAISE EXCEPTION 'Filtro incorrecto como propietario';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '13000000-0000-4000-8000-000000000002', true);
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 3 THEN
    RAISE EXCEPTION 'Filtro incorrecto como supervisor';
  END IF;
END;
$$;
RESET ROLE;
SAVEPOINT before_changes;
CREATE TEMP TABLE gas13_notice_baseline (event_count bigint) ON COMMIT DROP;
DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL
    AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    INSERT INTO gas13_notice_baseline
    SELECT count(*) FROM realtime.messages
    WHERE topic = 'gasope-public-fuel-prices' AND event = 'refresh' AND payload = '{}' AND NOT private;
  END IF;
END;
$$;
UPDATE public.gas_stations SET status = 'PENDIENTE'
WHERE id = '13000000-0000-4000-8000-000000000015';
UPDATE public.gas_stations SET status = 'APROBADO'
WHERE id = '13000000-0000-4000-8000-000000000011';
UPDATE public.gas_stations SET status = 'SUSPENDIDO'
WHERE id = '13000000-0000-4000-8000-000000000011';
UPDATE public.fuel_prices SET price = 13.90, in_stock = false
WHERE station_id = '13000000-0000-4000-8000-000000000012' AND fuel_type = 'REGULAR';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.get_public_fuel_prices('REGULAR')) <> 2
    OR NOT EXISTS (SELECT 1 FROM public.get_public_fuel_prices('REGULAR') WHERE price = 13.90 AND NOT in_stock) THEN
    RAISE EXCEPTION 'Los cambios no se reflejaron en la consulta publica';
  END IF;
  IF EXISTS (SELECT 1 FROM gas13_notice_baseline) AND (
    SELECT count(*) FROM realtime.messages
    WHERE topic = 'gasope-public-fuel-prices' AND event = 'refresh' AND payload = '{}' AND NOT private
  ) <> (SELECT event_count + 2 FROM gas13_notice_baseline) THEN
    RAISE EXCEPTION 'Se esperaban exactamente los avisos de suspension y cambio de precio/stock';
  END IF;
END;
$$;
UPDATE public.gas_stations SET status = 'APROBADO'
WHERE id = '13000000-0000-4000-8000-000000000013';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.get_public_fuel_prices('REGULAR')
                 WHERE station_id = '13000000-0000-4000-8000-000000000013') THEN
    RAISE EXCEPTION 'La aprobacion no publico el precio';
  END IF;
  IF EXISTS (SELECT 1 FROM gas13_notice_baseline) AND (
    SELECT count(*) FROM realtime.messages
    WHERE topic = 'gasope-public-fuel-prices' AND event = 'refresh' AND payload = '{}' AND NOT private
  ) <> (SELECT event_count + 3 FROM gas13_notice_baseline) THEN
    RAISE EXCEPTION 'La aprobacion debe emitir exactamente un aviso adicional';
  END IF;
END;
$$;
ROLLBACK TO before_changes;
ROLLBACK;
