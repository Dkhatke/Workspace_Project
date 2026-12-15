-- Migration 2: Helper functions, RLS policies, and Storage bucket/policies

create or replace function public.safe_uuid(t text) returns uuid
language plpgsql immutable as $$
begin
  return t::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.is_workspace_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_workspace_admin(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
  );
$$;

create or replace function public.shares_workspace(other_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select auth.uid()) = other_user_id
    or exists (
      select 1
      from public.workspace_members m1
      join public.workspace_members m2 on m1.workspace_id = m2.workspace_id
      where m1.user_id = (select auth.uid())
        and m2.user_id = other_user_id
    );
$$;

-- Keep-alive RPC executable by anon and authenticated
create or replace function public.ping() returns timestamptz
language sql stable security definer set search_path = public as $$
  select now();
$$;

grant execute on function public.ping() to anon, authenticated;

-- Enable RLS on EVERY table
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_settings enable row level security;
alter table public.task_groups enable row level security;
alter table public.tasks enable row level security;
alter table public.task_attachments enable row level security;
alter table public.storage_delete_queue enable row level security;

-- storage_delete_queue: intentionally ZERO policies (no client access)

-- profiles policies
create policy "profiles_select_shared_workspace"
  on public.profiles for select to authenticated
  using (public.shares_workspace(id));

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- workspaces policies (members can read; admins can rename)
create policy "workspaces_select_member"
  on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

create policy "workspaces_update_admin"
  on public.workspaces for update to authenticated
  using (public.is_workspace_admin(id))
  with check (public.is_workspace_admin(id));

-- workspace_members policies (members read; direct client writes denied - managed via Edge Functions)
create policy "workspace_members_select_member"
  on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- workspace_settings policies (members read; admins update)
create policy "workspace_settings_select_member"
  on public.workspace_settings for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "workspace_settings_update_admin"
  on public.workspace_settings for update to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

-- task_groups policies (workspace members CRUD)
create policy "task_groups_select_member"
  on public.task_groups for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "task_groups_insert_member"
  on public.task_groups for insert to authenticated
  with check (public.is_workspace_member(workspace_id));

create policy "task_groups_update_member"
  on public.task_groups for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "task_groups_delete_member"
  on public.task_groups for delete to authenticated
  using (public.is_workspace_member(workspace_id));

-- tasks policies (workspace members CRUD)
create policy "tasks_select_member"
  on public.tasks for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "tasks_insert_member"
  on public.tasks for insert to authenticated
  with check (public.is_workspace_member(workspace_id));

create policy "tasks_update_member"
  on public.tasks for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "tasks_delete_member"
  on public.tasks for delete to authenticated
  using (public.is_workspace_member(workspace_id));

-- task_attachments policies (workspace members CRUD)
create policy "task_attachments_select_member"
  on public.task_attachments for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "task_attachments_insert_member"
  on public.task_attachments for insert to authenticated
  with check (public.is_workspace_member(workspace_id));

create policy "task_attachments_update_member"
  on public.task_attachments for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "task_attachments_delete_member"
  on public.task_attachments for delete to authenticated
  using (public.is_workspace_member(workspace_id));

-- Private bucket, server-side enforced limits (5 MB after client compression, JPEG/PNG only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-attachments', 'task-attachments', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png'];

-- Storage object policies
-- Path convention: {workspace_id}/{task_id}/{attachment_id}.{ext} (+ _thumb variant)
-- Avatars:         {workspace_id}/_avatars/{user_id}.jpg
create policy "members read files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'task-attachments'
    and public.is_workspace_member(public.safe_uuid((storage.foldername(name))[1]))
  );

create policy "members upload files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-attachments'
    and public.is_workspace_member(public.safe_uuid((storage.foldername(name))[1]))
  );

create policy "members update files"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'task-attachments'
    and public.is_workspace_member(public.safe_uuid((storage.foldername(name))[1]))
  )
  with check (
    bucket_id = 'task-attachments'
    and public.is_workspace_member(public.safe_uuid((storage.foldername(name))[1]))
  );

create policy "members delete files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'task-attachments'
    and public.is_workspace_member(public.safe_uuid((storage.foldername(name))[1]))
  );
