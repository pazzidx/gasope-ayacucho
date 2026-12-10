"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { BadgeCheck, Calculator, ExternalLink, Navigation, X } from "lucide-react";
import { z } from "zod";
import { FUEL_LABELS, formatFuelPrice, formatPriceUpdate, fuelUnit, type Coordinates } from "@/lib/fuel-prices/comparator";
import { createClient } from "@/lib/supabase/client";
import { googleDirections, loadPhotos, sealLabels, stationDetails, week } from "@/lib/release-2/public-data";
import type { RoadTrip } from "@/lib/release-2/savings";
import type { FuelType, PublicStation } from "@/types/database";
import StationReport from "./StationReport";

type Details = z.infer<typeof stationDetails>;
type StationPrice = Details["prices"][number];
const indicators = { CONFIRMADO: "Precio confirmado", PENDIENTE: "Pendiente de confirmación", DESACTUALIZADO: "Precio desactualizado" };

function openStatus(hours: Details["hours"]) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Lima", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts();
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.find(part => part.type === "weekday")?.value ?? "");
  const now = `${parts.find(part => part.type === "hour")?.value}:${parts.find(part => part.type === "minute")?.value}`;
  const today = hours[week[day]];
  const previous = hours[week[(day + 6) % 7]];
  if (previous && previous !== "closed" && previous.close < previous.open && now < previous.close) return "Abierto";
  if (!today) return "Estado actual sin información";
  if (today !== "closed" && today.open <= now && (today.close < today.open || now < today.close)) return "Abierto";
  return "Cerrado";
}

export function PublicPhotos({ folder, name }: { folder: string; name: string }) {
  const [photos, setPhotos] = useState<{ folder: string; urls: string[]; failed: boolean }>();
  useEffect(() => {
    let disposed = false;
    async function load() {
      try {
        const images = await loadPhotos(createClient(), folder);
        if (!disposed) setPhotos({ folder, urls: images.map(image => image.url), failed: false });
      } catch {
        if (!disposed) setPhotos({ folder, urls: [], failed: true });
      }
    }
    void load();
    const timer = setInterval(() => void load(), 240_000);
    return () => { disposed = true; clearInterval(timer); };
  }, [folder]);
  if (photos?.folder !== folder) return <p role="status" className="text-sm text-slate-500">Cargando fotografías…</p>;
  if (!photos.urls.length) return <p className="text-sm text-slate-500">{photos.failed ? "Fotografías no disponibles en este momento." : "Sin fotografías publicadas."}</p>;
  return <div className="flex snap-x gap-2 overflow-x-auto pb-1">
    {photos.urls.map((url, index) =>
      // Signed URLs rotate and are loaded directly from the configured private bucket.
      // eslint-disable-next-line @next/next/no-img-element
      <img key={url} src={url} alt={`${name} · fotografía ${index + 1}`} loading="lazy" className="h-36 w-56 shrink-0 snap-start rounded-xl object-cover" />)}
  </div>;
}

