BEGIN;
SET LOCAL lock_timeout = '5s';

-- Los triggers se ejecutan también dentro de RPC que fijan search_path vacío.
ALTER FUNCTION public.sync_geography_point() SET search_path = pg_catalog, extensions, public, pg_temp;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

ALTER TABLE public.profiles ADD COLUMN role_assigned_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_initial_registration_role(requested_role public.user_role)
RETURNS public.user_role LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  profile public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuario no autenticado' USING ERRCODE = '42501'; END IF;
  SELECT * INTO profile FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RETURN 'CONDUCTOR'; END IF;
  IF requested_role = 'ADMIN_GRIFO' AND profile.role = 'CONDUCTOR' AND profile.role_assigned_at IS NULL
    AND profile.created_at >= now() - interval '10 minutes' THEN
    UPDATE public.profiles SET role = 'ADMIN_GRIFO' WHERE id = profile.id;
    RETURN 'ADMIN_GRIFO';
  END IF;
  RETURN profile.role;
END;
$$;
REVOKE ALL ON FUNCTION public.set_initial_registration_role(public.user_role) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_initial_registration_role(public.user_role) TO authenticated;

ALTER TABLE public.gas_stations
  ADD COLUMN verification_source text CHECK (char_length(verification_source) BETWEEN 3 AND 300),
  ADD COLUMN verification_reference text CHECK (char_length(verification_reference) BETWEEN 3 AND 120),
  ADD COLUMN hours jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(hours) = 'object'),
  ADD COLUMN payment_methods text[] NOT NULL DEFAULT '{}' CHECK (cardinality(payment_methods) <= 15),
  ADD COLUMN seal_mode text NOT NULL DEFAULT 'AUTO' CHECK (seal_mode IN ('AUTO', 'SUSPENDIDO')),
  ADD COLUMN seal_reason text,
  ADD COLUMN seal_reviewed_at timestamptz,
  ADD COLUMN seal_reviewed_by uuid REFERENCES public.profiles(id);

CREATE UNIQUE INDEX release_2_station_registry_unique ON public.gas_stations
  (lower(btrim(verification_reference))) WHERE verification_reference IS NOT NULL;
