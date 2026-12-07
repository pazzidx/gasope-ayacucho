import { createClient } from "@/lib/supabase/server";
import {
  logSupabaseSubscriptionError,
  mapSubscriptionDatabaseError,
} from "@/lib/subscriptions/errors";
import { isSubscriptionCurrentlyActive } from "@/lib/subscriptions/plans";
import type { GasStationRow, SubscriptionRow, UserRole } from "@/types/database";

export type SubscriptionStationInfo = Pick<
  GasStationRow,
  "id" | "name" | "district" | "status"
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
  stationsLoadError: string | null;
}

export interface SuperAdminSubscriptionSummary {
  totalCount: number;
  recentSubscriptions: SubscriptionRow[];
  loadError: string | null;
}

export async function getUserSubscriptionsOverview(
  userId: string,
  userRole: UserRole | null,
  now: Date = new Date()
): Promise<UserSubscriptionsOverview> {
  const supabase = await createClient();

  const shouldQueryStations = userRole === "ADMIN_GRIFO";

  const [subscriptionsRes, stationsRes] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    shouldQueryStations
      ? supabase
          .from("gas_stations")
          .select("id, name, district, status")
          .eq("owner_id", userId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as SubscriptionStationInfo[], error: null }),
  ]);

  if (stationsRes.error) {
    logSupabaseSubscriptionError("getUserSubscriptionsOverview.stations", stationsRes.error);
  }

  const stationsLoadError = stationsRes.error
    ? mapSubscriptionDatabaseError("stations", stationsRes.error)
    : null;

  if (subscriptionsRes.error) {
    logSupabaseSubscriptionError(
      "getUserSubscriptionsOverview.subscriptions",
      subscriptionsRes.error,
      subscriptionsRes.status
    );
    return {
      activeSubscription: null,
      pendingSubscription: null,
      subscriptions: [],
      ownedStations: stationsRes.data ?? [],
      loadError: mapSubscriptionDatabaseError("load", subscriptionsRes.error),
      stationsLoadError,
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
    stationsLoadError,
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
    const dbError = countRes.error ?? recentRes.error;
    logSupabaseSubscriptionError("getSuperAdminSubscriptionsSummary", dbError);
    return {
      totalCount: 0,
      recentSubscriptions: [],
      loadError: mapSubscriptionDatabaseError("load", dbError),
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
