import { Suspense } from "react";
import Link from "next/link";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import { PhotoManager } from "@/components/stations/PhotoManager";
import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { requireRole } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { formatFuelPrice, formatPriceUpdate } from "@/lib/fuel-prices/comparator";
import { adCategories } from "@/lib/release-2/public-data";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { AdForm } from "@/app/publicidad/AdForm";
import { reviewAd } from "@/app/publicidad/actions";

async function AdsManagement() {
  const session = await requireRole(["SUPER_ADMIN"], { loginNextPath: "/super-admin/publicidad" });
  const supabase = await createClient();
  const [ads, rate] = await Promise.all([
    supabase.from("route_ads").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.rpc("get_release_2_ad_rate"),
  ]);
  const now = new Date().getTime();
  return <RoleDashboardShell session={session} panelTitle="Publicidad geolocalizada"
    panelSubtitle="Revisa solicitudes y controla qué servicios aparecen como patrocinados."
    accentRole="SUPER_ADMIN" highlights={[]} navLinks={getSuperAdminNavLinks("/super-admin/publicidad")}>
    <div className="space-y-4">
      <div className="gas-panel flex flex-wrap items-center gap-3">
        <Link className="gas-button gas-primary" href="/publicidad">Registrar anuncio</Link>
        <Link className="gas-button" href="/super-admin/release-2">{rate.error ? "Configurar tarifa" : `Tarifa vigente · ${formatFuelPrice(rate.data)} semanal`}</Link>
      </div>
      {ads.error ? <p className="gas-panel" role="alert">No se pudieron consultar las solicitudes.</p>
        : !ads.data.length ? <p className="gas-panel">Aún no hay solicitudes publicitarias.</p>
          : ads.data.map(ad => <article key={ad.id} className="gas-panel space-y-4">
            <header><h2 className="font-bold">{ad.business_name}</h2>
              <p className="text-sm text-slate-600">{adCategories[ad.category]} · {ad.address} · {ad.district}</p>
              <p className="text-sm font-semibold">{ad.ends_at && Date.parse(ad.ends_at) <= now ? "VENCIDO" : ad.review_status}</p>
              {ad.ends_at && <p className="text-sm">Desde {formatPriceUpdate(ad.starts_at)} hasta {formatPriceUpdate(ad.ends_at)}</p>}
              {ad.weekly_price !== null && <p className="text-sm">{formatFuelPrice(ad.weekly_price)} por semana según la solicitud</p>}
              {ad.review_note && <p className="mt-1 text-sm">{ad.review_note}</p>}
            </header>
            {ad.description && <p className="text-sm">{ad.description}</p>}
            <details><summary className="cursor-pointer font-semibold">Revisar fotografías</summary>
              <div className="pt-3"><PhotoManager folder={`ads/${ad.id}`} /></div>
            </details>
            <details><summary className="cursor-pointer font-semibold">Editar datos o vigencia</summary>
              <div className="pt-3"><AdForm existing={ad} /></div>
            </details>
            <ReleaseForm action={reviewAd} label="Guardar decisión">
              <input type="hidden" name="target" value={ad.id} />
              <label className="gas-field">Decisión<select name="decision" required defaultValue="">
                <option value="" disabled>Seleccionar</option>
                <option value="APROBADO">Aprobar publicación</option><option value="RECHAZADO">Rechazar</option><option value="SUSPENDIDO">Suspender</option>
              </select></label>
              <label className="gas-field">Motivo o referencia de revisión manual<textarea name="notes" rows={2} minLength={3} maxLength={300} required /></label>
            </ReleaseForm>
          </article>)}
    </div>
  </RoleDashboardShell>;
}

export default function Page() {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando solicitudes…</main>}><AdsManagement /></Suspense>;
}
