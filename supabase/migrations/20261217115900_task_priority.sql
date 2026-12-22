alter table public.tasks
  add column priority text not null default 'normal'
  check (priority in ('low', 'normal', 'high'));

create index tasks_workspace_priority_due_idx
  on public.tasks (workspace_id, priority, due_at)
  where workspace_id is not null;

create index tasks_personal_priority_due_idx
  on public.tasks (personal_account_id, priority, due_at)
  where personal_account_id is not null;
