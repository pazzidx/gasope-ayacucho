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
  await desktop.getByRole("button", { name: "Diésel", exact: true }).click();
  await listing.getByRole("button", { name: /DEMO · Colibrí/ }).waitFor();
  assert.equal(await listing.getByRole("button", { name: /DEMO · Horizonte/ }).count(), 0);
  await desktop.getByRole("button", { name: "Regular", exact: true }).click();
  await desktop.getByText("Filtros y ubicación manual").click();
  await desktop.getByRole("combobox", { name: /Distrito/i }).selectOption("Ayacucho");
  await listing.getByRole("button", { name: /DEMO · Horizonte/ }).waitFor();
  assert.equal(await listing.getByRole("button", { name: /DEMO · Colibrí/ }).count(), 0);
  await desktop.getByRole("combobox", { name: /Distrito/i }).selectOption("");
  await desktop.getByText("Filtros y ubicación manual").click();
  await desktop.getByRole("button", { name: "Usar mi ubicación GPS" }).click();
  const routeLabel = listing.getByText(/km por carretera/).first();
  await routeLabel.waitFor();
  if (evidence) await desktop.screenshot({ path: join(evidence, "mapa-escritorio.png"), fullPage: true, style: screenshotStyle });
  await desktop.getByRole("region", { name: "Mapa de grifos" }).locator('[title^="DEMO · Horizonte"]').click();
  await desktop.getByRole("region", { name: "Ficha de DEMO · Horizonte" }).waitFor();
  console.log("OK · Búsqueda, filtros, estado vacío y distancias de la demostración");

  const origins = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  origins.on("pageerror", error => errors.push(error.stack ?? error.message));
  await origins.goto(`${demoUrl}/precios`);
  await origins.getByRole("region", { name: "Listado de grifos" }).getByRole("button", { name: /DEMO · Horizonte/ }).waitFor();
  await origins.getByRole("button", { name: "Ahorro", exact: true }).click();
  const calculate = origins.getByRole("button", { name: "Calcular mi ahorro" });
  await calculate.click();
  await origins.getByText("Indica tu punto de partida con el GPS o en el mapa.").waitFor();
  await origins.getByRole("button", { name: "Elegir en el mapa" }).click();
  const picker = origins.getByRole("region", { name: "Mapa para elegir el origen" });
  await picker.locator(".leaflet-container").click();
  await origins.getByText(/^Origen seleccionado/).waitFor();
  assert.equal(await origins.getByRole("article", { name: "Grifo recomendado" }).count(), 0);
  await origins.getByRole("button", { name: "Usar mi GPS" }).click();
  await origins.route("**/rest/v1/rpc/get_public_fuel_prices**", async route => {
    if (route.request().method() === "OPTIONS") return route.continue();
    await route.fulfill({ json: [], headers: { "Access-Control-Allow-Origin": demoUrl } });
  });
  await origins.getByRole("combobox", { name: /^Combustible/ }).selectOption("GNV");
  await origins.getByText(/No hay grifos con este combustible disponible/).waitFor();
  console.log("OK · Origen dentro de la calculadora y estados sin ubicación ni stock");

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
  const recommendation = mobile.getByRole("article", { name: "Grifo recomendado" });
  const submit = mobile.getByRole("button", { name: "Calcular mi ahorro" });
  assert.equal(await recommendation.count(), 0);
  await mobile.getByRole("combobox", { name: /^Mi vehículo/ }).selectOption("Motocicleta");
  const efficiency = mobile.getByLabel("Rendimiento estimado (km/gal)");
  assert.equal(await efficiency.inputValue(), "105");
  assert.equal(await mobile.getByLabel("Precio de referencia (S/ por galón)").isVisible(), false);
  await submit.click();
  await recommendation.waitFor();
  for (const metric of ["Precio por galón", "Distancia por carretera", "Costo de desplazamiento", "Costo de compra", "Costo total estimado", "Ahorro estimado"]) {
    await recommendation.getByText(metric, { exact: true }).waitFor();
  }
  await mobile.getByRole("region", { name: "Comparación de grifos" }).waitFor();
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "La calculadora móvil se desborda.");
  const directions = mobile.waitForResponse(response => response.url().endsWith("/api/precios/ruta"));
  await recommendation.getByRole("button", { name: "Cómo llegar", exact: true }).click();
  assert.equal((await directions).status(), 200);
  await mobile.getByRole("button", { name: "Ahorro", exact: true }).click();
  await mobile.getByText("Opciones avanzadas").click();
  assert.equal(await mobile.getByLabel("Precio de referencia (S/ por galón)").inputValue(), "14.90");
  await mobile.getByText("Opciones avanzadas").click();
  await efficiency.fill("35");
  await mobile.getByText("Vuelve a calcular para aplicar los cambios.").waitFor();
  await mobile.getByRole("button", { name: "Por presupuesto", exact: true }).click();
  await submit.click();
  await recommendation.getByText(/Compras .* con el saldo/).waitFor();
  if (evidence) await mobile.screenshot({ path: join(evidence, "ahorro-movil.png"), fullPage: true, style: screenshotStyle });
  await mobile.getByRole("radio", { name: "Ida y vuelta" }).check();
  await submit.click();
  await mobile.getByText(/No hay rutas utilizables dentro del alcance y el presupuesto/).waitFor();
  console.log("OK · Cálculo explícito, referencia estimada, comparación móvil, Cómo llegar y ausencia de retorno");

  const live = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  live.on("pageerror", error => errors.push(error.stack ?? error.message));
  await live.addInitScript(() => Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
    value: (_success, onError) => onError({ code: 1, message: "Denegación de prueba" }),
  }));
  await live.goto(appUrl);
  await live.waitForURL(url => url.pathname === "/precios");
  await live.getByRole("heading", { name: "Encuentra dónde abastecerte" }).waitFor();
  assert.equal(await live.getByText(/Demostración local con datos/).count(), 0);
  await live.getByRole("button", { name: "Usar mi ubicación GPS" }).click();
  await live.getByText(/No pudimos obtener tu ubicación/).waitFor();
  await live.getByText("Filtros y ubicación manual").click();
  await live.getByText("Ingresar coordenadas", { exact: true }).click();
  await live.getByLabel("Latitud").fill("-13.1606");
  await live.getByLabel("Longitud").fill("-74.2258");
  await live.getByRole("button", { name: "Usar este punto" }).click();
  await live.getByText(/Origen · -13.1606, -74.2258/).waitFor();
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
