import type { Metadata } from "next";
import { FuelPriceComparator } from "./FuelPriceComparator";

export const metadata: Metadata = {
  title: "Precios de combustible en Huamanga | GASOPE",
  description: "Compara precios y disponibilidad de combustible en grifos aprobados de Huamanga.",
};

export default function FuelPricesPage() {
  const demo = process.env.NODE_ENV === "development"
    && process.env.GASOPE_PRECIOS_LOCAL_DEMO === "1"
    && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  return <FuelPriceComparator demo={demo} />;
}