function PriceFeedback({ stationId, price, onSaved }: { stationId: string; price: StationPrice; onSaved: () => void }) {
  const [mode, setMode] = useState<"confirm" | "report" | null>(null);
  const [message, setMessage] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const observed = mode === "report" ? Number(form.get("observed")) : price.price;
    if (!z.number().min(0.01).max(9999.99).safeParse(observed).success) {
      setMessage("Ingresa el precio que viste en el surtidor.");
      return;
    }
    setPending(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setSignIn(true); return; }
      const { data, error } = await supabase.rpc("submit_price_feedback", {
        target_station: stationId, target_fuel: price.fuel, expected_at: price.updated_at,
        matches_price: mode === "confirm", observed_price: observed, notes: String(form.get("notes") ?? ""),
      });
      if (error) {
        setMessage(error.code === "42501" ? "Usa una cuenta de conductor para enviar observaciones."
          : error.code === "P0002" ? "El precio publicado cambió. Revisa el dato actualizado." : "No se pudo enviar la observación.");
        if (error.code === "P0002") onSaved();
      } else if (data > 0) {
        setMessage(`Podrás enviar otra observación dentro de ${data} min.`);
      } else {
        setMessage(mode === "confirm" ? "Confirmación registrada." : "Reporte registrado para revisión.");
        setMode(null);
        onSaved();
      }
    } catch {
      setMessage("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }
  return <div className="mt-3 space-y-2">
    <div className="flex flex-wrap gap-2">
      <button className="gas-button" type="button" onClick={() => setMode("confirm")}>Confirmar precio</button>
      <button className="gas-button" type="button" onClick={() => setMode("report")}>Reportar precio</button>
    </div>
    {mode && <form onSubmit={submit} className="space-y-2 rounded-xl bg-slate-50 p-3">
      {mode === "report"
        ? <label className="gas-field">Precio observado por {fuelUnit(price.fuel)}<input name="observed" type="number" required min="0.01" max="9999.99" step="0.01" /></label>
        : <p className="text-sm">Confirma que viste {formatFuelPrice(price.price)} por {fuelUnit(price.fuel)}.</p>}
      <label className="gas-field">Comentario opcional<textarea name="notes" rows={2} maxLength={500} /></label>
      <div className="flex gap-2">
        <button className="gas-button gas-primary" disabled={pending}>{pending ? "Enviando…" : "Enviar"}</button>
        <button className="gas-button" type="button" onClick={() => setMode(null)}>Cancelar</button>
      </div>
    </form>}
    {signIn && <Link className="text-sm font-semibold text-teal-800 underline" href={`/login?next=${encodeURIComponent(`/precios?estacion=${stationId}`)}`}>Inicia sesión para participar</Link>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}

export default function StationDetail({ station, origin, fuel, road, routing, routeError, onRoute, onSavings, onClose, onRefresh, demo }: {
  station: PublicStation;
  origin: Coordinates | null;
  fuel: FuelType;
  road?: RoadTrip;
  routing: boolean;
  routeError: string;
  onRoute: () => void;
  onSavings: () => void;
  onClose: () => void;
  onRefresh: () => void;
  demo: boolean;
}) {
  const [result, setResult] = useState<{ detail: Details | null }>();
  const [version, setVersion] = useState(0);
  const [feedbackFuel, setFeedbackFuel] = useState(fuel);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await createClient().rpc("get_release_2_station", { target: station.station_id }).abortSignal(controller.signal);
        const parsed = stationDetails.safeParse(response.data);
        if (!controller.signal.aborted) setResult({ detail: !response.error && parsed.success ? parsed.data : null });
      } catch {
        if (!controller.signal.aborted) setResult({ detail: null });
      }
    }
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [station.station_id, version, demo]);
  const detail = result?.detail;
  const selectable = detail?.prices.find(price => price.fuel === feedbackFuel) ?? detail?.prices[0];

  return <section aria-label={`Ficha de ${station.name}`} className="gas-panel relative space-y-4 sm:shadow-lg">
    <header className="flex items-start justify-between gap-3">
      <div>
        {!demo && (station.verified ? <span className="gas-tag"><BadgeCheck size={15} /> Estación verificada</span>
          : <span className="text-xs font-semibold text-amber-800">Verificación documental pendiente</span>)}
        <h2 className="mt-1 text-xl font-bold leading-tight">{station.name}</h2>
        <p className="text-sm text-slate-600">{station.address} · {station.district}</p>
      </div>
      <button type="button" aria-label="Cerrar ficha" className="gas-button shrink-0 px-2" onClick={onClose}><X size={18} /></button>
    </header>
    {(detail?.seal ?? station.seal) === "VIGENTE" && <p className="gas-tag">{sealLabels.VIGENTE}</p>}
    <p className="text-sm">{road ? `${road.distanceKm.toFixed(1)} km por carretera · ${Math.ceil(road.durationMinutes)} min` : "Distancia y tiempo por carretera sin determinar."}</p>
    <div className="flex flex-wrap gap-2">
      <button className="gas-button gas-primary" type="button" onClick={onRoute} disabled={routing}><Navigation size={16} /> {routing ? "Calculando…" : "Cómo llegar"}</button>
      <a className="gas-button" href={googleDirections(station, origin)} target="_blank" rel="noreferrer">Google Maps <ExternalLink size={14} /></a>
      <button className="gas-button" type="button" onClick={onSavings}><Calculator size={16} /> Calcular ahorro</button>
    </div>
    {routeError && <p className="text-sm text-rose-800" role="status">{routeError}</p>}
    {!demo && <PublicPhotos folder={`stations/${station.station_id}`} name={station.name} />}
    {!demo && !result && <div aria-label="Cargando ficha" role="status" className="h-20 animate-pulse rounded-xl bg-slate-100" />}
    {!demo && result && !detail && <p role="alert" className="text-sm text-slate-600">La ficha completa no está disponible. <button type="button" className="underline" onClick={() => setVersion(version + 1)}>Reintentar</button></p>}
    {detail && <>
      <dl className="grid gap-2 text-sm">
        <div><dt className="font-bold">Fuente de identidad</dt><dd>{detail.source ?? "Sin fuente documentada"}</dd></div>
        <div><dt className="font-bold">Horario · {openStatus(detail.hours)}</dt><dd>
          {Object.keys(detail.hours).length ? week.flatMap(day => {
            const time = detail.hours[day];
            return time ? [<span className="block" key={day}>{day} · {time === "closed" ? "Cerrado" : `${time.open}–${time.close}`}</span>] : [];
          }) : "Horario sin publicar."}
        </dd></div>
        <div><dt className="font-bold">Servicios</dt><dd>{detail.services.join(", ") || "Servicios sin publicar."}</dd></div>
        <div><dt className="font-bold">Métodos de pago</dt><dd>{detail.payment_methods.join(", ") || "Métodos de pago sin publicar."}</dd></div>
        <div><dt className="font-bold">Ubicación</dt><dd>{detail.latitude.toFixed(6)}, {detail.longitude.toFixed(6)}</dd></div>
      </dl>
      <h3 className="font-bold">Combustibles publicados</h3>
      {detail.prices.length ? <ul className="divide-y divide-slate-100">
        {detail.prices.map(price => <li key={price.fuel} className="py-2 text-sm">
          <p className="font-semibold">{FUEL_LABELS[price.fuel]} · {formatFuelPrice(price.price)} / {fuelUnit(price.fuel)}</p>
          <p className="text-slate-600">{price.in_stock ? "Disponible" : "Sin stock"} · {indicators[price.indicator]}</p>
          <p className="text-slate-600">{price.confirmation_count} confirmaciones recientes · Actualizado {formatPriceUpdate(price.updated_at)}</p>
          {price.last_confirmation && <p className="text-slate-600">Última confirmación {formatPriceUpdate(price.last_confirmation)}</p>}
        </li>)}
      </ul> : <p className="text-sm text-slate-600">Precios y disponibilidad sin publicar.</p>}
      {selectable && <>
        <label className="gas-field">Combustible para confirmar o reportar
          <select value={selectable.fuel} onChange={event => setFeedbackFuel(event.target.value as FuelType)}>
            {detail.prices.map(price => <option key={price.fuel} value={price.fuel}>{FUEL_LABELS[price.fuel]}</option>)}
          </select>
        </label>
        <PriceFeedback key={selectable.fuel} stationId={station.station_id} price={selectable} onSaved={() => { setVersion(version + 1); onRefresh(); }} />
      </>}
      <StationReport stationId={station.station_id} />
    </>}
  </section>;
}
