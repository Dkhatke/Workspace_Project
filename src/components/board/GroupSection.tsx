import { useEffect, useState } from 'react';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  MoreHorizontal,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TaskRow } from './TaskRow';
import { GROUP_COLORS, type BoardColumnKey } from '@/lib/constants';
import type {
  Task,
  TaskAttachment,
  TaskGroup,
  UpdateTaskInput,
  WorkspaceMember,
} from '@/types/board';

interface GroupSectionProps {
  sectionId: string;
  title: string;
  color: string;
  tasks: Task[];
  allGroups: TaskGroup[];
  members: WorkspaceMember[];
  attachmentsByTask: Map<string, TaskAttachment[]>;
  hiddenColumns: BoardColumnKey[];
  selectedTaskIds: Set<string>;
  collapsed: boolean;
  isRealGroup: boolean;
  sortableEnabled: boolean;
  defaultGroupIdForAdd?: string;
  onToggleCollapse: () => void;
  onRenameGroup?: (name: string) => void;
  onRecolorGroup?: (color: string) => void;
  onDeleteGroup?: () => void;
  onToggleSelectTask: (taskId: string) => void;
  onQuickAddTask: (groupId: string, title: string) => Promise<void>;
  onUpdateTask: (taskId: string, patch: UpdateTaskInput) => void;
  onDeleteTask: (task: Task) => void;
  onOpenDetails: (task: Task) => void;
  onOpenLightbox: (attachment: TaskAttachment) => void;
}

