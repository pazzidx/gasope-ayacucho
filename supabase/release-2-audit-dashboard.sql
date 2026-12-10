-- Supabase SQL Editor · Auditoría previa al Release 2
-- Ejecutar la consulta completa de solo lectura. Exportar las cuatro columnas.

WITH objetivos(esquema, tabla) AS (
  VALUES
    ('public', 'profiles'), ('public', 'gas_stations'), ('public', 'fuel_prices'),
    ('public', 'price_confirmations'), ('public', 'flash_offers'), ('public', 'route_ads'),
    ('public', 'subscriptions'), ('public', 'release_2_settings'), ('public', 'station_information_reports'),
    ('auth', 'users'), ('storage', 'buckets'), ('storage', 'objects'), ('realtime', 'messages'),
    ('supabase_migrations', 'schema_migrations')
), relaciones AS (
  SELECT o.*, o.esquema || '.' || o.tabla AS objeto, c.oid, c.relowner, c.relrowsecurity,
    c.relforcerowsecurity, c.relacl
  FROM objetivos o
  LEFT JOIN pg_namespace n ON n.nspname = o.esquema
  LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = o.tabla
    AND c.relkind IN ('r', 'p')
), informe(seccion, objeto, detalle) AS (
  SELECT '01_entorno', current_database()::text,
    jsonb_build_object('rol', current_user, 'postgres', current_setting('server_version'),
      'fecha_servidor', statement_timestamp(), 'sesion_read_only', current_setting('transaction_read_only'),
      'puede_crear_en_public', has_schema_privilege(current_user, 'public', 'CREATE'))
  UNION ALL
  SELECT '02_tablas', t.objeto,
    jsonb_build_object('existe', t.oid IS NOT NULL, 'propietario', pg_get_userbyid(t.relowner),
      'puede_actuar_como_propietario', pg_has_role(current_user, t.relowner, 'USAGE'),
      'rls', t.relrowsecurity, 'rls_forzado', t.relforcerowsecurity,
      'puede_leer', has_table_privilege(current_user, t.oid, 'SELECT'))
  FROM relaciones t
  UNION ALL
  SELECT '03_columnas', t.objeto || '.' || a.attname,
    jsonb_build_object('tipo', format_type(a.atttypid, a.atttypmod),
      'obligatoria', a.attnotnull, 'tiene_default', a.atthasdef)
  FROM relaciones t JOIN pg_attribute a ON a.attrelid = t.oid
  WHERE t.esquema = 'public' AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT '04_restricciones', t.objeto || '.' || k.conname,
    jsonb_build_object('tipo', k.contype, 'validada', k.convalidated, 'definicion', pg_get_constraintdef(k.oid))
  FROM relaciones t JOIN pg_constraint k ON k.conrelid = t.oid
  WHERE t.esquema = 'public'
  UNION ALL
  SELECT '05_indices', t.objeto || '.' || c.relname,
    jsonb_build_object('valido', i.indisvalid, 'unico', i.indisunique, 'definicion', pg_get_indexdef(i.indexrelid))
  FROM relaciones t JOIN pg_index i ON i.indrelid = t.oid
    JOIN pg_class c ON c.oid = i.indexrelid
  WHERE t.esquema = 'public'
  UNION ALL
  SELECT '06_politicas', t.objeto || '.' || p.policyname,
    jsonb_build_object('operacion', p.cmd, 'modo', p.permissive, 'roles', to_jsonb(p.roles),
      'firma_using', md5(p.qual), 'firma_with_check', md5(p.with_check))
  FROM relaciones t JOIN pg_policies p ON p.schemaname = t.esquema AND p.tablename = t.tabla
  UNION ALL
  SELECT '07_permisos', t.objeto,
    jsonb_build_object('anon_select', has_table_privilege('anon', t.oid, 'SELECT'),
      'auth_select', has_table_privilege('authenticated', t.oid, 'SELECT'),
      'auth_insert_tabla', has_table_privilege('authenticated', t.oid, 'INSERT'),
      'auth_update_tabla', has_table_privilege('authenticated', t.oid, 'UPDATE'),
      'auth_delete_tabla', has_table_privilege('authenticated', t.oid, 'DELETE'),
      'columnas_con_grant', coalesce((SELECT jsonb_agg(jsonb_build_array(a.attname, g.grantee, g.privilege_type)
        ORDER BY a.attname, g.grantee, g.privilege_type)
        FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) g
        WHERE a.attrelid = t.oid AND NOT a.attisdropped
          AND g.grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)), '[]'::jsonb),
      'acl_tabla', t.relacl)
  FROM relaciones t WHERE t.oid IS NOT NULL AND t.esquema IN ('public', 'storage')
  UNION ALL
  SELECT '08_funciones', n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    jsonb_build_object('retorno', pg_get_function_result(p.oid), 'propietario', pg_get_userbyid(p.proowner),
      'puede_actuar_como_propietario', pg_has_role(current_user, p.proowner, 'USAGE'),
      'security_definer', p.prosecdef, 'firma_definicion', md5(pg_get_functiondef(p.oid)),
      'anon_execute', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'auth_execute', has_function_privilege('authenticated', p.oid, 'EXECUTE'))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.prokind IN ('f', 'p') AND (
    (n.nspname = 'public' AND (p.proname IN (
      'handle_new_user', 'is_super_admin', 'sync_geography_point', 'set_initial_registration_role',
      'get_public_fuel_prices', 'get_nearby_route_ads', 'notify_public_fuel_prices', 'check_subscription_request_conflict',
      'submit_price_feedback') OR p.proname ~ 'release_2'))
    OR (n.nspname = 'auth' AND p.proname = 'uid')
    OR (n.nspname = 'realtime' AND p.proname = 'send'))
  UNION ALL
  SELECT '09_triggers', t.objeto || '.' || g.tgname,
    jsonb_build_object('estado', g.tgenabled, 'funcion', g.tgfoid::regprocedure::text,
      'firma', md5(pg_get_triggerdef(g.oid)))
  FROM relaciones t JOIN pg_trigger g ON g.tgrelid = t.oid WHERE NOT g.tgisinternal
  UNION ALL
  SELECT '10_extensiones', x.extname,
    jsonb_build_object('version', x.extversion, 'esquema', n.nspname)
  FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace
  WHERE x.extname IN ('postgis', 'pgcrypto', 'uuid-ossp')
  UNION ALL
  SELECT '11_almacenamiento', 'gasope-media',
    jsonb_build_object('existe', EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'gasope-media'),
      'puede_leer_buckets', has_table_privilege(current_user, 'storage.buckets', 'SELECT'))
  UNION ALL
  SELECT '12_realtime', p.pubname,
    jsonb_build_object('publica_todo', p.puballtables, 'tablas_relevantes', coalesce((
      SELECT jsonb_agg(r.schemaname || '.' || r.tablename ORDER BY r.schemaname, r.tablename)
      FROM pg_publication_tables r
      WHERE r.pubname = p.pubname AND EXISTS (
        SELECT 1 FROM objetivos o WHERE o.esquema = r.schemaname AND o.tabla = r.tablename
      )
    ), '[]'::jsonb))
  FROM pg_publication p WHERE p.pubname LIKE 'supabase_realtime%'
)
SELECT seccion, objeto, detalle, count(*) OVER () AS total_filas
FROM informe
ORDER BY seccion, objeto;