CREATE FUNCTION public.release_2_normalize_label(value text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT btrim(regexp_replace(lower(translate(value, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', ' ', 'g'));
$$;
CREATE INDEX release_2_station_identity_lookup ON public.gas_stations
  (public.release_2_normalize_label(name), public.release_2_normalize_label(address), district);

CREATE TABLE public.release_2_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  max_price_age_hours integer NOT NULL DEFAULT 72 CHECK (max_price_age_hours BETWEEN 1 AND 720),
  confirmation_age_hours integer NOT NULL DEFAULT 168 CHECK (confirmation_age_hours BETWEEN 6 AND 720),
  min_confirmers integer NOT NULL DEFAULT 2 CHECK (min_confirmers BETWEEN 1 AND 100),
  max_open_reports integer NOT NULL DEFAULT 0 CHECK (max_open_reports BETWEEN 0 AND 100),
  weekly_ad_price numeric(6,2) NOT NULL DEFAULT 2 CHECK (weekly_ad_price > 0),
  require_verified_identity boolean NOT NULL DEFAULT false
);
INSERT INTO public.release_2_settings DEFAULT VALUES;
ALTER TABLE public.release_2_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.release_2_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.release_2_settings TO authenticated;
CREATE POLICY release_2_settings_admin ON public.release_2_settings FOR ALL TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE FUNCTION public.release_2_can_manage_station(station uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.gas_stations s JOIN public.profiles p ON p.id = s.owner_id
    WHERE s.id = station AND p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
  );
$$;
REVOKE ALL ON FUNCTION public.release_2_can_manage_station(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_2_can_manage_station(uuid) TO anon, authenticated;

-- Public readers use fixed projections. Owners and reviewers keep access to their records.
REVOKE ALL ON public.gas_stations, public.fuel_prices FROM PUBLIC, anon;
DROP POLICY gas_stations_public_read ON public.gas_stations;
CREATE POLICY release_2_station_private ON public.gas_stations FOR SELECT TO authenticated
  USING (public.release_2_can_manage_station(id));
DROP POLICY fuel_prices_public_read ON public.fuel_prices;
CREATE POLICY release_2_fuel_private ON public.fuel_prices FOR SELECT TO authenticated
  USING (public.release_2_can_manage_station(station_id));

CREATE FUNCTION public.release_2_station_is_public(target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.gas_stations s CROSS JOIN public.release_2_settings config
    WHERE s.id = target AND s.status = 'APROBADO'
      AND (s.verification_source IS NOT NULL OR NOT config.require_verified_identity));
$$;
REVOKE ALL ON FUNCTION public.release_2_station_is_public(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_2_station_is_public(uuid) TO anon, authenticated;

DROP POLICY flash_offers_public_read ON public.flash_offers;
CREATE POLICY flash_offers_public_read ON public.flash_offers FOR SELECT TO anon, authenticated
  USING (public.release_2_can_manage_station(station_id)
    OR (is_active AND starts_at <= now() AND expires_at > now() AND public.release_2_station_is_public(station_id)));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.gas_stations, public.fuel_prices FROM PUBLIC, authenticated;
GRANT SELECT ON public.gas_stations, public.fuel_prices TO authenticated;
GRANT INSERT (owner_id, ruc, name, brand, address, district, latitude, longitude, phone) ON public.gas_stations TO authenticated;
GRANT UPDATE (name, brand, address, district, latitude, longitude, phone, services, hours, payment_methods) ON public.gas_stations TO authenticated;
GRANT INSERT (station_id, fuel_type, price, in_stock), UPDATE (price, in_stock, station_id, fuel_type)
  ON public.fuel_prices TO authenticated;
DROP POLICY gas_stations_owner_insert ON public.gas_stations;
CREATE POLICY gas_stations_owner_insert ON public.gas_stations FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
  ));
DROP POLICY gas_stations_owner_update ON public.gas_stations;
CREATE POLICY gas_stations_owner_update ON public.gas_stations FOR UPDATE TO authenticated
  USING (public.release_2_can_manage_station(id)) WITH CHECK (public.release_2_can_manage_station(id));
DROP POLICY fuel_prices_owner_insert ON public.fuel_prices;
CREATE POLICY fuel_prices_owner_insert ON public.fuel_prices FOR INSERT TO authenticated
  WITH CHECK (public.release_2_can_manage_station(station_id));
DROP POLICY fuel_prices_owner_update ON public.fuel_prices;
CREATE POLICY fuel_prices_owner_update ON public.fuel_prices FOR UPDATE TO authenticated
  USING (public.release_2_can_manage_station(station_id))
  WITH CHECK (public.release_2_can_manage_station(station_id));

CREATE FUNCTION public.release_2_check_station()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND ROW(NEW.ruc, NEW.name, NEW.address, NEW.district, NEW.latitude, NEW.longitude)
      IS NOT DISTINCT FROM ROW(OLD.ruc, OLD.name, OLD.address, OLD.district, OLD.latitude, OLD.longitude) THEN
    RETURN NEW;
  END IF;
  IF length(btrim(NEW.name)) NOT BETWEEN 3 AND 120 OR length(btrim(NEW.address)) NOT BETWEEN 5 AND 250
    OR NEW.latitude NOT BETWEEN -13.6 AND -12.7 OR NEW.longitude NOT BETWEEN -74.7 AND -73.7 THEN
    RAISE EXCEPTION 'Datos comerciales o coordenadas fuera de cobertura' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    public.release_2_normalize_label(NEW.name) || '|' || public.release_2_normalize_label(NEW.address) || '|' || NEW.district, 19));
  IF EXISTS (SELECT 1 FROM public.gas_stations s WHERE s.id <> NEW.id
    AND public.release_2_normalize_label(s.name) = public.release_2_normalize_label(NEW.name)
    AND public.release_2_normalize_label(s.address) = public.release_2_normalize_label(NEW.address)
    AND s.district = NEW.district AND s.status NOT IN ('RECHAZADO', 'SUSPENDIDO')) THEN
    RAISE EXCEPTION 'Ya existe una estación con ese nombre y dirección' USING ERRCODE = '23505';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'APROBADO' THEN
    NEW.status := 'PENDIENTE';
    NEW.verification_source := NULL;
    NEW.verification_reference := NULL;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    NEW.is_transparent_sealed := false;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER release_2_station_identity BEFORE INSERT OR UPDATE OF ruc, name, address, district, latitude, longitude
ON public.gas_stations FOR EACH ROW EXECUTE FUNCTION public.release_2_check_station();

CREATE FUNCTION public.release_2_check_station_details()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF pg_column_size(NEW.hours) > 4096 OR pg_column_size(NEW.services) > 4096
    OR jsonb_typeof(NEW.hours) <> 'object' OR jsonb_typeof(NEW.services) <> 'array' THEN
    RAISE EXCEPTION 'Horario o servicios no válidos' USING ERRCODE = '23514';
  END IF;
  IF jsonb_array_length(NEW.services) > 15 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(NEW.services) elem
      WHERE jsonb_typeof(elem) <> 'string' OR length(btrim(elem #>> '{}')) NOT BETWEEN 1 AND 60
  ) OR EXISTS (SELECT 1 FROM unnest(NEW.payment_methods) method
    WHERE method IS NULL OR length(btrim(method)) NOT BETWEEN 1 AND 60) THEN
    RAISE EXCEPTION 'Servicios o métodos de pago no válidos' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(NEW.hours) AS day(label, value)
    WHERE label NOT IN ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo')
    OR (value <> '"closed"'::jsonb AND (
      jsonb_typeof(value) <> 'object'
      OR coalesce(value ->> 'open', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      OR coalesce(value ->> 'close', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      OR value ->> 'open' = value ->> 'close'
    ))) THEN
    RAISE EXCEPTION 'Horario inválido' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER release_2_station_details BEFORE INSERT OR UPDATE OF hours, services, payment_methods
ON public.gas_stations FOR EACH ROW EXECUTE FUNCTION public.release_2_check_station_details();

CREATE FUNCTION public.release_2_stamp_price()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND ROW(NEW.station_id, NEW.fuel_type) IS DISTINCT FROM ROW(OLD.station_id, OLD.fuel_type) THEN
    RAISE EXCEPTION 'El precio no se puede reasignar' USING ERRCODE = '23514';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;
CREATE TRIGGER release_2_stamp_price BEFORE INSERT OR UPDATE ON public.fuel_prices
FOR EACH ROW EXECUTE FUNCTION public.release_2_stamp_price();

ALTER TABLE public.price_confirmations
  ADD COLUMN observed_price_at timestamptz,
  ADD COLUMN resolved_at timestamptz,
  ADD COLUMN resolved_by uuid REFERENCES public.profiles(id),
  ADD COLUMN resolution text CHECK (char_length(resolution) BETWEEN 3 AND 300);
DROP POLICY price_confirmations_public_read ON public.price_confirmations;
DROP POLICY price_confirmations_insert_antispam ON public.price_confirmations;
REVOKE ALL ON public.price_confirmations FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, station_id, fuel_type, reported_price, is_accurate, comment, created_at,
  observed_price_at, resolved_at, resolution) ON public.price_confirmations TO authenticated;
CREATE POLICY release_2_confirmation_private ON public.price_confirmations FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.release_2_can_manage_station(station_id));
GRANT INSERT (station_id, fuel_type, user_id, reported_price, is_accurate, comment)
  ON public.price_confirmations TO authenticated;
CREATE POLICY release_2_confirmation_legacy_insert ON public.price_confirmations FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND observed_price_at IS NULL);

CREATE FUNCTION public.release_2_feedback_delay(actor uuid, target_station uuid,
  target_fuel public.fuel_type, checked_at timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous_at timestamptz;
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = actor AND p.role = 'CONDUCTOR') THEN
    RAISE EXCEPTION 'Se requiere una cuenta de conductor' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 15));
  SELECT max(c.created_at) INTO previous_at FROM public.price_confirmations c
  WHERE c.station_id = target_station AND c.fuel_type = target_fuel AND c.user_id = actor;
  IF previous_at > checked_at - interval '6 hours' THEN
    RETURN greatest(1, ceil(extract(epoch FROM previous_at + interval '6 hours' - checked_at) / 60)::integer);
  END IF;
  IF (SELECT count(*) FROM public.price_confirmations c WHERE c.user_id = actor
    AND c.created_at > checked_at - interval '1 hour') >= 20 THEN RETURN 60; END IF;
  RETURN 0;
