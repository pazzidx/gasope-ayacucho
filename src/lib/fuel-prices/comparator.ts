import type { Database, FuelType, HuamangaDistrict } from "@/types/database";

export const FUELS = ["REGULAR", "PREMIUM", "DIESEL", "GLP", "GNV"] as const satisfies readonly FuelType[];
export const FUEL_LABELS: Record<FuelType, string> = {
  REGULAR: "Regular", PREMIUM: "Premium", DIESEL: "Diésel", GLP: "GLP", GNV: "GNV",
};
export const HUAMANGA_CENTER = { latitude: -13.1606, longitude: -74.2258 };
export type Coordinates = { latitude: number; longitude: number };
export type PublicFuelPrice = Database["public"]["Functions"]["get_public_fuel_prices"]["Returns"][number];
export type PriceResult = PublicFuelPrice & { distanceKm: number | null };
export type PriceSort = "price" | "distance";

export function distanceKm(from: Coordinates, to: Coordinates) {
  const radians = Math.PI / 180;
  const dLat = (to.latitude - from.latitude) * radians;
  const dLng = (to.longitude - from.longitude) * radians;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function comparePrices(
  prices: readonly PublicFuelPrice[],
  district: HuamangaDistrict | "",
  availableOnly: boolean,
  order: PriceSort,
  origin: Coordinates | null,
): PriceResult[] {
  return prices
    .filter((row) => (!district || row.district === district) && (!availableOnly || row.in_stock))
    .map((row) => ({ ...row, distanceKm: origin ? distanceKm(origin, row) : null }))
    .sort((a, b) => (
      (order === "distance" && a.distanceKm !== null && b.distanceKm !== null ? a.distanceKm - b.distanceKm : 0)
      || a.price - b.price
      || a.name.localeCompare(b.name, "es-PE")
      || a.station_id.localeCompare(b.station_id)
    ));
}

export const fuelUnit = (fuel: FuelType) => fuel === "GNV" ? "m³" : "galón";
export const formatFuelPrice = (price: number) => `S/ ${price.toFixed(2)}`;
export const formatDistance = (km: number) => `${km.toFixed(1)} km`;
export const formatPriceUpdate = (value: string) => new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Lima",
}).format(new Date(value));
