"use client";

import { useState, type ReactNode } from "react";
import { Crown, Fuel, UserCircle2 } from "lucide-react";

interface PerfilTabsShellProps {
  canManageStation: boolean;
  profilePanel: ReactNode;
  stationPanel?: ReactNode;
  plansPanel?: ReactNode;
}

export function PerfilTabsShell({
  canManageStation,
  profilePanel,
  stationPanel,
  plansPanel,
}: PerfilTabsShellProps) {
  const [tab, setTab] = useState<"perfil" | "grifo" | "planes">("perfil");

  if (!canManageStation) {
    return <>{profilePanel}</>;
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Secciones del perfil y administración"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#1F362C] bg-[#13201A] p-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "perfil"}
          onClick={() => setTab("perfil")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            tab === "perfil"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <UserCircle2 className="h-4 w-4" />
          <span>Mi Perfil y RBAC</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "grifo"}
          onClick={() => setTab("grifo")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            tab === "grifo"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <Fuel className="h-4 w-4" />
          <span>Administrar Precios del Grifo</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "planes"}
          onClick={() => setTab("planes")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            tab === "planes"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <Crown className="h-4 w-4" />
          <span>Planes Comerciales</span>
        </button>
      </div>

      {tab === "perfil" && profilePanel}
      {tab === "grifo" && stationPanel}
      {tab === "planes" && plansPanel}
    </div>
  );
}