END;
$$;

-- Sprint 1 no envía la versión observada. El registro sigue siendo auditable
-- y una confirmación histórica sin versión no cuenta para el sello.
CREATE FUNCTION public.release_2_validate_legacy_feedback()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  delay_minutes integer;
  current_amount numeric;
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'La observación pertenece a otra cuenta' USING ERRCODE = '42501';
  END IF;
  IF length(coalesce(NEW.comment, '')) > 500 THEN
    RAISE EXCEPTION 'El comentario supera los 500 caracteres' USING ERRCODE = '22023';
  END IF;
  NEW.created_at := clock_timestamp();
  delay_minutes := public.release_2_feedback_delay(NEW.user_id, NEW.station_id, NEW.fuel_type, NEW.created_at);
  IF delay_minutes > 0 THEN
    RAISE EXCEPTION 'Intenta de nuevo en % minutos', delay_minutes USING ERRCODE = 'P0001';
  END IF;
  SELECT f.price INTO current_amount FROM public.fuel_prices f
  JOIN public.gas_stations s ON s.id = f.station_id
  WHERE f.station_id = NEW.station_id AND f.fuel_type = NEW.fuel_type AND s.status = 'APROBADO'
    AND (s.verification_source IS NOT NULL OR NOT (SELECT require_verified_identity FROM public.release_2_settings))
    FOR SHARE OF f, s;
  IF NOT FOUND OR (NEW.is_accurate AND NEW.reported_price IS DISTINCT FROM current_amount) THEN
    RAISE EXCEPTION 'El precio cambió o ya no está publicado' USING ERRCODE = 'P0002';
  END IF;
  NEW.comment := nullif(btrim(NEW.comment), '');
  RETURN NEW;
