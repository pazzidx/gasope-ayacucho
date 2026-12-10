-- SQL Editor del proyecto irrymydhhgqgryayqcka, únicamente al terminar las pruebas.
-- El agente debe haber eliminado los objetos de prueba mediante la API de Storage.
BEGIN;
SET LOCAL lock_timeout = '5s';
UPDATE public.profiles AS p SET role = 'CONDUCTOR', role_assigned_at = now()
FROM auth.users AS u
WHERE u.id = p.id AND u.email = p.email AND p.role <> 'CONDUCTOR'
  AND p.email IN ('gasope-r2-qa-grifo-8722@example.com', 'gasope-r2-qa-supervisor-8722@example.com');
COMMIT;

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15s';

DO $$
DECLARE
  qa_station constant uuid := '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed';
  qa_emails constant text[] := ARRAY['gasope-r2-qa-grifo-8722@example.com', 'gasope-r2-qa-supervisor-8722@example.com',
    'gasope-r2-qa-conductor-8722@example.com', 'gasope-release2-qa-e31c44b6@example.com',
    'gasope-release2-qa-f5e260d6@example.com'];
  qa_users uuid[];
  qa_owner uuid;
  related_fk record;
  related_ids uuid[];
  matches_reference boolean;
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO qa_users FROM auth.users WHERE email = ANY(qa_emails);
  SELECT id INTO qa_owner FROM auth.users WHERE email = qa_emails[1];

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = ANY(qa_users)
    AND (email <> ALL(qa_emails) OR role <> 'CONDUCTOR')) THEN
    RAISE EXCEPTION 'Hay un perfil con correo o rol inesperado. Se cancela la limpieza.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.gas_stations WHERE id = qa_station AND (
    owner_id IS DISTINCT FROM qa_owner OR ruc <> '00000008722'
    OR name <> '[QA R2 8722] ESTACIÓN NO COMERCIAL' OR status = 'APROBADO')) THEN
    RAISE EXCEPTION 'La estación ya no coincide con la ficha privada de prueba. Se cancela la limpieza.';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects o WHERE
    (o.bucket_id = 'gasope-media' AND o.name LIKE 'stations/' || qa_station::text || '/%')
    OR to_jsonb(o)->>'owner_id' IN (SELECT unnest(qa_users)::text)
    OR to_jsonb(o)->>'owner' IN (SELECT unnest(qa_users)::text)) THEN
    RAISE EXCEPTION 'Quedan objetos de las cuentas de prueba. Elimínalos mediante Storage antes de continuar.';
  END IF;

  DELETE FROM public.route_ads WHERE created_by = ANY(qa_users) AND business_name = '[QA R2 8722] ANUNCIO NO COMERCIAL';
  DELETE FROM public.subscriptions WHERE user_id = qa_owner AND station_id = qa_station;
  DELETE FROM public.station_information_reports WHERE station_id = qa_station AND user_id = ANY(qa_users);
  DELETE FROM public.price_confirmations WHERE station_id = qa_station AND user_id = ANY(qa_users);
  DELETE FROM public.fuel_prices WHERE station_id = qa_station AND updated_by = qa_owner;

  -- Rechaza referencias ajenas a la prueba antes de permitir borrados en cascada.
  FOR related_fk IN
    SELECT f.conrelid::regclass AS relation, f.confrelid, f.conkey, a.attname AS field
    FROM pg_constraint f JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = f.conkey[1]
    WHERE f.contype = 'f' AND f.confrelid IN ('public.gas_stations'::regclass, 'public.profiles'::regclass)
      AND f.conrelid <> 'public.gas_stations'::regclass
  LOOP
    IF cardinality(related_fk.conkey) <> 1 THEN
      RAISE EXCEPTION 'Referencia compuesta inesperada en %. Se cancela la limpieza.', related_fk.relation;
    END IF;
    related_ids := CASE WHEN related_fk.confrelid = 'public.gas_stations'::regclass
      THEN ARRAY[qa_station] ELSE qa_users END;
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %I = ANY ($1))', related_fk.relation, related_fk.field)
      INTO matches_reference USING related_ids;
    IF matches_reference THEN
      RAISE EXCEPTION 'Referencia fuera del alcance en %. Se cancela la limpieza.', related_fk.relation;
    END IF;
  END LOOP;

  DELETE FROM public.gas_stations WHERE id = qa_station AND owner_id = qa_owner;
  IF EXISTS (SELECT 1 FROM public.gas_stations WHERE owner_id = ANY(qa_users)
    OR reviewed_by = ANY(qa_users) OR seal_reviewed_by = ANY(qa_users)) THEN
    RAISE EXCEPTION 'Una cuenta de prueba sigue vinculada a otra estación. Se cancela la limpieza.';
  END IF;
  DELETE FROM auth.users WHERE id = ANY(qa_users) AND email = ANY(qa_emails);
END;
$$;

SELECT jsonb_build_object(
  'estacion_restante', EXISTS (SELECT 1 FROM public.gas_stations WHERE id = '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed'),
  'cuentas_restantes', (SELECT count(*) FROM auth.users WHERE email IN (
    'gasope-r2-qa-grifo-8722@example.com', 'gasope-r2-qa-supervisor-8722@example.com',
    'gasope-r2-qa-conductor-8722@example.com', 'gasope-release2-qa-e31c44b6@example.com',
    'gasope-release2-qa-f5e260d6@example.com'))
) AS limpieza;
COMMIT;
