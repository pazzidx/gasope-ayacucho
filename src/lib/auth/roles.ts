import type { RegisterableRole, UserRole } from "@/types/database";

export function sanitizeRegisterableRole(value: unknown): RegisterableRole {
  return value === "ADMIN_GRIFO" ? "ADMIN_GRIFO" : "CONDUCTOR";
}

export function getRedirectPathByRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/super-admin";
    case "ADMIN_GRIFO":
      return "/admin-grifo";
    case "CONDUCTOR":
    default:
      return "/";
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Administrador";
    case "ADMIN_GRIFO":
      return "Administrador de Grifo";
    case "CONDUCTOR":
    default:
      return "Conductor";
  }
}

export function getRoleDescription(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Auditoría global, validación por RUC y gestión de plataforma.";
    case "ADMIN_GRIFO":
      return "Gestiona precios en tiempo real, stock y ofertas de tu estación.";
    case "CONDUCTOR":
    default:
      return "Compara precios en Huamanga, calcula ahorros y confirma tarifas.";
  }
}

export function getSafeNextPath(next: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(next)) return null;
  const base = "https://gasope.invalid";
  const target = new URL(next, base);
  return target.origin === base && !target.pathname.startsWith("//")
    ? `${target.pathname}${target.search}${target.hash}` : null;
}
