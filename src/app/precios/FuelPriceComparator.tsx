"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, Clock3, Crosshair, Fuel, House, List, MapPin, Navigation, Radio, UserRound } from "lucide-react";
import {
    comparePrices, formatDistance, formatFuelPrice, formatPriceUpdate, FUELS, FUEL_LABELS,
    fuelUnit, HUAMANGA_CENTER, type Coordinates, type PriceResult, type PriceSort,
} from "@/lib/fuel-prices/comparator";
import { drivingRoute, type DrivingRoute } from "@/lib/fuel-prices/routes";
import { useFuelPrices } from "@/lib/fuel-prices/use-fuel-prices";
import { createClient } from "@/lib/supabase/client";
import { HUAMANGA_DISTRICTS, huamangaDistrictSchema } from "@/lib/validations/rbac";
import type { FuelType, HuamangaDistrict } from "@/types/database";

const PriceMap = dynamic(() => import("./FuelPriceMap"), {
    ssr: false,
    loading: () => <p role="status" className="grid h-80 place-items-center text-sm text-slate-300">Cargando mapa…</p>,
});
const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#44655a] px-3 text-sm font-semibold text-emerald-200 hover:bg-[#24453b] disabled:opacity-60";
const choice = (active: boolean, compact = false) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-full text-sm font-semibold disabled:opacity-60 ${compact ? "px-2.5" : "px-3"} ${active ? "bg-emerald-300 text-[#0d241c]" : "border border-[#3a564b] text-slate-100 hover:bg-[#253e34]"}`;
const routeUnavailable = "No pudimos calcular la ruta. Revisa tu conexión e intenta nuevamente.";

export function FuelPriceComparator({ demo = false }: { demo?: boolean }) {
    const [fuel, setFuel] = useState<FuelType>("REGULAR");
    const [district, setDistrict] = useState<HuamangaDistrict | "">("");
    const [onlyStock, setOnlyStock] = useState(true);
    const [order, setOrder] = useState<PriceSort>("price");
    const [map, setMap] = useState(false);
    const [origin, setOrigin] = useState<Coordinates | null>(null);
    const [locationBusy, setLocationBusy] = useState(false);
    const [locationError, setLocationError] = useState("");
    const [selected, setSelected] = useState<string | null>(null);
    const [route, setRoute] = useState<DrivingRoute | null>(null);
    const [routeError, setRouteError] = useState("");
    const [routing, setRouting] = useState(false);
    const routeController = useRef<AbortController | null>(null);
    useEffect(() => () => routeController.current?.abort(), []);

    const { current, connected, offline, refresh } = useFuelPrices(fuel, !demo);
    const results = useMemo(() => comparePrices(current?.rows ?? [], district, onlyStock, order, origin), [current?.rows, district, onlyStock, order, origin]);
    const destination = results.find((result) => result.station_id === selected);

    // HU-03: Estados de la calculadora rápida de ahorro
    const [calcMode, setCalcMode] = useState<"soles" | "volume">("soles");
    const [calcAmount, setCalcAmount] = useState("50");

    const savings = useMemo(() => {
        const amount = Number(calcAmount);
        if (!Number.isFinite(amount) || amount <= 0 || results.length < 2) return null;

        const validStations = results.filter((item) => Number.isFinite(item.price) && item.price > 0);
        if (validStations.length < 2) return null;

        let cheapest = validStations[0];
        let mostExpensive = validStations[0];

        for (const station of validStations) {
            if (station.price < cheapest.price) cheapest = station;
            if (station.price > mostExpensive.price) mostExpensive = station;
        }

        if (calcMode === "soles") {
            const volumeCheapest = amount / cheapest.price;
            const volumeExpensive = amount / mostExpensive.price;
            const extraVolume = volumeCheapest - volumeExpensive;
            const savedSoles = volumeCheapest * mostExpensive.price - amount;

            return {
                cheapest,
                mostExpensive,
                savedSoles,
                extraVolume,
                cheapestTotal: amount,
                expensiveTotal: volumeCheapest * mostExpensive.price,
            };
        }

        const cheapestTotal = amount * cheapest.price;
        const expensiveTotal = amount * mostExpensive.price;
        const savedSoles = expensiveTotal - cheapestTotal;

        return {
            cheapest,
            mostExpensive,
            savedSoles,
            extraVolume: 0,
            cheapestTotal,
            expensiveTotal,
        };
    }, [calcAmount, calcMode, results]);

    const [confirmingStation, setConfirmingStation] = useState<PriceResult | null>(null);
    const [reportedPriceInput, setReportedPriceInput] = useState("");
    const [confirmComment, setConfirmComment] = useState("");
    const [confirmLoading, setConfirmLoading] = useState(false);
    const [confirmFeedback, setConfirmFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

    function openConfirmBox(station: PriceResult) {
        setConfirmingStation(station);
        setReportedPriceInput(String(station.price));
        setConfirmComment("");
        setConfirmFeedback(null);
    }

    async function saveConfirmation(params: {
        station: PriceResult;
        priceToSend: number;
        isAccurate: boolean;
    }) {
        if (!Number.isFinite(params.priceToSend) || params.priceToSend <= 0) {
            setConfirmFeedback({ type: "error", text: "Ingresa un precio válido mayor a 0." });
            return;
        }

        setConfirmLoading(true);
        setConfirmFeedback(null);

        try {
            const supabase = createClient();
            const { data: authData, error: authError } = await supabase.auth.getUser();

            if (authError || !authData.user) {
                setConfirmFeedback({
                    type: "error",
                    text: "Debes iniciar sesión para confirmar o reportar un precio.",
                });
                return;
            }

            const { error } = await supabase.from("price_confirmations").insert({
                station_id: params.station.station_id,
                fuel_type: fuel,
                user_id: authData.user.id,
                reported_price: params.priceToSend,
                is_accurate: params.isAccurate,
                comment: confirmComment.trim() || null,
            });

            if (error) {
                setConfirmFeedback({ type: "error", text: error.message });
                return;
            }

            setConfirmFeedback({
                type: "ok",
                text: params.isAccurate ? "Precio confirmado correctamente." : "Precio reportado correctamente.",
            });
            refresh();
        } finally {
            setConfirmLoading(false);
        }
    }

    async function locate() {
        if (demo) {
            setOrigin(HUAMANGA_CENTER);
            return HUAMANGA_CENTER;
        }
        if (!navigator.geolocation) {
            setLocationError("Este navegador no ofrece ubicación. Puedes buscar por distrito.");
            return null;
        }
        setLocationBusy(true);
        setLocationError("");
        try {
            const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
                navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 9000, maximumAge: 60_000 }),
            );
            const coordinates = { latitude: coords.latitude, longitude: coords.longitude };
            setOrigin(coordinates);
            return coordinates;
        } catch {
            setLocationError("No pudimos obtener tu ubicación. Revisa el permiso del navegador o busca por distrito.");
            return null;
        } finally {
            setLocationBusy(false);
        }
    }

    function clearRoute() {
        routeController.current?.abort();
        setRoute(null);
        setRouteError("");
        setRouting(false);
    }

    async function requestRoute(station: PriceResult) {
        clearRoute();
        setSelected(station.station_id);
        setMap(true);
        const controller = new AbortController();
        routeController.current = controller;
        setRouting(true);
        const start = origin ?? await locate();
        if (controller.signal.aborted) return;
        if (!start) {
            setRouting(false);
            setRouteError("Activa tu ubicación para calcular la ruta.");
            return;
        }
        try {
            const { latitude, longitude } = station;
            const response = await fetch("/api/precios/ruta", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ origin: start, destination: { latitude, longitude } }),
                signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (!response.ok) {
                setRouteError(response.status === 404 ? "No se encontró una ruta por carretera hasta este grifo."
                    : response.status === 422 ? "Estás fuera del alcance de las rutas locales."
                        : response.status === 429 ? "El servicio de rutas está ocupado. Intenta nuevamente en unos segundos."
                            : routeUnavailable);
                return;
            }
            const parsed = drivingRoute.safeParse(await response.json());
            if (!controller.signal.aborted) {
                if (parsed.success) setRoute(parsed.data);
                else setRouteError(routeUnavailable);
            }
        } catch {
            if (!controller.signal.aborted) setRouteError(routeUnavailable);
        } finally {
            if (!controller.signal.aborted) setRouting(false);
        }
    }

    const unitPluralLabel = fuelUnit(fuel) === "galón" ? "Galones" : "Litros";
    const unitShortLabel = fuelUnit(fuel) === "galón" ? "gal" : "L";

    return (
        <div className="min-h-screen flex-1 bg-[#101a16] text-slate-100">
            <div className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-8 sm:pt-8 lg:pb-10">
                <header className="flex items-center justify-between rounded-2xl border border-[#31594e] bg-[#174336] px-4 py-3 sm:px-6">
                    <Link href="/" className="flex items-center gap-2.5 font-bold">
                        <span className="grid size-10 place-items-center rounded-xl bg-[#285a48] text-emerald-200"><Fuel size={21} /></span>
                        GASOPE <span className="text-emerald-200">Ayacucho</span>
                    </Link>
                    <Link href="/perfil" aria-label="Mi perfil" className="grid size-10 place-items-center rounded-xl border border-[#497363] text-emerald-100"><UserRound size={18} /></Link>
                </header>
                <main className="pt-6 sm:pt-8">
                    {demo && <p role="note" className="mb-4 rounded-xl border border-amber-300/50 bg-amber-300/10 p-3 text-sm text-amber-100">
                        <strong>Demostración local.</strong> Grifos, precios y stock ficticios. Ubicación simulada y rutas OSRM de muestra.
                    </p>}
                    <div className="mb-5">
                        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-200"><MapPin size={15} /> Huamanga, Ayacucho</p>
                        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Precios de combustible</h1>
                        <p className="mt-1.5 text-sm text-slate-300">Compara precios y encuentra un grifo cerca de ti.</p>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
                        <div className="min-w-0 space-y-4">
                            <section aria-label="Filtros de combustible" className="min-w-0 space-y-4 rounded-2xl border border-[#32493e] bg-[#172720] p-4">
                                <button type="button" className={`${action} w-full`} disabled={locationBusy || routing}
                                        onClick={async () => { if (await locate()) clearRoute(); }}>
                                    <Crosshair size={16} /> {demo ? "Usar ubicación de demostración" : locationBusy ? "Buscando ubicación…" : origin ? "Actualizar mi ubicación" : "Usar mi ubicación"}
                                </button>
                                {origin && <p className="text-xs text-emerald-200">{demo ? "Ubicación simulada." : "Ubicación activada."} Distancias del listado en línea recta.</p>}
                                {locationError && <p role="status" className="text-xs text-amber-200">{locationError}</p>}
                                <fieldset className="min-w-0">
                                    <legend className="mb-2 text-sm font-semibold">Tipo de combustible</legend>
                                    <div className="flex flex-wrap gap-1.5">
                                        {FUELS.map((value) => <button type="button" key={value} aria-pressed={fuel === value} className={choice(fuel === value, true)} onClick={() => {
                                            if (fuel === value) return;
                                            clearRoute();
                                            setSelected(null);
                                            setFuel(value);
                                        }}>{FUEL_LABELS[value]}</button>)}
                                    </div>
                                </fieldset>
                                <div>
                                    <label htmlFor="fuel-price-district" className="block text-sm font-semibold">Distrito</label>
                                    <select id="fuel-price-district" value={district} onChange={(event) => {
                                        const parsed = huamangaDistrictSchema.safeParse(event.target.value);
                                        clearRoute();
                                        setDistrict(parsed.success ? parsed.data : "");
                                    }} className="mt-2 block min-h-11 w-full rounded-xl border border-[#44655a] bg-[#13221a] px-3 text-sm text-slate-100">
                                        <option value="">Todos los distritos</option>
                                        {HUAMANGA_DISTRICTS.map((value) => <option key={value}>{value}</option>)}
                                    </select>
                                </div>
                                <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm font-medium">
                                    <input type="checkbox" checked={onlyStock} onChange={(event) => { clearRoute(); setOnlyStock(event.target.checked); }} className="size-4 accent-emerald-300" />
                                    Solo combustible disponible
                                </label>
                            </section>

                            <section aria-label="Calculadora rápida de ahorro" className="min-w-0 space-y-3 rounded-2xl border border-[#32493e] bg-[#172720] p-4">
                                <div className="flex items-center gap-2">
                                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#285a48] text-emerald-200">
                                        <Calculator size={16} />
                                    </span>
                                    <div>
                                        <h2 className="text-sm font-bold leading-tight">Calculadora de ahorro</h2>
                                        <p className="text-xs text-slate-300">{FUEL_LABELS[fuel]} · {district || "Huamanga"}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#3a564b] bg-[#13221a] p-1" role="group" aria-label="Modo de cálculo">
                                    <button
                                        type="button"
                                        aria-pressed={calcMode === "soles"}
                                        onClick={() => {
                                            setCalcMode("soles");
                                            if (calcAmount === "5") setCalcAmount("50");
                                        }}
                                        className={`min-h-9 rounded-lg px-2 text-xs font-semibold transition ${calcMode === "soles" ? "bg-emerald-300 text-[#0d241c]" : "text-slate-200 hover:bg-[#1e332b]"}`}
                                    >
                                        Por Soles (S/)
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={calcMode === "volume"}
                                        onClick={() => {
                                            setCalcMode("volume");
                                            if (calcAmount === "50") setCalcAmount("5");
                                        }}
                                        className={`min-h-9 rounded-lg px-2 text-xs font-semibold transition ${calcMode === "volume" ? "bg-emerald-300 text-[#0d241c]" : "text-slate-200 hover:bg-[#1e332b]"}`}
                                    >
                                        Por {unitPluralLabel}
                                    </button>
                                </div>

                                <div>
                                    <label htmlFor="savings-calc-amount" className="block text-xs font-semibold text-slate-200">
                                        {calcMode === "soles" ? "Monto a cargar (S/)" : `Cantidad a cargar (${unitShortLabel})`}
                                    </label>
                                    <input
                                        id="savings-calc-amount"
                                        type="number"
                                        min="0.1"
                                        step="0.5"
                                        value={calcAmount}
                                        onChange={(event) => setCalcAmount(event.target.value)}
                                        placeholder={calcMode === "soles" ? "50.00" : "5"}
                                        className="mt-1.5 block min-h-11 w-full rounded-xl border border-[#44655a] bg-[#13221a] px-3 text-sm text-slate-100"
                                    />
                                    <div className="mt-2 flex gap-1.5">
                                        {(calcMode === "soles" ? ["20", "50", "100"] : ["2", "5", "10"]).map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setCalcAmount(preset)}
                                                className={`flex-1 rounded-lg border py-1 text-xs font-semibold ${calcAmount === preset ? "border-emerald-300 bg-emerald-300/15 text-emerald-200" : "border-[#3a564b] text-slate-300 hover:bg-[#1e332b]"}`}
                                            >
                                                {calcMode === "soles" ? `S/ ${preset}` : `${preset} ${unitShortLabel}`}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {savings ? (
                                    <div className="space-y-2.5 rounded-xl border border-[#3a564b] bg-[#13221a] p-3">
                                        <div className="rounded-lg bg-[#1c382e] p-2.5">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-200">
                                                Diferencial de ahorro
                                            </p>
                                            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-300">
                                                {formatFuelPrice(savings.savedSoles)}
                                            </p>
                                            {calcMode === "soles" && savings.extraVolume > 0 && (
                                                <p className="mt-0.5 text-xs text-emerald-100">
                                                    Rinde +{savings.extraVolume.toFixed(2)} {unitShortLabel} extra por tus {formatFuelPrice(Number(calcAmount))}
                                                </p>
                                            )}
                                            {calcMode === "volume" && (
                                                <p className="mt-0.5 text-xs text-emerald-100">
                                                    Pagas {formatFuelPrice(savings.cheapestTotal)} vs. {formatFuelPrice(savings.expensiveTotal)}
                                                </p>
                                            )}
                                        </div>

                                        <div className="space-y-1.5 text-xs">
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="text-slate-300">Más barato:</span>
                                                <span className="text-right font-semibold text-emerald-200">
                                                    {savings.cheapest.name} ({formatFuelPrice(savings.cheapest.price)})
                                                </span>
                                            </div>
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="text-slate-300">Más caro:</span>
                                                <span className="text-right font-semibold text-amber-200">
                                                    {savings.mostExpensive.name} ({formatFuelPrice(savings.mostExpensive.price)})
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="rounded-xl border border-[#32493e] bg-[#13221a] p-3 text-xs text-slate-300">
                                        {results.length < 2
                                            ? "Se necesitan al menos 2 grifos en la lista para comparar el más barato y el más caro."
                                            : "Ingresa un monto mayor a 0 para calcular tu ahorro."}
                                    </p>
                                )}
                            </section>
                        </div>

                        <section aria-label="Grifos encontrados" className="min-w-0 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex gap-1.5" role="group" aria-label="Orden de resultados">
                                    <button type="button" className={choice(order === "price")} aria-pressed={order === "price"} onClick={() => setOrder("price")}>Menor precio</button>
                                    <button type="button" className={choice(order === "distance")} aria-pressed={order === "distance"} disabled={locationBusy || routing}
                                            onClick={async () => { if (origin || await locate()) setOrder("distance"); }}>Más cercano</button>
                                </div>
                                <div className="flex gap-1.5" role="group" aria-label="Vista de resultados">
                                    <button type="button" aria-pressed={!map} className={choice(!map)} onClick={() => setMap(false)}><List size={15} /> Lista</button>
                                    <button type="button" aria-pressed={map} className={choice(map)} onClick={() => setMap(true)}> Mapa</button>
                                </div>
                            </div>
                            {current?.failed && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">
                                <span>{current.hasData ? "Mostramos la última consulta. No pudimos actualizar los precios." : "No pudimos cargar los precios. Revisa tu conexión."}</span>
                                <button type="button" onClick={refresh} className="min-h-10 rounded-lg border border-amber-300/50 px-3 font-semibold">Reintentar</button>
                            </div>}
                            {!current && <p role="status" className="rounded-xl border border-[#32493e] p-5 text-sm text-slate-300">Consultando precios de {FUEL_LABELS[fuel]}…</p>}
                            {current?.hasData && <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-300">
                                <span role="status" className="font-semibold">{results.length} {results.length === 1 ? "grifo encontrado" : "grifos encontrados"}</span>
                                <span className="inline-flex items-center gap-1.5"><Radio size={13} className={connected ? "text-emerald-300" : "text-amber-200"} /> {demo ? "Datos ficticios" : offline ? "Sin conexión · última consulta" : connected ? "En directo" : "Actualización periódica"}</span>
                            </div>}
                            {current?.hasData && results.length === 0 && <div className="rounded-2xl border border-[#32493e] bg-[#172720] p-5">
                                <p className="font-semibold">No hay precios para esta búsqueda.</p>
                                <p className="mt-1 text-sm text-slate-300">Prueba con otro combustible o cambia los filtros.</p>
                                {(district || onlyStock) && <button type="button" className={`${action} mt-3`} onClick={() => { setDistrict(""); setOnlyStock(false); }}>Quitar filtros</button>}
                            </div>}
                            {map ? (
                                <div className="overflow-hidden rounded-2xl border border-[#36564c] bg-[#172720]">
                                    <PriceMap demo={demo} fuel={fuel} results={results} origin={origin} selected={destination?.station_id} route={destination ? route : null}
                                              onSelect={(id) => { if (id !== selected) { clearRoute(); setSelected(id); } }} />
                                    {destination && <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                                        <div className="min-w-0">
                                            <h2 className="break-words font-bold">{destination.name}</h2>
                                            <p className="text-sm text-slate-300">{formatFuelPrice(destination.price)} por {fuelUnit(fuel)} · {destination.district}</p>
                                            {routing && <p role="status" className="mt-2 text-sm text-slate-300">Calculando ruta…</p>}
                                            {route && <p role="status" className="mt-2 text-sm font-semibold text-emerald-200">{formatDistance(route.distance / 1000)} por carretera · {Math.max(1, Math.ceil(route.duration / 60))} min aprox.</p>}
                                            {routeError && <p role="status" className="mt-2 text-sm text-amber-200">{routeError}</p>}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <button type="button" className={action} disabled={confirmLoading} onClick={() => openConfirmBox(destination)}>
                                                Confirmar / reportar
                                            </button>
                                            <button type="button" className={action} disabled={routing || locationBusy} onClick={() => void requestRoute(destination)}>
                                                <Navigation size={15} /> {routeError ? "Reintentar ruta" : "Cómo llegar"}
                                            </button>
                                        </div>
                                    </div>}
                                </div>
                            ) : (
                                <ul className="space-y-3">
                                    {results.map((station) => <li key={station.station_id} className="rounded-2xl border border-[#32493e] bg-[#172720] p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <h2 className="break-words font-bold">{station.name}</h2>
                                                <p className="mt-1 break-words text-sm text-slate-300">{station.address}</p>
                                                <p className="mt-1 text-xs text-slate-300">{station.district}{station.distanceKm !== null && ` · ${formatDistance(station.distanceKm)}`}</p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="text-lg font-bold tabular-nums text-emerald-200">{formatFuelPrice(station.price)}</p>
                                                <p className="text-xs text-slate-300">por {fuelUnit(fuel)}</p>
                                            </div>
                                        </div>
                                        <div className="mt-3 flex flex-wrap items-end justify-between gap-2 border-t border-[#32493e] pt-3">
                                            <div className="space-y-1">
                                                <p className={`text-xs font-semibold ${station.in_stock ? "text-emerald-200" : "text-amber-200"}`}>{station.in_stock ? "Disponible" : "Sin stock"}</p>
                                                <p className="flex items-center gap-1.5 text-xs text-slate-300"><Clock3 size={12} /> Actualizado {formatPriceUpdate(station.updated_at)}</p>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                <button type="button" className={action} disabled={confirmLoading} onClick={() => openConfirmBox(station)}>
                                                    Confirmar / reportar
                                                </button>
                                                <button type="button" className={action} disabled={routing || locationBusy} onClick={() => void requestRoute(station)}>
                                                    <Navigation size={15} /> Cómo llegar
                                                </button>
                                            </div>
                                        </div>
                                    </li>)}
                                </ul>
                            )}

                            {confirmingStation && (
                                <div className="rounded-2xl border border-[#44655a] bg-[#172720] p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h2 className="font-bold">Confirmar o reportar · {confirmingStation.name}</h2>
                                            <p className="text-xs text-slate-300">
                                                {FUEL_LABELS[fuel]} · Actual: {formatFuelPrice(confirmingStation.price)}
                                            </p>
                                        </div>
                                        <button type="button" className="rounded-lg border border-[#3a564b] px-2.5 py-1 text-xs" onClick={() => setConfirmingStation(null)}>
                                            Cerrar
                                        </button>
                                    </div>
                                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                        <label className="text-xs font-semibold">
                                            Precio en grifo (S/)
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                value={reportedPriceInput}
                                                onChange={(e) => setReportedPriceInput(e.target.value)}
                                                className="mt-1 block min-h-10 w-full rounded-xl border border-[#44655a] bg-[#13221a] px-3 text-sm text-slate-100"
                                            />
                                        </label>
                                        <label className="text-xs font-semibold">
                                            Comentario (opcional)
                                            <input
                                                type="text"
                                                value={confirmComment}
                                                onChange={(e) => setConfirmComment(e.target.value)}
                                                className="mt-1 block min-h-10 w-full rounded-xl border border-[#44655a] bg-[#13221a] px-3 text-sm text-slate-100"
                                            />
                                        </label>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            className={action}
                                            disabled={confirmLoading}
                                            onClick={() => void saveConfirmation({ station: confirmingStation, priceToSend: confirmingStation.price, isAccurate: true })}
                                        >
                                            Confirmar precio actual
                                        </button>
                                        <button
                                            type="button"
                                            className={action}
                                            disabled={confirmLoading}
                                            onClick={() => void saveConfirmation({ station: confirmingStation, priceToSend: Number(reportedPriceInput), isAccurate: false })}
                                        >
                                            Reportar otro precio
                                        </button>
                                    </div>
                                    {confirmFeedback && (
                                        <p role="status" className={`mt-3 text-xs font-semibold ${confirmFeedback.type === "ok" ? "text-emerald-200" : "text-amber-200"}`}>
                                            {confirmFeedback.text}
                                        </p>
                                    )}
                                </div>
                            )}
                        </section>
                    </div>
                </main>
            </div>
            <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-[500] flex justify-around border-t border-[#37554f] bg-[#15211d] px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-xs lg:hidden">
                <Link className="flex min-w-16 flex-col items-center gap-1 p-1" href="/"><House size={18} /> Inicio</Link>
                <Link aria-current="page" className="flex min-w-16 flex-col items-center gap-1 p-1 font-bold text-emerald-200" href="/precios"><Fuel size={18} /> Precios</Link>
                <Link className="flex min-w-16 flex-col items-center gap-1 p-1" href="/perfil"><UserRound size={18} /> Mi perfil</Link>
            </nav>
        </div>
    );
}