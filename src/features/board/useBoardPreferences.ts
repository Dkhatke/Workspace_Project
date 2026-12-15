import { useCallback, useState } from 'react';
import type { BoardColumnKey } from '@/lib/constants';
import type { GroupByMode } from '@/types/board';

function readJsonArray<T extends string>(key: string, fallback: T[] = []): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function useBoardPreferences(workspaceId: string | undefined) {
  const colKey = `tf_hidden_cols_${workspaceId ?? 'default'}`;
  const collapseKey = `tf_collapsed_groups_${workspaceId ?? 'default'}`;

  const [hiddenColumns, setHiddenColumns] = useState<BoardColumnKey[]>(() =>
    readJsonArray<BoardColumnKey>(colKey),
  );
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<string[]>(() =>
    readJsonArray<string>(collapseKey),
  );
  const [groupBy, setGroupBy] = useState<GroupByMode>('group');

  const toggleColumnVisibility = useCallback(
    (col: BoardColumnKey) => {
      setHiddenColumns((prev) => {
        const next = prev.includes(col)
          ? prev.filter((c) => c !== col)
          : [...prev, col];
        localStorage.setItem(colKey, JSON.stringify(next));
        return next;
      });
    },
    [colKey],
  );

  const toggleGroupCollapsed = useCallback(
    (groupId: string) => {
      setCollapsedGroupIds((prev) => {
        const next = prev.includes(groupId)
          ? prev.filter((id) => id !== groupId)
          : [...prev, groupId];
        localStorage.setItem(collapseKey, JSON.stringify(next));
        return next;
      });
    },
    [collapseKey],
  );

  return {
    hiddenColumns,
    toggleColumnVisibility,
    collapsedGroupIds,
    toggleGroupCollapsed,
    groupBy,
    setGroupBy,
  };
}
