import { Suspense } from "react";
import Link from "next/link";
import { z } from "zod";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { requireRole } from "@/lib/auth/rbac";
import { formatFuelPrice, formatPriceUpdate } from "@/lib/fuel-prices/comparator";
import { createClient } from "@/lib/supabase/server";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { manageSubscription, saveReleaseSettings } from "./actions";

const criterionFields = [
  ["max_price_age_hours", "Antigüedad máxima de los precios (horas)", 1, 720],
  ["confirmation_age_hours", "Ventana de confirmaciones y reportes (horas)", 6, 720],
  ["min_confirmers", "Mínimo de conductores distintos", 1, 100],
  ["max_open_reports", "Máximo de reportes abiertos recientes", 0, 100],
] as const;

async function Administration({ searchParams }: { searchParams: Promise<{ solicitud?: string }> }) {
  const session = await requireRole(["SUPER_ADMIN"], { loginNextPath: "/super-admin/release-2" });
  const { solicitud } = await searchParams;
  const id = z.uuid().safeParse(solicitud);
  const supabase = await createClient();
  let subscriptions = supabase.from("subscriptions").select("*").order("created_at", { ascending: false }).limit(40);
  if (id.success) subscriptions = subscriptions.eq("id", id.data);
  const [settings, plans] = await Promise.all([
    supabase.from("release_2_settings").select("*").eq("singleton", true).single(),
    subscriptions,
  ]);
  return <RoleDashboardShell session={session} panelTitle="Configuración comercial y transparencia"
    panelSubtitle="Ajusta los criterios del sello y revisa suscripciones pendientes o vigentes."
    accentRole="SUPER_ADMIN" highlights={[]} navLinks={getSuperAdminNavLinks("/super-admin/release-2")}>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="gas-panel space-y-3">
        <h2 className="text-lg font-bold">Reglas de publicación y tarifa</h2>
        {settings.error ? <p role="alert">No se pudo consultar la configuración.</p> :
          <ReleaseForm action={saveReleaseSettings} label="Guardar configuración">
            {criterionFields.map(([name, label, min, max]) => <label key={name} className="gas-field">{label}
              <input name={name} type="number" min={min} max={max} step={1} required defaultValue={settings.data[name]} />
            </label>)}
            <label className="gas-field">Tarifa nueva por anuncio (S/ por semana)
              <input name="weekly_ad_price" type="number" min="0.01" max="9999.99" step="0.01" required defaultValue={settings.data.weekly_ad_price} />
            </label>
            <label className="flex gap-2 text-sm"><input type="checkbox" name="require_verified_identity" defaultChecked={settings.data.require_verified_identity} /> Publicar solo estaciones con verificación documentada</label>
          </ReleaseForm>}
      </section>
      <section className="gas-panel space-y-3">
        <h2 className="text-lg font-bold">Suscripciones</h2>
        <Link className="text-sm font-semibold text-teal-800 underline" href="/suscripciones">Consultar planes comerciales</Link>
        <form className="flex flex-wrap items-end gap-2">
          <label className="gas-field flex-1">Identificador de suscripción<input name="solicitud" defaultValue={id.success ? id.data : ""} /></label>
          <button className="gas-button">Buscar</button>
        </form>
        {solicitud && !id.success && <p className="text-sm text-rose-800" role="alert">Ingresa un identificador válido.</p>}
        {plans.error ? <p role="alert">No se pudieron consultar las suscripciones.</p> :
          !plans.data.length ? <p>No se encontraron suscripciones.</p> :
            plans.data.map(plan => <article key={plan.id} className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
              <h3 className="font-semibold">{plan.plan} · {formatFuelPrice(plan.price_pen)} · {plan.status}</h3>
              <p className="break-all text-slate-600">{plan.id}</p>
              <p>Inicio {formatPriceUpdate(plan.starts_at)}{plan.ends_at && ` · Fin ${formatPriceUpdate(plan.ends_at)}`}</p>
              {plan.status !== "CANCELADA" && (plan.status !== "VENCIDA" || plan.plan !== "GRATUITO") &&
                <details><summary className="cursor-pointer font-semibold text-teal-800">Gestionar suscripción</summary>
                  <div className="pt-2"><ReleaseForm action={manageSubscription} label="Guardar decisión">
                    <input type="hidden" name="target" value={plan.id} />
                    <label className="gas-field">Decisión<select name="decision" required defaultValue="">
                      <option value="" disabled>Seleccionar</option>
                      {plan.status === "PENDIENTE" && <option value="ACTIVAR">Activar plan</option>}
                      {(plan.status === "ACTIVA" || plan.status === "VENCIDA") && plan.plan !== "GRATUITO" && <option value="RENOVAR">Renovar un mes</option>}
                      {(plan.status === "ACTIVA" || plan.status === "PENDIENTE") && <option value="CANCELAR">Cancelar</option>}
                    </select></label>
                  </ReleaseForm></div>
                </details>}
            </article>)}
      </section>
    </div>
  </RoleDashboardShell>;
}

export default function Page({ searchParams }: { searchParams: Promise<{ solicitud?: string }> }) {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando configuración…</main>}><Administration searchParams={searchParams} /></Suspense>;
}
