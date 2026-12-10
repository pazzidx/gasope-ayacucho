-- Solo lectura. Ejecutar como revisor con visibilidad sobre el catálogo y los registros.
-- Los resultados de diagnóstico contienen identificadores internos. No publicar la salida.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL search_path = pg_catalog, extensions, public, pg_temp;

SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN (
  'profiles','gas_stations','fuel_prices','price_confirmations','flash_offers','route_ads','subscriptions',
  'release_2_settings','station_information_reports')
ORDER BY table_name, ordinal_position;

SELECT c.relname, c.relrowsecurity, p.policyname, p.roles, p.cmd, p.qual, p.with_check
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname
WHERE (n.nspname = 'public' AND c.relname IN ('profiles','gas_stations','fuel_prices','price_confirmations',
  'flash_offers','route_ads','subscriptions','release_2_settings','station_information_reports'))
  OR (n.nspname = 'storage' AND c.relname = 'objects')
ORDER BY n.nspname, c.relname, p.policyname;

SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
  p.prosecdef AS security_definer, p.proconfig, p.proacl, pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND (p.proname IN (
  'handle_new_user','is_super_admin','sync_geography_point','set_initial_registration_role','get_public_fuel_prices',
  'get_nearby_route_ads','notify_public_fuel_prices','check_subscription_request_conflict')
  OR p.proname LIKE '%release_2%' OR p.proname = 'submit_price_feedback')
ORDER BY p.proname;

SELECT table_schema, table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema IN ('public', 'storage') AND grantee IN ('anon','authenticated','PUBLIC')
ORDER BY table_schema, table_name, grantee, privilege_type;

SELECT table_name, column_name, grantee, privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public' AND grantee IN ('anon','authenticated','PUBLIC')
  AND table_name IN ('profiles','gas_stations','fuel_prices','price_confirmations','route_ads','subscriptions')
ORDER BY table_name, column_name, grantee, privilege_type;

SELECT c.relname AS table_name, k.conname AS constraint_name, k.convalidated,
  pg_get_constraintdef(k.oid) AS definition
FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('profiles','gas_stations','fuel_prices',
  'price_confirmations','flash_offers','route_ads','subscriptions','release_2_settings','station_information_reports')
ORDER BY c.relname, k.conname;

SELECT id, public, file_size_limit FROM storage.buckets WHERE id = 'gasope-media';

SELECT event_object_table, trigger_name, event_manipulation, action_statement
FROM information_schema.triggers WHERE event_object_schema IN ('public', 'auth', 'storage')
ORDER BY event_object_table, trigger_name, event_manipulation;

SELECT status, count(*) FROM public.gas_stations GROUP BY status ORDER BY status;
SELECT id, name, district, status, latitude, longitude, reviewed_at,
  array_remove(ARRAY[
    CASE WHEN name ~* '(prueba|fictici|simulad|demo|test)' OR ruc ~ '^0{5}' THEN 'revisar origen de prueba' END,
    CASE WHEN length(btrim(name)) < 3 OR length(btrim(address)) < 5 THEN 'ficha incompleta' END,
    CASE WHEN NOT ST_DWithin(location, ST_SetSRID(ST_MakePoint(-74.2258, -13.1606), 4326)::geography, 45000)
      THEN 'coordenadas fuera del alcance de rutas' END,
    CASE WHEN status = 'PENDIENTE' OR (status = 'APROBADO' AND reviewed_at IS NULL) THEN 'revisar aprobación' END
  ], NULL) AS indicios
FROM public.gas_stations ORDER BY status, district, id;

SELECT array_agg(id ORDER BY id) AS candidatos, district, lower(btrim(name)) AS nombre, lower(btrim(address)) AS direccion
FROM public.gas_stations GROUP BY district, lower(btrim(name)), lower(btrim(address)) HAVING count(*) > 1;

-- Coordenadas cercanas pueden corresponder a dos establecimientos legítimos.
SELECT a.id AS candidato_a, b.id AS candidato_b, ST_Distance(a.location, b.location) AS metros
FROM public.gas_stations a JOIN public.gas_stations b ON a.id < b.id AND ST_DWithin(a.location, b.location, 20);

WITH referencia AS (
  SELECT fuel_type, count(*) AS muestras, percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS mediana
  FROM public.fuel_prices WHERE in_stock GROUP BY fuel_type
)
SELECT f.station_id, f.fuel_type, f.price, f.in_stock, f.updated_at, r.mediana,
  f.updated_at < now() - interval '72 hours' AS revisar_antiguedad,
  coalesce(r.muestras >= 4 AND (f.price < r.mediana * 0.65 OR f.price > r.mediana * 1.5), false) AS revisar_atipico
FROM public.fuel_prices f LEFT JOIN referencia r USING (fuel_type)
ORDER BY f.fuel_type, f.updated_at;

SELECT plan, price_pen, status, count(*) FROM public.subscriptions GROUP BY plan, price_pen, status ORDER BY plan, status;
SELECT is_active, count(*) FILTER (WHERE ends_at IS NULL) AS sin_fin, count(*) AS total
FROM public.route_ads GROUP BY is_active;
ROLLBACK;
