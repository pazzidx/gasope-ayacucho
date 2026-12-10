"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, Calculator, Crosshair, Fuel, List, Map as MapIcon, MapPin, Megaphone, Search, UserRound } from "lucide-react";
import { comparePrices, distanceKm, FUEL_LABELS, FUELS, formatFuelPrice, fuelUnit, HUAMANGA_CENTER, type Coordinates } from "@/lib/fuel-prices/comparator";
import { coordinates, drivingRoute, type DrivingRoute } from "@/lib/fuel-prices/routes";
import { useFuelPrices } from "@/lib/fuel-prices/use-fuel-prices";
import { usePublicAds, usePublicCatalog } from "@/lib/release-2/use-public-catalog";
import { useRoadTable } from "@/lib/release-2/use-road-table";
import { medianFuelPrice, rankSavings } from "@/lib/release-2/savings";
import { HUAMANGA_DISTRICTS, huamangaDistrictSchema } from "@/lib/validations/rbac";
import type { FuelType, HuamangaDistrict } from "@/types/database";
import type { MappedStation } from "./FuelPriceMap";
import { initialSavings, SavingsPanel, savingsSettings } from "./SavingsPanel";
import StationDetail from "./StationDetail";
import SponsoredDetail from "./SponsoredDetail";

const PriceMap = dynamic(() => import("./FuelPriceMap"), {
  ssr: false,
  loading: () => <div role="status" className="grid h-[23rem] animate-pulse place-items-center bg-slate-100 text-sm sm:h-[35rem]">Cargando mapa…</div>,
});
const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
const tabs = [{ value: "map", title: "Explorar", Icon: MapIcon }, { value: "prices", title: "Precios", Icon: List }] as const;
type RouteCache = Map<string, { route: DrivingRoute; expiresAt: number }>;

function findCachedRoute(cache: RouteCache, key: string) {
  const entry = cache.get(key);
  return entry && entry.expiresAt > Date.now() ? entry.route : undefined;
}

function cacheRoute(cache: RouteCache, key: string, route: DrivingRoute) {
  cache.delete(key);
  cache.set(key, { route, expiresAt: Date.now() + 300_000 });
  if (cache.size > 16) cache.delete(cache.keys().next().value!);
}

