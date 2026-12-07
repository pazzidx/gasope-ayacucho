"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { canAccessAdminGrifo } from "@/lib/auth/rbac";
import { ownerStationEditSchema } from "@/lib/validations/rbac";

export interface UpdateOwnerStationResult {
  success: boolean;
  message: string;
  fieldErrors?: Partial<
    Record<"stationId" | "name" | "brand" | "address" | "district" | "phone", string>
  >;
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
      message: "Debes iniciar sesión para editar tu estación.",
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

  // Respaldado por RLS (owner_id = auth.uid()) y filtrado explícito en servidor
  const { data: updatedStation, error } = await supabase
    .from("gas_stations")
    .update({
      name: parsed.data.name,
      brand: parsed.data.brand,
      address: parsed.data.address,
      district: parsed.data.district,
      phone: parsed.data.phone,
    })
    .eq("id", parsed.data.stationId)
    .eq("owner_id", session.userId)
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

  return {
    success: true,
    message: "Información de la estación actualizada correctamente.",
  };
}
