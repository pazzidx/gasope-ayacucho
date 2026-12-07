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
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Anuncios geolocalizados en Huamanga
            </h2>
            <p className="text-sm text-slate-600">
              Tabla{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
                public.route_ads
              </code>{" "}
              protegida para escritura exclusiva de{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
                SUPER_ADMIN
              </code>
              .
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{adsList.length} anuncios</span>
          </span>
        </div>

        {adsList.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-6 text-center">
            <Megaphone
              className="mx-auto h-8 w-8 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              Aún no hay anuncios geolocalizados publicados
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Solo usuarios con rol SUPER_ADMIN pueden crear, editar o activar
              anuncios en ruta.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {adsList.map((ad) => (
              <article
                key={ad.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        ad.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {ad.is_active ? "ACTIVO" : "INACTIVO"}
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      {ad.category}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      Radio: {ad.radius_meters} m
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {ad.business_name}
                  </h3>
                  <p className="flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>
                      {ad.address} — {ad.district}
                    </span>
                  </p>
                </div>

                <span className="text-xs font-medium text-slate-500">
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
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <GestionPublicidadContent />
    </Suspense>
  );
}
