import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";
import {
  buildAccessDeniedUrl,
  buildLoginRedirectUrl,
  matchProtectedRoute,
} from "@/lib/auth/rbac";
import { sanitizeRegisterableRole } from "@/lib/auth/roles";
import type { Database, UserRole } from "@/types/database";

function createRedirectWithCookies(
  request: NextRequest,
  destinationPath: string,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(
    new URL(destinationPath, request.nextUrl.origin)
  );

  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }

  return redirectResponse;
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getSupabaseEnv();

  const supabase = createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });

          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        },
      },
    }
  );

  // Refresca la sesión automáticamente validando el token con Supabase Auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const routePolicy = matchProtectedRoute(pathname);

  if (!routePolicy) {
    return supabaseResponse;
  }

  // CA 2: Usuario sin sesión en ruta privada es redirigido a /login
  if (!user) {
    const requestedPath = `${pathname}${search}`;
    return createRedirectWithCookies(
      request,
      buildLoginRedirectUrl(requestedPath),
      supabaseResponse
    );
  }

  // Bloqueo obligatorio mientras el correo no haya sido confirmado
  if (!user.email_confirmed_at) {
    const requestedPath = `${pathname}${search}`;
    const verifyParams = new URLSearchParams({
      verify: "pending",
      next: requestedPath,
    });
    if (user.email) {
      verifyParams.set("email", user.email);
    }
    return createRedirectWithCookies(
      request,
      `/login?${verifyParams.toString()}`,
      supabaseResponse
    );
  }

  // CA 1: Consulta el role del usuario autenticado en public.profiles
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const metadataRole = (user.user_metadata as Record<string, unknown> | undefined)
    ?.role;
  const effectiveRole: UserRole =
    profile?.role ?? sanitizeRegisterableRole(metadataRole);

  // CA 3 y CA 5: Si el rol no está autorizado para esta ruta, redirige a acceso denegado
  if (!routePolicy.allowedRoles.includes(effectiveRole)) {
    return createRedirectWithCookies(
      request,
      buildAccessDeniedUrl(pathname),
      supabaseResponse
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
