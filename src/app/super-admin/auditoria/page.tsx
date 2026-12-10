import { Suspense } from "react";
import { ClipboardCheck, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { getRoleLabel } from "@/lib/auth/roles";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";

async function AuditoriaGlobalContent() {
  const session = await requireRole(["SUPER_ADMIN"], {
    loginNextPath: "/super-admin/auditoria",
    deniedFromPath: "/super-admin/auditoria",
  });

  const supabase = await createClient();
  const [profilesRes, confirmationsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, role, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("price_confirmations")
      .select("id, station_id, fuel_type, reported_price, is_accurate, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const profiles = profilesRes.data ?? [];
  const confirmations = confirmationsRes.data ?? [];

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Auditoría Global de Plataforma"
      panelSubtitle="Ruta exclusiva para SUPER_ADMIN. Supervisa cuentas RBAC y confirmaciones comunitarias de precios."
      accentRole="SUPER_ADMIN"
      highlights={[]}
      navLinks={getSuperAdminNavLinks("/super-admin/auditoria")}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0F172A]">
                Cuentas recientes (RBAC)
              </h2>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
              {profiles.length}
            </span>
          </div>

          {profiles.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No se encontraron perfiles para auditar.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {profiles.map((profile) => (
                <li
                  key={profile.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {profile.full_name || "Sin nombre"}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {profile.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F172A]">
                    {getRoleLabel(profile.role)} ({profile.role})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck
                className="h-5 w-5 text-[#0F766E]"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-[#0F172A]">
                Confirmaciones comunitarias
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmations.length}
            </span>
          </div>

          {confirmations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Aún no hay reportes comunitarios registrados en{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
                public.price_confirmations
              </code>
              .
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {confirmations.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      {item.fuel_type} · S/ {Number(item.reported_price).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(item.created_at).toLocaleString("es-PE")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.is_accurate
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {item.is_accurate ? "Coincide" : "Discrepancia"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </RoleDashboardShell>
  );
}

export default function AuditoriaGlobalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <AuditoriaGlobalContent />
    </Suspense>
  );
}
