import { distanceKm, HUAMANGA_CENTER } from "@/lib/fuel-prices/comparator";
import { buildOsrmUrl, createRouteLimiter, JsonBodyTooLarge, osrmResponse, readBoundedJson, routeRequest } from "@/lib/fuel-prices/routes";

const DEFAULT_OSRM_BASE = "https://routing.openstreetmap.de/routed-car";
const MAX_REQUEST_BYTES = 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const reserveRoute = createRouteLimiter(4, 4);
const reserveDemoRoute = createRouteLimiter(1, 1);
const errorResponse = (message: string, status: number) =>
  Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store", ...(status === 429 ? { "Retry-After": "1" } : {}) },
  });

export async function POST(request: Request) {
  const unavailable = "No pudimos calcular la ruta. Intenta nuevamente.";
  const invalid = "Las coordenadas de la ruta no son válidas.";
  if (request.headers.get("sec-fetch-site") === "cross-site") return errorResponse(invalid, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return errorResponse(invalid, 415);
  }
  const bodyDeadline = AbortSignal.timeout(2000);
  let input: unknown;
  try {
    if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) return errorResponse(invalid, 413);
    input = await readBoundedJson(request.body, MAX_REQUEST_BYTES, AbortSignal.any([request.signal, bodyDeadline]));
  } catch (error) {
    return errorResponse(invalid, bodyDeadline.aborted ? 408 : error instanceof JsonBodyTooLarge ? 413 : 400);
  }
  const parsed = routeRequest.safeParse(input);
  if (!parsed.success) return errorResponse(invalid, 400);
  if (distanceKm(HUAMANGA_CENTER, parsed.data.destination) > 45
    || distanceKm(parsed.data.origin, parsed.data.destination) > 150) {
    return errorResponse("La ubicación está demasiado lejos para calcular una ruta local.", 422);
  }

  const base = process.env.OSRM_BASE_URL || (process.env.NODE_ENV !== "production" ? DEFAULT_OSRM_BASE : null);
  if (!base) return errorResponse(unavailable, 503);
  let release: (() => void) | null = null;
  const upstreamDeadline = AbortSignal.timeout(6500);
  try {
    const url = buildOsrmUrl(base, parsed.data);
    const demo = url.hostname === "routing.openstreetmap.de";
    if (demo && process.env.NODE_ENV === "production") return errorResponse(unavailable, 503);
    release = demo ? reserveDemoRoute() : reserveRoute();
    if (!release) return errorResponse(unavailable, 429);
    const signal = AbortSignal.any([request.signal, upstreamDeadline]);
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      headers: { "User-Agent": "GASOPE-Ayacucho/1.0 (fuel price comparator)" },
      signal,
    });
    if (response.status !== 400 && !response.ok) {
      void response.body?.cancel().catch(() => {});
      return errorResponse(unavailable, response.status === 429 ? 503 : 502);
    }
    const result = osrmResponse.safeParse(await readBoundedJson(response.body, MAX_RESPONSE_BYTES, signal));
    if (!result.success) return errorResponse(unavailable, 502);
    if (result.data.code !== "Ok") {
      return errorResponse("No se encontró una ruta por carretera hasta este grifo.", 404);
    }
    return Response.json(result.data.routes[0], { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(unavailable, upstreamDeadline.aborted ? 504 : 502);
  } finally {
    release?.();
  }
}
