-- ============================================================================
-- GASOPE Ayacucho — Migración QA Sprint 1 + Release 2
-- 1. Limpieza de registro ficticio "Grifo Prueba Huamanga" (Jr. Asamblea 240)
-- 2. Cooldown anti-spam de 15 minutos en confirmaciones comunitarias
-- 3. Sello Grifo Transparente + proyección enriquecida en get_public_fuel_prices
-- 4. Publicidad geolocalizada de talleres y autopartes (cupones y plan S/ 2.00/sem)
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Eliminar registro ficticio "Grifo Prueba Huamanga"
DELETE FROM public.gas_stations
WHERE LOWER(TRIM(name)) = LOWER('Grifo Prueba Huamanga')
   OR (
     LOWER(name) LIKE '%prueba%huamanga%'
     AND LOWER(address) LIKE '%asamblea 240%'
   );

-- 2. Garantizar token QR en todas las estaciones y activar Sello Transparente
--    en grifos aprobados que no registren discrepancias recientes.
UPDATE public.gas_stations
SET qr_code_token = encode(gen_random_bytes(12), 'hex')
WHERE qr_code_token IS NULL;

UPDATE public.gas_stations gs
SET is_transparent_sealed = TRUE
WHERE gs.status = 'APROBADO'
  AND NOT EXISTS (
    SELECT 1
    FROM public.price_confirmations pc
    WHERE pc.station_id = gs.id
      AND pc.is_accurate = FALSE
      AND pc.created_at > NOW() - INTERVAL '30 days'
  );

-- 3. Actualizar política anti-spam de confirmaciones a cooldown de 15 minutos por grifo
DROP POLICY IF EXISTS "price_confirmations_insert_antispam" ON public.price_confirmations;
CREATE POLICY "price_confirmations_insert_antispam"
  ON public.price_confirmations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.status = 'APROBADO'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.price_confirmations pc
      WHERE pc.user_id = auth.uid()
        AND pc.station_id = station_id
        AND pc.created_at > NOW() - INTERVAL '15 minutes'
    )
  );

-- 4. Columnas Release 2 para Talleres Aliados y Autopartes en public.route_ads
ALTER TABLE public.route_ads
  ADD COLUMN IF NOT EXISTS specialty TEXT,
  ADD COLUMN IF NOT EXISTS coupon_text TEXT,
  ADD COLUMN IF NOT EXISTS weekly_plan_pen NUMERIC(6,2) NOT NULL DEFAULT 2.00
    CHECK (weekly_plan_pen >= 0);