END;
$$;
CREATE TRIGGER release_2_legacy_feedback BEFORE INSERT ON public.price_confirmations
FOR EACH ROW WHEN (NEW.observed_price_at IS NULL)
EXECUTE FUNCTION public.release_2_validate_legacy_feedback();

CREATE FUNCTION public.submit_price_feedback(target_station uuid, target_fuel public.fuel_type,
  expected_at timestamptz, matches_price boolean, observed_price numeric, notes text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  current_price public.fuel_prices%ROWTYPE;
  delay_minutes integer;
  checked_at timestamptz;
BEGIN
  IF matches_price IS NULL OR length(coalesce(notes, '')) > 500 OR
     (NOT matches_price AND (observed_price IS NULL OR observed_price NOT BETWEEN 0.01 AND 9999.99
      OR observed_price <> round(observed_price, 2))) THEN
    RAISE EXCEPTION 'Datos de confirmación inválidos' USING ERRCODE = '22023';
  END IF;
  checked_at := clock_timestamp();
  delay_minutes := public.release_2_feedback_delay(actor, target_station, target_fuel, checked_at);
  IF delay_minutes > 0 THEN RETURN delay_minutes; END IF;
  SELECT f.* INTO current_price FROM public.fuel_prices f JOIN public.gas_stations s ON s.id = f.station_id
  WHERE f.station_id = target_station AND f.fuel_type = target_fuel AND s.status = 'APROBADO'
    AND (s.verification_source IS NOT NULL OR NOT (SELECT require_verified_identity FROM public.release_2_settings))
    FOR SHARE OF f, s;
  IF NOT FOUND OR current_price.updated_at IS DISTINCT FROM expected_at THEN
    RAISE EXCEPTION 'El precio cambió o ya no está publicado' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.price_confirmations
    (station_id, fuel_type, user_id, reported_price, is_accurate, comment, created_at, observed_price_at)
  VALUES (target_station, target_fuel, actor, CASE WHEN matches_price THEN current_price.price ELSE observed_price END,
    matches_price, nullif(btrim(notes), ''), checked_at, expected_at);
  RETURN 0;
END;
$$;

CREATE FUNCTION public.release_2_seal_state(target uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN s.seal_mode = 'SUSPENDIDO' THEN 'SUSPENDIDO'
    WHEN s.status <> 'APROBADO' OR s.verification_source IS NULL THEN 'SIN_VERIFICAR'
    WHEN NOT EXISTS (SELECT 1 FROM public.fuel_prices f WHERE f.station_id = s.id AND f.in_stock)
      OR EXISTS (SELECT 1 FROM public.fuel_prices f WHERE f.station_id = s.id
        AND f.updated_at < now() - make_interval(hours => settings.max_price_age_hours))
      THEN 'PRECIOS_DESACTUALIZADOS'
    WHEN (SELECT count(DISTINCT c.user_id) FROM public.price_confirmations c
        JOIN public.fuel_prices f ON f.station_id = c.station_id AND f.fuel_type = c.fuel_type
        AND f.updated_at = c.observed_price_at AND f.price = c.reported_price
        WHERE c.station_id = s.id AND c.is_accurate AND f.in_stock
        AND c.created_at >= now() - make_interval(hours => settings.confirmation_age_hours)) < settings.min_confirmers
      THEN 'SIN_CONFIRMACIONES'
    WHEN (SELECT count(*) FROM public.price_confirmations c WHERE c.station_id = s.id AND NOT c.is_accurate
        AND c.resolved_at IS NULL AND c.created_at >= now() - make_interval(hours => settings.confirmation_age_hours))
      > settings.max_open_reports THEN 'CON_REPORTES'
    ELSE 'VIGENTE'
  END FROM public.gas_stations s CROSS JOIN public.release_2_settings settings WHERE s.id = target;
$$;

CREATE FUNCTION public.manage_release_2_station(target uuid, decision text, note text DEFAULT NULL,
  registry_reference text DEFAULT NULL, identity_source text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF decision = 'APROBADO' THEN
    IF coalesce(length(btrim(identity_source)), 0) < 3 OR coalesce(length(btrim(registry_reference)), 0) < 3 THEN
      RAISE EXCEPTION 'Ingresa la fuente y referencia documental' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.gas_stations s WHERE s.id = target AND (
      length(btrim(s.name)) NOT BETWEEN 3 AND 120 OR length(btrim(s.address)) NOT BETWEEN 5 AND 250
      OR s.latitude NOT BETWEEN -13.6 AND -12.7 OR s.longitude NOT BETWEEN -74.7 AND -73.7)) THEN
      RAISE EXCEPTION 'Primero corrige los datos comerciales o las coordenadas' USING ERRCODE = '23514';
    END IF;
    UPDATE public.gas_stations SET status = 'APROBADO', reviewed_at = now(), reviewed_by = auth.uid(),
      verification_source = btrim(identity_source), verification_reference = btrim(registry_reference),
      rejection_reason = NULL WHERE id = target;
  ELSIF decision IN ('RECHAZADO', 'SUSPENDIDO') THEN
    IF coalesce(length(btrim(note)), 0) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'Ingresa el motivo' USING ERRCODE = '22023'; END IF;
    UPDATE public.gas_stations SET status = decision::public.station_status, rejection_reason = btrim(note),
      reviewed_at = now(), reviewed_by = auth.uid(), is_transparent_sealed = false WHERE id = target;
  ELSIF decision IN ('SUSPENDER_SELLO', 'REEVALUAR_SELLO') THEN
    IF coalesce(length(btrim(note)), 0) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'Ingresa el motivo' USING ERRCODE = '22023'; END IF;
    UPDATE public.gas_stations SET seal_mode = CASE WHEN decision = 'SUSPENDER_SELLO' THEN 'SUSPENDIDO' ELSE 'AUTO' END,
      seal_reason = btrim(note), seal_reviewed_at = now(), seal_reviewed_by = auth.uid() WHERE id = target;
  ELSE RAISE EXCEPTION 'Decisión inválida' USING ERRCODE = '22023';
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Estación no encontrada' USING ERRCODE = 'P0002'; END IF;
END;
$$;

CREATE FUNCTION public.resolve_release_2_report(target uuid, resolution_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF coalesce(length(btrim(resolution_note)), 0) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'Ingresa una resolución' USING ERRCODE = '22023';
  END IF;
  UPDATE public.price_confirmations SET resolved_at = now(), resolved_by = auth.uid(),
    resolution = btrim(resolution_note) WHERE id = target AND NOT is_accurate AND resolved_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reporte no disponible' USING ERRCODE = 'P0002'; END IF;
END;
$$;

CREATE FUNCTION public.set_release_2_user_role(target uuid, assigned_role public.user_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_super_admin() OR target = auth.uid() THEN
    RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET role = assigned_role, role_assigned_at = now() WHERE id = target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado' USING ERRCODE = 'P0002'; END IF;
END;
$$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, email, full_name, avatar_url, role) ON public.profiles TO authenticated;
GRANT UPDATE (email, full_name, avatar_url, preferred_district) ON public.profiles TO authenticated;
DROP POLICY profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.get_public_fuel_prices(requested_fuel public.fuel_type)
RETURNS TABLE (station_id uuid, name text, address text, district text, latitude double precision,
  longitude double precision, price numeric, in_stock boolean, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id, s.name, s.address, s.district, s.latitude, s.longitude, f.price, f.in_stock, f.updated_at
  FROM public.fuel_prices f JOIN public.gas_stations s ON s.id = f.station_id CROSS JOIN public.release_2_settings config
  WHERE s.status = 'APROBADO' AND (s.verification_source IS NOT NULL OR NOT config.require_verified_identity)
    AND f.fuel_type = requested_fuel
  ORDER BY s.id;
$$;

CREATE FUNCTION public.get_release_2_stations()
RETURNS TABLE (station_id uuid, name text, address text, district text, latitude double precision,
  longitude double precision, seal text, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id, s.name, s.address, s.district, s.latitude, s.longitude, public.release_2_seal_state(s.id),
    s.verification_source IS NOT NULL
  FROM public.gas_stations s CROSS JOIN public.release_2_settings config
  WHERE s.status = 'APROBADO' AND (s.verification_source IS NOT NULL OR NOT config.require_verified_identity) ORDER BY s.id;
$$;

CREATE FUNCTION public.get_release_2_station(target uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('id', s.id, 'name', s.name, 'address', s.address, 'district', s.district,
    'latitude', s.latitude, 'longitude', s.longitude, 'hours', s.hours, 'services', s.services,
    'payment_methods', s.payment_methods, 'source', s.verification_source,
    'seal', public.release_2_seal_state(s.id), 'prices', coalesce((
      SELECT jsonb_agg(jsonb_build_object('fuel', f.fuel_type, 'price', f.price, 'in_stock', f.in_stock,
        'updated_at', f.updated_at, 'confirmation_count', confidence.total, 'last_confirmation', confidence.last_at,
        'indicator', CASE WHEN f.updated_at < now() - make_interval(hours => settings.max_price_age_hours)
          THEN 'DESACTUALIZADO' WHEN confidence.total > 0 THEN 'CONFIRMADO' ELSE 'PENDIENTE' END))
      FROM public.fuel_prices f CROSS JOIN public.release_2_settings settings
      CROSS JOIN LATERAL (SELECT count(DISTINCT c.user_id) AS total, max(c.created_at) AS last_at
        FROM public.price_confirmations c WHERE c.station_id = f.station_id AND c.fuel_type = f.fuel_type
        AND c.is_accurate AND c.reported_price = f.price AND c.observed_price_at = f.updated_at
        AND c.created_at >= now() - make_interval(hours => settings.confirmation_age_hours)) confidence
      WHERE f.station_id = s.id
    ), '[]'::jsonb))
  FROM public.gas_stations s CROSS JOIN public.release_2_settings config
  WHERE s.id = target AND s.status = 'APROBADO' AND (s.verification_source IS NOT NULL OR NOT config.require_verified_identity);
$$;

CREATE FUNCTION public.get_release_2_managed_seal(target uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.release_2_seal_state(target) WHERE public.release_2_can_manage_station(target);
$$;

REVOKE ALL ON FUNCTION public.release_2_seal_state(uuid), public.release_2_check_station(), public.release_2_check_station_details(),
  public.release_2_feedback_delay(uuid, uuid, public.fuel_type, timestamptz), public.release_2_validate_legacy_feedback(),
  public.release_2_stamp_price(), public.submit_price_feedback(uuid, public.fuel_type, timestamptz, boolean, numeric, text),
  public.manage_release_2_station(uuid, text, text, text, text), public.resolve_release_2_report(uuid, text),
  public.set_release_2_user_role(uuid, public.user_role), public.get_release_2_stations(),
  public.get_release_2_station(uuid), public.get_release_2_managed_seal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_release_2_stations(), public.get_release_2_station(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_price_feedback(uuid, public.fuel_type, timestamptz, boolean, numeric, text),
  public.manage_release_2_station(uuid, text, text, text, text), public.resolve_release_2_report(uuid, text),
  public.set_release_2_user_role(uuid, public.user_role), public.get_release_2_managed_seal(uuid) TO authenticated;
COMMIT;
