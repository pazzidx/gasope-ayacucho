import { createClient } from "@/lib/supabase/server";
import { isSubscriptionCurrentlyActive } from "@/lib/subscriptions/plans";
import type { GasStationRow, SubscriptionRow, UserRole } from "@/types/database";

export type SubscriptionStationInfo = Pick<
  GasStationRow,
  "id" | "name" | "brand" | "district" | "status" | "ruc"
>;

export type SubscriptionWithStation = SubscriptionRow & {
  station: SubscriptionStationInfo | null;
};

export interface UserSubscriptionsOverview {
  activeSubscription: SubscriptionWithStation | null;
  pendingSubscription: SubscriptionWithStation | null;
  subscriptions: SubscriptionWithStation[];
  ownedStations: SubscriptionStationInfo[];
  loadError: string | null;
}

export interface SuperAdminSubscriptionSummary {
  totalCount: number;
  recentSubscriptions: SubscriptionRow[];
  loadError: string | null;
}

export async function getUserSubscriptionsOverview(
  userId: string
): Promise<UserSubscriptionsOverview> {
  const supabase = await createClient();

  const [subscriptionsRes, stationsRes] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("gas_stations")
      .select("id, name, brand, district, status, ruc")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  if (subscriptionsRes.error) {
    return {
      activeSubscription: null,
      pendingSubscription: null,
      subscriptions: [],
      ownedStations: stationsRes.data ?? [],
      loadError:
        "No pudimos cargar tus suscripciones en este momento. Intenta recargar la página.",
    };
  }

  const ownedStations: SubscriptionStationInfo[] = stationsRes.data ?? [];
  const stationById = new Map<string, SubscriptionStationInfo>(
    ownedStations.map((station) => [station.id, station])
  );

  const subscriptions: SubscriptionWithStation[] = (
    subscriptionsRes.data ?? []
  ).map((sub) => ({
    ...sub,
    price_pen: Number(sub.price_pen),
    station: sub.station_id ? (stationById.get(sub.station_id) ?? null) : null,
  }));

  const now = new Date();
  const activeSubscription =
    subscriptions.find((sub) => isSubscriptionCurrentlyActive(sub, now)) ?? null;
  const pendingSubscription =
    subscriptions.find((sub) => sub.status === "PENDIENTE") ?? null;

  return {
    activeSubscription,
    pendingSubscription,
    subscriptions,
    ownedStations,
    loadError: null,
  };
}

export async function getSuperAdminSubscriptionsSummary(
  callerRole: UserRole
): Promise<SuperAdminSubscriptionSummary> {
  if (callerRole !== "SUPER_ADMIN") {
    return {
      totalCount: 0,
      recentSubscriptions: [],
      loadError: "Acceso restringido exclusivamente a SUPER_ADMIN.",
    };
  }

  const supabase = await createClient();

  const [countRes, recentRes] = await Promise.all([
    supabase.from("subscriptions").select("id", { count: "exact", head: true }),
    supabase
      .from("subscriptions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (countRes.error || recentRes.error) {
    return {
      totalCount: 0,
      recentSubscriptions: [],
      loadError:
        "No se pudo consultar el resumen global de suscripciones.",
    };
  }

  return {
    totalCount: countRes.count ?? 0,
    recentSubscriptions: (recentRes.data ?? []).map((row) => ({
      ...row,
      price_pen: Number(row.price_pen),
    })),
    loadError: null,
  };
}
