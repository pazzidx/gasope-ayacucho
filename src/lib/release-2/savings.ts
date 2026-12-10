export type FuelUnit = "gal" | "L" | "m³";
export type RoadTrip = { distanceKm: number; durationMinutes: number; returnKm: number | null; returnMinutes: number | null };

type Settings = {
  mode: "volume" | "budget";
  amount: number;
  inputUnit: FuelUnit;
  priceUnit: FuelUnit;
  efficiency: number;
  referencePrice: number;
  maxKm: number;
  roundTrip: boolean;
};

export function convertFuel(amount: number, from: FuelUnit, to: FuelUnit) {
  if (from === to) return amount;
  if (from === "m³" || to === "m³") return NaN;
  return from === "gal" ? amount * 3.785411784 : amount / 3.785411784;
}

const positive = (value: number) => Number.isFinite(value) && value > 0;
const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;

export function validSavingsSettings({ amount, inputUnit, priceUnit, efficiency, referencePrice, maxKm }: Settings) {
  return [convertFuel(amount, inputUnit, priceUnit), efficiency, referencePrice, maxKm].every(positive) && maxKm <= 150;
}

export function medianFuelPrice(prices: readonly number[]) {
  const sorted = prices.filter(positive).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.round((median + Number.EPSILON) * 100) / 100;
}

export function rankSavings(
  stations: readonly { id: string; price: number; road?: RoadTrip }[],
  settings: Settings,
) {
  const { mode, amount, inputUnit, priceUnit, efficiency, referencePrice, maxKm, roundTrip } = settings;
  const purchaseVolume = convertFuel(amount, inputUnit, priceUnit);
  if (!validSavingsSettings(settings)) return [];

  return stations.flatMap(({ id, price, road }) => {
    if (!positive(price) || !road || !nonnegative(road.distanceKm)
      || !nonnegative(road.durationMinutes) || road.distanceKm > maxKm) return [];
    const returnKm = roundTrip ? road.returnKm : 0;
    const returnMinutes = roundTrip ? road.returnMinutes : 0;
    if (returnKm === null || !nonnegative(returnKm) || returnMinutes === null || !nonnegative(returnMinutes)) return [];

    const travelDistanceKm = road.distanceKm + returnKm;
    const travelMinutes = road.durationMinutes + returnMinutes;
    const consumed = travelDistanceKm / efficiency;
    const travelCost = consumed * referencePrice;
    const supplyCost = mode === "budget" ? amount - travelCost : purchaseVolume * price;
    if (!positive(supplyCost)) return [];
    const volume = supplyCost / price;
    const total = supplyCost + travelCost;
    if (![consumed, travelCost, volume, total].every(Number.isFinite)) return [];
    return [{ id, price, ...road, travelDistanceKm, travelMinutes, consumed, travelCost, supplyCost, total, volume }];
  }).sort((a, b) =>
    (mode === "budget" ? b.volume - a.volume : a.total - b.total)
    || a.distanceKm - b.distanceKm || a.price - b.price || a.id.localeCompare(b.id),
  );
}

type RankedStation = ReturnType<typeof rankSavings>[number];

export function savingsAgainst(recommended: RankedStation, alternative: RankedStation, mode: Settings["mode"]) {
  return Math.max(0, mode === "budget" ? (recommended.volume - alternative.volume) * alternative.price : alternative.total - recommended.total);
}

export function explainSavings(ranked: readonly RankedStation[], mode: Settings["mode"]) {
  const recommended = ranked[0];
  if (!recommended) return null;
  const alternative = ranked.slice(1).reduce<RankedStation | undefined>(
    (cheapest, row) => !cheapest || row.price < cheapest.price ? row : cheapest, undefined,
  );
  if (!alternative) return null;
  const amount = savingsAgainst(recommended, alternative, mode);
  return {
    alternativeId: alternative.id,
    amount,
    cheaperFuelFarther: alternative.price < recommended.price && alternative.consumed > recommended.consumed,
    additionalMinutes: Math.max(0, Math.ceil(recommended.travelMinutes - alternative.travelMinutes)),
  };
}
