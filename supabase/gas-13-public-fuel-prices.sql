BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_catalog.pg_class
      WHERE oid IN ('public.gas_stations'::regclass, 'public.fuel_prices'::regclass)
        AND relrowsecurity) <> 2 THEN
    RAISE EXCEPTION 'GAS-13 requiere RLS activo en gas_stations y fuel_prices';
  END IF;
END;
$$;

-- Proyección pública. El filtro es obligatorio también para propietarios y administradores.
CREATE OR REPLACE FUNCTION public.get_public_fuel_prices(requested_fuel public.fuel_type)
RETURNS TABLE (
  station_id uuid, name text, address text, district text,
  latitude double precision, longitude double precision,
  price numeric, in_stock boolean, updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT gs.id, gs.name, gs.address, gs.district, gs.latitude, gs.longitude,
         fp.price, fp.in_stock, fp.updated_at
  FROM public.fuel_prices AS fp
  JOIN public.gas_stations AS gs ON gs.id = fp.station_id
  WHERE gs.status = 'APROBADO' AND fp.fuel_type = requested_fuel
  ORDER BY gs.id;
$$;

REVOKE ALL ON FUNCTION public.get_public_fuel_prices(public.fuel_type) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_fuel_prices(public.fuel_type) TO anon, authenticated;

-- La notificación pública invalida la consulta y no transporta filas ni identificadores.
CREATE OR REPLACE FUNCTION public.notify_public_fuel_prices()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_RELID = 'public.gas_stations'::regclass THEN
    IF NOT (CASE TG_OP
      WHEN 'INSERT' THEN NEW.status = 'APROBADO'
      WHEN 'DELETE' THEN OLD.status = 'APROBADO'
      ELSE (OLD.status = 'APROBADO' OR NEW.status = 'APROBADO')
        AND ROW(OLD.status, OLD.name, OLD.address, OLD.district, OLD.latitude, OLD.longitude)
         IS DISTINCT FROM ROW(NEW.status, NEW.name, NEW.address, NEW.district, NEW.latitude, NEW.longitude)
    END) THEN
      RETURN NULL;
    END IF;
  END IF;

  IF pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    BEGIN
      PERFORM realtime.send('{}'::jsonb, 'refresh', 'gasope-public-fuel-prices', false);
    EXCEPTION WHEN OTHERS THEN
      -- Un fallo de entrega no revierte una modificación comercial válida.
      RAISE WARNING 'GAS-13: fallo en aviso Realtime (SQLSTATE %)', SQLSTATE;
    END;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_public_fuel_prices() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_public_fuel_prices_changed ON public.fuel_prices;
CREATE TRIGGER trg_public_fuel_prices_changed
  AFTER INSERT OR UPDATE OR DELETE ON public.fuel_prices
  FOR EACH STATEMENT EXECUTE FUNCTION public.notify_public_fuel_prices();

DROP TRIGGER IF EXISTS trg_public_fuel_stations_changed ON public.gas_stations;
CREATE TRIGGER trg_public_fuel_stations_changed
  AFTER INSERT OR UPDATE OF status, name, address, district, latitude, longitude OR DELETE ON public.gas_stations
  FOR EACH ROW EXECUTE FUNCTION public.notify_public_fuel_prices();

COMMIT;
