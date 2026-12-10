import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Fuel,
  Lock,
  MailCheck,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAuthenticatedSession } from "@/lib/auth/rbac";
import {
  getRedirectPathByRole,
  getRoleDescription,
  getRoleLabel,
} from "@/lib/auth/roles";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ProfileForm } from "@/components/auth/ProfileForm";
import { PerfilTabsShell } from "@/components/auth/PerfilTabsShell";
import {
  OwnerStationsManager,
  type OwnerStationSummary,
} from "@/components/stations/OwnerStationsManager";
import { CommercialPlansOverviewCard } from "@/components/stations/CommercialPlansOverviewCard";
import type { FuelPriceRow, UserRole } from "@/types/database";

const ROLE_ROUTE_PERMISSIONS: {
  route: string;
  label: string;
  allowedRoles: readonly UserRole[];
}[] = [
  {
    route: "/perfil",
    label: "Mi Perfil y preferencias de distrito",
    allowedRoles: ["CONDUCTOR", "ADMIN_GRIFO", "SUPER_ADMIN"],
  },
  {
    route: "/admin-grifo",
    label: "Panel de Administrador de Grifo (mis estaciones y precios)",
    allowedRoles: ["ADMIN_GRIFO", "SUPER_ADMIN"],
  },
  {
    route: "/super-admin",
    label: "Panel Global, Aprobación RUC, Auditoría y Publicidad",
    allowedRoles: ["SUPER_ADMIN"],
  },
];

function getRoleBadgeStyle(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "border-indigo-400/35 bg-indigo-500/15 text-indigo-200";
    case "ADMIN_GRIFO":
      return "border-amber-400/35 bg-amber-500/15 text-amber-200";
    case "CONDUCTOR":
    default:
      return "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]";
  }
}

async function PerfilContent() {
  const session = await requireAuthenticatedSession("/perfil");
  const roleHomePath = getRedirectPathByRole(session.role);
  const canManageStation =
    session.role === "ADMIN_GRIFO" || session.role === "SUPER_ADMIN";

  let ownerStations: OwnerStationSummary[] = [];
  let initialPrices: FuelPriceRow[] = [];

  if (canManageStation) {
    const supabase = await createClient();
    const { data: stations } = await supabase
      .from("gas_stations")
      .select(
        "id, ruc, name, brand, address, district, phone, status, is_transparent_sealed, qr_code_token, rejection_reason"
      )
      .eq("owner_id", session.userId)
      .order("created_at", { ascending: false });

    ownerStations = stations ?? [];
    const stationIds = ownerStations.map((st) => st.id);
    if (stationIds.length > 0) {
      const { data: priceRows } = await supabase
        .from("fuel_prices")
        .select("*")
        .in("station_id", stationIds);
      initialPrices = (priceRows ?? []).map((row) => ({
        ...row,
        price: Number(row.price),
      }));
    }
  }

  const profilePanel = (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 lg:col-span-7">
        <h2 className="text-lg font-bold text-slate-100">
          Datos personales y zona habitual
        </h2>
        <p className="mt-1 mb-5 text-sm text-slate-300">
          Actualiza tu nombre visible y el distrito de Huamanga que prefieres
          consultar.
        </p>

        <ProfileForm
          initialFullName={session.profile?.full_name ?? session.fullName}
          initialPreferredDistrict={
            session.profile?.preferred_district ?? null
          }
        />
      </section>

      <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 lg:col-span-5">
        <h2 className="text-lg font-bold text-slate-100">
          Permisos de tu cuenta (RBAC)
        </h2>
        <p className="mt-1 mb-4 text-sm text-slate-300">
          El acceso a cada módulo está validado por{" "}
          <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
            public.profiles.role
          </code>{" "}
          y políticas RLS.
        </p>

        <ul className="space-y-3">
          {ROLE_ROUTE_PERMISSIONS.map((perm) => {
            const isAllowed = perm.allowedRoles.includes(session.role);
            return (
              <li
                key={perm.route}
                className={`rounded-2xl border p-3.5 ${
                  isAllowed
                    ? "border-emerald-400/35 bg-[#16261F]"
                    : "border-[#1F362C] bg-[#0D1713]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs font-bold text-slate-100">
                    {perm.route}
                  </code>
                  {isAllowed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Autorizado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Restringido
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-300">{perm.label}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1410] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-[#1F362C] bg-[#0D1713]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399] text-[#062419] shadow-xs">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold text-slate-100 sm:text-base">
                GASOPE Ayacucho
              </span>
              <span className="flex items-center gap-1 text-xs text-emerald-200/80">
                <MapPin className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
                Huamanga, Perú
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/precios"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/40 hover:bg-[#16261F] sm:text-sm"
            >
              <Fuel className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              <span>Precios</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-400/40 hover:bg-[#16261F] sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Inicio</span>
            </Link>
            <SignOutButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 shadow-xl shadow-black/25 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <UserAvatar
                avatarUrl={session.avatarUrl}
                initials={session.initials}
                fullName={session.fullName}
                size="lg"
              />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${getRoleBadgeStyle(session.role)}`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{getRoleLabel(session.role)}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      ({session.role})
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#34D399]">
                    <MailCheck className="h-3 w-3" aria-hidden="true" />
                    Correo verificado
                  </span>
                </div>
                <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
                  Mi Perfil
                </h1>
                <p className="text-sm text-slate-300">{session.email}</p>
                <p className="text-xs text-slate-400">
                  {getRoleDescription(session.role)}
                </p>
              </div>
            </div>

            {session.role !== "CONDUCTOR" && (
              <Link
                href={roleHomePath}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#34D399] px-4 py-2.5 text-xs font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] sm:text-sm"
              >
                <span>Ir a mi panel completo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        <PerfilTabsShell
          canManageStation={canManageStation}
          profilePanel={profilePanel}
          stationPanel={
            canManageStation ? (
              <OwnerStationsManager
                initialStations={ownerStations}
                initialPrices={initialPrices}
                defaultTab="precios"
              />
            ) : undefined
          }
          plansPanel={
            canManageStation ? <CommercialPlansOverviewCard /> : undefined
          }
        />
      </main>
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1410] p-6">
          <div className="mx-auto h-72 max-w-5xl animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
        </div>
      }
    >
      <PerfilContent />
    </Suspense>
  );
}
