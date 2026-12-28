create table public.google_calendar_connections (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  google_email text not null,
  calendar_id text not null default 'primary',
  access_token_encrypted text not null,
  refresh_token_encrypted text not null,
  access_token_expires_at timestamptz not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sync_error text
);

create table public.task_google_calendar_events (
  task_id uuid primary key references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  calendar_id text not null,
  google_event_id text not null,
  last_synced_at timestamptz not null default now(),
  last_sync_error text,
  unique (user_id, calendar_id, google_event_id)
);

alter table public.google_calendar_connections enable row level security;
alter table public.task_google_calendar_events enable row level security;

create policy google_calendar_connections_owner on public.google_calendar_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy task_google_calendar_events_owner on public.task_google_calendar_events
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create trigger google_calendar_connections_updated_at
before update on public.google_calendar_connections
for each row execute function public.set_updated_at();
