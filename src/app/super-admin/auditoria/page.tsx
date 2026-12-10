import { Suspense } from "react";
import Link from "next/link";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { requireRole } from "@/lib/auth/rbac";
import { getRoleLabel } from "@/lib/auth/roles";
import { FUEL_LABELS, formatFuelPrice, formatPriceUpdate } from "@/lib/fuel-prices/comparator";
import { createClient } from "@/lib/supabase/server";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { stationReportTopics } from "@/lib/release-2/public-data";
import { assignRole, resolveReport } from "../release-2/actions";

async function Audit({ searchParams }: { searchParams: Promise<{ cuenta?: string }> }) {
  const session = await requireRole(["SUPER_ADMIN"], { loginNextPath: "/super-admin/auditoria" });
  const { cuenta } = await searchParams;
  const search = typeof cuenta === "string" ? cuenta.trim().replace(/[%_]/g, "").slice(0, 100) : "";
  const supabase = await createClient();
  let profilesQuery = supabase.from("profiles").select("id,email,full_name,role").order("created_at", { ascending: false }).limit(40);
  if (search) profilesQuery = profilesQuery.ilike("email", `%${search}%`);
  const [profiles, reports, details] = await Promise.all([
    profilesQuery,
    supabase.from("price_confirmations").select("id,station_id,fuel_type,reported_price,is_accurate,comment,created_at,resolved_at,resolution")
      .order("resolved_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(50),
    supabase.from("station_information_reports").select("id,station_id,topic,description,created_at,resolved_at,resolution")
      .order("resolved_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(50),
  ]);
  return <RoleDashboardShell session={session} panelTitle="Usuarios y actividad comunitaria"
    panelSubtitle="Administra roles y resuelve reportes de precios."
    accentRole="SUPER_ADMIN" highlights={[]} navLinks={getSuperAdminNavLinks("/super-admin/auditoria")}>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="gas-panel space-y-3">
        <h2 className="text-lg font-bold">Usuarios</h2>
        <form className="flex flex-wrap items-end gap-2"><label className="gas-field flex-1">Buscar por correo<input name="cuenta" defaultValue={search} /></label>
          <button className="gas-button">Buscar</button></form>
        {profiles.error ? <p role="alert">No se pudieron consultar las cuentas.</p> : !profiles.data.length ? <p>No se encontraron cuentas.</p>
          : profiles.data.map(profile => <article key={profile.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <div><h3 className="break-all font-semibold">{profile.full_name || profile.email}</h3>
              <p className="break-all text-sm text-slate-600">{profile.email} · {getRoleLabel(profile.role)}</p></div>
            {profile.id !== session.userId && <details><summary className="cursor-pointer text-sm font-semibold text-teal-800">Cambiar rol</summary>
              <div className="pt-2"><ReleaseForm action={assignRole} label="Actualizar rol">
                <input type="hidden" name="target" value={profile.id} />
                <label className="gas-field">Rol<select name="assigned_role" defaultValue={profile.role}>
                  <option value="CONDUCTOR">Conductor</option><option value="ADMIN_GRIFO">Administrador de grifo</option><option value="SUPER_ADMIN">Superadministrador</option>
                </select></label>
              </ReleaseForm></div>
            </details>}
          </article>)}
      </section>
      <div className="grid gap-4">
      <section className="gas-panel space-y-3">
        <h2 className="text-lg font-bold">Reportes sobre fichas de estaciones</h2>
        {details.error ? <p role="alert">No se pudieron consultar los reportes de fichas.</p> : !details.data.length ? <p>Sin reportes de fichas.</p> :
          details.data.map(report => <article key={report.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <h3 className="font-semibold">{stationReportTopics[report.topic]} · {report.resolved_at ? "Resuelto" : "Abierto"}</h3>
            <p className="text-sm">{report.description} · {formatPriceUpdate(report.created_at)}</p>
            <Link className="text-sm font-semibold text-teal-800 underline" href={`/precios?estacion=${report.station_id}`}>Abrir ficha pública del grifo</Link>
            {report.resolution && <p className="text-sm">Resolución · {report.resolution}</p>}
            {!report.resolved_at && <ReleaseForm action={resolveReport} label="Resolver reporte de ficha">
              <input type="hidden" name="target" value={report.id} /><input type="hidden" name="type" value="station" />
              <label className="gas-field">Resolución<textarea name="resolution_note" rows={2} required minLength={3} maxLength={300} /></label>
            </ReleaseForm>}
          </article>)}
      </section>
      <section className="gas-panel space-y-3">
        <h2 className="text-lg font-bold">Confirmaciones y reportes</h2>
        {reports.error ? <p role="alert">No se pudo consultar la actividad.</p> : !reports.data.length ? <p>Sin actividad comunitaria.</p>
          : reports.data.map(report => <article key={report.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <h3 className="font-semibold">{report.is_accurate ? "Confirmación" : report.resolved_at ? "Reporte resuelto" : "Reporte abierto"}</h3>
            <p className="text-sm">{FUEL_LABELS[report.fuel_type]} · {formatFuelPrice(report.reported_price)} · {formatPriceUpdate(report.created_at)}</p>
            <Link className="text-sm font-semibold text-teal-800 underline" href={`/precios?estacion=${report.station_id}`}>Abrir ficha pública del grifo</Link>
            {report.comment && <p className="text-sm">{report.comment}</p>}
            {report.resolution && <p className="text-sm">Resolución · {report.resolution}</p>}
            {!report.is_accurate && !report.resolved_at && <ReleaseForm action={resolveReport} label="Resolver reporte">
              <input type="hidden" name="target" value={report.id} />
              <label className="gas-field">Resolución<textarea name="resolution_note" rows={2} required minLength={3} maxLength={300} /></label>
            </ReleaseForm>}
          </article>)}
      </section>
      </div>
    </div>
  </RoleDashboardShell>;
}

export default function Page({ searchParams }: { searchParams: Promise<{ cuenta?: string }> }) {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando auditoría…</main>}><Audit searchParams={searchParams} /></Suspense>;
}
