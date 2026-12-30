import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { buildGoogleCalendarAuthorizationUrl } from "@/lib/google-calendar";

export async function GET(request: Request) {
  await connection();
  try {
    const state = randomBytes(32).toString("base64url");
    const cookieStore = await cookies();
    cookieStore.set("planner_google_calendar_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(request.url).protocol === "https:",
      maxAge: 600,
      path: "/",
    });
    return NextResponse.redirect(buildGoogleCalendarAuthorizationUrl(state));
  } catch (error) {
    console.error("Google Calendar OAuth configuration error", error);
    return NextResponse.redirect(new URL("/settings/integrations?error=oauth_config", request.url));
  }
}
