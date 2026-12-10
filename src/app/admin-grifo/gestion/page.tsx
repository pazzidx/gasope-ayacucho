import { Suspense } from "react";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import { PhotoManager } from "@/components/stations/PhotoManager";
import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { StationQr } from "@/components/stations/StationQr";
import { requireRole } from "@/lib/auth/rbac";
import { FUEL_LABELS, FUELS, formatFuelPrice, formatPriceUpdate, fuelUnit } from "@/lib/fuel-prices/comparator";
import { hoursSchema, sealLabels, stationReportTopics, week } from "@/lib/release-2/public-data";
import { createClient } from "@/lib/supabase/server";
import { HUAMANGA_DISTRICTS } from "@/lib/validations/rbac";
import type { GasStationRow } from "@/types/database";
import { registerStation, saveStationCoordinates, saveStationFuel, saveStationServices } from "./actions";

const csv = (data: unknown) => Array.isArray(data) ? data.filter(value => typeof value === "string").join(", ") : "";

async function StationOperations({ station }: { station: GasStationRow }) {
  const supabase = await createClient();
  const reports = () => supabase.from("price_confirmations").select("id", { count: "exact", head: true }).eq("station_id", station.id);
  const [fuels, seal, feedback, confirmed, open, details] = await Promise.all([
    supabase.from("fuel_prices").select("fuel_type,price,in_stock,updated_at").eq("station_id", station.id),
    supabase.rpc("get_release_2_managed_seal", { target: station.id }),
    supabase.from("price_confirmations").select("id,fuel_type,reported_price,is_accurate,comment,created_at,resolved_at,resolution")
      .eq("station_id", station.id).order("created_at", { ascending: false }).limit(30),
    reports().eq("is_accurate", true),
    reports().eq("is_accurate", false).is("resolved_at", null),
    supabase.from("station_information_reports").select("id,topic,description,created_at,resolved_at,resolution")
      .eq("station_id", station.id).order("created_at", { ascending: false }).limit(30),
  ]);
  const hours = hoursSchema.safeParse(station.hours);
  return <article className="gas-panel space-y-5">
    <header><h2 className="text-xl font-bold">{station.name}</h2>
      <p className="text-sm text-slate-600">{station.district} · {station.status}</p>
      {station.rejection_reason && <p className="text-sm">{station.rejection_reason}</p>}
      {seal.data && <p className="gas-tag mt-2">{sealLabels[seal.data]}</p>}
      {station.seal_reason && <p className="text-sm">{station.seal_reason}</p>}
    </header>
    {(fuels.error || seal.error || feedback.error || confirmed.error || open.error || details.error) &&
      <p className="text-sm text-rose-800" role="alert">Algunos datos de gestión no están disponibles.</p>}
    {!confirmed.error && !open.error && <div className="grid grid-cols-2 gap-2 text-sm">
      <p className="rounded-xl bg-teal-50 p-3"><strong className="block text-lg">{confirmed.count}</strong> Confirmaciones registradas</p>
      <p className="rounded-xl bg-amber-50 p-3"><strong className="block text-lg">{open.count}</strong> Reportes abiertos</p>
    </div>}
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Precios y stock</summary>
      <div className="grid gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-3">
        {FUELS.map(fuel => {
          const current = fuels.data?.find(row => row.fuel_type === fuel);
          return <section key={fuel} className="rounded-xl bg-slate-50 p-3">
            <h3 className="mb-2 font-semibold">{FUEL_LABELS[fuel]}</h3>
            {current && <p className="mb-2 text-xs text-slate-600">Actualizado {formatPriceUpdate(current.updated_at)}</p>}
            <ReleaseForm action={saveStationFuel} label="Guardar precio">
              <input type="hidden" name="id" value={station.id} /><input type="hidden" name="fuel" value={fuel} />
              <label className="gas-field">Precio por {fuelUnit(fuel)}<input name="price" type="number" min="0.01" max="9999.99" step="0.01" defaultValue={current?.price} required /></label>
              <label className="flex gap-2 text-sm"><input name="stock" type="checkbox" defaultChecked={current?.in_stock ?? true} /> Disponible</label>
            </ReleaseForm>
          </section>;
        })}
      </div>
    </details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Horario, servicios y métodos de pago</summary>
      <div className="pt-3">
        <ReleaseForm action={saveStationServices} label="Guardar información">
          <input type="hidden" name="id" value={station.id} />
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="gas-field">Servicios separados por comas<input name="services" defaultValue={csv(station.services)} maxLength={800} /></label>
            <label className="gas-field">Métodos de pago separados por comas<input name="payments" defaultValue={csv(station.payment_methods)} maxLength={800} /></label>
          </div>
          {week.map(day => {
            const time = hours.data?.[day];
            return <fieldset key={day} className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2 sm:grid-cols-[1fr_1fr_auto]">
              <legend className="px-1 text-sm font-semibold">{day}</legend>
              <label className="gas-field">Apertura<input name={`${day}-open`} type="time" defaultValue={time && time !== "closed" ? time.open : ""} /></label>
              <label className="gas-field">Cierre<input name={`${day}-close`} type="time" defaultValue={time && time !== "closed" ? time.close : ""} /></label>
              <label className="flex items-center gap-2 text-sm"><input name={`${day}-closed`} type="checkbox" defaultChecked={time === "closed"} /> Cerrado</label>
            </fieldset>;
          })}
        </ReleaseForm>
      </div>
    </details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Coordenadas de la estación</summary>
      <div className="pt-3"><ReleaseForm action={saveStationCoordinates} label="Guardar ubicación">
        <input type="hidden" name="id" value={station.id} />
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="gas-field">Latitud<input name="latitude" type="number" step="any" defaultValue={station.latitude} required /></label>
          <label className="gas-field">Longitud<input name="longitude" type="number" step="any" defaultValue={station.longitude} required /></label>
        </div>
      </ReleaseForm></div>
    </details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Fotografías</summary>
      <div className="pt-3"><PhotoManager folder={`stations/${station.id}`} /></div>
    </details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Actividad comunitaria reciente</summary>
      {feedback.data?.length ? <ul className="mt-2 divide-y divide-slate-100">
        {feedback.data.map(item => <li key={item.id} className="py-2 text-sm">
          <strong>{item.is_accurate ? "Confirmación" : item.resolved_at ? "Reporte resuelto" : "Reporte abierto"} · {FUEL_LABELS[item.fuel_type]} · {formatFuelPrice(item.reported_price)}</strong>
          <p>{formatPriceUpdate(item.created_at)}{item.comment && ` · ${item.comment}`}</p>
          {item.resolution && <p>Resolución · {item.resolution}</p>}
        </li>)}
      </ul> : <p className="mt-2 text-sm text-slate-600">Sin actividad disponible.</p>}
    </details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Reportes sobre la ficha</summary>
      {details.data?.length ? <ul className="mt-2 divide-y divide-slate-100">
        {details.data.map(item => <li key={item.id} className="py-2 text-sm">
          <strong>{stationReportTopics[item.topic]} · {item.resolved_at ? "Resuelto" : "Abierto"}</strong>
          <p>{formatPriceUpdate(item.created_at)} · {item.description}</p>
          {item.resolution && <p>Resolución · {item.resolution}</p>}
        </li>)}
      </ul> : <p className="mt-2 text-sm text-slate-600">Sin reportes disponibles.</p>}
    </details>
    {seal.data === "VIGENTE" && <StationQr id={station.id} name={station.name} district={station.district} />}
  </article>;
}

