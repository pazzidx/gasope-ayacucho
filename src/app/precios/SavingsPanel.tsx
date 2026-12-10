"use client";

import { formatFuelPrice, FUEL_LABELS } from "@/lib/fuel-prices/comparator";
import type { FuelType } from "@/types/database";
import { rankSavings, type FuelUnit } from "@/lib/release-2/savings";

export type SavingsInput = {
  mode: "volume" | "budget"; amount: string; budget: string; unit: FuelUnit; vehicle: string;
  efficiency: string; reference: string; maxKm: string; roundTrip: boolean;
};
export const initialSavings: SavingsInput = {
  mode: "volume", amount: "5", budget: "75", unit: "gal", vehicle: "Auto",
  efficiency: "", reference: "", maxKm: "25", roundTrip: false,
};
export const priceUnit = (fuel: FuelType): FuelUnit => fuel === "GNV" ? "m³" : "gal";
const vehicleTypes = ["Auto", "Motocicleta", "Camioneta", "Camión", "Otro"];

export function SavingsPanel({ fuel, input, setInput, ranked, stationNames, onSelect, hasOrigin, pending, failed, nearest, cheapest }: {
  fuel: FuelType;
  input: SavingsInput;
  setInput: (value: SavingsInput) => void;
  ranked: ReturnType<typeof rankSavings>;
  stationNames: Map<string, string>;
  onSelect: (stationId: string) => void;
  hasOrigin: boolean;
  pending: boolean;
  failed: boolean;
  nearest?: string;
  cheapest?: string;
}) {
  const unit = priceUnit(fuel);
  const best = ranked[0];
  const reference = ranked.find(item => item.id !== best.id && item.price === Math.min(...ranked.filter(row => row.id !== best.id).map(row => row.price)));
  const numericInput = (label: string, field: "amount" | "budget" | "efficiency" | "reference" | "maxKm", step: string) =>
    <label className="gas-field">{label}<input type="number" inputMode="decimal" min={step} step={step}
      value={input[field]} onChange={event => setInput({ ...input, [field]: event.target.value })} /></label>;

  return <section className="gas-panel space-y-4" id="ahorro" aria-labelledby="savings-title">
    <div><h2 className="text-xl font-bold" id="savings-title">Calculadora de ahorro</h2><p className="text-sm text-slate-600">{FUEL_LABELS[fuel]} · Solo grifos con combustible disponible y ruta por carretera.</p></div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Modo de cálculo">
      <button className="gas-button" aria-pressed={input.mode === "volume"} onClick={() => setInput({ ...input, mode: "volume" })}>Cantidad fija</button>
      <button className="gas-button" aria-pressed={input.mode === "budget"} onClick={() => setInput({ ...input, mode: "budget" })}>Presupuesto fijo</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {input.mode === "budget" ? numericInput("Presupuesto total (S/)", "budget", "0.01") : numericInput("Cantidad a comprar", "amount", "0.01")}
      {input.mode === "volume" && <label className="gas-field">Unidad de compra<select value={unit === "m³" ? unit : input.unit}
        onChange={event => setInput({ ...input, unit: event.target.value as FuelUnit })}>
        {unit === "m³" ? <option value="m³">Metros cúbicos</option> : <><option value="gal">Galones</option><option value="L">Litros</option></>}
      </select></label>}
      <label className="gas-field">Tipo de vehículo<select value={input.vehicle} onChange={event => setInput({ ...input, vehicle: event.target.value })}>
        {vehicleTypes.map(vehicle => <option key={vehicle}>{vehicle}</option>)}
      </select></label>
      {numericInput(`Rendimiento del vehículo (km/${unit})`, "efficiency", "0.01")}
      {numericInput(`Precio de referencia del combustible (S/ por ${unit})`, "reference", "0.01")}
      {numericInput("Distancia máxima de ida (km)", "maxKm", "0.1")}
      <label className="gas-field">Recorrido<select value={input.roundTrip ? "round" : "one"} onChange={event => setInput({ ...input, roundTrip: event.target.value === "round" })}>
        <option value="one">Solo ida</option><option value="round">Ida y vuelta</option>
      </select></label>
    </div>
    {input.mode === "budget" && <p className="text-sm text-slate-600">Descontamos el costo del viaje de tu presupuesto y comparamos cuánto combustible puedes comprar con el saldo.</p>}
    {!hasOrigin && <p role="status" className="text-sm text-teal-900">Selecciona tu punto de partida en los filtros de ubicación.</p>}
    {pending && <p role="status" className="text-sm">Calculando distancias por carretera…</p>}
    {failed && <p role="status" className="text-sm text-rose-800">El servicio de rutas no respondió para todas las estaciones.</p>}
    {hasOrigin && !pending && !best && <p className="text-sm text-slate-600">Completa los valores positivos del vehículo y ajusta el alcance. Las estaciones sin ruta disponible no entran en el cálculo.</p>}
    <dl className="grid gap-2 sm:grid-cols-3">
      {[["Más cercana por carretera", nearest], ["Menor precio disponible", cheapest], ["Más conveniente", best?.id]].map(([label, id]) =>
        <div key={label} className="rounded-xl bg-slate-50 p-3 text-sm">
          <dt className="text-slate-600">{label}</dt>
          <dd>{id ? <button className="text-left font-semibold text-teal-800 underline" onClick={() => onSelect(id)}>{stationNames.get(id)}</button>
            : <span className="text-slate-600">Sin resultado</span>}</dd>
        </div>)}
    </dl>
    {best && <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm font-semibold text-teal-900">
      Más conveniente · {stationNames.get(best.id)}
      {reference && <> · {input.mode === "volume" ? `${formatFuelPrice(reference.total - best.total)} de ahorro`
        : `${(best.volume - reference.volume).toFixed(2)} ${unit} adicionales`} frente a {stationNames.get(reference.id)} (menor precio entre las demás opciones evaluadas).</>}
    </p>}
    {ranked.length > 0 && <ol className="grid gap-3">
      {ranked.map(item => <li key={item.id} className="rounded-xl border border-slate-200 p-3">
        <button type="button" className="font-bold text-teal-800 underline" onClick={() => onSelect(item.id)}>{stationNames.get(item.id)}</button>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div><dt>Precio por {unit}</dt><dd className="font-semibold">{formatFuelPrice(item.price)}</dd></div>
          <div><dt>Trayecto de ida</dt><dd className="font-semibold">{item.distanceKm.toFixed(1)} km · {Math.ceil(item.durationMinutes)} min</dd></div>
          <div><dt>Combustible consumido</dt><dd className="font-semibold">{item.consumed.toFixed(2)} {unit}</dd></div>
          <div><dt>Desplazamiento</dt><dd className="font-semibold">{formatFuelPrice(item.travelCost)}</dd></div>
          <div><dt>Abastecimiento</dt><dd className="font-semibold">{formatFuelPrice(item.supplyCost)} · {item.volume.toFixed(2)} {unit}</dd></div>
          <div><dt>Total estimado</dt><dd className="font-semibold">{formatFuelPrice(item.total)}</dd></div>
        </dl>
      </li>)}
    </ol>}
  </section>;
}
