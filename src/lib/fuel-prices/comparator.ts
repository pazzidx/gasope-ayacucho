import type {
  Database,
  FuelType,
  HuamangaDistrict,
  RouteAdCategory,
} from "@/types/database";

export const FUELS = [
  "REGULAR",
  "PREMIUM",
  "DIESEL",
  "GLP",
  "GNV",
] as const satisfies readonly FuelType[];

export const FUEL_LABELS: Record<FuelType, string> = {
  REGULAR: "Regular",
  PREMIUM: "Premium",
  DIESEL: "Diésel",
  GLP: "GLP",
  GNV: "GNV",
};

export const ROUTE_AD_CATEGORY_LABELS: Record<RouteAdCategory, string> = {
  TALLER: "Taller mecánico",
  LUBRICENTRO: "Lubricentro",
  LLANTERIA: "Llantería",
  AUTOPARTES: "Autopartes",
  OTRO: "Servicio automotriz",
};

export const HUAMANGA_CENTER = { latitude: -13.1606, longitude: -74.2258 };
export const PLAZA_DE_ARMAS_HUAMANGA = {
  latitude: -13.1631,
  longitude: -74.2236,
};

export type Coordinates = { latitude: number; longitude: number };

export type BasePublicFuelPrice =
  Database["public"]["Functions"]["get_public_fuel_prices"]["Returns"][number];

export interface RecentConfirmation {
  id: string;
  station_id: string;
  fuel_type: FuelType;
  reported_price: number;
  is_accurate: boolean;
  comment: string | null;
  created_at: string;
}

export type PublicFuelPrice = BasePublicFuelPrice & {
  brand?: string | null;
  phone?: string | null;
  services?: string[];
  is_transparent_sealed?: boolean;
  qr_code_token?: string | null;
  confirmations_count?: number;
  last_confirmed_at?: string | null;
  recent_confirmations?: RecentConfirmation[];
};

export type PriceResult = PublicFuelPrice & { distanceKm: number | null };
export type PriceSort = "price" | "distance";

export interface DispersedPriceResult extends PriceResult {
  mapLatitude: number;
  mapLongitude: number;
  isDispersed: boolean;
}

export interface RouteAdItem {
  id: string;
  business_name: string;
  category: RouteAdCategory;
  specialty: string | null;
  coupon_text: string | null;
  weekly_plan_pen: number;
  description: string | null;
  address: string;
  district: HuamangaDistrict;
  phone: string | null;
  latitude: number;
  longitude: number;
  radius_meters: number;
  distanceKm: number | null;
}

export function distanceKm(from: Coordinates, to: Coordinates) {
  const radians = Math.PI / 180;
  const dLat = (to.latitude - from.latitude) * radians;
  const dLng = (to.longitude - from.longitude) * radians;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(from.latitude * radians) *
      Math.cos(to.latitude * radians) *
      Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function comparePrices(
  prices: readonly PublicFuelPrice[],
  district: HuamangaDistrict | "",
  availableOnly: boolean,
  order: PriceSort,
  origin: Coordinates | null
): PriceResult[] {
  return prices
    .filter(
      (row) =>
        (!district || row.district === district) &&
        (!availableOnly || row.in_stock)
    )
    .map((row) => ({
      ...row,
      distanceKm: origin ? distanceKm(origin, row) : null,
    }))
    .sort(
      (a, b) =>
        (order === "distance" &&
        a.distanceKm !== null &&
        b.distanceKm !== null
          ? a.distanceKm - b.distanceKm
          : 0) ||
        a.price - b.price ||
        a.name.localeCompare(b.name, "es-PE") ||
        a.station_id.localeCompare(b.station_id)
    );
}

/**
 * Dispersa automáticamente marcadores que comparten coordenadas idénticas (offset ~20 m)
 * para evitar superposición de pines y asegurar que todos sean visibles y seleccionables.
 */
export function disperseOverlappingStations(
  stations: readonly PriceResult[],
  radiusMeters = 20
): DispersedPriceResult[] {
  const groups = new Map<string, PriceResult[]>();

  for (const station of stations) {
    const key = `${station.latitude.toFixed(5)}:${station.longitude.toFixed(5)}`;
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(station);
    } else {
      groups.set(key, [station]);
    }
  }

  const dispersedById = new Map<string, DispersedPriceResult>();

  for (const group of groups.values()) {
    if (group.length === 1) {
      const only = group[0];
      dispersedById.set(only.station_id, {
        ...only,
        mapLatitude: only.latitude,
        mapLongitude: only.longitude,
        isDispersed: false,
      });
      continue;
    }

    const total = group.length;
    group.forEach((station, index) => {
      const angle = (2 * Math.PI * index) / total;
      const latRadians = (station.latitude * Math.PI) / 180;
      const dLat = (radiusMeters / 111_320) * Math.sin(angle);
      const cosLat = Math.max(0.2, Math.cos(latRadians));
      const dLng = (radiusMeters / (111_320 * cosLat)) * Math.cos(angle);

      dispersedById.set(station.station_id, {
        ...station,
        mapLatitude: station.latitude + dLat,
        mapLongitude: station.longitude + dLng,
        isDispersed: true,
      });
    });
  }

  return stations.map((station) => dispersedById.get(station.station_id)!);
}

