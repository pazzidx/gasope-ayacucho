"use client";

import { divIcon, latLngBounds, type LatLngTuple } from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { formatFuelPrice, HUAMANGA_CENTER, type Coordinates } from "@/lib/fuel-prices/comparator";
import type { DrivingRoute } from "@/lib/fuel-prices/routes";
import type { PublicAd, PublicStation } from "@/types/database";
import "leaflet/dist/leaflet.css";

export type MappedStation = PublicStation & { price: number | null; inStock: boolean };
type Highlights = { recommended?: string; cheapest?: string; nearest?: string };
const stationFlags = [["recommended", "★", "Más conveniente"], ["cheapest", "$", "Menor precio"], ["nearest", "↗", "Más cercano"]] as const;
const position = ({ latitude, longitude }: Coordinates): LatLngTuple => [latitude, longitude];

function View({ points, selected, line, origin, focus, choosing, onOrigin }: {
  points: string; selected?: MappedStation; line?: LatLngTuple[]; origin: Coordinates | null;
  focus: number; choosing: boolean; onOrigin: (point: Coordinates) => void;
}) {
  const map = useMapEvents({
    click: ({ latlng }) => { if (choosing) onOrigin({ latitude: latlng.lat, longitude: latlng.lng }); },
  });
  const latitude = selected?.latitude;
  const longitude = selected?.longitude;
  useEffect(() => {
    const stations = JSON.parse(points) as LatLngTuple[];
    if (line?.length) map.fitBounds(latLngBounds(line), { padding: [32, 32], maxZoom: 16, animate: false });
    else if (latitude !== undefined && longitude !== undefined) map.panTo([latitude, longitude], { animate: false });
    else if (stations.length) map.fitBounds(latLngBounds(origin ? [...stations, position(origin)] : stations), { padding: [36, 36], maxZoom: 15, animate: false });
    else map.setView(position(origin ?? HUAMANGA_CENTER), origin ? 15 : 13, { animate: false });
  }, [line, map, points, latitude, longitude, origin, focus]);
  return null;
}

function StationMarkers({ results, selected, highlights, onSelect }: {
  results: MappedStation[]; selected: string | null; highlights: Highlights; onSelect: (id: string) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const groups = new Map<string, MappedStation[]>();
  for (const station of results) {
    const pixel = map.project(position(station), zoom);
    const key = zoom >= 17 ? `${station.latitude.toFixed(5)}:${station.longitude.toFixed(5)}`
      : `${Math.floor(pixel.x / 60)}:${Math.floor(pixel.y / 60)}`;
    const group = groups.get(key);
    if (group) group.push(station);
    else groups.set(key, [station]);
  }
  return Array.from(groups, ([key, group]) => {
    const station = group[0];
    const active = group.some(item => item.station_id === selected);
    const flags = stationFlags.filter(([flag]) => group.some(item => item.station_id === highlights[flag]));
    const best = flags.some(([flag]) => flag === "recommended");
    const label = group.length > 1 ? `${group.length} grifos`
      : `${station.price === null ? "Grifo" : formatFuelPrice(station.price)}${station.seal === "VIGENTE" ? " ✓" : ""}`;
    const flagText = flags.map(([, , description]) => description).join(" · ");
    const title = `${group.length > 1 ? label : `${station.name} · ${label}`}${flagText ? ` · ${flagText}` : ""}`;
    const symbols = flags.map(([flag, symbol]) => `<b class="gas-map-flag gas-map-flag-${flag}">${symbol}</b>`).join("");
    const width = 94 + Math.max(0, flags.length - 1) * 13;
    return <Marker key={`${key}:${title}`} position={position(station)} title={title} alt={title}
      zIndexOffset={active ? 1000 : best ? 500 : 0}
      icon={divIcon({
        className: "", iconSize: [width, 30], iconAnchor: [width / 2, 15],
        html: `<span class="gas-map-price ${active ? "is-selected" : best ? "is-recommended" : station.inStock ? "" : "is-unavailable"}">${label}${symbols}</span>`,
      })}
      eventHandlers={{ click: () => { if (group.length === 1) onSelect(station.station_id); } }}>
      {group.length > 1 && <Popup>
        <ul className="grid max-h-52 gap-1 overflow-auto">
          {group.map(item => <li key={item.station_id}><button type="button" className="gas-button w-full"
            onClick={() => { onSelect(item.station_id); map.closePopup(); }}>
            {item.name} · {item.price === null ? "Sin precio" : formatFuelPrice(item.price)}
            {stationFlags.filter(([flag]) => highlights[flag] === item.station_id).map(([, , description]) => ` · ${description}`).join("")}
          </button></li>)}
        </ul>
      </Popup>}
    </Marker>;
  });
}

export default function FuelPriceMap({ results, ads, origin, selected, highlights, route, onSelect, onAd, demo, focus, choosing, onOrigin }: {
  results: MappedStation[]; ads: PublicAd[]; origin: Coordinates | null; selected: string | null; highlights: Highlights;
  route: DrivingRoute | null; onSelect: (id: string) => void; onAd: (ad: PublicAd) => void;
  demo: boolean; focus: number; choosing: boolean; onOrigin: (point: Coordinates) => void;
}) {
  const [tileError, setTileError] = useState(false);
  const line = useMemo(() => route?.geometry.coordinates.map(
    ([longitude, latitude]): LatLngTuple => [latitude, longitude],
  ), [route]);
  return <div className="relative">
    <MapContainer className={`isolate h-[23rem] w-full bg-[#e7eee9] sm:h-[35rem] ${choosing ? "cursor-crosshair!" : ""}`}
      center={position(origin ?? HUAMANGA_CENTER)} zoom={13} scrollWheelZoom={false}
      zoomAnimation={false} markerZoomAnimation={false} fadeAnimation={false}>
      <TileLayer url={demo ? "/demo-map-grid.svg" : "https://tile.openstreetmap.org/{z}/{x}/{y}.png"}
        maxZoom={19}
        attribution={demo ? "Mapa esquemático · Demostración local" : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
        eventHandlers={{ loading: () => setTileError(false), tileerror: () => setTileError(true) }} />
      <View points={JSON.stringify(results.map(position))} selected={results.find(station => station.station_id === selected)}
        line={line} origin={origin} focus={focus} choosing={choosing} onOrigin={onOrigin} />
      <StationMarkers results={results} selected={selected} highlights={highlights} onSelect={id => {
        const station = results.find(item => item.station_id === id);
        if (choosing && station) onOrigin({ latitude: station.latitude, longitude: station.longitude });
        else onSelect(id);
      }} />
      {ads.map(ad => <Marker key={ad.id} position={position(ad)} title={`${ad.business_name} · Patrocinado`}
        alt={`${ad.business_name} · Patrocinado`}
        icon={divIcon({ className: "", iconSize: [32, 32], iconAnchor: [16, 16], html: '<span class="gas-map-ad" aria-hidden="true">★</span>' })}
        eventHandlers={{ click: () => onAd(ad) }}><Tooltip>{ad.business_name} · Patrocinado</Tooltip></Marker>)}
      {origin && <CircleMarker center={position(origin)} radius={9} pathOptions={{ color: "white", fillColor: "#2563eb", fillOpacity: 1, weight: 3 }}>
        <Tooltip direction="top">Punto de partida</Tooltip>
      </CircleMarker>}
      {line && <Polyline positions={line} pathOptions={{ color: "#2563eb", weight: 5 }} />}
    </MapContainer>
    {tileError && <p role="status" className="absolute inset-x-12 top-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white">No pudimos cargar algunas calles. Los resultados siguen disponibles.</p>}
  </div>;
}
