-- Ejecutar como consulta única antes de las migraciones. Descargar el CSV en privado.
WITH tablas(esquema, nombre) AS (
  VALUES ('public', 'profiles'), ('public', 'gas_stations'), ('public', 'fuel_prices'),
    ('public', 'price_confirmations'), ('public', 'flash_offers'), ('public', 'route_ads'),
    ('public', 'subscriptions'), ('storage', 'buckets'), ('storage', 'objects')
), relaciones AS (
  SELECT t.*, t.esquema || '.' || t.nombre AS objeto, c.oid, c.relacl, c.relowner,
    c.relrowsecurity, c.relforcerowsecurity
  FROM tablas t JOIN pg_namespace n ON n.nspname = t.esquema
  JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = t.nombre
), funciones AS (
  SELECT p.*, 'public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS objeto
  FROM pg_proc p
  WHERE p.oid IN (
    to_regprocedure('public.sync_geography_point()'),
    to_regprocedure('public.set_initial_registration_role(public.user_role)'),
    to_regprocedure('public.get_public_fuel_prices(public.fuel_type)'),
    to_regprocedure('public.get_nearby_route_ads(double precision,double precision,integer)'))
), permisos(tipo, objeto, columna, dador, receptor, privilegio, delegable) AS (
  SELECT 'table', t.objeto, NULL::text, g.grantor, g.grantee, g.privilege_type, g.is_grantable
  FROM relaciones t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl, acldefault('r', t.relowner))) g
  WHERE t.esquema = 'public'
  UNION ALL
  SELECT 'column', t.objeto, a.attname, g.grantor, g.grantee, g.privilege_type, g.is_grantable
  FROM relaciones t JOIN pg_attribute a ON a.attrelid = t.oid
  CROSS JOIN LATERAL aclexplode(a.attacl) g
  WHERE t.esquema = 'public' AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT 'function', f.objeto, NULL, g.grantor, g.grantee, g.privilege_type, g.is_grantable
  FROM funciones f CROSS JOIN LATERAL aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) g
  UNION ALL
  SELECT 'schema', 'public', NULL, g.grantor, g.grantee, g.privilege_type, g.is_grantable
  FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) g
  WHERE n.nspname = 'public'
), datos(objeto, filas) AS (
  SELECT 'public.profiles', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.profiles t
  UNION ALL
  SELECT 'public.gas_stations', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.gas_stations t
  UNION ALL
  SELECT 'public.fuel_prices', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.fuel_prices t
  UNION ALL
  SELECT 'public.price_confirmations', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.price_confirmations t
  UNION ALL
  SELECT 'public.flash_offers', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.flash_offers t
  UNION ALL
  SELECT 'public.route_ads', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.route_ads t
  UNION ALL
  SELECT 'public.subscriptions', coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.subscriptions t
), copia AS (
  SELECT jsonb_build_object(
    'formato', 'gasope-release-2-respaldo-parcial-v1',
    'fecha', statement_timestamp(), 'base', current_database(), 'rol', current_user,
    'antes_de_r2', to_regclass('public.release_2_settings') IS NULL
      AND to_regclass('public.station_information_reports') IS NULL
      AND NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'gasope-media'),
    'conteos', (SELECT jsonb_object_agg(objeto, jsonb_array_length(filas)) FROM datos),
    'tablas', (SELECT jsonb_object_agg(t.objeto, jsonb_build_object(
      'propietario', pg_get_userbyid(t.relowner), 'rls', t.relrowsecurity, 'rls_forzado', t.relforcerowsecurity,
      'columnas', (SELECT jsonb_agg(jsonb_build_object(
        'nombre', a.attname, 'tipo', format_type(a.atttypid, a.atttypmod),
        'default', pg_get_expr(d.adbin, d.adrelid), 'obligatoria', a.attnotnull, 'generada', a.attgenerated
      ) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped),
      'restricciones', (SELECT coalesce(jsonb_object_agg(k.conname, pg_get_constraintdef(k.oid)), '{}'::jsonb)
        FROM pg_constraint k WHERE k.conrelid = t.oid)
    )) FROM relaciones t WHERE t.esquema = 'public'),
    'funciones', (SELECT jsonb_object_agg(f.objeto, jsonb_build_object(
      'propietario', pg_get_userbyid(f.proowner), 'definicion', pg_get_functiondef(f.oid),
      'ajustes', f.proconfig
    )) FROM funciones f),
    'politicas', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'tabla', t.objeto, 'nombre', p.policyname, 'modo', p.permissive,
      'operacion', p.cmd, 'roles', to_jsonb(p.roles), 'using', p.qual, 'check', p.with_check
    ) ORDER BY t.objeto, p.policyname), '[]'::jsonb)
    FROM relaciones t JOIN pg_policies p ON p.schemaname = t.esquema AND p.tablename = t.nombre),
    'triggers', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'tabla', t.objeto, 'nombre', g.tgname, 'estado', g.tgenabled, 'definicion', pg_get_triggerdef(g.oid)
    ) ORDER BY t.objeto, g.tgname), '[]'::jsonb)
    FROM relaciones t JOIN pg_trigger g ON g.tgrelid = t.oid WHERE NOT g.tgisinternal),
    'permisos', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'tipo', g.tipo, 'objeto', g.objeto, 'columna', g.columna, 'dador', pg_get_userbyid(g.dador),
      'receptor', CASE WHEN g.receptor = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(g.receptor) END,
      'privilegio', g.privilegio, 'delegable', g.delegable
    ) ORDER BY g.tipo, g.objeto, g.columna, g.receptor, g.privilegio), '[]'::jsonb) FROM permisos g)
  ) AS estructura
), paquetes AS (
  SELECT estructura, jsonb_build_object(
    'formato', estructura -> 'formato', 'fecha', estructura -> 'fecha',
    'base', estructura -> 'base', 'antes_de_r2', estructura -> 'antes_de_r2',
    'conteos', estructura -> 'conteos',
    'tablas', (SELECT jsonb_object_agg(key, jsonb_build_object('columnas', value -> 'columnas'))
      FROM jsonb_each(estructura -> 'tablas')),
    'datos', (SELECT jsonb_object_agg(objeto, filas) FROM datos)
  ) AS datos
  FROM copia
)
SELECT md5(estructura::text) AS firma_estructura, estructura::text AS estructura,
  md5(datos::text) AS firma_datos, datos::text AS datos
FROM paquetes;
