"use client";

import { useEffect, useRef, useState } from "react";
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
  Info,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import {
  APPROVED_STATION_REQUIRED_MESSAGE,
  SUBSCRIPTION_PLAN_ORDER,
  SUBSCRIPTION_PLANS,
  canRequestSubscriptionPlan,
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
  serverNowIso: string;
  initialSubscriptions: SubscriptionWithStation[];
  ownedStations: SubscriptionStationInfo[];
  loadError: string | null;
  stationsLoadError: string | null;
}

export function SubscriptionPlansManager({
  isAuthenticated,
  userRole,
  serverNowIso,
  initialSubscriptions,
  ownedStations,
  loadError,
  stationsLoadError,
}: SubscriptionPlansManagerProps) {
  const router = useRouter();
  const isSubmittingRef = useRef(false);
  const confirmationRef = useRef<HTMLElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const [optimisticSubscriptions, setOptimisticSubscriptions] = useState<
    SubscriptionWithStation[]
  >([]);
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

  useEffect(() => {
    if (confirmingPlan) confirmationRef.current?.focus();
  }, [confirmingPlan]);

  useEffect(() => {
    if (feedback) feedbackRef.current?.focus();
  }, [feedback]);

  const referenceNow = new Date(serverNowIso);

  const initialSubscriptionIds = new Set(
    initialSubscriptions.map((sub) => sub.id)
  );
  const subscriptions: SubscriptionWithStation[] = [
    ...optimisticSubscriptions.filter(
      (sub) => !initialSubscriptionIds.has(sub.id)
    ),
    ...initialSubscriptions,
  ];

  const canRequest = canRequestSubscriptionPlan(userRole);
  const normalizedStationId = canRequest
    ? selectedStationId || null
    : null;

  const hasLoadError = Boolean(loadError);
  const requestBlocked = hasLoadError || !canRequest;
  const subscriptionsInScope = subscriptions.filter(
    (sub) => (sub.station_id ?? null) === normalizedStationId
  );

  const activeSubscription = hasLoadError
    ? null
    : (subscriptionsInScope.find((sub) =>
        isSubscriptionCurrentlyActive(sub, referenceNow)
      ) ?? null);
  const pendingSubscription = hasLoadError
    ? null
    : (subscriptionsInScope.find((sub) => sub.status === "PENDIENTE") ?? null);

  const selectedStationObj =
    ownedStations.find((station) => station.id === normalizedStationId) ?? null;
  const canRequestPaid =
    !stationsLoadError && selectedStationObj?.status === "APROBADO";
  const hasApprovedStation = ownedStations.some(
    (station) => station.status === "APROBADO"
  );

  const hasActivePaidInScope =
    !hasLoadError &&
    subscriptionsInScope.some(
      (sub) =>
        sub.plan !== "GRATUITO" &&
        isSubscriptionCurrentlyActive(sub, referenceNow)
    );

  function openConfirmation(plan: SubscriptionPlan) {
    if (
      requestBlocked ||
      isSubmittingRef.current ||
      (getSubscriptionPlanConfig(plan).isPaid && !canRequestPaid)
    )
      return;
    setFeedback(null);
    setStationError(null);
    setConfirmingPlan(plan);
  }

  function cancelConfirmation() {
    if (isSubmittingRef.current) return;
    setConfirmingPlan(null);
  }

  async function handleConfirmRequest() {
    if (
      requestBlocked ||
      !confirmingPlan ||
      (getSubscriptionPlanConfig(confirmingPlan).isPaid && !canRequestPaid) ||
      !isAuthenticated ||
      isSubmittingRef.current
    ) {
      return;
    }

    setFeedback(null);
    setStationError(null);

    const parsed = createSubscriptionRequestSchema.safeParse({
      plan: confirmingPlan,
      stationId: normalizedStationId,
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

    isSubmittingRef.current = true;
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
        const linkedStation = result.subscription.station_id
          ? (ownedStations.find(
              (st) => st.id === result.subscription?.station_id
            ) ?? null)
          : null;

        const createdWithStation: SubscriptionWithStation = {
          ...result.subscription,
          station: linkedStation,
        };

        setOptimisticSubscriptions((prev) => [createdWithStation, ...prev]);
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
      isSubmittingRef.current = false;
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
          className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p>{loadError}</p>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="mt-2 font-semibold underline"
            >
              Volver a consultar
            </button>
          </div>
        </div>
      )}

      {canRequest && (
        <section
          aria-label="Estado de mi suscripción"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <div className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F362C] pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-100 sm:text-lg">
                  {selectedStationObj
                    ? `Plan de ${selectedStationObj.name}`
                    : "Plan de tu cuenta"}
                </h2>
              </div>
              {hasLoadError ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-200">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Error de consulta
                </span>
              ) : activeSubscription ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    getSubscriptionStatusMeta(activeSubscription.status)
                      .badgeClasses
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {getSubscriptionStatusMeta(activeSubscription.status).label}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F362C] bg-[#0D1713] px-3 py-1 text-xs font-semibold text-slate-300">
                  Sin plan activo
                </span>
              )}
            </div>

            {hasLoadError ? (
              <div className="mt-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                <p className="font-semibold">
                  No fue posible consultar tu suscripción vigente.
                </p>
              </div>
            ) : activeSubscription ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xl font-extrabold text-slate-100">
                      {getSubscriptionPlanConfig(activeSubscription.plan).name}
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold tabular-nums whitespace-nowrap text-[#34D399]">
                    {formatPen(activeSubscription.price_pen)}
                    <span className="ml-1 text-xs font-medium text-slate-400">
                      {activeSubscription.plan === "GRATUITO" ? "" : "/ mes"}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#1F362C] bg-[#0D1713] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Calendar
                        className="h-3.5 w-3.5 text-[#34D399]"
                        aria-hidden="true"
                      />
                      Fecha de inicio
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-100">
                      {formatSubscriptionDate(
                        activeSubscription.starts_at,
                        activeSubscription.status
                      )}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#1F362C] bg-[#0D1713] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Clock
                        className="h-3.5 w-3.5 text-[#F59E0B]"
                        aria-hidden="true"
                      />
                      Fecha de vencimiento
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-100">
                      {formatSubscriptionDate(
                        activeSubscription.ends_at,
                        activeSubscription.status
                      )}
                    </p>
                  </div>
                </div>

                {activeSubscription.station && (
                  <p className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-[#16261F] px-3 py-2 text-xs font-medium text-emerald-200">
                    <Building2
                      className="h-4 w-4 shrink-0 text-[#34D399]"
                      aria-hidden="true"
                    />
                    <span>
                      Estación vinculada:{" "}
                      <strong>{activeSubscription.station.name}</strong> (
                      {activeSubscription.station.district})
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-[#1F362C] bg-[#0D1713] p-4 text-sm text-slate-300">
                <p className="font-semibold text-slate-100">
                  Aún no tienes una suscripción activa registrada.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {pendingSubscription
                    ? "Ya tienes una solicitud en revisión para esta cuenta o estación."
                    : canRequestPaid
                      ? "Puedes activar el Plan Gratuito o solicitar un plan de pago."
                      : "Puedes activar el Plan Gratuito en esta cuenta o estación."}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-[#1F362C] bg-[#13201A] p-5 sm:p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-[#1F362C] pb-3">
                <h2 className="text-base font-bold text-slate-100">
                  Solicitud en revisión
                </h2>
              </div>

              {hasLoadError ? (
                <div className="mt-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs leading-relaxed text-rose-200">
                  No se pudieron consultar tus solicitudes pendientes.
                </div>
              ) : pendingSubscription ? (
                <div className="mt-4 space-y-2 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-amber-200">
                      {getSubscriptionPlanConfig(pendingSubscription.plan).name}
                    </span>
                    <span className="rounded-full border border-amber-400/40 bg-[#0D1713] px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                      En revisión
                    </span>
                  </div>
                  <p className="text-xs text-amber-100">
                    Tarifa referencial:{" "}
                    <strong className="tabular-nums whitespace-nowrap">
                      {formatPen(pendingSubscription.price_pen)}
                    </strong>{" "}
                    · Solicitado el{" "}
                    {formatSubscriptionDate(
                      pendingSubscription.created_at,
                      pendingSubscription.status
                    )}
                    .
                  </p>
                  {pendingSubscription.station && (
                    <p className="text-xs font-medium text-amber-200">
                      Grifo: {pendingSubscription.station.name}
                    </p>
                  )}
                  <p className="text-xs text-amber-100/90">
                    El mes de vigencia empieza cuando el equipo apruebe tu
                    solicitud.
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-[#1F362C] bg-[#0D1713] p-4 text-xs leading-relaxed text-slate-300">
                  Aún no tienes solicitudes en revisión.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {feedback && (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {canRequest && (
        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-100 sm:text-base">
                Elige una estación
              </h2>
              <p className="text-xs text-slate-300">
                Gratuito puede quedar en tu cuenta. Para un plan de pago, elige
                un grifo aprobado.
              </p>
            </div>

            {stationsLoadError ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{stationsLoadError}</span>
              </span>
            ) : ownedStations.length > 0 ? (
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
                    setConfirmingPlan(null);
                  }}
                  disabled={isSubmitting}
                  className="min-h-11 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2.5 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                >
                  <option value="">Para mi cuenta (sin estación)</option>
                  {ownedStations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} — {station.district} ({station.status})
                    </option>
                  ))}
                </select>
                {stationError && (
                  <p className="mt-1 text-xs font-medium text-rose-300">
                    {stationError}
                  </p>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-xs font-medium text-slate-300">
                <Building2
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <span>Aún no tienes estaciones vinculadas</span>
              </span>
            )}
          </div>
        </section>
      )}

      {isAuthenticated &&
        !requestBlocked &&
        confirmingConfig &&
        confirmingInitialStatus &&
        (!confirmingConfig.isPaid || canRequestPaid) && (
          <section
            ref={confirmationRef}
            tabIndex={-1}
            aria-label="Confirmar solicitud de plan"
            className="scroll-mt-24 rounded-3xl border-2 border-[#34D399] bg-[#16261F] p-5 shadow-xl sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F362C] bg-[#0D1713] px-3 py-1 text-xs font-bold text-[#34D399]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirmar selección de plan
                </span>
                <h3 className="text-lg font-extrabold text-slate-100">
                  {confirmingConfig.name} ·{" "}
                  <span className="tabular-nums whitespace-nowrap text-[#34D399]">
                    {formatPen(confirmingConfig.pricePen)}
                  </span>
                </h3>
                <p className="text-sm text-slate-300">
                  {confirmingInitialStatus === "PENDIENTE"
                    ? "Tu solicitud pasará a revisión. El mes de vigencia empieza al aprobarse. Aquí no se realiza ningún cobro."
                    : "El plan se activa de inmediato, sin costo y sin vencimiento."}
                </p>
                {canRequest && (
                  <p className="text-xs text-slate-300">
                    Estación asociada:{" "}
                    <strong className="text-slate-100">
                      {selectedStationObj
                        ? `${selectedStationObj.name} — ${selectedStationObj.district}`
                        : "Mi cuenta, sin estación"}
                    </strong>
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={cancelConfirmation}
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#0D1713] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#13201A] disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRequest}
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#34D399] px-5 py-2.5 text-xs font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] disabled:opacity-60"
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

      {(!isAuthenticated || canRequest) && (
        <section aria-label="Comparativa de planes de suscripción">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-100 sm:text-xl">
                Compara los 4 planes comerciales
              </h2>
              <p className="text-sm text-slate-300">
                Precios mensuales y anuales en soles. Solicitar un plan no
                genera un cobro en línea.
              </p>
            </div>
          </div>

          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#1F362C] bg-[#13201A] px-4 py-3 text-xs text-slate-300">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]"
              aria-hidden="true"
            />
            <p>
              Los beneficios marcados como <strong>Próximamente</strong>{" "}
              corresponden a módulos adicionales en despliegue progresivo.
            </p>
          </div>

          {canRequest && !stationsLoadError && !canRequestPaid && (
            <p
              id="paid-plan-station-help"
              className="mb-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
            >
              {hasApprovedStation
                ? "Selecciona un grifo propio y aprobado para solicitar un plan de pago."
                : APPROVED_STATION_REQUIRED_MESSAGE}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {SUBSCRIPTION_PLAN_ORDER.map((planKey) => {
              const plan = SUBSCRIPTION_PLANS[planKey];
              const isCurrentActive =
                isAuthenticated &&
                !hasLoadError &&
                subscriptionsInScope.some(
                  (sub) =>
                    sub.plan === plan.plan &&
                    isSubscriptionCurrentlyActive(sub, referenceNow)
                );

              const isCurrentPending =
                isAuthenticated &&
                !hasLoadError &&
                pendingSubscription?.plan === plan.plan;

              const isBlockedByOtherPending =
                isAuthenticated &&
                !hasLoadError &&
                Boolean(pendingSubscription) &&
                pendingSubscription?.plan !== plan.plan;

              const isPaidBlockedForFree =
                isAuthenticated &&
                !hasLoadError &&
                plan.plan === "GRATUITO" &&
                hasActivePaidInScope;

              const isSelectedForConfirm = confirmingPlan === plan.plan;

              return (
                <article
                  key={plan.plan}
                  className={`relative flex flex-col justify-between rounded-3xl border bg-[#13201A] p-5 transition ${
                    plan.recommended
                      ? "border-[#34D399] ring-1 ring-[#34D399]/30"
                      : "border-[#1F362C] hover:border-emerald-400/40"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      {plan.recommended ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                          <Crown className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
                          Recomendado
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">
                          {plan.isPaid
                            ? "1 mes al aprobar"
                            : plan.durationLabel}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-slate-100">
                        {plan.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {plan.tagline}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#1F362C] bg-[#0D1713] p-3.5">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold tracking-tight tabular-nums whitespace-nowrap text-[#34D399]">
                          {formatPen(plan.pricePen)}
                        </span>
                        <span className="text-xs font-medium text-slate-300">
                          / mes
                        </span>
                      </div>
                      {plan.isPaid ? (
                        <p className="mt-1 text-xs font-semibold text-amber-200 tabular-nums whitespace-nowrap">
                          ({formatPen(plan.annualPricePen)} / año)
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                          {plan.durationLabel}
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Ideal para: {plan.targetAudience}
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                        {plan.benefits.map((benefit) => (
                          <li
                            key={benefit.label}
                            className="flex items-start gap-2"
                          >
                            <Check
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                benefit.availability === "DISPONIBLE"
                                  ? "text-[#34D399]"
                                  : "text-slate-500"
                              }`}
                              aria-hidden="true"
                            />
                            <div className="space-y-0.5">
                              <span>{benefit.label}</span>
                              {benefit.availability === "PROXIMAMENTE" && (
                                <span className="ml-1.5 inline-block rounded-full border border-[#1F362C] bg-[#0D1713] px-1.5 py-0.2 text-[10px] font-semibold text-slate-400">
                                  Próximamente
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-5">
                    {!isAuthenticated ? (
                      <Link
                        href="/login?next=/suscripciones"
                        className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 py-2.5 text-center text-xs font-bold transition ${
                          plan.recommended
                            ? "bg-[#34D399] text-[#062419] hover:bg-[#10B981]"
                            : "border border-[#1F362C] bg-[#0D1713] text-slate-100 hover:border-emerald-400/40"
                        }`}
                      >
                        Ingresar como administrador de grifo
                      </Link>
                    ) : isCurrentActive ? (
                      <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-[#34D399]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Plan vigente
                      </span>
                    ) : isCurrentPending ? (
                      <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Solicitud pendiente
                      </span>
                    ) : isBlockedByOtherPending ? (
                      <span className="inline-flex w-full items-center justify-center rounded-xl border border-[#1F362C] bg-[#0D1713] px-4 py-2.5 text-center text-[11px] font-semibold text-slate-400">
                        Ya hay una solicitud en revisión
                      </span>
                    ) : isPaidBlockedForFree ? (
                      <span className="inline-flex w-full items-center justify-center rounded-xl border border-[#1F362C] bg-[#0D1713] px-4 py-2.5 text-center text-[11px] font-semibold text-slate-400">
                        Ya tienes un plan de pago vigente
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openConfirmation(plan.plan)}
                        disabled={
                          requestBlocked ||
                          isSubmitting ||
                          isSelectedForConfirm ||
                          (plan.isPaid && !canRequestPaid)
                        }
                        aria-describedby={
                          plan.isPaid && !stationsLoadError && !canRequestPaid
                            ? "paid-plan-station-help"
                            : undefined
                        }
                        className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-55 ${
                          plan.recommended
                            ? "bg-[#34D399] text-[#062419] hover:bg-[#10B981]"
                            : "border border-[#1F362C] bg-[#16261F] text-emerald-200 hover:border-emerald-400/40"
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
      )}

      {isAuthenticated &&
        userRole !== "SUPER_ADMIN" &&
        (canRequest || subscriptions.length > 0 || hasLoadError) && (
          <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-5 sm:p-6">
            <div className="flex flex-col gap-1 border-b border-[#1F362C] pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-100">
                  {canRequest
                    ? "Historial de suscripciones"
                    : "Historial anterior"}
                </h2>
                {!canRequest && (
                  <p className="text-xs text-slate-400">Solo consulta.</p>
                )}
              </div>
              <span className="w-fit rounded-full border border-[#1F362C] bg-[#0D1713] px-3 py-1 text-xs font-semibold text-slate-300">
                {hasLoadError
                  ? "Error de consulta"
                  : `${subscriptions.length} ${subscriptions.length === 1 ? "registro" : "registros"}`}
              </span>
            </div>

            {hasLoadError ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    No fue posible cargar tu historial de suscripciones.
                  </p>
                  <p className="mt-0.5 text-xs">{loadError}</p>
                </div>
              </div>
            ) : subscriptions.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#1F362C] bg-[#0D1713] p-6 text-center text-sm text-slate-300">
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
                      className="flex flex-col gap-3 rounded-2xl border border-[#1F362C] bg-[#0D1713] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClasses}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="text-xs font-bold tabular-nums whitespace-nowrap text-[#34D399]">
                            {formatPen(item.price_pen)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-100">
                          {planMeta.name}
                          {item.station ? ` · ${item.station.name}` : ""}
                        </p>
                        <p className="text-xs text-slate-400">
                          {item.status === "PENDIENTE"
                            ? `Solicitud del ${formatSubscriptionDate(item.created_at)}${canRequest ? " · Vigencia de un mes al aprobarse" : ""}`
                            : `Inicio: ${formatSubscriptionDate(item.starts_at)} · Vencimiento: ${formatSubscriptionDate(item.ends_at, item.status)}`}
                        </p>
                      </div>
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
