"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  SUBSCRIPTION_PLAN_ORDER,
  SUBSCRIPTION_PLANS,
  formatPen,
  formatSubscriptionDate,
  getInitialSubscriptionStatus,
  getSubscriptionPlanConfig,
  getSubscriptionStatusMeta,
  isSubscriptionCurrentlyActive,
} from "@/lib/subscriptions/plans";
import { createSubscriptionRequestSchema } from "@/lib/validations/subscriptions";
import { requestSubscriptionPlanAction } from "@/app/suscripciones/actions";
import type {
  SubscriptionStationInfo,
  SubscriptionWithStation,
} from "@/lib/subscriptions/queries";
import type { SubscriptionPlan, UserRole } from "@/types/database";

interface SubscriptionPlansManagerProps {
  isAuthenticated: boolean;
  userRole: UserRole | null;
  initialSubscriptions: SubscriptionWithStation[];
  ownedStations: SubscriptionStationInfo[];
  loadError: string | null;
}

export function SubscriptionPlansManager({
  isAuthenticated,
  userRole,
  initialSubscriptions,
  ownedStations,
  loadError,
}: SubscriptionPlansManagerProps) {
  const router = useRouter();

  const [subscriptions, setSubscriptions] =
    useState<SubscriptionWithStation[]>(initialSubscriptions);
  const [selectedStationId, setSelectedStationId] = useState<string>("");
  const [confirmingPlan, setConfirmingPlan] = useState<SubscriptionPlan | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stationError, setStationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const normalizedStationId = selectedStationId || null;
  const activeSubscription =
    subscriptions.find((sub) => isSubscriptionCurrentlyActive(sub)) ?? null;
  const pendingSubscription =
    subscriptions.find((sub) => sub.status === "PENDIENTE") ?? null;

  const isStationOwnerRole = userRole === "ADMIN_GRIFO";
  const selectedStationObj =
    ownedStations.find((station) => station.id === normalizedStationId) ?? null;

  function openConfirmation(plan: SubscriptionPlan) {
    setFeedback(null);
    setStationError(null);
    setConfirmingPlan(plan);
  }

  function cancelConfirmation() {
    if (isSubmitting) return;
    setConfirmingPlan(null);
  }

  async function handleConfirmRequest() {
    if (!confirmingPlan || !isAuthenticated) return;

    setFeedback(null);
    setStationError(null);

    const parsed = createSubscriptionRequestSchema.safeParse({
      plan: confirmingPlan,
      stationId: isStationOwnerRole ? selectedStationId : null,
    });

    if (!parsed.success) {
      const stationIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "stationId"
      );
      if (stationIssue) {
        setStationError(stationIssue.message);
      }
      setFeedback({
        type: "error",
        text:
          parsed.error.issues[0]?.message ??
          "Los datos seleccionados no son válidos.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestSubscriptionPlanAction({
        plan: parsed.data.plan,
        stationId: parsed.data.stationId,
      });

      if (!result.success) {
        if (result.fieldErrors?.stationId) {
          setStationError(result.fieldErrors.stationId);
        }
        setFeedback({ type: "error", text: result.message });
        setConfirmingPlan(null);
        return;
      }

      if (result.subscription) {
        const linkedStation =
          result.subscription.station_id
            ? (ownedStations.find(
                (st) => st.id === result.subscription?.station_id
              ) ?? null)
            : null;

        const createdWithStation: SubscriptionWithStation = {
          ...result.subscription,
          station: linkedStation,
        };

        setSubscriptions((prev) => [createdWithStation, ...prev]);
      }

      setConfirmingPlan(null);
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Ocurrió un problema de conexión al registrar tu solicitud. Inténtalo nuevamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const confirmingConfig = confirmingPlan
    ? getSubscriptionPlanConfig(confirmingPlan)
    : null;
  const confirmingInitialStatus = confirmingPlan
    ? getInitialSubscriptionStatus(confirmingPlan)
    : null;

  return (
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Resumen de suscripción vigente y solicitud pendiente */}
      {isAuthenticated && (
        <section
          aria-label="Estado de mi suscripción"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Suscripción vigente
                </p>
                <h2 className="text-base font-bold text-[#0F172A] sm:text-lg">
                  Tu plan activo actual
                </h2>
              </div>
              {activeSubscription ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    getSubscriptionStatusMeta(activeSubscription.status)
                      .badgeClasses
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeSubscription.status}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                  Sin plan activo
                </span>
              )}
            </div>

            {activeSubscription ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xl font-extrabold text-[#0F172A]">
                      {getSubscriptionPlanConfig(activeSubscription.plan).name}
                    </p>
                    <p className="font-mono text-xs font-semibold text-slate-500">
                      Código: {activeSubscription.plan}
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold text-[#0F766E]">
                    {formatPen(activeSubscription.price_pen)}
                    <span className="ml-1 text-xs font-medium text-slate-500">
                      {activeSubscription.plan === "GRATUITO" ? "" : "/ mes"}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <Calendar className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                      Fecha de inicio
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#0F172A]">
                      {formatSubscriptionDate(activeSubscription.starts_at)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                      Fecha de vencimiento
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#0F172A]">
                      {formatSubscriptionDate(activeSubscription.ends_at)}
                    </p>
                  </div>
                </div>

                {activeSubscription.station && (
                  <p className="flex items-center gap-2 rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2 text-xs font-medium text-[#0F766E]">
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Estación vinculada:{" "}
                      <strong>{activeSubscription.station.name}</strong> (
                      {activeSubscription.station.district})
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-sm text-slate-600">
                <p className="font-semibold text-[#0F172A]">
                  Aún no tienes una suscripción activa registrada.
                </p>
                <p className="mt-1 text-xs">
                  Puedes activar el <strong>Plan Gratuito</strong> de inmediato
                  o solicitar uno de nuestros planes comerciales debajo.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Solicitudes en revisión
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                  RLS activo
                </span>
              </div>

              {pendingSubscription ? (
                <div className="mt-4 space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-amber-950">
                      {getSubscriptionPlanConfig(pendingSubscription.plan).name}
                    </span>
                    <span className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      PENDIENTE
                    </span>
                  </div>
                  <p className="text-xs text-amber-900">
                    Tarifa referencial:{" "}
                    <strong>{formatPen(pendingSubscription.price_pen)}</strong>{" "}
                    · Periodo proyectado:{" "}
                    {formatSubscriptionDate(pendingSubscription.starts_at)} al{" "}
                    {formatSubscriptionDate(pendingSubscription.ends_at)}.
                  </p>
                  {pendingSubscription.station && (
                    <p className="text-xs font-medium text-amber-900">
                      Grifo: {pendingSubscription.station.name}
                    </p>
                  )}
                  <p className="text-[11px] text-amber-800">
                    La activación de planes pagados es validada por el Super
                    Administrador antes de habilitar sus beneficios.
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4 text-xs leading-relaxed text-slate-600">
                  No tienes solicitudes pendientes en este momento. Al elegir un
                  plan de pago, se registrará como <strong>PENDIENTE</strong>{" "}
                  hasta su validación por administración.
                </div>
              )}
            </div>

            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              Precios mensuales provisionales para el MVP en Soles (PEN). No se
              realizan cobros en línea en esta etapa.
            </p>
          </div>
        </section>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Selector opcional de estación para ADMIN_GRIFO */}
      {isAuthenticated && isStationOwnerRole && (
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                Vincular a una de mis estaciones (opcional)
              </h2>
              <p className="text-xs text-slate-600">
                Solo puedes seleccionar estaciones registradas bajo tu propiedad (
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                  owner_id = auth.uid()
                </code>
                ).
              </p>
            </div>

            {ownedStations.length > 0 ? (
              <div className="w-full sm:w-80">
                <label htmlFor="subscription-station-select" className="sr-only">
                  Estación de servicio asociada
                </label>
                <select
                  id="subscription-station-select"
                  value={selectedStationId}
                  onChange={(e) => {
                    setSelectedStationId(e.target.value);
                    setStationError(null);
                  }}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                >
                  <option value="">
                    Suscripción general de cuenta (sin estación)
                  </option>
                  {ownedStations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} — {station.district} ({station.status})
                    </option>
                  ))}
                </select>
                {stationError && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {stationError}
                  </p>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Aún no tienes estaciones vinculadas</span>
              </span>
            )}
          </div>
        </section>
      )}

      {/* Panel de confirmación previo al registro */}
      {isAuthenticated && confirmingConfig && confirmingInitialStatus && (
        <section
          aria-label="Confirmar solicitud de plan"
          className="rounded-3xl border-2 border-[#0F766E] bg-white p-5 shadow-md sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Confirmar selección de plan
              </span>
              <h3 className="text-lg font-extrabold text-[#0F172A]">
                {confirmingConfig.name} ({confirmingConfig.plan}) —{" "}
                {formatPen(confirmingConfig.pricePen)}
              </h3>
              <p className="text-sm text-slate-600">
                Vigencia: <strong>{confirmingConfig.durationLabel}</strong> ·
                Estado inicial al registrar:{" "}
                <strong className="font-mono">{confirmingInitialStatus}</strong>
                {confirmingInitialStatus === "PENDIENTE"
                  ? " (requiere activación del Super Administrador)."
                  : " (activación inmediata sin costo)."}
              </p>
              {isStationOwnerRole && (
                <p className="text-xs text-slate-600">
                  Estación asociada:{" "}
                  <strong>
                    {selectedStationObj
                      ? `${selectedStationObj.name} — ${selectedStationObj.district}`
                      : "Cuenta general (sin estación específica)"}
                  </strong>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={cancelConfirmation}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmRequest}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#115E59] disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isSubmitting
                    ? "Registrando..."
                    : confirmingInitialStatus === "ACTIVA"
                      ? "Confirmar y activar"
                      : "Confirmar solicitud"}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Comparativa de los 4 planes de subscription_plan */}
      <section aria-label="Comparativa de planes de suscripción">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
              Comparativa de planes disponibles
            </h2>
            <p className="text-sm text-slate-600">
              Todos los precios se expresan en Soles peruanos (
              <strong className="font-semibold">S/ XX.XX</strong>) como tarifas
              provisionales para el MVP.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
            Sin pasarela de cobro en línea en esta etapa
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {SUBSCRIPTION_PLAN_ORDER.map((planKey) => {
            const plan = SUBSCRIPTION_PLANS[planKey];
            const isCurrentActive =
              isAuthenticated &&
              subscriptions.some(
                (sub) =>
                  sub.plan === plan.plan &&
                  (sub.station_id ?? null) ===
                    (isStationOwnerRole ? normalizedStationId : null) &&
                  isSubscriptionCurrentlyActive(sub)
              );

            const isCurrentPending =
              isAuthenticated &&
              subscriptions.some(
                (sub) =>
                  sub.plan === plan.plan &&
                  (sub.station_id ?? null) ===
                    (isStationOwnerRole ? normalizedStationId : null) &&
                  sub.status === "PENDIENTE"
              );

            const isPaidBlockedForFree =
              isAuthenticated &&
              plan.plan === "GRATUITO" &&
              Boolean(
                activeSubscription && activeSubscription.plan !== "GRATUITO"
              );

            const isSelectedForConfirm = confirmingPlan === plan.plan;

            return (
              <article
                key={plan.plan}
                className={`relative flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-xs transition ${
                  plan.recommended
                    ? "border-[#0F766E] ring-2 ring-teal-500/15"
                    : "border-[#E2E8F0] hover:border-slate-300"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-slate-200 bg-[#F8FAFC] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0F172A]">
                      {plan.plan}
                    </span>

                    {plan.recommended ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
                        <Crown className="h-3 w-3" aria-hidden="true" />
                        Recomendado
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">
                        {plan.durationLabel}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold text-[#0F172A]">
                      {plan.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {plan.tagline}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
                        {formatPen(plan.pricePen)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      {plan.billingCycleLabel} · {plan.durationLabel}
                    </p>
                  </div>

                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Ideal para: {plan.targetAudience}
                    </p>
                    <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
                      {plan.benefits.map((benefit) => (
                        <li key={benefit} className="flex items-start gap-2">
                          <Check
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]"
                            aria-hidden="true"
                          />
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-5">
                  {!isAuthenticated ? (
                    <Link
                      href="/login?next=/suscripciones"
                      className={`inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                        plan.recommended
                          ? "bg-[#0F766E] text-white hover:bg-[#115E59]"
                          : "border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50"
                      }`}
                    >
                      Inicia sesión para elegir
                    </Link>
                  ) : isCurrentActive ? (
                    <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Plan vigente
                    </span>
                  ) : isCurrentPending ? (
                    <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Solicitud pendiente
                    </span>
                  ) : isPaidBlockedForFree ? (
                    <span className="inline-flex w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center text-[11px] font-semibold text-slate-500">
                      Plan pago activo vigente
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openConfirmation(plan.plan)}
                      disabled={isSubmitting || isSelectedForConfirm}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-60 ${
                        plan.recommended
                          ? "bg-[#0F766E] text-white shadow-xs hover:bg-[#115E59]"
                          : "bg-[#0F172A] text-white hover:bg-slate-800"
                      }`}
                    >
                      <span>
                        {plan.isPaid
                          ? `Solicitar ${plan.name}`
                          : "Activar Plan Gratuito"}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Historial personal de suscripciones */}
      {isAuthenticated && (
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Historial de mis suscripciones
              </h2>
              <p className="text-xs text-slate-600">
                Registros protegidos por RLS en{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                  public.subscriptions
                </code>{" "}
                (solo consultas tus propios registros).
              </p>
            </div>
            <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {subscriptions.length}{" "}
              {subscriptions.length === 1 ? "registro" : "registros"}
            </span>
          </div>

          {subscriptions.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-6 text-center text-sm text-slate-600">
              Todavía no tienes registros de suscripción en tu cuenta.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {subscriptions.map((item) => {
                const statusMeta = getSubscriptionStatusMeta(item.status);
                const planMeta = getSubscriptionPlanConfig(item.plan);

                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClasses}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#0F172A]">
                          {item.plan}
                        </span>
                        <span className="text-xs font-bold text-[#0F766E]">
                          {formatPen(item.price_pen)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {planMeta.name}
                        {item.station ? ` · ${item.station.name}` : ""}
                      </p>
                      <p className="text-xs text-slate-600">
                        Inicio: {formatSubscriptionDate(item.starts_at)} ·
                        Vencimiento: {formatSubscriptionDate(item.ends_at)}
                      </p>
                    </div>

                    <span className="text-[11px] font-medium text-slate-500">
                      Registrado:{" "}
                      {formatSubscriptionDate(item.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
