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
   * Precio mensual provisional para el MVP en Soles (PEN).
   * Pendiente de validación comercial final por el equipo.
   */
  pricePen: number;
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
    tagline: "Registro inicial en la plataforma y consulta de tu suscripción vigente.",
    pricePen: 0.0,
    billingCycleLabel: "Sin costo mensual",
    durationLabel: "Sin vencimiento",
    isPaid: false,
    recommended: false,
    targetAudience: "Conductores y grifos en evaluación",
    benefits: [
      {
        label: "Cuenta multirol verificada y gestión básica de perfil en Huamanga.",
        availability: "DISPONIBLE",
      },
      {
        label: "Consulta de precios en tiempo real, mapa OSRM y calculadora de ahorro.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Confirmación comunitaria de precios en surtidor (regla anti-spam 6h).",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Registro inicial de estación para validación RUC por administración.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
  BASICO: {
    plan: "BASICO",
    name: "Plan Básico",
    tagline: "Operación esencial proyectada para estaciones de servicio individuales.",
    pricePen: 10.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: false,
    targetAudience: "Grifos individuales",
    benefits: [
      {
        label: "Vinculación de solicitud comercial a una estación propia del titular.",
        availability: "DISPONIBLE",
      },
      {
        label: "Actualización en vivo de precios y stock para 1 estación aprobada.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Gestión de servicios del grifo (Yape/Plin, minimarket, aire, lavado).",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Elegibilidad para Sello Grifo Transparente y cartel QR en surtidor.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
  PRO: {
    plan: "PRO",
    name: "Plan Pro",
    tagline: "Mayor visibilidad comercial proyectada y captación en ruta.",
    pricePen: 21.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: true,
    targetAudience: "Estaciones de alta rotación y usuarios avanzados",
    benefits: [
      {
        label: "Todo lo incluido en el Plan Básico y prioridad de revisión comercial.",
        availability: "DISPONIBLE",
      },
      {
        label: "Posicionamiento destacado en comparador por distrito de Huamanga.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Publicación prioritaria de Ofertas Flash con vigencia temporal.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Resumen de confirmaciones comunitarias e historial de tarifas.",
        availability: "PROXIMAMENTE",
      },
    ],
  },
  CORPORATIVO: {
    plan: "CORPORATIVO",
    name: "Plan Corporativo",
    tagline: "Cobertura multiestación proyectada para cadenas en Ayacucho.",
    pricePen: 39.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario desde aprobación",
    isPaid: true,
    recommended: false,
    targetAudience: "Redes y grupos empresariales de grifos",
    benefits: [
      {
        label: "Gestión de suscripciones vinculadas a múltiples estaciones propias.",
        availability: "DISPONIBLE",
      },
      {
        label: "Cobertura multiestación en los 5 distritos metropolitanos.",
        availability: "PROXIMAMENTE",
      },
      {
        label: "Visibilidad preferencial en consultas de ruta y comparador en vivo.",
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
 * Calcula las fechas iniciales al registrar una suscripción en HU-03:
 * - GRATUITO inicia como ACTIVA con ends_at = null (sin vencimiento).
 * - Planes pagados inician como PENDIENTE con ends_at = null; su vigencia definitiva
 *   de 1 mes calendario comenzará únicamente cuando SUPER_ADMIN apruebe la solicitud en HU-12.
 */
export function buildInitialSubscriptionPeriod(
  _plan: SubscriptionPlan,
  requestedAt: Date = new Date()
): { startsAtIso: string; endsAtIso: string | null } {
  return {
    startsAtIso: requestedAt.toISOString(),
    endsAtIso: null,
  };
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
  if (stationId !== null && userRole !== "ADMIN_GRIFO") {
    return {
      allowed: false,
      fieldError: "stationId",
      reason:
        "Solo los usuarios con rol Administrador de Grifo pueden vincular una estación propia.",
    };
  }

  const planConfig = getSubscriptionPlanConfig(targetPlan);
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
        label: "ACTIVA",
        description: "Suscripción vigente en la plataforma.",
        badgeClasses: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "PENDIENTE":
      return {
        label: "PENDIENTE",
        description: "En espera de aprobación por el Super Administrador.",
        badgeClasses: "border-amber-200 bg-amber-50 text-amber-900",
      };
    case "CANCELADA":
      return {
        label: "CANCELADA",
        description: "Suscripción cancelada.",
        badgeClasses: "border-rose-200 bg-rose-50 text-rose-800",
      };
    case "VENCIDA":
    default:
      return {
        label: "VENCIDA",
        description: "El periodo de vigencia ha finalizado.",
        badgeClasses: "border-slate-300 bg-slate-100 text-slate-700",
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
