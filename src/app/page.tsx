import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Car,
  Crown,
  Fuel,
  Gauge,
  LogIn,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserCircle2,
  UserPlus,
} from "lucide-react";
import { getAuthenticatedSession } from "@/lib/auth/session";
import {
  getRedirectPathByRole,
  getRoleDescription,
  getRoleLabel,
} from "@/lib/auth/roles";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { SignOutButton } from "@/components/auth/SignOutButton";
import type { UserRole } from "@/types/database";

const HUAMANGA_DISTRICTS = [
  "Ayacucho",
  "Carmen Alto",
  "San Juan Bautista",
  "Jesús Nazareno",
  "Andrés Avelino Cáceres Dorregaray",
] as const;

const DRIVER_BENEFITS = [
  "Compara precios en S/ XX.XX en tiempo real por combustible.",
  "Filtra por los 5 distritos de Huamanga o usa tu ubicación GPS.",
  "Confirma precios en grifo y calcula tu ahorro por galón.",
] as const;

const STATION_BENEFITS = [
  "Actualiza precios y stock de tus surtidores en segundos.",
  "Publica ofertas flash con vigencia horaria para atraer conductores.",
  "Obtén tu Sello Grifo Transparente y código QR verificable.",
] as const;

function getRoleBadgeClasses(role: UserRole): string {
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

async function NavbarActions() {
  const session = await getAuthenticatedSession();

  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/suscripciones"
          className="hidden items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:inline-flex"
        >
          <Crown className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
          <span>Planes para grifos</span>
        </Link>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:px-4 sm:text-sm"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ingresar</span>
        </Link>
        <Link
          href="/register"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#115E59] sm:px-4 sm:text-sm"
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Crear cuenta</span>
        </Link>
      </div>
    );
  }

  const panelPath = getRedirectPathByRole(session.role);
  const showPanelShortcut = session.role !== "CONDUCTOR";

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {showPanelShortcut && (
        <Link
          href={panelPath}
          className="hidden items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 py-2 text-xs font-bold text-[#0F172A] shadow-xs transition hover:bg-amber-400 sm:inline-flex"
        >
          <span>Mi panel</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
      <Link
        href="/perfil"
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
      >
        <UserCircle2 className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
        <span className="hidden sm:inline">Mi perfil</span>
      </Link>
      <span
        className={`hidden rounded-full border px-2.5 py-1 text-xs font-semibold md:inline-flex ${getRoleBadgeClasses(session.role)}`}
      >
        {getRoleLabel(session.role)}
      </span>
      <SignOutButton compact />
    </div>
  );
}

