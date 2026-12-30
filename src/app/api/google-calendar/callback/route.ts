import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { exchangeGoogleCode, encryptGoogleToken } from "@/lib/google-calendar";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const savedState = cookieStore.get("planner_google_calendar_state")?.value;
  cookieStore.delete("planner_google_calendar_state");
  if (!code || !state || !savedState || state !== savedState) return NextResponse.redirect(new URL("/settings/integrations?error=oauth_state", request.url));
  try {
    const supabase = await createClient();
    const user = (await supabase.auth.getUser()).data.user;
    if (!user) return NextResponse.redirect(new URL("/login", request.url));
    let tokens;
    try {
      tokens = await exchangeGoogleCode(code);
    } catch (error) {
      console.error("Google Calendar token exchange failed", error);
      return NextResponse.redirect(new URL("/settings/integrations?error=oauth_tokens", request.url));
    }
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" });
    if (!profileResponse.ok) {
      console.error("Google Calendar profile request failed", profileResponse.status);
      return NextResponse.redirect(new URL("/settings/integrations?error=oauth_profile", request.url));
    }
    const profile = (await profileResponse.json()) as { email?: string };
    const googleEmail = profile.email;
    if (!googleEmail) throw new Error("Google no devolvió el correo de la cuenta.");
    const { error } = await supabase.from("google_calendar_connections").upsert({ user_id: user.id, google_email: googleEmail, access_token_encrypted: encryptGoogleToken(tokens.access_token), refresh_token_encrypted: encryptGoogleToken(tokens.refresh_token), access_token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(), last_sync_error: null });
    if (error) {
      console.error("Google Calendar connection upsert failed", error);
      return NextResponse.redirect(new URL("/settings/integrations?error=oauth_database", request.url));
    }
    return NextResponse.redirect(new URL("/settings/integrations?connected=1", request.url));
  } catch (error) {
    console.error("Google Calendar OAuth callback failed", error);
    return NextResponse.redirect(new URL("/settings/integrations?error=oauth_failed", request.url));
  }
}
