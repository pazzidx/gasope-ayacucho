"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, MapPin, Save, User } from "lucide-react";
import {
  HUAMANGA_DISTRICTS,
  updateProfileSchema,
} from "@/lib/validations/rbac";
import { updateProfileAction } from "@/app/perfil/actions";
import type { HuamangaDistrict } from "@/types/database";

interface ProfileFormProps {
  initialFullName: string;
  initialPreferredDistrict: HuamangaDistrict | null;
}

type FieldErrors = Partial<Record<"fullName" | "preferredDistrict", string>>;

export function ProfileForm({
  initialFullName,
  initialPreferredDistrict,
}: ProfileFormProps) {
  const [fullName, setFullName] = useState(initialFullName);
  const [preferredDistrict, setPreferredDistrict] = useState<string>(
    initialPreferredDistrict ?? ""
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setStatusMessage(null);

    const parsed = updateProfileSchema.safeParse({
      fullName,
      preferredDistrict,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "fullName" || field === "preferredDistrict") {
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
      const result = await updateProfileAction({
        fullName: parsed.data.fullName,
        preferredDistrict: parsed.data.preferredDistrict ?? "",
      });

      if (!result.success) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setStatusMessage({ type: "error", text: result.message });
        return;
      }

      setStatusMessage({ type: "success", text: result.message });
    } catch {
      setStatusMessage({
        type: "error",
        text: "Ocurrió un error inesperado al guardar tu perfil.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {statusMessage && (
        <div
          role={statusMessage.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            statusMessage.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {statusMessage.type === "success" && (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]"
              aria-hidden="true"
            />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="profile-full-name"
          className="block text-sm font-semibold text-slate-200"
        >
          Nombre completo
        </label>
        <div className="relative">
          <User
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="profile-full-name"
            name="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.fullName)}
            className={`w-full rounded-xl border bg-[#0D1713] py-2.5 pl-10 pr-3.5 text-sm text-slate-100 focus:outline-none focus:ring-2 ${
              fieldErrors.fullName
                ? "border-rose-400 focus:border-rose-400 focus:ring-rose-500/20"
                : "border-[#1F362C] focus:border-[#34D399] focus:ring-emerald-400/20"
            }`}
          />
        </div>
        {fieldErrors.fullName && (
          <p className="text-xs font-medium text-rose-300">
            {fieldErrors.fullName}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="profile-district"
          className="block text-sm font-semibold text-slate-200"
        >
          Distrito preferido en Huamanga
        </label>
        <div className="relative">
          <MapPin
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <select
            id="profile-district"
            name="preferredDistrict"
            value={preferredDistrict}
            onChange={(e) => setPreferredDistrict(e.target.value)}
            aria-invalid={Boolean(fieldErrors.preferredDistrict)}
            className={`w-full rounded-xl border bg-[#0D1713] py-2.5 pl-10 pr-3.5 text-sm text-slate-100 focus:outline-none focus:ring-2 ${
              fieldErrors.preferredDistrict
                ? "border-rose-400 focus:border-rose-400 focus:ring-rose-500/20"
                : "border-[#1F362C] focus:border-[#34D399] focus:ring-emerald-400/20"
            }`}
          >
            <option value="">Sin preferencia (Todos los distritos)</option>
            {HUAMANGA_DISTRICTS.map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
        </div>
        {fieldErrors.preferredDistrict && (
          <p className="text-xs font-medium text-rose-300">
            {fieldErrors.preferredDistrict}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#34D399] px-4 py-3 text-sm font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-6"
      >
        {isSaving ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isSaving ? "Guardando..." : "Guardar cambios"}</span>
      </button>
    </form>
  );
}
