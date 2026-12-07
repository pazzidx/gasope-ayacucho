import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Fuel,
  LogIn,
  MapPin,
  ShieldCheck,
  UserCircle2,
  UserPlus,
} from "lucide-react";
import { getRedirectPathByRole, getRoleLabel } from "@/lib/auth/roles";
import { getSubscriptionSession } from "@/lib/subscriptions/session";
import {
  formatPen,
  formatSubscriptionDate,
  getSubscriptionStatusMeta,
} from "@/lib/subscriptions/plans";
import {
  getSuperAdminSubscriptionsSummary,
  getUserSubscriptionsOverview,
} from "@/lib/subscriptions/queries";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { SubscriptionPlansManager } from "@/components/subscriptions/SubscriptionPlansManager";

async function SuscripcionesContent() {
  await connection();
  const requestNow = new Date();
  const serverNowIso = requestNow.toISOString();

  const session = await getSubscriptionSession();
  const isDriver = session?.role === "CONDUCTOR";
  const isSupervisor = session?.role === "SUPER_ADMIN";

  const overview = session && !isSupervisor
    ? await getUserSubscriptionsOverview(session.userId, session.role, requestNow)
    : {
        activeSubscription: null,
        pendingSubscription: null,
        subscriptions: [],
        ownedStations: [],
        loadError: null,
        stationsLoadError: null,
      };

  const superAdminSummary =
    isSupervisor
      ? await getSuperAdminSubscriptionsSummary("SUPER_ADMIN")
      : null;

  const panelPath = session?.role ? getRedirectPathByRole(session.role) : "/";
  const showPanelButton = session?.role && session.role !== "CONDUCTOR";

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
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
                Planes y Suscripciones
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {session ? (
              <>
                {showPanelButton && (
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
                  <UserCircle2
                    className="h-3.5 w-3.5 text-[#0F766E]"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Mi perfil</span>
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Inicio</span>
                </Link>
                <SignOutButton compact />
              </>
            ) : (
              <>
                <Link
                  href="/login?next=/suscripciones"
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
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-[#E2E8F0] bg-gradient-to-br from-white via-teal-50/40 to-amber-50/45 p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-semibold text-[#0F766E]">
                <Crown className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>Suscripciones GASOPE Ayacucho</span>
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                {isDriver
                  ? "Tu acceso a GASOPE es gratuito"
                  : isSupervisor
                    ? "Supervisión de suscripciones"
                    : "Planes para grifos de Huamanga"}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                {isDriver
                  ? "Como conductor puedes consultar y comparar precios, ver rutas y promociones, y confirmar precios a medida que esas funciones estén disponibles. Tu cuenta no necesita un plan."
                  : isSupervisor
                    ? "Consulta las solicitudes de los grifos y su estado."
                    : "Compara las opciones para tu grifo y consulta qué beneficios están disponibles."}
              </p>
              {isDriver && (
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Volver al inicio
                </Link>
              )}
            </div>

            {session && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white/90 px-4 py-3 text-xs text-slate-600 sm:max-w-xs">
                <p className="font-bold text-[#0F172A]">{session.fullName}</p>
                {session.role ? (
                  <p className="mt-0.5">
                    Rol:{" "}
                    <span className="font-semibold text-[#0F766E]">
                      {getRoleLabel(session.role)}
                    </span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-rose-800" role="alert">
                    No pudimos verificar el rol de tu cuenta. Recarga la página para volver a intentar.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <SubscriptionPlansManager
          isAuthenticated={Boolean(session)}
          userRole={session?.role ?? null}
          serverNowIso={serverNowIso}
          initialSubscriptions={overview.subscriptions}
          ownedStations={overview.ownedStations}
          loadError={overview.loadError}
          stationsLoadError={overview.stationsLoadError}
        />

        {superAdminSummary && (
          <section className="rounded-3xl border border-indigo-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-2 border-b border-indigo-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-5 w-5 text-indigo-700"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    Suscripciones de la plataforma
                  </h2>
                  <p className="text-xs text-slate-600">
                    Revisa las suscripciones más recientes.
                  </p>
                </div>
              </div>
              <span className="w-fit rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800">
                {superAdminSummary.loadError
                  ? "Error de consulta"
                  : `${superAdminSummary.totalCount} registros en plataforma`}
              </span>
            </div>

            {superAdminSummary.loadError ? (
              <p className="mt-4 text-sm text-rose-700">
                {superAdminSummary.loadError}
              </p>
            ) : superAdminSummary.recentSubscriptions.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">
                Aún no existen suscripciones registradas en la plataforma.
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {superAdminSummary.recentSubscriptions.map((sub) => {
                  const statusMeta = getSubscriptionStatusMeta(sub.status);
                  return (
                    <li
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-[#0F172A]">
                          {sub.plan} · {formatPen(sub.price_pen)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {sub.status === "PENDIENTE"
                            ? `Solicitud del ${formatSubscriptionDate(sub.created_at)}`
                            : `${formatSubscriptionDate(sub.starts_at)} — ${formatSubscriptionDate(sub.ends_at, sub.status)}`}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClasses}`}
                      >
                        {statusMeta.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function SuscripcionesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-36 animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="h-80 animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
            </div>
          </div>
        </div>
      }
    >
      <SuscripcionesContent />
    </Suspense>
  );
}
