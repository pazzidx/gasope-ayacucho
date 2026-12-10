BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.route_ads
  DROP CONSTRAINT route_ads_category_check,
  ADD CONSTRAINT route_ads_category_check CHECK (category IN
    ('TALLER', 'AUTOPARTES', 'LLANTERIA', 'LUBRICENTRO', 'LAVADERO', 'GRUA', 'OTRO')),
  ADD COLUMN review_status text NOT NULL DEFAULT 'PENDIENTE'
    CHECK (review_status IN ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'SUSPENDIDO')),
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN reviewed_by uuid REFERENCES public.profiles(id),
  ADD COLUMN review_note text CHECK (char_length(review_note) BETWEEN 3 AND 300),
  ADD COLUMN hours_description text CHECK (char_length(hours_description) <= 160),
  ADD COLUMN whatsapp text CHECK (whatsapp ~ '^[1-9][0-9]{6,14}$'),
  ADD COLUMN promotion text CHECK (char_length(promotion) <= 240),
  ADD COLUMN weekly_price numeric(6,2) CHECK (weekly_price > 0),
  ADD CONSTRAINT release_2_ads_approved_window CHECK (
    review_status <> 'APROBADO' OR (ends_at IS NOT NULL AND ends_at > starts_at AND weekly_price IS NOT NULL)
  );

DROP POLICY route_ads_public_read ON public.route_ads;
DROP POLICY route_ads_admin_write ON public.route_ads;
REVOKE ALL ON public.route_ads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.route_ads TO authenticated;
CREATE POLICY release_2_ads_read ON public.route_ads FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_super_admin());
CREATE INDEX release_2_ads_owner ON public.route_ads(created_by, created_at DESC);

CREATE FUNCTION public.get_release_2_ad_rate()
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT weekly_ad_price FROM public.release_2_settings;
$$;

CREATE FUNCTION public.submit_release_2_ad(ad_name text, ad_category text, ad_description text, ad_address text,
  ad_district text, ad_lat double precision, ad_lng double precision, ad_phone text,
  ad_whatsapp text, ad_hours text, ad_promotion text, ad_starts timestamptz, ad_ends timestamptz, target uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  created uuid;
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = actor) THEN
    RAISE EXCEPTION 'Inicia sesión para registrar el anuncio' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(btrim(ad_name)), 0) NOT BETWEEN 3 AND 120
    OR coalesce(length(btrim(ad_address)), 0) NOT BETWEEN 5 AND 250
    OR length(coalesce(ad_description, '')) > 500
    OR ad_lat IS NULL OR ad_lat NOT BETWEEN -13.6 AND -12.7
    OR ad_lng IS NULL OR ad_lng NOT BETWEEN -74.7 AND -73.7
    OR (ad_phone IS NOT NULL AND ad_phone !~ '^\+?[0-9][0-9 -]{5,19}$')
    OR ad_starts IS NULL OR ad_ends IS NULL OR ad_ends <= greatest(now(), ad_starts)
    OR ad_ends > ad_starts + interval '52 weeks' THEN
    RAISE EXCEPTION 'Revisa los datos y la vigencia del anuncio' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 20));
  IF target IS NOT NULL THEN
    UPDATE public.route_ads SET business_name = btrim(ad_name), category = ad_category,
      description = nullif(btrim(ad_description), ''), address = btrim(ad_address), district = ad_district,
      latitude = ad_lat, longitude = ad_lng, phone = ad_phone, whatsapp = ad_whatsapp,
      hours_description = ad_hours, promotion = ad_promotion, starts_at = ad_starts, ends_at = ad_ends,
      is_active = false, review_status = 'PENDIENTE'
    WHERE id = target AND (public.is_super_admin() OR (created_by = actor AND review_status IN ('PENDIENTE', 'RECHAZADO')))
    RETURNING id INTO created;
    IF NOT FOUND THEN RAISE EXCEPTION 'Anuncio no editable' USING ERRCODE = '42501'; END IF;
    RETURN created;
  END IF;
  IF NOT public.is_super_admin() AND
    (SELECT count(*) FROM public.route_ads WHERE created_by = actor AND
      (review_status = 'PENDIENTE' OR created_at > now() - interval '1 hour')) >= 5 THEN
    RAISE EXCEPTION 'Alcanzaste el límite de solicitudes pendientes o recientes' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.route_ads (business_name, category, description, address, district, latitude, longitude,
    phone, whatsapp, hours_description, promotion, starts_at, ends_at, created_by, is_active, weekly_price)
  VALUES (btrim(ad_name), ad_category, nullif(btrim(ad_description), ''), btrim(ad_address), ad_district,
    ad_lat, ad_lng, ad_phone, ad_whatsapp, ad_hours, ad_promotion, ad_starts, ad_ends,
    actor, false, public.get_release_2_ad_rate()) RETURNING id INTO created;
  RETURN created;
END;
$$;

