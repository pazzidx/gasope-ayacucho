import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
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

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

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
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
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
    if (nextParam) {
      errorUrl.searchParams.set("next", nextParam);
    }
    return buildRedirectResponse(
      request,
      `${errorUrl.pathname}${errorUrl.search}`
    );
  }

  const supabase = await createClient();
  let verifiedUser = null;

  if (tokenHash && typeParam && VALID_EMAIL_OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam as EmailOtpType,
    });

    if (error || !data.user) {
      const errorUrl = new URL(errorRoute, request.nextUrl.origin);
      errorUrl.searchParams.set("error", "missing_code");
      if (nextParam) errorUrl.searchParams.set("next", nextParam);
      return buildRedirectResponse(
        request,
        `${errorUrl.pathname}${errorUrl.search}`
      );
    }
    verifiedUser = data.user;
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error || !data.user) {
      const errorUrl = new URL(errorRoute, request.nextUrl.origin);
      errorUrl.searchParams.set("error", "oauth_error");
      if (nextParam) errorUrl.searchParams.set("next", nextParam);
      return buildRedirectResponse(
        request,
        `${errorUrl.pathname}${errorUrl.search}`
      );
    }
    verifiedUser = data.user;
  } else {
    const errorUrl = new URL(errorRoute, request.nextUrl.origin);
    errorUrl.searchParams.set("error", "missing_code");
    if (nextParam) errorUrl.searchParams.set("next", nextParam);
    return buildRedirectResponse(
      request,
      `${errorUrl.pathname}${errorUrl.search}`
    );
  }

  if (!verifiedUser.email_confirmed_at) {
    const pendingUrl = new URL("/login", request.nextUrl.origin);
    pendingUrl.searchParams.set("verify", "pending");
    if (verifiedUser.email) {
      pendingUrl.searchParams.set("email", verifiedUser.email);
    }
    if (nextParam) {
      pendingUrl.searchParams.set("next", nextParam);
    }
    return buildRedirectResponse(
      request,
      `${pendingUrl.pathname}${pendingUrl.search}`
    );
  }

  const profile = await syncUserProfile(supabase, verifiedUser, {
    preferredRole: roleParam,
    isRegistrationFlow: sourceParam === "register",
  });

  const effectiveRole =
    profile?.role ??
    sanitizeRegisterableRole(
      roleParam ??
        (verifiedUser.user_metadata as Record<string, unknown> | undefined)?.role
    );

  const destination = nextParam ?? getRedirectPathByRole(effectiveRole);
  return buildRedirectResponse(request, destination);
}
