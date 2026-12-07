import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildOsrmUrl, createRouteLimiter, JsonBodyTooLarge, osrmResponse, readBoundedJson, routeRequest } from "../src/lib/fuel-prices/routes.ts";
import {
  comparePrices, distanceKm, formatFuelPrice, formatPriceUpdate, fuelUnit, FUELS,
} from "../src/lib/fuel-prices/comparator.ts";
import { demoStations } from "./fuel-prices-demo-data.mjs";

const origin = { latitude: -13.16, longitude: -74.22 };
const station = (station_id, district, price, longitude, in_stock = true) => ({
  station_id, district, price, longitude, in_stock,
  latitude: origin.latitude,
  name: station_id,
  address: "Dirección de prueba",
  updated_at: "2026-01-01T04:00:00Z",
});
const rows = [
  station("lejano", "Ayacucho", 12, -74.27),
  station("cercano", "San Juan Bautista", 14, -74.221),
  station("agotado", "Ayacucho", 10, -74.222, false),
];
const ids = (values) => values.map((value) => value.station_id);

test("filtra por distrito y stock y mantiene un estado vacío", () => {
  assert.deepEqual(ids(comparePrices(rows, "Ayacucho", true, "price", null)), ["lejano"]);
  assert.deepEqual(ids(comparePrices(rows, "Ayacucho", false, "price", null)), ["agotado", "lejano"]);
  assert.deepEqual(comparePrices(rows, "Carmen Alto", false, "price", null), []);
});

test("distingue menor precio de cercanía y conserva el orden por precio sin GPS", () => {
  assert.deepEqual(ids(comparePrices(rows, "", true, "price", origin)), ["lejano", "cercano"]);
  assert.deepEqual(ids(comparePrices(rows, "", true, "distance", origin)), ["cercano", "lejano"]);
  assert.deepEqual(ids(comparePrices(rows, "", true, "distance", null)), ["lejano", "cercano"]);
  assert.equal(comparePrices(rows, "", true, "distance", null)[0].distanceKm, null);
  assert.equal(distanceKm(origin, origin), 0);
  assert.ok(distanceKm(origin, rows[1]) > 0.1 && distanceKm(origin, rows[1]) < 0.12);
});

test("formatea soles, unidades vehiculares y fechas en Perú", () => {
  assert.equal(formatFuelPrice(14.5), "S/ 14.50");
  assert.deepEqual(FUELS.map(fuelUnit), ["galón", "galón", "galón", "galón", "m³"]);
  assert.match(formatPriceUpdate(rows[0].updated_at), /31\/12\/2(?:0)?5/);
});

test("valida coordenadas y construye la solicitud OSRM en orden longitud, latitud", () => {
  const destination = { latitude: -13.17, longitude: -74.23 };
  assert.equal(routeRequest.safeParse({ origin, destination }).success, true);
  assert.equal(routeRequest.safeParse({ origin, destination: { ...destination, latitude: 91 } }).success, false);
  assert.equal(routeRequest.safeParse({ origin, destination, endpoint: "https://example.invalid" }).success, false);
  const url = buildOsrmUrl("https://example.invalid/routed-car/", { origin, destination });
  assert.equal(url.pathname, "/routed-car/route/v1/driving/-74.220000,-13.160000;-74.230000,-13.170000");
  assert.equal(url.searchParams.get("overview"), "simplified");
  assert.equal(url.searchParams.get("geometries"), "geojson");
});

test("reconoce rutas, destinos sin cobertura y respuestas inválidas", () => {
  const route = { distance: 1500, duration: 300, geometry: { type: "LineString", coordinates: [[-74, -13], [-74.01, -13.01]] } };
  assert.equal(osrmResponse.safeParse({ code: "Ok", routes: [route] }).success, true);
  assert.equal(osrmResponse.safeParse({ code: "NoRoute" }).success, true);
  assert.equal(osrmResponse.safeParse({ code: "NoSegment" }).success, true);
  assert.equal(osrmResponse.safeParse({ code: "Ok", routes: [] }).success, false);
  assert.equal(osrmResponse.safeParse({ code: "Ok", routes: [route, route] }).success, false);
  assert.equal(osrmResponse.safeParse({ code: "Ok", routes: [{ ...route, duration: -1 }] }).success, false);
});

test("restringe esquemas, credenciales y parámetros del origen OSRM", () => {
  const request = { origin, destination: origin };
  for (const value of ["file:///data", "https://guest:secret@example.invalid", "https://example.invalid/?q=1", "https://example.invalid/#url"]) {
    assert.throws(() => buildOsrmUrl(value, request), TypeError);
  }
});

test("limita arranques por segundo y concurrencia de rutas", () => {
  const reserve = createRouteLimiter(2, 1);
  const first = reserve(0);
  assert.equal(reserve(50), null);
  first();
  reserve(100)();
  assert.equal(reserve(999), null);
  reserve(1000)();
  assert.equal(reserve(1001), null);
  assert.equal(typeof reserve(1100), "function");
});

test("lee JSON acotado y cancela un cuerpo demasiado grande o sin respuesta", async () => {
  const stop = new AbortController();
  assert.deepEqual(await readBoundedJson(new Response('{"valid":true}').body, 20, stop.signal), { valid: true });
  await assert.rejects(readBoundedJson(new Response("x".repeat(21)).body, 20, stop.signal), JsonBodyTooLarge);
  await assert.rejects(readBoundedJson(new Response("{").body, 20, stop.signal), SyntaxError);
  let cancelled = false;
  const slowBody = new ReadableStream({ cancel() { cancelled = true; } });
  const pending = readBoundedJson(slowBody, 20, stop.signal);
  stop.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(cancelled, true);
});

test("la demostración cubre los cinco distritos, el catálogo y rutas explícitamente ficticias", () => {
  const routes = JSON.parse(readFileSync(new URL("./fuel-prices-demo-routes.json", import.meta.url), "utf8"));
  assert.equal(new Set(demoStations.map((station) => station.district)).size, 5);
  const offers = demoStations.flatMap((station) => station.offers);
  assert.deepEqual(new Set(offers.map(([fuel]) => fuel)), new Set(FUELS));
  assert.ok(offers.some(([, , stock]) => !stock));
  assert.ok(offers.some(([, , stock]) => stock));
  assert.equal(Object.keys(routes).length, demoStations.length);
  for (const station of demoStations) {
    assert.match(station.name, /^DEMO · /);
    assert.equal(osrmResponse.safeParse({ code: "Ok", routes: [routes[station.id]] }).success, true);
  }
});
