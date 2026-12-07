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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-lg rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-200/70 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-bold text-[#0F172A]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-[#F59E0B]">
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>GASOPE Ayacucho</span>
          </Link>

          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Acceso restringido
          </span>
        </div>

        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-8 ring-rose-50/50">
            <ShieldAlert className="h-8 w-8" aria-hidden="true" />
          </span>

          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A]">
            No tienes permisos para ingresar aquí
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {attemptedPolicy ? (
              <>
                La ruta{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-[#0F172A]">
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
          <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Tu sesión actual
              </span>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
                {getRoleLabel(session.role)} ({session.role})
              </span>
            </div>
            <p className="mt-2 font-semibold text-[#0F172A]">
              {session.fullName}
            </p>
            <p className="text-xs text-slate-500">{session.email}</p>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
            No se detectó una sesión activa. Inicia sesión con una cuenta
            autorizada para continuar.
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href={authorizedHome}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#115E59]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>
              {session ? "Ir a mi vista autorizada" : "Iniciar sesión"}
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-50"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Inicio</span>
          </Link>
        </div>

        {session && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/perfil"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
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
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
          <div className="h-80 w-full max-w-lg animate-pulse rounded-3xl border border-[#E2E8F0] bg-white" />
        </div>
      }
    >
      <AccesoDenegadoContent searchParams={searchParams} />
    </Suspense>
  );
}
