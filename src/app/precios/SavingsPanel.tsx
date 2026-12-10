"use client";

import { Calculator, ChevronDown, Crosshair, MapPin, Navigation } from "lucide-react";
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
    <label className="gas-field">{label}<input type="number" inputMode="decimal" min="0.01" step="any"
      value={value} onChange={event => setInput({ ...input, [field]: event.target.value })} /></label>;

  return <section className="gas-panel space-y-5" id="ahorro" aria-labelledby="savings-title">
    <header>
      <h1 className="text-2xl font-bold tracking-tight" id="savings-title">Calculadora de ahorro</h1>
      <p className="mt-1 text-sm text-slate-600">Compara cuánto pagarías por el combustible y el viaje al grifo.</p>
    </header>

    <fieldset className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 font-semibold">Punto de partida</legend>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button type="button" className="gas-button min-h-11" disabled={location.busy} onClick={onLocate}>
          <Crosshair size={17} aria-hidden="true" />{location.busy ? "Buscando GPS…" : "Usar mi GPS"}
        </button>
        <button type="button" className="gas-button min-h-11" aria-expanded={location.choosing} onClick={onChoose}>
          <MapPin size={17} aria-hidden="true" />{location.choosing ? "Cerrar mapa" : "Elegir en el mapa"}
        </button>
      </div>
      {location.error && <p role="status" className="text-sm text-rose-800">{location.error}</p>}
      {location.origin && <p className="text-sm font-medium text-teal-900">
        Origen seleccionado · {location.origin.latitude.toFixed(4)}, {location.origin.longitude.toFixed(4)}
      </p>}
      {location.choosing && picker}
      {location.choosing && coordinatesForm}
    </fieldset>

    <form className="space-y-4" noValidate onSubmit={event => {
      event.preventDefault();
      setAttempted(true);
      if (location.origin && hasStock && valid && !pricesUnavailable) onCalculate();
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="gas-field">Combustible<select value={fuel} onChange={event => onFuel(event.target.value as FuelType)}>
          {FUELS.map(option => <option key={option} value={option}>{FUEL_LABELS[option]}</option>)}
        </select></label>
        <label className="gas-field">Tipo de vehículo<select value={input.vehicle}
          onChange={event => setInput({ ...input, vehicle: event.target.value as Vehicle, efficiency: null })}>
          {Object.keys(efficiencies).map(vehicle => <option key={vehicle}>{vehicle}</option>)}
        </select></label>
        {budgetMode ? numericInput("Presupuesto total (S/)", "budget")
          : numericInput("Cantidad a comprar (" + (fuel === "GNV" ? "m³" : input.unit === "L" ? "litros" : "galones") + ")", "amount")}
      </div>
      <p className="text-sm text-slate-600">
        Rendimiento {input.efficiency === null ? "orientativo" : "elegido"} · {values.efficiency || "—"} km/{unit}
        {values.referencePrice > 0 && <> · Referencia {formatFuelPrice(values.referencePrice)} por {unit}</>}
      </p>
      <button type="submit" className="gas-button gas-primary min-h-12 w-full px-5 text-base sm:w-auto" disabled={loadingPrices || pending}>
        <Calculator size={19} aria-hidden="true" />Calcular mi ahorro
      </button>
      {status && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{status}</p>}

      <details className="rounded-xl border border-slate-200">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-semibold text-teal-900 [&::-webkit-details-marker]:hidden">
          Opciones avanzadas <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="grid gap-3 border-t border-slate-200 p-3 sm:grid-cols-2">
          <label className="gas-field">Modo de cálculo<select value={input.mode} onChange={event => setInput({ ...input, mode: event.target.value === "budget" ? "budget" : "volume" })}>
            <option value="volume">Cantidad fija</option><option value="budget">Presupuesto fijo</option>
          </select></label>
          {!budgetMode && fuel !== "GNV" && <label className="gas-field">Unidad de compra<select value={input.unit}
            onChange={event => setInput({ ...input, unit: event.target.value === "L" ? "L" : "gal" })}>
            <option value="gal">Galones</option><option value="L">Litros</option>
          </select></label>}
          {numericInput("Rendimiento del vehículo (km/" + unit + ")", "efficiency", input.efficiency ?? String(values.efficiency))}
          {numericInput("Precio de referencia (S/ por " + unit + ")", "reference", input.reference ?? (median?.toFixed(2) ?? ""))}
          {numericInput("Distancia máxima de ida (km)", "maxKm")}
          <label className="gas-field">Recorrido<select value={input.roundTrip ? "round" : "one"}
            onChange={event => setInput({ ...input, roundTrip: event.target.value === "round" })}>
            <option value="one">Solo ida</option><option value="round">Ida y vuelta</option>
          </select></label>
          <p className="text-sm text-slate-600 sm:col-span-2">La referencia automática es la mediana de los precios publicados con stock. Ajusta el rendimiento si conoces el de tu vehículo.</p>
          {(input.efficiency !== null || input.reference !== null) && <button type="button" className="justify-self-start text-left text-sm font-semibold text-teal-800 underline"
            onClick={() => setInput({ ...input, efficiency: null, reference: null })}>Restaurar rendimiento y precio de referencia</button>}
        </div>
      </details>
    </form>

    {best && <>
      <article ref={result} tabIndex={-1} className="scroll-mb-20 space-y-4 rounded-2xl border border-teal-800 bg-teal-950 p-4 text-white sm:p-5" aria-label="Grifo recomendado">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-sm font-semibold text-teal-200">Grifo recomendado</p>
            <h3 className="text-xl font-bold sm:text-2xl">{stationNames.get(best.id)}</h3></div>
          <button type="button" onClick={() => onDirections(best.id)}
            className="gas-button min-h-11 w-full border-white bg-white text-teal-950 sm:w-auto">
            <Navigation size={17} aria-hidden="true" />Cómo llegar
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <Metric label={"Precio por " + unit} value={formatFuelPrice(best.price)} />
          <Metric label="Distancia por carretera" value={input.roundTrip && best.returnKm !== null
            ? (best.distanceKm + best.returnKm).toFixed(1) + " km ida y vuelta"
            : best.distanceKm.toFixed(1) + " km de ida · " + Math.ceil(best.durationMinutes) + " min"} />
          <Metric label="Costo de desplazamiento" value={formatFuelPrice(best.travelCost)} />
          <Metric label="Costo de compra" value={formatFuelPrice(best.supplyCost)} />
          <Metric label="Costo total" value={formatFuelPrice(best.total)} />
          <Metric label="Ahorro estimado" value={comparison ? formatFuelPrice(Math.max(0, budgetMode
            ? (best.volume - comparison.volume) * comparison.price : comparison.total - best.total)) : "Sin comparación"} />
        </dl>
        <p className="text-sm text-teal-100">{budgetMode && <>Compras {best.volume.toFixed(2)} {values.priceUnit} con el saldo. </>}
          {comparison ? <>Comparado con {stationNames.get(comparison.id)}, el menor precio entre las otras opciones con ruta.
            {budgetMode && <> El ahorro se estima para comprar la misma cantidad.</>}</>
            : "Solo se encontró una opción con ruta para este cálculo."}</p>
      </article>

      <section aria-label="Comparación de grifos" className="space-y-3">
        <div><h3 className="text-lg font-bold">Comparación de grifos</h3>
          <p className="text-sm text-slate-600">{budgetMode ? "Combustible que podrías comprar con tu presupuesto" : "Costo total de compra y desplazamiento"}</p></div>
        <ol className="grid gap-2">
          {results.map(row => <li key={row.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start justify-between gap-3">
              <button type="button" className="text-left font-semibold text-teal-900 underline" onClick={() => onSelect(row.id)}>{stationNames.get(row.id)}</button>
              <strong className="shrink-0 tabular-nums">{budgetMode ? row.volume.toFixed(2) + " " + values.priceUnit : formatFuelPrice(row.total)}</strong>
            </div>
            <div aria-hidden="true" className="my-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={"h-full rounded-full " + (row.id === best.id ? "bg-teal-700" : "bg-teal-300")} style={{ width: (metric(row) / upper * 100) + "%" }} />
            </div>
            <p className="text-sm text-slate-600">{formatFuelPrice(row.price)} por {unit} · {row.distanceKm.toFixed(1)} km por carretera</p>
          </li>)}
        </ol>
      </section>
    </>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-white/10 p-2.5 sm:p-3">
    <dt className="text-teal-100">{label}</dt><dd className="mt-1 font-bold tabular-nums">{value}</dd>
  </div>;
}
