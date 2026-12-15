import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AttachmentGallery } from '@/components/attachments/Gallery';
import { AttachmentUploader } from '@/components/attachments/Uploader';
import { useAttachmentUpload } from '@/features/attachments/useAttachmentUpload';
import {
  PRIORITY_CONFIG,
  PRIORITY_ORDER,
  STATUS_CONFIG,
  STATUS_ORDER,
} from '@/lib/constants';
import { formatFullTimestamp, formatRelativeTime } from '@/lib/dates';
import { validateImageFile } from '@/lib/image';
import type {
  Task,
  TaskAttachment,
  TaskGroup,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
  WorkspaceMember,
} from '@/types/board';

interface TaskPanelProps {
  task: Task | null;
  workspaceId: string;
  groups: TaskGroup[];
  members: WorkspaceMember[];
  attachments: TaskAttachment[];
  quotaBytes: number;
  usedBytes: number;
  onClose: () => void;
  onUpdateTask: (taskId: string, patch: UpdateTaskInput) => Promise<unknown>;
  onDeleteTask: (task: Task) => void;
  onOpenLightbox: (att: TaskAttachment) => void;
  onDeleteAttachment: (att: TaskAttachment) => void;
}

export function TaskPanel({
  task,
  workspaceId,
  groups,
  members,
  attachments,
  quotaBytes,
  usedBytes,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onOpenLightbox,
  onDeleteAttachment,
}: TaskPanelProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [timelineStart, setTimelineStart] = useState('');
  const [timelineEnd, setTimelineEnd] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatchRef = useRef<UpdateTaskInput>({});
  const inFlightCountRef = useRef(0);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const taskIdRef = useRef<string | null>(null);

  const uploadQueue = useAttachmentUpload({
    workspaceId,
    quotaBytes,
    currentUsedBytes: usedBytes,
  });

  useEffect(() => {
    if (task) {
      taskIdRef.current = task.id;
      setTitle(task.title);
      setNotes(task.notes);
      setTimelineStart(task.timeline_start ?? '');
      setTimelineEnd(task.timeline_end ?? '');
      setSaveState('idle');
      setUploadError(null);
      pendingPatchRef.current = {};
      uploadQueue.resetQueue();
    } else {
      taskIdRef.current = null;
    }
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  // Keep synced with external realtime updates when user isn't mid-edit
  useEffect(() => {
    if (task && saveState === 'idle') {
      setTitle(task.title);
      setNotes(task.notes);
      setTimelineStart(task.timeline_start ?? '');
      setTimelineEnd(task.timeline_end ?? '');
    }
  }, [task, saveState]);

  const persistPatch = useCallback(
    (taskId: string, patch: UpdateTaskInput) => {
      inFlightCountRef.current += 1;
      setSaveState('saving');
      const run = saveChainRef.current.then(async () => {
        try {
          await onUpdateTask(taskId, patch);
        } finally {
          inFlightCountRef.current -= 1;
          if (
            inFlightCountRef.current === 0 &&
            !debounceRef.current &&
            Object.keys(pendingPatchRef.current).length === 0
          ) {
            setSaveState('saved');
          }
        }
      });
      saveChainRef.current = run.catch(() => {});
      return run;
    },
    [onUpdateTask],
  );

  const flushPending = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const patch = pendingPatchRef.current;
    pendingPatchRef.current = {};
    if (taskIdRef.current && Object.keys(patch).length > 0) {
      void persistPatch(taskIdRef.current, patch);
    }
  }, [persistPatch]);

  const scheduleAutosave = (patch: UpdateTaskInput) => {
    if (!task) return;
    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
    setSaveState('saving');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      const toSend = pendingPatchRef.current;
      pendingPatchRef.current = {};
      if (Object.keys(toSend).length > 0) {
        void persistPatch(task.id, toSend);
      }
    }, 450);
  };

  if (!task) return null;

  const handleClose = () => {
    flushPending();
    onClose();
  };

  const handleFilesSelected = async (files: File[]) => {
    setUploadError(null);
    const valid: File[] = [];
    for (const file of files) {
      try {
        await validateImageFile(file);
        valid.push(file);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Invalid image file',
        );
      }
    }
    if (valid.length > 0) {
      await uploadQueue.enqueueFiles(task.id, valid);
    }
  };

  const updatedActor = members.find((m) => m.user_id === task.updated_by);
  const createdActor = members.find((m) => m.user_id === task.created_by);
  const quotaRatio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30"
        onClick={handleClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="relative z-10 flex h-full w-full flex-col border-l border-[#D0D4E4] bg-white shadow-xl md:w-[500px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E9EF] px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs text-[#676879]">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-[#0073EA]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving...
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-[#037F4C]">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
            {saveState === 'idle' && <span>Task details</span>}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onDeleteTask(task)}
              className="text-[#DF2F4A] hover:bg-[#DF2F4A]/10 hover:text-[#DF2F4A]"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close panel"
              className="rounded p-1.5 text-[#676879] hover:bg-[#ECEDF5] hover:text-[#323338]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#676879]">
              Title
            </label>
            <Input
              value={title}
              onChange={(e) => {
                const next = e.target.value;
                setTitle(next);
                if (next.trim()) {
                  scheduleAutosave({ title: next });
                }
              }}
              className="text-base font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#676879]">
                Group
              </label>
              <select
                value={task.group_id}
                onChange={(e) =>
                  void persistPatch(task.id, { group_id: e.target.value })
                }
                className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#676879]">
                Owner
              </label>
              <select
                value={task.owner_id ?? ''}
                onChange={(e) =>
                  void persistPatch(task.id, {
                    owner_id: e.target.value || null,
                  })
                }
                className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile.display_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#676879]">
                Status
              </label>
              <select
                value={task.status}
                onChange={(e) =>
                  void persistPatch(task.id, {
                    status: e.target.value as TaskStatus,
                  })
                }
                className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_CONFIG[s].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#676879]">
                Priority
              </label>
              <select
                value={task.priority ?? ''}
                onChange={(e) =>
                  void persistPatch(task.id, {
                    priority: (e.target.value || null) as TaskPriority | null,
                  })
                }
                className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
              >
                <option value="">None</option>
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_CONFIG[p].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#676879]">
                Due date
              </label>
              <Input
                type="date"
                value={task.due_date ?? ''}
                onChange={(e) =>
                  void persistPatch(task.id, {
                    due_date: e.target.value || null,
                  })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#676879]">
                  Start
                </label>
                <Input
                  type="date"
                  value={timelineStart}
                  onChange={(e) => {
                    const start = e.target.value;
                    const nextEnd =
                      start && timelineEnd && timelineEnd < start
                        ? start
                        : timelineEnd;
                    setTimelineStart(start);
                    setTimelineEnd(nextEnd);
                    void persistPatch(task.id, {
                      timeline_start: start || null,
                      timeline_end: nextEnd || null,
                    });
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#676879]">
                  End
                </label>
                <Input
                  type="date"
                  value={timelineEnd}
                  min={timelineStart || undefined}
                  onChange={(e) => {
                    const end = e.target.value;
                    const nextStart = end && !timelineStart ? end : timelineStart;
                    setTimelineStart(nextStart);
                    setTimelineEnd(end);
                    void persistPatch(task.id, {
                      timeline_start: nextStart || null,
                      timeline_end: end || null,
                    });
                  }}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#676879]">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => {
                const next = e.target.value;
                setNotes(next);
                scheduleAutosave({ notes: next });
              }}
              rows={4}
              placeholder="Write notes..."
              className="w-full rounded-md border border-[#D0D4E4] p-2.5 text-sm text-[#323338] focus:border-[#0073EA] focus:outline-none focus:ring-2 focus:ring-[#0073EA]/20"
            />
          </div>

          {/* Attachments */}
          <div className="space-y-3 border-t border-[#E6E9EF] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#676879]">
              Attachments ({attachments.length})
            </h3>
            <AttachmentUploader
              items={uploadQueue.items}
              quotaRatio={quotaRatio}
              onSelectFiles={handleFilesSelected}
              onRetry={(localId) => uploadQueue.retryItem(task.id, localId)}
              compact
            />
            {uploadError && (
              <p className="text-xs text-[#DF2F4A]">{uploadError}</p>
            )}
            <AttachmentGallery
              attachments={attachments}
              onOpenLightbox={onOpenLightbox}
              onDeleteAttachment={onDeleteAttachment}
            />
          </div>

          {/* Audit metadata */}
          <div className="space-y-1 border-t border-[#E6E9EF] pt-4 text-xs text-[#676879]">
            <div>
              Last updated {formatRelativeTime(task.updated_at)} by{' '}
              <span className="font-medium text-[#323338]">
                {updatedActor?.profile.display_name ?? 'System'}
              </span>{' '}
              ({formatFullTimestamp(task.updated_at)})
            </div>
            <div>
              Created {formatFullTimestamp(task.created_at)} by{' '}
              <span className="font-medium text-[#323338]">
                {createdActor?.profile.display_name ?? 'System'}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
