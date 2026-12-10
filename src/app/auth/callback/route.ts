import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { syncUserProfile } from "@/lib/auth/profile";
import {
  PENDING_OAUTH_ROLE_COOKIE,
  PENDING_OAUTH_SOURCE_COOKIE,
} from "@/lib/auth/oauth-cookies";
import {
  getRedirectPathByRole,
  getSafeNextPath,
  sanitizeRegisterableRole,
} from "@/lib/auth/roles";

function buildRedirectResponse(
  request: NextRequest,
  destinationPath: string
): NextResponse {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";

  const targetUrl =
    !isLocalEnv && forwardedHost
      ? `https://${forwardedHost}${destinationPath}`
      : new URL(destinationPath, request.nextUrl.origin);

  const response = NextResponse.redirect(targetUrl);
  response.cookies.delete(PENDING_OAUTH_ROLE_COOKIE);
  response.cookies.delete(PENDING_OAUTH_SOURCE_COOKIE);
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthDescription = searchParams.get("error_description");

  const cookieRole = request.cookies.get(PENDING_OAUTH_ROLE_COOKIE)?.value;
  const cookieSource = request.cookies.get(PENDING_OAUTH_SOURCE_COOKIE)?.value;

  const roleParam = searchParams.get("role") ?? cookieRole ?? null;
  const sourceParam = searchParams.get("source") ?? cookieSource ?? "login";
  const errorRoute = sourceParam === "register" ? "/register" : "/login";
  const nextParam = getSafeNextPath(searchParams.get("next"));

  if (oauthError) {
    const errorCode =
      oauthError === "access_denied" ? "oauth_cancelled" : "oauth_error";
    const errorUrl = new URL(errorRoute, request.nextUrl.origin);
    errorUrl.searchParams.set("error", errorCode);
    if (oauthDescription) {
      errorUrl.searchParams.set("error_description", oauthDescription);
    }
    return buildRedirectResponse(
      request,
      `${errorUrl.pathname}${errorUrl.search}`
    );
  }

  if (!code) {
    return buildRedirectResponse(request, `${errorRoute}?error=missing_code`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return buildRedirectResponse(request, `${errorRoute}?error=oauth_error`);
  }

  const profile = await syncUserProfile(supabase, data.user, {
    preferredRole: roleParam,
    isRegistrationFlow: sourceParam === "register",
  });

  const effectiveRole =
    profile?.role ??
    sanitizeRegisterableRole(
      roleParam ??
        (data.user.user_metadata as Record<string, unknown> | undefined)?.role
    );

  const destination = nextParam ?? getRedirectPathByRole(effectiveRole);
  return buildRedirectResponse(request, destination);
}
