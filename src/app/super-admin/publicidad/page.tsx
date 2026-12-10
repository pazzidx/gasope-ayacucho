import { Suspense } from "react";
import { MapPin, Megaphone, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";

async function GestionPublicidadContent() {
  const session = await requireRole(["SUPER_ADMIN"], {
    loginNextPath: "/super-admin/publicidad",
    deniedFromPath: "/super-admin/publicidad",
  });

  const supabase = await createClient();
  const { data: ads } = await supabase
    .from("route_ads")
    .select(
      "id, business_name, category, address, district, radius_meters, is_active, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(50);

  const adsList = ads ?? [];

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Gestión de Publicidad en Ruta"
      panelSubtitle="Ruta exclusiva para SUPER_ADMIN. Controla anuncios geolocalizados de talleres y autopartes (radio 1.5 km)."
      accentRole="SUPER_ADMIN"
      highlights={[]}
      navLinks={getSuperAdminNavLinks("/super-admin/publicidad")}
    >
      <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 sm:p-8">
        <div className="flex flex-col gap-2 border-b border-[#1F362C] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              Anuncios geolocalizados en Huamanga
            </h2>
            <p className="text-sm text-slate-300">
              Tabla{" "}
              <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                public.route_ads
              </code>{" "}
              protegida para escritura exclusiva de{" "}
              <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                SUPER_ADMIN
              </code>
              .
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-200">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{adsList.length} anuncios</span>
          </span>
        </div>

        {adsList.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#1F362C] bg-[#0D1713] p-6 text-center">
            <Megaphone
              className="mx-auto h-8 w-8 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-slate-100">
              Aún no hay anuncios geolocalizados publicados
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Solo usuarios con rol SUPER_ADMIN pueden crear, editar o activar
              anuncios en ruta.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {adsList.map((ad) => (
              <article
                key={ad.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#1F362C] bg-[#0D1713] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        ad.is_active
                          ? "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]"
                          : "border-slate-500/40 bg-slate-500/15 text-slate-300"
                      }`}
                    >
                      {ad.is_active ? "ACTIVO" : "INACTIVO"}
                    </span>
                    <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                      {ad.category}
                    </span>
                    <span className="rounded-full border border-[#1F362C] bg-[#13201A] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                      Radio: {ad.radius_meters} m
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-100">
                    {ad.business_name}
                  </h3>
                  <p className="flex items-center gap-1 text-xs text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                    <span>
                      {ad.address} — {ad.district}
                    </span>
                  </p>
                </div>

                <span className="text-xs font-medium text-slate-400">
                  Creado: {new Date(ad.created_at).toLocaleDateString("es-PE")}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </RoleDashboardShell>
  );
}

export default function GestionPublicidadPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1410] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
        </div>
      }
    >
      <GestionPublicidadContent />
    </Suspense>
  );
}
