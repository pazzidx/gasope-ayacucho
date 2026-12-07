import { redirect } from "next/navigation";
import { getAuthenticatedSession, type AuthenticatedSession } from "@/lib/auth/session";
import { getSafeNextPath } from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

export interface RouteAccessPolicy {
  prefix: string;
  label: string;
  allowedRoles: readonly UserRole[];
}

export const PROTECTED_ROUTE_POLICIES: readonly RouteAccessPolicy[] = [
  {
    prefix: "/super-admin",
    label: "Panel de Super Administrador",
    allowedRoles: ["SUPER_ADMIN"],
  },
  {
    prefix: "/admin-grifo",
    label: "Panel de Administrador de Grifo",
    allowedRoles: ["ADMIN_GRIFO", "SUPER_ADMIN"],
  },
  {
    prefix: "/perfil",
    label: "Mi Perfil",
    allowedRoles: ["CONDUCTOR", "ADMIN_GRIFO", "SUPER_ADMIN"],
  },
];

export function matchProtectedRoute(pathname: string): RouteAccessPolicy | null {
  for (const policy of PROTECTED_ROUTE_POLICIES) {
    if (
      pathname === policy.prefix ||
      pathname.startsWith(`${policy.prefix}/`)
    ) {
      return policy;
    }
  }
  return null;
}

export function isRoleAuthorizedForPath(
  role: UserRole,
  pathname: string
): boolean {
  const policy = matchProtectedRoute(pathname);
  if (!policy) return true;
  return policy.allowedRoles.includes(role);
}

export function canAccessAdminGrifo(role: UserRole): boolean {
  return role === "ADMIN_GRIFO" || role === "SUPER_ADMIN";
}

export function canAccessSuperAdmin(role: UserRole): boolean {
  return role === "SUPER_ADMIN";
}

export function buildLoginRedirectUrl(nextPath?: string | null): string {
  const safeNext = getSafeNextPath(nextPath ?? null);
  if (!safeNext) return "/login";
  return `/login?next=${encodeURIComponent(safeNext)}`;
}

export function buildAccessDeniedUrl(fromPath?: string | null): string {
  const safeFrom = getSafeNextPath(fromPath ?? null);
  if (!safeFrom) return "/acceso-denegado";
  return `/acceso-denegado?from=${encodeURIComponent(safeFrom)}`;
}

export async function requireAuthenticatedSession(
  loginNextPath?: string
): Promise<AuthenticatedSession> {
  const session = await getAuthenticatedSession();

  if (!session) {
    redirect(buildLoginRedirectUrl(loginNextPath));
  }

  return session;
}

export async function requireRole(
  allowedRoles: readonly UserRole[],
  options: {
    loginNextPath?: string;
    deniedFromPath?: string;
  } = {}
): Promise<AuthenticatedSession> {
  const session = await requireAuthenticatedSession(options.loginNextPath);

  if (!allowedRoles.includes(session.role)) {
    redirect(buildAccessDeniedUrl(options.deniedFromPath ?? options.loginNextPath));
  }

  return session;
}
