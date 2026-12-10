import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PhotoManager } from "@/components/stations/PhotoManager";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { formatFuelPrice, formatPriceUpdate } from "@/lib/fuel-prices/comparator";
import { adCategories } from "@/lib/release-2/public-data";
import { createClient } from "@/lib/supabase/server";
import { AdForm } from "./AdForm";

async function Advertiser() {
  await connection();
  const [session, supabase] = await Promise.all([getAuthenticatedSession(), createClient()]);
  const rate = await supabase.rpc("get_release_2_ad_rate");
  const ads = session && await supabase.from("route_ads").select("*").eq("created_by", session.userId).order("created_at", { ascending: false });
  const now = new Date().getTime();
  return <main className="mx-auto w-full max-w-4xl space-y-4 px-4 py-6 sm:px-8">
    <Link href="/precios" className="font-semibold text-teal-800 underline">Volver al mapa de GASOPE</Link>
    <section className="gas-panel space-y-3">
      <h1 className="text-2xl font-bold">Anuncia tu servicio automotriz</h1>
      <p className="text-sm text-slate-600">
        {rate.error ? "Tarifa no disponible en este momento." : `Tarifa vigente de ${formatFuelPrice(rate.data)} por semana.`} Revisión y aprobación manual de la publicación.
      </p>
      {session ? <AdForm /> : <Link className="gas-button gas-primary" href="/login?next=%2Fpublicidad">Iniciar sesión para registrar un anuncio</Link>}
    </section>
    {ads && <section className="gas-panel space-y-3"><h2 className="text-lg font-bold">Mis anuncios</h2>
      {ads.error ? <p role="alert" className="text-sm">No se pudieron consultar tus anuncios.</p> :
        !ads.data.length ? <p className="text-sm">Aún no tienes solicitudes.</p> :
          ads.data.map(ad => <article key={ad.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
            <div><h3 className="font-bold">{ad.business_name}</h3>
              <p className="text-sm">{adCategories[ad.category]} · {ad.ends_at && Date.parse(ad.ends_at) <= now ? "VENCIDO" : ad.review_status}</p>
              {ad.ends_at && <p className="text-sm">Vencimiento · {formatPriceUpdate(ad.ends_at)}</p>}
              {ad.review_note && <p className="text-sm">{ad.review_note}</p>}</div>
            {ad.review_status === "PENDIENTE" && <PhotoManager folder={`ads/${ad.id}`} />}
            {["PENDIENTE", "RECHAZADO"].includes(ad.review_status) && <details>
              <summary className="cursor-pointer text-sm font-semibold text-teal-800">Editar solicitud</summary>
              <div className="pt-3"><AdForm existing={ad} /></div>
            </details>}
          </article>)}
    </section>}
  </main>;
}

export default function Page() {
  return <Suspense fallback={<main className="gas-panel m-4" role="status">Cargando publicidad…</main>}><Advertiser /></Suspense>;
}
