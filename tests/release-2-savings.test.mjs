import test from "node:test";
import assert from "node:assert/strict";
import { convertFuel, explainSavings, medianFuelPrice, rankSavings } from "../src/lib/release-2/savings.ts";
import { readRoadTable } from "../src/lib/fuel-prices/routes.ts";

const road = (distanceKm, returnKm = distanceKm) => ({ distanceKm, durationMinutes: 8, returnKm, returnMinutes: returnKm === null ? null : 12 });
const settings = { mode: "volume", amount: 5, inputUnit: "gal", priceUnit: "gal", efficiency: 35, referencePrice: 15, maxKm: 20, roundTrip: false };
const a = { id: "A", price: 14.5, road: road(10, 12) };
const b = { id: "B", price: 15, road: road(1, 2) };

test("usa la mediana de precios válidos y conserva la precisión en céntimos", () => {
  const published = [995, 14.25, 14.75, 15.25, 15.75];
  assert.equal(medianFuelPrice(published), 15.25);
  assert.equal(medianFuelPrice([0, -1, Infinity, NaN, 14.24, 14.25]), 14.25);
  assert.equal(medianFuelPrice([]), null);
  assert.deepEqual(published, [995, 14.25, 14.75, 15.25, 15.75]);
});

test("recomienda B por costo total y reproduce el ejemplo del informe", () => {
  const ranked = rankSavings([a, b], settings);
  assert.deepEqual(ranked.map(row => [row.id, row.total.toFixed(2)]), [["B", "75.43"], ["A", "76.79"]]);
});

test("explica el ahorro frente a la alternativa y señala si el trayecto toma más tiempo", () => {
  const slowerButCloser = { ...b, road: { ...b.road, durationMinutes: 23 } };
  const advice = explainSavings(rankSavings([a, slowerButCloser], settings), "volume");
  assert.equal(advice.alternativeId, "A");
  assert.equal(advice.amount.toFixed(2), "1.36");
  assert.equal(advice.cheaperFuelFarther, true);
  assert.equal(advice.additionalMinutes, 15);
  assert.equal(explainSavings(rankSavings([b], settings), "volume"), null);
});

test("cantidad, rendimiento y precios cambian el ganador con las mismas rutas", () => {
  assert.equal(rankSavings([a, b], { ...settings, amount: 12 })[0].id, "A");
  assert.equal(rankSavings([a, b], { ...settings, efficiency: 100 })[0].id, "A");
  assert.equal(rankSavings([{ ...a, price: 10 }, b], settings)[0].id, "A");
});

test("convierte litros y galones, con rendimiento por unidad del precio", () => {
  assert.equal(convertFuel(1, "gal", "L"), 3.785411784);
  assert.equal(convertFuel(3.785411784, "L", "gal"), 1);
  assert.ok(Number.isNaN(convertFuel(1, "m³", "L")));
  assert.equal(rankSavings([b], { ...settings, inputUnit: "L", amount: 3.785411784 })[0].supplyCost, 15);
});

test("presupuesto fijo separa desplazamiento, combustible adquirido y beneficio neto", () => {
  const [best] = rankSavings([a, b], { ...settings, mode: "budget", amount: 75 });
  assert.equal(best.id, "B");
  assert.equal(best.total, 75);
  assert.equal(best.volume, (75 - best.travelCost) / 15);
  assert.deepEqual(rankSavings([a], { ...settings, mode: "budget", amount: 1 }), []);
});

test("ida y vuelta usa la ruta de retorno y excluye un retorno ausente", () => {
  const ranked = rankSavings([a, b, { ...b, id: "C", road: road(0, null) }], { ...settings, roundTrip: true });
  assert.deepEqual(ranked.map(row => row.id), ["B", "A"]);
  assert.equal(ranked[0].consumed, 3 / 35);
  assert.equal(ranked[0].travelMinutes, 20);
  assert.deepEqual(rankSavings([{ ...b, road: { ...b.road, returnMinutes: null } }], { ...settings, roundTrip: true }), []);
});

test("descarta inválidos, distancias fuera de rango y estaciones sin ruta", () => {
  assert.deepEqual(rankSavings([a, b], { ...settings, efficiency: 0 }), []);
  assert.deepEqual(rankSavings([a, b], { ...settings, amount: Infinity }), []);
  assert.deepEqual(rankSavings([a, { ...b, road: undefined }, { ...b, price: -1 }], { ...settings, maxKm: 5 }), []);
});

test("resuelve empates por distancia, precio e identificador estable", () => {
  assert.deepEqual(rankSavings([{ ...b, id: "Z" }, b], settings).map(row => row.id), ["B", "Z"]);
});

test("OSRM conserva la dirección, la duración y las rutas ausentes", () => {
  assert.deepEqual(readRoadTable({
    code: "Ok",
    distances: [[0, 1000, null], [2000, 0, null], [null, null, 0]],
    durations: [[0, 60, null], [120, 0, null], [null, null, 0]],
  }, 2), [{ distanceKm: 1, durationMinutes: 1, returnKm: 2, returnMinutes: 2 }, null]);
  assert.throws(() => readRoadTable({ code: "Ok", distances: [[0]], durations: [[0]] }, 2));
});
