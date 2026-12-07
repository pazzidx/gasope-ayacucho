-- GAS-11 — Diagnóstico de catálogo para el Editor SQL de Supabase.
-- No lee filas de usuarios ni modifica permisos, políticas o datos.

SELECT jsonb_build_object(
  'authenticated_privileges', jsonb_build_object(
    'public_usage', pg_catalog.has_schema_privilege('authenticated', 'public', 'USAGE'),
    'subscriptions_select', pg_catalog.has_table_privilege('authenticated', 'public.subscriptions', 'SELECT'),
    'subscriptions_insert', pg_catalog.has_table_privilege('authenticated', 'public.subscriptions', 'INSERT'),
    'subscriptions_update', pg_catalog.has_table_privilege('authenticated', 'public.subscriptions', 'UPDATE'),
    'subscriptions_any_column_update', pg_catalog.has_any_column_privilege('authenticated', 'public.subscriptions', 'UPDATE'),
    'subscriptions_update_columns', (
      SELECT COALESCE(jsonb_agg(a.attname ORDER BY a.attnum), '[]'::jsonb)
      FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = 'public.subscriptions'::regclass AND a.attnum > 0 AND NOT a.attisdropped
        AND pg_catalog.has_column_privilege('authenticated', a.attrelid, a.attnum, 'UPDATE')
    ),
    'subscriptions_request_columns_insert', (
      SELECT bool_and(pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', column_name, 'INSERT'))
      FROM unnest(ARRAY['user_id', 'station_id', 'plan', 'price_pen', 'status']) AS required(column_name)
    ),
    'subscriptions_starts_at_insert', pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'starts_at', 'INSERT'),
    'subscriptions_ends_at_insert', pg_catalog.has_column_privilege('authenticated', 'public.subscriptions', 'ends_at', 'INSERT'),
    'profiles_id_select', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'id', 'SELECT'),
    'profiles_role_select', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'role', 'SELECT'),
    'profiles_role_update', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE'),
    'profiles_role_insert', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'role', 'INSERT'),
    'profiles_created_at_update', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'created_at', 'UPDATE'),
    'profiles_full_name_select', pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'full_name', 'SELECT'),
    'gas_stations_id_select', pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'id', 'SELECT'),
    'gas_stations_owner_id_select', pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'owner_id', 'SELECT'),
    'gas_stations_status_select', pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'SELECT'),
    'gas_stations_status_insert', pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'INSERT'),
    'gas_stations_status_update', pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', 'status', 'UPDATE'),
    'gas_stations_selector_columns_select', (
      SELECT bool_and(pg_catalog.has_column_privilege('authenticated', 'public.gas_stations', column_name, 'SELECT'))
      FROM unnest(ARRAY['name', 'district', 'status', 'created_at']) AS required(column_name)
    ),
    'is_super_admin_execute', pg_catalog.has_function_privilege('authenticated', 'public.is_super_admin()', 'EXECUTE')
  ),
  'role_registration_rpc', (
    SELECT jsonb_build_object(
      'authenticated_execute', pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'security_definer', p.prosecdef
    )
    FROM pg_catalog.pg_proc p
    WHERE p.oid = pg_catalog.to_regprocedure('public.set_initial_registration_role(public.user_role)')
  ),
  'constraints', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', c.conname,
      'definition', pg_catalog.pg_get_constraintdef(c.oid),
      'validated', c.convalidated
    ) ORDER BY c.conname), '[]'::jsonb)
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = 'public.subscriptions'::regclass AND c.contype = 'c'
  ),
  'columns', (
    SELECT jsonb_agg(to_jsonb(cols) ORDER BY cols.ordinal_position)
    FROM (
      SELECT ordinal_position, column_name, data_type, udt_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'subscriptions'
    ) cols
  ),
  'rls', (
    SELECT jsonb_build_object('enabled', relrowsecurity, 'forced', relforcerowsecurity)
    FROM pg_catalog.pg_class
    WHERE oid = 'public.subscriptions'::regclass
  ),
  'policies', (
    SELECT COALESCE(jsonb_agg(to_jsonb(policies) ORDER BY policies.policyname), '[]'::jsonb)
    FROM (
      SELECT policyname, permissive, cmd, roles, qual, with_check
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename = 'subscriptions'
    ) policies
  ),
  'related_tables', (
    SELECT jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'rls_enabled', c.relrowsecurity,
      'read_policies', (
        SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.policyname), '[]'::jsonb)
        FROM pg_catalog.pg_policies p
        WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.cmd IN ('SELECT', 'ALL')
      )
    ) ORDER BY c.relname)
    FROM pg_catalog.pg_class c
    WHERE c.oid IN ('public.profiles'::regclass, 'public.gas_stations'::regclass)
  )
) AS gas_11_audit;
