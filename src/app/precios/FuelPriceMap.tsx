"use client";

import { divIcon, latLngBounds, type LatLngTuple } from "leaflet";
import { useEffect, useMemo, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import { ExternalLink, Navigation, ShieldCheck, Wrench } from "lucide-react";
import "leaflet/dist/leaflet.css";
import {
  disperseOverlappingStations,
  formatDistance,
  formatFuelPrice,
  FUEL_LABELS,
  PLAZA_DE_ARMAS_HUAMANGA,
  ROUTE_AD_CATEGORY_LABELS,
  type Coordinates,
  type DispersedPriceResult,
  type PriceResult,
  type RouteAdItem,
} from "@/lib/fuel-prices/comparator";
import type { DrivingRoute } from "@/lib/fuel-prices/routes";
import type { FuelType } from "@/types/database";

const position = ({ latitude, longitude }: Coordinates): LatLngTuple => [
  latitude,
  longitude,
];

const dispersedPosition = (station: DispersedPriceResult): LatLngTuple => [
  station.mapLatitude,
  station.mapLongitude,
];

function FitMap({
  stations,
  selected,
  line,
  origin,
}: {
  stations: DispersedPriceResult[];
  selected?: string;
  line?: LatLngTuple[];
  origin: Coordinates | null;
}) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 80);
    return () => clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (line?.length) {
      const bounds = latLngBounds(line);
      if (origin) bounds.extend(position(origin));
      const dest = stations.find((s) => s.station_id === selected);
      if (dest) bounds.extend(dispersedPosition(dest));
      map.fitBounds(bounds, { padding: [38, 38], maxZoom: 16 });
      return;
    }

    const station = stations.find((result) => result.station_id === selected);
    if (station) {
      map.panTo(dispersedPosition(station), { animate: true });
    } else if (stations.length) {
      const points = stations.map(dispersedPosition);
      if (origin) points.push(position(origin));
      map.fitBounds(latLngBounds(points), { padding: [32, 32], maxZoom: 15 });
    } else {
      map.setView(
        position(origin ?? PLAZA_DE_ARMAS_HUAMANGA),
        origin ? 15 : 14
      );
    }
  }, [line, map, origin, selected, stations]);

  return null;
}

