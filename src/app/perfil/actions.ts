"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { updateProfileSchema } from "@/lib/validations/rbac";
import type { HuamangaDistrict } from "@/types/database";

export interface UpdateProfileResult {
  success: boolean;
  message: string;
  fieldErrors?: Partial<Record<"fullName" | "preferredDistrict", string>>;
}

export async function updateProfileAction(input: {
  fullName: string;
  preferredDistrict: string;
}): Promise<UpdateProfileResult> {
  const session = await getAuthenticatedSession();

  if (!session) {
    return {
      success: false,
      message: "Tu sesión expiró. Inicia sesión nuevamente para guardar cambios.",
    };
  }

  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: UpdateProfileResult["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "fullName" || field === "preferredDistrict") {
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
    }
    return {
      success: false,
      message: "Revisa los campos del formulario antes de guardar.",
      fieldErrors,
    };
  }

  const supabase = await createClient();
  const preferredDistrict: HuamangaDistrict | null =
    parsed.data.preferredDistrict;

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      preferred_district: preferredDistrict,
    })
    .eq("id", session.userId)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    return {
      success: false,
      message:
        "No pudimos actualizar tu perfil en este momento. Inténtalo nuevamente.",
    };
  }

  revalidatePath("/perfil");
  revalidatePath("/");

  return {
    success: true,
    message: "Tus datos de perfil se actualizaron correctamente.",
  };
}
