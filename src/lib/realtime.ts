import type { QueryClient } from '@tanstack/react-query';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type {
  Profile,
  Task,
  TaskAttachment,
  TaskGroup,
  WorkspaceMember,
} from '@/types/board';

function patchTaskCache(
  queryClient: QueryClient,
  workspaceId: string,
  payload: RealtimePostgresChangesPayload<Task>,
) {
  if (payload.eventType === 'INSERT') {
    const inserted = payload.new;
    queryClient.setQueriesData<Task[]>(
      { queryKey: ['tasks', workspaceId] },
      (old) => {
        if (!old) return old;
        if (old.some((t) => t.id === inserted.id)) {
          return old.map((t) => (t.id === inserted.id ? inserted : t));
        }
        return [...old, inserted];
      },
    );
    // In case active filters exclude/include this task, refetch quietly if needed
    queryClient.invalidateQueries({
      queryKey: ['tasks', workspaceId],
      refetchType: 'active',
    });
  } else if (payload.eventType === 'UPDATE') {
    const updated = payload.new;
    queryClient.setQueriesData<Task[]>(
      { queryKey: ['tasks', workspaceId] },
      (old) => {
        if (!old) return old;
        const exists = old.some((t) => t.id === updated.id);
        if (!exists) return old;
        return old.map((t) => {
          if (t.id !== updated.id) return t;
          // Avoid echo flicker if local optimistic/mutation state is already as fresh
          if (t.updated_at && updated.updated_at && t.updated_at > updated.updated_at) {
            return t;
          }
          return updated;
        });
      },
    );
  } else if (payload.eventType === 'DELETE') {
    const deletedId = (payload.old as Partial<Task>)?.id;
    if (!deletedId) return;
    queryClient.setQueriesData<Task[]>(
      { queryKey: ['tasks', workspaceId] },
      (old) => (old ? old.filter((t) => t.id !== deletedId) : old),
    );
  }
}

function patchGroupCache(
  queryClient: QueryClient,
  workspaceId: string,
  payload: RealtimePostgresChangesPayload<TaskGroup>,
) {
  const key = ['groups', workspaceId];
  if (payload.eventType === 'INSERT') {
    const inserted = payload.new;
    queryClient.setQueryData<TaskGroup[]>(key, (old) => {
      if (!old) return [inserted];
      if (old.some((g) => g.id === inserted.id)) {
        return old.map((g) => (g.id === inserted.id ? inserted : g));
      }
      return [...old, inserted].sort((a, b) => a.position - b.position);
    });
  } else if (payload.eventType === 'UPDATE') {
    const updated = payload.new;
    queryClient.setQueryData<TaskGroup[]>(key, (old) => {
      if (!old) return old;
      return old
        .map((g) => (g.id === updated.id ? updated : g))
        .sort((a, b) => a.position - b.position);
    });
  } else if (payload.eventType === 'DELETE') {
    const deletedId = (payload.old as Partial<TaskGroup>)?.id;
    if (!deletedId) return;
    queryClient.setQueryData<TaskGroup[]>(key, (old) =>
      old ? old.filter((g) => g.id !== deletedId) : old,
    );
    // Tasks cascade-deleted by DB; ensure task cache refreshes cleanly
    queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
    queryClient.invalidateQueries({ queryKey: ['attachments', workspaceId] });
  }
}

function patchAttachmentCache(
  queryClient: QueryClient,
  workspaceId: string,
  payload: RealtimePostgresChangesPayload<TaskAttachment>,
) {
  const key = ['attachments', workspaceId];
  if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
    const row = payload.new;
    if (row.state === 'pending') return;
    queryClient.setQueryData<TaskAttachment[]>(key, (old) => {
      if (!old) return [row];
      if (old.some((a) => a.id === row.id)) {
        return old.map((a) => (a.id === row.id ? row : a));
      }
      return [...old, row];
    });
    queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
  } else if (payload.eventType === 'DELETE') {
    const deletedId = (payload.old as Partial<TaskAttachment>)?.id;
    if (!deletedId) return;
    queryClient.setQueryData<TaskAttachment[]>(key, (old) =>
      old ? old.filter((a) => a.id !== deletedId) : old,
    );
    queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
  }
}

export function subscribeWorkspaceRealtime(
  workspaceId: string,
  queryClient: QueryClient,
): () => void {
  let hasSubscribedOnce = false;

  const channel = supabase
    .channel(`workspace-sync-${workspaceId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tasks',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      (payload) =>
        patchTaskCache(
          queryClient,
          workspaceId,
          payload as RealtimePostgresChangesPayload<Task>,
        ),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'task_groups',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      (payload) =>
        patchGroupCache(
          queryClient,
          workspaceId,
          payload as RealtimePostgresChangesPayload<TaskGroup>,
        ),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'task_attachments',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      (payload) =>
        patchAttachmentCache(
          queryClient,
          workspaceId,
          payload as RealtimePostgresChangesPayload<TaskAttachment>,
        ),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'workspace_members',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      () => {
        queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
        queryClient.invalidateQueries({ queryKey: ['workspace-context'] });
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
      },
      (payload) => {
        const updated = payload.new as Profile;
        queryClient.setQueryData<WorkspaceMember[]>(
          ['members', workspaceId],
          (old) =>
            old
              ? old.map((m) =>
                  m.user_id === updated.id ? { ...m, profile: updated } : m,
                )
              : old,
        );
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        if (hasSubscribedOnce) {
          // Refetch on reconnect so missed changes are reconciled
          queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
          queryClient.invalidateQueries({ queryKey: ['groups', workspaceId] });
          queryClient.invalidateQueries({
            queryKey: ['attachments', workspaceId],
          });
          queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
        }
        hasSubscribedOnce = true;
      }
    });

  return () => {
    supabase.removeChannel(channel);
  };
}
