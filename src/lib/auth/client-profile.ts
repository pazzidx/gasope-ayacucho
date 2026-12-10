import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database, RegisterableRole, UserRole } from "@/types/database";
import { sanitizeRegisterableRole } from "@/lib/auth/roles";

export async function ensureClientProfile(
  supabase: SupabaseClient<Database>,
  user: User,
  preferredRole?: RegisterableRole,
  preferredFullName?: string
): Promise<UserRole> {
  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const fallbackRole = sanitizeRegisterableRole(
    preferredRole ?? metadata?.role
  );
  const fullName =
    preferredFullName?.trim() ||
    (typeof metadata?.full_name === "string" && metadata.full_name.trim()) ||
    (typeof metadata?.name === "string" && metadata.name.trim()) ||
    null;

  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!existingProfile) {
    const { data: insertedProfile } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        email: user.email ?? "",
        full_name: fullName,
        role: fallbackRole,
      })
      .select("role")
      .maybeSingle();

    return insertedProfile?.role ?? fallbackRole;
  }

  let effectiveRole: UserRole = existingProfile.role;

  if (
    preferredRole === "ADMIN_GRIFO" &&
    existingProfile.role === "CONDUCTOR"
  ) {
    const { data: promotedRole } = await supabase.rpc(
      "set_initial_registration_role",
      { requested_role: "ADMIN_GRIFO" }
    );
    if (promotedRole) {
      effectiveRole = sanitizeRegisterableRole(promotedRole);
    }
  }

  return effectiveRole;
}
