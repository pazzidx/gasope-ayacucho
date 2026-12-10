"use client";

import { useEffect, useState } from "react";
import { roadTableResult } from "@/lib/fuel-prices/routes";
import type { Coordinates } from "@/lib/fuel-prices/comparator";
import type { RoadTrip } from "./savings";

type Point = Coordinates & { station_id: string };
type RoadSnapshot = { key: string; roads: Map<string, RoadTrip>; failed: boolean };
const empty = new Map<string, RoadTrip>();

export function useRoadTable(origin: Coordinates | null, stations: readonly Point[], retry: number) {
  const key = origin && stations.length ? JSON.stringify({ origin, stations }) : "";
  const [snapshot, setSnapshot] = useState<RoadSnapshot>();

  useEffect(() => {
    if (!key) return;
    const query = JSON.parse(key) as { origin: Coordinates; stations: Point[] };
    const controller = new AbortController();
    async function load() {
      const roads = new Map<string, RoadTrip>();
      let failed = false;
      for (let index = 0; index < query.stations.length && !controller.signal.aborted; index += 24) {
        const batch = query.stations.slice(index, index + 24);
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
          table.forEach((route, offset) => { if (route) roads.set(batch[offset].station_id, route); });
        } catch {
          failed = true;
        }
        if (index + 24 < query.stations.length && !controller.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, 550));
        }
      }
      if (!controller.signal.aborted) setSnapshot({ key: `${retry}:${key}`, roads, failed });
    }
    const debounce = setTimeout(() => void load(), 350);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [key, retry]);

  const active = snapshot?.key === `${retry}:${key}` ? snapshot : null;
  return { roads: active?.roads ?? empty, pending: Boolean(key && !active), failed: active?.failed ?? false };
}
