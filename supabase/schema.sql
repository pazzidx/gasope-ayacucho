-- ============================================================================
-- GASOPE Ayacucho — Esquema PostgreSQL + PostGIS + Auth + RLS (Supabase)
-- Cobertura: 5 distritos metropolitanos de Huamanga (Ayacucho, Perú)
-- ============================================================================

-- 1. Extensiones requeridas
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Tipos enumerados (Enums)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('CONDUCTOR', 'ADMIN_GRIFO', 'SUPER_ADMIN');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'station_status') THEN
    CREATE TYPE public.station_status AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'SUSPENDIDO');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fuel_type') THEN
    CREATE TYPE public.fuel_type AS ENUM ('REGULAR', 'PREMIUM', 'DIESEL', 'GLP', 'GNV');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_plan') THEN
    CREATE TYPE public.subscription_plan AS ENUM ('GRATUITO', 'BASICO', 'PRO', 'CORPORATIVO');
  END IF;
END
$$;

-- 3. Tablas principales

-- 3.1 Perfiles de usuario vinculados a auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  avatar_url TEXT,
  role public.user_role NOT NULL DEFAULT 'CONDUCTOR',
  preferred_district TEXT CHECK (
    preferred_district IS NULL OR preferred_district IN (
      'Ayacucho',
      'Carmen Alto',
      'San Juan Bautista',
      'Jesús Nazareno',
      'Andrés Avelino Cáceres Dorregaray'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 Estaciones de servicio (Grifos)
CREATE TABLE IF NOT EXISTS public.gas_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ruc CHAR(11) NOT NULL UNIQUE CHECK (ruc ~ '^[0-9]{11}$'),
  name TEXT NOT NULL,
  brand TEXT,
  address TEXT NOT NULL,
  district TEXT NOT NULL CHECK (
    district IN (
      'Ayacucho',
      'Carmen Alto',
      'San Juan Bautista',
      'Jesús Nazareno',
      'Andrés Avelino Cáceres Dorregaray'
    )
  ),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location GEOGRAPHY(Point, 4326) NOT NULL,
  phone TEXT,
  services JSONB NOT NULL DEFAULT '[]'::jsonb,
  status public.station_status NOT NULL DEFAULT 'PENDIENTE',
  is_transparent_sealed BOOLEAN NOT NULL DEFAULT FALSE,
  qr_code_token TEXT UNIQUE DEFAULT encode(gen_random_bytes(12), 'hex'),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gas_stations_location
  ON public.gas_stations USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_gas_stations_district_status
  ON public.gas_stations (district, status);

CREATE INDEX IF NOT EXISTS idx_gas_stations_owner
  ON public.gas_stations (owner_id);

-- 3.3 Precios de combustible en tiempo real (moneda S/ XX.XX -> NUMERIC(6,2))
CREATE TABLE IF NOT EXISTS public.fuel_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES public.gas_stations(id) ON DELETE CASCADE,
  fuel_type public.fuel_type NOT NULL,
  price NUMERIC(6,2) NOT NULL CHECK (price > 0),
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fuel_prices_station_fuel UNIQUE (station_id, fuel_type)
);

CREATE INDEX IF NOT EXISTS idx_fuel_prices_fuel_price
  ON public.fuel_prices (fuel_type, price)
  WHERE in_stock = TRUE;

-- 3.4 Confirmaciones comunitarias de precios (regla anti-spam de 15 minutos por grifo)
CREATE TABLE IF NOT EXISTS public.price_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES public.gas_stations(id) ON DELETE CASCADE,
  fuel_type public.fuel_type NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_price NUMERIC(6,2) NOT NULL CHECK (reported_price > 0),
  is_accurate BOOLEAN NOT NULL,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_confirmations_antispam
  ON public.price_confirmations (user_id, station_id, fuel_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_confirmations_station_recent
  ON public.price_confirmations (station_id, created_at DESC);

-- 3.5 Ofertas Flash con vigencia temporal
CREATE TABLE IF NOT EXISTS public.flash_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES public.gas_stations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  fuel_type public.fuel_type,
  discount_amount NUMERIC(6,2) CHECK (discount_amount IS NULL OR discount_amount > 0),
  promo_price NUMERIC(6,2) CHECK (promo_price IS NULL OR promo_price > 0),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_flash_offers_dates CHECK (expires_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_flash_offers_active_window
  ON public.flash_offers (station_id, is_active, starts_at, expires_at);

-- 3.6 Planes de suscripción
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  station_id UUID REFERENCES public.gas_stations(id) ON DELETE SET NULL,
  plan public.subscription_plan NOT NULL DEFAULT 'GRATUITO',
  price_pen NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (price_pen >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVA' CHECK (status IN ('ACTIVA', 'PENDIENTE', 'CANCELADA', 'VENCIDA')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status
  ON public.subscriptions (user_id, status);

-- 3.7 Publicidad geolocalizada en ruta (talleres, autopartes, plan S/ 2.00/semana)
CREATE TABLE IF NOT EXISTS public.route_ads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('TALLER', 'AUTOPARTES', 'LLANTERIA', 'LUBRICENTRO', 'OTRO')),
  specialty TEXT,
  coupon_text TEXT,
  weekly_plan_pen NUMERIC(6,2) NOT NULL DEFAULT 2.00 CHECK (weekly_plan_pen >= 0),
  description TEXT,
  address TEXT NOT NULL,
  district TEXT NOT NULL CHECK (
    district IN (
      'Ayacucho',
      'Carmen Alto',
      'San Juan Bautista',
      'Jesús Nazareno',
      'Andrés Avelino Cáceres Dorregaray'
    )
  ),
  phone TEXT,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location GEOGRAPHY(Point, 4326) NOT NULL,
  radius_meters INTEGER NOT NULL DEFAULT 1500 CHECK (radius_meters > 0 AND radius_meters <= 5000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_route_ads_location
  ON public.route_ads USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_route_ads_active
  ON public.route_ads (is_active, district);

-- 4. Funciones y Triggers

-- 4.1 Actualizar columna updated_at automáticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_gas_stations_updated_at ON public.gas_stations;
CREATE TRIGGER trg_gas_stations_updated_at
  BEFORE UPDATE ON public.gas_stations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_route_ads_updated_at ON public.route_ads;
CREATE TRIGGER trg_route_ads_updated_at
  BEFORE UPDATE ON public.route_ads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4.2 Sincronizar punto PostGIS (location) desde latitude y longitude
CREATE OR REPLACE FUNCTION public.sync_geography_point()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.location = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gas_stations_sync_location ON public.gas_stations;
CREATE TRIGGER trg_gas_stations_sync_location
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.gas_stations
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_geography_point();

DROP TRIGGER IF EXISTS trg_route_ads_sync_location ON public.route_ads;
CREATE TRIGGER trg_route_ads_sync_location
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.route_ads
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_geography_point();

-- 4.3 Crear perfil automáticamente al registrarse un usuario en auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  initial_role public.user_role := 'CONDUCTOR';
BEGIN
  IF NEW.raw_user_meta_data->>'role' IN ('CONDUCTOR', 'ADMIN_GRIFO') THEN
    initial_role := (NEW.raw_user_meta_data->>'role')::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    NEW.raw_user_meta_data->>'avatar_url',
    initial_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4.3.1 Sincronizar rol inicial (CONDUCTOR o ADMIN_GRIFO) para altas recientes por OAuth
CREATE OR REPLACE FUNCTION public.set_initial_registration_role(requested_role public.user_role)
RETURNS public.user_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_profile public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuario no autenticado';
  END IF;

  SELECT * INTO current_profile
  FROM public.profiles
  WHERE id = auth.uid();

  IF NOT FOUND THEN
    RETURN 'CONDUCTOR';
  END IF;

  IF requested_role = 'ADMIN_GRIFO'
     AND current_profile.role = 'CONDUCTOR'
     AND current_profile.created_at >= NOW() - INTERVAL '10 minutes' THEN
    UPDATE public.profiles
    SET role = 'ADMIN_GRIFO'
    WHERE id = auth.uid();
    RETURN 'ADMIN_GRIFO';
  END IF;

  RETURN current_profile.role;
END;
$$;

-- 4.4 Helper para verificar rol SUPER_ADMIN sin recursión en RLS
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'SUPER_ADMIN'
  );
$$;

-- 4.5 Helper PostGIS para buscar publicidad en ruta dentro de 1.5 km (HU-11)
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

-- 5. Row Level Security (RLS)

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gas_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flash_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_ads ENABLE ROW LEVEL SECURITY;

-- 5.1 Policies: profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND role IN ('CONDUCTOR', 'ADMIN_GRIFO')
  );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "profiles_admin_update_all" ON public.profiles;
CREATE POLICY "profiles_admin_update_all"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 5.2 Policies: gas_stations (lectura pública de aprobados; edición por owner_id o SUPER_ADMIN)
DROP POLICY IF EXISTS "gas_stations_public_read" ON public.gas_stations;
CREATE POLICY "gas_stations_public_read"
  ON public.gas_stations
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'APROBADO'
    OR owner_id = auth.uid()
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "gas_stations_owner_insert" ON public.gas_stations;
CREATE POLICY "gas_stations_owner_insert"
  ON public.gas_stations
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "gas_stations_owner_update" ON public.gas_stations;
CREATE POLICY "gas_stations_owner_update"
  ON public.gas_stations
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "gas_stations_owner_delete" ON public.gas_stations;
CREATE POLICY "gas_stations_owner_delete"
  ON public.gas_stations
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_super_admin());

-- 5.3 Policies: fuel_prices (lectura pública; edición por owner_id del grifo)
DROP POLICY IF EXISTS "fuel_prices_public_read" ON public.fuel_prices;
CREATE POLICY "fuel_prices_public_read"
  ON public.fuel_prices
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND (gs.status = 'APROBADO' OR gs.owner_id = auth.uid() OR public.is_super_admin())
    )
  );

