import { Suspense } from "react";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import { PhotoManager } from "@/components/stations/PhotoManager";
import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { requireRole } from "@/lib/auth/rbac";
import { sealLabels } from "@/lib/release-2/public-data";
import { googleDirections } from "@/lib/release-2/public-data";
import { createClient } from "@/lib/supabase/server";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import type { GasStationRow } from "@/types/database";
import { reviewStation } from "../release-2/actions";

async function StationReview({ station }: { station: GasStationRow }) {
  const supabase = await createClient();
  const seal = await supabase.rpc("get_release_2_managed_seal", { target: station.id });
  return <article className="gas-panel space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-bold">{station.name}</h2>
        <p className="text-sm text-slate-600">{station.address} · {station.district}</p>
        <p className="text-sm">RUC {station.ruc} · {station.status}</p>
        {station.rejection_reason && <p className="text-sm">Motivo · {station.rejection_reason}</p>}
        {station.verification_source && <p className="text-sm">Fuente · {station.verification_source} · {station.verification_reference}</p>}
        {seal.data && <p className="gas-tag mt-1">{sealLabels[seal.data]}</p>}
        {station.seal_reason && <p className="text-sm">{station.seal_reason}</p>}
      </div>
      <a className="gas-button" href={googleDirections(station)} target="_blank" rel="noreferrer">Ver coordenadas en el mapa</a>
    </div>
    <details><summary className="cursor-pointer font-semibold">Revisar fotos de la estación</summary>
      <div className="pt-3"><PhotoManager folder={`stations/${station.id}`} /></div>
    </details>
    <details><summary className="cursor-pointer font-semibold">Revisar estación o sello</summary>
      <div className="pt-3"><ReleaseForm action={reviewStation} label="Guardar revisión">
        <input type="hidden" name="target" value={station.id} />
        <label className="gas-field">Decisión<select name="decision" defaultValue="" required>
          <option value="" disabled>Seleccionar</option><option value="APROBADO">Verificar y aprobar estación</option>
          <option value="RECHAZADO">Rechazar estación</option><option value="SUSPENDIDO">Suspender estación</option>
          <option value="SUSPENDER_SELLO">Suspender sello</option><option value="REEVALUAR_SELLO">Volver a evaluar el sello</option>
        </select></label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="gas-field">Fuente oficial para aprobación<input name="identity_source" maxLength={300} defaultValue={station.verification_source ?? ""} /></label>
          <label className="gas-field">Código oficial único de establecimiento<input name="registry_reference" maxLength={120} defaultValue={station.verification_reference ?? ""} /></label>
        </div>
        <label className="gas-field">Motivo de rechazo, suspensión o reevaluación<textarea name="note" rows={2} maxLength={300} /></label>
      </ReleaseForm></div>
    </details>
  </article>;
}

async function StationReviews({ searchParams }: { searchParams: Promise<{ buscar?: string }> }) {
  const session = await requireRole(["SUPER_ADMIN"], { loginNextPath: "/super-admin/aprobacion-grifos" });
  const { buscar } = await searchParams;
  const search = typeof buscar === "string" ? buscar.trim().replace(/[%_]/g, "").slice(0, 100) : "";
  const supabase = await createClient();
  let query = supabase.from("gas_stations").select("*").order("created_at", { ascending: false }).limit(100);
  if (search) query = /^\d+$/.test(search) ? query.eq("ruc", search) : query.ilike("name", `%${search}%`);
  const stations = await query;
  return <RoleDashboardShell session={session} panelTitle="Verificación de estaciones"
    panelSubtitle="Revisa la identidad comercial, la ubicación y el estado del sello antes de publicar."
    accentRole="SUPER_ADMIN" highlights={[]} navLinks={getSuperAdminNavLinks("/super-admin/aprobacion-grifos")}>
    <div className="space-y-4">
      <form className="gas-panel flex flex-wrap items-end gap-2">
        <label className="gas-field flex-1">Buscar por RUC completo o nombre<input name="buscar" defaultValue={search} /></label>
        <button className="gas-button gas-primary">Buscar</button>
      </form>
      {stations.error ? <p className="gas-panel" role="alert">No se pudo cargar la revisión de estaciones.</p>
        : !stations.data.length ? <p className="gas-panel">No hay estaciones para esta consulta.</p>
          : stations.data.map(station => <StationReview key={station.id} station={station} />)}
    </div>
  </RoleDashboardShell>;
}

export default function Page({ searchParams }: { searchParams: Promise<{ buscar?: string }> }) {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando estaciones…</main>}><StationReviews searchParams={searchParams} /></Suspense>;
}