-- 5. Actualizar RPC get_nearby_route_ads para exponer especialidad, cupón y tarifa semanal
DROP FUNCTION IF EXISTS public.get_nearby_route_ads(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER);
CREATE OR REPLACE FUNCTION public.get_nearby_route_ads(
  ref_lat DOUBLE PRECISION,
  ref_lng DOUBLE PRECISION,
  max_distance_meters INTEGER DEFAULT 1500
)
RETURNS TABLE (
  id UUID,
  business_name TEXT,
  category TEXT,
  specialty TEXT,
  coupon_text TEXT,
  weekly_plan_pen NUMERIC(6,2),
  description TEXT,
  address TEXT,
  district TEXT,
  phone TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_meters DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT
    ra.id,
    ra.business_name,
    ra.category,
    ra.specialty,
    ra.coupon_text,
    ra.weekly_plan_pen,
    ra.description,
    ra.address,
    ra.district,
    ra.phone,
    ra.latitude,
    ra.longitude,
    ST_Distance(
      ra.location,
      ST_SetSRID(ST_MakePoint(ref_lng, ref_lat), 4326)::geography
    ) AS distance_meters
  FROM public.route_ads ra
  WHERE ra.is_active = TRUE
    AND ra.starts_at <= NOW()
    AND (ra.ends_at IS NULL OR ra.ends_at > NOW())
    AND ST_DWithin(
      ra.location,
      ST_SetSRID(ST_MakePoint(ref_lng, ref_lat), 4326)::geography,
      LEAST(ra.radius_meters, max_distance_meters)
    )
  ORDER BY distance_meters ASC;
$$;

REVOKE ALL ON FUNCTION public.get_nearby_route_ads(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_nearby_route_ads(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER) TO anon, authenticated;

-- 6. Actualizar RPC get_public_fuel_prices para incluir Sello Transparente, QR y conteo de confirmaciones
DROP FUNCTION IF EXISTS public.get_public_fuel_prices(public.fuel_type);
CREATE OR REPLACE FUNCTION public.get_public_fuel_prices(requested_fuel public.fuel_type)
RETURNS TABLE (
  station_id uuid,
  name text,
  brand text,
  address text,
  district text,
  latitude double precision,
  longitude double precision,
  price numeric,
  in_stock boolean,
  updated_at timestamptz,
  is_transparent_sealed boolean,
  qr_code_token text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    gs.id,
    gs.name,
    gs.brand,
    gs.address,
    gs.district,
    gs.latitude,
    gs.longitude,
    fp.price,
    fp.in_stock,
    fp.updated_at,
    gs.is_transparent_sealed,
    gs.qr_code_token
  FROM public.fuel_prices AS fp
  JOIN public.gas_stations AS gs ON gs.id = fp.station_id
  WHERE gs.status = 'APROBADO'
    AND fp.fuel_type = requested_fuel
  ORDER BY gs.id;
$$;

REVOKE ALL ON FUNCTION public.get_public_fuel_prices(public.fuel_type) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_fuel_prices(public.fuel_type) TO anon, authenticated;

-- 7. Datos iniciales de Aliados en Ruta (Talleres, Lubricentros, Llanterías y Autopartes)
INSERT INTO public.route_ads (
  business_name,
  category,
  specialty,
  coupon_text,
  weekly_plan_pen,
  description,
  address,
  district,
  phone,
  latitude,
  longitude,
  location,
  radius_meters,
  is_active
)
SELECT
  v.business_name,
  v.category,
  v.specialty,
  v.coupon_text,
  2.00,
  v.description,
  v.address,
  v.district,
  v.phone,
  v.latitude,
  v.longitude,
  ST_SetSRID(ST_MakePoint(v.longitude, v.latitude), 4326)::geography,
  2500,
  TRUE
FROM (
  VALUES
    (
      'Lubricentro El Chaski',
      'LUBRICENTRO',
      'Cambio de aceite sintético, filtros y engrase rápido',
      '10 % dscto. en cambio de aceite presentando tu carga de combustible',
      'Atención express sin cita previa para autos y camionetas.',
      'Av. Mariscal Cáceres 845',
      'Ayacucho',
      '966 412 810',
      -13.1592,
      -74.2241
    ),
    (
      'Taller Mecánico Huamanga Motors',
      'TALLER',
      'Frenos, suspensión, escaneo electrónico y afinamiento',
      'Diagnóstico computarizado gratis al mostrar tu recarga en GASOPE',
      'Especialistas en vehículos gasolineros, diésel y GLP.',
      'Av. Venezuela 312',
      'San Juan Bautista',
      '966 530 214',
      -13.1714,
      -74.2229
    ),
    (
      'Llantería & Balanceo San Cristóbal',
      'LLANTERIA',
      'Parche en frío, calibración con nitrógeno y alineamiento',
      'Calibración e inspección de presión sin costo presentando tu carga',
      'Servicio rápido para ruta urbana e interprovincial.',
      'Av. Pérez de Cuéllar 520',
      'Carmen Alto',
      '966 781 105',
      -13.1688,
      -74.2305
    ),
    (
      'Autopartes Wari Express',
      'AUTOPARTES',
      'Baterías, bujías, fajas, pastillas y repuestos multimarca',
      '8 % dscto. en baterías y filtros presentando tu comprobante del día',
      'Stock permanente de repuestos originales y alternativos.',
      'Av. Universitaria 418',
      'Jesús Nazareno',
      '966 294 770',
      -13.1518,
      -74.2198
    )
) AS v(business_name, category, specialty, coupon_text, description, address, district, phone, latitude, longitude)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.route_ads existing
  WHERE LOWER(existing.business_name) = LOWER(v.business_name)
);

COMMIT;
