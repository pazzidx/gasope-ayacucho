"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Car,
  Check,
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
import { EmailVerificationPendingCard } from "@/components/auth/EmailVerificationPendingCard";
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

  const callbackError = mapCallbackErrorParam(
    searchParams.get("error"),
    searchParams.get("error_description")
  );
  const hashError = useOAuthHashError();
  const nextPath = getSafeNextPath(searchParams.get("next"));

  const [role, setRole] = useState<RegisterableRole>("CONDUCTOR");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [dismissedUrlError, setDismissedUrlError] = useState(false);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeError =
    formError || (dismissedUrlError ? "" : callbackError || hashError);

  const loginHref = nextPath
    ? `/login?next=${encodeURIComponent(nextPath)}`
    : "/login";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");
    setDismissedUrlError(true);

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
      if (nextPath) {
        callbackUrl.searchParams.set("next", nextPath);
      }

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
          "Ya existe una cuenta registrada con este correo electrónico. Inicia sesión para continuar."
        );
        setIsSubmitting(false);
        return;
      }

      // Verificación obligatoria: si email_confirmed_at es nulo, bloqueamos acceso
      // y mostramos pantalla de confirmación con reenvío y código OTP.
      if (!data.user?.email_confirmed_at) {
        if (data.session) {
          await supabase.auth.signOut().catch(() => {});
        }
        setPendingVerifyEmail(parsed.data.email);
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

      setPendingVerifyEmail(parsed.data.email);
      setIsSubmitting(false);
    } catch {
      setFormError(
        "Ocurrió un problema de conexión al crear tu cuenta. Inténtalo nuevamente."
      );
      setIsSubmitting(false);
    }
  }

  if (pendingVerifyEmail) {
    return (
      <div className="space-y-4">
        <EmailVerificationPendingCard
          email={pendingVerifyEmail}
          role={role}
          fullName={fullName}
          nextPath={nextPath}
          onVerified={(destination) => {
            router.push(destination);
            router.refresh();
          }}
          onBack={() => {
            setPendingVerifyEmail(null);
            setFormError("");
          }}
        />
        <p className="text-center text-xs text-slate-300">
          ¿Ya confirmaste desde el enlace de tu correo?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-[#34D399] hover:underline"
          >
            Inicia sesión aquí
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#1F362C] bg-[#0D1713] p-1">
        <Link
          href={loginHref}
          className="flex min-h-9 items-center justify-center rounded-lg text-xs font-semibold text-slate-300 transition hover:bg-[#16261F] hover:text-slate-100"
        >
          Iniciar sesión
        </Link>
        <span className="flex min-h-9 items-center justify-center rounded-lg bg-[#34D399] text-xs font-bold text-[#062419]">
          Crear cuenta nueva
        </span>
      </div>

      {activeError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
            aria-hidden="true"
          />
          <span>{activeError}</span>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-200">
            1. Elige tu perfil
          </span>
          <span className="text-xs font-medium text-slate-400">
            Google o correo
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
                    ? "border-[#34D399] bg-[#16261F] ring-2 ring-emerald-400/25"
                    : "border-[#1F362C] bg-[#0D1713] hover:border-emerald-500/40 hover:bg-[#16261F]/70"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                      isSelected
                        ? "bg-[#34D399] text-[#062419]"
                        : "bg-[#16261F] text-emerald-200"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        isSelected
                          ? "bg-amber-400/20 text-amber-200"
                          : "bg-[#16261F] text-slate-400"
                      }`}
                    >
                      {isSelected ? "Elegido" : option.badge}
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                        isSelected
                          ? "border-[#34D399] bg-[#34D399] text-[#062419]"
                          : "border-[#1F362C] bg-[#0D1713]"
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-bold text-slate-100">
                    {option.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {fieldErrors.role && (
          <p className="text-xs font-medium text-rose-300">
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
        <div className="grow border-t border-[#1F362C]" />
        <span className="mx-3 shrink text-xs font-semibold uppercase tracking-wider text-slate-400">
          o con tu correo
        </span>
        <div className="grow border-t border-[#1F362C]" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="register-full-name"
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
              id="register-full-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Ej. Carlos Mendoza Quispe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={Boolean(fieldErrors.fullName)}
              className={`w-full rounded-xl border bg-[#0D1713] py-2.5 pl-10 pr-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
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
            htmlFor="register-email"
            className="block text-sm font-semibold text-slate-200"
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
              className={`w-full rounded-xl border bg-[#0D1713] py-2.5 pl-10 pr-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                fieldErrors.email
                  ? "border-rose-400 focus:border-rose-400 focus:ring-rose-500/20"
                  : "border-[#1F362C] focus:border-[#34D399] focus:ring-emerald-400/20"
              }`}
            />
          </div>
          {fieldErrors.email && (
            <p className="text-xs font-medium text-rose-300">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-password"
            className="block text-sm font-semibold text-slate-200"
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
              className={`w-full rounded-xl border bg-[#0D1713] py-2.5 pl-10 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                fieldErrors.password
                  ? "border-rose-400 focus:border-rose-400 focus:ring-rose-500/20"
                  : "border-[#1F362C] focus:border-[#34D399] focus:ring-emerald-400/20"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-100"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="text-xs font-medium text-rose-300">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#34D399] px-4 py-3 text-sm font-bold text-[#062419] shadow-sm transition hover:bg-[#10B981] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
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

      <p className="text-center text-sm text-slate-300">
        ¿Ya tienes una cuenta?{" "}
        <Link
          href={loginHref}
          className="font-semibold text-[#34D399] hover:text-[#10B981] hover:underline"
        >
          Inicia sesión aquí
        </Link>
      </p>
    </div>
  );
}
