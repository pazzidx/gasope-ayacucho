"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { fail, formValues, money, numeric, succeed, text } from "@/lib/release-2/forms";
import type { FormResult } from "@/components/stations/ReleaseForm";

async function admin(path: string) {
  await requireRole(["SUPER_ADMIN"], { loginNextPath: path });
  return createClient();
}

export async function reviewStation(_: FormResult, data: FormData) {
  const supabase = await admin("/super-admin/aprobacion-grifos");
  const input = z.object({
    target: z.uuid(), decision: z.enum(["APROBADO", "RECHAZADO", "SUSPENDIDO", "SUSPENDER_SELLO", "REEVALUAR_SELLO"]),
    note: text(0, 300), registry_reference: text(0, 120), identity_source: text(0, 300),
  }).safeParse(formValues(data));
  if (!input.success) return fail("Revisa la decisión y sus datos.");
  const { decision, note, registry_reference, identity_source } = input.data;
  if (decision === "APROBADO" ? registry_reference.length < 3 || identity_source.length < 3 : note.length < 3) {
    return fail(decision === "APROBADO" ? "Indica una fuente y una referencia documental válidas." : "Indica el motivo de la decisión.");
  }
  const { error } = await supabase.rpc("manage_release_2_station", input.data);
  if (error) return fail(error.code === "23505" ? "La referencia oficial ya se usa en otra estación." : "No se pudo guardar la revisión.");
  revalidatePath("/super-admin/aprobacion-grifos");
  return succeed("Decisión guardada.");
}

export async function assignRole(_: FormResult, data: FormData) {
  const supabase = await admin("/super-admin/auditoria");
  const input = z.object({ target: z.uuid(), assigned_role: z.enum(["CONDUCTOR", "ADMIN_GRIFO", "SUPER_ADMIN"]) }).safeParse(formValues(data));
  if (!input.success) return fail("Selecciona un rol válido.");
  const { error } = await supabase.rpc("set_release_2_user_role", input.data);
  if (error) return fail("No se pudo actualizar el rol de esta cuenta.");
  revalidatePath("/super-admin/auditoria");
  return succeed("Rol actualizado.");
}

export async function resolveReport(_: FormResult, data: FormData) {
  const supabase = await admin("/super-admin/auditoria");
  const input = z.object({ target: z.uuid(), resolution_note: text(3, 300), type: z.literal("station").optional() }).safeParse(formValues(data));
  if (!input.success) return fail("Describe cómo se resolvió la discrepancia.");
  const { type, ...report } = input.data;
  const { error } = type ? await supabase.rpc("resolve_release_2_station_report", report)
    : await supabase.rpc("resolve_release_2_report", report);
  if (error) return fail("No se pudo resolver el reporte. Es posible que ya esté cerrado.");
  revalidatePath("/super-admin/auditoria");
  return succeed("Reporte resuelto.");
}

export async function saveReleaseSettings(_: FormResult, data: FormData) {
  const supabase = await admin("/super-admin/release-2");
  const integer = (min: number, max: number) => numeric(min, max).pipe(z.int());
  const input = z.object({
    max_price_age_hours: integer(1, 720), confirmation_age_hours: integer(6, 720),
    min_confirmers: integer(1, 100), max_open_reports: integer(0, 100), weekly_ad_price: money,
    require_verified_identity: z.literal("on").optional().transform(value => value === "on"),
  }).safeParse(formValues(data));
  if (!input.success) return fail("Revisa los rangos de los criterios y de la tarifa.");
  const { data: saved, error } = await supabase.from("release_2_settings").update(input.data)
    .eq("singleton", true).select("singleton").maybeSingle();
  if (error || !saved) return fail("No se pudo actualizar la configuración.");
  revalidatePath("/super-admin/release-2");
  revalidatePath("/publicidad");
  return succeed("Configuración guardada.");
}

export async function manageSubscription(_: FormResult, data: FormData) {
  const supabase = await admin("/super-admin/release-2");
  const input = z.object({ target: z.uuid(), decision: z.enum(["ACTIVAR", "RENOVAR", "CANCELAR"]) }).safeParse(formValues(data));
  if (!input.success) return fail("Selecciona una decisión válida.");
  const { error } = await supabase.rpc("manage_release_2_subscription", input.data);
  if (error) return fail(error.code === "23505" ? "Ya hay una suscripción vigente de ese plan para el mismo alcance."
    : "No se pudo aplicar la decisión. Verifica la elegibilidad y el estado actual.");
  revalidatePath("/super-admin/release-2");
  revalidatePath("/suscripciones");
  return succeed("Suscripción actualizada.");
}
