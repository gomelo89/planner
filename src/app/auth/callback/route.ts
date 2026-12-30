import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  return value === "/set-password" ? value : "/";
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (request.nextUrl.searchParams.get("error")) {
    return NextResponse.redirect(new URL("/login?error=google_oauth", request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=invite", request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/login?error=auth_callback", request.url));
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("profile_completed")
      .eq("id", user.id)
      .maybeSingle();
    if (profile && !profile.profile_completed) {
      return NextResponse.redirect(new URL("/profile/setup", request.url));
    }
  }

  return NextResponse.redirect(new URL(nextPath, request.url));
}