DROP POLICY IF EXISTS "fuel_prices_owner_insert" ON public.fuel_prices;
CREATE POLICY "fuel_prices_owner_insert"
  ON public.fuel_prices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "fuel_prices_owner_update" ON public.fuel_prices;
CREATE POLICY "fuel_prices_owner_update"
  ON public.fuel_prices
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "fuel_prices_owner_delete" ON public.fuel_prices;
CREATE POLICY "fuel_prices_owner_delete"
  ON public.fuel_prices
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

-- 5.4 Policies: price_confirmations (lectura pública; inserción con anti-spam de 15 minutos por grifo)
DROP POLICY IF EXISTS "price_confirmations_public_read" ON public.price_confirmations;
CREATE POLICY "price_confirmations_public_read"
  ON public.price_confirmations
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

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

-- 5.5 Policies: flash_offers (lectura pública de ofertas activas; edición por owner_id del grifo)
DROP POLICY IF EXISTS "flash_offers_public_read" ON public.flash_offers;
CREATE POLICY "flash_offers_public_read"
  ON public.flash_offers
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_active = TRUE
      AND starts_at <= NOW()
      AND expires_at > NOW()
      AND EXISTS (
        SELECT 1
        FROM public.gas_stations gs
        WHERE gs.id = station_id
          AND gs.status = 'APROBADO'
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "flash_offers_owner_insert" ON public.flash_offers;
CREATE POLICY "flash_offers_owner_insert"
  ON public.flash_offers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "flash_offers_owner_update" ON public.flash_offers;
CREATE POLICY "flash_offers_owner_update"
  ON public.flash_offers
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "flash_offers_owner_delete" ON public.flash_offers;
CREATE POLICY "flash_offers_owner_delete"
  ON public.flash_offers
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gas_stations gs
      WHERE gs.id = station_id
        AND gs.owner_id = auth.uid()
    )
    OR public.is_super_admin()
  );

