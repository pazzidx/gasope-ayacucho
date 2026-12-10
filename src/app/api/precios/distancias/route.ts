import { distanceKm, HUAMANGA_CENTER } from "@/lib/fuel-prices/comparator";
import { buildRoadTableUrl, createRouteLimiter, DEFAULT_OSRM_BASE, readBoundedJson, readRoadTable, roadTableRequest } from "@/lib/fuel-prices/routes";

const reserve = createRouteLimiter(2, 2);
const headers = { "Cache-Control": "no-store" };
const failure = (status: number) => Response.json({ message: "No se pudieron obtener distancias por carretera." }, { status, headers });

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return failure(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return failure(415);
  const bodySignal = AbortSignal.any([request.signal, AbortSignal.timeout(2000)]);
  const body = await readBoundedJson(request.body, 4096, bodySignal).catch(() => null);
  const parsed = roadTableRequest.safeParse(body);
  if (!parsed.success) return failure(400);
  const { origin, destinations } = parsed.data;
  if (destinations.some(point => distanceKm(HUAMANGA_CENTER, point) > 45 || distanceKm(origin, point) > 150)) return failure(422);

  const base = process.env.OSRM_BASE_URL || (process.env.NODE_ENV === "development" ? DEFAULT_OSRM_BASE : null);
  if (!base) return failure(503);
  const release = reserve();
  if (!release) return failure(429);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(7000)]);
  try {
    const url = buildRoadTableUrl(base, parsed.data);
    if (process.env.NODE_ENV === "production" && url.hostname === new URL(DEFAULT_OSRM_BASE).hostname) return failure(503);
    const response = await fetch(url, {
      signal, redirect: "error", cache: "no-store",
      headers: { "User-Agent": "GASOPE-Ayacucho/2.0 (road distances)" },
    });
    const data = await readBoundedJson(response.body, 256 * 1024, signal);
    if (data && typeof data === "object" && "code" in data && ["NoRoute", "NoSegment", "NoTable"].includes(String(data.code))) {
      return Response.json(destinations.map(() => null), { headers });
    }
    return response.ok ? Response.json(readRoadTable(data, destinations.length), { headers }) : failure(502);
  } catch {
    return failure(signal.aborted ? 504 : 502);
  } finally {
    release();
  }
}