export interface SavingsCalculation {
  cheapest: PriceResult;
  mostExpensive: PriceResult;
  precioMin: number;
  precioMax: number;
  galonesBase: number;
  galonesEnBarato: number;
  ahorro: number;
  cheapestTotal: number;
  expensiveTotal: number;
}

/**
 * Calculadora de ahorro:
 * - Modo Soles: galonesBase = montoSoles / precioMax; ahorro = galonesBase * (precioMax - precioMin)
 *   (Ej. S/ 50.00 entre S/ 16.20 y S/ 16.80 -> S/ 1.79)
 * - Modo Galones: ahorro = galones * (precioMax - precioMin)
 */
export function calculateFuelSavings(
  mode: "soles" | "volume",
  amount: number,
  stations: readonly PriceResult[]
): SavingsCalculation | null {
  if (!Number.isFinite(amount) || amount <= 0 || stations.length < 2) {
    return null;
  }

  const validStations = stations.filter(
    (item) => Number.isFinite(item.price) && item.price > 0
  );
  if (validStations.length < 2) return null;

  let cheapest = validStations[0];
  let mostExpensive = validStations[0];

  for (const station of validStations) {
    if (station.price < cheapest.price) cheapest = station;
    if (station.price > mostExpensive.price) mostExpensive = station;
  }

  const precioMin = cheapest.price;
  const precioMax = mostExpensive.price;

  if (mode === "soles") {
    const galonesBase = amount / precioMax;
    const galonesEnBarato = amount / precioMin;
    const ahorro = galonesBase * (precioMax - precioMin);

    return {
      cheapest,
      mostExpensive,
      precioMin,
      precioMax,
      galonesBase,
      galonesEnBarato,
      ahorro,
      cheapestTotal: amount,
      expensiveTotal: galonesEnBarato * precioMax,
    };
  }

  const galonesBase = amount;
  const ahorro = galonesBase * (precioMax - precioMin);
  const cheapestTotal = galonesBase * precioMin;
  const expensiveTotal = galonesBase * precioMax;

  return {
    cheapest,
    mostExpensive,
    precioMin,
    precioMax,
    galonesBase,
    galonesEnBarato: galonesBase,
    ahorro,
    cheapestTotal,
    expensiveTotal,
  };
}

export const fuelUnit = (fuel: FuelType) => (fuel === "GNV" ? "m³" : "galón");
export const formatFuelPrice = (price: number) => `S/\u00A0${price.toFixed(2)}`;
export const formatDistance = (km: number) => `${km.toFixed(1)} km`;
export const formatPriceUpdate = (value: string) =>
  new Intl.DateTimeFormat("es-PE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(new Date(value));
