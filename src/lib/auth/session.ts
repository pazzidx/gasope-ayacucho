import { createClient } from "@/lib/supabase/server";
import { sanitizeRegisterableRole } from "@/lib/auth/roles";
import type { ProfileRow, UserRole } from "@/types/database";
import type { User } from "@supabase/supabase-js";

export interface AuthenticatedSession {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  initials: string;
  role: UserRole;
  emailConfirmedAt: string;
  profile: ProfileRow | null;
}

export function isUserEmailConfirmed(user: User | null | undefined): boolean {
  return Boolean(user?.email_confirmed_at);
}

function buildInitials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0] || "GA";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export async function getAuthenticatedSession(): Promise<AuthenticatedSession | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email_confirmed_at) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const metadataName =
    (typeof metadata?.full_name === "string" && metadata.full_name.trim()) ||
    (typeof metadata?.name === "string" && metadata.name.trim()) ||
    "";
  const metadataAvatar =
    (typeof metadata?.avatar_url === "string" && metadata.avatar_url.trim()) ||
    (typeof metadata?.picture === "string" && metadata.picture.trim()) ||
    null;

  const email = profile?.email ?? user.email ?? "";
  const fullName =
    profile?.full_name?.trim() || metadataName || email || "Usuario";
  const avatarUrl = profile?.avatar_url || metadataAvatar;

  const role: UserRole =
    profile?.role ?? sanitizeRegisterableRole(metadata?.role);

  return {
    userId: user.id,
    email,
    fullName,
    avatarUrl,
    initials: buildInitials(fullName, email),
    role,
    emailConfirmedAt: user.email_confirmed_at,
    profile: profile ?? null,
  };
}