CREATE FUNCTION public.review_release_2_ad(target uuid, decision text, notes text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF decision NOT IN ('APROBADO', 'RECHAZADO', 'SUSPENDIDO') OR decision IS NULL
    OR coalesce(length(btrim(notes)), 0) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'Completa la decisión y el motivo' USING ERRCODE = '22023';
  END IF;
  UPDATE public.route_ads SET review_status = decision, is_active = decision = 'APROBADO',
    weekly_price = coalesce(weekly_price, public.get_release_2_ad_rate()),
    reviewed_at = now(), reviewed_by = auth.uid(), review_note = btrim(notes)
  WHERE id = target AND (decision <> 'APROBADO' OR (ends_at > now() AND ends_at > starts_at));
  IF NOT FOUND THEN RAISE EXCEPTION 'Anuncio no encontrado o con vigencia vencida' USING ERRCODE = 'P0002'; END IF;
END;
$$;

-- El bucket es privado. Solo se sirve contenido mediante URL firmada y de corta duración.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('gasope-media', 'gasope-media', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']);

CREATE FUNCTION public.release_2_media_access(object_name text, write_access boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  parts text[] := string_to_array(object_name, '/');
  target uuid;
BEGIN
  IF cardinality(parts) <> 3 OR parts[1] NOT IN ('stations', 'ads')
    OR parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR parts[3] !~ '^[0-9a-f-]{36}\.(jpg|png|webp)$' THEN RETURN false; END IF;
  target := parts[2]::uuid;
  IF parts[1] = 'stations' THEN
    RETURN public.release_2_can_manage_station(target) OR (NOT write_access AND EXISTS (
      SELECT 1 FROM public.gas_stations s WHERE s.id = target AND s.status = 'APROBADO'
        AND s.verification_source IS NOT NULL
    ));
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.route_ads a WHERE a.id = target AND
    (public.is_super_admin() OR (a.created_by = auth.uid() AND (NOT write_access OR a.review_status = 'PENDIENTE'))
    OR (NOT write_access AND a.review_status = 'APROBADO' AND a.is_active
      AND a.starts_at <= now() AND a.ends_at > now())));
END;
$$;

CREATE POLICY release_2_media_read ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'gasope-media' AND public.release_2_media_access(name, false));
CREATE POLICY release_2_media_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'gasope-media' AND public.release_2_media_access(name, true));
CREATE POLICY release_2_media_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'gasope-media' AND public.release_2_media_access(name, true));

CREATE FUNCTION public.get_release_2_ads(ref_lat double precision DEFAULT NULL, ref_lng double precision DEFAULT NULL)
RETURNS TABLE (id uuid, business_name text, category text, description text, address text, district text,
  latitude double precision, longitude double precision, phone text, whatsapp text, hours_description text,
  promotion text, ends_at timestamptz, distance_meters double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, extensions, public, pg_temp AS $$
  WITH reference AS (
    SELECT CASE WHEN ref_lat BETWEEN -90 AND 90 AND ref_lng BETWEEN -180 AND 180
      THEN ST_SetSRID(ST_MakePoint(ref_lng, ref_lat), 4326)::geography END AS point
  )
  SELECT a.id, a.business_name, a.category, a.description, a.address, a.district, a.latitude, a.longitude,
    a.phone, a.whatsapp, a.hours_description, a.promotion, a.ends_at, ST_Distance(a.location, r.point)
  FROM public.route_ads a CROSS JOIN reference r
  WHERE a.review_status = 'APROBADO' AND a.is_active AND a.starts_at <= now() AND a.ends_at > now()
    AND ((ref_lat IS NULL AND ref_lng IS NULL) OR ST_DWithin(a.location, r.point, least(a.radius_meters, 1500)))
  ORDER BY 14 NULLS LAST, a.id LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.get_nearby_route_ads(ref_lat double precision, ref_lng double precision,
  max_distance_meters integer DEFAULT 1500)
RETURNS TABLE (id uuid, business_name text, category text, description text, address text, district text,
  phone text, latitude double precision, longitude double precision, distance_meters double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT a.id, a.business_name, a.category, a.description, a.address, a.district, a.phone,
    a.latitude, a.longitude, a.distance_meters
  FROM public.get_release_2_ads(ref_lat, ref_lng) a WHERE a.distance_meters <= max_distance_meters;
$$;

REVOKE ALL ON FUNCTION public.get_release_2_ad_rate(), public.get_release_2_ads(double precision, double precision),
  public.submit_release_2_ad(text, text, text, text, text, double precision, double precision, text, text, text, text, timestamptz, timestamptz, uuid),
  public.review_release_2_ad(uuid, text, text), public.release_2_media_access(text, boolean),
  public.get_nearby_route_ads(double precision, double precision, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_release_2_ad_rate(), public.get_release_2_ads(double precision, double precision),
  public.release_2_media_access(text, boolean), public.get_nearby_route_ads(double precision, double precision, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_release_2_ad(text, text, text, text, text, double precision, double precision, text, text, text, text, timestamptz, timestamptz, uuid),
  public.review_release_2_ad(uuid, text, text) TO authenticated;

COMMIT;
