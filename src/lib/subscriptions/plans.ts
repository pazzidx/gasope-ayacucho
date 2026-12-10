import type {
  SubscriptionPlan,
  SubscriptionRow,
  SubscriptionStatus,
  UserRole,
} from "@/types/database";

export type BenefitAvailability = "DISPONIBLE" | "PROXIMAMENTE";

export interface SubscriptionPlanBenefit {
  label: string;
  availability: BenefitAvailability;
}

export interface SubscriptionPlanDefinition {
  plan: SubscriptionPlan;
  name: string;
  tagline: string;
  /**
   * Precio mensual en Soles (PEN).
   */
  pricePen: number;
  /**
   * Equivalente anual en Soles (PEN).
   */
  annualPricePen: number;
  billingCycleLabel: string;
  durationLabel: string;
  isPaid: boolean;
  recommended: boolean;
  targetAudience: string;
  benefits: readonly SubscriptionPlanBenefit[];
}

export const SUBSCRIPTION_PLAN_ORDER: readonly SubscriptionPlan[] = [
  "GRATUITO",
  "BASICO",
  "PRO",
  "CORPORATIVO",
] as const;

export const APPROVED_STATION_REQUIRED_MESSAGE =
  "Para solicitar un plan de pago, necesitas tener un grifo aprobado";

/**
 * Catálogo centralizado de planes y precios provisionales del MVP.
 * Toda lógica de UI y validación de servidor debe consumir exclusivamente esta fuente
 * para evitar manipulación de precios desde el cliente.
 *
 * Nota de transparencia comercial: las capacidades etiquetadas como "PROXIMAMENTE"
 * corresponden a módulos planificados en historias posteriores (HU-05 a HU-11) y no se
 * presentan como funcionalidades operativas en esta entrega (HU-03).
 */
export const SUBSCRIPTION_PLANS: Record<
  SubscriptionPlan,
  SubscriptionPlanDefinition
