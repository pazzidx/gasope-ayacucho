"use client";

import Link from "next/link";
import { ArrowRight, Check, Crown } from "lucide-react";
import {
  SUBSCRIPTION_PLAN_ORDER,
  SUBSCRIPTION_PLANS,
} from "@/lib/subscriptions/plans";

function PriceDisplay({
  amount,
  className = "",
}: {
  amount: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums ${className}`}
    >
      <span>S/</span>
      <span>{amount.toFixed(2)}</span>
    </span>
  );
}

export function CommercialPlansOverviewCard({
  showManageLink = true,
}: {
  showManageLink?: boolean;
}) {
  return (
    <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 sm:p-8">
      <div className="flex flex-col gap-3 border-b border-[#1F362C] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold text-amber-200">
            <Crown className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
            <span>Planes Comerciales GASOPE Ayacucho</span>
          </span>
          <h2 className="mt-2 text-lg font-bold text-slate-100">
            Elige el plan ideal para tu estación de servicio
          </h2>
          <p className="text-sm text-slate-300">
            Tarifas mensuales con equivalencia anual transparente en soles.
          </p>
        </div>

        {showManageLink && (
          <Link
            href="/suscripciones"
            className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#34D399] px-4 py-2.5 text-xs font-bold text-[#062419] transition hover:bg-[#10B981]"
          >
            <span>Gestionar o solicitar plan</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {SUBSCRIPTION_PLAN_ORDER.map((planKey) => {
          const plan = SUBSCRIPTION_PLANS[planKey];

          return (
            <article
              key={plan.plan}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                plan.recommended
                  ? "border-[#34D399] bg-[#16261F] ring-1 ring-[#34D399]/30"
                  : "border-[#1F362C] bg-[#0D1713]"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-100">
                    {plan.name.replace("Plan ", "")}
                  </h3>
                  {plan.recommended && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                      <Crown className="h-3 w-3 text-[#F59E0B]" />
                      Popular
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-[#1F362C] bg-[#13201A] p-3">
                  <p className="text-xl font-extrabold text-[#34D399]">
                    <PriceDisplay amount={plan.pricePen} />{" "}
                    <span className="text-xs font-medium text-slate-300">
                      / mes
                    </span>
                  </p>
                  {plan.isPaid ? (
                    <p className="mt-1 text-xs font-medium text-slate-300">
                      Equivalente anual:{" "}
                      <PriceDisplay
                        amount={plan.annualPricePen}
                        className="font-bold text-amber-200"
                      />{" "}
                      / año
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">
                      Sin vencimiento ni costo mensual
                    </p>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  {plan.tagline}
                </p>

                <ul className="space-y-1.5 text-xs text-slate-300">
                  {plan.benefits.map((benefit) => (
                    <li
                      key={benefit.label}
                      className="flex items-start gap-2"
                    >
                      <Check
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          benefit.availability === "DISPONIBLE"
                            ? "text-[#34D399]"
                            : "text-slate-500"
                        }`}
                      />
                      <span>{benefit.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {showManageLink && (
                <div className="pt-4">
                  <Link
                    href="/suscripciones"
                    className={`inline-flex w-full items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition ${
                      plan.recommended
                        ? "bg-[#34D399] text-[#062419] hover:bg-[#10B981]"
                        : "border border-[#1F362C] bg-[#13201A] text-slate-100 hover:border-emerald-400/40"
                    }`}
                  >
                    {plan.isPaid ? "Solicitar plan" : "Activar gratuito"}
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
