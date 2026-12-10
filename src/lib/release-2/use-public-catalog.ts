"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Coordinates } from "@/lib/fuel-prices/comparator";
import type { PublicAd, PublicStation } from "@/types/database";

export function usePublicCatalog(demo: boolean, revision: number) {
  const [catalog, setCatalog] = useState<{ stations: PublicStation[]; failed: boolean }>();
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    async function load() {
      try {
        const supabase = createClient();
        const stations: PublicStation[] = [];
        let cursor: string | undefined;
        for (;;) {
          const query = supabase.rpc("get_release_2_stations").order("station_id").limit(200).abortSignal(controller.signal);
          if (cursor) query.gt("station_id", cursor);
          const { data, error } = await query;
          if (error) throw error;
          stations.push(...data);
          if (data.length < 200) break;
          cursor = data.at(-1)?.station_id;
        }
        if (!controller.signal.aborted) setCatalog({ stations, failed: false });
      } catch {
        if (!controller.signal.aborted) setCatalog(previous => ({ stations: previous?.stations ?? [], failed: true }));
      }
    }
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [revision, demo]);
  return catalog;
}

export function usePublicAds(enabled: boolean, reference: Coordinates | null, origin: Coordinates | null) {
  const refLat = reference?.latitude;
  const refLng = reference?.longitude;
  const originLat = origin?.latitude;
  const originLng = origin?.longitude;
  const [snapshot, setSnapshot] = useState<{ key: string; ads: PublicAd[]; failed: boolean }>();
  const key = `${refLat}:${refLng}:${originLat}:${originLng}`;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const client = createClient();
        const nearby = (latitude?: number, longitude?: number) =>
          client.rpc("get_release_2_ads", { ref_lat: latitude, ref_lng: longitude }).abortSignal(controller.signal);
        const queries = [nearby(refLat, refLng)];
        if (originLat !== undefined && originLng !== undefined && (refLat !== originLat || refLng !== originLng)) {
          queries.push(nearby(originLat, originLng));
        }
        const responses = await Promise.all(queries);
        const ads = new Map<string, PublicAd>();
        const now = Date.now();
        for (const response of responses) {
          if (response.error) continue;
          for (const ad of response.data) if (!ads.has(ad.id) && Date.parse(ad.ends_at) > now) ads.set(ad.id, ad);
        }
        if (!controller.signal.aborted) setSnapshot({ key, ads: Array.from(ads.values()), failed: responses.some(response => Boolean(response.error)) });
      } catch {
        if (!controller.signal.aborted) setSnapshot({ key, ads: [], failed: true });
      }
    }
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [enabled, key, refLat, refLng, originLat, originLng]);
  useEffect(() => {
    if (!enabled || !snapshot?.ads.length) return;
    const remaining = Math.min(...snapshot.ads.map(ad => Date.parse(ad.ends_at) - Date.now()));
    const timer = setTimeout(() => {
      const now = Date.now();
      setSnapshot(current => current === snapshot
        ? { ...current, ads: current.ads.filter(ad => Date.parse(ad.ends_at) > now) } : current);
    }, Math.max(0, Math.min(remaining + 25, 2_147_000_000)));
    return () => clearTimeout(timer);
  }, [enabled, snapshot]);
  return enabled && snapshot?.key === key ? snapshot : undefined;
}
