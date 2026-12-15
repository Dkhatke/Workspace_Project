import { AlertCircle, ArrowRight, CheckCircle2, Clock, HardDrive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isTaskOverdue } from '@/lib/dates';
import { formatBytes } from '@/lib/image';
import type { Task, Workspace, WorkspaceSettings } from '@/types/board';

interface WorkspaceHomeProps {
  workspace: Workspace;
  settings: WorkspaceSettings;
  tasks: Task[];
  usedBytes: number;
  onGoToBoard: () => void;
}

export function WorkspaceHome({
  workspace,
  settings,
  tasks,
  usedBytes,
  onGoToBoard,
}: WorkspaceHomeProps) {
  const total = tasks.length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const workingCount = tasks.filter((t) => t.status === 'working').length;
  const overdueCount = tasks.filter((t) =>
    isTaskOverdue(t.due_date, t.status),
  ).length;
  const quota = settings.storage_quota_bytes || 1073741824;
  const ratio = usedBytes / quota;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E6E9EF] bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold text-[#323338]">
            Welcome to {workspace.name}
          </h1>
          <p className="mt-1 text-sm text-[#676879]">
            Track tasks, assign owners, and collaborate in real time on{' '}
            <span className="font-medium text-[#323338]">
              {settings.board_name}
            </span>
            .
          </p>
        </div>
        <Button type="button" onClick={onGoToBoard}>
          Open {settings.board_name}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Total tasks</div>
          <div className="mt-2 text-2xl font-bold text-[#323338]">{total}</div>
        </div>
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#676879]">
            <Clock className="h-3.5 w-3.5 text-[#FDAB3D]" />
            Working on it
          </div>
          <div className="mt-2 text-2xl font-bold text-[#FDAB3D]">
            {workingCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#676879]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#00C875]" />
            Done
          </div>
          <div className="mt-2 text-2xl font-bold text-[#00C875]">
            {doneCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#676879]">
            <AlertCircle className="h-3.5 w-3.5 text-[#DF2F4A]" />
            Overdue
          </div>
          <div className="mt-2 text-2xl font-bold text-[#DF2F4A]">
            {overdueCount}
          </div>
        </div>
      </div>

      {ratio >= 0.7 && (
        <div className="flex items-center gap-3 rounded-lg border border-[#FDAB3D] bg-[#FDAB3D]/10 p-4 text-sm text-[#8C5300]">
          <HardDrive className="h-5 w-5 shrink-0 text-[#FDAB3D]" />
          <div>
            Storage is at {Math.round(ratio * 100)}% ({formatBytes(usedBytes)}{' '}
            of {formatBytes(quota)}). Images expire automatically after{' '}
            {settings.retention_days} days.
          </div>
        </div>
      )}
    </div>
  );
}
