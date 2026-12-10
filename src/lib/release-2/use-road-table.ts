"use client";

import { useEffect, useRef, useState } from "react";
import { roadTableResult } from "@/lib/fuel-prices/routes";
import type { Coordinates } from "@/lib/fuel-prices/comparator";
import type { RoadTrip } from "./savings";

type Point = Coordinates & { station_id: string };
type RoadSnapshot = { key: string; roads: Map<string, RoadTrip>; failed: boolean };
type CacheEntry = { route: RoadTrip | null; expiresAt: number };
const empty = new Map<string, RoadTrip>();
const cacheLimit = 512;
const coordinateKey = (point: Coordinates) => [point.latitude.toFixed(6), point.longitude.toFixed(6)].join(",");

export function useRoadTable(origin: Coordinates | null, stations: readonly Point[], retry: number) {
  const key = origin && stations.length ? JSON.stringify({ origin, stations }) : "";
  const [snapshot, setSnapshot] = useState<RoadSnapshot>();
  const cache = useRef(new Map<string, CacheEntry>());

  useEffect(() => {
    if (!key) return;
    const query = JSON.parse(key) as { origin: Coordinates; stations: Point[] };
    const controller = new AbortController();
    const entries = cache.current;
    const start = coordinateKey(query.origin);
    const stationKey = (point: Point) => start + "|" + coordinateKey(point);
    const missing = [...new Map(query.stations.filter(point => {
      const cached = entries.get(stationKey(point));
      return !cached || cached.expiresAt <= Date.now();
    }).map(point => [stationKey(point), point])).values()];

    async function load() {
      let failed = false;
      for (let index = 0; index < missing.length && !controller.signal.aborted; index += 24) {
        const batch = missing.slice(index, index + 24);
        try {
          const response = await fetch("/api/precios/distancias", {
            method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
            body: JSON.stringify({
              origin: query.origin,
              destinations: batch.map(({ latitude, longitude }) => ({ latitude, longitude })),
            }),
          });
          if (!response.ok) throw new Error("OSRM");
          const table = roadTableResult.parse(await response.json());
          if (table.length !== batch.length) throw new Error("OSRM");
          controller.signal.throwIfAborted();
          table.forEach((route, offset) => {
            const itemKey = stationKey(batch[offset]);
            entries.delete(itemKey);
            entries.set(itemKey, { route, expiresAt: Date.now() + (route ? 300_000 : 60_000) });
          });
        } catch {
          failed = true;
        }
        if (index + 24 < missing.length && !controller.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, 550));
        }
      }
      if (controller.signal.aborted) return;
      const roads = new Map<string, RoadTrip>();
      for (const station of query.stations) {
        const entry = entries.get(stationKey(station));
        if (entry?.route && entry.expiresAt > Date.now()) roads.set(station.station_id, entry.route);
      }
      while (entries.size > cacheLimit) entries.delete(entries.keys().next().value!);
      setSnapshot({ key: retry + ":" + key, roads, failed });
    }
    const debounce = setTimeout(() => void load(), missing.length ? 350 : 0);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [key, retry]);

  const active = snapshot?.key === retry + ":" + key ? snapshot : null;
  return { roads: active?.roads ?? empty, pending: Boolean(key && !active), failed: active?.failed ?? false };
}
