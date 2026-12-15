import { useEffect, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowRightLeft,
  GripVertical,
  Maximize2,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OwnerCell } from './cells/OwnerCell';
import { StatusCell } from './cells/StatusCell';
import { DueDateCell } from './cells/DueDateCell';
import { NotesCell } from './cells/NotesCell';
import { TimelineCell } from './cells/TimelineCell';
import { FilesCell } from './cells/FilesCell';
import { PriorityCell } from './cells/PriorityCell';
import { LastUpdatedCell } from './cells/LastUpdatedCell';
import type { BoardColumnKey } from '@/lib/constants';
import type {
  Task,
  TaskAttachment,
  TaskGroup,
  UpdateTaskInput,
  WorkspaceMember,
} from '@/types/board';

interface TaskRowProps {
  task: Task;
  groupColor: string;
  groups: TaskGroup[];
  members: WorkspaceMember[];
  attachments: TaskAttachment[];
  hiddenColumns: BoardColumnKey[];
  selected: boolean;
  sortableEnabled: boolean;
  onToggleSelect: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: UpdateTaskInput) => void;
  onDeleteTask: (task: Task) => void;
  onOpenDetails: (task: Task) => void;
  onOpenLightbox: (attachment: TaskAttachment) => void;
}

export function TaskRow({
  task,
  groupColor,
  groups,
  members,
  attachments,
  hiddenColumns,
  selected,
  sortableEnabled,
  onToggleSelect,
  onUpdateTask,
  onDeleteTask,
  onOpenDetails,
  onOpenLightbox,
}: TaskRowProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);

  useEffect(() => {
    setTitleDraft(task.title);
  }, [task.title]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `task:${task.id}`,
    disabled: !sortableEnabled,
    data: { type: 'task', task },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(task.title);
      return;
    }
    if (trimmed !== task.title) {
      onUpdateTask(task.id, { title: trimmed });
    }
  };

  const isVisible = (col: BoardColumnKey) => !hiddenColumns.includes(col);

  return (
    <tr
      ref={setNodeRef}
      style={style}
      data-testid={`task-row-${task.id}`}
      className="group h-10 border-b border-[#E6E9EF] bg-white transition-colors hover:bg-[#F5F6F8]"
    >
      {/* Checkbox + colored group bar */}
      <td
        style={{ borderLeft: `5px solid ${groupColor}` }}
        className="w-11 border-r border-[#E6E9EF] px-2 text-center"
      >
        <div className="flex items-center justify-center gap-1">
          {sortableEnabled && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label="Drag task"
              className="cursor-grab text-[#C3C6D4] opacity-0 group-hover:opacity-100 hover:text-[#676879]"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggleSelect(task.id)}
            aria-label={`Select ${task.title}`}
          />
        </div>
      </td>

      {/* Task title + open details */}
      <td className="min-w-[240px] max-w-[340px] border-r border-[#E6E9EF] px-2.5">
        <div className="flex items-center justify-between gap-2">
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(task.title);
                  setEditingTitle(false);
                }
              }}
              className="h-7 w-full rounded border border-[#0073EA] bg-white px-2 text-sm text-[#323338] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="min-w-0 flex-1 truncate text-left text-[13px] text-[#323338] hover:text-[#0073EA] cursor-text"
              title={task.title}
            >
              {task.title}
            </button>
          )}

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenDetails(task)}
              aria-label={`Open details for ${task.title}`}
              title="Open task details"
              className="rounded p-1 text-[#676879] opacity-70 transition-opacity hover:bg-[#ECEDF5] hover:text-[#0073EA] group-hover:opacity-100 focus:opacity-100 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Actions for ${task.title}`}
                  className="rounded p-1 text-[#676879] opacity-0 transition-opacity hover:bg-[#ECEDF5] group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onSelect={() => onOpenDetails(task)}>
                  Open details
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {groups
                  .filter((g) => g.id !== task.group_id)
                  .map((g) => (
                    <DropdownMenuItem
                      key={g.id}
                      onSelect={() => onUpdateTask(task.id, { group_id: g.id })}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-[#676879]" />
                      <span className="truncate">Move to {g.name}</span>
                    </DropdownMenuItem>
                  ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => onDeleteTask(task)}
                  className="text-[#DF2F4A] focus:text-[#DF2F4A]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete task
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </td>

      {isVisible('owner') && (
        <td className="w-[84px] border-r border-[#E6E9EF] p-0">
          <OwnerCell
            ownerId={task.owner_id}
            members={members}
            onChange={(owner_id) => onUpdateTask(task.id, { owner_id })}
          />
        </td>
      )}

      {isVisible('status') && (
        <td className="w-[132px] border-r border-[#E6E9EF] p-0">
          <StatusCell
            status={task.status}
            onChange={(status) => onUpdateTask(task.id, { status })}
          />
        </td>
      )}

      {isVisible('due_date') && (
        <td className="w-[112px] border-r border-[#E6E9EF] p-0">
          <DueDateCell
            dueDate={task.due_date}
            status={task.status}
            onChange={(due_date) => onUpdateTask(task.id, { due_date })}
          />
        </td>
      )}

      {isVisible('notes') && (
        <td className="w-[180px] max-w-[200px] border-r border-[#E6E9EF] p-0">
          <NotesCell
            notes={task.notes}
            onChange={(notes) => onUpdateTask(task.id, { notes })}
          />
        </td>
      )}

      {isVisible('timeline') && (
        <td className="w-[144px] border-r border-[#E6E9EF] p-0">
          <TimelineCell
            timelineStart={task.timeline_start}
            timelineEnd={task.timeline_end}
            status={task.status}
            onChange={(timeline_start, timeline_end) =>
              onUpdateTask(task.id, { timeline_start, timeline_end })
            }
          />
        </td>
      )}

      {isVisible('files') && (
        <td className="w-[76px] border-r border-[#E6E9EF] p-0">
          <FilesCell
            attachments={attachments}
            onOpenDetails={() => onOpenDetails(task)}
            onOpenLightbox={onOpenLightbox}
          />
        </td>
      )}

      {isVisible('priority') && (
        <td className="w-[108px] border-r border-[#E6E9EF] p-0">
          <PriorityCell
            priority={task.priority}
            onChange={(priority) => onUpdateTask(task.id, { priority })}
          />
        </td>
      )}

      {isVisible('last_updated') && (
        <td className="w-[156px] p-0">
          <LastUpdatedCell
            updatedAt={task.updated_at}
            updatedBy={task.updated_by}
            members={members}
          />
        </td>
      )}
    </tr>
  );
}
