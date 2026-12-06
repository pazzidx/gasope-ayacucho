import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Fuel, MapPin, ShieldCheck, TrendingDown } from "lucide-react";

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  badgeText: string;
  children: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: TrendingDown,
    title: "Precios reales en S/ XX.XX",
    description:
      "Compara tarifas actualizadas de Regular, Premium, Diésel, GLP y GNV al instante.",
  },
  {
    icon: MapPin,
    title: "Cobertura total en Huamanga",
    description:
      "Ayacucho, Carmen Alto, San Juan Bautista, Jesús Nazareno y Andrés Avelino Cáceres.",
  },
  {
    icon: ShieldCheck,
    title: "Sello Grifo Transparente",
    description:
      "Estaciones verificadas por RUC y confirmaciones comunitarias confiables.",
  },
] as const;

export function AuthSplitLayout({
  title,
  subtitle,
  badgeText,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Panel izquierdo oscuro (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0F172A] p-10 text-white lg:col-span-5 lg:flex xl:col-span-6 xl:p-14">
        <div
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#0F766E]/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#F59E0B]/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-xs transition hover:bg-white/10"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0F172A] shadow-sm">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold tracking-wide text-white">
                GASOPE Ayacucho
              </span>
              <span className="block text-[11px] font-medium text-slate-300">
                Movilidad inteligente en Huamanga
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inicio</span>
          </Link>
        </div>

        <div className="relative z-10 my-auto space-y-8 py-10">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-[#0F766E]/25 px-3.5 py-1 text-xs font-semibold text-teal-200">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
              {badgeText}
            </span>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
              Decide dónde recargar combustible con datos reales en tiempo real.
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-slate-300 xl:text-base">
              Conecta conductores que buscan ahorrar cada sol con estaciones de
              servicio transparentes en los 5 distritos metropolitanos de
              Ayacucho.
            </p>
          </div>

          <div className="space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xs"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/30 text-[#F59E0B]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-slate-400">
          <span>Huamanga, Ayacucho — Perú</span>
          <span>Moneda oficial: S/ (PEN)</span>
        </div>
      </aside>

      {/* Panel derecho luminoso (Formulario) */}
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6 lg:col-span-7 lg:px-10 xl:col-span-6">
        <div className="w-full max-w-md space-y-6">
          {/* Cabecera compacta móvil */}
          <div className="flex items-center justify-between lg:hidden">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-white shadow-xs"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F59E0B] text-[#0F172A]">
                <Fuel className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-bold">GASOPE Ayacucho</span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inicio</span>
            </Link>
          </div>

          <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-200/70 sm:p-8">
            <div className="mb-6 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] lg:hidden">
                {badgeText}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-slate-600">
                {subtitle}
              </p>
            </div>

            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
