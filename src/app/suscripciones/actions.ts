"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSubscriptionSession } from "@/lib/subscriptions/session";
import {
  logSupabaseSubscriptionError,
  mapSubscriptionDatabaseError,
} from "@/lib/subscriptions/errors";
import {
  APPROVED_STATION_REQUIRED_MESSAGE,
  canRequestSubscriptionPlan,
  evaluateSubscriptionEligibility,
  getInitialSubscriptionStatus,
  getSubscriptionPlanConfig,
} from "@/lib/subscriptions/plans";
import { createSubscriptionRequestSchema } from "@/lib/validations/subscriptions";
import type { SubscriptionRow } from "@/types/database";

export interface RequestSubscriptionResult {
  success: boolean;
  message: string;
  fieldErrors?: Partial<Record<"plan" | "stationId", string>>;
  subscription?: SubscriptionRow;
}

export async function requestSubscriptionPlanAction(input: {
  plan: string;
  stationId?: string | null;
}): Promise<RequestSubscriptionResult> {
  const session = await getSubscriptionSession();

  if (!session) {
    return {
      success: false,
      message:
        "Debes iniciar sesión para seleccionar o solicitar un plan de suscripción.",
    };
  }

  if (!session.role) {
    return {
      success: false,
      message: "No pudimos verificar el rol de tu cuenta. Intenta recargar la página.",
    };
  }

  if (!canRequestSubscriptionPlan(session.role)) {
    return {
      success: false,
      message: "Los planes están disponibles para cuentas de administrador de grifo.",
    };
  }

  const parsed = createSubscriptionRequestSchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors: RequestSubscriptionResult["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "plan" || field === "stationId") {
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
    }

    return {
      success: false,
      message: fieldErrors.stationId ?? "Verifica los datos seleccionados antes de enviar la solicitud.",
      fieldErrors,
    };
  }

  const { plan, stationId } = parsed.data;
  const planConfig = getSubscriptionPlanConfig(plan);
  const supabase = await createClient();

  if (stationId !== null) {
    const { data: ownedStation, error: stationError } = await supabase
      .from("gas_stations")
      .select("status")
      .eq("id", stationId)
      .eq("owner_id", session.userId)
      .maybeSingle();

    if (stationError) {
      logSupabaseSubscriptionError("requestSubscriptionPlanAction.station", stationError);
      return {
        success: false,
        message: mapSubscriptionDatabaseError("stations", stationError),
      };
    }

    if (planConfig.isPaid && ownedStation?.status !== "APROBADO") {
      return {
        success: false,
        message: APPROVED_STATION_REQUIRED_MESSAGE,
        fieldErrors: { stationId: APPROVED_STATION_REQUIRED_MESSAGE },
      };
    }

    if (!ownedStation) {
      return {
        success: false,
        message:
          "La estación seleccionada no existe o no pertenece a tu cuenta.",
        fieldErrors: {
          stationId: "Selecciona una estación registrada a tu nombre.",
        },
      };
    }
  }

  const { data: existingSubscriptions, error: existingError } = await supabase
    .from("subscriptions")
    .select("plan, station_id, status, ends_at")
    .eq("user_id", session.userId)
    .in("status", ["ACTIVA", "PENDIENTE"])
    .order("created_at", { ascending: false });

  if (existingError) {
    logSupabaseSubscriptionError("requestSubscriptionPlanAction.existing", existingError);
    return {
      success: false,
      message: mapSubscriptionDatabaseError("verify", existingError),
    };
  }

  const now = new Date();
  const eligibility = evaluateSubscriptionEligibility({
    existingSubscriptions: existingSubscriptions ?? [],
    targetPlan: plan,
    stationId,
    userRole: session.role,
    now,
  });

  if (!eligibility.allowed) {
    return {
      success: false,
      message:
        eligibility.reason ??
        "No es posible registrar esta solicitud en el estado actual.",
      fieldErrors: eligibility.fieldError
        ? { [eligibility.fieldError]: eligibility.reason }
        : undefined,
    };
  }

  const initialStatus = getInitialSubscriptionStatus(plan);

  const { data: insertedSubscription, error: insertError } = await supabase
    .from("subscriptions")
    .insert({
      user_id: session.userId,
      station_id: stationId,
      plan,
      price_pen: planConfig.pricePen,
      status: initialStatus,
    })
    .select("*")
    .single();

  if (insertError || !insertedSubscription) {
    logSupabaseSubscriptionError("requestSubscriptionPlanAction.insert", insertError);
    return {
      success: false,
      message: mapSubscriptionDatabaseError("insert", insertError),
    };
  }

  revalidatePath("/suscripciones");
  revalidatePath("/admin-grifo");
  revalidatePath("/perfil");

  const successMessage =
    initialStatus === "ACTIVA"
      ? `${planConfig.name} activado correctamente en tu cuenta.`
      : `Registramos tu solicitud para el ${planConfig.name}. El mes de vigencia empieza cuando la apruebe el equipo.`;

  return {
    success: true,
    message: successMessage,
    subscription: {
      ...insertedSubscription,
      price_pen: Number(insertedSubscription.price_pen),
    },
  };
}
