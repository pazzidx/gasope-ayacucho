import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Building2, ClipboardCheck, Megaphone, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { getSuperAdminNavLinks } from "@/lib/super-admin/navigation";
import {
  RoleDashboardShell,
  type RoleHighlight,
} from "@/components/auth/RoleDashboardShell";

const SUPER_ADMIN_HIGHLIGHTS: RoleHighlight[] = [
  {
    title: "Aprobación por RUC",
    description:
      "Revisa solicitudes de grifos validando RUC de 11 dígitos, distrito y propietario responsable.",
    href: "/super-admin/aprobacion-grifos",
    badge: "Solo SUPER_ADMIN",
  },
  {
    title: "Auditoría Global",
    description:
      "Supervisa cuentas por rol y confirmaciones comunitarias de precios reportadas en Huamanga.",
    href: "/super-admin/auditoria",
    badge: "Solo SUPER_ADMIN",
  },
  {
    title: "Gestión de Publicidad",
    description:
      "Administra anuncios geolocalizados de talleres y autopartes en radio de 1.5 km.",
    href: "/super-admin/publicidad",
    badge: "Solo SUPER_ADMIN",
  },
];

async function SuperAdminContent() {
  const session = await requireRole(["SUPER_ADMIN"], {
    loginNextPath: "/super-admin",
    deniedFromPath: "/super-admin",
  });

  const supabase = await createClient();
  const [stationsRes, profilesRes, confirmationsRes, adsRes] =
    await Promise.all([
      supabase.from("gas_stations").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase
        .from("price_confirmations")
        .select("id", { count: "exact", head: true }),
      supabase.from("route_ads").select("id", { count: "exact", head: true }),
    ]);

  const metrics = [
    {
      label: "Estaciones registradas",
      value: stationsRes.count ?? 0,
      href: "/super-admin/aprobacion-grifos",
      icon: Building2,
    },
    {
      label: "Usuarios en plataforma",
      value: profilesRes.count ?? 0,
      href: "/super-admin/auditoria",
      icon: Users,
    },
    {
      label: "Reportes de precios",
      value: confirmationsRes.count ?? 0,
      href: "/super-admin/auditoria",
      icon: ClipboardCheck,
    },
    {
      label: "Anuncios en ruta",
      value: adsRes.count ?? 0,
      href: "/super-admin/publicidad",
      icon: Megaphone,
    },
  ];

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Panel de Super Administrador"
      panelSubtitle="Acceso exclusivo para auditoría global, aprobación de grifos por RUC y publicidad en ruta."
      accentRole="SUPER_ADMIN"
      highlights={SUPER_ADMIN_HIGHLIGHTS}
      navLinks={getSuperAdminNavLinks("/super-admin")}
    >
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-[#0F172A]">
          Resumen de módulos exclusivos
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Todas las subrutas bajo{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
            /super-admin/*
          </code>{" "}
          están protegidas por{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
            src/middleware.ts
          </code>{" "}
          y políticas RLS{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
            is_super_admin()
          </code>
          .
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <Link
                key={metric.label}
                href={metric.href}
                className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition hover:border-indigo-200 hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <ArrowRight
                    className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-700"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-4">
                  <p className="text-2xl font-extrabold text-[#0F172A]">
                    {metric.value}
                  </p>
                  <p className="text-xs font-medium text-slate-600">
                    {metric.label}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </RoleDashboardShell>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
