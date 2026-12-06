"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mapAuthErrorMessage } from "@/lib/auth/errors";
import { setPendingOAuthContext } from "@/lib/auth/oauth-cookies";
import type { RegisterableRole } from "@/types/database";

interface GoogleAuthButtonProps {
  source: "login" | "register";
  role?: RegisterableRole;
  nextPath?: string | null;
  disabled?: boolean;
  onError: (message: string) => void;
}

export function GoogleAuthButton({
  source,
  role,
  nextPath,
  disabled = false,
  onError,
}: GoogleAuthButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  async function handleGoogleAuth() {
    setIsLoading(true);
    onError("");

    try {
      setPendingOAuthContext(source, role);

      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("source", source);

      if (role) {
        callbackUrl.searchParams.set("role", role);
      }
      if (nextPath) {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          skipBrowserRedirect: true,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (error || !data?.url) {
        onError(mapAuthErrorMessage(error));
        setIsLoading(false);
        return;
      }

      // Verifica previamente el endpoint /authorize para capturar errores de configuración
      // (ej. proveedor Google deshabilitado) sin mostrar JSON crudo en pantalla negra.
      try {
        const probeResponse = await fetch(data.url, {
          method: "GET",
          redirect: "manual",
        });

        if (probeResponse.status >= 400) {
          let payload: Record<string, unknown> = {};
          try {
            payload = (await probeResponse.json()) as Record<string, unknown>;
          } catch {
            // Sin cuerpo JSON legible
          }

          onError(
            mapAuthErrorMessage({
              code:
                typeof payload.error_code === "string"
                  ? payload.error_code
                  : undefined,
              message:
                typeof payload.msg === "string"
                  ? payload.msg
                  : typeof payload.error_description === "string"
                    ? payload.error_description
                    : typeof payload.message === "string"
                      ? payload.message
                      : undefined,
            })
          );
          setIsLoading(false);
          return;
        }
      } catch {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          onError(
            "No tienes conexión a internet. Verifica tu red e inténtalo nuevamente."
          );
          setIsLoading(false);
          return;
        }
      }

      window.location.assign(data.url);
    } catch {
      onError(
        "No pudimos iniciar el acceso con Google. Verifica tu conexión e inténtalo de nuevo."
      );
      setIsLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleGoogleAuth}
      disabled={disabled || isLoading}
      className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-semibold text-[#0F172A] shadow-xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isLoading ? (
        <Loader2
          className="h-4 w-4 animate-spin text-[#0F766E]"
          aria-hidden="true"
        />
      ) : (
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
          />
          <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
          />
          <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
          />
        </svg>
      )}
      <span>{isLoading ? "Conectando con Google..." : "Continuar con Google"}</span>
    </button>
  );
}
