import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_DIR ?? "playwright-core");
const origin = new URL(process.env.RELEASE_2_APP_URL ?? "http://localhost:3000");
const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
assert.equal(supabaseUrl.origin, "https://irrymydhhgqgryayqcka.supabase.co");

const station = "3e12d68f-c1dd-4cc8-aa55-8722bd4128ed";
const stationName = "[QA R2 8722] ESTACIÓN NO COMERCIAL";
const adName = "[QA R2 8722] ANUNCIO NO COMERCIAL";
const bucket = "gasope-media";
const folder = `stations/${station}`;
const fixtureImage = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z3ACAAPJAciuQPE+AAAAAElFTkSuQmCC", "base64",
);
const credentials = JSON.parse(process.env.GASOPE_R2_QA_INPUT ?? "[]");
const accounts = Object.fromEntries(["grifo", "supervisor", "conductor"].map(kind => {
  const account = credentials.find(entry => entry.email === `gasope-r2-qa-${kind}-8722@example.com`);
  assert.ok(account?.password, `Falta la cuenta QA de ${kind}`);
  return [kind, account];
}));

function client() {
  return createClient(supabaseUrl.origin, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function expectData(result, operation) {
  const { data, error } = await result;
  assert.ok(!error, `${operation}: ${error?.code ?? error?.statusCode ?? "error"}`);
  return data;
}

async function passwordSession(account, expectedRole) {
  const supabase = client();
  const { email, password } = account;
  const { user } = await expectData(supabase.auth.signInWithPassword({ email, password }), "Inicio de sesión QA");
  const profile = await expectData(supabase.from("profiles").select("role").eq("id", user.id).single(), "Rol QA");
  assert.equal(profile.role, expectedRole);
  return { supabase, id: user.id };
}

async function browserSession(browser, account, next, contextOptions) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await page.goto(new URL(`/login?next=${encodeURIComponent(next)}`, origin).href);
  await page.locator("#login-email").fill(account.email);
  await page.locator("#login-password").fill(account.password);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await page.waitForURL(url => url.pathname === next);
  return page;
}

function dateInLima(daysAhead) {
  const date = new Date(Date.now() + daysAhead * 86_400_000);
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima", dateStyle: "short", timeStyle: "short",
  }).format(date).replace(" ", "T");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const anonymous = client();
