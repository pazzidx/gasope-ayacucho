import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Fuel,
  Home,
  Lock,
  ShieldAlert,
  UserCircle2,
} from "lucide-react";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { getRedirectPathByRole, getRoleLabel, getSafeNextPath } from "@/lib/auth/roles";
import { matchProtectedRoute } from "@/lib/auth/rbac";
import { SignOutButton } from "@/components/auth/SignOutButton";

interface AccesoDenegadoPageProps {
  searchParams: Promise<{ from?: string }>;
}

async function AccesoDenegadoContent({
  searchParams,
}: AccesoDenegadoPageProps) {
  const [{ from }, session] = await Promise.all([
    searchParams,
    getAuthenticatedSession(),
  ]);

  const attemptedPath = getSafeNextPath(from ?? null);
  const attemptedPolicy = attemptedPath
    ? matchProtectedRoute(attemptedPath)
    : null;

  const authorizedHome = session
    ? getRedirectPathByRole(session.role)
    : "/login";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1410] px-4 py-10 text-slate-100">
      <div className="w-full max-w-lg rounded-3xl border border-[#1F362C] bg-[#13201A] p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-100"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34D399] text-[#062419]">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>GASOPE Ayacucho</span>
          </Link>

          <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-200">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Acceso restringido
          </span>
        </div>

        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
            <ShieldAlert className="h-8 w-8" aria-hidden="true" />
          </span>

          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-100">
            No tienes permisos para ingresar aquí
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {attemptedPolicy ? (
              <>
                La ruta{" "}
                <code className="rounded bg-[#0D1713] px-1.5 py-0.5 font-mono text-xs text-[#34D399]">
                  {attemptedPath}
                </code>{" "}
                pertenece a <strong>{attemptedPolicy.label}</strong> y requiere
                un rol autorizado ({attemptedPolicy.allowedRoles.join(" o ")}).
              </>
            ) : (
              "Esta sección está protegida por control de acceso basado en roles (RBAC)."
            )}
          </p>
        </div>

        {session ? (
          <div className="mt-6 rounded-2xl border border-[#1F362C] bg-[#0D1713] p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tu sesión actual
              </span>
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-[#34D399]">
                {getRoleLabel(session.role)} ({session.role})
              </span>
            </div>
            <p className="mt-2 font-semibold text-slate-100">
              {session.fullName}
            </p>
            <p className="text-xs text-slate-400">{session.email}</p>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs font-medium text-amber-200">
            No se detectó una sesión verificada. Inicia sesión con una cuenta
            autorizada para continuar.
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href={authorizedHome}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#34D399] px-4 py-3 text-sm font-bold text-[#062419] shadow-xs transition hover:bg-[#10B981]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>
              {session ? "Ir a mi vista autorizada" : "Iniciar sesión"}
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1F362C] bg-[#0D1713] px-4 py-3 text-sm font-semibold text-slate-100 transition hover:bg-[#16261F]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Inicio</span>
          </Link>
        </div>

        {session && (
          <div className="mt-4 flex flex-col gap-3 border-t border-[#1F362C] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/perfil"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#34D399] hover:underline"
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Ver mi perfil y permisos</span>
            </Link>
            <div className="sm:w-40">
              <SignOutButton compact />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AccesoDenegadoPage({
  searchParams,
}: AccesoDenegadoPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B1410] p-4">
          <div className="h-80 w-full max-w-lg animate-pulse rounded-3xl border border-[#1F362C] bg-[#13201A]" />
        </div>
      }
    >
      <AccesoDenegadoContent searchParams={searchParams} />
    </Suspense>
  );
}
