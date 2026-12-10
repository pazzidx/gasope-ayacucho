"use client";

import { useMemo, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  Edit3,
  Fuel,
  Loader2,
  MapPin,
  Phone,
  QrCode,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  HUAMANGA_DISTRICTS,
  ownerStationEditSchema,
  upsertFuelPriceSchema,
} from "@/lib/validations/rbac";
import {
  updateOwnerStationAction,
  upsertFuelPriceAction,
} from "@/app/admin-grifo/actions";
import {
  FUELS,
  FUEL_LABELS,
  fuelUnit,
} from "@/lib/fuel-prices/comparator";
import { CommercialPlansOverviewCard } from "@/components/stations/CommercialPlansOverviewCard";
import type {
  FuelPriceRow,
  FuelType,
  GasStationRow,
  StationStatus,
} from "@/types/database";

export type OwnerStationSummary = Pick<
  GasStationRow,
  | "id"
  | "ruc"
  | "name"
  | "brand"
  | "address"
  | "district"
  | "phone"
  | "status"
  | "is_transparent_sealed"
  | "qr_code_token"
  | "rejection_reason"
>;

interface OwnerStationsManagerProps {
  initialStations: OwnerStationSummary[];
  initialPrices?: FuelPriceRow[];
  defaultTab?: "precios" | "planes" | "estaciones";
}

type EditFieldErrors = Partial<
  Record<"name" | "brand" | "address" | "district" | "phone", string>
>;

function getStatusBadge(status: StationStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "APROBADO":
      return {
        label: "APROBADO",
        classes: "border-emerald-400/35 bg-emerald-500/15 text-[#34D399]",
      };
    case "RECHAZADO":
      return {
        label: "RECHAZADO",
        classes: "border-rose-500/40 bg-rose-500/15 text-rose-200",
      };
    case "SUSPENDIDO":
      return {
        label: "SUSPENDIDO",
        classes: "border-slate-500/40 bg-slate-500/15 text-slate-300",
      };
    case "PENDIENTE":
    default:
      return {
        label: "PENDIENTE",
        classes: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      };
  }
}

