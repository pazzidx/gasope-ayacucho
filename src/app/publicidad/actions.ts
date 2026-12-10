"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedSession, requireRole } from "@/lib/auth/rbac";
import { adCategories } from "@/lib/release-2/public-data";
import { districtField, fail, formValues, latitude, longitude, optional, phone, succeed, text } from "@/lib/release-2/forms";
import { createClient } from "@/lib/supabase/server";
import type { FormResult } from "@/components/stations/ReleaseForm";

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .transform(value => `${value}:00-05:00`).refine(value => Number.isFinite(Date.parse(value)));
const form = z.object({
  target: z.uuid().optional(), ad_name: text(3, 120), ad_category: z.enum(adCategoriesList()),
  ad_description: optional(500), ad_address: text(5, 250), ad_district: districtField, ad_lat: latitude,
  ad_lng: longitude, ad_phone: phone,
  ad_whatsapp: z.string().trim().regex(/^([1-9]\d{6,14})?$/).transform(value => value || null),
  ad_hours: optional(160), ad_promotion: optional(240), ad_starts: localDate, ad_ends: localDate,
}).refine(values => Date.parse(values.ad_ends) > Math.max(Date.now(), Date.parse(values.ad_starts)));

function adCategoriesList() {
  return Object.keys(adCategories) as (keyof typeof adCategories)[];
}

export async function submitAd(_: FormResult, data: FormData) {
  await requireAuthenticatedSession("/publicidad");
  const parsed = form.safeParse(formValues(data));
  if (!parsed.success) return fail("Revisa los datos del comercio, sus coordenadas y una vigencia con fecha de fin futura.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_release_2_ad", parsed.data);
  if (error) return fail(error.code === "54000" ? "Alcanzaste el límite de solicitudes pendientes o recientes." : "No se pudo enviar el anuncio. Revisa los datos y el acceso.");
  revalidatePath("/publicidad");
  revalidatePath("/super-admin/publicidad");
  return succeed("Solicitud guardada. La publicación requiere aprobación manual.");
}

export async function reviewAd(_: FormResult, data: FormData) {
  await requireRole(["SUPER_ADMIN"], { loginNextPath: "/super-admin/publicidad" });
  const parsed = z.object({ target: z.uuid(), decision: z.enum(["APROBADO", "RECHAZADO", "SUSPENDIDO"]), notes: text(3, 300) })
    .safeParse(formValues(data));
  if (!parsed.success) return fail("Elige una decisión e indica el motivo o la referencia de revisión.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_release_2_ad", parsed.data);
  if (error) return fail(error.code === "P0002" ? "El anuncio no existe o su vigencia es inválida o terminó." : "No se pudo guardar la revisión.");
  revalidatePath("/super-admin/publicidad");
  revalidatePath("/publicidad");
  return succeed("Decisión guardada.");
}
