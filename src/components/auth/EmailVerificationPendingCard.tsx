"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mapAuthErrorMessage } from "@/lib/auth/errors";
import { ensureClientProfile } from "@/lib/auth/client-profile";
import { getRedirectPathByRole } from "@/lib/auth/roles";
import type { RegisterableRole } from "@/types/database";

interface EmailVerificationPendingCardProps {
  email: string;
  role?: RegisterableRole;
  fullName?: string;
  nextPath?: string | null;
  onVerified: (destination: string) => void;
  onBack?: () => void;
}

export function EmailVerificationPendingCard({
  email,
  role,
  fullName,
  nextPath,
  onVerified,
  onBack,
}: EmailVerificationPendingCardProps) {
  const [otpCode, setOtpCode] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  async function handleResend() {
    if (cooldownSeconds > 0 || isResending) return;
    setIsResending(true);
    setStatusMessage(null);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("source", "register");
      if (role) callbackUrl.searchParams.set("role", role);
      if (nextPath) callbackUrl.searchParams.set("next", nextPath);

      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setStatusMessage({
          type: "error",
          text: mapAuthErrorMessage(error),
        });
        return;
      }

      setCooldownSeconds(60);
      setStatusMessage({
        type: "ok",
        text: "Reenviamos el enlace y código de confirmación a tu correo.",
      });
    } catch {
      setStatusMessage({
        type: "error",
        text: "No pudimos reenviar el correo. Verifica tu conexión e intenta nuevamente.",
      });
    } finally {
      setIsResending(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = otpCode.trim();
    if (cleaned.length < 6) {
      setStatusMessage({
        type: "error",
        text: "Ingresa el código de confirmación de 6 dígitos enviado a tu correo.",
      });
      return;
    }

    setIsVerifying(true);
    setStatusMessage(null);

    try {
      const supabase = createClient();
      let verifyResult = await supabase.auth.verifyOtp({
        email,
        token: cleaned,
        type: "signup",
      });

      if (verifyResult.error) {
        verifyResult = await supabase.auth.verifyOtp({
          email,
          token: cleaned,
          type: "email",
        });
      }

      if (verifyResult.error || !verifyResult.data.user) {
        setStatusMessage({
          type: "error",
          text: "El código ingresado es inválido o venció. Solicita un reenvío.",
        });
        return;
      }

      if (!verifyResult.data.user.email_confirmed_at) {
        setStatusMessage({
          type: "error",
          text: "Tu correo aún figura sin confirmar. Abre el enlace recibido en tu bandeja.",
        });
        return;
      }

      const effectiveRole = await ensureClientProfile(
        supabase,
        verifyResult.data.user,
        role,
        fullName
      );
      onVerified(nextPath ?? getRedirectPathByRole(effectiveRole));
    } catch {
      setStatusMessage({
        type: "error",
        text: "Ocurrió un error al validar el código. Inténtalo nuevamente.",
      });
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#1F362C] bg-[#0D1713] p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-[#34D399]">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-100">
            Revisa tu bandeja de entrada para confirmar tu correo
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            Enviamos un enlace de verificación a{" "}
            <strong className="text-[#34D399]">{email}</strong>. Por seguridad,
            el acceso a tu perfil y funciones administrativas permanecerá
            bloqueado hasta que confirmes tu correo.
          </p>
        </div>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
            statusMessage.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {statusMessage.type === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <form onSubmit={handleVerifyOtp} className="space-y-2.5">
        <label
          htmlFor="verify-otp-code"
          className="block text-xs font-semibold text-slate-300"
        >
          ¿Recibiste un código OTP en tu correo? (opcional)
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <KeyRound
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="verify-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Ej. 123456"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              className="w-full rounded-xl border border-[#1F362C] bg-[#13201A] py-2.5 pl-9 pr-3 text-sm tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-[#34D399] focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
            />
          </div>
          <button
            type="submit"
            disabled={isVerifying}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#34D399] px-4 py-2.5 text-xs font-bold text-[#062419] transition hover:bg-[#10B981] disabled:opacity-60"
          >
            {isVerifying && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>Confirmar código</span>
          </button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F362C] pt-3">
        <button
          type="button"
          onClick={handleResend}
          disabled={isResending || cooldownSeconds > 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-[#1A2D24] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isResending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {cooldownSeconds > 0
              ? `Reenviar en ${cooldownSeconds}s`
              : "Reenviar correo de confirmación"}
          </span>
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-slate-300 underline-offset-2 hover:text-[#34D399] hover:underline"
          >
            Usar otro correo
          </button>
        )}
      </div>
    </div>
  );
}
