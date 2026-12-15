import { supabase } from '@/lib/supabase';
import type { TaskGroup } from '@/types/board';

export async function fetchGroups(workspaceId: string): Promise<TaskGroup[]> {
  const { data, error } = await supabase
    .from('task_groups')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('position', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createGroup(input: {
  workspace_id: string;
  name: string;
  color: string;
  position: number;
}): Promise<TaskGroup> {
  const { data, error } = await supabase
    .from('task_groups')
    .insert(input)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateGroup(
  groupId: string,
  patch: Partial<Pick<TaskGroup, 'name' | 'color' | 'position'>>,
): Promise<TaskGroup> {
  const { data, error } = await supabase
    .from('task_groups')
    .update(patch)
    .eq('id', groupId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteGroup(groupId: string): Promise<void> {
  const { error } = await supabase.from('task_groups').delete().eq('id', groupId);
  if (error) throw new Error(error.message);
}
