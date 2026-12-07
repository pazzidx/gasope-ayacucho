"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import {
  buildInitialSubscriptionPeriod,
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
  const session = await getAuthenticatedSession();

  if (!session) {
    return {
      success: false,
      message:
        "Debes iniciar sesión para seleccionar o solicitar un plan de suscripción.",
    };
  }

  const parsed = createSubscriptionRequestSchema.safeParse({
    plan: input.plan,
    stationId: input.stationId ?? null,
  });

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
      message: "Verifica los datos seleccionados antes de enviar la solicitud.",
      fieldErrors,
    };
  }

  const { plan, stationId } = parsed.data;
  const planConfig = getSubscriptionPlanConfig(plan);
  const supabase = await createClient();

  if (stationId !== null) {
    if (session.role !== "ADMIN_GRIFO") {
      return {
        success: false,
        message:
          "Solo los usuarios con rol Administrador de Grifo pueden vincular una estación propia.",
        fieldErrors: {
          stationId: "Tu cuenta no tiene permisos para vincular estaciones.",
        },
      };
    }

    const { data: ownedStation, error: stationError } = await supabase
      .from("gas_stations")
      .select("id")
      .eq("id", stationId)
      .eq("owner_id", session.userId)
      .maybeSingle();

    if (stationError) {
      return {
        success: false,
        message:
          "No pudimos validar la propiedad de la estación. Inténtalo nuevamente.",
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
    return {
      success: false,
      message:
        "No pudimos verificar el estado actual de tus suscripciones. Inténtalo nuevamente.",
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

  const { startsAtIso, endsAtIso } = buildInitialSubscriptionPeriod(plan, now);
  const initialStatus = getInitialSubscriptionStatus(plan);

  const { data: insertedSubscription, error: insertError } = await supabase
    .from("subscriptions")
    .insert({
      user_id: session.userId,
      station_id: stationId,
      plan,
      price_pen: planConfig.pricePen,
      status: initialStatus,
      starts_at: startsAtIso,
      ends_at: endsAtIso,
    })
    .select("*")
    .single();

  if (insertError || !insertedSubscription) {
    return {
      success: false,
      message:
        "No se pudo registrar la solicitud de suscripción. Inténtalo nuevamente.",
    };
  }

  revalidatePath("/suscripciones");
  revalidatePath("/admin-grifo");
  revalidatePath("/perfil");

  const successMessage =
    initialStatus === "ACTIVA"
      ? `${planConfig.name} activado correctamente en tu cuenta.`
      : `Solicitud para el ${planConfig.name} registrada como PENDIENTE. Su vigencia de 1 mes iniciará cuando el Super Administrador la apruebe.`;

  return {
    success: true,
    message: successMessage,
    subscription: {
      ...insertedSubscription,
      price_pen: Number(insertedSubscription.price_pen),
    },
  };
}
