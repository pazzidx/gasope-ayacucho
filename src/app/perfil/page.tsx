import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Fuel,
  Lock,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { requireAuthenticatedSession } from "@/lib/auth/rbac";
import {
  getRedirectPathByRole,
  getRoleDescription,
  getRoleLabel,
} from "@/lib/auth/roles";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ProfileForm } from "@/components/auth/ProfileForm";
import type { UserRole } from "@/types/database";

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
    label: "Panel de Administrador de Grifo (mis estaciones)",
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
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    case "ADMIN_GRIFO":
      return "border-amber-300 bg-amber-50 text-amber-900";
    case "CONDUCTOR":
    default:
      return "border-teal-200 bg-teal-50 text-[#0F766E]";
  }
}

async function PerfilContent() {
  const session = await requireAuthenticatedSession("/perfil");
  const roleHomePath = getRedirectPathByRole(session.role);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#F59E0B] shadow-xs">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold text-[#0F172A] sm:text-base">
                GASOPE Ayacucho
              </span>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />
                Huamanga, Perú
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/suscripciones"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100/70 sm:text-sm"
            >
              <Crown className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span className="hidden sm:inline">Planes</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inicio</span>
            </Link>
            <SignOutButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <UserAvatar
                avatarUrl={session.avatarUrl}
                initials={session.initials}
                fullName={session.fullName}
                size="lg"
              />
              <div className="space-y-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${getRoleBadgeStyle(session.role)}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{getRoleLabel(session.role)}</span>
                  <span className="font-mono text-[11px] opacity-75">
                    ({session.role})
                  </span>
                </span>
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                  Mi Perfil
                </h1>
                <p className="text-sm text-slate-600">{session.email}</p>
                <p className="text-xs text-slate-500">
                  {getRoleDescription(session.role)}
                </p>
              </div>
            </div>

            {session.role !== "CONDUCTOR" && (
              <Link
                href={roleHomePath}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#115E59] sm:text-sm"
              >
                <span>Ir a mi panel</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-7">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Datos personales y zona habitual
            </h2>
            <p className="mt-1 mb-5 text-sm text-slate-600">
              Actualiza tu nombre visible y el distrito de Huamanga que
              prefieres consultar.
            </p>

            <ProfileForm
              initialFullName={session.profile?.full_name ?? session.fullName}
              initialPreferredDistrict={
                session.profile?.preferred_district ?? null
              }
            />
          </section>

          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-5">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Permisos de tu cuenta (RBAC)
            </h2>
            <p className="mt-1 mb-4 text-sm text-slate-600">
              El acceso a cada módulo está validado por{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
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
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-200 bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-xs font-bold text-[#0F172A]">
                        {perm.route}
                      </code>
                      {isAllowed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Autorizado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Restringido
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{perm.label}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-72 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <PerfilContent />
    </Suspense>
  );
}
