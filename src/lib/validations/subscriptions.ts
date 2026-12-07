import { z } from "zod";
import { SUBSCRIPTION_PLAN_ORDER } from "@/lib/subscriptions/plans";

export const subscriptionPlanSchema = z.enum(
  SUBSCRIPTION_PLAN_ORDER as [
    "GRATUITO",
    "BASICO",
    "PRO",
    "CORPORATIVO",
  ],
  {
    message:
      "Selecciona un plan válido (GRATUITO, BASICO, PRO o CORPORATIVO).",
  }
);

export const createSubscriptionRequestSchema = z.object({
  plan: subscriptionPlanSchema,
  stationId: z
    .union([
      z.string().uuid("El identificador de la estación no es válido."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((value) => (value ? value : null)),
});

export type CreateSubscriptionRequestValues = z.infer<
  typeof createSubscriptionRequestSchema
>;
