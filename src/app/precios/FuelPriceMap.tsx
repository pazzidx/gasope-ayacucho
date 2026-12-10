"use client";

import { divIcon, latLngBounds, type LatLngTuple } from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  formatFuelPrice, FUEL_LABELS, HUAMANGA_CENTER, type Coordinates, type PriceResult,
} from "@/lib/fuel-prices/comparator";
import type { DrivingRoute } from "@/lib/fuel-prices/routes";
import type { FuelType } from "@/types/database";

const position = ({ latitude, longitude }: Coordinates): LatLngTuple => [latitude, longitude];

function FitMap({ results, selected, line, origin }: {
  results: PriceResult[];
  selected?: string;
  line?: LatLngTuple[];
  origin: Coordinates | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (line?.length) {
      map.fitBounds(latLngBounds(line), { padding: [24, 24], maxZoom: 16 });
      return;
    }
    const station = results.find((result) => result.station_id === selected);
    if (station) {
      map.panTo(position(station));
    } else if (results.length) {
      const points = results.map(position);
      if (origin) points.push(position(origin));
      map.fitBounds(latLngBounds(points), { padding: [28, 28], maxZoom: 15 });
    } else {
      map.setView(position(origin ?? HUAMANGA_CENTER), origin ? 15 : 13);
    }
  }, [line, map, origin, results, selected]);
  return null;
}

export default function FuelPriceMap({ results, origin, selected, route, fuel, onSelect, demo }: {
  results: PriceResult[];
  origin: Coordinates | null;
  selected?: string;
  route: DrivingRoute | null;
  fuel: FuelType;
  onSelect: (id: string) => void;
  demo: boolean;
}) {
  const [tileError, setTileError] = useState(false);
  const line = useMemo(() => route?.geometry.coordinates.map(
    ([longitude, latitude]): LatLngTuple => [latitude, longitude],
  ), [route]);
  return (
    <div className="relative">
      <MapContainer className="isolate h-80 w-full bg-[#dbe7db] sm:h-[28rem]"
        center={position(origin ?? HUAMANGA_CENTER)} zoom={origin && !results.length ? 15 : 13} scrollWheelZoom={false}>
        <TileLayer
          url={demo ? "/demo-map-grid.svg" : "https://tile.openstreetmap.org/{z}/{x}/{y}.png"}
          maxZoom={19}
          attribution={demo ? 'Mapa esquemático · Rutas &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap">Corregir el mapa</a>'}
          eventHandlers={{ loading: () => setTileError(false), tileerror: () => setTileError(true) }}
        />
        <FitMap results={results} selected={selected} line={line} origin={origin} />
        {results.map((station) => {
          const active = selected === station.station_id;
          return (
            <Marker key={station.station_id} position={position(station)}
              title={`${station.name}: ${formatFuelPrice(station.price)}`}
              alt={`${station.name}, ${formatFuelPrice(station.price)}`}
              zIndexOffset={active ? 1000 : 0}
              icon={divIcon({
                className: "",
                iconSize: [82, 28],
                iconAnchor: [41, 14],
                html: `<span class="block rounded-full border-2 border-white px-2 py-1 text-center text-xs font-bold shadow ${active ? "bg-[#f59e0b] text-[#162519]" : station.in_stock ? "bg-[#16634b] text-white" : "bg-[#35433d] text-white"}">${formatFuelPrice(station.price)}</span>`,
              })}
              eventHandlers={{ click: () => onSelect(station.station_id) }}>
              <Tooltip>{station.name} · {FUEL_LABELS[fuel]}</Tooltip>
            </Marker>
          );
        })}
        {origin && (
          <CircleMarker center={position(origin)} radius={9} pathOptions={{ color: "white", fillColor: "#1d4ed8", fillOpacity: 1, weight: 3 }}>
            <Tooltip permanent direction="top" offset={[0, -11]} opacity={1}>
              {demo ? "Ubicación simulada" : "Tu ubicación"}
            </Tooltip>
          </CircleMarker>
        )}
        {line && <Polyline positions={line} pathOptions={{ color: "#0369a1", weight: 5 }} />}
      </MapContainer>
      {tileError && <p role="status" className="absolute inset-x-12 top-2 rounded-lg bg-[#142720] px-3 py-2 text-xs text-white">Algunas calles no se pudieron cargar. Puedes consultar los precios en la lista.</p>}
    </div>
  );
}
