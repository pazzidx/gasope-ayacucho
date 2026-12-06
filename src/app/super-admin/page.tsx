import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { getRedirectPathByRole } from "@/lib/auth/roles";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";

const SUPER_ADMIN_HIGHLIGHTS = [
  {
    title: "Aprobación por RUC",
    description:
      "Revisa solicitudes de grifos validando RUC de 11 dígitos, distrito y propietario responsable.",
  },
  {
    title: "Auditoría de Precios",
    description:
      "Supervisa confirmaciones comunitarias y detecta discrepancias reportadas por conductores.",
  },
  {
    title: "Suscripciones y Publicidad",
    description:
      "Administra planes comerciales y anuncios geolocalizados de talleres y autopartes en radio de 1.5 km.",
  },
];

async function SuperAdminContent() {
  const session = await getAuthenticatedSession();

  if (!session) {
    redirect("/login?next=/super-admin");
  }

  if (session.role !== "SUPER_ADMIN") {
    redirect(getRedirectPathByRole(session.role));
  }

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Panel de Super Administrador"
      panelSubtitle="Acceso global habilitado para auditoría de la plataforma, aprobación de estaciones y planes."
      accentRole="SUPER_ADMIN"
      highlights={SUPER_ADMIN_HIGHLIGHTS}
    />
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
