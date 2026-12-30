import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

const calendarScope = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta configurar ${name}.`);
  return value;
}

function siteUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const normalizedUrl = configuredUrl.match(/^https?:\/\//i)
    ? configuredUrl
    : `https://${configuredUrl}`;

  try {
    return new URL(normalizedUrl).origin;
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL no es una URL válida.");
  }
}

export function googleCalendarRedirectUri() {
  return `${siteUrl()}/api/google-calendar/callback`;
}

function encryptionKey() {
  const key = Buffer.from(requiredEnv("GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY debe decodificar a 32 bytes.");
  return key;
}

export function encryptGoogleToken(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptGoogleToken(value: string) {
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) throw new Error("Token de Google inválido.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
}

export function buildGoogleCalendarAuthorizationUrl(state: string) {
  const params = new URLSearchParams({
    client_id: requiredEnv("GOOGLE_CALENDAR_CLIENT_ID"),
    redirect_uri: googleCalendarRedirectUri(),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: calendarScope,
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: requiredEnv("GOOGLE_CALENDAR_CLIENT_ID"), client_secret: requiredEnv("GOOGLE_CALENDAR_CLIENT_SECRET"), redirect_uri: googleCalendarRedirectUri(), grant_type: "authorization_code" }),
    cache: "no-store",
  });
  const data = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !data.access_token || !data.refresh_token || !data.expires_in) throw new Error(data.error ?? "Google no devolvió una autorización válida.");
  return { access_token: data.access_token, refresh_token: data.refresh_token, expires_in: data.expires_in };
}

async function refreshAccessToken(refreshToken: string): Promise<{ access_token: string; expires_in: number }> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: requiredEnv("GOOGLE_CALENDAR_CLIENT_ID"), client_secret: requiredEnv("GOOGLE_CALENDAR_CLIENT_SECRET"), refresh_token: refreshToken, grant_type: "refresh_token" }),
    cache: "no-store",
  });
  const data = (await response.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !data.access_token || !data.expires_in) throw new Error(data.error ?? "No se pudo renovar la autorización de Google.");
  return { access_token: data.access_token, expires_in: data.expires_in };
}

async function getAccessToken(connection: { access_token_encrypted: string; refresh_token_encrypted: string; access_token_expires_at: string }, userId: string) {
  if (new Date(connection.access_token_expires_at).getTime() - Date.now() > 60_000) return decryptGoogleToken(connection.access_token_encrypted);
  const refreshed = await refreshAccessToken(decryptGoogleToken(connection.refresh_token_encrypted));
  const supabase = await createClient();
  await supabase.from("google_calendar_connections").update({ access_token_encrypted: encryptGoogleToken(refreshed.access_token), access_token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(), last_sync_error: null }).eq("user_id", userId);
  return refreshed.access_token;
}

async function calendarRequest<T>(accessToken: string, url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", ...init?.headers }, cache: "no-store" });
  if (!response.ok) throw new Error(`Google Calendar respondió ${response.status}.`);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function taskEvent(task: { title: string; description: string | null; due_at: string }) {
  const dueDate = task.due_at.slice(0, 10);
  const nextDate = new Date(`${dueDate}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return { summary: `Planner: ${task.title}`, description: task.description ?? "Tarea creada en Planner.", start: { date: dueDate }, end: { date: nextDate.toISOString().slice(0, 10) } };
}

export async function syncPersonalTaskToGoogleCalendar(taskId: string, userId: string) {
  const supabase = await createClient();
  const { data: connection } = await supabase.from("google_calendar_connections").select("*").eq("user_id", userId).maybeSingle();
  if (!connection) return;
  const { data: account } = await supabase.from("personal_accounts").select("id").eq("user_id", userId).maybeSingle();
  if (!account) return;
  const { data: task } = await supabase.from("tasks").select("id, title, description, due_at").eq("id", taskId).eq("personal_account_id", account.id).maybeSingle();
  if (!task) return;
  try {
    const { data: existing } = await supabase.from("task_google_calendar_events").select("google_event_id, calendar_id").eq("task_id", taskId).maybeSingle();
    const accessToken = await getAccessToken(connection, userId);
    if (!task.due_at) {
      if (existing) {
        await calendarRequest(accessToken, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(existing.calendar_id ?? "")}/events/${encodeURIComponent(existing.google_event_id ?? "")}`, { method: "DELETE" });
        await supabase.from("task_google_calendar_events").delete().eq("task_id", taskId);
      }
      return;
    }
    const event = taskEvent(task);
    if (existing) {
      await calendarRequest(accessToken, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(existing.calendar_id ?? "")}/events/${encodeURIComponent(existing.google_event_id ?? "")}`, { method: "PATCH", body: JSON.stringify(event) });
      await supabase.from("task_google_calendar_events").update({ last_synced_at: new Date().toISOString(), last_sync_error: null }).eq("task_id", taskId);
    } else {
      const created = await calendarRequest<{ id: string }>(accessToken, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(connection.calendar_id)}/events`, { method: "POST", body: JSON.stringify(event) });
      await supabase.from("task_google_calendar_events").insert({ task_id: taskId, user_id: userId, calendar_id: connection.calendar_id, google_event_id: created.id });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido de sincronización.";
    await supabase.from("task_google_calendar_events").update({ last_sync_error: message }).eq("task_id", taskId);
    await supabase.from("google_calendar_connections").update({ last_sync_error: message }).eq("user_id", userId);
  }
}
