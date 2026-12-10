import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_DIR ?? "playwright-core");
const demoUrl = process.env.RELEASE_2_DEMO_URL ?? "http://127.0.0.1:3100";
const appUrl = process.env.RELEASE_2_APP_URL ?? "http://127.0.0.1:3000";
for (const url of [demoUrl, appUrl]) {
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname), "La prueba solo admite servidores locales.");
}
const evidence = process.env.RELEASE_2_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.CHROME_BIN ? undefined : "chrome",
  executablePath: process.env.CHROME_BIN,
  headless: true,
});
const errors = [];
const screenshotStyle = "nextjs-portal { visibility: hidden; }";
try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  desktop.on("pageerror", error => errors.push(error.stack ?? error.message));
  await desktop.goto(`${demoUrl}/precios`);
  const listing = desktop.getByRole("region", { name: "Listado de grifos" });
  await listing.getByRole("button", { name: /DEMO · Horizonte/ }).waitFor();
  const search = desktop.getByRole("searchbox", { name: "Buscar grifo" });
  await search.fill("ningún resultado de prueba");
  await listing.getByText("No encontramos grifos publicados con estos filtros.").waitFor();
  await search.fill("");
  const assistant = desktop.getByRole("region", { name: "Asistente de abastecimiento" });
  const desktopMap = desktop.getByRole("region", { name: "Mapa de grifos" });
  assert.equal(await desktop.getByRole("button", { name: "Asistente de abastecimiento", exact: true }).count(), 0);
  const fuelSelect = assistant.getByRole("combobox", { name: /^Combustible/ });
  await fuelSelect.selectOption("DIESEL");
  await listing.getByRole("button", { name: /DEMO · Colibrí/ }).waitFor();
  assert.equal(await listing.getByRole("button", { name: /DEMO · Horizonte/ }).count(), 0);
  await fuelSelect.selectOption("REGULAR");
  await desktop.getByText("Filtros y ubicación manual").click();
  await desktop.getByRole("combobox", { name: /Distrito/i }).selectOption("Ayacucho");
  await listing.getByRole("button", { name: /DEMO · Horizonte/ }).waitFor();
  await desktop.getByRole("combobox", { name: /Distrito/i }).selectOption("");
  await desktop.getByText("Filtros y ubicación manual").click();

  const recommendation = assistant.getByRole("article", { name: "Grifo recomendado" });
  await assistant.getByText("Indica tu punto de partida para comparar por carretera.").waitFor();
  assert.equal(await recommendation.count(), 0);
  const roadUrl = "/api/precios/distancias";
  let requests = 0;
  desktop.on("request", request => { if (request.url().endsWith(roadUrl)) requests += 1; });
  await assistant.getByRole("button", { name: "Usar mi GPS" }).click();
  await recommendation.getByText("DEMO · Quinua", { exact: true }).waitFor();
  await desktopMap.locator(".gas-map-flag-recommended").first().waitFor();
  await desktopMap.locator(".gas-map-flag-cheapest").first().waitFor();
  await desktopMap.locator(".gas-map-flag-nearest").first().waitFor();
  assert.equal(requests, 1);
  const mapBounds = await desktopMap.boundingBox();
  const assistantBounds = await assistant.boundingBox();
  assert.ok(mapBounds.x > assistantBounds.x + assistantBounds.width, "El mapa debe quedar a la derecha del asistente.");
  const total = recommendation.locator("dd").first();
  const initialTotal = await total.innerText();
  await assistant.getByLabel("Galones a comprar").fill("7");
  assert.notEqual(await total.innerText(), initialTotal);
  const afterQuantity = await total.innerText();
  await assistant.getByRole("combobox", { name: /^Vehículo/ }).selectOption("Motocicleta");
  assert.equal(await assistant.getByLabel("Rendimiento (km/gal)").inputValue(), "105");
  assert.notEqual(await total.innerText(), afterQuantity);
  await assistant.getByRole("button", { name: "Presupuesto", exact: true }).click();
  const budget = assistant.getByLabel("Presupuesto (S/)");
  await budget.fill("80");
  await recommendation.getByText("S/ 80.00", { exact: true }).waitFor();
  assert.equal(requests, 1, "Los importes, el modo y el vehículo deben reutilizar la tabla de rutas.");
  await fuelSelect.selectOption("PREMIUM");
  await recommendation.getByText(/S\/ 16\.10 por galón/).waitFor();
  assert.equal(requests, 1, "Cambiar de combustible reutiliza las rutas de las mismas coordenadas.");
  await fuelSelect.selectOption("REGULAR");
  await recommendation.getByText(/S\/ 13\.90 por galón/).waitFor();

  await assistant.getByRole("button", { name: "Elegir en el mapa" }).click();
  const mapSurface = desktopMap.locator(".leaflet-container");
  await mapSurface.click({ position: { x: 110, y: 80 } });
  await assistant.getByText(/Ningún grifo tiene una ruta compatible/).waitFor();
  assert.equal(await recommendation.count(), 0);
  assert.equal(requests, 2);
  await assistant.getByRole("button", { name: "Usar mi GPS" }).click();
  await recommendation.getByText("DEMO · Quinua", { exact: true }).waitFor();
  assert.equal(requests, 2, "Volver al origen anterior reutiliza las rutas guardadas.");

  const { promise: release, resolve: releaseRequest } = Promise.withResolvers();
  const roadPattern = "**/api/precios/distancias";
  const stallRoute = async route => {
    await release;
    await route.continue().catch(() => {});
  };
  await desktop.route(roadPattern, stallRoute);
  try {
    await assistant.getByRole("button", { name: "Elegir en el mapa" }).click();
    await assistant.getByText("Ingresar coordenadas", { exact: true }).click();
    await assistant.getByLabel("Latitud").fill("-13.162");
    await assistant.getByLabel("Longitud").fill("-74.227");
    const delayedRequest = desktop.waitForRequest(request => request.url().endsWith(roadUrl));
    await assistant.getByRole("button", { name: "Usar este punto" }).click();
    await delayedRequest;
    const aborted = desktop.waitForEvent("requestfailed", request => request.url().endsWith(roadUrl));
    await assistant.getByRole("button", { name: "Usar mi GPS" }).click();
    await recommendation.getByText("DEMO · Quinua", { exact: true }).waitFor();
    assert.match((await aborted).failure()?.errorText ?? "", /ABORTED/i);
  } finally {
    releaseRequest();
    await desktop.unroute(roadPattern, stallRoute);
  }
  if (evidence) await desktop.screenshot({ path: join(evidence, "mapa-escritorio.png"), fullPage: true, style: screenshotStyle });
  await desktopMap.locator('[title^="DEMO · Horizonte"]').click();
  await desktop.getByRole("region", { name: "Ficha de DEMO · Horizonte" }).waitFor();

  await desktop.route("**/rest/v1/rpc/get_public_fuel_prices**", async route => {
    if (route.request().method() === "OPTIONS") return route.continue();
    await route.fulfill({ json: [], headers: { "Access-Control-Allow-Origin": demoUrl } });
  });
  await fuelSelect.selectOption("GNV");
  await assistant.getByText(/No hay combustible disponible/).waitFor();
  assert.equal(await recommendation.count(), 0);
  console.log("OK · Filtros, panel junto al mapa, cambios automáticos, caché de rutas y estados vacíos");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  mobile.on("pageerror", error => errors.push(error.stack ?? error.message));
  await mobile.goto(`${demoUrl}/precios`);
  const mobileListing = mobile.getByRole("region", { name: "Listado de grifos" });
  await mobileListing.getByRole("button", { name: /DEMO · Horizonte/ }).waitFor();
  await mobile.getByRole("button", { name: "Usar mi ubicación GPS" }).click();
  const map = mobile.getByRole("region", { name: "Mapa de grifos" });
  const marker = map.locator('[title^="DEMO · Horizonte"]');
  if (await marker.count()) await marker.click();
  else await mobileListing.getByRole("button", { name: /DEMO · Horizonte/ }).click();
  const detail = mobile.getByRole("region", { name: "Ficha de DEMO · Horizonte" });
  await detail.waitFor();
  const routePattern = "**/api/precios/ruta";
  await mobile.route(routePattern, route => route.abort("failed"));
  await detail.getByRole("button", { name: "Cómo llegar", exact: true }).click();
  await detail.getByText(/No pudimos conectar con el servicio de rutas/).waitFor();
  await mobile.unroute(routePattern);
  const routeResponse = mobile.waitForResponse(response => response.url().endsWith("/api/precios/ruta"));
  await detail.getByRole("button", { name: "Cómo llegar", exact: true }).click();
  assert.equal((await routeResponse).status(), 200);
  await detail.getByText(/km por carretera/).waitFor();
  assert.match(await detail.getByRole("link", { name: /Google Maps/ }).getAttribute("href"), /google\.com\/maps\/dir/);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "La vista móvil se desborda.");
  if (evidence) await mobile.screenshot({ path: join(evidence, "ficha-movil.png"), style: screenshotStyle });
  await detail.getByRole("button", { name: "Calcular ahorro" }).click();
  const mobileAssistant = mobile.getByRole("region", { name: "Asistente de abastecimiento" });
  const mobileRecommendation = mobileAssistant.getByRole("article", { name: "Grifo recomendado" });
  await mobileRecommendation.waitFor();
  await mobileAssistant.getByText("Comparación de grifos", { exact: true }).click();
  await mobileAssistant.getByText(/Consumo .* Viaje .* Compra .* Total/).first().waitFor();
  await mobileRecommendation.getByRole("button", { name: "Cómo llegar", exact: true }).click();
  await map.locator('.leaflet-overlay-pane path[stroke="#2563eb"]').waitFor();
  await mobile.getByRole("region", { name: "Ficha de DEMO · Quinua" }).getByRole("button", { name: "Calcular ahorro" }).click();
  await mobileAssistant.getByRole("button", { name: "Presupuesto", exact: true }).click();
  await mobileRecommendation.getByText(/Con el saldo compras/).waitFor();
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "La calculadora móvil se desborda.");
  if (evidence) await mobile.screenshot({ path: join(evidence, "ahorro-movil.png"), fullPage: true, style: screenshotStyle });
  await mobileAssistant.getByText("Opciones avanzadas", { exact: true }).click();
  await mobileAssistant.getByRole("combobox", { name: /Recorrido/ }).selectOption("round");
  await mobileAssistant.getByText(/Ningún grifo tiene una ruta compatible/).waitFor();
  assert.equal(await mobileRecommendation.count(), 0);
  await mobile.getByRole("button", { name: "Asistente de abastecimiento", exact: true }).click();
  assert.equal(await mobileAssistant.isVisible(), false);
  await map.waitFor();
  console.log("OK · Chrome móvil, panel desplegable, ruta recomendada y retorno no disponible");

  const live = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  live.on("pageerror", error => errors.push(error.stack ?? error.message));
  await live.addInitScript(() => Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
    value: (_success, onError) => onError({ code: 1, message: "Denegación de prueba" }),
  }));
  await live.goto(appUrl);
  await live.waitForURL(url => url.pathname === "/precios");
  await live.getByRole("heading", { name: "Encuentra dónde abastecerte" }).waitFor();
  assert.equal(await live.getByText(/Demostración local con datos/).count(), 0);
  const liveAssistant = live.getByRole("region", { name: "Asistente de abastecimiento" });
  let tableRequests = 0;
  await live.route("**/api/precios/distancias", async route => {
    tableRequests += 1;
    const { destinations } = route.request().postDataJSON();
    await route.fulfill({ json: destinations.map(() => ({ distanceKm: 1, durationMinutes: 4, returnKm: 1, returnMinutes: 4 })) });
  });
  await liveAssistant.getByRole("button", { name: "Usar mi GPS" }).click();
  await liveAssistant.getByText(/No pudimos obtener tu ubicación/).waitFor();
  await live.getByRole("region", { name: "Mapa de grifos" }).getByText(/Toca el mapa para fijar tu punto/).waitFor();
  await liveAssistant.getByText("Ingresar coordenadas", { exact: true }).click();
  await liveAssistant.getByLabel("Latitud").fill("-13.1606");
  await liveAssistant.getByLabel("Longitud").fill("-74.2258");
  await liveAssistant.getByRole("button", { name: "Usar este punto" }).click();
  await liveAssistant.getByText(/Origen seleccionado · -13.1606, -74.2258/).waitFor();
  const liveBest = liveAssistant.getByRole("article", { name: "Grifo recomendado" });
  await liveBest.waitFor();
  const previousName = await liveBest.getByRole("heading").innerText();
  let updatedId;
  let updatedName;
  await live.route("**/rest/v1/rpc/get_public_fuel_prices**", async route => {
    if (route.request().method() === "OPTIONS") return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const prices = await response.json();
    const candidate = updatedId ? prices.find(row => row.station_id === updatedId) : prices.find(row => row.in_stock && row.name !== previousName);
    if (candidate) {
      updatedId = candidate.station_id;
      updatedName = candidate.name;
      candidate.price = 0.01;
    }
    await route.fulfill({ response, json: prices });
  });
  await live.bringToFront();
  const updatedPrices = live.waitForResponse(response => response.ok() && response.url().includes("/rpc/get_public_fuel_prices"));
  await live.evaluate(() => window.dispatchEvent(new Event("online")));
  await updatedPrices;
  assert.ok(updatedName, "Se necesita otra estación publicada con stock para simular el cambio de precio.");
  await liveBest.getByRole("heading", { name: updatedName, exact: true }).waitFor();
  assert.equal(tableRequests, 1, "Actualizar el precio no debe provocar otra consulta de rutas.");
  console.log("OK · Cambio de precio simulado con recálculo automático y rutas reutilizadas");
  await live.goto(`${appUrl}/super-admin/release-2`);
  await live.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/super-admin/release-2");
  await live.goto(`${appUrl}/perfil`);
  await live.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/perfil");
  await live.goto(`${appUrl}/publicidad`);
  await live.getByRole("link", { name: "Iniciar sesión para registrar un anuncio" }).waitFor();
  console.log("OK · Acceso anónimo en localhost, redirección de rutas privadas y acceso a publicidad");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
