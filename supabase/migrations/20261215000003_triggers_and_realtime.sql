-- Migration 3: Triggers (profile creation, task timestamps, attachment expiry, delete queue) and Realtime

-- 1. Auto-create profile when auth.users row is inserted
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_display_name text;
  v_must_change boolean;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Team Member'
  );
  v_must_change := coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, true);

  insert into public.profiles (id, display_name, email, must_change_password)
  values (new.id, v_display_name, new.email, v_must_change)
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Prevent clients from altering id or email on profiles
create or replace function public.guard_profile_immutable_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Cannot modify profile id';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Cannot modify profile email';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_immutable on public.profiles;
create trigger trg_guard_profile_immutable
  before update on public.profiles
  for each row execute function public.guard_profile_immutable_columns();

-- 3. tasks BEFORE INSERT/UPDATE: DB-enforced updated_at, updated_by, created_by
create or replace function public.tasks_set_audit_fields() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid;
begin
  v_actor := auth.uid();
  new.updated_at := now();

  if v_actor is not null then
    new.updated_by := v_actor;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    if v_actor is not null then
      new.created_by := v_actor;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_tasks_audit on public.tasks;
create trigger trg_tasks_audit
  before insert or update on public.tasks
  for each row execute function public.tasks_set_audit_fields();

-- 4. task_attachments BEFORE INSERT: set uploaded_at and expires_at from workspace_settings
create or replace function public.task_attachments_set_expiry() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_retention_days int;
begin
  select coalesce(ws.retention_days, 90)
    into v_retention_days
  from public.workspace_settings ws
  where ws.workspace_id = new.workspace_id;

  if v_retention_days is null then
    v_retention_days := 90;
  end if;

  new.uploaded_at := now();
  new.expires_at := now() + (v_retention_days * interval '1 day');

  if auth.uid() is not null then
    new.uploaded_by := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_task_attachments_before_insert on public.task_attachments;
create trigger trg_task_attachments_before_insert
  before insert on public.task_attachments
  for each row execute function public.task_attachments_set_expiry();

-- 5. task_attachments AFTER INSERT/UPDATE/DELETE: bump parent task updated_at/updated_by
create or replace function public.bump_task_on_attachment_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_task_id uuid;
  v_actor uuid;
begin
  v_actor := auth.uid();

  if tg_op = 'INSERT' then
    v_task_id := new.task_id;
    v_actor := coalesce(v_actor, new.uploaded_by);
  elsif tg_op = 'UPDATE' then
    -- Only bump when transitioning to ready (do not bump when janitor marks expired)
    if new.state = 'ready' and old.state is distinct from 'ready' then
      v_task_id := new.task_id;
      v_actor := coalesce(v_actor, new.uploaded_by);
    else
      return null;
    end if;
  elsif tg_op = 'DELETE' then
    v_task_id := old.task_id;
  end if;

  if v_task_id is not null then
    update public.tasks
       set updated_at = now(),
           updated_by = coalesce(v_actor, updated_by)
     where id = v_task_id;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_task_attachments_bump_task on public.task_attachments;
create trigger trg_task_attachments_bump_task
  after insert or update or delete on public.task_attachments
  for each row execute function public.bump_task_on_attachment_change();

-- 6. task_attachments AFTER DELETE: enqueue storage_path and thumb_path for deletion
create or replace function public.enqueue_attachment_storage_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.storage_path is not null and length(trim(old.storage_path)) > 0 then
    insert into public.storage_delete_queue (path)
    values (old.storage_path)
    on conflict (path) do nothing;
  end if;

  if old.thumb_path is not null and length(trim(old.thumb_path)) > 0 then
    insert into public.storage_delete_queue (path)
    values (old.thumb_path)
    on conflict (path) do nothing;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_task_attachments_enqueue_delete on public.task_attachments;
create trigger trg_task_attachments_enqueue_delete
  after delete on public.task_attachments
  for each row execute function public.enqueue_attachment_storage_delete();

-- 7. Realtime publication & replica identity
alter table public.tasks replica identity full;
alter table public.task_groups replica identity full;
alter table public.task_attachments replica identity full;
alter table public.workspace_members replica identity full;

do $$ begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.task_groups;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.task_attachments;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.workspace_members;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;
