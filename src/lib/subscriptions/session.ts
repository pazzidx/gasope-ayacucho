import { createClient } from "@/lib/supabase/server";
import { logSupabaseSubscriptionError } from "@/lib/subscriptions/errors";

export async function getSubscriptionSession() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email_confirmed_at) return null;

  const { data: profile, error, status } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    logSupabaseSubscriptionError("getSubscriptionSession.profile", error, status);
  }

  return {
    userId: user.id,
    role: profile?.role ?? null,
    fullName: profile?.full_name?.trim() || user.email || "Usuario",
  };
}
