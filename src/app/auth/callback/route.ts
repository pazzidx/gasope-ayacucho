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
} from "@/lib/auth/roles";

function buildRedirectResponse(
  request: NextRequest,
  destinationPath: string
): NextResponse {
  const response = NextResponse.redirect(new URL(destinationPath, request.nextUrl.origin));
  response.cookies.delete(PENDING_OAUTH_ROLE_COOKIE);
  response.cookies.delete(PENDING_OAUTH_SOURCE_COOKIE);
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const tokenType = searchParams.get("type");
  const oauthError = searchParams.get("error");
  const oauthDescription = searchParams.get("error_description");

  const cookieRole = request.cookies.get(PENDING_OAUTH_ROLE_COOKIE)?.value;
  const cookieSource = request.cookies.get(PENDING_OAUTH_SOURCE_COOKIE)?.value;

  const roleParam = searchParams.get("role") ?? cookieRole ?? null;
  const sourceParam = searchParams.get("source") ?? cookieSource ?? "login";
  const errorRoute = sourceParam === "register" ? "/register" : "/login";
  const nextParam = getSafeNextPath(searchParams.get("next"));
  function callbackError(error: string, description?: string | null) {
    const params = new URLSearchParams({ error });
    if (nextParam) params.set("next", nextParam);
    if (description) params.set("error_description", description);
    return buildRedirectResponse(request, `${errorRoute}?${params}`);
  }

  if (oauthError) {
    const errorCode =
      oauthError === "access_denied" ? "oauth_cancelled" : "oauth_error";
    return callbackError(errorCode, oauthDescription);
  }

  if (!code && !(tokenHash && (tokenType === "email" || tokenType === "signup"))) return callbackError("missing_code");

  const supabase = await createClient();
  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: tokenType === "signup" ? "signup" : "email" });

  if (error || !data.user) {
    return callbackError("oauth_error");
  }

  const profile = await syncUserProfile(supabase, data.user, {
    preferredRole: roleParam,
    isRegistrationFlow: sourceParam === "register",
  });

  const effectiveRole = profile?.role ?? "CONDUCTOR";

  const destination = nextParam ?? getRedirectPathByRole(effectiveRole);
  return buildRedirectResponse(request, destination);
}