export function GroupSection({
  sectionId,
  title,
  color,
  tasks,
  allGroups,
  members,
  attachmentsByTask,
  hiddenColumns,
  selectedTaskIds,
  collapsed,
  isRealGroup,
  sortableEnabled,
  defaultGroupIdForAdd,
  onToggleCollapse,
  onRenameGroup,
  onRecolorGroup,
  onDeleteGroup,
  onToggleSelectTask,
  onQuickAddTask,
  onUpdateTask,
  onDeleteTask,
  onOpenDetails,
  onOpenLightbox,
}: GroupSectionProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(title);
  const [quickTitle, setQuickTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);

  useEffect(() => {
    setNameDraft(title);
  }, [title]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `group:${sectionId}`,
    disabled: !isRealGroup || !sortableEnabled,
    data: { type: 'group', groupId: sectionId },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  const commitName = () => {
    setEditingName(false);
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(title);
      return;
    }
    if (trimmed !== title && onRenameGroup) {
      onRenameGroup(trimmed);
    }
  };

  const handleQuickAdd = async () => {
    const trimmed = quickTitle.trim();
    if (!trimmed || !defaultGroupIdForAdd || addingTask) return;
    setAddingTask(true);
    try {
      await onQuickAddTask(defaultGroupIdForAdd, trimmed);
      setQuickTitle('');
    } finally {
      setAddingTask(false);
    }
  };

  const isVisible = (col: BoardColumnKey) => !hiddenColumns.includes(col);
  const visibleColumnCount =
    2 +
    (['owner', 'status', 'due_date', 'notes', 'timeline', 'files', 'priority', 'last_updated'] as BoardColumnKey[]).filter(
      isVisible,
    ).length;

  const taskCountLabel =
    tasks.length === 0
      ? 'No Tasks'
      : tasks.length === 1
        ? '1 Task'
        : `${tasks.length} Tasks`;

  return (
    <section ref={setNodeRef} style={style} className="mb-6">
      {/* Group Header */}
      <div className="mb-2 flex items-center gap-2">
        {isRealGroup && sortableEnabled && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder group ${title}`}
            className="cursor-grab rounded p-0.5 text-[#C3C6D4] hover:text-[#676879]"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
          style={{ color }}
          className="rounded p-0.5 hover:bg-[#ECEDF5] cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {isRealGroup && editingName ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setNameDraft(title);
                setEditingName(false);
              }
            }}
            className="h-7 rounded border border-[#0073EA] bg-white px-2 text-base font-semibold text-[#323338] focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => isRealGroup && setEditingName(true)}
            style={{ color }}
            className="text-base font-semibold hover:underline cursor-pointer"
          >
            {title}
          </button>
        )}

        <span className="text-xs text-[#676879]">{taskCountLabel}</span>

        {isRealGroup && (
          <div className="ml-1 flex items-center gap-1">
            {onRecolorGroup && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Change color for ${title}`}
                    className="rounded p-1 text-[#676879] hover:bg-[#ECEDF5] hover:text-[#323338] cursor-pointer"
                  >
                    <Palette className="h-3.5 w-3.5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-44 p-2">
                  <div className="mb-1.5 text-[11px] font-semibold text-[#323338]">
                    Group color
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {GROUP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onRecolorGroup(c)}
                        style={{ backgroundColor: c }}
                        aria-label={`Select color ${c}`}
                        className="h-6 w-6 rounded-full border border-black/10 transition-transform hover:scale-110 cursor-pointer"
                      />
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Group options for ${title}`}
                  className="rounded p-1 text-[#676879] hover:bg-[#ECEDF5] hover:text-[#323338] cursor-pointer"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-44">
                <DropdownMenuItem onSelect={() => setEditingName(true)}>
                  Rename group
                </DropdownMenuItem>
                {onDeleteGroup && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={onDeleteGroup}
                      className="text-[#DF2F4A] focus:text-[#DF2F4A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete group
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Group Table */}
      {!collapsed && (
        <div className="overflow-x-auto rounded-md border border-[#E6E9EF] bg-white">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-9 border-b border-[#E6E9EF] bg-[#FAFBFC] text-xs font-medium text-[#676879]">
                <th
                  style={{ borderLeft: `5px solid ${color}` }}
                  className="w-11 border-r border-[#E6E9EF] px-2 text-center"
                >
                  <span className="sr-only">Select</span>
                </th>
                <th className="min-w-[240px] border-r border-[#E6E9EF] px-3 font-medium">
                  Task
                </th>
                {isVisible('owner') && (
                  <th className="w-[84px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Owner
                  </th>
                )}
                {isVisible('status') && (
                  <th className="w-[132px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Status
                  </th>
                )}
                {isVisible('due_date') && (
                  <th className="w-[112px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Due date
                  </th>
                )}
                {isVisible('notes') && (
                  <th className="w-[180px] border-r border-[#E6E9EF] px-3 font-medium">
                    Notes
                  </th>
                )}
                {isVisible('timeline') && (
                  <th className="w-[144px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Timeline
                  </th>
                )}
                {isVisible('files') && (
                  <th className="w-[76px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Files
                  </th>
                )}
                {isVisible('priority') && (
                  <th className="w-[108px] border-r border-[#E6E9EF] px-2 text-center font-medium">
                    Priority
                  </th>
                )}
                {isVisible('last_updated') && (
                  <th className="w-[156px] px-2 text-left font-medium">
                    Last updated
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              <SortableContext
                items={tasks.map((t) => `task:${t.id}`)}
                strategy={verticalListSortingStrategy}
              >
                {tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    groupColor={color}
                    groups={allGroups}
                    members={members}
                    attachments={attachmentsByTask.get(task.id) ?? []}
                    hiddenColumns={hiddenColumns}
                    selected={selectedTaskIds.has(task.id)}
                    sortableEnabled={sortableEnabled}
                    onToggleSelect={onToggleSelectTask}
                    onUpdateTask={onUpdateTask}
                    onDeleteTask={onDeleteTask}
                    onOpenDetails={onOpenDetails}
                    onOpenLightbox={onOpenLightbox}
                  />
                ))}
              </SortableContext>

              {/* + Add task row */}
              {defaultGroupIdForAdd && (
                <tr className="h-9 bg-white">
                  <td
                    colSpan={visibleColumnCount}
                    style={{ borderLeft: `5px solid ${color}` }}
                    className="px-3"
                  >
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleQuickAdd();
                      }}
                      className="flex items-center gap-2"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#676879]" />
                      <input
                        type="text"
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        placeholder="+ Add task"
                        aria-label={`Add task to ${title}`}
                        disabled={addingTask}
                        className="h-7 w-full bg-transparent text-xs text-[#323338] placeholder:text-[#676879] focus:outline-none"
                      />
                      {quickTitle.trim() && (
                        <button
                          type="submit"
                          disabled={addingTask}
                          className="shrink-0 rounded bg-[#0073EA] px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-[#0060B9]"
                        >
                          {addingTask ? 'Adding...' : 'Add'}
                        </button>
                      )}
                    </form>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
