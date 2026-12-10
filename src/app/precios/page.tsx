import { Suspense } from "react";
import type { Metadata } from "next";
import { FuelPriceComparator } from "./FuelPriceComparator";

export const metadata: Metadata = {
  title: "Precios de combustible en Huamanga | GASOPE",
  description:
    "Compara precios y disponibilidad de combustible en grifos aprobados de Huamanga.",
};

export default function FuelPricesPage() {
  const demo =
    process.env.NODE_ENV === "development" &&
    process.env.GASOPE_PRECIOS_LOCAL_DEMO === "1" &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
    );

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1410] p-6 text-slate-200">
          <div className="mx-auto max-w-6xl space-y-4 animate-pulse">
            <div className="h-16 rounded-2xl border border-[#1F362C] bg-[#13201A]" />
            <div className="h-96 rounded-2xl border border-[#1F362C] bg-[#13201A]" />
          </div>
        </div>
      }
    >
      <FuelPriceComparator demo={demo} />
    </Suspense>
  );
}