export function FuelPriceComparator({ demo = false }: { demo?: boolean }) {
  const searchParams = useSearchParams();
  const [view, setView] = useState<(typeof tabs)[number]["value"]>("map");
  const [fuel, setFuel] = useState<FuelType>("REGULAR");
  const [district, setDistrict] = useState<HuamangaDistrict | "">("");
  const [onlyStock, setOnlyStock] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [query, setQuery] = useState("");
  const [priceLimit, setPriceLimit] = useState("");
  const [distanceLimit, setDistanceLimit] = useState("");
  const [sort, setSort] = useState<"price" | "road">("price");
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [focus, setFocus] = useState(0);
  const [selected, setSelected] = useState<string | null | undefined>(undefined);
  const [pinnedStation, setPinnedStation] = useState<string | null>(null);
  const [route, setRoute] = useState<DrivingRoute | null>(null);
  const [routeError, setRouteError] = useState("");
  const [routing, setRouting] = useState(false);
  const [showAds, setShowAds] = useState(false);
  const [adId, setAdId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [roadRetry, setRoadRetry] = useState(0);
  const [savings, setSavings] = useState(initialSavings);
  const [savingsOpen, setSavingsOpen] = useState(false);
  const savingsSection = useRef<HTMLDivElement>(null);
  const mapSection = useRef<HTMLElement>(null);
  const routeRequest = useRef<AbortController | null>(null);
  const routeCache = useRef<RouteCache>(new Map());
  const gpsRequest = useRef(0);
  useEffect(() => () => routeRequest.current?.abort(), []);
  useEffect(() => {
    if (choosing && view === "map" && window.matchMedia("(max-width: 1023px)").matches) {
      mapSection.current?.scrollIntoView({ block: "start" });
    }
  }, [choosing, view]);

  const { current, connected, offline, refresh } = useFuelPrices(fuel, !demo);
  const catalog = usePublicCatalog(demo, revision);
  const catalogRows = useMemo(() => {
    const prices = comparePrices(current?.rows ?? [], "", false, "price", null);
    const byId = new Map(prices.map(row => [row.station_id, row]));
    const stations = demo || catalog?.failed && !catalog.stations.length
      ? prices.map(row => ({ ...row, seal: "SIN_VERIFICAR" as const, verified: false }))
      : catalog?.stations ?? [];
    return stations.map((station): MappedStation => {
      const row = byId.get(station.station_id);
      return { ...station, price: row?.price ?? null, inStock: row?.in_stock ?? false };
    });
  }, [catalog, current?.rows, demo]);
  const base = catalogRows.filter(station => (!district || station.district === district)
    && (!onlyStock || station.inStock) && (!onlyVerified || station.verified)
    && (!priceLimit || (station.price !== null && station.price <= Number(priceLimit)))
    && normalize(`${station.name} ${station.address} ${station.district}`).includes(normalize(query)));
  const median = medianFuelPrice(catalogRows.flatMap(station => station.inStock && station.price !== null ? [station.price] : []));
  const stationId = selected === undefined ? searchParams.get("estacion") : selected;
  const candidates = catalogRows.filter(station => origin && distanceKm(origin, station) <= 150)
    .map(({ station_id, latitude, longitude }) => ({ station_id, latitude, longitude }))
    .sort((a, b) => a.station_id.localeCompare(b.station_id));
  const { roads, pending: roadPending, failed: roadFailed } = useRoadTable(origin, candidates, roadRetry);
  const results = base.filter(station => !distanceLimit ||
    (roads.get(station.station_id)?.distanceKm ?? Infinity) <= Number(distanceLimit));
  const available = results.flatMap(station => station.inStock && station.price !== null && station.price > 0
    ? [{ ...station, price: station.price }] : []);
  const destination = results.find(station => station.station_id === stationId)
    ?? (pinnedStation === stationId ? catalogRows.find(station => station.station_id === pinnedStation) : undefined);
  const mapResults = destination && !results.includes(destination) ? [...results, destination] : results;
  const sorted = [...results].sort((a, b) => (sort === "road" ?
    (roads.get(a.station_id)?.distanceKm ?? Infinity) - (roads.get(b.station_id)?.distanceKm ?? Infinity) || 0 : 0)
    || (a.price ?? Infinity) - (b.price ?? Infinity) || a.name.localeCompare(b.name, "es-PE"));
  const nearest = !roadPending && !roadFailed ? available.filter(station => roads.has(station.station_id))
    .sort((a, b) => roads.get(a.station_id)!.distanceKm - roads.get(b.station_id)!.distanceKm || a.station_id.localeCompare(b.station_id))[0]
    : undefined;
  const cheapest = !offline && !current?.failed
    ? [...available].sort((a, b) => a.price - b.price || a.station_id.localeCompare(b.station_id))[0] : undefined;
  const refreshing = !current || (!demo && !catalog);
  const pricesUnavailable = offline || Boolean(current?.failed);
  const ranked = origin && !refreshing && !pricesUnavailable && !roadPending && !roadFailed ? rankSavings(available.map(station => ({
    id: station.station_id, price: station.price, road: roads.get(station.station_id),
  })), savingsSettings(fuel, savings, median)) : [];
  const recommended = ranked[0]?.id;
  const ads = usePublicAds(showAds, destination ?? origin, origin);
  const activeAd = ads?.ads.find(ad => ad.id === adId);

  function clearRoute() {
    routeRequest.current?.abort();
    setRoute(null); setRouteError(""); setRouting(false); setPinnedStation(null);
  }
  function changeFuel(nextFuel: FuelType) {
    if (nextFuel === fuel) return;
    setFuel(nextFuel); setSelected(null); clearRoute();
    setSavings({ ...savings, efficiency: null, reference: null });
  }
  function selectStation(id: string) {
    if (stationId !== id) clearRoute();
    setAdId(null); setSelected(id);
  }
  function setManualOrigin(point: Coordinates) {
    gpsRequest.current += 1;
    setLocationBusy(false);
    clearRoute(); setSelected(null); setOrigin(point); setChoosing(false); setLocationError(""); setFocus(value => value + 1);
  }
  function chooseOrigin() {
    gpsRequest.current += 1;
    setLocationBusy(false);
    clearRoute(); setSelected(null); setAdId(null);
    setChoosing(true); setView("map"); setSavingsOpen(true);
  }
  async function locate() {
    clearRoute(); setSelected(null); setAdId(null);
    if (demo) { setManualOrigin(HUAMANGA_CENTER); return; }
    if (!navigator.geolocation) {
      setLocationError("La ubicación del navegador no está disponible. Elige un punto en el mapa.");
      chooseOrigin();
      return;
    }
    const request = ++gpsRequest.current;
    setLocationBusy(true); setLocationError("");
    try {
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 9000, maximumAge: 60_000 }));
      if (gpsRequest.current === request) setManualOrigin({ latitude: coords.latitude, longitude: coords.longitude });
    } catch {
      if (gpsRequest.current === request) {
        setLocationError("No pudimos obtener tu ubicación. Elige un punto en el mapa o ingresa las coordenadas.");
        chooseOrigin();
      }
    } finally { if (gpsRequest.current === request) setLocationBusy(false); }
  }
  async function drawRoute(station: MappedStation) {
    clearRoute(); setView("map");
    setPinnedStation(station.station_id);
    if (!origin) { setRouteError("Primero indica tu punto de partida en los filtros de ubicación."); return; }
    const { latitude, longitude } = station;
    const request = { origin, destination: { latitude, longitude } };
    const cacheKey = JSON.stringify(request);
    const cached = findCachedRoute(routeCache.current, cacheKey);
    if (cached) { setRoute(cached); return; }
    const controller = new AbortController();
    routeRequest.current = controller;
    setRouting(true);
    try {
      const response = await fetch("/api/precios/ruta", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: cacheKey,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setRouteError(typeof data.message === "string" ? data.message : "No pudimos calcular la ruta."); return; }
      const line = drivingRoute.parse(data);
      cacheRoute(routeCache.current, cacheKey, line);
      setRoute(line);
    } catch {
      if (!controller.signal.aborted) setRouteError("No pudimos conectar con el servicio de rutas. Intenta de nuevo.");
    } finally { if (!controller.signal.aborted) setRouting(false); }
  }
  function openSavingsStation(id: string, directions: boolean) {
    const station = available.find(item => item.station_id === id);
    if (!station) return;
    selectStation(id); setChoosing(false); setView("map"); setPinnedStation(id);
    if (directions) void drawRoute(station);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => mapSection.current?.scrollIntoView({ block: "start" }));
    }
  }
  function showSavings() {
    setView("map"); setSavingsOpen(true);
    requestAnimationFrame(() => savingsSection.current?.scrollIntoView({ block: "nearest" }));
  }
  function showMap() {
    setView("map");
    requestAnimationFrame(() => mapSection.current?.scrollIntoView({ block: "start" }));
  }
  function reload() { refresh(); setRevision(value => value + 1); }
  const coordinatesForm = <details className="text-sm"><summary className="cursor-pointer font-semibold text-teal-800">Ingresar coordenadas</summary>
    <form className="mt-2 grid gap-2" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget);
      const point = coordinates.safeParse({ latitude: Number(data.get("lat")), longitude: Number(data.get("lng")) });
      if (!point.success) { setLocationError("Las coordenadas no son válidas."); return; }
      setManualOrigin(point.data);
    }}>
      <label className="gas-field">Latitud<input name="lat" type="number" step="any" min="-90" max="90" required /></label>
      <label className="gas-field">Longitud<input name="lng" type="number" step="any" min="-180" max="180" required /></label>
      <button className="gas-button">Usar este punto</button>
    </form>
  </details>;
  const navigation = [...tabs.map(({ value, title, Icon }) => <button type="button" key={value} aria-current={view === value ? "page" : undefined}
    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold sm:text-sm ${view === value ? "bg-teal-50 text-teal-900" : "text-slate-600 hover:bg-slate-100"}`}
    onClick={() => { setChoosing(false); setView(value); }}><Icon size={18} />{title}</button>),
  <button type="button" key="savings" onClick={showSavings} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:text-sm"><Calculator size={18} /> Ahorro</button>];

  return <div className="gas-public min-h-screen bg-[#f4f7f6] text-slate-950">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[92rem] items-center justify-between gap-3 px-4 py-3 sm:px-7">
        <Link href="/" className="flex items-center gap-2.5 text-sm font-bold sm:text-base">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-950 text-amber-300"><Fuel size={21} /></span>
          <span>GASOPE <span className="text-teal-800">Ayacucho</span></span>
        </Link>
        <nav aria-label="Navegación principal" className="hidden items-center gap-1 sm:flex">{navigation}</nav>
        <Link className="gas-button" href="/perfil"><UserRound size={17} /><span className="hidden sm:inline">Perfil</span><span className="sr-only sm:hidden">Perfil</span></Link>
      </div>
    </header>
    <main className="mx-auto max-w-[92rem] px-4 pt-5 pb-24 sm:px-7 sm:pt-7 sm:pb-12">
      {demo && <p className="mb-4 rounded-xl bg-amber-100 p-3 text-sm" role="note">Demostración local con datos ficticios claramente identificados.</p>}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div><p className="mb-1 flex items-center gap-1 text-sm font-semibold text-teal-800"><MapPin size={15} /> Huamanga, Ayacucho</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Encuentra dónde abastecerte</h1></div>
        {connected && <span className="gas-tag">Precios en vivo</span>}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(19rem,23rem)_minmax(0,1fr)]">
        <aside className="gas-panel min-w-0 space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto" aria-label="Buscar y filtrar">
          <label className="gas-field"><span className="flex items-center gap-2"><Search size={16} /> Buscar grifo</span>
            <input type="search" placeholder="Nombre, dirección o distrito" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <div ref={savingsSection}>
            <div className="lg:hidden"><button type="button" aria-expanded={savingsOpen} aria-controls="savings-sidebar" onClick={() => setSavingsOpen(!savingsOpen)}
              className="gas-button w-full justify-start"><Calculator size={17} /> Asistente de abastecimiento</button></div>
            <div id="savings-sidebar" className={(savingsOpen ? "mt-2" : "hidden") + " lg:mt-0 lg:block"}>
              <SavingsPanel fuel={fuel} onFuel={changeFuel} input={savings} setInput={setSavings} median={median}
                location={{ origin, busy: locationBusy, choosing, error: locationError }} onLocate={locate}
                onChoose={() => { if (choosing) setChoosing(false); else chooseOrigin(); }} coordinatesForm={coordinatesForm}
                results={ranked} stationNames={new Map(available.map(station => [station.station_id, station.name]))}
                loadingPrices={refreshing} pricesUnavailable={pricesUnavailable} hasStock={available.length > 0}
                pending={roadPending} failed={roadFailed} unavailableRoutes={origin ? available.filter(item => !roads.has(item.station_id)).length : 0}
                onRetry={() => setRoadRetry(value => value + 1)} onMap={showMap}
                onSelect={id => openSavingsStation(id, false)} onDirections={id => openSavingsStation(id, true)} />
            </div>
          </div>
          {!savingsOpen && <div className="flex flex-wrap gap-1.5 lg:hidden" aria-label="Combustible">
            {FUELS.map(option => <button type="button" key={option} className="gas-button min-h-9 px-2.5" aria-pressed={fuel === option}
              onClick={() => changeFuel(option)}>{FUEL_LABELS[option]}</button>)}
          </div>}
          {!savingsOpen && <div className="lg:hidden"><button type="button" className="gas-button w-full" disabled={locationBusy} onClick={locate}><Crosshair size={16} />{locationBusy ? "Buscando ubicación…" : origin ? "Volver a mi ubicación GPS" : "Usar mi ubicación GPS"}</button></div>}
          <details className="border-t border-slate-100 pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-teal-900">Filtros y ubicación manual</summary>
          <div className="mt-3 space-y-3">
          <label className="gas-field" htmlFor="explore-district">Distrito</label><select id="explore-district"
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm" value={district} onChange={event => {
            const parsed = huamangaDistrictSchema.safeParse(event.target.value);
            setDistrict(parsed.success ? parsed.data : ""); setSelected(null); clearRoute();
          }}><option value="">Todos los distritos</option>{HUAMANGA_DISTRICTS.map(option => <option key={option}>{option}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <label className="gas-field">Precio máx. (S/)<input type="number" min="0.01" step="0.01" value={priceLimit} onChange={event => setPriceLimit(event.target.value)} /></label>
            <label className="gas-field">Distancia máx. (km)<input type="number" min="0.1" step="0.1" value={distanceLimit} onChange={event => setDistanceLimit(event.target.value)} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyStock} onChange={event => setOnlyStock(event.target.checked)} /> Solo combustible disponible</label>
          {!demo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyVerified} onChange={event => setOnlyVerified(event.target.checked)} /> Solo estaciones verificadas</label>}
          {!demo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAds} onChange={event => { setShowAds(event.target.checked); setAdId(null); }} /><Megaphone size={15} /> Servicios patrocinados</label>}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <button type="button" className="gas-button w-full" aria-pressed={choosing} onClick={() => { if (choosing) setChoosing(false); else chooseOrigin(); }}>
              <MapPin size={16} /> {choosing ? "Cancelar selección del punto" : "Elegir punto en el mapa"}</button>
            {coordinatesForm}
          </div>
          </div>
          </details>
          <Link className="text-sm font-semibold text-teal-800 underline" href="/publicidad">Registrar un anuncio</Link>
        </aside>
        <div className="min-w-0 space-y-4">
          {(offline || current?.failed || catalog?.failed) && <p role="status" className="gas-panel text-sm">Algunos datos no se pudieron actualizar. <button type="button" onClick={reload} className="font-semibold text-teal-800 underline">Reintentar</button></p>}
          {distanceLimit && !origin && <p className="gas-panel text-sm">Indica un punto de partida para filtrar por distancia por carretera.</p>}
          {view === "map" && <section id="mapa-grifos" ref={mapSection} aria-label="Mapa de grifos" className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {choosing && <p role="status" className="bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-950">Toca el mapa para fijar tu punto de partida.</p>}
            <PriceMap results={mapResults} ads={ads?.ads ?? []} origin={origin} selected={stationId} highlights={{ recommended, cheapest: cheapest?.station_id, nearest: nearest?.station_id }}
              route={destination && !activeAd ? route : null} onSelect={selectStation} onAd={ad => setAdId(ad.id)}
              demo={demo} focus={focus} choosing={choosing} onOrigin={setManualOrigin} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 p-3 text-xs text-slate-600">
              <span>✓ Sello de transparencia</span>{recommended && <span>★ Más conveniente</span>}
              {cheapest && <span>$ Menor precio</span>}{nearest && <span>↗ Más cercano</span>}
              {showAds && <span>★ Servicio patrocinado</span>}
            </div>
          </section>}
          {destination && !activeAd && <div className="fixed inset-x-2 bottom-17 z-40 max-h-[60dvh] overflow-auto rounded-2xl shadow-xl sm:static sm:max-h-none sm:shadow-none">
            <StationDetail key={destination.station_id} station={destination} origin={origin} fuel={fuel}
              road={route ? { distanceKm: route.distance / 1000, durationMinutes: route.duration / 60, returnKm: null, returnMinutes: null } : roads.get(destination.station_id)}
              routing={routing} routeError={routeError} onRoute={() => drawRoute(destination)}
              onSavings={() => { setChoosing(false); setSelected(null); clearRoute(); showSavings(); }} onClose={() => { setSelected(null); clearRoute(); }} onRefresh={reload} demo={demo} />
          </div>}
          {activeAd && <SponsoredDetail ad={activeAd} origin={origin} onClose={() => setAdId(null)} />}
          <section className="gas-panel space-y-3" aria-label="Listado de grifos">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Grifos y precios</h2>
              <label className="gas-field flex items-center">Ordenar <select value={sort} onChange={event => setSort(event.target.value === "road" ? "road" : "price")}>
                <option value="price">Menor precio</option><option value="road">Distancia por carretera</option>
              </select></label>
            </div>
            {refreshing || roadPending && Boolean(distanceLimit) ? <div role="status" aria-label="Cargando estaciones" className="grid gap-2">
              {[0, 1, 2].map(value => <div key={value} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}
            </div> : !sorted.length ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No encontramos grifos publicados con estos filtros.</p> :
            <ul className="grid gap-2">{sorted.map(station => {
              const road = roads.get(station.station_id);
              return <li key={station.station_id}><button type="button" aria-pressed={stationId === station.station_id}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-teal-500 aria-pressed:border-teal-700 aria-pressed:bg-teal-50"
                onClick={() => selectStation(station.station_id)}>
                <span className="grid gap-1"><strong>{station.name}</strong><span className="text-sm text-slate-600">{station.district} · {station.address}</span>
                  <span className="text-xs text-slate-600">{road ? `${road.distanceKm.toFixed(1)} km por carretera · ${Math.ceil(road.durationMinutes)} min` : origin ? "Distancia por carretera sin determinar" : ""}</span>
                  <span className="flex flex-wrap gap-1">
                    {station.verified && station.seal !== "VIGENTE" && <span className="gas-tag"><BadgeCheck size={14} /> Estación verificada</span>}
                    {station.seal === "VIGENTE" && <span className="gas-tag"><BadgeCheck size={14} /> Sello de transparencia</span>}
                    {station.station_id === nearest?.station_id && <span className="gas-tag">Más cercana</span>}
                    {station.station_id === cheapest?.station_id && <span className="gas-tag">Menor precio</span>}
                    {station.station_id === recommended && <span className="gas-tag">Más conveniente</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right"><strong className="block text-lg text-teal-950">{station.price !== null ? formatFuelPrice(station.price) : "Sin precio"}</strong>
                  {station.price !== null && <span className="text-xs text-slate-600">/{fuelUnit(fuel)} · {station.inStock ? "Disponible" : "Sin stock"}</span>}</span>
              </button></li>;
            })}</ul>}
          </section>
          {showAds && <section className="gas-panel space-y-2">
            <h2 className="font-bold">Servicios automotrices patrocinados</h2>
            {!ads && <p role="status" className="text-sm">Cargando comercios…</p>}
            {ads?.failed && <p role="status" className="text-sm">No se pudieron cargar todos los servicios.</p>}
            {ads && !ads.failed && !ads.ads.length && <p className="text-sm">No hay anuncios vigentes para esta ubicación.</p>}
            <ul className="flex flex-wrap gap-2">{ads?.ads.map(ad => <li key={ad.id}><button className="gas-button" type="button"
              onClick={() => setAdId(ad.id)}>{ad.business_name}</button></li>)}</ul>
          </section>}
        </div>
      </div>
    </main>
    <nav aria-label="Navegación móvil" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 gap-1 border-t border-slate-200 bg-white px-2 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:hidden">
      {navigation}<Link href="/perfil" className="flex min-h-11 items-center justify-center gap-1 rounded-xl text-xs font-semibold text-slate-600"><UserRound size={17} />Perfil</Link>
    </nav>
  </div>;
}
