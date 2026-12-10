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

  const overview =
    session && !isSupervisor
      ? await getUserSubscriptionsOverview(session.userId, session.role, requestNow)
      : {
          activeSubscription: null,
          pendingSubscription: null,
          subscriptions: [],
          ownedStations: [],
          loadError: null,
          stationsLoadError: null,
        };

  const superAdminSummary = isSupervisor
    ? await getSuperAdminSubscriptionsSummary("SUPER_ADMIN")
    : null;

  const panelPath = session?.role ? getRedirectPathByRole(session.role) : "/";
  const showPanelButton = session?.role && session.role !== "CONDUCTOR";

  return (
    <div className="min-h-screen bg-[#0B1410] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-[#1F362C] bg-[#0D1713]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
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
                    className="hidden items-center gap-1.5 rounded-xl bg-[#34D399] px-3 py-2 text-xs font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] sm:inline-flex"
                  >
                    <span>Mi panel</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
                <Link
                  href="/perfil"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-400/40 hover:bg-[#16261F] sm:text-sm"
                >
                  <UserCircle2
                    className="h-3.5 w-3.5 text-[#34D399]"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Mi perfil</span>
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-400/40 hover:bg-[#16261F] sm:text-sm"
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-400/40 hover:bg-[#16261F] sm:px-4 sm:text-sm"
                >
                  <LogIn className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                  <span>Ingresar</span>
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399] px-3 py-2 text-xs font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] sm:px-4 sm:text-sm"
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
        <section className="rounded-3xl border border-[#1F362C] bg-gradient-to-br from-[#13201A] via-[#101C16] to-[#16261F] p-6 shadow-xl shadow-black/25 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F362C] bg-[#0D1713] px-3 py-1 text-xs font-semibold text-[#34D399]">
                <Crown className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>Suscripciones GASOPE Ayacucho</span>
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-100 sm:text-3xl">
                {isDriver
                  ? "Tu acceso a GASOPE es gratuito"
                  : isSupervisor
                    ? "Supervisión de suscripciones"
                    : "Planes para grifos de Huamanga"}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                {isDriver
                  ? "Como conductor puedes consultar y comparar precios, ver rutas y promociones, y confirmar precios de forma 100 % gratuita."
                  : isSupervisor
                    ? "Consulta las solicitudes de los grifos y su estado."
                    : "Compara los 4 planes comerciales de GASOPE Ayacucho (tarifa mensual y anual) y administra la suscripción de tu estación."}
              </p>
              {isDriver && (
                <Link
                  href="/precios"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#34D399] px-4 text-sm font-bold text-[#062419] hover:bg-[#10B981]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Ir al comparador de precios
                </Link>
              )}
            </div>

            {session && (
              <div className="rounded-2xl border border-[#1F362C] bg-[#0D1713] px-4 py-3 text-xs text-slate-300 sm:max-w-xs">
                <p className="font-bold text-slate-100">{session.fullName}</p>
                {session.role ? (
                  <p className="mt-0.5">
                    Rol:{" "}
                    <span className="font-semibold text-[#34D399]">
                      {getRoleLabel(session.role)}
                    </span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-rose-300" role="alert">
                    No pudimos verificar el rol de tu cuenta. Recarga la página
                    para volver a intentar.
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
          <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-5 sm:p-6">
            <div className="flex flex-col gap-2 border-b border-[#1F362C] pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-5 w-5 text-[#34D399]"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-bold text-slate-100">
                    Suscripciones de la plataforma
                  </h2>
                  <p className="text-xs text-slate-300">
                    Revisa las suscripciones más recientes.
                  </p>
                </div>
              </div>
              <span className="w-fit rounded-full border border-[#1F362C] bg-[#0D1713] px-3 py-1 text-xs font-bold text-[#34D399]">
                {superAdminSummary.loadError
                  ? "Error de consulta"
                  : `${superAdminSummary.totalCount} registros en plataforma`}
              </span>
            </div>

            {superAdminSummary.loadError ? (
              <p className="mt-4 text-sm text-rose-300">
                {superAdminSummary.loadError}
              </p>
            ) : superAdminSummary.recentSubscriptions.length === 0 ? (
              <p className="mt-4 text-sm text-slate-300">
                Aún no existen suscripciones registradas en la plataforma.
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {superAdminSummary.recentSubscriptions.map((sub) => {
                  const statusMeta = getSubscriptionStatusMeta(sub.status);
                  return (
                    <li
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F362C] bg-[#0D1713] px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-100">
                          {sub.plan} ·{" "}
                          <span className="tabular-nums whitespace-nowrap text-[#34D399]">
                            {formatPen(sub.price_pen)}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400">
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
        <div className="min-h-screen bg-[#0B1410] p-6">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-36 animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="h-80 animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
              <div className="h-80 animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
            </div>
          </div>
        </div>
      }
    >
      <SuscripcionesContent />
    </Suspense>
  );
}
