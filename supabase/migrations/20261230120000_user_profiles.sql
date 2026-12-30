alter table public.profiles
  add column if not exists first_name text not null default '',
  add column if not exists last_name text not null default '',
  add column if not exists phone text,
  add column if not exists city text,
  add column if not exists avatar_path text,
  add column if not exists profile_completed boolean not null default false,
  add column if not exists profile_completed_at timestamptz;

-- Existing users already have an established account. Only new users receive
-- the optional profile-completion notice.
update public.profiles
set profile_completed = true,
    profile_completed_at = coalesce(profile_completed_at, created_at)
where profile_completed = false;

revoke update on public.profiles from authenticated;
grant update (display_name, first_name, last_name, phone, city, avatar_path,
  profile_completed, profile_completed_at) on public.profiles to authenticated;

insert into storage.buckets (id, name, public)
values ('profile-avatars', 'profile-avatars', false)
on conflict (id) do nothing;

create policy profile_avatars_select_owner on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy profile_avatars_insert_owner on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy profile_avatars_update_owner on storage.objects
  for update to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy profile_avatars_delete_owner on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