export default function FuelPriceMap({
  results,
  routeAds = [],
  origin,
  originSource,
  selected,
  selectedAdId,
  route,
  routing,
  routeError,
  fuel,
  onSelect,
  onSelectAd,
  demo,
}: {
  results: PriceResult[];
  routeAds?: RouteAdItem[];
  origin: Coordinates | null;
  originSource?: "gps" | "plaza" | "demo" | null;
  selected?: string;
  selectedAdId?: string | null;
  route: DrivingRoute | null;
  routing?: boolean;
  routeError?: string;
  fuel: FuelType;
  onSelect: (id: string) => void;
  onSelectAd?: (id: string) => void;
  demo: boolean;
}) {
  const [tileError, setTileError] = useState(false);

  const dispersedStations = useMemo(
    () => disperseOverlappingStations(results, 20),
    [results]
  );

  const selectedStation = useMemo(
    () => dispersedStations.find((s) => s.station_id === selected) ?? null,
    [dispersedStations, selected]
  );

  const selectedAd = useMemo(
    () => routeAds.find((ad) => ad.id === selectedAdId) ?? null,
    [routeAds, selectedAdId]
  );

  const line = useMemo(
    () =>
      route?.geometry.coordinates.map(
        ([longitude, latitude]): LatLngTuple => [latitude, longitude]
      ),
    [route]
  );

  const googleMapsUrl = useMemo(() => {
    if (!selectedStation) return null;
    const start = origin ?? PLAZA_DE_ARMAS_HUAMANGA;
    return `https://www.google.com/maps/dir/?api=1&origin=${start.latitude},${start.longitude}&destination=${selectedStation.latitude},${selectedStation.longitude}&travelmode=driving`;
  }, [origin, selectedStation]);

  return (
    <div className="relative">
      <MapContainer
        className="isolate h-84 w-full bg-[#13201A] sm:h-[30rem]"
        center={position(origin ?? PLAZA_DE_ARMAS_HUAMANGA)}
        zoom={origin && !results.length ? 15 : 14}
        scrollWheelZoom={false}
      >
        <TileLayer
          url={
            demo
              ? "/demo-map-grid.svg"
              : "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          }
          maxZoom={19}
          attribution={
            demo
              ? 'Mapa esquemático · Rutas &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          }
          eventHandlers={{
            loading: () => setTileError(false),
            tileerror: () => setTileError(true),
          }}
        />
        <FitMap
          stations={dispersedStations}
          selected={selected}
          line={line}
          origin={origin}
        />

        {dispersedStations.map((station) => {
          const active = selected === station.station_id;
          const sealedBadge = station.is_transparent_sealed
            ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:9999px;background:#f59e0b;color:#062419;font-size:9px;font-weight:900;margin-left:4px;flex-shrink:0;" title="Sello Grifo Transparente">✓</span>`
            : "";

          const bgStyle = active
            ? "background:#34D399;color:#062419;border:2px solid #ffffff;"
            : station.in_stock
              ? "background:#13201A;color:#34D399;border:2px solid #34D399;"
              : "background:#1e293b;color:#cbd5e1;border:2px solid #64748b;";

          return (
            <Marker
              key={station.station_id}
              position={dispersedPosition(station)}
              title={`${station.name}: ${formatFuelPrice(station.price)}`}
              alt={`${station.name}, ${formatFuelPrice(station.price)}`}
              zIndexOffset={active ? 1000 : 100}
              icon={divIcon({
                className: "",
                iconSize: [104, 30],
                iconAnchor: [52, 15],
                html: `<div style="display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;font-variant-numeric:tabular-nums;border-radius:9999px;padding:4px 9px;font-size:12px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,0.45);cursor:pointer;${bgStyle}"><span>${formatFuelPrice(station.price)}</span>${sealedBadge}</div>`,
              })}
              eventHandlers={{ click: () => onSelect(station.station_id) }}
            >
              <Tooltip>
                <div className="text-xs">
                  <p className="font-bold">{station.name}</p>
                  <p>
                    {FUEL_LABELS[fuel]}: {formatFuelPrice(station.price)}
                  </p>
                  {station.is_transparent_sealed && (
                    <p className="font-semibold text-emerald-700">
                      ✓ Sello Grifo Transparente
                    </p>
                  )}
                </div>
              </Tooltip>
            </Marker>
          );
        })}

        {routeAds.map((ad) => {
          const activeAd = selectedAdId === ad.id;
          return (
            <Marker
              key={`ad-${ad.id}`}
              position={[ad.latitude, ad.longitude]}
              title={`${ad.business_name} · Aliado en ruta`}
              zIndexOffset={activeAd ? 900 : 50}
              icon={divIcon({
                className: "",
                iconSize: [30, 30],
                iconAnchor: [15, 15],
                html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${activeAd ? "#FBBF24" : "#F59E0B"};color:#062419;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.4);font-size:12px;font-weight:900;cursor:pointer;">★</div>`,
              })}
              eventHandlers={{
                click: () => onSelectAd?.(ad.id),
              }}
            >
              <Tooltip>
                <div className="text-xs">
                  <p className="font-bold text-amber-800">
                    ★ Aliado en ruta · {ROUTE_AD_CATEGORY_LABELS[ad.category]}
                  </p>
                  <p className="font-semibold">{ad.business_name}</p>
                  {ad.coupon_text && (
                    <p className="text-[11px] text-emerald-800">
                      {ad.coupon_text}
                    </p>
                  )}
                </div>
              </Tooltip>
            </Marker>
          );
        })}

        {origin && (
          <CircleMarker
            center={position(origin)}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              fillColor: originSource === "plaza" ? "#f59e0b" : "#34D399",
              fillOpacity: 1,
              weight: 3,
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -11]} opacity={1}>
              {demo
                ? "Ubicación simulada"
                : originSource === "plaza"
                  ? "Plaza de Armas (inicio)"
                  : "Tu ubicación GPS"}
            </Tooltip>
          </CircleMarker>
        )}

        {line && (
          <>
            <Polyline
              positions={line}
              pathOptions={{ color: "#062419", weight: 8, opacity: 0.55 }}
            />
            <Polyline
              positions={line}
              pathOptions={{ color: "#34D399", weight: 5, opacity: 0.98 }}
            />
          </>
        )}
      </MapContainer>

      {/* Tarjeta flotante de ruta OSRM */}
      {selectedStation && (route || routing || routeError) && (
        <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-[450] rounded-2xl border border-[#1F362C] bg-[#0B1410]/95 p-3.5 shadow-2xl backdrop-blur-md sm:left-auto sm:right-3 sm:w-80">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#34D399]">
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ruta hacia {selectedStation.name}</span>
              </p>
              {originSource === "plaza" && (
                <p className="mt-0.5 text-[11px] text-amber-200">
                  Origen: Plaza de Armas de Huamanga (GPS no disponible)
                </p>
              )}
            </div>
            {selectedStation.is_transparent_sealed && (
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[#34D399]"
                aria-hidden="true"
              />
            )}
          </div>

          {routing && (
            <p role="status" className="mt-2 text-xs font-medium text-slate-300">
              Trazando ruta por carretera con OSRM…
            </p>
          )}

          {route && !routing && (
            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2">
              <div>
                <p className="text-[11px] text-slate-400">Distancia real</p>
                <p className="text-sm font-extrabold tabular-nums text-[#34D399]">
                  {formatDistance(route.distance / 1000)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-400">Tiempo estimado</p>
                <p className="text-sm font-extrabold tabular-nums text-slate-100">
                  {Math.max(1, Math.round(route.duration / 60))} min
                </p>
              </div>
            </div>
          )}

          {routeError && !routing && (
            <p role="status" className="mt-2 text-xs text-amber-200">
              {routeError}
            </p>
          )}

          {googleMapsUrl && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#16261F] px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/50 hover:bg-[#1C3228]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Abrir en Google Maps</span>
            </a>
          )}
        </div>
      )}

      {/* Tarjeta flotante de aliado automotriz seleccionado */}
      {selectedAd && !route && !routing && (
        <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-[450] rounded-2xl border border-amber-400/40 bg-[#0B1410]/95 p-3.5 shadow-2xl backdrop-blur-md sm:left-auto sm:right-3 sm:w-80">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Aliado en ruta · {ROUTE_AD_CATEGORY_LABELS[selectedAd.category]}
            </span>
          </p>
          <p className="mt-1 text-sm font-bold text-slate-100">
            {selectedAd.business_name}
          </p>
          <p className="text-xs text-slate-300">
            {selectedAd.address} · {selectedAd.district}
          </p>
          {selectedAd.coupon_text && (
            <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200">
              {selectedAd.coupon_text}
            </p>
          )}
        </div>
      )}

      {tileError && (
        <p
          role="status"
          className="absolute inset-x-12 top-2 z-[450] rounded-lg border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-xs text-slate-100"
        >
          Algunas calles no se pudieron cargar. Puedes consultar los precios en
          la lista.
        </p>
      )}
    </div>
  );
}
