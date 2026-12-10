"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { canAccessAdminGrifo } from "@/lib/auth/rbac";
import {
  ownerStationEditSchema,
  upsertFuelPriceSchema,
} from "@/lib/validations/rbac";
import type { FuelPriceRow } from "@/types/database";

export interface UpdateOwnerStationResult {
  success: boolean;
  message: string;
  fieldErrors?: Partial<
    Record<"stationId" | "name" | "brand" | "address" | "district" | "phone", string>
  >;
}

export interface UpsertFuelPriceResult {
  success: boolean;
  message: string;
  updatedPrice?: FuelPriceRow;
}

export async function updateOwnerStationAction(input: {
  stationId: string;
  name: string;
  brand: string;
  address: string;
  district: string;
  phone: string;
}): Promise<UpdateOwnerStationResult> {
  const session = await getAuthenticatedSession();

  if (!session) {
    return {
      success: false,
      message: "Debes iniciar sesión con un correo verificado para editar tu estación.",
    };
  }

  if (!canAccessAdminGrifo(session.role)) {
    return {
      success: false,
      message: "No tienes permisos de Administrador de Grifo para esta acción.",
    };
  }

  const parsed = ownerStationEditSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: UpdateOwnerStationResult["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        field === "stationId" ||
        field === "name" ||
        field === "brand" ||
        field === "address" ||
        field === "district" ||
        field === "phone"
      ) {
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
    }
    return {
      success: false,
      message: "Verifica los datos ingresados antes de guardar.",
      fieldErrors,
    };
  }

  const supabase = await createClient();

  let query = supabase
    .from("gas_stations")
    .update({
      name: parsed.data.name,
      brand: parsed.data.brand,
      address: parsed.data.address,
      district: parsed.data.district,
      phone: parsed.data.phone,
    })
    .eq("id", parsed.data.stationId);

  if (session.role !== "SUPER_ADMIN") {
    query = query.eq("owner_id", session.userId);
  }

  const { data: updatedStation, error } = await query
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      success: false,
      message: "No se pudo actualizar la estación. Inténtalo nuevamente.",
    };
  }

  if (!updatedStation) {
    return {
      success: false,
      message:
        "No tienes autorización para modificar esta estación o no te pertenece.",
    };
  }

  revalidatePath("/admin-grifo");
  revalidatePath("/perfil");
  revalidatePath("/precios");

  return {
    success: true,
    message: "Información de la estación actualizada correctamente.",
  };
}

export async function upsertFuelPriceAction(input: {
  stationId: string;
  fuelType: string;
  price: number | string;
  inStock: boolean;
}): Promise<UpsertFuelPriceResult> {
  const session = await getAuthenticatedSession();

  if (!session) {
    return {
      success: false,
      message:
        "Debes iniciar sesión con un correo verificado para actualizar precios.",
    };
  }

  if (!canAccessAdminGrifo(session.role)) {
    return {
      success: false,
      message: "No tienes permisos de Administrador de Grifo para esta acción.",
    };
  }

  const parsed = upsertFuelPriceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa el precio y el combustible seleccionado.",
    };
  }

  const supabase = await createClient();

  const { data: ownedStation, error: stationError } = await supabase
    .from("gas_stations")
    .select("id, owner_id")
    .eq("id", parsed.data.stationId)
    .maybeSingle();

  if (stationError || !ownedStation) {
    return {
      success: false,
      message: "No se encontró la estación seleccionada.",
    };
  }

  if (
    session.role !== "SUPER_ADMIN" &&
    ownedStation.owner_id !== session.userId
  ) {
    return {
      success: false,
      message: "No tienes autorización para actualizar precios en esta estación.",
    };
  }

  const roundedPrice = Number(parsed.data.price.toFixed(2));
  const nowIso = new Date().toISOString();

  const { data: upserted, error: upsertError } = await supabase
    .from("fuel_prices")
    .upsert(
      {
        station_id: parsed.data.stationId,
        fuel_type: parsed.data.fuelType,
        price: roundedPrice,
        in_stock: parsed.data.inStock,
        updated_by: session.userId,
        updated_at: nowIso,
      },
      { onConflict: "station_id,fuel_type" }
    )
    .select("*")
    .single();

  if (upsertError || !upserted) {
    return {
      success: false,
      message: "No pudimos guardar el precio en este momento. Intenta nuevamente.",
    };
  }

  revalidatePath("/admin-grifo");
  revalidatePath("/perfil");
  revalidatePath("/precios");

  return {
    success: true,
    message: `Precio de ${parsed.data.fuelType} actualizado a S/ ${roundedPrice.toFixed(2)}.`,
    updatedPrice: {
      ...upserted,
      price: Number(upserted.price),
    },
  };
}
