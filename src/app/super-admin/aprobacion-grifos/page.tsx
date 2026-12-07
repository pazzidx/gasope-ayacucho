import { Suspense } from "react";
import { Building2, MapPin, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import type { StationStatus } from "@/types/database";

function getStationStatusClasses(status: StationStatus): string {
  switch (status) {
    case "APROBADO":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "RECHAZADO":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "SUSPENDIDO":
      return "border-slate-300 bg-slate-100 text-slate-700";
    case "PENDIENTE":
    default:
      return "border-amber-200 bg-amber-50 text-amber-800";
  }
}

async function AprobacionGrifosContent() {
  const session = await requireRole(["SUPER_ADMIN"], {
    loginNextPath: "/super-admin/aprobacion-grifos",
    deniedFromPath: "/super-admin/aprobacion-grifos",
  });

  const supabase = await createClient();
  const { data: stations } = await supabase
    .from("gas_stations")
    .select("id, ruc, name, brand, address, district, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const stationList = stations ?? [];

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Aprobación de Grifos por RUC"
      panelSubtitle="Ruta exclusiva para SUPER_ADMIN. Valida solicitudes de estaciones en los 5 distritos de Huamanga."
      accentRole="SUPER_ADMIN"
      highlights={[]}
      navLinks={getSuperAdminNavLinks("/super-admin/aprobacion-grifos")}
    >
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Solicitudes y estaciones registradas
            </h2>
            <p className="text-sm text-slate-600">
              Visualización protegida por{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
                is_super_admin()
              </code>{" "}
              para revisión de RUC (11 dígitos) y estado operativo.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{stationList.length} estaciones</span>
          </span>
        </div>

        {stationList.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-6 text-center">
            <Building2
              className="mx-auto h-8 w-8 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No hay estaciones registradas todavía
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Cuando un administrador registre su grifo, aparecerá aquí para su
              validación por RUC.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {stationList.map((station) => (
              <article
                key={station.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getStationStatusClasses(station.status)}`}
                    >
                      {station.status}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      RUC: {station.ruc}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {station.name}
                    {station.brand ? ` · ${station.brand}` : ""}
                  </h3>
                  <p className="flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>
                      {station.address} — {station.district}
                    </span>
                  </p>
                </div>

                <span className="text-xs font-medium text-slate-500">
                  Registro:{" "}
                  {new Date(station.created_at).toLocaleDateString("es-PE")}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </RoleDashboardShell>
  );
}

export default function AprobacionGrifosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <AprobacionGrifosContent />
    </Suspense>
  );
}