> = {
  GRATUITO: {
    plan: "GRATUITO",
    name: "Plan Gratuito",
    tagline: "Empieza a usar tu cuenta de grifo sin costo mensual.",
    pricePen: 0.0,
    annualPricePen: 0.0,
    billingCycleLabel: "por mes",
    durationLabel: "Sin vencimiento",
    isPaid: false,
    recommended: false,
    targetAudience: "Grifos que empiezan en GASOPE",
    benefits: [
      {
        label: "Activa el plan para tu cuenta de grifo y consulta su estado.",
        availability: "DISPONIBLE",
      },
      {
        label: "Vincula el plan a una estación registrada a tu nombre.",
        availability: "DISPONIBLE",
      },
      {
        label: "Presencia en el comparador público tras aprobación RUC.",
        availability: "DISPONIBLE",
      },
    ],
  },
  BASICO: {
    plan: "BASICO",
    name: "Plan Básico",
    tagline: "Operación esencial proyectada para estaciones de servicio individuales.",
    pricePen: 10.0,
    annualPricePen: 120.0,
    billingCycleLabel: "por mes",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: false,
    targetAudience: "Grifos individuales",
    benefits: [
      {
        label: "Solicita el plan para una estación propia y aprobada.",
        availability: "DISPONIBLE",
      },
      {
        label: "Actualiza precios y disponibilidad en vivo de tu estación.",
        availability: "DISPONIBLE",
      },
      {
        label: "Muestra el Sello Grifo Transparente y su código QR en surtidor.",
        availability: "DISPONIBLE",
      },
      {
        label: "Muestra los servicios y medios de pago que ofrece tu grifo.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
  PRO: {
    plan: "PRO",
    name: "Plan Pro",
    tagline: "Mayor visibilidad comercial proyectada y captación en ruta.",
    pricePen: 21.0,
    annualPricePen: 252.0,
    billingCycleLabel: "por mes",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: true,
    targetAudience: "Grifos que buscan atraer más clientes",
    benefits: [
      {
        label: "Consulta el estado de tu solicitud y tu historial.",
        availability: "DISPONIBLE",
      },
      {
        label: "Actualización en tiempo real vía Supabase Realtime.",
        availability: "DISPONIBLE",
      },
      {
        label: "Destaca tu grifo en el comparador de tu distrito.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Publica ofertas flash por tiempo limitado.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
  CORPORATIVO: {
    plan: "CORPORATIVO",
    name: "Plan Corporativo",
    tagline: "Herramientas comerciales para tu estación en Ayacucho.",
    pricePen: 39.0,
    annualPricePen: 468.0,
    billingCycleLabel: "por mes",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: false,
    targetAudience: "Grifos que buscan ampliar su presencia comercial",
    benefits: [
      {
        label: "Solicita el plan para una estación propia aprobada.",
        availability: "DISPONIBLE",
      },
      {
        label: "Gestión multi-estación con Sello Transparente y QR.",
        availability: "DISPONIBLE",
      },
      {
        label: "Visibilidad preferencial en consultas de ruta y comparador.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Atención prioritaria y coordinación directa con administración.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
};

export function getSubscriptionPlanConfig(
  plan: SubscriptionPlan
): SubscriptionPlanDefinition {
  return SUBSCRIPTION_PLANS[plan];
}

export function canRequestSubscriptionPlan(
  role: UserRole | null | undefined
): role is "ADMIN_GRIFO" {
  return role === "ADMIN_GRIFO";
}

export function formatPen(amount: number): string {
  const numericAmount = Number.isFinite(amount) ? amount : 0;
  return `S/ ${numericAmount.toFixed(2)}`;
}

/**
 * Suma meses calendario exactos preservando el fin de mes cuando el mes destino
 * tiene menos días (ej. 31 de enero + 1 mes -> 28/29 de febrero).
 */
export function addExactCalendarMonths(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  const originalDay = result.getUTCDate();

  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);

  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();

  result.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return result;
}

/**
 * Calcula el periodo definitivo de vigencia al aprobar/activar un plan (contrato para HU-12):
 * - GRATUITO: starts_at = approvedAt, ends_at = null.
 * - Pagados (BASICO, PRO, CORPORATIVO): starts_at = approvedAt, ends_at = approvedAt + 1 mes calendario.
 */
export function calculateApprovedSubscriptionPeriod(
  plan: SubscriptionPlan,
  approvedAt: Date = new Date()
): { startsAtIso: string; endsAtIso: string | null } {
  const startsAtIso = approvedAt.toISOString();

  if (plan === "GRATUITO") {
    return {
      startsAtIso,
      endsAtIso: null,
    };
  }

  return {
    startsAtIso,
    endsAtIso: addExactCalendarMonths(approvedAt, 1).toISOString(),
  };
}

export function getInitialSubscriptionStatus(
  plan: SubscriptionPlan
): SubscriptionStatus {
  return plan === "GRATUITO" ? "ACTIVA" : "PENDIENTE";
}

export function isSubscriptionCurrentlyActive(
  subscription: Pick<SubscriptionRow, "status" | "ends_at">,
  now: Date = new Date()
): boolean {
  if (subscription.status !== "ACTIVA") {
    return false;
  }

  if (!subscription.ends_at) {
    return true;
  }

  const endsAtMs = new Date(subscription.ends_at).getTime();
  return Number.isFinite(endsAtMs) && endsAtMs > now.getTime();
}

export interface SubscriptionEligibilityInput {
  existingSubscriptions: readonly Pick<
    SubscriptionRow,
    "plan" | "station_id" | "status" | "ends_at"
  >[];
  targetPlan: SubscriptionPlan;
  stationId: string | null;
  userRole: UserRole;
  now?: Date;
}

export interface SubscriptionEligibilityResult {
  allowed: boolean;
  reason?: string;
  fieldError?: "plan" | "stationId";
}

/**
 * Evalúa reglas de negocio de elegibilidad antes de insertar en public.subscriptions.
 */
export function evaluateSubscriptionEligibility({
  existingSubscriptions,
  targetPlan,
  stationId,
  userRole,
  now = new Date(),
}: SubscriptionEligibilityInput): SubscriptionEligibilityResult {
  if (!canRequestSubscriptionPlan(userRole)) {
    return {
      allowed: false,
      reason:
        "Los planes están disponibles para cuentas de administrador de grifo.",
    };
  }

  const planConfig = getSubscriptionPlanConfig(targetPlan);
  if (planConfig.isPaid && stationId === null) {
    return {
      allowed: false,
      reason: APPROVED_STATION_REQUIRED_MESSAGE,
      fieldError: "stationId",
    };
  }

  const activeSubscriptions = existingSubscriptions.filter((sub) =>
    isSubscriptionCurrentlyActive(sub, now)
  );
  const pendingSubscriptions = existingSubscriptions.filter(
    (sub) => sub.status === "PENDIENTE"
  );

  // 1. Impedir duplicar un plan ACTIVA idéntico para el mismo alcance (cuenta o estación)
  const sameActive = activeSubscriptions.find(
    (sub) => sub.plan === targetPlan && (sub.station_id ?? null) === stationId
  );

  if (sameActive) {
    const expiryInfo = sameActive.ends_at
      ? ` vigente hasta el ${formatSubscriptionDate(sameActive.ends_at, sameActive.status)}`
      : "";
    return {
      allowed: false,
      reason: `Ya cuentas con el ${planConfig.name} activo${expiryInfo}.`,
    };
  }

  // 2. Impedir registrar un GRATUITO ACTIVA en paralelo si ya hay un plan pago vigente en ese alcance
  const activePaidInScope = activeSubscriptions.find(
    (sub) =>
      sub.plan !== "GRATUITO" && (sub.station_id ?? null) === stationId
  );
  if (targetPlan === "GRATUITO" && activePaidInScope) {
    return {
      allowed: false,
      reason:
        "Ya cuentas con un plan de pago activo en este alcance. La cancelación o cambio a Plan Gratuito debe coordinarse con el Super Administrador.",
    };
  }

  // 3. Impedir acumular múltiples solicitudes PENDIENTE en el mismo alcance (cuenta o estación)
  const existingPendingInScope = pendingSubscriptions.find(
    (sub) => (sub.station_id ?? null) === stationId
  );

  if (existingPendingInScope) {
    const pendingConfig = getSubscriptionPlanConfig(existingPendingInScope.plan);
    return {
      allowed: false,
      reason: `Ya tienes una solicitud pendiente (${pendingConfig.name}) para este alcance. Espera la validación del Super Administrador antes de enviar otra.`,
    };
  }

  return { allowed: true };
}

export function getSubscriptionStatusMeta(status: SubscriptionStatus): {
  label: string;
  description: string;
  badgeClasses: string;
} {
  switch (status) {
    case "ACTIVA":
      return {
        label: "Activa",
        description: "Suscripción vigente en la plataforma.",
        badgeClasses: "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]",
      };
    case "PENDIENTE":
      return {
        label: "En revisión",
        description: "En espera de aprobación por el Super Administrador.",
        badgeClasses: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      };
    case "CANCELADA":
      return {
        label: "Cancelada",
        description: "Suscripción cancelada.",
        badgeClasses: "border-rose-500/40 bg-rose-500/15 text-rose-200",
      };
    case "VENCIDA":
    default:
      return {
        label: "Vencida",
        description: "El periodo de vigencia ha finalizado.",
        badgeClasses: "border-slate-500/40 bg-slate-500/15 text-slate-300",
      };
  }
}

export function formatSubscriptionDate(
  isoDate: string | null,
  status?: SubscriptionStatus
): string {
  if (!isoDate) {
    if (status === "PENDIENTE") {
      return "Inicia al aprobarse (1 mes)";
    }
    if (status === "CANCELADA" || status === "VENCIDA") {
      return "No aplica";
    }
    return "Sin vencimiento";
  }

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Fecha no disponible";
  }

  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(parsed);
}