-- 5.6 Policies: subscriptions
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
-- Proyecciones que utiliza HU-03. Las filas siguen filtradas por 5.1 y 5.2.
GRANT SELECT (id, role, full_name) ON TABLE public.profiles TO authenticated;
GRANT SELECT (id, owner_id, name, district, status, created_at)
  ON TABLE public.gas_stations TO authenticated;
GRANT SELECT ON TABLE public.subscriptions TO authenticated;
GRANT INSERT (user_id, station_id, plan, price_pen, status)
  ON TABLE public.subscriptions TO authenticated;

DROP POLICY IF EXISTS "subscriptions_select_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own_or_admin"
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "subscriptions_insert_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own_or_admin"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND ends_at IS NULL
    AND (
      (plan = 'GRATUITO' AND price_pen = 0.00 AND status = 'ACTIVA')
      OR (plan = 'BASICO' AND price_pen = 10.00 AND status = 'PENDIENTE')
      OR (plan = 'PRO' AND price_pen = 21.00 AND status = 'PENDIENTE')
      OR (plan = 'CORPORATIVO' AND price_pen = 39.00 AND status = 'PENDIENTE')
    )
    AND (
      station_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.gas_stations gs
        WHERE gs.id = subscriptions.station_id AND gs.owner_id = auth.uid()
      )
    )
  );

