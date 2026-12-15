import { endOfWeek, format, startOfWeek } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { todayIsoDate } from '@/lib/dates';
import type {
  CreateTaskInput,
  Task,
  TaskFilterState,
  TaskSortState,
  UpdateTaskInput,
} from '@/types/board';

export async function fetchTasks(
  workspaceId: string,
  filters: TaskFilterState,
  sort: TaskSortState,
): Promise<Task[]> {
  let query = supabase
    .from('tasks')
    .select('*')
    .eq('workspace_id', workspaceId);

  const search = filters.search.trim();
  if (search) {
    query = query.ilike('title', `%${search}%`);
  }

  if (filters.ownerIds.length > 0) {
    const includeUnassigned = filters.ownerIds.includes('unassigned');
    const concreteIds = filters.ownerIds.filter((id) => id !== 'unassigned');

    if (includeUnassigned && concreteIds.length > 0) {
      query = query.or(
        `owner_id.is.null,owner_id.in.(${concreteIds.join(',')})`,
      );
    } else if (includeUnassigned) {
      query = query.is('owner_id', null);
    } else {
      query = query.in('owner_id', concreteIds);
    }
  }

  if (filters.statuses.length > 0) {
    query = query.in('status', filters.statuses);
  }

  const today = todayIsoDate();
  if (filters.duePreset === 'overdue') {
    query = query.lt('due_date', today).neq('status', 'done');
  } else if (filters.duePreset === 'today') {
    query = query.eq('due_date', today);
  } else if (filters.duePreset === 'this_week') {
    const now = new Date();
    const weekStart = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const weekEnd = format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    query = query.gte('due_date', weekStart).lte('due_date', weekEnd);
  } else if (filters.duePreset === 'no_date') {
    query = query.is('due_date', null);
  } else if (filters.duePreset === 'custom') {
    if (filters.dueFrom) {
      query = query.gte('due_date', filters.dueFrom);
    }
    if (filters.dueTo) {
      query = query.lte('due_date', filters.dueTo);
    }
  }

  query = query.order(sort.field, {
    ascending: sort.direction === 'asc',
    nullsFirst: false,
  });

  if (sort.field !== 'position') {
    query = query.order('position', { ascending: true });
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      workspace_id: input.workspace_id,
      group_id: input.group_id,
      title: input.title.trim(),
      owner_id: input.owner_id ?? null,
      status: input.status ?? 'todo',
      priority: input.priority ?? null,
      due_date: input.due_date ?? null,
      notes: input.notes ?? '',
      timeline_start: input.timeline_start ?? null,
      timeline_end: input.timeline_end ?? null,
      position: input.position ?? Date.now(),
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateTask(
  taskId: string,
  patch: UpdateTaskInput,
): Promise<Task> {
  const cleanPatch = { ...patch };
  if (typeof cleanPatch.title === 'string') {
    cleanPatch.title = cleanPatch.title.trim();
  }

  const { data, error } = await supabase
    .from('tasks')
    .update(cleanPatch)
    .eq('id', taskId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteTasks(taskIds: string[]): Promise<void> {
  if (taskIds.length === 0) return;
  const { error } = await supabase.from('tasks').delete().in('id', taskIds);
  if (error) throw new Error(error.message);
}

export async function moveTasksToGroup(
  taskIds: string[],
  groupId: string,
): Promise<Task[]> {
  if (taskIds.length === 0) return [];
  const { data, error } = await supabase
    .from('tasks')
    .update({ group_id: groupId })
    .in('id', taskIds)
    .select('*');
  if (error) throw new Error(error.message);
  return data ?? [];
}
