import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FUELS, HUAMANGA_CENTER } from "../src/lib/fuel-prices/comparator.ts";
import { drivingRoute } from "../src/lib/fuel-prices/routes.ts";
import { demoStations } from "./fuel-prices-demo-data.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const workingRoot = resolve(root, ".next", "cache");
const host = "127.0.0.1";
const port = Number(process.env.RELEASE_2_DEMO_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Puerto inválido para la demostración.");
const demoOrigin = `http://${host}:${port}`;
const fixtureRoutes = JSON.parse(await readFile(new URL("./fuel-prices-demo-routes.json", import.meta.url), "utf8"));
const stationPair = ({ longitude, latitude }) => `${longitude.toFixed(6)},${latitude.toFixed(6)}`;
const routes = new Map(demoStations.map((station) => [
  `${stationPair(HUAMANGA_CENTER)};${stationPair(station)}`,
  drivingRoute.parse(fixtureRoutes[station.id]),
]));
const demoUpdatedAt = new Date().toISOString();

function respond(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

const api = createServer(async (request, response) => {
  if (request.headers.origin && request.headers.origin !== demoOrigin) {
    respond(response, 403, { message: "Solo disponible para la demostración local." });
    return;
  }
  response.setHeader("Access-Control-Allow-Origin", demoOrigin);
  response.setHeader("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info, accept-profile, content-profile");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }
  const url = new URL(request.url ?? "/", demoOrigin);
  if (url.pathname === "/auth/v1/user") {
    respond(response, 401, { message: "La demostración no usa cuentas." });
    return;
  }
  const routePrefix = "/osrm/route/v1/driving/";
  const tablePrefix = "/osrm/table/v1/driving/";
  if (request.method === "GET" && url.pathname.startsWith(tablePrefix)) {
    const points = url.pathname.slice(tablePrefix.length).split(";");
    const matrix = (metric) => points.map((from, row) => points.map((to, column) =>
      row === column ? 0 : routes.get(`${from};${to}`)?.[metric] ?? null));
    respond(response, 200, { code: "Ok", distances: matrix("distance"), durations: matrix("duration") });
    return;
  }
  if (request.method === "GET" && url.pathname.startsWith(routePrefix)) {
    const route = routes.get(url.pathname.slice(routePrefix.length));
    respond(response, route ? 200 : 400, route ? { code: "Ok", routes: [route] } : { code: "NoRoute" });
    return;
  }
  if (request.method !== "POST" || url.pathname !== "/rest/v1/rpc/get_public_fuel_prices") {
    respond(response, 404, { message: "Ruta no disponible en la demostración." });
    return;
  }
  try {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 1024) {
        respond(response, 413, { message: "Consulta demasiado grande." });
        return;
      }
    }
    const { requested_fuel: fuel } = JSON.parse(body);
    if (!FUELS.includes(fuel)) {
      respond(response, 400, { message: "Combustible inválido." });
      return;
    }
    const cursor = url.searchParams.get("station_id")?.replace(/^gt\./, "") ?? "";
    const results = demoStations.flatMap(({ id, offers, ...station }) => {
      const offer = offers.find(([type]) => type === fuel);
      if (!offer || id <= cursor) return [];
      return [{ ...station, station_id: id, address: "Punto ficticio de demostración",
        price: offer[1], in_stock: offer[2], updated_at: demoUpdatedAt }];
    });
    respond(response, 200, results);
  } catch {
    if (!response.headersSent) respond(response, 400, { message: "Consulta inválida." });
  }
});

await mkdir(workingRoot, { recursive: true });
const workingCopy = await mkdtemp(join(workingRoot, "precios-demo-"));
let next;
function stopNext() {
  if (!next?.pid || next.exitCode !== null || next.signalCode) return;
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    next.kill("SIGTERM");
  }
}
try {
  // Se copian solo fuentes y configuración de Next. Los archivos de entorno quedan fuera.
  for (const entry of ["src", "public", "AGENTS.md", "package.json", "next.config.ts", "tsconfig.json"]) {
    await cp(join(root, entry), join(workingCopy, entry), { recursive: true });
  }
  await writeFile(join(workingCopy, "public", "demo-map-grid.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs><pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#becfc2"/></pattern></defs><rect width="256" height="256" fill="#dce8de"/><rect width="256" height="256" fill="url(#g)"/></svg>');
  api.listen(0, host);
  await once(api, "listening");
  const apiOrigin = `http://${host}:${api.address().port}`;
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    !/supabase|postgres|database_url|osrm|gasope_precios|^node_env$/i.test(name)));
  Object.assign(env, {
    NODE_ENV: "development",
    GASOPE_PRECIOS_LOCAL_DEMO: "1",
    NEXT_PUBLIC_SUPABASE_URL: apiOrigin,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo-local-key-not-a-credential",
    OSRM_BASE_URL: `${apiOrigin}/osrm`,
    NEXT_TELEMETRY_DISABLED: "1",
  });
  next = spawn(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "dev", workingCopy,
    "--hostname", host, "--port", String(port)], { cwd: root, env, stdio: "inherit", windowsHide: true });
  process.once("SIGINT", stopNext);
  process.once("SIGTERM", stopNext);
  console.log(`Demostración local (datos ficticios): ${demoOrigin}/precios`);
  const [code] = await once(next, "exit");
  if (code && !next.signalCode) process.exitCode = code;
} finally {
  process.removeListener("SIGINT", stopNext);
  process.removeListener("SIGTERM", stopNext);
  stopNext();
  api.closeAllConnections();
  api.close();
  const expectedPrefix = join(workingRoot, "precios-demo-");
  if (workingCopy.startsWith(expectedPrefix) && !workingCopy.slice(expectedPrefix.length).includes(sep)) {
    await rm(workingCopy, { recursive: true, force: true, maxRetries: 3 }).catch(() => {
      console.error("La copia de demostración quedó en .next para limpieza posterior.");
    });
  }
}
