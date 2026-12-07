-- Ejecutar íntegro antes y después del parche. Solo lee metadatos de PostgreSQL.

WITH inspected_tables AS (
  SELECT c.oid, n.nspname AS schema_name, c.relname AS table_name,
    c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE (n.nspname = 'public' AND c.relname IN ('profiles','gas_stations','fuel_prices','subscriptions'))
     OR (n.nspname = 'auth' AND c.relname = 'users')
), client_roles AS (
  SELECT rolname FROM pg_catalog.pg_roles WHERE rolname IN ('anon','authenticated')
), accesses AS (
  SELECT t.schema_name, t.table_name, r.rolname,
    pg_catalog.has_schema_privilege(r.rolname, t.schema_name, 'USAGE') AS schema_usage,
    ARRAY(SELECT privilege FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) AS p(privilege)
      WHERE pg_catalog.has_table_privilege(r.rolname, t.oid, privilege)) AS table_privileges,
    (SELECT jsonb_object_agg(p.privilege, ARRAY(
      SELECT a.attname FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
        AND pg_catalog.has_column_privilege(r.rolname, t.oid, a.attnum, p.privilege)
      ORDER BY a.attnum
    )) FROM unnest(ARRAY['SELECT','INSERT','UPDATE']) AS p(privilege)) AS effective_columns
  FROM inspected_tables t CROSS JOIN client_roles r
), policies AS (
  SELECT p.* FROM pg_catalog.pg_policies p
  JOIN inspected_tables t ON p.schemaname = t.schema_name AND p.tablename = t.table_name
), expected_functions(signature) AS (
  VALUES ('public.get_public_fuel_prices(public.fuel_type)'),
    ('public.notify_public_fuel_prices()'),
    ('realtime.send(jsonb,text,text,boolean)')
), function_state AS (
  SELECT f.signature, p.oid IS NOT NULL AS present, p.prosecdef AS security_definer,
    p.proconfig AS settings, pg_catalog.pg_get_userbyid(p.proowner) AS owner,
    CASE WHEN p.oid IS NOT NULL THEN pg_catalog.pg_get_function_result(p.oid) END AS result,
    EXISTS (
      SELECT 1 FROM pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
      WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
    ) AS public_execute,
    (SELECT jsonb_object_agg(r.rolname, pg_catalog.has_function_privilege(r.rolname, p.oid, 'EXECUTE'))
     FROM client_roles r) AS client_execute
  FROM expected_functions f
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(f.signature)
), triggers AS (
  SELECT t.schema_name, t.table_name, g.tgname, g.tgenabled,
    pg_catalog.pg_get_triggerdef(g.oid) AS definition
  FROM inspected_tables t JOIN pg_catalog.pg_trigger g ON g.tgrelid = t.oid
  WHERE NOT g.tgisinternal
)
SELECT jsonb_build_object(
  'baseline_fingerprint', md5(jsonb_build_object(
    'tables', (SELECT jsonb_agg(to_jsonb(t) - 'oid' ORDER BY schema_name, table_name) FROM inspected_tables t),
    'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname, tablename, policyname) FROM policies p),
    'privileges', (SELECT jsonb_agg(to_jsonb(a) ORDER BY schema_name, table_name, rolname) FROM accesses a),
    'prior_triggers', (SELECT jsonb_agg(to_jsonb(g) ORDER BY schema_name, table_name, tgname) FROM triggers g
      WHERE tgname NOT IN ('trg_public_fuel_prices_changed', 'trg_public_fuel_stations_changed'))
  )::text),
  'tables', (SELECT jsonb_agg(to_jsonb(t) - 'oid' ORDER BY schema_name, table_name) FROM inspected_tables t),
  'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname, tablename, policyname) FROM policies p),
  'client_table_and_column_privileges', (SELECT jsonb_agg(to_jsonb(a) ORDER BY schema_name, table_name, rolname) FROM accesses a),
  'private_column_grants_to_review', (SELECT coalesce(jsonb_agg(jsonb_build_object(
    'table', a.table_name, 'role', a.rolname, 'column', restricted.column_name
  ) ORDER BY a.table_name, a.rolname, restricted.column_name), '[]'::jsonb)
    FROM accesses a
    JOIN (VALUES ('gas_stations','owner_id'),('gas_stations','ruc'),('gas_stations','phone'),
      ('gas_stations','qr_code_token'),('gas_stations','reviewed_by'),('gas_stations','rejection_reason'),
      ('fuel_prices','updated_by')) AS restricted(table_name,column_name) USING (table_name)
    WHERE (a.effective_columns -> 'SELECT') ? restricted.column_name),
  'functions', (SELECT jsonb_agg(to_jsonb(f) ORDER BY signature) FROM function_state f),
  'comparator_triggers', (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY tgname), '[]'::jsonb) FROM triggers g
    WHERE tgname IN ('trg_public_fuel_prices_changed', 'trg_public_fuel_stations_changed')),
  'realtime_publications', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY pubname, schemaname, tablename), '[]'::jsonb)
    FROM pg_catalog.pg_publication_tables p
    WHERE (schemaname = 'realtime' AND (tablename = 'messages' OR tablename LIKE 'messages_%'))
       OR (schemaname = 'public' AND tablename IN ('gas_stations','fuel_prices')))
) AS gas_13_audit;
