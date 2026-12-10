"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { FUELS } from "@/lib/fuel-prices/comparator";
import { districtField, fail, formValues, latitude, longitude, money, optional, phone, succeed, text } from "@/lib/release-2/forms";
import { hoursSchema, week } from "@/lib/release-2/public-data";
import type { FormResult } from "@/components/stations/ReleaseForm";

const stationInfo = z.object({ ruc: z.string().regex(/^\d{11}$/), name: text(3, 120), brand: optional(80),
  address: text(5, 250), district: districtField, phone, latitude, longitude });
const stationCoordinates = z.object({ id: z.uuid(), latitude, longitude });
const stationPrice = z.object({ id: z.uuid(), fuel: z.enum(FUELS), price: money, stock: z.literal("on").optional() });

export async function registerStation(_: FormResult, data: FormData) {
  const session = await requireRole(["ADMIN_GRIFO"], { loginNextPath: "/admin-grifo/gestion" });
  const parsed = stationInfo.safeParse(formValues(data));
  if (!parsed.success) return fail("Revisa el RUC, los datos comerciales y las coordenadas de Huamanga.");
  const supabase = await createClient();
  const { error } = await supabase.from("gas_stations").insert({ ...parsed.data, owner_id: session.userId });
  if (error) return fail(error.code === "23505" ? "Ya existe un registro con esa identidad comercial." : "No se pudo registrar la estación.");
  revalidatePath("/admin-grifo");
  return succeed("Solicitud de estación enviada a revisión.");
}

export async function saveStationCoordinates(_: FormResult, data: FormData) {
  const session = await requireRole(["ADMIN_GRIFO", "SUPER_ADMIN"], { loginNextPath: "/admin-grifo/gestion" });
  const parsed = stationCoordinates.safeParse(formValues(data));
  if (!parsed.success) return fail("Revisa las coordenadas de la estación.");
  const { id, ...point } = parsed.data;
  const supabase = await createClient();
  const { data: station, error } = await supabase.from("gas_stations").update(point).eq("id", id)
    .eq("owner_id", session.userId).select("id").maybeSingle();
  if (error || !station) return fail("No se pudo actualizar la ubicación de tu estación.");
  revalidatePath("/admin-grifo");
  return succeed("Ubicación guardada. Si cambió, la estación aprobada vuelve a revisión.");
}

export async function saveStationFuel(_: FormResult, data: FormData) {
  await requireRole(["ADMIN_GRIFO", "SUPER_ADMIN"], { loginNextPath: "/admin-grifo/gestion" });
  const parsed = stationPrice.safeParse(formValues(data));
  if (!parsed.success) return fail("Ingresa un precio con hasta dos decimales y elige el combustible.");
  const supabase = await createClient();
  const { id, fuel, price, stock } = parsed.data;
  const { error } = await supabase.from("fuel_prices").upsert({
    station_id: id, fuel_type: fuel, price, in_stock: stock === "on",
  }, { onConflict: "station_id,fuel_type" });
  if (error) return fail("No se pudo guardar el precio para esta estación.");
  revalidatePath("/admin-grifo/gestion");
  return succeed("Precio y disponibilidad guardados.");
}

export async function saveStationServices(_: FormResult, data: FormData) {
  const session = await requireRole(["ADMIN_GRIFO", "SUPER_ADMIN"], { loginNextPath: "/admin-grifo/gestion" });
  const fields = formValues(data);
  const list = text(0, 800).transform(value => Array.from(new Set(value.split(",").map(item => item.trim()).filter(Boolean))))
    .pipe(z.array(text(1, 60)).max(15));
  const parsed = z.object({ id: z.uuid(), services: list, payments: list }).safeParse(fields);
  const hours = hoursSchema.safeParse(Object.fromEntries(week.flatMap<[string, unknown]>(day => {
    const open = fields[`${day}-open`];
    const close = fields[`${day}-close`];
    return fields[`${day}-closed`] ? [[day, "closed"]] : open || close ? [[day, { open, close }]] : [];
  })));
  if (!parsed.success || !hours.success) return fail("Completa ambos horarios de cada día abierto y revisa las listas de servicios y pagos.");
  const { id, services, payments } = parsed.data;
  const supabase = await createClient();
  const { data: station, error } = await supabase.from("gas_stations").update({
    services, payment_methods: payments, hours: hours.data,
  }).eq("id", id).eq("owner_id", session.userId).select("id").maybeSingle();
  if (error || !station) return fail("No se pudieron guardar los servicios de tu estación.");
  revalidatePath("/admin-grifo/gestion");
  return succeed("Horarios, servicios y métodos de pago guardados.");
}
