"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface SignOutButtonProps {
  redirectTo?: string;
  compact?: boolean;
  className?: string;
}

export function SignOutButton({
  redirectTo = "/",
  compact = false,
  className,
}: SignOutButtonProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setIsLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();

      if (signOutError) {
        setError("No pudimos cerrar tu sesión. Inténtalo nuevamente.");
        setIsLoading(false);
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Ocurrió un error al cerrar sesión.");
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-1.5">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isLoading}
        className={
          className ??
          (compact
            ? "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1F362C] bg-[#13201A] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            : "inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60")
        }
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isLoading ? "Cerrando..." : "Cerrar sesión"}</span>
      </button>
      {error && (
        <p className="text-xs font-medium text-rose-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
