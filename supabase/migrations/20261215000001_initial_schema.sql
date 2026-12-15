-- Migration 1: Initial schema, enums, tables, constraints, and indexes

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- Enums
do $$ begin
  create type public.task_status as enum ('todo', 'working', 'done', 'stuck');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.attachment_state as enum ('pending', 'ready', 'expired');
exception
  when duplicate_object then null;
end $$;

-- Profiles (auto-created via trigger on auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  email text,
  avatar_path text,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);

-- Workspaces
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Workspace Members
create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists idx_workspace_members_user on public.workspace_members(user_id);

-- Workspace Settings
create table if not exists public.workspace_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  retention_days int not null default 90 check (retention_days between 1 and 365),
  storage_quota_bytes bigint not null default 1073741824 check (storage_quota_bytes > 0),
  chat_link text,
  board_name text not null default 'Main Board',
  discord_notifications_enabled boolean not null default false
);

-- Task Groups
create table if not exists public.task_groups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  color text not null default '#579BFC',
  position double precision not null default 1000,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create index if not exists idx_task_groups_workspace_pos on public.task_groups(workspace_id, position);

-- Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  group_id uuid not null,
  title text not null,
  owner_id uuid references public.profiles(id) on delete set null,
  status public.task_status not null default 'todo',
  priority public.task_priority,
  due_date date,
  notes text not null default '',
  timeline_start date,
  timeline_end date,
  position double precision not null default 1000,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  constraint tasks_timeline_valid check (
    timeline_end is null or timeline_start is null or timeline_end >= timeline_start
  ),
  unique (id, workspace_id),
  constraint tasks_group_workspace_fk
    foreign key (group_id, workspace_id)
    references public.task_groups(id, workspace_id)
    on delete cascade
);

create index if not exists idx_tasks_workspace_group_pos on public.tasks(workspace_id, group_id, position);
create index if not exists idx_tasks_workspace_owner on public.tasks(workspace_id, owner_id);
create index if not exists idx_tasks_workspace_status on public.tasks(workspace_id, status);
create index if not exists idx_tasks_workspace_due_date on public.tasks(workspace_id, due_date);
create index if not exists idx_tasks_workspace_updated_at on public.tasks(workspace_id, updated_at desc);
create index if not exists idx_tasks_title_trgm on public.tasks using gin (lower(title) gin_trgm_ops);

-- Task Attachments
create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  workspace_id uuid not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  original_filename text not null,
  storage_path text not null unique,
  thumb_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png')),
  file_size bigint not null check (file_size > 0 and file_size <= 5500000),
  state public.attachment_state not null default 'pending',
  uploaded_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  deleted_at timestamptz,
  constraint task_attachments_task_workspace_fk
    foreign key (task_id, workspace_id)
    references public.tasks(id, workspace_id)
    on delete cascade
);

create index if not exists idx_task_attachments_task on public.task_attachments(task_id);
create index if not exists idx_task_attachments_workspace_state on public.task_attachments(workspace_id, state);
create index if not exists idx_task_attachments_active_expiry
  on public.task_attachments(state, expires_at)
  where state in ('pending', 'ready');

-- Storage Delete Queue (service role only)
create table if not exists public.storage_delete_queue (
  id bigserial primary key,
  path text not null unique,
  enqueued_at timestamptz not null default now(),
  attempts int not null default 0
);
