"use client";

import { Calculator, ChevronDown, Crosshair, Fuel, MapPin, Navigation } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatFuelPrice, FUEL_LABELS, FUELS, type Coordinates } from "@/lib/fuel-prices/comparator";
import type { FuelType } from "@/types/database";
import { type FuelUnit, type rankSavings } from "@/lib/release-2/savings";

const efficiencies = {
  Auto: [42, 15],
  Motocicleta: [105, 38],
  Camioneta: [30, 11],
  Camión: [15, 5],
  Otro: [35, 12],
} as const;
type Vehicle = keyof typeof efficiencies;

export type SavingsInput = {
  mode: "volume" | "budget";
  amount: string;
  budget: string;
  unit: FuelUnit;
  vehicle: Vehicle;
  efficiency: string | null;
  reference: string | null;
  maxKm: string;
  roundTrip: boolean;
};
export const initialSavings: SavingsInput = {
  mode: "volume", amount: "5", budget: "75", unit: "gal", vehicle: "Auto",
  efficiency: null, reference: null, maxKm: "25", roundTrip: false,
};

export function savingsSettings(fuel: FuelType, input: SavingsInput, median: number | null) {
  const priceUnit = fuel === "GNV" ? "m³" : "gal";
  const efficiency = Number(input.efficiency ?? efficiencies[input.vehicle][priceUnit === "m³" ? 1 : 0]);
  const referencePrice = Number(input.reference ?? median);
  return {
    mode: input.mode, amount: Number(input.mode === "budget" ? input.budget : input.amount),
    inputUnit: priceUnit === "m³" ? priceUnit : input.unit, priceUnit, efficiency, referencePrice,
    maxKm: Number(input.maxKm), roundTrip: input.roundTrip,
  } as const;
}

type Result = ReturnType<typeof rankSavings>[number];
const fieldClass = "grid min-w-0 gap-1 text-sm font-medium text-neutral-200 [&_input]:min-h-11 [&_select]:min-h-11 [&_input]:min-w-0 [&_select]:min-w-0 [&_input]:rounded-full [&_select]:rounded-full [&_input]:border [&_select]:border [&_input]:border-neutral-600 [&_select]:border-neutral-600 [&_input]:bg-neutral-900 [&_select]:bg-neutral-900 [&_input]:px-3 [&_select]:px-3 [&_input]:text-white [&_select]:text-white";
const actionClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-neutral-600 px-3 py-2 text-sm font-semibold text-neutral-100 hover:bg-neutral-700 disabled:opacity-60";

