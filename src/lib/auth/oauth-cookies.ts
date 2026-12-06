import type { RegisterableRole } from "@/types/database";

export const PENDING_OAUTH_ROLE_COOKIE = "gasope_pending_oauth_role";
export const PENDING_OAUTH_SOURCE_COOKIE = "gasope_pending_oauth_source";

export function setPendingOAuthContext(
  source: "login" | "register",
  role?: RegisterableRole
) {
  if (typeof document === "undefined") return;

  const isHttps = window.location.protocol === "https:";
  const baseAttributes = `Path=/; Max-Age=600; SameSite=Lax${isHttps ? "; Secure" : ""}`;

  document.cookie = `${PENDING_OAUTH_SOURCE_COOKIE}=${encodeURIComponent(source)}; ${baseAttributes}`;

  if (role) {
    document.cookie = `${PENDING_OAUTH_ROLE_COOKIE}=${encodeURIComponent(role)}; ${baseAttributes}`;
  } else {
    document.cookie = `${PENDING_OAUTH_ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  }
}
