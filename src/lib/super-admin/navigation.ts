import type { RoleNavLink } from "@/components/auth/RoleDashboardShell";

export function getSuperAdminNavLinks(activeHref: string): RoleNavLink[] {
  return [
    {
      href: "/super-admin",
      label: "Resumen Global",
      active: activeHref === "/super-admin",
    },
    {
      href: "/super-admin/aprobacion-grifos",
      label: "Aprobación de Grifos",
      active: activeHref === "/super-admin/aprobacion-grifos",
    },
    {
      href: "/super-admin/auditoria",
      label: "Auditoría Global",
      active: activeHref === "/super-admin/auditoria",
    },
    {
      href: "/super-admin/publicidad",
      label: "Gestión de Publicidad",
      active: activeHref === "/super-admin/publicidad",
    },
    {
      href: "/super-admin/release-2",
      label: "Configuración y suscripciones",
      active: activeHref === "/super-admin/release-2",
    },
  ];
}