export function OwnerStationsManager({
  initialStations,
  initialPrices = [],
  defaultTab = "precios",
}: OwnerStationsManagerProps) {
  const [activeTab, setActiveTab] = useState<"precios" | "planes" | "estaciones">(
    defaultTab
  );
  const [stations, setStations] =
    useState<OwnerStationSummary[]>(initialStations);
  const [prices, setPrices] = useState<FuelPriceRow[]>(initialPrices);

  const [selectedStationId, setSelectedStationId] = useState<string>(
    initialStations[0]?.id ?? ""
  );

  // Estado local de inputs de precios por (stationId:fuelType)
  const [priceDrafts, setPriceDrafts] = useState<
    Record<string, { price: string; inStock: boolean }>
  >(() => {
    const map: Record<string, { price: string; inStock: boolean }> = {};
    for (const row of initialPrices) {
      map[`${row.station_id}:${row.fuel_type}`] = {
        price: Number(row.price).toFixed(2),
        inStock: row.in_stock,
      };
    }
    return map;
  });
  const [savingFuelKey, setSavingFuelKey] = useState<string | null>(null);
  const [priceFeedback, setPriceFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Estado de edición de datos de estación
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [address, setAddress] = useState("");
  const [district, setDistrict] = useState<string>(HUAMANGA_DISTRICTS[0]);
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<EditFieldErrors>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const selectedStation = useMemo(
    () => stations.find((st) => st.id === selectedStationId) ?? stations[0] ?? null,
    [selectedStationId, stations]
  );

  function getDraftForFuel(stationId: string, fuelType: FuelType) {
    const key = `${stationId}:${fuelType}`;
    if (priceDrafts[key]) return priceDrafts[key];
    const existing = prices.find(
      (p) => p.station_id === stationId && p.fuel_type === fuelType
    );
    return {
      price: existing ? Number(existing.price).toFixed(2) : "",
      inStock: existing ? existing.in_stock : true,
    };
  }

  function updateDraft(
    stationId: string,
    fuelType: FuelType,
    patch: Partial<{ price: string; inStock: boolean }>
  ) {
    const key = `${stationId}:${fuelType}`;
    const current = getDraftForFuel(stationId, fuelType);
    setPriceDrafts((prev) => ({
      ...prev,
      [key]: { ...current, ...patch },
    }));
  }

  async function handleSaveFuelPrice(stationId: string, fuelType: FuelType) {
    const key = `${stationId}:${fuelType}`;
    const draft = getDraftForFuel(stationId, fuelType);
    setPriceFeedback(null);

    const parsed = upsertFuelPriceSchema.safeParse({
      stationId,
      fuelType,
      price: draft.price,
      inStock: draft.inStock,
    });

    if (!parsed.success) {
      setPriceFeedback({
        type: "error",
        text:
          parsed.error.issues[0]?.message ??
          "Ingresa un precio válido mayor a S/ 0.00.",
      });
      return;
    }

    setSavingFuelKey(key);
    try {
      const result = await upsertFuelPriceAction({
        stationId: parsed.data.stationId,
        fuelType: parsed.data.fuelType,
        price: parsed.data.price,
        inStock: parsed.data.inStock,
      });

      if (!result.success) {
        setPriceFeedback({ type: "error", text: result.message });
        return;
      }

      if (result.updatedPrice) {
        const updated = result.updatedPrice;
        setPrices((prev) => {
          const exists = prev.some(
            (p) =>
              p.station_id === updated.station_id &&
              p.fuel_type === updated.fuel_type
          );
          if (exists) {
            return prev.map((p) =>
              p.station_id === updated.station_id &&
              p.fuel_type === updated.fuel_type
                ? updated
                : p
            );
          }
          return [...prev, updated];
        });
        updateDraft(stationId, fuelType, {
          price: Number(updated.price).toFixed(2),
          inStock: updated.in_stock,
        });
      }

      setPriceFeedback({ type: "success", text: result.message });
    } catch {
      setPriceFeedback({
        type: "error",
        text: "Error de conexión al guardar el precio.",
      });
    } finally {
      setSavingFuelKey(null);
    }
  }

  function startEditing(station: OwnerStationSummary) {
    setEditingId(station.id);
    setName(station.name);
    setBrand(station.brand ?? "");
    setAddress(station.address);
    setDistrict(station.district);
    setPhone(station.phone ?? "");
    setFieldErrors({});
    setFeedback(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setFieldErrors({});
  }

  async function handleSaveStation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) return;

    setFieldErrors({});
    setFeedback(null);

    const parsed = ownerStationEditSchema.safeParse({
      stationId: editingId,
      name,
      brand,
      address,
      district,
      phone,
    });

    if (!parsed.success) {
      const nextErrors: EditFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === "name" ||
          field === "brand" ||
          field === "address" ||
          field === "district" ||
          field === "phone"
        ) {
          if (!nextErrors[field]) {
            nextErrors[field] = issue.message;
          }
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    try {
      const result = await updateOwnerStationAction({
        stationId: parsed.data.stationId,
        name: parsed.data.name,
        brand: parsed.data.brand ?? "",
        address: parsed.data.address,
        district: parsed.data.district,
        phone: parsed.data.phone ?? "",
      });

      if (!result.success) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setStations((prev) =>
        prev.map((item) =>
          item.id === parsed.data.stationId
            ? {
                ...item,
                name: parsed.data.name,
                brand: parsed.data.brand,
                address: parsed.data.address,
                district: parsed.data.district,
                phone: parsed.data.phone,
              }
            : item
        )
      );
      setEditingId(null);
      setFeedback({ type: "success", text: result.message });
    } catch {
      setFeedback({
        type: "error",
        text: "Ocurrió un problema de conexión al actualizar la estación.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Navegación por pestañas del panel ADMIN_GRIFO */}
      <div
        role="tablist"
        aria-label="Módulos de administración de grifo"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#1F362C] bg-[#13201A] p-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "precios"}
          onClick={() => setActiveTab("precios")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            activeTab === "precios"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <Fuel className="h-4 w-4" />
          <span>Precios por combustible</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "planes"}
          onClick={() => setActiveTab("planes")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            activeTab === "planes"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <Crown className="h-4 w-4" />
          <span>Planes Comerciales (4)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "estaciones"}
          onClick={() => setActiveTab("estaciones")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
            activeTab === "estaciones"
              ? "bg-[#34D399] text-[#062419]"
              : "text-slate-300 hover:bg-[#16261F] hover:text-slate-100"
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Mis Estaciones y QR ({stations.length})</span>
        </button>
      </div>

      {/* Pestaña 1: Actualizar precios por combustible */}
      {activeTab === "precios" && (
        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 sm:p-8">
          <div className="flex flex-col gap-3 border-b border-[#1F362C] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                Actualización de precios y stock en tiempo real
              </h2>
              <p className="text-sm text-slate-300">
                Cada cambio en{" "}
                <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                  public.fuel_prices
                </code>{" "}
                se refleja automáticamente en el comparador público.
              </p>
            </div>

            {stations.length > 0 && (
              <div className="sm:w-72">
                <label
                  htmlFor="admin-price-station-select"
                  className="sr-only"
                >
                  Estación seleccionada
                </label>
                <select
                  id="admin-price-station-select"
                  value={selectedStation?.id ?? ""}
                  onChange={(e) => setSelectedStationId(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                >
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.district})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {priceFeedback && (
            <div
              role={priceFeedback.type === "error" ? "alert" : "status"}
              className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
                priceFeedback.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {priceFeedback.type === "success" && (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]"
                  aria-hidden="true"
                />
              )}
              <span>{priceFeedback.text}</span>
            </div>
          )}

          {!selectedStation ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#1F362C] bg-[#0D1713] p-6 text-center">
              <Building2 className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-100">
                No tienes estaciones asignadas aún
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Cuando tu estación sea vinculada y aprobada por RUC, podrás
                actualizar aquí sus 5 combustibles en segundos.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {selectedStation.status !== "APROBADO" && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                  Esta estación está en estado{" "}
                  <strong>{selectedStation.status}</strong>. Puedes preparar tus
                  tarifas aquí; se mostrarán públicamente apenas sea aprobada.
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {FUELS.map((fuelType) => {
                  const key = `${selectedStation.id}:${fuelType}`;
                  const draft = getDraftForFuel(selectedStation.id, fuelType);
                  const saving = savingFuelKey === key;

                  return (
                    <div
                      key={fuelType}
                      className="flex flex-col justify-between rounded-2xl border border-[#1F362C] bg-[#0D1713] p-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-100">
                            {FUEL_LABELS[fuelType]}
                          </span>
                          <span className="rounded-full border border-[#1F362C] bg-[#13201A] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                            por {fuelUnit(fuelType)}
                          </span>
                        </div>

                        <div>
                          <label
                            htmlFor={`price-input-${key}`}
                            className="block text-xs font-medium text-slate-300"
                          >
                            Precio vigente (S/)
                          </label>
                          <div className="relative mt-1">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#34D399]">
                              S/
                            </span>
                            <input
                              id={`price-input-${key}`}
                              type="number"
                              step="0.01"
                              min="0.01"
                              placeholder="16.20"
                              value={draft.price}
                              onChange={(e) =>
                                updateDraft(selectedStation.id, fuelType, {
                                  price: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-[#1F362C] bg-[#13201A] py-2 pl-9 pr-3 text-sm font-bold tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-[#34D399] focus:outline-none"
                            />
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
                          <input
                            type="checkbox"
                            checked={draft.inStock}
                            onChange={(e) =>
                              updateDraft(selectedStation.id, fuelType, {
                                inStock: e.target.checked,
                              })
                            }
                            className="size-4 accent-[#34D399]"
                          />
                          <span>
                            {draft.inStock ? "En stock disponible" : "Sin stock"}
                          </span>
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void handleSaveFuelPrice(selectedStation.id, fuelType)
                        }
                        className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#34D399] px-3 py-2 text-xs font-bold text-[#062419] transition hover:bg-[#10B981] disabled:opacity-60"
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        <span>{saving ? "Guardando..." : "Guardar precio"}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Pestaña 2: Planes Comerciales GASOPE Ayacucho */}
      {activeTab === "planes" && <CommercialPlansOverviewCard />}

      {/* Pestaña 3: Gestión de estaciones y Sello QR */}
      {activeTab === "estaciones" && (
        <section className="rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 sm:p-8">
          <div className="flex flex-col gap-2 border-b border-[#1F362C] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                Mis Estaciones de Servicio
              </h2>
              <p className="text-sm text-slate-300">
                Solo puedes visualizar y editar grifos donde eres propietario (
                <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                  owner_id = auth.uid()
                </code>
                ).
              </p>
            </div>

            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-[#34D399]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>RLS Activo</span>
            </span>
          </div>

          {feedback && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
                feedback.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {feedback.type === "success" && (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]"
                  aria-hidden="true"
                />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {stations.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#1F362C] bg-[#0D1713] p-6 text-center">
              <Building2
                className="mx-auto h-8 w-8 text-slate-400"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-slate-100">
                Aún no tienes estaciones vinculadas a tu cuenta
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Por seguridad RBAC y políticas RLS, los grifos de otros
                administradores permanecen ocultos y bloqueados para edición.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {stations.map((station) => {
                const statusInfo = getStatusBadge(station.status);
                const isEditing = editingId === station.id;

                return (
                  <article
                    key={station.id}
                    className="rounded-2xl border border-[#1F362C] bg-[#0D1713] p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusInfo.classes}`}
                          >
                            {statusInfo.label}
                          </span>
                          <span className="rounded-full border border-[#1F362C] bg-[#13201A] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                            RUC: {station.ruc}
                          </span>
                          {station.is_transparent_sealed && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                              <ShieldCheck className="h-3 w-3 text-[#34D399]" />
                              Sello Grifo Transparente
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-100">
                          {station.name}
                          {station.brand ? ` · ${station.brand}` : ""}
                        </h3>

                        <p className="flex items-center gap-1.5 text-xs text-slate-300">
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-[#34D399]"
                            aria-hidden="true"
                          />
                          <span>
                            {station.address} — {station.district}
                          </span>
                        </p>

                        {station.phone && (
                          <p className="flex items-center gap-1.5 text-xs text-slate-400">
                            <Phone
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            <span>{station.phone}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {station.is_transparent_sealed && (
                          <div className="flex flex-col items-center rounded-xl border border-[#1F362C] bg-white p-2">
                            <QRCodeSVG
                              value={`https://gasope.pe/precios?grifo=${encodeURIComponent(
                                station.qr_code_token || station.id
                              )}`}
                              size={64}
                            />
                            <span className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-bold text-[#062419]">
                              <QrCode className="h-2.5 w-2.5" /> QR Surtidor
                            </span>
                          </div>
                        )}

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditing(station)}
                            className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3.5 py-2 text-xs font-semibold text-slate-100 transition hover:border-[#34D399] hover:text-[#34D399]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Editar información</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {station.status === "RECHAZADO" &&
                      station.rejection_reason && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            <strong>Motivo de rechazo:</strong>{" "}
                            {station.rejection_reason}
                          </span>
                        </div>
                      )}

                    {isEditing && (
                      <form
                        onSubmit={handleSaveStation}
                        noValidate
                        className="mt-4 space-y-3 rounded-2xl border border-[#1F362C] bg-[#13201A] p-4"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor={`station-name-${station.id}`}
                              className="block text-xs font-semibold text-slate-200"
                            >
                              Nombre de la estación
                            </label>
                            <input
                              id={`station-name-${station.id}`}
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              className="w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                            />
                            {fieldErrors.name && (
                              <p className="text-xs font-medium text-rose-300">
                                {fieldErrors.name}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`station-brand-${station.id}`}
                              className="block text-xs font-semibold text-slate-200"
                            >
                              Marca comercial (opcional)
                            </label>
                            <input
                              id={`station-brand-${station.id}`}
                              type="text"
                              value={brand}
                              onChange={(e) => setBrand(e.target.value)}
                              placeholder="Ej. Petroperú, Primax, Repsol"
                              className="w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#34D399] focus:outline-none"
                            />
                            {fieldErrors.brand && (
                              <p className="text-xs font-medium text-rose-300">
                                {fieldErrors.brand}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1 sm:col-span-2">
                            <label
                              htmlFor={`station-address-${station.id}`}
                              className="block text-xs font-semibold text-slate-200"
                            >
                              Dirección
                            </label>
                            <input
                              id={`station-address-${station.id}`}
                              type="text"
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              className="w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                            />
                            {fieldErrors.address && (
                              <p className="text-xs font-medium text-rose-300">
                                {fieldErrors.address}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`station-district-${station.id}`}
                              className="block text-xs font-semibold text-slate-200"
                            >
                              Distrito de Huamanga
                            </label>
                            <select
                              id={`station-district-${station.id}`}
                              value={district}
                              onChange={(e) => setDistrict(e.target.value)}
                              className="w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-sm text-slate-100 focus:border-[#34D399] focus:outline-none"
                            >
                              {HUAMANGA_DISTRICTS.map((item) => (
                                <option key={item} value={item}>
                                  {item}
                                </option>
                              ))}
                            </select>
                            {fieldErrors.district && (
                              <p className="text-xs font-medium text-rose-300">
                                {fieldErrors.district}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`station-phone-${station.id}`}
                              className="block text-xs font-semibold text-slate-200"
                            >
                              Teléfono de contacto (opcional)
                            </label>
                            <input
                              id={`station-phone-${station.id}`}
                              type="text"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="Ej. 066 312456"
                              className="w-full rounded-xl border border-[#1F362C] bg-[#0D1713] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#34D399] focus:outline-none"
                            />
                            {fieldErrors.phone && (
                              <p className="text-xs font-medium text-rose-300">
                                {fieldErrors.phone}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            disabled={isSaving}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#0D1713] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#16261F]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cancelar</span>
                          </button>

                          <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#34D399] px-4 py-2 text-xs font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] disabled:opacity-60"
                          >
                            {isSaving ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Save className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isSaving ? "Guardando..." : "Guardar"}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
