BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.station_information_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id uuid NOT NULL REFERENCES public.gas_stations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic text NOT NULL CHECK (topic IN ('IDENTIDAD', 'UBICACION', 'HORARIO', 'SERVICIOS', 'FOTOGRAFIA', 'OTRO')),
  description text NOT NULL CHECK (char_length(description) BETWEEN 10 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES public.profiles(id),
  resolution text CHECK (char_length(resolution) BETWEEN 3 AND 300)
);
CREATE INDEX release_2_info_report_rate ON public.station_information_reports (user_id, station_id, created_at DESC);
CREATE INDEX release_2_info_report_station ON public.station_information_reports (station_id, created_at DESC);
ALTER TABLE public.station_information_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.station_information_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, station_id, topic, description, created_at, resolved_at, resolution)
  ON public.station_information_reports TO authenticated;
CREATE POLICY release_2_info_reports_read ON public.station_information_reports FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.release_2_can_manage_station(station_id));

CREATE FUNCTION public.report_release_2_station(target uuid, report_topic text, notes text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  previous_at timestamptz;
  checked_at timestamptz;
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = actor AND role = 'CONDUCTOR') THEN
    RAISE EXCEPTION 'Se requiere una cuenta de conductor' USING ERRCODE = '42501';
  END IF;
  IF NOT public.release_2_station_is_public(target) THEN
    RAISE EXCEPTION 'El grifo ya no está publicado' USING ERRCODE = 'P0002';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 21));
  checked_at := clock_timestamp();
  SELECT max(r.created_at) INTO previous_at FROM public.station_information_reports r WHERE r.station_id = target AND r.user_id = actor;
  IF previous_at > checked_at - interval '6 hours' THEN
    RETURN greatest(1, ceil(extract(epoch FROM previous_at + interval '6 hours' - checked_at) / 60)::integer);
  END IF;
  IF (SELECT count(*) FROM public.station_information_reports r WHERE r.user_id = actor
    AND r.created_at > checked_at - interval '1 hour') >= 10 THEN RETURN 60; END IF;
  INSERT INTO public.station_information_reports (station_id, user_id, topic, description, created_at)
    VALUES (target, actor, report_topic, btrim(notes), checked_at);
  RETURN 0;
END;
$$;

CREATE FUNCTION public.resolve_release_2_station_report(target uuid, resolution_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF coalesce(length(btrim(resolution_note)), 0) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'Ingresa una resolución' USING ERRCODE = '22023';
  END IF;
  UPDATE public.station_information_reports SET resolved_at = now(), resolved_by = auth.uid(),
    resolution = btrim(resolution_note) WHERE id = target AND resolved_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reporte no disponible' USING ERRCODE = 'P0002'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.report_release_2_station(uuid, text, text),
  public.resolve_release_2_station_report(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_release_2_station(uuid, text, text),
  public.resolve_release_2_station_report(uuid, text) TO authenticated;
COMMIT;
