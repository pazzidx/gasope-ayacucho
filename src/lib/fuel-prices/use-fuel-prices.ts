"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { FuelType } from "@/types/database";
import type { PublicFuelPrice } from "./comparator";

type Snapshot = { fuel: FuelType; rows: PublicFuelPrice[]; failed: boolean; hasData: boolean };
const BATCH_SIZE = 200;
const BROADCAST_REFRESH_INTERVAL = 10_000;
let channelRelease: Promise<unknown> = Promise.resolve();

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
          const query = client.rpc("get_public_fuel_prices", { requested_fuel: fuel })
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
        if (!stop.signal.aborted) setSnapshot({ fuel, rows, failed: false, hasData: true });
      } catch {
        if (!stop.signal.aborted) {
          setSnapshot((previous) => previous?.fuel === fuel
            ? { ...previous, failed: true }
            : { fuel, rows: [], failed: true, hasData: false });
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
      timer = setTimeout(() => {
        timer = undefined;
        void load();
      }, immediate ? 0 : Math.max(350, 2500 - (Date.now() - lastStarted)));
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
      if (document.visibilityState === "visible" && navigator.onLine) requestRefresh.current();
    };
    const onBroadcast = () => {
      if (disposed || broadcastTimer !== undefined || document.visibilityState !== "visible" || !navigator.onLine) return;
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
      channel = client.channel("gasope-public-fuel-prices", { config: { private: false } })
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
      if (channel) channelRelease = client.removeChannel(channel).catch(() => {});
    };
  }, [realtimeEnabled]);

  const current = snapshot?.fuel === fuel ? snapshot : null;
  return { current, connected: connected && !offline, offline, refresh: () => requestRefresh.current(true) };
}
