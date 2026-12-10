import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/rbac";
import { RoleDashboardShell } from "@/components/auth/RoleDashboardShell";
import {
  OwnerStationsManager,
  type OwnerStationSummary,
} from "@/components/stations/OwnerStationsManager";
import type { FuelPriceRow } from "@/types/database";

const ADMIN_GRIFO_HIGHLIGHTS = [
  {
    title: "Precios y Stock en Vivo",
    description:
      "Actualiza precios en S/ XX.XX y disponibilidad por combustible con propagación en tiempo real.",
  },
  {
    title: "Planes Comerciales",
    description:
      "Compara Gratuito, Básico, Pro y Corporativo con tarifas mensuales y anuales transparentes.",
  },
  {
    title: "Sello Grifo Transparente",
    description:
      "Visualiza el código QR verificable de tu estación para tus surtidores.",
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
      "id, ruc, name, brand, address, district, phone, status, is_transparent_sealed, qr_code_token, rejection_reason"
    )
    .eq("owner_id", session.userId)
    .order("created_at", { ascending: false });

  const ownerStations: OwnerStationSummary[] = stations ?? [];
  const stationIds = ownerStations.map((st) => st.id);

  let initialPrices: FuelPriceRow[] = [];
  if (stationIds.length > 0) {
    const { data: priceRows } = await supabase
      .from("fuel_prices")
      .select("*")
      .in("station_id", stationIds);
    initialPrices = (priceRows ?? []).map((row) => ({
      ...row,
      price: Number(row.price),
    }));
  }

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
          label: "Precios y Estaciones",
          active: true,
        },
        {
          href: "/suscripciones",
          label:
            session.role === "SUPER_ADMIN"
              ? "Supervisar suscripciones"
              : "Planes para mi grifo",
          active: false,
        },
      ]}
    >
      <OwnerStationsManager
        initialStations={ownerStations}
        initialPrices={initialPrices}
      />
    </RoleDashboardShell>
  );
}

export default function AdminGrifoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1410] p-6">
          <div className="mx-auto h-64 max-w-5xl animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
        </div>
      }
    >
      <AdminGrifoContent />
    </Suspense>
  );
}
