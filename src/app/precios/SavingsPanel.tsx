"use client";

import { Calculator, Crosshair, MapPin, Navigation } from "lucide-react";
import type { ReactNode } from "react";
import { formatFuelPrice, FUEL_LABELS, FUELS, type Coordinates } from "@/lib/fuel-prices/comparator";
import type { FuelType } from "@/types/database";
import { explainSavings, savingsAgainst, validSavingsSettings, type FuelUnit, type rankSavings } from "@/lib/release-2/savings";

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
  fuel, onFuel, input, setInput, median, location, onLocate, onChoose, coordinatesForm,
  results, stationNames, onSelect, onDirections, onMap, onRetry, loadingPrices, pricesUnavailable,
  hasStock, pending, failed, unavailableRoutes,
}: {
  fuel: FuelType;
  onFuel: (fuel: FuelType) => void;
  input: SavingsInput;
  setInput: (value: SavingsInput) => void;
  median: number | null;
  location: { origin: Coordinates | null; busy: boolean; error: string; choosing: boolean };
  onLocate: () => void;
  onChoose: () => void;
  coordinatesForm: ReactNode;
  results: Result[];
  stationNames: Map<string, string>;
  onSelect: (id: string) => void;
  onDirections: (id: string) => void;
  onMap: () => void;
  onRetry: () => void;
  loadingPrices: boolean;
  pricesUnavailable: boolean;
  hasStock: boolean;
  pending: boolean;
  failed: boolean;
  unavailableRoutes: number;
}) {
  const values = savingsSettings(fuel, input, median);
  const unit = values.priceUnit === "gal" ? "galón" : "m³";
  const purchaseUnit = values.inputUnit === "gal" ? "gal" : values.inputUnit;
  const budgetMode = input.mode === "budget";
  const best = results[0];
  const savings = explainSavings(results, input.mode);
  const alternativeName = savings ? stationNames.get(savings.alternativeId) : undefined;
  const bestName = best ? stationNames.get(best.id) : undefined;
  const status = loadingPrices ? "Consultando los precios publicados…"
    : pricesUnavailable ? "Los precios actualizados no están disponibles."
    : !location.origin ? "Indica tu punto de partida para comparar por carretera."
    : pending ? "Consultando distancias y tiempos por carretera…"
    : failed ? "No pudimos completar la consulta de rutas."
    : !hasStock ? "No hay combustible disponible para esta selección."
    : !validSavingsSettings(values) ? "Revisa la cantidad, el rendimiento y los valores avanzados."
    : !best ? (budgetMode ? "Ningún grifo tiene una ruta compatible con el alcance y el presupuesto."
      : "No hay rutas utilizables para este recorrido dentro del alcance indicado.") : "";
  const numericInput = (label: string, field: "amount" | "budget" | "efficiency" | "reference" | "maxKm", value = input[field] ?? "") =>
    <label className="gas-field">{label}<input type="number" inputMode="decimal" min="0.01" step="any"
      value={value} onChange={event => setInput({ ...input, [field]: event.target.value })} /></label>;

  return <section className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3" aria-labelledby="savings-title">
    <h2 className="flex items-center gap-2 font-bold text-teal-950" id="savings-title"><Calculator size={17} aria-hidden="true" /> Asistente de abastecimiento</h2>
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1" role="group" aria-label="Modo de cálculo">
      {([["volume", "Cantidad"], ["budget", "Presupuesto"]] as const).map(([mode, label]) =>
        <button key={mode} type="button" aria-pressed={input.mode === mode} onClick={() => setInput({ ...input, mode })}
          className="min-h-10 rounded-lg px-1 text-xs font-semibold text-slate-700 aria-pressed:bg-white aria-pressed:text-teal-950 aria-pressed:shadow-xs">
          {label}
        </button>)}
    </div>
    <div className="grid grid-cols-2 items-end gap-2">
      <label className="gas-field">Combustible<select value={fuel} onChange={event => onFuel(event.target.value as FuelType)}>
        {FUELS.map(option => <option key={option} value={option}>{FUEL_LABELS[option]}</option>)}
      </select></label>
      {budgetMode ? numericInput("Presupuesto (S/)", "budget")
        : numericInput(fuel === "GNV" ? "m³ a comprar" : input.unit === "L" ? "Litros a comprar" : "Galones a comprar", "amount")}
      <label className="gas-field">Vehículo<select value={input.vehicle}
        onChange={event => setInput({ ...input, vehicle: event.target.value as Vehicle, efficiency: null })}>
        {Object.keys(efficiencies).map(vehicle => <option key={vehicle} value={vehicle}>{vehicle === "Auto" ? "Automóvil" : vehicle}</option>)}
      </select></label>
      {numericInput("Rendimiento (km/" + values.priceUnit + ")", "efficiency", input.efficiency ?? String(values.efficiency))}
    </div>
    <p className="text-xs text-slate-600">El rendimiento es una estimación editable.</p>

    <fieldset className="min-w-0 space-y-2 border-t border-slate-200 pt-2" aria-label="Punto de partida">
      <p className="flex items-center gap-1 text-sm font-semibold"><MapPin size={15} className="text-teal-700" aria-hidden="true" /> Punto de partida</p>
      {location.origin && <p className="text-xs text-slate-600">Origen seleccionado · {location.origin.latitude.toFixed(4)}, {location.origin.longitude.toFixed(4)}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="gas-button px-2" disabled={location.busy} onClick={onLocate}>
          <Crosshair size={15} className="shrink-0" aria-hidden="true" />{location.busy ? "Buscando GPS…" : "Usar mi GPS"}
        </button>
        <button type="button" className="gas-button px-2" aria-expanded={location.choosing} onClick={onChoose}>
          {location.choosing ? "Cancelar selección" : "Elegir en el mapa"}
        </button>
      </div>
      {location.error && <p role="status" className="text-sm text-rose-800">{location.error}</p>}
      {location.choosing && coordinatesForm}
    </fieldset>

    <details className="rounded-xl border border-slate-200 bg-white">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-teal-900">Opciones avanzadas</summary>
      <div className="grid gap-2 border-t border-slate-200 p-3">
        {!budgetMode && fuel !== "GNV" && <label className="gas-field">Unidad de compra<select value={input.unit}
          onChange={event => setInput({ ...input, unit: event.target.value === "L" ? "L" : "gal" })}>
          <option value="gal">Galones</option><option value="L">Litros</option>
        </select></label>}
        {numericInput("Precio de referencia (S/ por " + unit + ")", "reference", input.reference ?? (median?.toFixed(2) ?? ""))}
        {numericInput("Distancia máxima de ida (km)", "maxKm")}
        <label className="gas-field">Recorrido<select value={input.roundTrip ? "round" : "one"}
          onChange={event => setInput({ ...input, roundTrip: event.target.value === "round" })}>
          <option value="one">Solo ida</option><option value="round">Ida y vuelta</option>
        </select></label>
        <p className="text-xs text-slate-600">La referencia automática es la mediana de los precios publicados con stock.</p>
        {(input.efficiency !== null || input.reference !== null) && <button type="button" className="text-left text-sm font-semibold text-teal-800 underline"
          onClick={() => setInput({ ...input, efficiency: null, reference: null })}>Restaurar estimaciones</button>}
      </div>
    </details>

    {status && <p role="status" className="text-sm text-slate-700">{status}{!pricesUnavailable && !loadingPrices && failed
      && <> <button type="button" onClick={onRetry} className="font-semibold text-teal-800 underline">Reintentar</button></>}</p>}

    {best && <>
      <article className="space-y-3 rounded-xl border border-teal-200 bg-white p-3" aria-label="Grifo recomendado">
        <div>
          <p className="text-xs font-semibold text-teal-800">Más conveniente</p>
          <h3 className="text-lg font-bold">{bestName}</h3>
          <p className="text-sm text-slate-600">{formatFuelPrice(best.price)} por {unit} · {best.travelDistanceKm.toFixed(1)} km · {Math.ceil(best.travelMinutes)} min</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Metric label="Costo total estimado" value={formatFuelPrice(best.total)} emphasis />
          <Metric label="Combustible del viaje" value={best.consumed.toFixed(2) + " " + values.priceUnit} />
          <Metric label="Costo del viaje" value={formatFuelPrice(best.travelCost)} />
          <Metric label="Costo de compra" value={formatFuelPrice(best.supplyCost)} />
        </dl>
        {budgetMode && <p className="text-sm text-slate-600">Con el saldo compras {best.volume.toFixed(2)} {values.priceUnit}.</p>}
        {savings && alternativeName ? <div className="space-y-1 text-sm">
          {savings.cheaperFuelFarther && <p className="text-slate-700">{alternativeName} cobra menos por {unit}, pero el viaje al grifo recomendado consume menos combustible.</p>}
          <p className="font-semibold text-teal-900">{formatFuelPrice(savings.amount)} de ahorro estimado frente a {alternativeName}
            {budgetMode ? " para comprar la misma cantidad." : ` al comprar ${values.amount} ${purchaseUnit}, incluido el viaje.`}</p>
          {savings.additionalMinutes > 0 && <p className="text-slate-700">El trayecto al grifo recomendado toma aproximadamente {savings.additionalMinutes} min más que a {alternativeName}.</p>}
        </div> : <p className="text-sm text-slate-600">Solo hay una opción calculable para comparar.</p>}
        <button type="button" onClick={() => onDirections(best.id)} className="gas-button gas-primary w-full">
          <Navigation size={16} aria-hidden="true" /> Cómo llegar
        </button>
      </article>

      {unavailableRoutes > 0 && <p className="text-xs text-slate-600">El cálculo excluye las estaciones sin ruta por carretera desde tu origen.</p>}
      {results.length > 1 && <details className="rounded-xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-teal-900">Comparación de grifos</summary>
        <ol className="divide-y divide-slate-200 border-t border-slate-200 px-3">
          {results.map(row => <li key={row.id} className="space-y-1.5 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <button type="button" className="min-w-0 text-left text-sm font-semibold text-teal-900 underline" onClick={() => onSelect(row.id)}>{stationNames.get(row.id)}</button>
              <strong className="shrink-0 text-sm tabular-nums">{budgetMode ? row.volume.toFixed(2) + " " + values.priceUnit : formatFuelPrice(row.total)}</strong>
            </div>
            <p className="text-xs text-slate-700">{formatFuelPrice(row.price)}/{unit} · {row.travelDistanceKm.toFixed(1)} km · {Math.ceil(row.travelMinutes)} min</p>
            <p className="text-xs text-slate-700">Consumo {row.consumed.toFixed(2)} {values.priceUnit} · Viaje {formatFuelPrice(row.travelCost)} · Compra {formatFuelPrice(row.supplyCost)} · Total {formatFuelPrice(row.total)}</p>
            {row.id !== best.id && <p className="text-xs text-slate-600">{formatFuelPrice(savingsAgainst(best, row, input.mode))} de ahorro estimado al elegir {bestName}{budgetMode ? " para la misma cantidad." : "."}</p>}
          </li>)}
        </ol>
      </details>}
    </>}
    <div className="lg:hidden"><button type="button" className="gas-button w-full" onClick={onMap}><MapPin size={16} aria-hidden="true" /> Ver mapa</button></div>
  </section>;
}

function Metric({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return <div>
    <dt className="text-xs text-slate-600">{label}</dt>
    <dd className={"font-bold tabular-nums " + (emphasis ? "text-lg text-teal-800" : "text-slate-950")}>{value}</dd>
  </div>;
}
