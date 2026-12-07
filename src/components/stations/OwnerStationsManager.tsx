"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  HUAMANGA_DISTRICTS,
  ownerStationEditSchema,
} from "@/lib/validations/rbac";
import { updateOwnerStationAction } from "@/app/admin-grifo/actions";
import type { GasStationRow, StationStatus } from "@/types/database";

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
  | "rejection_reason"
>;

interface OwnerStationsManagerProps {
  initialStations: OwnerStationSummary[];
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
        classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "RECHAZADO":
      return {
        label: "RECHAZADO",
        classes: "border-rose-200 bg-rose-50 text-rose-800",
      };
    case "SUSPENDIDO":
      return {
        label: "SUSPENDIDO",
        classes: "border-slate-300 bg-slate-100 text-slate-700",
      };
    case "PENDIENTE":
    default:
      return {
        label: "PENDIENTE",
        classes: "border-amber-200 bg-amber-50 text-amber-800",
      };
  }
}

export function OwnerStationsManager({
  initialStations,
}: OwnerStationsManagerProps) {
  const [stations, setStations] =
    useState<OwnerStationSummary[]>(initialStations);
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

  async function handleSave(event: FormEvent<HTMLFormElement>) {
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
    <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
      <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            Mis Estaciones de Servicio
          </h2>
          <p className="text-sm text-slate-600">
            Solo puedes visualizar y editar grifos donde eres propietario (
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
              owner_id = auth.uid()
            </code>
            ).
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>RLS Activo</span>
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" && (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {stations.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-6 text-center">
          <Building2
            className="mx-auto h-8 w-8 text-slate-400"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            Aún no tienes estaciones vinculadas a tu cuenta
          </p>
          <p className="mt-1 text-xs text-slate-600">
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
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusInfo.classes}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        RUC: {station.ruc}
                      </span>
                      {station.is_transparent_sealed && (
                        <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                          Sello Grifo Transparente
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-[#0F172A]">
                      {station.name}
                      {station.brand ? ` · ${station.brand}` : ""}
                    </h3>

                    <p className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <span>
                        {station.address} — {station.district}
                      </span>
                    </p>

                    {station.phone && (
                      <p className="flex items-center gap-1.5 text-xs text-slate-600">
                        <Phone
                          className="h-3.5 w-3.5 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                        <span>{station.phone}</span>
                      </p>
                    )}
                  </div>

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEditing(station)}
                      className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:border-[#0F766E] hover:text-[#0F766E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar información</span>
                    </button>
                  )}
                </div>

                {station.status === "RECHAZADO" && station.rejection_reason && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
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
                    onSubmit={handleSave}
                    noValidate
                    className="mt-4 space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor={`station-name-${station.id}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Nombre de la estación
                        </label>
                        <input
                          id={`station-name-${station.id}`}
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                        />
                        {fieldErrors.name && (
                          <p className="text-xs font-medium text-rose-600">
                            {fieldErrors.name}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`station-brand-${station.id}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Marca comercial (opcional)
                        </label>
                        <input
                          id={`station-brand-${station.id}`}
                          type="text"
                          value={brand}
                          onChange={(e) => setBrand(e.target.value)}
                          placeholder="Ej. Petroperú, Primax, Repsol"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                        />
                        {fieldErrors.brand && (
                          <p className="text-xs font-medium text-rose-600">
                            {fieldErrors.brand}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor={`station-address-${station.id}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Dirección
                        </label>
                        <input
                          id={`station-address-${station.id}`}
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                        />
                        {fieldErrors.address && (
                          <p className="text-xs font-medium text-rose-600">
                            {fieldErrors.address}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`station-district-${station.id}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Distrito de Huamanga
                        </label>
                        <select
                          id={`station-district-${station.id}`}
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                        >
                          {HUAMANGA_DISTRICTS.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.district && (
                          <p className="text-xs font-medium text-rose-600">
                            {fieldErrors.district}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`station-phone-${station.id}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Teléfono de contacto (opcional)
                        </label>
                        <input
                          id={`station-phone-${station.id}`}
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Ej. 066 312456"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-100"
                        />
                        {fieldErrors.phone && (
                          <p className="text-xs font-medium text-rose-600">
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
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSaving}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#115E59] disabled:opacity-60"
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
  );
}