async function MainSessionArea() {
  const session = await getAuthenticatedSession();

  if (!session) {
    return (
      <div className="space-y-8">
        {/* Hero sin sesión */}
        <section className="relative overflow-hidden rounded-3xl border border-[#E2E8F0] bg-gradient-to-br from-white via-teal-50/45 to-amber-50/55 p-6 shadow-sm sm:p-10">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#0F766E]/10 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-[#F59E0B]/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-[#0F766E] shadow-2xs">
                <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>Tiempo real en los 5 distritos de Huamanga</span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
                Encuentra el mejor precio de combustible en Ayacucho al instante.
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Consulta tarifas actualizadas en <strong>S/ XX.XX</strong> para
                Regular, Premium, Diésel, GLP y GNV, valida disponibilidad real
                en grifo y ahorra en cada ruta por Huamanga.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-teal-900/10 transition hover:bg-[#115E59] active:scale-[0.99]"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Crear cuenta gratis</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-3.5 text-sm font-semibold text-[#0F172A] shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <LogIn className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>Ya tengo cuenta</span>
                </Link>
                <Link
                  href="/suscripciones"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 text-sm font-semibold text-amber-950 shadow-xs transition hover:bg-amber-100/80 sm:hidden"
                >
                  <Crown className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                  <span>Planes para grifos</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-md shadow-slate-200/60">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Referencia en vivo
                    </p>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Combustibles monitoreados
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                    <Gauge className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                    Huamanga
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {[
                    { fuel: "REGULAR", tag: "Gasohol" },
                    { fuel: "PREMIUM", tag: "Alto octanaje" },
                    { fuel: "DIESEL", tag: "B5 S-50" },
                    { fuel: "GLP / GNV", tag: "Ahorro diario" },
                  ].map((item) => (
                    <div
                      key={item.fuel}
                      className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3"
                    >
                      <p className="text-xs font-bold text-[#0F766E]">
                        {item.fuel}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.tag}
                      </p>
                    </div>
                  ))}
                </div>

                <p className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  <span>
                    Regístrate con Google o correo como Conductor o Admin de
                    Grifo.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Tarjetas de beneficios por rol */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <article className="flex flex-col justify-between rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition hover:border-teal-200 hover:shadow-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-[#0F766E]">
                  <Car className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E]">
                  CONDUCTOR
                </span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Para Conductores en Ruta
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Elige el grifo más económico y cercano antes de salir.
                </p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                {DRIVER_BENEFITS.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-5">
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:text-[#115E59]"
              >
                <span>Registrarme como Conductor</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition hover:border-amber-200 hover:shadow-md">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-[#F59E0B]">
                  <Fuel className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  ADMIN_GRIFO
                </span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Para Administradores de Grifo
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Atrae más vehículos con precios transparentes y promociones.
                </p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                {STATION_BENEFITS.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F59E0B]" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-5">
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-amber-800"
              >
                <span>Registrar mi estación de servicio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </section>
      </div>
    );
  }

  const rolePanelPath = getRedirectPathByRole(session.role);
  const hasDedicatedPanel = session.role !== "CONDUCTOR";

  return (
    <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <UserAvatar
            avatarUrl={session.avatarUrl}
            initials={session.initials}
            fullName={session.fullName}
            size="lg"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sesión activa</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${getRoleBadgeClasses(session.role)}`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{getRoleLabel(session.role)}</span>
                <span className="font-mono text-[11px] opacity-75">
                  ({session.role})
                </span>
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Hola, {session.fullName}
              </h1>
              <p className="text-sm text-slate-600">{session.email}</p>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-slate-600">
              {getRoleDescription(session.role)}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {hasDedicatedPanel && (
                <Link
                  href={rolePanelPath}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#115E59]"
                >
                  <span>Ir al panel de {getRoleLabel(session.role)}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
              <Link
                href="/perfil"
                className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] shadow-2xs transition hover:bg-slate-50"
              >
                <UserCircle2 className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>Mi perfil y permisos</span>
              </Link>
              {session.role === "SUPER_ADMIN" && (
                <Link
                  href="/suscripciones"
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-sm font-semibold text-amber-950 shadow-2xs transition hover:bg-amber-100/70"
                >
                  <Crown className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                  <span>Supervisar suscripciones</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="w-full sm:w-auto sm:min-w-44">
          <SignOutButton />
        </div>
      </div>
    </section>
  );
}

function NavbarActionsSkeleton() {
  return (
    <div className="flex items-center gap-2 animate-pulse" aria-hidden="true">
      <div className="h-9 w-24 rounded-xl bg-slate-100" />
      <div className="h-9 w-28 rounded-xl bg-slate-200" />
    </div>
  );
}

function MainSessionSkeleton() {
  return (
    <section
      className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-10 animate-pulse"
      aria-hidden="true"
    >
      <div className="space-y-4">
        <div className="h-6 w-52 rounded-full bg-slate-100" />
        <div className="h-10 w-3/4 rounded-xl bg-slate-100" />
        <div className="h-4 w-full max-w-xl rounded bg-slate-100" />
        <div className="flex gap-3 pt-2">
          <div className="h-12 w-44 rounded-2xl bg-slate-200" />
          <div className="h-12 w-36 rounded-2xl bg-slate-100" />
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#F59E0B] shadow-xs">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[#0F172A] sm:text-base">
                GASOPE Ayacucho
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <MapPin className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />
                Huamanga, Perú
              </span>
            </div>
          </Link>

          <Suspense fallback={<NavbarActionsSkeleton />}>
            <NavbarActions />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        <Link href="/precios" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#115E59]">
          <Fuel className="h-4 w-4" aria-hidden="true" />
          Comparar precios de combustible
        </Link>
        <Suspense fallback={<MainSessionSkeleton />}>
          <MainSessionArea />
        </Suspense>

        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                Cobertura metropolitana
              </h2>
              <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                5 distritos metropolitanos de la provincia de Huamanga
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <MapPin className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
              Ayacucho, Perú
            </span>
          </div>

          <ul className="mt-4 flex flex-wrap gap-2">
            {HUAMANGA_DISTRICTS.map((district) => (
              <li
                key={district}
                className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                {district}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
