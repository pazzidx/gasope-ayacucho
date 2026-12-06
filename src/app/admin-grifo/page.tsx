import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { getRedirectPathByRole } from "@/lib/auth/roles";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";

const ADMIN_GRIFO_HIGHLIGHTS = [
  {
    title: "Precios y Stock en Vivo",
    description:
      "Actualiza precios en S/ XX.XX y disponibilidad por combustible con propagación en tiempo real.",
  },
  {
    title: "Ofertas Flash y Servicios",
    description:
      "Publica promociones temporales y destaca servicios de tu estación como minimarket o Yape/Plin.",
  },
  {
    title: "Sello Grifo Transparente",
    description:
      "Genera el cartel imprimible con código QR para que los conductores verifiquen tus precios.",
  },
];

async function AdminGrifoContent() {
  const session = await getAuthenticatedSession();

  if (!session) {
    redirect("/login?next=/admin-grifo");
  }

  if (session.role !== "ADMIN_GRIFO" && session.role !== "SUPER_ADMIN") {
    redirect(getRedirectPathByRole(session.role));
  }

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Panel de Administrador de Grifo"
      panelSubtitle="Tu sesión como ADMIN_GRIFO está verificada y lista para gestionar tus estaciones en Huamanga."
      accentRole="ADMIN_GRIFO"
      highlights={ADMIN_GRIFO_HIGHLIGHTS}
    />
  );
}

export default function AdminGrifoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <AdminGrifoContent />
    </Suspense>
  );
}