async function OwnerManagement() {
  const session = await requireRole(["ADMIN_GRIFO", "SUPER_ADMIN"], { loginNextPath: "/admin-grifo/gestion" });
  const supabase = await createClient();
  const { data, error } = await supabase.from("gas_stations").select("*").eq("owner_id", session.userId).order("name");
  return <RoleDashboardShell session={session} panelTitle="Operación de mis grifos"
    panelSubtitle="Actualiza la información, los precios y la disponibilidad de tus estaciones." accentRole="ADMIN_GRIFO" highlights={[]}
    navLinks={[{ href: "/admin-grifo", label: "Datos comerciales" }, { href: "/admin-grifo/gestion", label: "Operación", active: true },
      { href: "/suscripciones", label: "Suscripciones" }]}>
    <div className="grid gap-4">
      {session.role === "ADMIN_GRIFO" && <details className="gas-panel"><summary className="cursor-pointer font-bold">Registrar estación</summary>
        <div className="pt-3"><ReleaseForm action={registerStation} label="Enviar para verificación">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="gas-field">RUC<input name="ruc" required inputMode="numeric" pattern="[0-9]{11}" maxLength={11} /></label>
            <label className="gas-field">Nombre comercial<input name="name" required maxLength={120} /></label>
            <label className="gas-field">Marca<input name="brand" maxLength={80} /></label>
            <label className="gas-field">Dirección<input name="address" required maxLength={250} /></label>
            <label className="gas-field">Distrito<select name="district">{HUAMANGA_DISTRICTS.map(item => <option key={item}>{item}</option>)}</select></label>
            <label className="gas-field">Teléfono<input name="phone" type="tel" maxLength={20} /></label>
            <label className="gas-field">Latitud<input name="latitude" type="number" step="any" required /></label>
            <label className="gas-field">Longitud<input name="longitude" type="number" step="any" required /></label>
          </div>
        </ReleaseForm></div>
      </details>}
      {error ? <p role="alert" className="gas-panel">No se pudieron consultar tus estaciones.</p>
        : !data.length ? <p className="gas-panel">Aún no tienes estaciones registradas.</p>
          : data.map(station => <StationOperations key={station.id} station={station} />)}
    </div>
  </RoleDashboardShell>;
}

export default function Page() {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando administración de grifos…</main>}><OwnerManagement /></Suspense>;
}