let owner;
let conductor;
let stage = "identidad de la estación y aislamiento";
try {
  owner = await passwordSession(accounts.grifo, "ADMIN_GRIFO");
  conductor = await passwordSession(accounts.conductor, "CONDUCTOR");
  const record = await expectData(owner.supabase.from("gas_stations").select("id,owner_id,status,name").eq("id", station).single(), "Ficha QA");
  assert.deepEqual(record, { id: station, owner_id: owner.id, status: "PENDIENTE", name: stationName });
  assert.equal(await expectData(anonymous.rpc("release_2_station_is_public", { target: station }), "Visibilidad QA"), false);
  const denied = await expectData(conductor.supabase.from("gas_stations").select("id").eq("id", station), "Aislamiento QA");
  assert.deepEqual(denied, []);
  const report = await conductor.supabase.rpc("report_release_2_station", {
    target: station, report_topic: "HORARIO", notes: "QA R2 8722. Próximo a control privado.",
  });
  assert.equal(report.error?.code, "P0002");
  console.log("OK · Estación QA privada, visible solo para roles autorizados");

  stage = "precio y evento Realtime";
  const page = await browserSession(browser, accounts.grifo, "/admin-grifo/gestion", { viewport: { width: 1440, height: 1000 } });
  const fixture = page.locator("article").filter({ has: page.getByRole("heading", { name: stationName, exact: true }) });
  await fixture.getByText("Precios y stock", { exact: true }).click();
  const regular = fixture.locator("section").filter({ has: page.getByRole("heading", { name: "Regular", exact: true }) });
  const startPrice = await expectData(owner.supabase.from("fuel_prices").select("updated_at").eq("station_id", station).eq("fuel_type", "REGULAR").maybeSingle(), "Precio inicial QA");
  await regular.locator('[name="price"]').fill("17.82");
  let receiveRefresh;
  const refresh = new Promise(resolve => { receiveRefresh = resolve; });
  const channel = anonymous.channel("gasope-public-fuel-prices", { config: { private: false } })
    .on("broadcast", { event: "refresh" }, () => receiveRefresh(true));
  await new Promise((resolve, reject) => {
    channel.subscribe(status => {
      if (status === "SUBSCRIBED") resolve();
      if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) reject(new Error("No se abrió Realtime"));
    }, 8000);
  });
  await regular.getByRole("button", { name: "Guardar precio" }).click();
  await regular.getByRole("status").waitFor();
  const price = await expectData(owner.supabase.from("fuel_prices").select("price,updated_at,updated_by").eq("station_id", station).eq("fuel_type", "REGULAR").single(), "Precio guardado QA");
  assert.equal(price.price, 17.82);
  assert.equal(price.updated_by, owner.id);
  assert.notEqual(price.updated_at, startPrice?.updated_at);
  const timeout = AbortSignal.timeout(8000);
  assert.equal(await Promise.race([refresh, new Promise(resolve => timeout.addEventListener("abort", () => resolve(false), { once: true }))]), true);
  console.log("OK · Precio guardado en Supabase y aviso Realtime recibido");

  stage = "horario";
  await fixture.getByText("Horario, servicios y métodos de pago", { exact: true }).click();
  await fixture.locator('[name="Lunes-open"]').fill("07:15");
  await fixture.locator('[name="Lunes-close"]').fill("21:45");
  const saveHours = fixture.getByRole("button", { name: "Guardar información" });
  await saveHours.click();
  await fixture.getByText("Horarios, servicios y métodos de pago guardados.", { exact: true }).waitFor();
  const { hours } = await expectData(owner.supabase.from("gas_stations").select("hours").eq("id", station).single(), "Horario guardado QA");
  assert.deepEqual(hours.Lunes, { open: "07:15", close: "21:45" });
  console.log("OK · Horario guardado en Supabase");

  stage = "Storage privado";
  await fixture.getByText("Fotografías", { exact: true }).click();
  await fixture.locator('[name="photo"]').setInputFiles({ name: "qa.png", mimeType: "image/png", buffer: fixtureImage });
  await fixture.getByRole("button", { name: "Subir fotografía" }).click();
  await fixture.getByText("Fotografía guardada.", { exact: true }).waitFor();
  const image = fixture.getByRole("img", { name: "Fotografía 1" });
  await image.evaluate(element => element.decode());
  const [object] = await expectData(owner.supabase.storage.from(bucket).list(folder), "Objeto QA");
  assert.ok(object?.name);
  const access = await conductor.supabase.storage.from(bucket).createSignedUrl(`${folder}/${object.name}`, 30);
  assert.ok(access.error && !access.data);
  await fixture.getByRole("button", { name: "Retirar foto 1" }).click();
  await fixture.getByText("Fotografía retirada.", { exact: true }).waitFor();
  assert.deepEqual(await expectData(owner.supabase.storage.from(bucket).list(folder), "Eliminación de objeto QA"), []);
  console.log("OK · Fotografía subida, visualizada, protegida y retirada");

  stage = "publicidad futura";
  await page.goto(new URL("/publicidad", origin).href);
  const prior = await expectData(owner.supabase.from("route_ads").select("id,review_status").eq("business_name", adName).maybeSingle(), "Anuncio QA anterior");
  if (!prior) {
    await page.locator('[name="ad_name"]').fill(adName);
    await page.locator('[name="ad_address"]').fill("Dirección sintética QA R2 8722");
    await page.locator('[name="ad_lat"]').fill("-13.1601");
    await page.locator('[name="ad_lng"]').fill("-74.2257");
    await page.locator('[name="ad_starts"]').fill(dateInLima(30));
    await page.locator('[name="ad_ends"]').fill(dateInLima(31));
    await page.getByRole("button", { name: "Enviar solicitud", exact: true }).click();
    await page.getByRole("heading", { name: adName }).waitFor();
  }
  const supervisor = await browserSession(browser, accounts.supervisor, "/super-admin/publicidad", {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  const ad = supervisor.locator("article").filter({ has: supervisor.getByRole("heading", { name: adName, exact: true }) });
  await ad.waitFor();
  const approvedAd = await expectData(owner.supabase.from("route_ads").select("id,starts_at").eq("business_name", adName).single(), "Vigencia QA");
  assert.ok(Date.parse(approvedAd.starts_at) > Date.now() + 86_400_000, "El anuncio QA debe permanecer fuera de vigencia");
  for (const decision of ["APROBADO", "SUSPENDIDO"]) {
    await ad.locator('[name="decision"]').selectOption(decision);
    await ad.locator('[name="notes"]').fill("Prueba QA R2 8722. Anuncio futuro no comercial.");
    await ad.getByRole("button", { name: "Guardar decisión", exact: true }).click();
    await ad.getByText(decision, { exact: true }).waitFor();
    const published = await expectData(anonymous.rpc("get_release_2_ads"), "Visibilidad del anuncio QA");
    assert.ok(!published.some(item => item.id === approvedAd.id));
  }
  console.log("OK · Anuncio registrado, aprobado en futuro y suspendido desde el panel móvil sin publicarlo");

  stage = "paneles de suscripciones";
  await page.goto(new URL("/suscripciones", origin).href);
  await page.getByRole("heading", { name: "Planes para grifos de Huamanga" }).waitFor();
  await supervisor.goto(new URL("/super-admin/release-2", origin).href);
  await supervisor.getByRole("heading", { name: "Configuración comercial y transparencia" }).waitFor();
  assert.equal(await expectData(anonymous.rpc("release_2_station_is_public", { target: station }), "Visibilidad final QA"), false);
  console.log("OK · Panel de suscripciones de grifo y supervisión disponibles");
} catch (error) {
  console.error(`QA R2 · ${stage} · ${error.name}`);
  process.exitCode = 1;
} finally {
  if (owner) {
    const media = owner.supabase.storage.from(bucket);
    const { data, error } = await media.list(folder);
    if (!error && data?.length) {
      const removal = await media.remove(data.map(({ name }) => `${folder}/${name}`));
      if (removal.error) process.exitCode = 1;
    }
    await owner.supabase.auth.signOut({ scope: "local" });
  }
  if (conductor) await conductor.supabase.auth.signOut({ scope: "local" });
  anonymous.realtime.disconnect();
  await browser.close();
}
