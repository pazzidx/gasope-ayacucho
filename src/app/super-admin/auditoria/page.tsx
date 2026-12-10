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
        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6">
          <div className="flex items-center justify-between border-b border-[#1F362C] pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#34D399]" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-100">
                Cuentas recientes (RBAC)
              </h2>
            </div>
            <span className="rounded-full border border-[#1F362C] bg-[#0D1713] px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
              {profiles.length}
            </span>
          </div>

          {profiles.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No se encontraron perfiles para auditar.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {profiles.map((profile) => (
                <li
                  key={profile.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F362C] bg-[#0D1713] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">
                      {profile.full_name || "Sin nombre"}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {profile.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#1F362C] bg-[#13201A] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200">
                    {getRoleLabel(profile.role)} ({profile.role})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6">
          <div className="flex items-center justify-between border-b border-[#1F362C] pb-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck
                className="h-5 w-5 text-[#34D399]"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-slate-100">
                Confirmaciones comunitarias
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#1F362C] bg-[#0D1713] px-2.5 py-0.5 text-xs font-semibold text-[#34D399]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmations.length}
            </span>
          </div>

          {confirmations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              Aún no hay reportes comunitarios registrados en{" "}
              <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                public.price_confirmations
              </code>
              .
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {confirmations.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F362C] bg-[#0D1713] px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-100">
                      {item.fuel_type} ·{" "}
                      <span className="tabular-nums whitespace-nowrap text-[#34D399]">
                        S/ {Number(item.reported_price).toFixed(2)}
                      </span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {new Date(item.created_at).toLocaleString("es-PE")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.is_accurate
                        ? "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]"
                        : "border-rose-500/40 bg-rose-500/15 text-rose-200"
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
        <div className="min-h-screen bg-[#0B1410] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
        </div>
      }
    >
      <AuditoriaGlobalContent />
    </Suspense>
  );
}
