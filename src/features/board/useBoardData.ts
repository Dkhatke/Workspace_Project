import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  createGroup,
  createTask,
  deleteGroup,
  deleteTasks,
  fetchGroups,
  fetchStorageUsageBytes,
  fetchTasks,
  fetchWorkspaceAttachments,
  fetchWorkspaceMembers,
  moveTasksToGroup,
  updateGroup,
  updateTask,
} from '@/lib/api';
import { subscribeWorkspaceRealtime } from '@/lib/realtime';
import type {
  CreateTaskInput,
  Task,
  TaskFilterState,
  TaskGroup,
  TaskSortState,
  UpdateTaskInput,
} from '@/types/board';

export function useWorkspaceRealtime(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!workspaceId) return;
    return subscribeWorkspaceRealtime(workspaceId, queryClient);
  }, [workspaceId, queryClient]);
}

export function useGroupsQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['groups', workspaceId],
    queryFn: () => fetchGroups(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useTasksQuery(
  workspaceId: string | undefined,
  filters: TaskFilterState,
  sort: TaskSortState,
) {
  return useQuery({
    queryKey: ['tasks', workspaceId, filters, sort],
    queryFn: () => fetchTasks(workspaceId!, filters, sort),
    enabled: Boolean(workspaceId),
  });
}

export function useAttachmentsQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['attachments', workspaceId],
    queryFn: () => fetchWorkspaceAttachments(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useMembersQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['members', workspaceId],
    queryFn: () => fetchWorkspaceMembers(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useStorageUsageQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['storage-usage', workspaceId],
    queryFn: () => fetchStorageUsageBytes(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useTaskMutations(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  const createTaskMutation = useMutation({
    mutationFn: (input: CreateTaskInput) => createTask(input),
    onMutate: async (input) => {
      if (!workspaceId) return;
      await queryClient.cancelQueries({ queryKey: ['tasks', workspaceId] });
      const prevSnapshots = queryClient.getQueriesData<Task[]>({
        queryKey: ['tasks', workspaceId],
      });
      const optimisticTask: Task = {
        id: `temp-${crypto.randomUUID()}`,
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
        created_at: new Date().toISOString(),
        created_by: null,
        updated_at: new Date().toISOString(),
        updated_by: null,
      };

      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => (old ? [...old, optimisticTask] : [optimisticTask]),
      );

      return { prevSnapshots, tempId: optimisticTask.id };
    },
    onSuccess: (created, _vars, ctx) => {
      if (!workspaceId) return;
      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => {
          if (!old) return [created];
          const withoutTemp = old.filter(
            (t) => t.id !== ctx?.tempId && t.id !== created.id,
          );
          return [...withoutTemp, created];
        },
      );
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevSnapshots) {
        for (const [key, data] of ctx.prevSnapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      toast.error(err instanceof Error ? err.message : 'Failed to create task');
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: UpdateTaskInput }) =>
      updateTask(taskId, patch),
    onMutate: async ({ taskId, patch }) => {
      if (!workspaceId) return;
      await queryClient.cancelQueries({ queryKey: ['tasks', workspaceId] });
      const prevSnapshots = queryClient.getQueriesData<Task[]>({
        queryKey: ['tasks', workspaceId],
      });

      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) =>
          old
            ? old.map((t) =>
                t.id === taskId
                  ? { ...t, ...patch, updated_at: new Date().toISOString() }
                  : t,
              )
            : old,
      );

      return { prevSnapshots };
    },
    onSuccess: (updated) => {
      if (!workspaceId) return;
      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => (old ? old.map((t) => (t.id === updated.id ? updated : t)) : old),
      );
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevSnapshots) {
        for (const [key, data] of ctx.prevSnapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      toast.error(err instanceof Error ? err.message : 'Failed to update task');
    },
  });

  const deleteTasksMutation = useMutation({
    mutationFn: (taskIds: string[]) => deleteTasks(taskIds),
    onMutate: async (taskIds) => {
      if (!workspaceId) return;
      await queryClient.cancelQueries({ queryKey: ['tasks', workspaceId] });
      const prevSnapshots = queryClient.getQueriesData<Task[]>({
        queryKey: ['tasks', workspaceId],
      });
      const idSet = new Set(taskIds);
      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => (old ? old.filter((t) => !idSet.has(t.id)) : old),
      );
      return { prevSnapshots };
    },
    onSuccess: () => {
      if (workspaceId) {
        queryClient.invalidateQueries({ queryKey: ['attachments', workspaceId] });
        queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
      }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevSnapshots) {
        for (const [key, data] of ctx.prevSnapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      toast.error(err instanceof Error ? err.message : 'Failed to delete task(s)');
    },
  });

  const moveTasksMutation = useMutation({
    mutationFn: ({ taskIds, groupId }: { taskIds: string[]; groupId: string }) =>
      moveTasksToGroup(taskIds, groupId),
    onSuccess: (updatedRows) => {
      if (!workspaceId) return;
      const map = new Map(updatedRows.map((r) => [r.id, r]));
      queryClient.setQueriesData<Task[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => (old ? old.map((t) => map.get(t.id) ?? t) : old),
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to move task(s)');
    },
  });

  return {
    createTask: createTaskMutation,
    updateTask: updateTaskMutation,
    deleteTasks: deleteTasksMutation,
    moveTasks: moveTasksMutation,
  };
}

export function useGroupMutations(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  const createGroupMutation = useMutation({
    mutationFn: createGroup,
    onSuccess: (created) => {
      if (!workspaceId) return;
      queryClient.setQueryData<TaskGroup[]>(['groups', workspaceId], (old) => {
        if (!old) return [created];
        if (old.some((g) => g.id === created.id)) return old;
        return [...old, created].sort((a, b) => a.position - b.position);
      });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create group');
    },
  });

  const updateGroupMutation = useMutation({
    mutationFn: ({
      groupId,
      patch,
    }: {
      groupId: string;
      patch: Partial<Pick<TaskGroup, 'name' | 'color' | 'position'>>;
    }) => updateGroup(groupId, patch),
    onMutate: async ({ groupId, patch }) => {
      if (!workspaceId) return;
      await queryClient.cancelQueries({ queryKey: ['groups', workspaceId] });
      const prev = queryClient.getQueryData<TaskGroup[]>(['groups', workspaceId]);
      queryClient.setQueryData<TaskGroup[]>(['groups', workspaceId], (old) =>
        old
          ? old
              .map((g) => (g.id === groupId ? { ...g, ...patch } : g))
              .sort((a, b) => a.position - b.position)
          : old,
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev && workspaceId) {
        queryClient.setQueryData(['groups', workspaceId], ctx.prev);
      }
      toast.error(err instanceof Error ? err.message : 'Failed to update group');
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (groupId: string) => deleteGroup(groupId),
    onSuccess: (_res, groupId) => {
      if (!workspaceId) return;
      queryClient.setQueryData<TaskGroup[]>(['groups', workspaceId], (old) =>
        old ? old.filter((g) => g.id !== groupId) : old,
      );
      queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['attachments', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to delete group');
    },
  });

  return {
    createGroup: createGroupMutation,
    updateGroup: updateGroupMutation,
    deleteGroup: deleteGroupMutation,
  };
}
