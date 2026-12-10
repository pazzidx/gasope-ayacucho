"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { FuelType, HuamangaDistrict, RouteAdCategory } from "@/types/database";
import type {
  PublicFuelPrice,
  RecentConfirmation,
  RouteAdItem,
} from "./comparator";

type Snapshot = {
  fuel: FuelType;
  rows: PublicFuelPrice[];
  routeAds: Omit<RouteAdItem, "distanceKm">[];
  failed: boolean;
  hasData: boolean;
};

const BATCH_SIZE = 200;
const BROADCAST_REFRESH_INTERVAL = 10_000;
let channelRelease: Promise<unknown> = Promise.resolve();

function normalizeServices(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

function normalizeAdCategory(value: string): RouteAdCategory {
  if (
    value === "TALLER" ||
    value === "AUTOPARTES" ||
    value === "LLANTERIA" ||
    value === "LUBRICENTRO"
  ) {
    return value;
  }
  return "OTRO";
}

export function useFuelPrices(fuel: FuelType, realtimeEnabled = true) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [offline, setOffline] = useState(false);
  const requestRefresh = useRef<(immediate?: boolean) => void>(() => {});

  useEffect(() => {
    const client = createClient();
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    let needsRefresh = false;
    let lastStarted = 0;

    async function load() {
      if (stop.signal.aborted) return;
      inFlight = true;
      needsRefresh = false;
      lastStarted = Date.now();
      const request = new AbortController();
      const cancel = () => request.abort();
      stop.signal.addEventListener("abort", cancel, { once: true });
      const deadline = setTimeout(cancel, 12_000);
      try {
        const rows: PublicFuelPrice[] = [];
        let cursor: string | undefined;
        for (;;) {
          const query = client
            .rpc("get_public_fuel_prices", { requested_fuel: fuel })
            .order("station_id")
            .limit(BATCH_SIZE)
            .abortSignal(request.signal);
          if (cursor) query.gt("station_id", cursor);
          const { data, error } = await query;
          if (error) throw error;
          const last = data.at(-1);
          if (!last) break;
          rows.push(...data);
          cursor = last.station_id;
        }

        const stationIds = rows.map((row) => row.station_id);
        const [stationsRes, confirmationsRes, adsRes] = await Promise.all([
          stationIds.length > 0
            ? client
                .from("gas_stations")
                .select(
                  "id, brand, phone, services, is_transparent_sealed, qr_code_token"
                )
                .in("id", stationIds)
                .abortSignal(request.signal)
            : Promise.resolve({ data: [], error: null }),
          stationIds.length > 0
            ? client
                .from("price_confirmations")
                .select(
                  "id, station_id, fuel_type, reported_price, is_accurate, comment, created_at"
                )
                .in("station_id", stationIds)
                .order("created_at", { ascending: false })
                .limit(200)
                .abortSignal(request.signal)
            : Promise.resolve({ data: [], error: null }),
          client
            .from("route_ads")
            .select("*")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(20)
            .abortSignal(request.signal),
        ]);

        const stationMetaMap = new Map<
          string,
          {
            brand: string | null;
            phone: string | null;
            services: string[];
            is_transparent_sealed: boolean;
            qr_code_token: string | null;
          }
        >();

        if (!stationsRes.error && stationsRes.data) {
          for (const st of stationsRes.data) {
            stationMetaMap.set(st.id, {
              brand: st.brand,
              phone: st.phone,
              services: normalizeServices(st.services),
              is_transparent_sealed: st.is_transparent_sealed,
              qr_code_token: st.qr_code_token,
            });
          }
        }

        const confirmationsMap = new Map<string, RecentConfirmation[]>();
        if (!confirmationsRes.error && confirmationsRes.data) {
          for (const item of confirmationsRes.data) {
            const list = confirmationsMap.get(item.station_id) ?? [];
            list.push({
              id: item.id,
              station_id: item.station_id,
              fuel_type: item.fuel_type,
              reported_price: Number(item.reported_price),
              is_accurate: item.is_accurate,
              comment: item.comment,
              created_at: item.created_at,
            });
            confirmationsMap.set(item.station_id, list);
          }
        }

        const enrichedRows: PublicFuelPrice[] = rows.map((row) => {
          const meta = stationMetaMap.get(row.station_id);
          const allConfirmations = confirmationsMap.get(row.station_id) ?? [];
          const hasRecentDiscrepancy = allConfirmations.some(
            (c) => !c.is_accurate
          );
          const sealedFromDb =
            meta?.is_transparent_sealed ??
            row.is_transparent_sealed ??
            !hasRecentDiscrepancy;

          return {
            ...row,
            price: Number(row.price),
            brand: meta?.brand ?? row.brand ?? null,
            phone: meta?.phone ?? null,
            services: meta?.services ?? [],
            is_transparent_sealed: Boolean(sealedFromDb),
            qr_code_token: meta?.qr_code_token ?? row.qr_code_token ?? null,
            confirmations_count: allConfirmations.length,
            last_confirmed_at: allConfirmations[0]?.created_at ?? null,
            recent_confirmations: allConfirmations.slice(0, 6),
          };
        });

        const routeAds: Omit<RouteAdItem, "distanceKm">[] =
          !adsRes.error && adsRes.data
            ? adsRes.data.map((ad) => {
                const record = ad as Record<string, unknown>;
                return {
                  id: String(record.id),
                  business_name: String(record.business_name),
                  category: normalizeAdCategory(String(record.category ?? "OTRO")),
                  specialty:
                    typeof record.specialty === "string"
                      ? record.specialty
                      : null,
                  coupon_text:
                    typeof record.coupon_text === "string"
                      ? record.coupon_text
                      : null,
                  weekly_plan_pen:
                    typeof record.weekly_plan_pen === "number"
                      ? record.weekly_plan_pen
                      : Number(record.weekly_plan_pen ?? 2) || 2,
                  description:
                    typeof record.description === "string"
                      ? record.description
                      : null,
                  address: String(record.address ?? ""),
                  district: String(record.district ?? "Ayacucho") as HuamangaDistrict,
                  phone:
                    typeof record.phone === "string" ? record.phone : null,
                  latitude: Number(record.latitude),
                  longitude: Number(record.longitude),
                  radius_meters: Number(record.radius_meters ?? 1500),
                };
              })
            : [];

        if (!stop.signal.aborted) {
          setSnapshot({
            fuel,
            rows: enrichedRows,
            routeAds,
            failed: false,
            hasData: true,
          });
        }
      } catch {
        if (!stop.signal.aborted) {
          setSnapshot((previous) =>
            previous?.fuel === fuel
              ? { ...previous, failed: true }
              : {
                  fuel,
                  rows: [],
                  routeAds: [],
                  failed: true,
                  hasData: false,
                }
          );
        }
      } finally {
        clearTimeout(deadline);
        stop.signal.removeEventListener("abort", cancel);
        inFlight = false;
        if (needsRefresh) schedule();
      }
    }

    function schedule(immediate = false) {
      if (stop.signal.aborted) return;
      needsRefresh = true;
      if (inFlight) return;
      if (timer !== undefined) {
        if (!immediate) return;
        clearTimeout(timer);
      }
      timer = setTimeout(
        () => {
          timer = undefined;
          void load();
        },
        immediate ? 0 : Math.max(350, 2500 - (Date.now() - lastStarted))
      );
    }

    requestRefresh.current = schedule;
    schedule(true);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [fuel]);

  useEffect(() => {
    if (!realtimeEnabled) return;
    const client = createClient();
    let channel: ReturnType<typeof client.channel> | undefined;
    let disposed = false;
    let nextBroadcastRefresh = 0;
    let broadcastTimer: ReturnType<typeof setTimeout> | undefined;
    const resume = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        requestRefresh.current();
      }
    };
    const onBroadcast = () => {
      if (
        disposed ||
        broadcastTimer !== undefined ||
        document.visibilityState !== "visible" ||
        !navigator.onLine
      ) {
        return;
      }
      broadcastTimer = setTimeout(() => {
        broadcastTimer = undefined;
        nextBroadcastRefresh = performance.now() + BROADCAST_REFRESH_INTERVAL;
        resume();
      }, Math.max(0, nextBroadcastRefresh - performance.now()));
    };
    const updateNetwork = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) resume();
    };
    const connectTimer = setTimeout(async () => {
      updateNetwork();
      await channelRelease;
      if (disposed) return;
      channel = client
        .channel("gasope-public-fuel-prices", { config: { private: false } })
        .on("broadcast", { event: "refresh" }, onBroadcast)
        .subscribe((status) => {
          if (disposed) return;
          setConnected(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") resume();
        });
    }, 0);
    const refreshTimer = setInterval(resume, 60_000);
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      clearTimeout(connectTimer);
      clearTimeout(broadcastTimer);
      clearInterval(refreshTimer);
      window.removeEventListener("online", updateNetwork);
      window.removeEventListener("offline", updateNetwork);
      document.removeEventListener("visibilitychange", resume);
      if (channel) {
        channelRelease = client.removeChannel(channel).catch(() => {});
      }
    };
  }, [realtimeEnabled]);

  const current = snapshot?.fuel === fuel ? snapshot : null;
  return {
    current,
    connected: connected && !offline,
    offline,
    refresh: () => requestRefresh.current(true),
  };
}
