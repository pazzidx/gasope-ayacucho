-- Plantilla. Generar la versión ejecutable con release-2-recovery.py.
-- Usar solo para volver a Sprint 1 conservando los registros nuevos.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, extensions, public, pg_temp;

DO $gasope_rollback$
DECLARE
  copia jsonb := __RESPALDO_JSON__::jsonb;
  firma text := __RESPALDO_FIRMA__;
  tablas constant text[] := ARRAY['public.gas_stations','public.fuel_prices','public.price_confirmations',
    'public.profiles','public.route_ads','public.subscriptions'];
  tabla text;
  columnas text;
  elemento jsonb;
  funcion record;
  politica record;
  roles text;
  receptor text;
  destino text;
  privilegio text;
  restauradas integer := 0;
BEGIN
  IF copia ->> 'formato' IS DISTINCT FROM 'gasope-release-2-respaldo-parcial-v1'
    OR copia ->> 'antes_de_r2' IS DISTINCT FROM 'true' OR md5(copia::text) IS DISTINCT FROM firma
    OR copia ->> 'base' IS DISTINCT FROM current_database()
    OR (SELECT count(*) FROM jsonb_each(copia -> 'funciones')) <> 4 THEN
    RAISE EXCEPTION 'El respaldo anterior a R2 falta o no coincide con la firma';
  END IF;

  -- Evita restaurar un CHECK anterior sobre categorías que aparecieron después.
  IF EXISTS (SELECT 1 FROM public.route_ads
    WHERE category NOT IN ('TALLER','AUTOPARTES','LLANTERIA','LUBRICENTRO','OTRO')) THEN
    RAISE EXCEPTION 'Existen categorías posteriores a Sprint 1. Se necesita una conciliación antes de revertir';
  END IF;

  DROP TRIGGER IF EXISTS release_2_station_identity ON public.gas_stations;
  DROP TRIGGER IF EXISTS release_2_station_details ON public.gas_stations;
  DROP TRIGGER IF EXISTS release_2_stamp_price ON public.fuel_prices;
  DROP TRIGGER IF EXISTS release_2_legacy_feedback ON public.price_confirmations;

  FOR politica IN SELECT * FROM (VALUES
    ('public.gas_stations','release_2_station_private'), ('public.fuel_prices','release_2_fuel_private'),
    ('public.price_confirmations','release_2_confirmation_private'),
    ('public.price_confirmations','release_2_confirmation_legacy_insert'),
    ('public.route_ads','release_2_ads_read'),
    ('storage.objects','release_2_media_read'), ('storage.objects','release_2_media_insert'),
    ('storage.objects','release_2_media_delete')
  ) AS reglas(objeto, nombre)
  LOOP
    IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = to_regclass(politica.objeto) AND polname = politica.nombre) THEN
      EXECUTE format('DROP POLICY %I ON %s', politica.nombre, politica.objeto);
    END IF;
  END LOOP;

  -- Conserva las columnas, tablas y archivos nuevos. Retira su acceso de aplicación.
  FOREACH tabla IN ARRAY ARRAY['public.release_2_settings','public.station_information_reports'] LOOP
    IF to_regclass(tabla) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC, anon, authenticated', tabla);
      SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO columnas
      FROM pg_attribute WHERE attrelid = to_regclass(tabla) AND attnum > 0 AND NOT attisdropped;
      EXECUTE format('REVOKE ALL (%s) ON TABLE %s FROM PUBLIC, anon, authenticated', columnas, tabla);
    END IF;
  END LOOP;

  FOR funcion IN SELECT p.oid::regprocedure AS identificador
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'release_2_normalize_label','release_2_can_manage_station','release_2_station_is_public',
      'release_2_check_station','release_2_check_station_details','release_2_stamp_price',
      'release_2_feedback_delay','release_2_validate_legacy_feedback','submit_price_feedback',
      'release_2_seal_state','manage_release_2_station','resolve_release_2_report','set_release_2_user_role',
      'get_release_2_stations','get_release_2_station','get_release_2_managed_seal',
      'get_release_2_ad_rate','submit_release_2_ad','review_release_2_ad','release_2_media_access',
      'get_release_2_ads','manage_release_2_subscription','report_release_2_station','resolve_release_2_station_report')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', funcion.identificador);
  END LOOP;

  ALTER TABLE public.route_ads DROP CONSTRAINT IF EXISTS release_2_ads_approved_window;
  ALTER TABLE public.route_ads DROP CONSTRAINT route_ads_category_check;
  EXECUTE 'ALTER TABLE public.route_ads ADD CONSTRAINT route_ads_category_check '
    || (copia #>> '{tablas,public.route_ads,restricciones,route_ads_category_check}');

  FOR funcion IN SELECT key AS nombre, value AS datos FROM jsonb_each(copia -> 'funciones')
  LOOP
    EXECUTE format('ALTER FUNCTION %s RESET ALL', funcion.nombre);
    EXECUTE funcion.datos ->> 'definicion';
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', funcion.nombre);
  END LOOP;

  FOR elemento IN SELECT p FROM jsonb_array_elements(copia -> 'politicas') p
    WHERE p ->> 'tabla' || '.' || (p ->> 'nombre') IN (
      'public.gas_stations.gas_stations_public_read','public.gas_stations.gas_stations_owner_insert',
      'public.gas_stations.gas_stations_owner_update','public.fuel_prices.fuel_prices_public_read',
      'public.fuel_prices.fuel_prices_owner_insert','public.fuel_prices.fuel_prices_owner_update',
      'public.flash_offers.flash_offers_public_read','public.price_confirmations.price_confirmations_public_read',
      'public.price_confirmations.price_confirmations_insert_antispam','public.profiles.profiles_update_own',
      'public.route_ads.route_ads_public_read','public.route_ads.route_ads_admin_write')
  LOOP
    SELECT string_agg(CASE WHEN r = 'public' THEN 'PUBLIC' ELSE quote_ident(r) END, ', ')
      INTO roles FROM jsonb_array_elements_text(elemento -> 'roles') r;
    EXECUTE format('DROP POLICY IF EXISTS %I ON %s', elemento ->> 'nombre', elemento ->> 'tabla');
    EXECUTE format('CREATE POLICY %I ON %s AS %s FOR %s TO %s%s%s',
      elemento ->> 'nombre', elemento ->> 'tabla', elemento ->> 'modo', elemento ->> 'operacion', roles,
      coalesce(' USING (' || (elemento ->> 'using') || ')', ''),
      coalesce(' WITH CHECK (' || (elemento ->> 'check') || ')', ''));
    restauradas := restauradas + 1;
  END LOOP;
  IF restauradas <> 12 THEN RAISE EXCEPTION 'El respaldo no contiene las doce políticas de Sprint 1'; END IF;

  REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
  FOREACH tabla IN ARRAY tablas LOOP
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC, anon, authenticated', tabla);
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO columnas
    FROM pg_attribute WHERE attrelid = to_regclass(tabla) AND attnum > 0 AND NOT attisdropped;
    EXECUTE format('REVOKE ALL (%s) ON TABLE %s FROM PUBLIC, anon, authenticated', columnas, tabla);
  END LOOP;

  FOR elemento IN SELECT p FROM jsonb_array_elements(copia -> 'permisos') p
    WHERE p ->> 'receptor' IN ('PUBLIC', 'anon', 'authenticated') AND (
      ((p ->> 'tipo') IN ('table','column') AND (p ->> 'objeto') = ANY(tablas))
      OR ((p ->> 'tipo') = 'function' AND (copia -> 'funciones') ? (p ->> 'objeto'))
      OR ((p ->> 'tipo') = 'schema' AND p ->> 'objeto' = 'public' AND p ->> 'privilegio' = 'CREATE'))
  LOOP
    privilegio := elemento ->> 'privilegio';
    IF privilegio NOT IN ('SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN','EXECUTE','CREATE') THEN
      RAISE EXCEPTION 'Privilegio inesperado en el respaldo';
    END IF;
    receptor := CASE WHEN elemento ->> 'receptor' = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(elemento ->> 'receptor') END;
    destino := CASE elemento ->> 'tipo'
      WHEN 'function' THEN 'FUNCTION ' || (elemento ->> 'objeto')
      WHEN 'schema' THEN 'SCHEMA public'
      ELSE 'TABLE ' || (elemento ->> 'objeto') END;
    IF elemento ->> 'tipo' = 'column' THEN privilegio := privilegio || format(' (%I)', elemento ->> 'columna'); END IF;
    EXECUTE format('GRANT %s ON %s TO %s%s', privilegio, destino, receptor,
      CASE WHEN (elemento ->> 'delegable')::boolean THEN ' WITH GRANT OPTION' ELSE '' END);
  END LOOP;
END
$gasope_rollback$;

COMMIT;
