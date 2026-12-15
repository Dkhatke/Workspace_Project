import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AttachmentUploader } from '@/components/attachments/Uploader';
import { useAttachmentUpload } from '@/features/attachments/useAttachmentUpload';
import { PRIORITY_CONFIG, PRIORITY_ORDER, STATUS_CONFIG, STATUS_ORDER } from '@/lib/constants';
import { validateImageFile } from '@/lib/image';
import type {
  CreateTaskInput,
  Task,
  TaskGroup,
  TaskPriority,
  TaskStatus,
  WorkspaceMember,
} from '@/types/board';

const NewTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title is required').max(240),
    group_id: z.string().uuid('Select a group'),
    owner_id: z.string().optional(),
    status: z.enum(['todo', 'working', 'done', 'stuck']),
    priority: z.enum(['', 'low', 'medium', 'high']),
    due_date: z.string().optional(),
    timeline_start: z.string().optional(),
    timeline_end: z.string().optional(),
    notes: z.string().max(5000).optional(),
  })
  .refine(
    (v) =>
      !v.timeline_start ||
      !v.timeline_end ||
      v.timeline_end >= v.timeline_start,
    {
      message: 'Timeline end date must be on or after start date',
      path: ['timeline_end'],
    },
  );

type FormValues = z.infer<typeof NewTaskSchema>;

interface NewTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  groups: TaskGroup[];
  members: WorkspaceMember[];
  quotaBytes: number;
  usedBytes: number;
  onCreateTask: (input: CreateTaskInput) => Promise<Task>;
}

export function NewTaskModal({
  open,
  onOpenChange,
  workspaceId,
  groups,
  members,
  quotaBytes,
  usedBytes,
  onCreateTask,
}: NewTaskModalProps) {
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [fileValidationError, setFileValidationError] = useState<string | null>(
    null,
  );
  const [createdTaskId, setCreatedTaskId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const uploadQueue = useAttachmentUpload({
    workspaceId,
    quotaBytes,
    currentUsedBytes: usedBytes,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(NewTaskSchema),
    defaultValues: {
      title: '',
      group_id: groups[0]?.id ?? '',
      owner_id: '',
      status: 'todo',
      priority: '',
      due_date: '',
      timeline_start: '',
      timeline_end: '',
      notes: '',
    },
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset({
        title: '',
        group_id: groups[0]?.id ?? '',
        owner_id: '',
        status: 'todo',
        priority: '',
        due_date: '',
        timeline_start: '',
        timeline_end: '',
        notes: '',
      });
      setStagedFiles([]);
      setFileValidationError(null);
      setCreatedTaskId(null);
      uploadQueue.resetQueue();
    }
    onOpenChange(nextOpen);
  };

  const handleStageFiles = async (files: File[]) => {
    setFileValidationError(null);
    const valid: File[] = [];
    for (const file of files) {
      try {
        await validateImageFile(file);
        valid.push(file);
      } catch (err) {
        setFileValidationError(
          err instanceof Error ? err.message : 'Invalid file selected',
        );
      }
    }
    if (valid.length > 0) {
      setStagedFiles((prev) => [...prev, ...valid]);
    }
  };

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const task = await onCreateTask({
        workspace_id: workspaceId,
        group_id: values.group_id,
        title: values.title,
        owner_id: values.owner_id || null,
        status: values.status as TaskStatus,
        priority: (values.priority || null) as TaskPriority | null,
        due_date: values.due_date || null,
        timeline_start: values.timeline_start || null,
        timeline_end: values.timeline_end || null,
        notes: values.notes ?? '',
      });

      setCreatedTaskId(task.id);

      if (stagedFiles.length > 0) {
        const results = await uploadQueue.enqueueFiles(task.id, stagedFiles);
        const hasFailures = results.some((r) => r.status === 'error');
        if (!hasFailures) {
          handleClose(false);
        }
      } else {
        handleClose(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const quotaRatio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;
  const hasFailedUploads = uploadQueue.items.some((i) => i.status === 'error');

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>
            Create a task and optionally attach JPG/PNG images.
          </DialogDescription>
        </DialogHeader>

        {createdTaskId ? (
          <div className="space-y-4">
            <p className="text-sm text-[#323338]">
              Task created. Attachment upload status:
            </p>
            <AttachmentUploader
              items={uploadQueue.items}
              quotaRatio={quotaRatio}
              onSelectFiles={(files) =>
                uploadQueue.enqueueFiles(createdTaskId, files)
              }
              onRetry={(localId) => uploadQueue.retryItem(createdTaskId, localId)}
              compact
            />
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => handleClose(false)}>
                {hasFailedUploads ? 'Close anyway' : 'Done'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#323338]">
                Title *
              </label>
              <Input
                {...register('title')}
                placeholder="What needs to get done?"
                autoFocus
              />
              {errors.title && (
                <p className="mt-1 text-xs text-[#DF2F4A]">
                  {errors.title.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#323338]">
                  Group
                </label>
                <select
                  {...register('group_id')}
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
                <label className="mb-1 block text-xs font-medium text-[#323338]">
                  Owner
                </label>
                <select
                  {...register('owner_id')}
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
                <label className="mb-1 block text-xs font-medium text-[#323338]">
                  Status
                </label>
                <select
                  {...register('status')}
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
                <label className="mb-1 block text-xs font-medium text-[#323338]">
                  Priority
                </label>
                <select
                  {...register('priority')}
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
                <label className="mb-1 block text-xs font-medium text-[#323338]">
                  Due date
                </label>
                <Input type="date" {...register('due_date')} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#323338]">
                    Timeline start
                  </label>
                  <Input type="date" {...register('timeline_start')} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#323338]">
                    Timeline end
                  </label>
                  <Input type="date" {...register('timeline_end')} />
                </div>
              </div>
            </div>

            {errors.timeline_end && (
              <p className="text-xs text-[#DF2F4A]">
                {errors.timeline_end.message}
              </p>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#323338]">
                Notes
              </label>
              <textarea
                {...register('notes')}
                rows={3}
                placeholder="Add context or instructions..."
                className="w-full rounded-md border border-[#D0D4E4] p-2.5 text-sm text-[#323338] focus:border-[#0073EA] focus:outline-none focus:ring-2 focus:ring-[#0073EA]/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#323338]">
                Attachments (optional)
              </label>
              <AttachmentUploader
                items={uploadQueue.items}
                quotaRatio={quotaRatio}
                onSelectFiles={handleStageFiles}
                onRetry={() => {}}
                compact
              />
              {fileValidationError && (
                <p className="mt-1 text-xs text-[#DF2F4A]">
                  {fileValidationError}
                </p>
              )}
              {stagedFiles.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {stagedFiles.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between rounded border border-[#E6E9EF] bg-[#F9FAFC] px-2.5 py-1 text-xs"
                    >
                      <span className="truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedFiles((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-[#DF2F4A] hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Creating...' : 'Create task'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