-- La autorización por rol también limita cualquier política permisiva de alta.
DROP POLICY IF EXISTS "subscriptions_grifo_self_service" ON public.subscriptions;
CREATE POLICY "subscriptions_grifo_self_service"
  ON public.subscriptions AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
    )
  );

-- Política separada para que un parche anterior no pueda reabrir el alta pagada.
DROP POLICY IF EXISTS "subscriptions_paid_approved_station" ON public.subscriptions;
CREATE POLICY "subscriptions_paid_approved_station"
  ON public.subscriptions AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (
    plan = 'GRATUITO'
    OR EXISTS (
      SELECT 1 FROM public.gas_stations gs
      WHERE gs.id = subscriptions.station_id
        AND gs.owner_id = auth.uid()
        AND gs.status = 'APROBADO'
    )
  );

DROP POLICY IF EXISTS "subscriptions_admin_update" ON public.subscriptions;
CREATE POLICY "subscriptions_admin_update"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- HU-12 puede cerrar registros históricos de cuentas que ya no son elegibles.
-- Esta política filtra filas. Los permisos de escritura se definen aparte.
DROP POLICY IF EXISTS "subscriptions_eligible_management_target" ON public.subscriptions;
CREATE POLICY "subscriptions_eligible_management_target"
  ON public.subscriptions AS RESTRICTIVE
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (
    status IN ('CANCELADA', 'VENCIDA')
    OR (
      EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = subscriptions.user_id AND p.role = 'ADMIN_GRIFO'
      )
      AND (
        plan = 'GRATUITO'
        OR EXISTS (
          SELECT 1 FROM public.gas_stations gs
          WHERE gs.id = subscriptions.station_id
            AND gs.owner_id = subscriptions.user_id
            AND gs.status = 'APROBADO'
        )
      )
    )
  );

-- Serializa las altas de un usuario para validar el alcance con datos confirmados.
-- PostgREST ejecuta las escrituras con READ COMMITTED por defecto.
CREATE OR REPLACE FUNCTION public.check_subscription_request_conflict()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'ADMIN_GRIFO'
  ) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('gasope:subscriptions:' || NEW.user_id::text, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.user_id = NEW.user_id
      AND s.station_id IS NOT DISTINCT FROM NEW.station_id
      AND (
        s.status = 'PENDIENTE'
        OR (
          s.status = 'ACTIVA'
          AND (s.ends_at IS NULL OR s.ends_at > pg_catalog.statement_timestamp())
          AND (s.plan = NEW.plan OR NEW.plan = 'GRATUITO')
        )
      )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = 'Ya existe una suscripción activa o pendiente en este alcance';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscriptions_request_conflict ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_request_conflict
  BEFORE INSERT ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.check_subscription_request_conflict();

-- 5.7 Policies: route_ads (lectura pública de anuncios vigentes; gestión solo SUPER_ADMIN)
DROP POLICY IF EXISTS "route_ads_public_read" ON public.route_ads;
CREATE POLICY "route_ads_public_read"
  ON public.route_ads
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_active = TRUE AND starts_at <= NOW() AND (ends_at IS NULL OR ends_at > NOW()))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "route_ads_admin_write" ON public.route_ads;
CREATE POLICY "route_ads_admin_write"
  ON public.route_ads
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 6. Publicación en tiempo real (Supabase Realtime)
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
  station_id uuid, name text, brand text, address text, district text,
  latitude double precision, longitude double precision,
  price numeric, in_stock boolean, updated_at timestamptz,
  is_transparent_sealed boolean, qr_code_token text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT gs.id, gs.name, gs.brand, gs.address, gs.district, gs.latitude, gs.longitude,
         fp.price, fp.in_stock, fp.updated_at,
         gs.is_transparent_sealed, gs.qr_code_token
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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.fuel_prices;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;

    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.flash_offers;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END
$$;
