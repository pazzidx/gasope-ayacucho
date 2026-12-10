-- Ejecutar solo el SELECT correspondiente, después de aplicar esa migración.

-- 001 · Estaciones, perfiles y confirmaciones
SELECT jsonb_build_object(
  'migracion', '202612100001',
  'configuracion', (SELECT to_jsonb(s) FROM public.release_2_settings s WHERE singleton),
  'estaciones_publicadas', (SELECT count(*) FROM public.get_release_2_stations()),
  'precios_publicados_por_combustible', (
    SELECT jsonb_object_agg(fuel, (SELECT count(*) FROM public.get_public_fuel_prices(fuel)))
    FROM unnest(enum_range(NULL::public.fuel_type)) AS fuels(fuel)
  ),
  'rls_confirmaciones', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.price_confirmations'::regclass),
  'anon_puede_confirmar', has_function_privilege('anon',
    'public.submit_price_feedback(uuid,public.fuel_type,timestamptz,boolean,numeric,text)', 'EXECUTE'),
  'auth_puede_confirmar', has_function_privilege('authenticated',
    'public.submit_price_feedback(uuid,public.fuel_type,timestamptz,boolean,numeric,text)', 'EXECUTE'),
  'cliente_legado_puede_enviar_observacion',
    has_column_privilege('authenticated', 'public.price_confirmations', 'reported_price', 'INSERT'),
  'cliente_puede_fijar_version',
    has_column_privilege('authenticated', 'public.price_confirmations', 'observed_price_at', 'INSERT'),
  'proteccion_cliente_legado', EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.price_confirmations'::regclass
      AND tgname = 'release_2_legacy_feedback' AND tgenabled <> 'D'
  )
) AS verificacion;

-- 002 · Publicidad y Storage
SELECT jsonb_build_object(
  'migracion', '202612100002',
  'bucket', (SELECT jsonb_build_object('id', id, 'publico', public, 'limite_bytes', file_size_limit,
    'formatos', allowed_mime_types) FROM storage.buckets WHERE id = 'gasope-media'),
  'politicas_media', (SELECT coalesce(jsonb_object_agg(policyname, cmd), '{}'::jsonb)
    FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname IN
      ('release_2_media_read','release_2_media_insert','release_2_media_delete')),
  'tarifa_semanal', public.get_release_2_ad_rate(),
  'anuncios_publicados', (SELECT count(*) FROM public.get_release_2_ads()),
  'total_anuncios', (SELECT count(*) FROM public.route_ads)
) AS verificacion;

-- 003 · Administración de suscripciones
SELECT jsonb_build_object(
  'migracion', '202612100003',
  'funcion_invocadora', (SELECT NOT prosecdef
    FROM pg_proc WHERE oid = 'public.manage_release_2_subscription(uuid,text)'::regprocedure),
  'anon_puede_ejecutar', has_function_privilege('anon',
    'public.manage_release_2_subscription(uuid,text)', 'EXECUTE'),
  'rls_suscripciones', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.subscriptions'::regclass),
  'politicas_gas_11', (SELECT coalesce(jsonb_agg(policyname ORDER BY policyname), '[]'::jsonb)
    FROM pg_policies WHERE schemaname = 'public' AND tablename = 'subscriptions'),
  'total_suscripciones', (SELECT count(*) FROM public.subscriptions)
) AS verificacion;

-- 004 · Reportes de fichas
SELECT jsonb_build_object(
  'migracion', '202612100004',
  'rls_reportes', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.station_information_reports'::regclass),
  'anon_puede_reportar', has_function_privilege('anon',
    'public.report_release_2_station(uuid,text,text)', 'EXECUTE'),
  'auth_puede_reportar', has_function_privilege('authenticated',
    'public.report_release_2_station(uuid,text,text)', 'EXECUTE'),
  'cliente_puede_insertar_directo', has_table_privilege('authenticated', 'public.station_information_reports', 'INSERT'),
  'cliente_puede_leer_autor', has_column_privilege('authenticated', 'public.station_information_reports', 'user_id', 'SELECT'),
  'registros_existentes', jsonb_build_object(
    'estaciones', (SELECT count(*) FROM public.gas_stations),
    'precios', (SELECT count(*) FROM public.fuel_prices),
    'confirmaciones', (SELECT count(*) FROM public.price_confirmations),
    'perfiles', (SELECT count(*) FROM public.profiles),
    'suscripciones', (SELECT count(*) FROM public.subscriptions),
    'ofertas_flash', (SELECT count(*) FROM public.flash_offers),
    'anuncios', (SELECT count(*) FROM public.route_ads)
  )
) AS verificacion;
