"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validations/auth";
import {
  mapAuthErrorMessage,
  mapCallbackErrorParam,
} from "@/lib/auth/errors";
import { useOAuthHashError } from "@/lib/auth/use-oauth-error";
import { ensureClientProfile } from "@/lib/auth/client-profile";
import { getRedirectPathByRole, getSafeNextPath } from "@/lib/auth/roles";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

type FieldErrors = Partial<Record<"email" | "password", string>>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const callbackError = mapCallbackErrorParam(
    searchParams.get("error"),
    searchParams.get("error_description")
  );
  const hashError = useOAuthHashError();
  const nextPath = getSafeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [dismissedUrlError, setDismissedUrlError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeError =
    formError || (dismissedUrlError ? "" : callbackError || hashError);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");
    setDismissedUrlError(true);

    const parsed = loginSchema.safeParse({ email, password });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "email" || field === "password") {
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error || !data.user) {
        setFormError(mapAuthErrorMessage(error));
        setIsSubmitting(false);
        return;
      }

      const effectiveRole = await ensureClientProfile(supabase, data.user);
      const destination = nextPath ?? getRedirectPathByRole(effectiveRole);

      router.push(destination);
      router.refresh();
    } catch {
      setFormError(
        "Ocurrió un problema de conexión al iniciar sesión. Inténtalo nuevamente."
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

      <GoogleAuthButton
        source="login"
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
            htmlFor="login-email"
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
              id="login-email"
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
            htmlFor="login-password"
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
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Ingresa tu contraseña"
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
          <span>{isSubmitting ? "Ingresando..." : "Iniciar sesión"}</span>
        </button>
      </form>

      <p className="text-center text-sm text-slate-600">
        ¿Aún no tienes cuenta?{" "}
        <Link
          href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}
          className="font-semibold text-[#0F766E] hover:text-[#115E59] hover:underline"
        >
          Regístrate aquí
        </Link>
      </p>
    </div>
  );
}
