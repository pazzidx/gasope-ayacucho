"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { z } from "zod";
import {
  BadgeCheck,
  Calculator,
  CheckCircle2,
  Clock3,
  Crosshair,
  ExternalLink,
  Flag,
  Fuel,
  House,
  List,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Radio,
  ShieldCheck,
  Tag,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import {
  calculateFuelSavings,
  comparePrices,
  distanceKm,
  formatDistance,
  formatPriceUpdate,
  FUELS,
  FUEL_LABELS,
  fuelUnit,
  PLAZA_DE_ARMAS_HUAMANGA,
  ROUTE_AD_CATEGORY_LABELS,
  type Coordinates,
  type PriceResult,
  type PriceSort,
  type RouteAdItem,
} from "@/lib/fuel-prices/comparator";
import { drivingRoute, osrmResponse, type DrivingRoute } from "@/lib/fuel-prices/routes";
import { useFuelPrices } from "@/lib/fuel-prices/use-fuel-prices";
import { createClient } from "@/lib/supabase/client";
import { HUAMANGA_DISTRICTS, huamangaDistrictSchema } from "@/lib/validations/rbac";
import type { FuelType, HuamangaDistrict } from "@/types/database";

const PriceMap = dynamic(() => import("./FuelPriceMap"), {
  ssr: false,
  loading: () => (
    <p
      role="status"
      className="grid h-84 place-items-center bg-[#13201A] text-sm text-slate-300"
    >
      Cargando mapa interactivo…
    </p>
  ),
});

const COOLDOWN_MS = 15 * 60 * 1000;

const calculatorAmountSchema = z.coerce
  .number()
  .finite("Ingresa un monto válido.")
  .positive("Ingresa un monto mayor a 0.")
  .max(10_000, "El monto máximo permitido es 10,000.");

const reportPriceSchema = z.object({
  fuelType: z.enum(["REGULAR", "PREMIUM", "DIESEL", "GLP", "GNV"]),
  reportedPrice: z.coerce
    .number()
    .finite("Ingresa un precio válido.")
    .positive("El precio debe ser mayor a S/ 0.00.")
    .max(200, "Verifica el precio ingresado."),
  comment: z
    .string()
    .trim()
    .max(180, "El comentario no debe superar los 180 caracteres.")
    .optional(),
});

const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#16261F] px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/50 hover:bg-[#1B3027] disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm";
const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#34D399] px-3.5 py-2 text-xs font-bold text-[#062419] transition hover:bg-[#10B981] disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm";
const pillChoice = (active: boolean, compact = false) =>
  `inline-flex min-h-10 items-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold transition disabled:opacity-55 ${
    compact ? "px-3" : "px-3.5"
  } ${
    active
      ? "bg-[#34D399] text-[#062419] font-bold shadow-xs"
      : "border border-[#1F362C] bg-[#0D1713] text-slate-200 hover:border-emerald-400/40 hover:bg-[#16261F]"
  }`;

const routeUnavailable =
  "No pudimos trazar la ruta en este momento. Puedes usar el respaldo de Google Maps.";

function PriceAmount({
  amount,
  className = "",
}: {
  amount: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums ${className}`}
    >
      <span>S/</span>
      <span>{amount.toFixed(2)}</span>
    </span>
  );
}

function formatCooldownRemaining(ms: number): string {
  const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds} s`;
  return `${minutes} min ${seconds.toString().padStart(2, "0")} s`;
}

function getCooldownStorageKey(userId: string, stationId: string): string {
  return `gasope:confirm-cooldown:${userId}:${stationId}`;
}

export function FuelPriceComparator({ demo = false }: { demo?: boolean }) {
  const searchParams = useSearchParams();
  const qrStationParam = searchParams.get("grifo");

  const [fuel, setFuel] = useState<FuelType>("REGULAR");
  const [district, setDistrict] = useState<HuamangaDistrict | "">("");
  const [onlyStock, setOnlyStock] = useState(true);
  const [order, setOrder] = useState<PriceSort>("price");
  const [map, setMap] = useState(false);

  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [originSource, setOriginSource] = useState<
    "gps" | "plaza" | "demo" | null
  >(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationNotice, setLocationNotice] = useState("");

  const [selected, setSelected] = useState<string | null>(null);
  const [selectedAdId, setSelectedAdId] = useState<string | null>(null);
  const [route, setRoute] = useState<DrivingRoute | null>(null);
  const [routeError, setRouteError] = useState("");
  const [routing, setRouting] = useState(false);

  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const routeController = useRef<AbortController | null>(null);
  useEffect(() => () => routeController.current?.abort(), []);

  const { current, connected, offline, refresh } = useFuelPrices(fuel, !demo);

  const results = useMemo(
    () =>
      comparePrices(
        current?.rows ?? [],
        district,
        onlyStock,
        order,
        origin
      ),
    [current?.rows, district, onlyStock, order, origin]
  );

  const effectiveSelected = useMemo(() => {
    if (selected) return selected;
    if (!qrStationParam || !results.length) return null;
    return (
      results.find(
        (item) =>
          item.qr_code_token === qrStationParam ||
          item.station_id === qrStationParam
      )?.station_id ?? null
    );
  }, [qrStationParam, results, selected]);

  const destination = results.find(
    (result) => result.station_id === effectiveSelected
  );

  // Talleres y autopartes cercanos geolocalizados
  const nearbyAds = useMemo<RouteAdItem[]>(() => {
    const rawAds = current?.routeAds ?? [];
    if (!rawAds.length) return [];
    const referencePoint =
      origin ??
      (destination
        ? { latitude: destination.latitude, longitude: destination.longitude }
        : PLAZA_DE_ARMAS_HUAMANGA);

    return rawAds
      .map((ad) => ({
        ...ad,
        distanceKm: distanceKm(referencePoint, {
          latitude: ad.latitude,
          longitude: ad.longitude,
        }),
      }))
      .filter((ad) => !district || ad.district === district || (ad.distanceKm ?? 99) <= 2.5)
      .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
      .slice(0, 4);
  }, [current?.routeAds, destination, district, origin]);

  // Calculadora rápida de ahorro (HU-07)
  const [calcMode, setCalcMode] = useState<"soles" | "volume">("soles");
  const [calcAmount, setCalcAmount] = useState("50");

  const calcValidation = useMemo(
    () => calculatorAmountSchema.safeParse(calcAmount),
    [calcAmount]
  );

  const savings = useMemo(() => {
    if (!calcValidation.success) return null;
    return calculateFuelSavings(calcMode, calcValidation.data, results);
  }, [calcMode, calcValidation, results]);

  // Confirmación comunitaria + modal de reporte + modal Sello Grifo Transparente
  const [stationActionFeedback, setStationActionFeedback] = useState<
    Record<string, { type: "ok" | "error"; text: string }>
  >({});
  const [confirmBusyStationId, setConfirmBusyStationId] = useState<string | null>(
    null
  );
  const [reportModalStation, setReportModalStation] =
    useState<PriceResult | null>(null);
  const [reportFuelType, setReportFuelType] = useState<FuelType>("REGULAR");
  const [reportPriceInput, setReportPriceInput] = useState("");
  const [reportComment, setReportComment] = useState("");
  const [reportFormError, setReportFormError] = useState("");

  const [sealModalStation, setSealModalStation] = useState<PriceResult | null>(
    null
  );
  const siteOrigin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "https://gasope.pe"
  );

  async function locate(fallbackToPlaza = false): Promise<{
    coords: Coordinates;
    source: "gps" | "plaza" | "demo";
  } | null> {
    if (demo) {
      setOrigin(PLAZA_DE_ARMAS_HUAMANGA);
      setOriginSource("demo");
      setLocationNotice("Ubicación de demostración en Plaza de Armas.");
      return { coords: PLAZA_DE_ARMAS_HUAMANGA, source: "demo" };
    }

    if (!navigator.geolocation) {
      if (fallbackToPlaza) {
        setOrigin(PLAZA_DE_ARMAS_HUAMANGA);
        setOriginSource("plaza");
        setLocationNotice(
          "Tu navegador no soporta GPS. Usando Plaza de Armas de Huamanga (-13.1631, -74.2236) como inicio."
        );
        return { coords: PLAZA_DE_ARMAS_HUAMANGA, source: "plaza" };
      }
      setLocationNotice(
        "Este navegador no ofrece geolocalización. Puedes filtrar por distrito."
      );
      return null;
    }

    setLocationBusy(true);
    setLocationNotice("");
    try {
      const { coords } = await new Promise<GeolocationPosition>(
        (resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 8000,
            maximumAge: 60_000,
          })
      );
      const coordinates = {
        latitude: coords.latitude,
        longitude: coords.longitude,
      };
      setOrigin(coordinates);
      setOriginSource("gps");
      setLocationNotice("Ubicación GPS activada. Distancias calculadas desde tu posición.");
      return { coords: coordinates, source: "gps" };
    } catch {
      if (fallbackToPlaza) {
        setOrigin(PLAZA_DE_ARMAS_HUAMANGA);
        setOriginSource("plaza");
        setLocationNotice(
          "GPS no disponible o denegado. Usando como punto de partida la Plaza de Armas de Huamanga (-13.1631, -74.2236)."
        );
        return { coords: PLAZA_DE_ARMAS_HUAMANGA, source: "plaza" };
      }
      setLocationNotice(
        "No pudimos acceder a tu GPS. Revisa los permisos o usa el filtro por distrito."
      );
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

  async function fetchDirectOsrmRoute(
    start: Coordinates,
    end: Coordinates,
    signal: AbortSignal
  ): Promise<DrivingRoute | null> {
    const url = `https://router.project-osrm.org/route/v1/driving/${start.longitude.toFixed(6)},${start.latitude.toFixed(6)};${end.longitude.toFixed(6)},${end.latitude.toFixed(6)}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const parsed = osrmResponse.safeParse(await res.json());
    if (parsed.success && parsed.data.code === "Ok") {
      return parsed.data.routes[0];
    }
    return null;
  }

  async function requestRoute(station: PriceResult) {
    clearRoute();
    setSelectedAdId(null);
    setSelected(station.station_id);
    setMap(true);

    requestAnimationFrame(() => {
      mapSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    const controller = new AbortController();
    routeController.current = controller;
    setRouting(true);

    const startResult =
      origin && originSource
        ? { coords: origin, source: originSource }
        : await locate(true);

    if (controller.signal.aborted) return;

    const start = startResult?.coords ?? PLAZA_DE_ARMAS_HUAMANGA;

    try {
      const response = await fetch("/api/precios/ruta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: start,
          destination: {
            latitude: station.latitude,
            longitude: station.longitude,
          },
        }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (response.ok) {
        const parsed = drivingRoute.safeParse(await response.json());
        if (parsed.success) {
          setRoute(parsed.data);
          return;
        }
      }

      // Respaldo directo a router.project-osrm.org si el proxy devuelve error
      const directRoute = await fetchDirectOsrmRoute(
        start,
        { latitude: station.latitude, longitude: station.longitude },
        controller.signal
      );
      if (controller.signal.aborted) return;

      if (directRoute) {
        setRoute(directRoute);
      } else {
        setRouteError(routeUnavailable);
      }
    } catch {
      if (controller.signal.aborted) return;
      try {
        const directRoute = await fetchDirectOsrmRoute(
          start,
          { latitude: station.latitude, longitude: station.longitude },
          controller.signal
        );
        if (!controller.signal.aborted && directRoute) {
          setRoute(directRoute);
          return;
        }
      } catch {
        // fallback error handled below
      }
      if (!controller.signal.aborted) setRouteError(routeUnavailable);
    } finally {
      if (!controller.signal.aborted) setRouting(false);
    }
  }

  async function checkStationCooldown(
    userId: string,
    stationId: string
  ): Promise<number> {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(
        getCooldownStorageKey(userId, stationId)
      );
      if (raw) {
        const expiresAt = Number(raw);
        if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
          return expiresAt - Date.now();
        }
      }
    }

    const supabase = createClient();
    const cutoffIso = new Date(Date.now() - COOLDOWN_MS).toISOString();
    const { data } = await supabase
      .from("price_confirmations")
      .select("created_at")
      .eq("user_id", userId)
      .eq("station_id", stationId)
      .gte("created_at", cutoffIso)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data?.created_at) {
      const createdMs = new Date(data.created_at).getTime();
      const remaining = createdMs + COOLDOWN_MS - Date.now();
      if (remaining > 0) {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            getCooldownStorageKey(userId, stationId),
            String(createdMs + COOLDOWN_MS)
          );
        }
        return remaining;
      }
    }

    return 0;
  }

  async function submitCommunityConfirmation(params: {
    station: PriceResult;
    fuelType: FuelType;
    priceToSend: number;
    isAccurate: boolean;
    comment?: string;
  }): Promise<boolean> {
    setConfirmBusyStationId(params.station.station_id);
    setStationActionFeedback((prev) => {
      const next = { ...prev };
      delete next[params.station.station_id];
      return next;
    });

    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();

      if (authError || !authData.user) {
        setStationActionFeedback((prev) => ({
          ...prev,
          [params.station.station_id]: {
            type: "error",
            text: "Inicia sesión para confirmar o reportar precios comunitarios.",
          },
        }));
        return false;
      }

      if (!authData.user.email_confirmed_at) {
        setStationActionFeedback((prev) => ({
          ...prev,
          [params.station.station_id]: {
            type: "error",
            text: "Confirma primero tu correo electrónico para enviar reportes comunitarios.",
          },
        }));
        return false;
      }

      const remainingMs = await checkStationCooldown(
        authData.user.id,
        params.station.station_id
      );

      if (remainingMs > 0) {
        const msg = `Control anti-spam: ya registraste una confirmación en este grifo. Podrás volver a confirmar en ${formatCooldownRemaining(remainingMs)}.`;
        setStationActionFeedback((prev) => ({
          ...prev,
          [params.station.station_id]: { type: "error", text: msg },
        }));
        setReportFormError(msg);
        return false;
      }

      const { error } = await supabase.from("price_confirmations").insert({
        station_id: params.station.station_id,
        fuel_type: params.fuelType,
        user_id: authData.user.id,
        reported_price: params.priceToSend,
        is_accurate: params.isAccurate,
        comment: params.comment?.trim() || null,
      });

      if (error) {
        const isPolicyCooldown =
          error.code === "42501" ||
          error.message.toLowerCase().includes("row-level security");
        const msg = isPolicyCooldown
          ? "Control anti-spam: espera 15 minutos antes de enviar otro reporte para este grifo."
          : "No se pudo guardar tu reporte en este momento. Intenta nuevamente.";

        setStationActionFeedback((prev) => ({
          ...prev,
          [params.station.station_id]: { type: "error", text: msg },
        }));
        setReportFormError(msg);
        return false;
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          getCooldownStorageKey(authData.user.id, params.station.station_id),
          String(Date.now() + COOLDOWN_MS)
        );
      }

      const nowFormatted = formatPriceUpdate(new Date().toISOString());
      setStationActionFeedback((prev) => ({
        ...prev,
        [params.station.station_id]: {
          type: "ok",
          text: params.isAccurate
            ? `¡Precio confirmado (${nowFormatted})! Gracias por mantener Ayacucho transparente.`
            : `Actualización reportada para ${FUEL_LABELS[params.fuelType]} (${nowFormatted}).`,
        },
      }));
      refresh();
      return true;
    } finally {
      setConfirmBusyStationId(null);
    }
  }

  function openReportModal(station: PriceResult) {
    setReportModalStation(station);
    setReportFuelType(fuel);
    setReportPriceInput(station.price.toFixed(2));
    setReportComment("");
    setReportFormError("");
  }

  async function handleSubmitReportModal(event: React.FormEvent) {
    event.preventDefault();
    if (!reportModalStation) return;

    const parsed = reportPriceSchema.safeParse({
      fuelType: reportFuelType,
      reportedPrice: reportPriceInput,
      comment: reportComment,
    });

    if (!parsed.success) {
      setReportFormError(
        parsed.error.issues[0]?.message ?? "Revisa el precio ingresado."
      );
      return;
    }

    const ok = await submitCommunityConfirmation({
      station: reportModalStation,
      fuelType: parsed.data.fuelType,
      priceToSend: parsed.data.reportedPrice,
      isAccurate: false,
      comment: parsed.data.comment,
    });

    if (ok) {
      setReportModalStation(null);
    }
  }

  const unitPluralLabel = fuelUnit(fuel) === "galón" ? "Galones" : "m³";
  const unitShortLabel = fuelUnit(fuel) === "galón" ? "gal" : "m³";

  return (
    <div className="min-h-screen flex-1 bg-[#0B1410] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-8 sm:pt-8 lg:pb-12">
        <header className="flex items-center justify-between rounded-2xl border border-[#1F362C] bg-[#13201A] px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold">
            <span className="grid size-10 place-items-center rounded-xl bg-[#34D399] text-[#062419]">
              <Fuel size={20} />
            </span>
            <span>
              GASOPE <span className="text-[#34D399]">Ayacucho</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/suscripciones"
              className="hidden rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/40 sm:inline-flex"
            >
              Planes para grifos
            </Link>
            <Link
              href="/perfil"
              aria-label="Mi perfil"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-xs font-semibold text-slate-100 transition hover:border-emerald-400/40"
            >
              <UserRound size={16} className="text-[#34D399]" />
              <span className="hidden sm:inline">Mi perfil</span>
            </Link>
          </div>
        </header>

        <main className="pt-6 sm:pt-8">
          {demo && (
            <p
              role="note"
              className="mb-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-200"
            >
              <strong>Demostración local.</strong> Grifos, precios y stock
              ficticios. Ubicación simulada y rutas OSRM de muestra.
            </p>
          )}

          <div className="mb-5">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-[#34D399]">
              <MapPin size={15} /> Huamanga, Ayacucho · Acceso 100 % público
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 sm:text-4xl">
              Precios de combustible en vivo
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Compara tarifas en{" "}
              <span className="font-semibold text-[#34D399]">S/ XX.XX</span>,
              calcula tu ahorro real y traza tu ruta por carretera.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
            {/* Barra lateral: Filtros + Calculadora */}
            <div className="min-w-0 space-y-4">
              <section
                aria-label="Filtros de combustible"
                className="min-w-0 space-y-4 rounded-2xl border border-[#1F362C] bg-[#13201A] p-4"
              >
                <button
                  type="button"
                  className={`${btnSecondary} w-full`}
                  disabled={locationBusy || routing}
                  onClick={async () => {
                    if (await locate(false)) clearRoute();
                  }}
                >
                  <Crosshair size={16} className="text-[#34D399]" />
                  <span>
                    {demo
                      ? "Usar ubicación de demostración"
                      : locationBusy
                        ? "Buscando GPS…"
                        : originSource === "gps"
                          ? "Actualizar mi GPS"
                          : "Usar mi ubicación GPS"}
                  </span>
                </button>

                {locationNotice && (
                  <p
                    role="status"
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      originSource === "plaza"
                        ? "border-amber-400/35 bg-amber-500/10 text-amber-200"
                        : "border-[#1F362C] bg-[#0D1713] text-emerald-200"
                    }`}
                  >
                    {locationNotice}
                  </p>
                )}

                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-semibold text-slate-100">
                    Tipo de combustible
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {FUELS.map((value) => (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={fuel === value}
                        className={pillChoice(fuel === value, true)}
                        onClick={() => {
                          if (fuel === value) return;
                          clearRoute();
                          setSelected(null);
                          setFuel(value);
                        }}
                      >
                        {FUEL_LABELS[value]}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor="fuel-price-district"
                    className="block text-sm font-semibold text-slate-100"
                  >
                    Distrito de Huamanga
                  </label>
                  <select
                    id="fuel-price-district"
                    value={district}
                    onChange={(event) => {
                      const parsed = huamangaDistrictSchema.safeParse(
                        event.target.value
                      );
                      clearRoute();
                      setDistrict(parsed.success ? parsed.data : "");
                    }}
                    className="mt-2 block min-h-11 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                  >
                    <option value="">Todos los distritos (5)</option>
                    {HUAMANGA_DISTRICTS.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-200">
                  <input
                    type="checkbox"
                    checked={onlyStock}
                    onChange={(event) => {
                      clearRoute();
                      setOnlyStock(event.target.checked);
                    }}
                    className="size-4 accent-[#34D399]"
                  />
                  Solo combustible disponible
                </label>
              </section>

              {/* Calculadora rápida de ahorro */}
              <section
                aria-label="Calculadora rápida de ahorro"
                className="min-w-0 space-y-3 rounded-2xl border border-[#1F362C] bg-[#13201A] p-4"
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#34D399]/15 text-[#34D399]">
                    <Calculator size={16} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold leading-tight text-slate-100">
                      Calculadora de ahorro
                    </h2>
                    <p className="text-xs text-slate-300">
                      {FUEL_LABELS[fuel]} · {district || "Huamanga"}
                    </p>
                  </div>
                </div>

                <div
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#1F362C] bg-[#0D1713] p-1"
                  role="group"
                  aria-label="Modo de cálculo"
                >
                  <button
                    type="button"
                    aria-pressed={calcMode === "soles"}
                    onClick={() => {
                      setCalcMode("soles");
                      if (calcAmount === "5") setCalcAmount("50");
                    }}
                    className={`min-h-9 rounded-lg px-2 text-xs font-bold transition ${
                      calcMode === "soles"
                        ? "bg-[#34D399] text-[#062419]"
                        : "text-slate-300 hover:bg-[#16261F]"
                    }`}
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
                    className={`min-h-9 rounded-lg px-2 text-xs font-bold transition ${
                      calcMode === "volume"
                        ? "bg-[#34D399] text-[#062419]"
                        : "text-slate-300 hover:bg-[#16261F]"
                    }`}
                  >
                    Por {unitPluralLabel}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="savings-calc-amount"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {calcMode === "soles"
                      ? "Monto a cargar (S/)"
                      : `Cantidad a cargar (${unitShortLabel})`}
                  </label>
                  <input
                    id="savings-calc-amount"
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={calcAmount}
                    onChange={(event) => setCalcAmount(event.target.value)}
                    placeholder={calcMode === "soles" ? "50.00" : "5"}
                    className="mt-1.5 block min-h-11 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm tabular-nums text-slate-100 focus:border-[#34D399] focus:outline-none"
                  />
                  {!calcValidation.success && (
                    <p className="mt-1 text-xs text-rose-300">
                      {calcValidation.error.issues[0]?.message}
                    </p>
                  )}
                  <div className="mt-2 flex gap-1.5">
                    {(calcMode === "soles"
                      ? ["20", "50", "100"]
                      : ["2", "5", "10"]
                    ).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCalcAmount(preset)}
                        className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold tabular-nums whitespace-nowrap transition ${
                          calcAmount === preset
                            ? "border-[#34D399] bg-[#34D399]/15 text-[#34D399]"
                            : "border-[#1F362C] bg-[#0D1713] text-slate-300 hover:bg-[#16261F]"
                        }`}
                      >
                        {calcMode === "soles"
                          ? `S/ ${preset}`
                          : `${preset} ${unitShortLabel}`}
                      </button>
                    ))}
                  </div>
                </div>

                {savings ? (
                  <div className="space-y-2.5 rounded-xl border border-[#1F362C] bg-[#0D1713] p-3">
                    <div className="rounded-lg border border-emerald-500/25 bg-[#16261F] p-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-200">
                        Ahorro estimado
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold text-[#34D399]">
                        <PriceAmount amount={savings.ahorro} />
                      </p>
                      <p className="mt-1 text-xs text-slate-300">
                        {calcMode === "soles" ? (
                          <>
                            Base comparable:{" "}
                            <strong className="tabular-nums text-slate-100">
                              {savings.galonesBase.toFixed(2)} {unitShortLabel}
                            </strong>{" "}
                            (al precio máx.) · Rinde{" "}
                            <strong className="tabular-nums text-[#34D399]">
                              {savings.galonesEnBarato.toFixed(2)}{" "}
                              {unitShortLabel}
                            </strong>{" "}
                            en el más barato.
                          </>
                        ) : (
                          <>
                            Pagas{" "}
                            <PriceAmount
                              amount={savings.cheapestTotal}
                              className="font-bold text-[#34D399]"
                            />{" "}
                            vs.{" "}
                            <PriceAmount
                              amount={savings.expensiveTotal}
                              className="font-semibold text-amber-200"
                            />{" "}
                            por{" "}
                            <strong className="tabular-nums">
                              {savings.galonesBase.toFixed(2)} {unitShortLabel}
                            </strong>
                            .
                          </>
                        )}
                      </p>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-400">Precio mínimo:</span>
                        <span className="text-right font-semibold text-[#34D399]">
                          {savings.cheapest.name}{" "}
                          <span className="ml-1">
                            (<PriceAmount amount={savings.precioMin} />)
                          </span>
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-400">Precio máximo:</span>
                        <span className="text-right font-semibold text-amber-200">
                          {savings.mostExpensive.name}{" "}
                          <span className="ml-1">
                            (<PriceAmount amount={savings.precioMax} />)
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#1F362C] bg-[#0D1713] p-3 text-xs text-slate-300">
                    {results.length < 2
                      ? "Se necesitan al menos 2 grifos en la lista para comparar el precio mínimo y máximo."
                      : "Ingresa un monto mayor a 0 para calcular tu ahorro."}
                  </p>
                )}
              </section>
            </div>

            {/* Panel principal: Lista / Mapa + Resultados + Aliados en ruta */}
            <section aria-label="Grifos encontrados" className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="flex gap-1.5"
                  role="group"
                  aria-label="Orden de resultados"
                >
                  <button
                    type="button"
                    className={pillChoice(order === "price")}
                    aria-pressed={order === "price"}
                    onClick={() => setOrder("price")}
                  >
                    Menor precio
                  </button>
                  <button
                    type="button"
                    className={pillChoice(order === "distance")}
                    aria-pressed={order === "distance"}
                    disabled={locationBusy || routing}
                    onClick={async () => {
                      if (origin || (await locate(true))) setOrder("distance");
                    }}
                  >
                    Más cercano
                  </button>
                </div>

                <div
                  className="flex gap-1.5"
                  role="group"
                  aria-label="Vista de resultados"
                >
                  <button
                    type="button"
                    aria-pressed={!map}
                    className={pillChoice(!map)}
                    onClick={() => setMap(false)}
                  >
                    <List size={15} /> Lista
                  </button>
                  <button
                    type="button"
                    aria-pressed={map}
                    className={pillChoice(map)}
                    onClick={() => setMap(true)}
                  >
                    <MapPin size={15} /> Mapa
                  </button>
                </div>
              </div>

              {current?.failed && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-sm text-amber-200"
                >
                  <span>
                    {current.hasData
                      ? "Mostramos la última consulta. No pudimos actualizar los precios."
                      : "No pudimos cargar los precios. Revisa tu conexión."}
                  </span>
                  <button
                    type="button"
                    onClick={refresh}
                    className="min-h-9 rounded-lg border border-amber-400/50 px-3 text-xs font-bold"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {!current && (
                <p
                  role="status"
                  className="rounded-2xl border border-[#1F362C] bg-[#13201A] p-5 text-sm text-slate-300"
                >
                  Consultando precios de {FUEL_LABELS[fuel]}…
                </p>
              )}

              {current?.hasData && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span role="status" className="font-bold text-slate-100">
                    {results.length}{" "}
                    {results.length === 1
                      ? "grifo encontrado"
                      : "grifos encontrados"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Radio
                      size={13}
                      className={
                        connected ? "text-[#34D399]" : "text-amber-300"
                      }
                    />
                    {demo
                      ? "Datos ficticios"
                      : offline
                        ? "Sin conexión · última consulta"
                        : connected
                          ? "En directo (Supabase Realtime)"
                          : "Actualización periódica"}
                  </span>
                </div>
              )}

              {current?.hasData && results.length === 0 && (
                <div className="rounded-2xl border border-[#1F362C] bg-[#13201A] p-5">
                  <p className="font-bold text-slate-100">
                    No hay precios para esta búsqueda.
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    Prueba con otro combustible o cambia los filtros.
                  </p>
                  {(district || onlyStock) && (
                    <button
                      type="button"
                      className={`${btnSecondary} mt-3`}
                      onClick={() => {
                        setDistrict("");
                        setOnlyStock(false);
                      }}
                    >
                      Quitar filtros
                    </button>
                  )}
                </div>
              )}

              {map ? (
                <div
                  ref={mapSectionRef}
                  className="scroll-mt-6 overflow-hidden rounded-2xl border border-[#1F362C] bg-[#13201A]"
                >
                  <PriceMap
                    demo={demo}
                    fuel={fuel}
                    results={results}
                    routeAds={nearbyAds}
                    origin={origin}
                    originSource={originSource}
                    selected={destination?.station_id}
                    selectedAdId={selectedAdId}
                    route={destination ? route : null}
                    routing={routing}
                    routeError={routeError}
                    onSelect={(id) => {
                      setSelectedAdId(null);
                      if (id !== effectiveSelected) {
                        clearRoute();
                        setSelected(id);
                      }
                    }}
                    onSelectAd={(adId) => {
                      clearRoute();
                      setSelected(null);
                      setSelectedAdId(adId);
                    }}
                  />

                  {destination && (
                    <div className="space-y-3 border-t border-[#1F362C] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="break-words text-base font-bold text-slate-100">
                              {destination.name}
                            </h2>
                            {destination.is_transparent_sealed && (
                              <button
                                type="button"
                                onClick={() => setSealModalStation(destination)}
                                className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-gradient-to-r from-emerald-500/15 to-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 transition hover:border-amber-300"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                                <span>Sello Grifo Transparente</span>
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-slate-300">
                            <PriceAmount
                              amount={destination.price}
                              className="font-extrabold text-[#34D399]"
                            />{" "}
                            por {fuelUnit(fuel)} · {destination.district}
                          </p>
                          <p className="text-xs text-slate-400">
                            {(destination.confirmations_count ?? 0) > 0
                              ? `${destination.confirmations_count} confirmaciones comunitarias · Última: ${formatPriceUpdate(destination.last_confirmed_at!)}`
                              : "Sin confirmaciones comunitarias recientes"}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={btnSecondary}
                            disabled={
                              confirmBusyStationId === destination.station_id
                            }
                            onClick={() =>
                              void submitCommunityConfirmation({
                                station: destination,
                                fuelType: fuel,
                                priceToSend: destination.price,
                                isAccurate: true,
                              })
                            }
                          >
                            <CheckCircle2 size={15} className="text-[#34D399]" />
                            <span>Confirmar precio</span>
                          </button>
                          <button
                            type="button"
                            className={btnSecondary}
                            onClick={() => openReportModal(destination)}
                          >
                            <Flag size={14} />
                            <span>Reportar</span>
                          </button>
                          <button
                            type="button"
                            className={btnPrimary}
                            disabled={routing || locationBusy}
                            onClick={() => void requestRoute(destination)}
                          >
                            <Navigation size={15} />
                            <span>
                              {routeError ? "Reintentar ruta" : "Cómo llegar"}
                            </span>
                          </button>
                        </div>
                      </div>

                      {stationActionFeedback[destination.station_id] && (
                        <p
                          role="status"
                          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                            stationActionFeedback[destination.station_id]
                              .type === "ok"
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                              : "border-amber-400/40 bg-amber-500/10 text-amber-200"
                          }`}
                        >
                          {stationActionFeedback[destination.station_id].text}{" "}
                          {stationActionFeedback[
                            destination.station_id
                          ].text.includes("Inicia sesión") && (
                            <Link
                              href="/login?next=/precios"
                              className="ml-1 font-bold text-[#34D399] underline"
                            >
                              Ir a iniciar sesión
                            </Link>
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <ul className="space-y-3">
                  {results.map((station) => {
                    const isSelected = effectiveSelected === station.station_id;
                    const feedback = stationActionFeedback[station.station_id];
                    const isBusy =
                      confirmBusyStationId === station.station_id;
                    const confirmCount = station.confirmations_count ?? 0;

                    return (
                      <li
                        key={station.station_id}
                        className={`rounded-2xl border bg-[#13201A] p-4 transition ${
                          isSelected
                            ? "border-[#34D399] ring-1 ring-[#34D399]/30"
                            : "border-[#1F362C] hover:border-emerald-500/35"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="break-words text-base font-bold text-slate-100">
                                {station.name}
                              </h2>
                              {station.is_transparent_sealed && (
                                <button
                                  type="button"
                                  onClick={() => setSealModalStation(station)}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-gradient-to-r from-emerald-500/15 to-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 transition hover:border-amber-300"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                                  <span>Sello Grifo Transparente</span>
                                </button>
                              )}
                            </div>
                            <p className="break-words text-sm text-slate-300">
                              {station.address}
                            </p>
                            <p className="text-xs text-slate-400">
                              {station.district}
                              {station.distanceKm !== null &&
                                ` · ${formatDistance(station.distanceKm)}`}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-xl font-extrabold text-[#34D399]">
                              <PriceAmount amount={station.price} />
                            </p>
                            <p className="text-xs text-slate-400">
                              por {fuelUnit(fuel)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F362C] pt-3">
                          <div className="space-y-1 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  station.in_stock
                                    ? "text-[#34D399]"
                                    : "text-amber-300"
                                }`}
                              >
                                {station.in_stock ? "Disponible" : "Sin stock"}
                              </span>
                              <span className="text-slate-500">·</span>
                              <span className="inline-flex items-center gap-1 text-slate-300">
                                <BadgeCheck className="h-3.5 w-3.5 text-[#34D399]" />
                                <strong className="tabular-nums text-slate-100">
                                  {confirmCount}
                                </strong>{" "}
                                {confirmCount === 1
                                  ? "confirmación"
                                  : "confirmaciones"}
                              </span>
                            </div>

                            <p className="flex items-center gap-1.5 text-slate-400">
                              <Clock3 size={12} />
                              <span>
                                Tarifa: {formatPriceUpdate(station.updated_at)}
                                {station.last_confirmed_at &&
                                  ` · Verificado: ${formatPriceUpdate(station.last_confirmed_at)}`}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={btnSecondary}
                              disabled={isBusy}
                              onClick={() =>
                                void submitCommunityConfirmation({
                                  station,
                                  fuelType: fuel,
                                  priceToSend: station.price,
                                  isAccurate: true,
                                })
                              }
                            >
                              <CheckCircle2
                                size={14}
                                className="text-[#34D399]"
                              />
                              <span>
                                {isBusy ? "Enviando…" : "Confirmar precio"}
                              </span>
                            </button>

                            <button
                              type="button"
                              className={btnSecondary}
                              disabled={isBusy}
                              onClick={() => openReportModal(station)}
                            >
                              <Flag size={13} />
                              <span>Reportar</span>
                            </button>

                            <button
                              type="button"
                              className={btnPrimary}
                              disabled={routing || locationBusy}
                              onClick={() => void requestRoute(station)}
                            >
                              <Navigation size={15} />
                              <span>Cómo llegar</span>
                            </button>
                          </div>
                        </div>

                        {feedback && (
                          <p
                            role="status"
                            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                              feedback.type === "ok"
                                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                                : "border-amber-400/40 bg-amber-500/10 text-amber-200"
                            }`}
                          >
                            {feedback.text}{" "}
                            {feedback.text.includes("Inicia sesión") && (
                              <Link
                                href="/login?next=/precios"
                                className="ml-1 font-bold text-[#34D399] underline"
                              >
                                Ir a iniciar sesión
                              </Link>
                            )}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Release 2: Publicidad geolocalizada discreta de Talleres y Autopartes */}
              {nearbyAds.length > 0 && (
                <section
                  aria-label="Comercios automotrices aliados en ruta"
                  className="mt-6 rounded-2xl border border-[#1F362C] bg-[#13201A] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F362C] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                        <Wrench className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-sm font-bold text-slate-100">
                          Talleres, lubricentros y autopartes cercanos
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          Publicidad geolocalizada en ruta · Plan aliados{" "}
                          <PriceAmount
                            amount={2}
                            className="font-semibold text-amber-200"
                          />
                          /semana
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                      Aliado en ruta
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {nearbyAds.map((ad) => (
                      <article
                        key={ad.id}
                        className="flex flex-col justify-between rounded-xl border border-[#1F362C] bg-[#0D1713] p-3.5"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                              Aliado en ruta
                            </span>
                            <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                              {ad.district}
                              {ad.distanceKm !== null &&
                                ` · ${formatDistance(ad.distanceKm)}`}
                            </span>
                          </div>

                          <h3 className="text-sm font-bold text-slate-100">
                            {ad.business_name}
                          </h3>

                          <p className="text-xs font-medium text-emerald-200">
                            {ROUTE_AD_CATEGORY_LABELS[ad.category]}
                            {ad.specialty ? ` · ${ad.specialty}` : ""}
                          </p>

                          <p className="text-xs text-slate-400">{ad.address}</p>

                          {ad.coupon_text && (
                            <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
                              <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                              <span>{ad.coupon_text}</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F362C] pt-2.5 text-xs">
                          {ad.phone ? (
                            <a
                              href={`tel:${ad.phone.replace(/\s+/g, "")}`}
                              className="inline-flex items-center gap-1 font-semibold text-slate-300 hover:text-[#34D399]"
                            >
                              <Phone className="h-3.5 w-3.5 text-[#34D399]" />
                              <span>{ad.phone}</span>
                            </a>
                          ) : (
                            <span className="text-slate-500">Huamanga</span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              clearRoute();
                              setSelected(null);
                              setSelectedAdId(ad.id);
                              setMap(true);
                              requestAnimationFrame(() => {
                                mapSectionRef.current?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                              });
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            <span>Ver en mapa</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Modal: Reportar otro precio o actualizar tarifa comunitaria */}
      {reportModalStation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#1F362C] bg-[#13201A] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#1F362C] pb-3">
              <div>
                <h2
                  id="report-modal-title"
                  className="text-base font-bold text-slate-100"
                >
                  Reportar precio en grifo
                </h2>
                <p className="text-xs text-slate-300">
                  {reportModalStation.name} · {reportModalStation.district}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setReportModalStation(null)}
                className="rounded-lg border border-[#1F362C] bg-[#0D1713] p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReportModal} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="report-fuel-select"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Combustible
                </label>
                <select
                  id="report-fuel-select"
                  value={reportFuelType}
                  onChange={(e) =>
                    setReportFuelType(e.target.value as FuelType)
                  }
                  className="mt-1 block min-h-10 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm text-slate-100"
                >
                  {FUELS.map((item) => (
                    <option key={item} value={item}>
                      {FUEL_LABELS[item]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-price-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Precio visto en surtidor (S/)
                </label>
                <input
                  id="report-price-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={reportPriceInput}
                  onChange={(e) => setReportPriceInput(e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm tabular-nums text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="report-comment-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Comentario breve (opcional)
                </label>
                <input
                  id="report-comment-input"
                  type="text"
                  maxLength={180}
                  placeholder="Ej. Precio actualizado en tótem principal"
                  value={reportComment}
                  onChange={(e) => setReportComment(e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm text-slate-100 placeholder:text-slate-500"
                />
              </div>

              {reportFormError && (
                <p
                  role="alert"
                  className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
                >
                  {reportFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportModalStation(null)}
                  className={btnSecondary}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    confirmBusyStationId === reportModalStation.station_id
                  }
                  className={btnPrimary}
                >
                  {confirmBusyStationId === reportModalStation.station_id
                    ? "Enviando…"
                    : "Enviar reporte"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Sello Grifo Transparente + Historial + QR escaneable */}
      {sealModalStation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="seal-modal-title"
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#1F362C] bg-[#13201A] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#1F362C] pb-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-gradient-to-r from-emerald-500/15 to-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Sello Grifo Transparente</span>
                </span>
                <h2
                  id="seal-modal-title"
                  className="text-base font-bold text-slate-100"
                >
                  {sealModalStation.name}
                </h2>
                <p className="text-xs text-slate-300">
                  {sealModalStation.address} · {sealModalStation.district}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal de transparencia"
                onClick={() => setSealModalStation(null)}
                className="rounded-lg border border-[#1F362C] bg-[#0D1713] p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)] sm:items-center">
              <div className="flex flex-col items-center rounded-2xl border border-[#1F362C] bg-white p-3">
                <QRCodeSVG
                  value={`${siteOrigin}/precios?grifo=${encodeURIComponent(
                    sealModalStation.qr_code_token || sealModalStation.station_id
                  )}`}
                  size={124}
                  level="M"
                />
                <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-[#062419]">
                  <QrCode className="h-3 w-3" />
                  Escanea en surtidor
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-semibold text-emerald-200">
                  Estación con tarifas verificadas sin discrepancias recientes.
                </p>
                <p className="text-slate-300">
                  Precio publicado ({FUEL_LABELS[fuel]}):{" "}
                  <PriceAmount
                    amount={sealModalStation.price}
                    className="font-bold text-[#34D399]"
                  />
                </p>
                <p className="text-slate-400">
                  Confirmaciones totales:{" "}
                  <strong className="tabular-nums text-slate-100">
                    {sealModalStation.confirmations_count ?? 0}
                  </strong>
                </p>
                <a
                  href={`${siteOrigin}/precios?grifo=${encodeURIComponent(
                    sealModalStation.qr_code_token || sealModalStation.station_id
                  )}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#34D399] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Enlace directo del grifo</span>
                </a>
              </div>
            </div>

            <div className="mt-4 border-t border-[#1F362C] pt-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Historial de verificaciones recientes
              </h3>
              {sealModalStation.recent_confirmations &&
              sealModalStation.recent_confirmations.length > 0 ? (
                <ul className="mt-2.5 space-y-2">
                  {sealModalStation.recent_confirmations.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-100">
                          {FUEL_LABELS[item.fuel_type]} ·{" "}
                          <PriceAmount
                            amount={item.reported_price}
                            className="text-[#34D399]"
                          />
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatPriceUpdate(item.created_at)}
                          {item.comment ? ` · ${item.comment}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          item.is_accurate
                            ? "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]"
                            : "border-amber-400/35 bg-amber-500/15 text-amber-200"
                        }`}
                      >
                        {item.is_accurate ? "Verificado" : "Reporte"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-400">
                  Aprobado por RUC y monitoreo de GASOPE Ayacucho. Aún no
                  registra reportes comunitarios individuales.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Navegación móvil inferior */}
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-[500] flex justify-around border-t border-[#1F362C] bg-[#0D1713]/95 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-xs backdrop-blur-md lg:hidden"
      >
        <Link
          className="flex min-w-16 flex-col items-center gap-1 p-1 text-slate-300"
          href="/"
        >
          <House size={18} /> Inicio
        </Link>
        <Link
          aria-current="page"
          className="flex min-w-16 flex-col items-center gap-1 p-1 font-bold text-[#34D399]"
          href="/precios"
        >
          <Fuel size={18} /> Precios
        </Link>
        <Link
          className="flex min-w-16 flex-col items-center gap-1 p-1 text-slate-300"
          href="/perfil"
        >
          <UserRound size={18} /> Mi perfil
        </Link>
      </nav>
    </div>
  );
}
