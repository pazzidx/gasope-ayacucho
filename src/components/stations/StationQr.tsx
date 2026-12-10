"use client";

import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function StationQr({ id, name, district }: { id: string; name: string; district: string }) {
  const [url, setUrl] = useState("");
  const poster = useRef<HTMLDivElement>(null);
  return <div className="space-y-2">
    <button type="button" className="gas-button" onClick={() => setUrl(new URL(`/precios?estacion=${id}`, location.origin).href)}>Preparar código QR</button>
    {url && <>
      <div ref={poster} className="w-fit rounded-xl border border-slate-200 bg-white p-4">
        <p className="font-semibold">{name} · {district}</p><p className="text-sm">Grifo de Precio Transparente</p>
        <QRCodeSVG value={url} size={210} marginSize={4} title={`Ficha de ${name}`} />
      </div>
      <button type="button" className="gas-button" onClick={() => {
        const svg = poster.current?.querySelector("svg");
        if (!svg) return;
        const download = document.createElement("a");
        const objectUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
        download.download = `gasope-${id}.svg`;
        download.href = objectUrl;
        download.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 500);
      }}>Descargar código QR</button>
    </>}
  </div>;
}
