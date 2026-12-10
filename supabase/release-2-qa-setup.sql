-- SQL Editor del proyecto irrymydhhgqgryayqcka. Ejecutar una sola vez.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15s';

DO $$
DECLARE
  qa_owner uuid;
  qa_admin uuid;
  qa_driver uuid;
  qa_station constant uuid := '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed';
BEGIN
  SELECT p.id INTO STRICT qa_owner FROM public.profiles p JOIN auth.users u USING (id)
    WHERE p.email = 'gasope-r2-qa-grifo-8722@example.com' AND u.email = p.email
      AND p.role = 'CONDUCTOR' AND p.role_assigned_at IS NULL
      AND u.created_at > now() - interval '24 hours';
  SELECT p.id INTO STRICT qa_admin FROM public.profiles p JOIN auth.users u USING (id)
    WHERE p.email = 'gasope-r2-qa-supervisor-8722@example.com' AND u.email = p.email
      AND p.role = 'CONDUCTOR' AND p.role_assigned_at IS NULL
      AND u.created_at > now() - interval '24 hours';
  SELECT p.id INTO STRICT qa_driver FROM public.profiles p JOIN auth.users u USING (id)
    WHERE p.email = 'gasope-r2-qa-conductor-8722@example.com' AND u.email = p.email
      AND p.role = 'CONDUCTOR' AND p.role_assigned_at IS NULL
      AND u.created_at > now() - interval '24 hours';

  IF EXISTS (SELECT 1 FROM public.gas_stations WHERE id = qa_station
    OR ruc = '00000008722' OR owner_id IN (qa_owner, qa_admin, qa_driver)) THEN
    RAISE EXCEPTION 'Ya existe una estación vinculada a la prueba o hay una colisión. Se cancela el alta.';
  END IF;

  UPDATE public.profiles SET role = 'ADMIN_GRIFO', role_assigned_at = now() WHERE id = qa_owner;
  UPDATE public.profiles SET role = 'SUPER_ADMIN', role_assigned_at = now() WHERE id = qa_admin;
  INSERT INTO public.gas_stations (id, owner_id, ruc, name, address, district, status, latitude, longitude)
  VALUES (qa_station, qa_owner, '00000008722', '[QA R2 8722] ESTACIÓN NO COMERCIAL',
    'Dirección sintética QA R2 8722', 'Ayacucho', 'PENDIENTE', -13.1601, -74.2257);

  IF public.release_2_station_is_public(qa_station) THEN
    RAISE EXCEPTION 'La estación de prueba no es privada. Se cancela el alta.';
  END IF;
END;
$$;

SELECT jsonb_build_object(
  'roles', (SELECT jsonb_object_agg(split_part(email, '@', 1), role) FROM public.profiles
    WHERE email IN ('gasope-r2-qa-grifo-8722@example.com', 'gasope-r2-qa-supervisor-8722@example.com',
      'gasope-r2-qa-conductor-8722@example.com')),
  'estacion', '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed',
  'estado', (SELECT status FROM public.gas_stations WHERE id = '3e12d68f-c1dd-4cc8-aa55-8722bd4128ed'),
  'visible', public.release_2_station_is_public('3e12d68f-c1dd-4cc8-aa55-8722bd4128ed')
) AS qa;
COMMIT;
