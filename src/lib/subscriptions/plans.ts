import type { SubscriptionPlan, SubscriptionRow, SubscriptionStatus } from "@/types/database";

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
  benefits: readonly string[];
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
 */
export const SUBSCRIPTION_PLANS: Record<SubscriptionPlan, SubscriptionPlanDefinition> = {
  GRATUITO: {
    plan: "GRATUITO",
    name: "Plan Gratuito",
    tagline: "Acceso esencial para conductores y registro inicial de estación.",
    pricePen: 0.0,
    billingCycleLabel: "Sin costo mensual",
    durationLabel: "Sin vencimiento",
    isPaid: false,
    recommended: false,
    targetAudience: "Conductores y grifos en evaluación",
    benefits: [
      "Consulta de precios en tiempo real en los 5 distritos de Huamanga.",
      "Acceso al comparador, mapa interactivo y calculadora de ahorro.",
      "Confirmación comunitaria de precios en surtidor.",
      "Alta inicial de estación para validación por RUC.",
    ],
  },
  BASICO: {
    plan: "BASICO",
    name: "Plan Básico",
    tagline: "Visibilidad operativa para estaciones de servicio independientes.",
    pricePen: 10.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario",
    isPaid: true,
    recommended: false,
    targetAudience: "Grifos individuales",
    benefits: [
      "Todo lo incluido en el Plan Gratuito.",
      "Actualización en vivo de precios y stock para 1 estación aprobada.",
      "Gestión de servicios del grifo (Yape/Plin, minimarket, aire, lavado).",
      "Elegibilidad para Sello Grifo Transparente y código QR en surtidor.",
    ],
  },
  PRO: {
    plan: "PRO",
    name: "Plan Pro",
    tagline: "Mayor visibilidad comercial y captación de conductores en ruta.",
    pricePen: 21.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario",
    isPaid: true,
    recommended: true,
    targetAudience: "Estaciones de alta rotación y usuarios avanzados",
    benefits: [
      "Todo lo incluido en el Plan Básico.",
      "Posicionamiento destacado en comparador por distrito de Huamanga.",
      "Publicación prioritaria de Ofertas Flash con vigencia temporal.",
      "Resumen de confirmaciones comunitarias e historial de precios.",
    ],
  },
  CORPORATIVO: {
    plan: "CORPORATIVO",
    name: "Plan Corporativo",
    tagline: "Gestión integral para cadenas y múltiples estaciones en Ayacucho.",
    pricePen: 39.0,
    billingCycleLabel: "por mes (provisional MVP)",
    durationLabel: "1 mes calendario",
    isPaid: true,
    recommended: false,
    targetAudience: "Redes y grupos empresariales de grifos",
    benefits: [
      "Todo lo incluido en el Plan Pro.",
      "Cobertura multiestación en los 5 distritos metropolitanos.",
      "Visibilidad preferencial en consultas de ruta y comparador en vivo.",
      "Soporte prioritario y coordinación directa con administración.",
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

export function calculateSubscriptionPeriod(
  plan: SubscriptionPlan,
  startsAt: Date = new Date()
): { startsAtIso: string; endsAtIso: string | null } {
  const startsAtIso = startsAt.toISOString();

  if (plan === "GRATUITO") {
    return {
      startsAtIso,
      endsAtIso: null,
    };
  }

  const endsAt = addExactCalendarMonths(startsAt, 1);
  return {
    startsAtIso,
    endsAtIso: endsAt.toISOString(),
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
        description: "En espera de validación por el Super Administrador.",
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

export function formatSubscriptionDate(isoDate: string | null): string {
  if (!isoDate) {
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
