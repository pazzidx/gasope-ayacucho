import { ExternalLink, Phone, X } from "lucide-react";
import { adCategories, googleDirections } from "@/lib/release-2/public-data";
import type { Coordinates } from "@/lib/fuel-prices/comparator";
import type { PublicAd } from "@/types/database";
import { PublicPhotos } from "./StationDetail";

export default function SponsoredDetail({ ad, origin, onClose }: {
  ad: PublicAd; origin: Coordinates | null; onClose: () => void;
}) {
  return <section className="gas-panel space-y-3" aria-label={ad.business_name}>
    <header className="flex items-start justify-between gap-3">
      <div><p className="text-sm font-semibold text-indigo-800">Patrocinado · {adCategories[ad.category]}</p>
        <h2 className="text-xl font-bold">{ad.business_name}</h2>
        <p className="text-sm text-slate-600">{ad.address} · {ad.district}</p></div>
      <button type="button" aria-label="Cerrar anuncio" className="gas-button shrink-0 px-2" onClick={onClose}><X size={18} /></button>
    </header>
    <PublicPhotos folder={`ads/${ad.id}`} name={ad.business_name} />
    {ad.description && <p className="text-sm">{ad.description}</p>}
    {ad.hours_description && <p className="text-sm">Horario · {ad.hours_description}</p>}
    {ad.promotion && <p className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-950">{ad.promotion}</p>}
    {ad.distance_meters !== null && <p className="text-sm text-slate-600">A {Math.round(ad.distance_meters)} m en línea recta del punto de referencia.</p>}
    <div className="flex flex-wrap gap-2">
      {ad.phone && <a className="gas-button" href={`tel:${ad.phone.replace(/[^+0-9]/g, "")}`}><Phone size={15} /> Llamar</a>}
      {ad.whatsapp && <a className="gas-button" href={`https://wa.me/${ad.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp <ExternalLink size={14} /></a>}
      <a className="gas-button gas-primary" href={googleDirections(ad, origin)} target="_blank" rel="noreferrer">Cómo llegar <ExternalLink size={14} /></a>
    </div>
  </section>;
}