export function SavingsPanel({
  fuel, onFuel, input, setInput, median, location, onLocate, onChoose, picker, coordinatesForm, onCalculate,
  results, stationNames, onSelect, onDirections, loadingPrices, pricesUnavailable, hasStock, submitted, stale, pending, failed,
}: {
  fuel: FuelType;
  onFuel: (fuel: FuelType) => void;
  input: SavingsInput;
  setInput: (value: SavingsInput) => void;
  median: number | null;
  location: { origin: Coordinates | null; busy: boolean; error: string; choosing: boolean };
  onLocate: () => void;
  onChoose: () => void;
  picker: ReactNode;
  coordinatesForm: ReactNode;
  onCalculate: () => void;
  results: Result[];
  stationNames: Map<string, string>;
  onSelect: (id: string) => void;
  onDirections: (id: string) => void;
  loadingPrices: boolean;
  pricesUnavailable: boolean;
  hasStock: boolean;
  submitted: boolean;
  stale: boolean;
  pending: boolean;
  failed: boolean;
}) {
  const [attempted, setAttempted] = useState(false);
  const result = useRef<HTMLElement>(null);
  const values = savingsSettings(fuel, input, median);
  const unit = values.priceUnit === "gal" ? "galón" : "m³";
  const budgetMode = input.mode === "budget";
  const valid = [values.amount, values.efficiency, values.referencePrice, values.maxKm]
    .every(value => Number.isFinite(value) && value > 0) && values.maxKm <= 150;
  const best = submitted && !pending ? results[0] : undefined;
  const hasResult = Boolean(best);
  useEffect(() => {
    if (hasResult) result.current?.focus({ preventScroll: false });
  }, [hasResult]);
  const comparison = results.slice(1).reduce<Result | undefined>(
    (cheapest, row) => !cheapest || row.price < cheapest.price ? row : cheapest, undefined,
  );
  const metric = (row: Result) => budgetMode ? row.volume : row.total;
  const upper = Math.max(...results.map(metric), 1);
  const status = loadingPrices ? "Consultando precios del combustible…"
    : pricesUnavailable ? "No pudimos consultar los precios. Reintenta la carga para calcular."
    : !hasStock ? "No hay grifos con este combustible disponible. Elige otro combustible."
    : attempted && !location.origin ? "Indica tu punto de partida con el GPS o en el mapa."
    : attempted && !valid ? "Usa valores mayores que cero y una distancia máxima de hasta 150 km en Opciones avanzadas."
    : pending ? "Consultando distancias por carretera…"
    : submitted && failed ? "No pudimos consultar todas las rutas. Pulsa Calcular mi ahorro para reintentar."
    : submitted && !best ? (budgetMode
      ? "No hay rutas utilizables dentro del alcance y el presupuesto. Revisa ambos valores."
      : "No hay rutas por carretera dentro del alcance indicado. Revisa el origen o las opciones del recorrido.")
    : stale ? "Vuelve a calcular para aplicar los cambios." : "";
  const numericInput = (label: string, field: "amount" | "budget" | "efficiency" | "reference" | "maxKm", value = input[field] ?? "") =>
    <label className={fieldClass}>{label}<input form="savings-calculation" type="number" inputMode="decimal" min="0.01" step="any"
      value={value} onChange={event => setInput({ ...input, [field]: event.target.value })} /></label>;

  return <section className="space-y-5 rounded-2xl border border-neutral-700 bg-[#202020] p-4 text-neutral-100 [color-scheme:dark] sm:p-6 [&_:focus-visible]:outline-emerald-300!" id="ahorro" aria-labelledby="savings-title">
    <header className="flex items-start gap-3">
      <Calculator className="mt-1 shrink-0 text-emerald-400" size={20} aria-hidden="true" />
      <div><h1 className="text-xl font-bold tracking-tight" id="savings-title">¿Dónde me conviene abastecerme?</h1>
        <p className="mt-1 text-sm text-neutral-300">Encuentra el grifo que realmente te permite ahorrar.</p></div>
    </header>

    <form id="savings-calculation" className="space-y-3" noValidate onSubmit={event => {
      event.preventDefault();
      setAttempted(true);
      if (location.origin && hasStock && valid && !pricesUnavailable) onCalculate();
    }}>
      <div className="flex gap-1" role="group" aria-label="Modo de cálculo">
        {([["volume", "Por cantidad"], ["budget", "Por presupuesto"]] as const).map(([mode, label]) =>
          <button key={mode} type="button" aria-pressed={input.mode === mode} onClick={() => { if (input.mode !== mode) setInput({ ...input, mode }); }}
            className="min-h-11 rounded-full px-3 text-sm font-semibold text-neutral-300 aria-pressed:bg-neutral-700 aria-pressed:text-white">
            {label}
          </button>)}
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <label className={fieldClass}>Combustible<select value={fuel} onChange={event => onFuel(event.target.value as FuelType)}>
          {FUELS.map(option => <option key={option} value={option}>{FUEL_LABELS[option]}</option>)}
        </select></label>
        {budgetMode ? numericInput("Presupuesto total (S/)", "budget")
          : numericInput(fuel === "GNV" ? "m³ a comprar" : input.unit === "L" ? "Litros a comprar" : "Galones a comprar", "amount")}
        <label className={fieldClass}>Mi vehículo<select value={input.vehicle}
          onChange={event => setInput({ ...input, vehicle: event.target.value as Vehicle, efficiency: null })}>
          {Object.keys(efficiencies).map(vehicle => <option key={vehicle} value={vehicle}>{vehicle === "Auto" ? "Automóvil" : vehicle}</option>)}
        </select></label>
        {numericInput("Rendimiento estimado (km/" + values.priceUnit + ")", "efficiency", input.efficiency ?? String(values.efficiency))}
      </div>
      <p className="text-xs text-neutral-300">Rendimiento orientativo y editable según tu vehículo.</p>
    </form>

    <fieldset className="min-w-0 space-y-3 rounded-xl border border-neutral-700 p-3">
      <legend className="sr-only">Punto de partida</legend>
      <div className="flex gap-2">
        <MapPin className="mt-0.5 shrink-0 text-emerald-400" size={17} aria-hidden="true" />
        <div><p className="text-sm font-semibold">Punto de partida</p>
          <p className="text-xs text-neutral-300">{location.origin
            ? "Origen seleccionado · " + location.origin.latitude.toFixed(4) + ", " + location.origin.longitude.toFixed(4)
            : "Usa el GPS o marca un punto en el mapa."}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={actionClass} disabled={location.busy} onClick={onLocate}>
          <Crosshair size={16} aria-hidden="true" />{location.busy ? "Buscando GPS…" : "Usar mi GPS"}
        </button>
        <button type="button" className={actionClass} aria-expanded={location.choosing} onClick={onChoose}>
          {location.choosing ? "Cerrar mapa" : "Elegir en el mapa"}
        </button>
      </div>
      {location.error && <p role="status" className="text-sm text-rose-300">{location.error}</p>}
      {location.choosing && picker}
      {location.choosing && <div className="rounded-lg bg-neutral-100 p-3 text-neutral-900 [color-scheme:light]">{coordinatesForm}</div>}
    </fieldset>

    <fieldset className="flex flex-wrap gap-x-4" aria-label="Recorrido">
      {([[false, "Solo ida"], [true, "Ida y vuelta"]] as const).map(([roundTrip, label]) =>
        <label key={label} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input type="radio" name="savings-trip" checked={input.roundTrip === roundTrip} className="size-4 accent-emerald-400"
            onChange={() => setInput({ ...input, roundTrip })} />{label}
        </label>)}
    </fieldset>
    <div className="space-y-2">
      <button form="savings-calculation" type="submit" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-neutral-100 px-4 font-semibold text-neutral-950 hover:bg-white disabled:opacity-60" disabled={loadingPrices || pending}>
        <Calculator size={17} aria-hidden="true" />Calcular mi ahorro
      </button>
      {status && <p role="status" className="rounded-lg bg-neutral-800 p-3 text-sm text-neutral-200">{status}</p>}
    </div>

    <details className="rounded-xl border border-neutral-700">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-neutral-200 [&::-webkit-details-marker]:hidden">
        Opciones avanzadas <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="grid gap-3 border-t border-neutral-700 p-3 sm:grid-cols-2">
          {!budgetMode && fuel !== "GNV" && <label className={fieldClass}>Unidad de compra<select value={input.unit}
            onChange={event => setInput({ ...input, unit: event.target.value === "L" ? "L" : "gal" })}>
            <option value="gal">Galones</option><option value="L">Litros</option>
          </select></label>}
          {numericInput("Precio de referencia (S/ por " + unit + ")", "reference", input.reference ?? (median?.toFixed(2) ?? ""))}
          {numericInput("Distancia máxima de ida (km)", "maxKm")}
          <p className="text-sm text-neutral-300 sm:col-span-2">La referencia automática es la mediana de los precios publicados con stock.</p>
          {(input.efficiency !== null || input.reference !== null) && <button type="button" className="justify-self-start text-left text-sm font-semibold text-emerald-300 underline"
            onClick={() => setInput({ ...input, efficiency: null, reference: null })}>Restaurar rendimiento y precio de referencia</button>}
      </div>
    </details>

    {best && <>
      <article ref={result} tabIndex={-1} className="scroll-mb-20 space-y-3 border-t border-neutral-700 pt-4" aria-label="Grifo recomendado">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-neutral-300">Grifo recomendado</p>
            <h2 className="mt-1 text-xl font-bold">{stationNames.get(best.id)}</h2></div>
          <button type="button" onClick={() => onDirections(best.id)} className={actionClass}>
            <Navigation size={17} aria-hidden="true" />Cómo llegar
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Metric label="Costo total estimado" value={formatFuelPrice(best.total)} emphasis />
          <Metric label="Distancia por carretera" value={input.roundTrip && best.returnKm !== null
            ? (best.distanceKm + best.returnKm).toFixed(1) + " km ida y vuelta"
            : best.distanceKm.toFixed(1) + " km de ida · " + Math.ceil(best.durationMinutes) + " min"} emphasis />
          <Metric label={"Precio por " + unit} value={formatFuelPrice(best.price)} />
          <Metric label="Costo de desplazamiento" value={formatFuelPrice(best.travelCost)} />
          <Metric label="Costo de compra" value={formatFuelPrice(best.supplyCost)} />
          <Metric label="Ahorro estimado" value={comparison ? formatFuelPrice(Math.max(0, budgetMode
            ? (best.volume - comparison.volume) * comparison.price : comparison.total - best.total)) : "Sin comparación"} emphasis={Boolean(comparison)} />
        </dl>
        <p className="text-sm text-neutral-300">{budgetMode && <>Compras {best.volume.toFixed(2)} {values.priceUnit} con el saldo. </>}
          {comparison ? <>Comparado con {stationNames.get(comparison.id)}, el menor precio entre las otras opciones con ruta.
            {budgetMode && <> El ahorro se estima para comprar la misma cantidad.</>}</>
            : "Solo se encontró una opción con ruta para este cálculo."}</p>
      </article>

      <section aria-label="Comparación de grifos" className="space-y-2 border-t border-neutral-700 pt-4">
        <div><h2 className="text-base font-bold">Comparación de grifos</h2>
          <p className="text-xs text-neutral-300">{budgetMode ? "Combustible que podrías comprar con tu presupuesto" : "Costo total de compra y desplazamiento"}</p></div>
        <ol className="divide-y divide-neutral-700">
          {results.map(row => <li key={row.id} className="flex items-start gap-2 py-2.5">
            <Fuel size={17} aria-hidden="true" className={row.id === best.id ? "mt-1 shrink-0 text-emerald-400" : "mt-1 shrink-0 text-neutral-300"} />
            <div className="min-w-0 flex-1">
              <button type="button" className="text-left text-sm font-semibold hover:underline" onClick={() => onSelect(row.id)}>{stationNames.get(row.id)}</button>
              <p className="mt-0.5 text-xs text-neutral-300">{formatFuelPrice(row.price)}/{unit} · {row.distanceKm.toFixed(1)} km · Viaje {formatFuelPrice(row.travelCost)}</p>
              <div aria-hidden="true" className="mt-1.5 h-1 max-w-48 overflow-hidden rounded-full bg-neutral-700">
                <div className={"h-full rounded-full " + (row.id === best.id ? "bg-emerald-400" : "bg-neutral-500")} style={{ width: (metric(row) / upper * 100) + "%" }} />
              </div>
            </div>
            <div className="shrink-0 text-right text-sm">
              <strong className="tabular-nums">{budgetMode ? row.volume.toFixed(2) + " " + values.priceUnit : formatFuelPrice(row.total)}</strong>
              {row.id === best.id && <p className="text-xs text-emerald-300">Recomendado</p>}
            </div>
          </li>)}
        </ol>
      </section>
    </>}
  </section>;
}

function Metric({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return <div>
    <dt className="text-xs text-neutral-300">{label}</dt>
    <dd className={"mt-0.5 font-bold tabular-nums " + (emphasis ? "text-base text-emerald-300" : "text-neutral-100")}>{value}</dd>
  </div>;
}
