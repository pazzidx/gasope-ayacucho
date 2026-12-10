import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import {
  OwnerStationsManager,
  type OwnerStationSummary,
} from "@/components/stations/OwnerStationsManager";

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
  const session = await requireRole(["ADMIN_GRIFO", "SUPER_ADMIN"], {
    loginNextPath: "/admin-grifo",
    deniedFromPath: "/admin-grifo",
  });

  const supabase = await createClient();
  const { data: stations } = await supabase
    .from("gas_stations")
    .select(
      "id, ruc, name, brand, address, district, phone, status, is_transparent_sealed, rejection_reason"
    )
    .eq("owner_id", session.userId)
    .order("created_at", { ascending: false });

  const ownerStations: OwnerStationSummary[] = stations ?? [];

  return (
    <RoleDashboardShell
      session={session}
      panelTitle="Panel de Administrador de Grifo"
      panelSubtitle="Tu sesión como ADMIN_GRIFO está verificada y restringida únicamente a tus estaciones asignadas."
      accentRole="ADMIN_GRIFO"
      highlights={ADMIN_GRIFO_HIGHLIGHTS}
      navLinks={[
        {
          href: "/admin-grifo",
          label: "Mis Estaciones",
          active: true,
        },
        {
          href: "/admin-grifo/gestion",
          label: "Operación de grifos",
        },
        {
          href: "/suscripciones",
          label: session.role === "SUPER_ADMIN" ? "Supervisar suscripciones" : "Planes para mi grifo",
          active: false,
        },
      ]}
    >
      <OwnerStationsManager initialStations={ownerStations} />
    </RoleDashboardShell>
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
