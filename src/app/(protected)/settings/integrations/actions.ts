"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function disconnectGoogleCalendar() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("task_google_calendar_events").delete().eq("user_id", user.id);
  await supabase.from("google_calendar_connections").delete().eq("user_id", user.id);
  revalidatePath("/settings/integrations");
}
