-- Ejecutar una sola vez en SQL Editor antes de las migraciones.
SELECT
  (SELECT p.with_check FROM pg_policies p
   WHERE p.schemaname = 'public' AND p.tablename = 'price_confirmations'
     AND p.policyname = 'price_confirmations_insert_antispam') AS regla_antispam,
  jsonb_build_object(
    'estaciones', (SELECT count(*) FROM public.gas_stations),
    'precios', (SELECT count(*) FROM public.fuel_prices),
    'confirmaciones', (SELECT count(*) FROM public.price_confirmations),
    'perfiles', (SELECT count(*) FROM public.profiles),
    'suscripciones', (SELECT count(*) FROM public.subscriptions),
    'ofertas_flash', (SELECT count(*) FROM public.flash_offers),
    'anuncios', (SELECT count(*) FROM public.route_ads)
  ) AS totales_previos,
  (SELECT jsonb_build_object(
     'vigentes', count(*) FILTER (WHERE is_active AND now() >= starts_at
       AND (ends_at IS NULL OR now() <= ends_at)),
     'vigentes_sin_vencimiento', count(*) FILTER (WHERE is_active AND now() >= starts_at
       AND ends_at IS NULL),
     'programados', count(*) FILTER (WHERE is_active AND now() < starts_at)
   ) FROM public.route_ads) AS anuncios_previos,
  has_table_privilege(current_user, 'storage.buckets', 'INSERT') AS puede_crear_fila_bucket,
  pg_has_role(current_user, to_regrole('supabase_storage_admin'), 'SET') AS puede_asumir_rol_storage;
