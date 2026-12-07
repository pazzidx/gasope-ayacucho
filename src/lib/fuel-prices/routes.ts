import { z } from "zod";

const coordinates = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export const routeRequest = z.strictObject({ origin: coordinates, destination: coordinates });

const linestring = z.object({
  type: z.literal("LineString"),
  coordinates: z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(2).max(20_000),
});
export const drivingRoute = z.object({
  distance: z.number().nonnegative(),
  duration: z.number().nonnegative(),
  geometry: linestring,
});
export type DrivingRoute = z.infer<typeof drivingRoute>;

export const osrmResponse = z.discriminatedUnion("code", [
  z.object({ code: z.literal("Ok"), routes: z.tuple([drivingRoute]) }),
  z.object({ code: z.enum(["NoRoute", "NoSegment"]) }),
]);

export function buildOsrmUrl(base: string, { origin, destination }: z.infer<typeof routeRequest>) {
  const endpoint = new URL(base);
  if (!["https:", "http:"].includes(endpoint.protocol) || endpoint.username || endpoint.password
    || endpoint.search || endpoint.hash) {
    throw new TypeError("Invalid OSRM base URL");
  }
  const pair = (point: z.infer<typeof coordinates>) =>
    `${point.longitude.toFixed(6)},${point.latitude.toFixed(6)}`;
  const url = new URL(`route/v1/driving/${pair(origin)};${pair(destination)}`, `${base.replace(/\/+$/, "")}/`);
  url.search = "overview=simplified&geometries=geojson&steps=false&alternatives=false";
  return url;
}

export class JsonBodyTooLarge extends Error {}

export async function readBoundedJson(body: ReadableStream<Uint8Array> | null, limit: number, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  if (!body) throw new SyntaxError("Missing JSON body");
  const reader = body.getReader();
  const stopReading = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", stopReading, { once: true });
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let text = "";
    for (;;) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new JsonBodyTooLarge();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    stopReading();
    throw error;
  } finally {
    signal.removeEventListener("abort", stopReading);
    reader.releaseLock();
  }
}

export function createRouteLimiter(startsPerSecond: number, concurrency: number) {
  const starts: number[] = [];
  let active = 0;
  return (now = performance.now()) => {
    while (starts[0] !== undefined && now - starts[0] >= 1000) starts.shift();
    if (active >= concurrency || starts.length >= startsPerSecond) return null;
    starts.push(now);
    active++;
    return () => { active--; };
  };
}
