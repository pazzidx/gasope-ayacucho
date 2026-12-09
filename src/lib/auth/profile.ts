import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database, ProfileRow, RegisterableRole } from "@/types/database";
import { sanitizeRegisterableRole } from "@/lib/auth/roles";

const RECENT_SIGNUP_WINDOW_MS = 10 * 60 * 1000;

interface SyncProfileOptions {
  preferredRole?: string | null;
  isRegistrationFlow?: boolean;
  nowMs?: number;
}

function extractFullName(user: User): string | null {
  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const candidate =
      (typeof metadata?.full_name === "string" && metadata.full_name.trim()) ||
      (typeof metadata?.name === "string" && metadata.name.trim()) ||
      null;
  return candidate;
}

function extractAvatarUrl(user: User): string | null {
  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const candidate =
      (typeof metadata?.avatar_url === "string" && metadata.avatar_url.trim()) ||
      (typeof metadata?.picture === "string" && metadata.picture.trim()) ||
      null;
  return candidate;
}

export async function syncUserProfile(
    supabase: SupabaseClient<Database>,
    user: User,
    options: SyncProfileOptions = {}
): Promise<ProfileRow | null> {
  const fullName = extractFullName(user);
  const avatarUrl = extractAvatarUrl(user);
  const metadataRole = (user.user_metadata as Record<string, unknown> | undefined)
      ?.role;
  const intendedRole: RegisterableRole = sanitizeRegisterableRole(
      options.preferredRole ?? metadataRole
  );

  const { data: existingProfile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

  if (!existingProfile) {
    const { data: insertedProfile } = await supabase
        .from("profiles")
        .insert({
          id: user.id,
          email: user.email ?? "",
          full_name: fullName,
          avatar_url: avatarUrl,
          role: intendedRole,
        })
        .select("*")
        .maybeSingle();

    return insertedProfile;
  }

  let resolvedProfile = existingProfile;

  // Si el usuario acaba de registrarse desde /register eligiendo ADMIN_GRIFO
  // con Google OAuth, sincronizamos su rol inicial dentro de la ventana de alta.
  const createdAtMs = new Date(existingProfile.created_at).getTime();
  const referenceNowMs = options.nowMs ?? Date.now();
  const isRecentSignup =
      Number.isFinite(createdAtMs) &&
      referenceNowMs - createdAtMs <= RECENT_SIGNUP_WINDOW_MS;

  if (
      intendedRole === "ADMIN_GRIFO" &&
      existingProfile.role === "CONDUCTOR" &&
      (options.isRegistrationFlow || isRecentSignup) &&
      isRecentSignup
  ) {
    const { data: updatedRole } = await supabase.rpc(
        "set_initial_registration_role",
        { requested_role: "ADMIN_GRIFO" }
    );

    if (updatedRole === "ADMIN_GRIFO") {
      resolvedProfile = { ...resolvedProfile, role: "ADMIN_GRIFO" };
    }
  }

  const shouldUpdateName = !resolvedProfile.full_name && Boolean(fullName);
  const shouldUpdateAvatar =
      Boolean(avatarUrl) && resolvedProfile.avatar_url !== avatarUrl;
  const shouldUpdateEmail =
      Boolean(user.email) && resolvedProfile.email !== user.email;

  if (shouldUpdateName || shouldUpdateAvatar || shouldUpdateEmail) {
    const { data: updatedProfile } = await supabase
        .from("profiles")
        .update({
          ...(shouldUpdateName ? { full_name: fullName } : {}),
          ...(shouldUpdateAvatar ? { avatar_url: avatarUrl } : {}),
          ...(shouldUpdateEmail && user.email ? { email: user.email } : {}),
        })
        .eq("id", user.id)
        .select("*")
        .maybeSingle();

    if (updatedProfile) {
      resolvedProfile = updatedProfile;
    } 
  }

  return resolvedProfile;
}