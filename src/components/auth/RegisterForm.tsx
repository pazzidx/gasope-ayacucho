"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Car,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Fuel,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerSchema } from "@/lib/validations/auth";
import {
  mapAuthErrorMessage,
  mapCallbackErrorParam,
} from "@/lib/auth/errors";
import { useOAuthHashError } from "@/lib/auth/use-oauth-error";
import { ensureClientProfile } from "@/lib/auth/client-profile";
import { getRedirectPathByRole, getSafeNextPath } from "@/lib/auth/roles";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import type { RegisterableRole } from "@/types/database";

type FieldErrors = Partial<
  Record<"fullName" | "email" | "password" | "role", string>
>;

const ROLE_OPTIONS: {
  value: RegisterableRole;
  title: string;
  badge: string;
  description: string;
  icon: typeof Car;
}[] = [
  {
    value: "CONDUCTOR",
    title: "Conductor",
    badge: "Uso diario",
    description:
      "Compara precios en vivo, traza rutas y ahorra en cada recarga.",
    icon: Car,
  },
  {
    value: "ADMIN_GRIFO",
    title: "Admin de Grifo",
    badge: "Estación",
    description:
      "Publica precios al instante, stock y ofertas flash de tu grifo.",
    icon: Fuel,
  },
];

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const loginPath = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login";

  const callbackError = mapCallbackErrorParam(
    searchParams.get("error"),
    searchParams.get("error_description")
  );
  const hashError = useOAuthHashError();

  const [role, setRole] = useState<RegisterableRole>("CONDUCTOR");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [dismissedUrlError, setDismissedUrlError] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeError =
    formError || (dismissedUrlError ? "" : callbackError || hashError);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");
    setDismissedUrlError(true);
    setConfirmationMessage("");

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      role,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === "fullName" ||
          field === "email" ||
          field === "password" ||
          field === "role"
        ) {
          if (!nextErrors[field]) {
            nextErrors[field] = issue.message;
          }
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("source", "register");
      callbackUrl.searchParams.set("role", parsed.data.role);
      if (nextPath) callbackUrl.searchParams.set("next", nextPath);

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
            role: parsed.data.role,
          },
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setFormError(mapAuthErrorMessage(error));
        setIsSubmitting(false);
        return;
      }

      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setFormError(
          "Ya existe una cuenta registrada con este correo electrónico. Intenta iniciar sesión."
        );
        setIsSubmitting(false);
        return;
      }

      if (data.session && data.user) {
        const effectiveRole = await ensureClientProfile(
          supabase,
          data.user,
          parsed.data.role,
          parsed.data.fullName
        );

        router.push(nextPath ?? getRedirectPathByRole(effectiveRole));
        router.refresh();
        return;
      }

      setConfirmationMessage(
        "¡Cuenta creada con éxito! Revisa tu correo electrónico y abre el enlace de confirmación para activar tu cuenta."
      );
      setIsSubmitting(false);
    } catch {
      setFormError(
        "Ocurrió un problema de conexión al crear tu cuenta. Inténtalo nuevamente."
      );
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {activeError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <span>{activeError}</span>
        </div>
      )}

      {confirmationMessage && (
        <div
          role="status"
          className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
              aria-hidden="true"
            />
            <span>{confirmationMessage}</span>
          </div>
          <Link
            href={loginPath}
            className="inline-block font-semibold text-[#0F766E] underline underline-offset-2 hover:text-[#115E59]"
          >
            Ir a iniciar sesión
          </Link>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[#0F172A]">
            1. Elige tu perfil
          </span>
          <span className="text-xs font-medium text-slate-500">
            Aplica para Google o correo
          </span>
        </div>

        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Tipo de cuenta"
        >
          {ROLE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = role === option.value;

            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setRole(option.value);
                  if (fieldErrors.role) {
                    setFieldErrors((prev) => ({ ...prev, role: undefined }));
                  }
                }}
                className={`group relative flex flex-col items-start gap-2.5 rounded-2xl border p-4 text-left transition-all ${
                  isSelected
                    ? "border-[#0F766E] bg-teal-50/75 shadow-sm ring-2 ring-[#0F766E]/20"
                    : "border-[#E2E8F0] bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                      isSelected
                        ? "bg-[#0F766E] text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 group-hover:bg-slate-200/70"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        isSelected
                          ? "bg-[#F59E0B] text-[#0F172A]"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {isSelected ? "Elegido" : option.badge}
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                        isSelected
                          ? "border-[#0F766E] bg-[#0F766E] text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {option.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {fieldErrors.role && (
          <p className="text-xs font-medium text-rose-600">
            {fieldErrors.role}
          </p>
        )}
      </div>

      <GoogleAuthButton
        source="register"
        role={role}
        nextPath={nextPath}
        disabled={isSubmitting}
        onError={(msg) => {
          setDismissedUrlError(true);
          setFormError(msg);
        }}
      />

      <div className="relative flex items-center py-0.5">
        <div className="grow border-t border-[#E2E8F0]" />
        <span className="mx-3 shrink text-xs font-semibold uppercase tracking-wider text-slate-400">
          o con tu correo
        </span>
        <div className="grow border-t border-[#E2E8F0]" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="register-full-name"
            className="block text-sm font-semibold text-[#0F172A]"
          >
            Nombre completo
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-full-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Ej. Carlos Mendoza Quispe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={Boolean(fieldErrors.fullName)}
              className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.fullName
                  ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                  : "border-[#E2E8F0] focus:border-[#0F766E] focus:ring-teal-100"
              }`}
            />
          </div>
          {fieldErrors.fullName && (
            <p className="text-xs font-medium text-rose-600">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-email"
            className="block text-sm font-semibold text-[#0F172A]"
          >
            Correo electrónico
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.email
                  ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                  : "border-[#E2E8F0] focus:border-[#0F766E] focus:ring-teal-100"
              }`}
            />
          </div>
          {fieldErrors.email && (
            <p className="text-xs font-medium text-rose-600">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-password"
            className="block text-sm font-semibold text-[#0F172A]"
          >
            Contraseña
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-10 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.password
                  ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                  : "border-[#E2E8F0] focus:border-[#0F766E] focus:ring-teal-100"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-[#0F172A]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="text-xs font-medium text-rose-600">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#115E59] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>
            {isSubmitting
              ? "Creando cuenta..."
              : `Crear cuenta como ${role === "ADMIN_GRIFO" ? "Admin de Grifo" : "Conductor"}`}
          </span>
        </button>
      </form>

      <p className="text-center text-sm text-slate-600">
        ¿Ya tienes una cuenta?{" "}
        <Link
          href={loginPath}
          className="font-semibold text-[#0F766E] hover:text-[#115E59] hover:underline"
        >
          Inicia sesión aquí
        </Link>
      </p>
    </div>
  );
}
