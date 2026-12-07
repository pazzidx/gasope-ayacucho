import { z } from "zod";
import {
  APPROVED_STATION_REQUIRED_MESSAGE,
  SUBSCRIPTION_PLAN_ORDER,
  getSubscriptionPlanConfig,
} from "@/lib/subscriptions/plans";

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

export const createSubscriptionRequestSchema = z.strictObject({
  plan: subscriptionPlanSchema,
  stationId: z
    .union([
      z.string().uuid("El identificador de la estación no es válido."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((value) => (value ? value : null)),
}).refine(
  ({ plan, stationId }) => !getSubscriptionPlanConfig(plan).isPaid || stationId !== null,
  { path: ["stationId"], message: APPROVED_STATION_REQUIRED_MESSAGE }
);

export type CreateSubscriptionRequestValues = z.infer<
  typeof createSubscriptionRequestSchema
>;
