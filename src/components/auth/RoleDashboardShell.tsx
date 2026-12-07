import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Fuel, MapPin, ShieldCheck, UserCircle2 } from "lucide-react";
import type { AuthenticatedSession } from "@/lib/auth/session";
import { getRoleLabel } from "@/lib/auth/roles";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { SignOutButton } from "@/components/auth/SignOutButton";
import type { UserRole } from "@/types/database";

export interface RoleHighlight {
  title: string;
  description: string;
  href?: string;
  badge?: string;
}

export interface RoleNavLink {
  href: string;
  label: string;
  active?: boolean;
}

interface RoleDashboardShellProps {
  session: AuthenticatedSession;
  panelTitle: string;
  panelSubtitle: string;
  accentRole: UserRole;
  highlights: RoleHighlight[];
  navLinks?: RoleNavLink[];
  children?: ReactNode;
}

function getRoleBadgeStyle(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    case "ADMIN_GRIFO":
      return "border-amber-300 bg-amber-50 text-amber-900";
    case "CONDUCTOR":
    default:
      return "border-teal-200 bg-teal-50 text-[#0F766E]";
  }
}

export function RoleDashboardShell({
  session,
  panelTitle,
  panelSubtitle,
  accentRole,
  highlights,
  navLinks,
  children,
}: RoleDashboardShellProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#F59E0B] shadow-xs transition hover:bg-slate-800"
              aria-label="Ir al inicio de GASOPE Ayacucho"
            >
              <Fuel className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#0F172A] sm:text-base">
                  GASOPE Ayacucho
                </span>
                <span
                  className={`hidden rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex ${getRoleBadgeStyle(accentRole)}`}
                >
                  {getRoleLabel(accentRole)}
                </span>
              </div>
              <p className="flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />
                <span>Huamanga, Ayacucho</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              href="/perfil"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
            >
              <UserCircle2 className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
              <span className="hidden sm:inline">Mi perfil</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Inicio</span>
            </Link>
            <SignOutButton compact />
          </div>
        </div>

        {navLinks && navLinks.length > 0 && (
          <nav
            aria-label="Navegación del panel"
            className="border-t border-slate-100 bg-slate-50/70"
          >
            <div className="mx-auto flex max-w-5xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    link.active
                      ? "bg-[#0F172A] text-white shadow-2xs"
                      : "text-slate-600 hover:bg-white hover:text-[#0F172A]"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <UserAvatar
                avatarUrl={session.avatarUrl}
                initials={session.initials}
                fullName={session.fullName}
                size="lg"
              />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${getRoleBadgeStyle(session.role)}`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{getRoleLabel(session.role)}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      ({session.role})
                    </span>
                  </span>
                </div>
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                  {panelTitle}
                </h1>
                <p className="text-sm text-slate-600">
                  {session.fullName} ·{" "}
                  <span className="font-medium text-slate-700">
                    {session.email}
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/70 px-4 py-3 text-xs font-medium text-[#0F766E] sm:max-w-xs">
              {panelSubtitle}
            </div>
          </div>
        </section>

        {highlights.length > 0 && (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {highlights.map((item) => {
              const content = (
                <>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-block h-2 w-8 rounded-full bg-[#F59E0B]" />
                    {item.badge && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </>
              );

              if (item.href) {
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="block rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition hover:border-[#0F766E]/40 hover:shadow-md"
                  >
                    {content}
                  </Link>
                );
              }

              return (
                <article
                  key={item.title}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
                >
                  {content}
                </article>
              );
            })}
          </section>
        )}

        {children}
      </main>
    </div>
  );
}
