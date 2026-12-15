import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { uploadTaskAttachment } from '@/lib/api';
import type { TaskAttachment } from '@/types/board';

export interface UploadQueueItem {
  localId: string;
  file: File;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
  attachment?: TaskAttachment;
}

const MAX_CONCURRENT = 3;

export function useAttachmentUpload(params: {
  workspaceId: string;
  quotaBytes: number;
  currentUsedBytes: number;
}) {
  const { workspaceId, quotaBytes, currentUsedBytes } = params;
  const queryClient = useQueryClient();
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const activeCountRef = useRef(0);

  const runItem = useCallback(
    async (taskId: string, item: UploadQueueItem) => {
      activeCountRef.current += 1;
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: 'uploading', progress: 5, error: undefined }
            : x,
        ),
      );

      try {
        const uploaded = await uploadTaskAttachment({
          workspaceId,
          taskId,
          file: item.file,
          quotaBytes,
          currentUsedBytes,
          onProgress: (pct) => {
            setItems((prev) =>
              prev.map((x) =>
                x.localId === item.localId ? { ...x, progress: pct } : x,
              ),
            );
          },
        });

        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId
              ? { ...x, status: 'done', progress: 100, attachment: uploaded }
              : x,
          ),
        );

        queryClient.setQueryData<TaskAttachment[]>(
          ['attachments', workspaceId],
          (old) => {
            if (!old) return [uploaded];
            if (old.some((a) => a.id === uploaded.id)) return old;
            return [...old, uploaded];
          },
        );
        queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Attachment upload failed';
        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId
              ? { ...x, status: 'error', error: message }
              : x,
          ),
        );
      } finally {
        activeCountRef.current -= 1;
      }
    },
    [workspaceId, quotaBytes, currentUsedBytes, queryClient],
  );

  const enqueueFiles = useCallback(
    async (taskId: string, files: File[]): Promise<UploadQueueItem[]> => {
      const newItems: UploadQueueItem[] = files.map((file) => ({
        localId: crypto.randomUUID(),
        file,
        status: 'queued',
        progress: 0,
      }));

      setItems((prev) => [...prev, ...newItems]);

      // Process with max concurrency of 3
      const queue = [...newItems];
      const workers = Array.from(
        { length: Math.min(MAX_CONCURRENT, queue.length) },
        async () => {
          while (queue.length > 0) {
            const next = queue.shift();
            if (next) {
              await runItem(taskId, next);
            }
          }
        },
      );
      await Promise.all(workers);
      return newItems;
    },
    [runItem],
  );

  const retryItem = useCallback(
    async (taskId: string, localId: string) => {
      const target = items.find((i) => i.localId === localId);
      if (!target) return;
      await runItem(taskId, target);
    },
    [items, runItem],
  );

  const clearDone = useCallback(() => {
    setItems((prev) => prev.filter((i) => i.status !== 'done'));
  }, []);

  const resetQueue = useCallback(() => {
    setItems([]);
  }, []);

  return {
    items,
    enqueueFiles,
    retryItem,
    clearDone,
    resetQueue,
  };
}
