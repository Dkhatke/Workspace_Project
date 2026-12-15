import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Calendar, FolderPlus, HardDrive, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { BoardToolbar } from './Toolbar';
import { GroupSection } from './GroupSection';
import { MobileTaskCards } from './MobileTaskCards';
import { BulkActionsBar } from './BulkActionsBar';
import { CalendarView } from '@/components/calendar/CalendarView';
import { NewTaskModal } from '@/components/task/NewTaskModal';
import { TaskPanel } from '@/components/task/TaskPanel';
import { AttachmentLightbox } from '@/components/attachments/Lightbox';
import { useBoardPreferences } from '@/features/board/useBoardPreferences';
import {
  useGroupMutations,
  useTaskMutations,
} from '@/features/board/useBoardData';
import {
  buildDisplaySections,
  computeMidPosition,
} from '@/features/board/groupUtils';
import { deleteTaskAttachment, updateWorkspaceSettings } from '@/lib/api';
import { GROUP_COLORS } from '@/lib/constants';
import { formatBytes } from '@/lib/image';
import {
  DEFAULT_FILTERS,
  type Task,
  type TaskAttachment,
  type TaskFilterState,
  type TaskGroup,
  type TaskSortState,
  type WorkspaceMember,
  type WorkspaceRole,
  type WorkspaceSettings,
} from '@/types/board';
import { useQueryClient } from '@tanstack/react-query';

interface BoardPageProps {
  workspaceId: string;
  settings: WorkspaceSettings;
  myRole: WorkspaceRole;
  groups: TaskGroup[];
  tasks: Task[];
  attachments: TaskAttachment[];
  members: WorkspaceMember[];
  usedBytes: number;
  loading: boolean;
  filters: TaskFilterState;
  sort: TaskSortState;
  onFiltersChange: (next: TaskFilterState) => void;
  onSortChange: (next: TaskSortState) => void;
  onSettingsUpdated: () => Promise<void>;
}

export function BoardPage({
  workspaceId,
  settings,
  myRole,
  groups,
  tasks,
  attachments,
  members,
  usedBytes,
  loading,
  filters,
  sort,
  onFiltersChange,
  onSortChange,
  onSettingsUpdated,
}: BoardPageProps) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<'table' | 'calendar'>('table');
  const [editingBoardTitle, setEditingBoardTitle] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState(settings.board_name);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => {
    const param = new URLSearchParams(window.location.search).get('task');
    return param || null;
  });
  const [lightboxAttachment, setLightboxAttachment] =
    useState<TaskAttachment | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [groupToDelete, setGroupToDelete] = useState<TaskGroup | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const prefs = useBoardPreferences(workspaceId);
  const taskMutations = useTaskMutations(workspaceId);
  const groupMutations = useGroupMutations(workspaceId);

  useEffect(() => {
    setBoardTitleDraft(settings.board_name);
  }, [settings.board_name]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const attachmentsByTask = useMemo(() => {
    const map = new Map<string, TaskAttachment[]>();
    for (const att of attachments) {
      const list = map.get(att.task_id) ?? [];
      list.push(att);
      map.set(att.task_id, list);
    }
    return map;
  }, [attachments]);

  const displaySections = useMemo(
    () =>
      buildDisplaySections({
        groupBy: prefs.groupBy,
        groups,
        tasks,
        members,
      }),
    [prefs.groupBy, groups, tasks, members],
  );

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? null,
    [tasks, activeTaskId],
  );

  const activeTaskAttachments = useMemo(
    () => (activeTask ? attachmentsByTask.get(activeTask.id) ?? [] : []),
    [activeTask, attachmentsByTask],
  );

  const lightboxTaskAttachments = useMemo(() => {
    if (!lightboxAttachment) return [];
    return attachmentsByTask.get(lightboxAttachment.task_id) ?? [];
  }, [lightboxAttachment, attachmentsByTask]);

  const hasActiveFilters =
    filters.search.trim().length > 0 ||
    filters.ownerIds.length > 0 ||
    filters.statuses.length > 0 ||
    filters.duePreset !== 'all';

  const sortableEnabled = prefs.groupBy === 'group' && sort.field === 'position';
  const quotaBytes = settings.storage_quota_bytes || 1073741824;
  const storageRatio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;

  const commitBoardTitle = async () => {
    setEditingBoardTitle(false);
    const trimmed = boardTitleDraft.trim();
    if (!trimmed || trimmed === settings.board_name) {
      setBoardTitleDraft(settings.board_name);
      return;
    }
    try {
      await updateWorkspaceSettings(workspaceId, { board_name: trimmed });
      await onSettingsUpdated();
      toast.success('Board title updated');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to rename board',
      );
      setBoardTitleDraft(settings.board_name);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !sortableEnabled) return;

    const activeStr = String(active.id);
    const overStr = String(over.id);

    if (activeStr.startsWith('group:') && overStr.startsWith('group:')) {
      const activeGroupId = activeStr.slice('group:'.length);
      const overGroupId = overStr.slice('group:'.length);
      const targetIndex = groups.findIndex((g) => g.id === overGroupId);
      if (targetIndex < 0) return;
      const newPos = computeMidPosition(groups, targetIndex, activeGroupId);
      groupMutations.updateGroup.mutate({
        groupId: activeGroupId,
        patch: { position: newPos },
      });
      return;
    }

    if (activeStr.startsWith('task:')) {
      const taskId = activeStr.slice('task:'.length);
      const draggedTask = tasks.find((t) => t.id === taskId);
      if (!draggedTask) return;

      let targetGroupId = draggedTask.group_id;
      let targetIndex = 0;

      if (overStr.startsWith('task:')) {
        const overTaskId = overStr.slice('task:'.length);
        const overTask = tasks.find((t) => t.id === overTaskId);
        if (!overTask) return;
        targetGroupId = overTask.group_id;
        const groupTasks = tasks.filter((t) => t.group_id === targetGroupId);
        targetIndex = groupTasks.findIndex((t) => t.id === overTaskId);
      } else if (overStr.startsWith('group:')) {
        targetGroupId = overStr.slice('group:'.length);
        targetIndex = tasks.filter((t) => t.group_id === targetGroupId).length;
      }

      const targetGroupTasks = tasks.filter(
        (t) => t.group_id === targetGroupId,
      );
      const newPos = computeMidPosition(targetGroupTasks, targetIndex, taskId);
      taskMutations.updateTask.mutate({
        taskId,
        patch: { group_id: targetGroupId, position: newPos },
      });
    }
  };

  const handleAddGroup = () => {
    const maxPos = groups.reduce((m, g) => Math.max(m, g.position), 0);
    const color = GROUP_COLORS[groups.length % GROUP_COLORS.length];
    groupMutations.createGroup.mutate({
      workspace_id: workspaceId,
      name: 'New group',
      color,
      position: maxPos + 1000,
    });
  };

  const handleDeleteAttachment = async (att: TaskAttachment) => {
    try {
      await deleteTaskAttachment(att);
      if (lightboxAttachment?.id === att.id) {
        setLightboxAttachment(null);
      }
      queryClient.setQueryData<TaskAttachment[]>(
        ['attachments', workspaceId],
        (old) => (old ? old.filter((a) => a.id !== att.id) : old),
      );
      queryClient.invalidateQueries({ queryKey: ['storage-usage', workspaceId] });
      toast.success('Attachment deleted');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to delete attachment',
      );
    }
  };

  const toggleSelectTask = (taskId: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const groupDeleteTaskCount = groupToDelete
    ? tasks.filter((t) => t.group_id === groupToDelete.id).length
    : 0;

  return (
    <div className="space-y-4 pb-16">
      {/* Board Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {myRole === 'admin' && editingBoardTitle ? (
            <input
              autoFocus
              value={boardTitleDraft}
              onChange={(e) => setBoardTitleDraft(e.target.value)}
              onBlur={commitBoardTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitBoardTitle();
                if (e.key === 'Escape') {
                  setBoardTitleDraft(settings.board_name);
                  setEditingBoardTitle(false);
                }
              }}
              className="rounded border border-[#0073EA] bg-white px-2 py-0.5 text-2xl font-bold text-[#323338] focus:outline-none"
            />
          ) : (
            <h1
              onClick={() => myRole === 'admin' && setEditingBoardTitle(true)}
              className={`text-2xl font-bold text-[#323338] ${
                myRole === 'admin' ? 'cursor-pointer hover:text-[#0073EA]' : ''
              }`}
              title={
                myRole === 'admin' ? 'Click to rename board' : settings.board_name
              }
            >
              {settings.board_name}
            </h1>
          )}

          {storageRatio >= 0.7 && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                storageRatio >= 0.95
                  ? 'bg-[#DF2F4A]/15 text-[#A61B31]'
                  : 'bg-[#FDAB3D]/15 text-[#8C5300]'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Storage {Math.round(storageRatio * 100)}% ({formatBytes(usedBytes)})
            </span>
          )}
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E9EF]">
        <button
          type="button"
          onClick={() => setView('table')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
            view === 'table'
              ? 'border-[#0073EA] text-[#0073EA]'
              : 'border-transparent text-[#676879] hover:text-[#323338]'
          }`}
        >
          <Table2 className="h-4 w-4" />
          Main table
        </button>
        <button
          type="button"
          onClick={() => setView('calendar')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
            view === 'calendar'
              ? 'border-[#0073EA] text-[#0073EA]'
              : 'border-transparent text-[#676879] hover:text-[#323338]'
          }`}
        >
          <Calendar className="h-4 w-4" />
          Calendar
        </button>
      </div>

      {/* Toolbar */}
      <BoardToolbar
        filters={filters}
        onFiltersChange={onFiltersChange}
        sort={sort}
        onSortChange={onSortChange}
        hiddenColumns={prefs.hiddenColumns}
        onToggleColumn={prefs.toggleColumnVisibility}
        groupBy={prefs.groupBy}
        onGroupByChange={prefs.setGroupBy}
        members={members}
        onNewTask={() => setNewTaskOpen(true)}
      />

      {/* Main Content */}
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : view === 'calendar' ? (
        <CalendarView
          tasks={tasks}
          onSelectTask={(t) => setActiveTaskId(t.id)}
        />
      ) : tasks.length === 0 && hasActiveFilters ? (
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-10 text-center">
          <p className="text-sm font-medium text-[#323338]">No results</p>
          <p className="mt-1 text-xs text-[#676879]">
            No tasks match your current search or filter criteria.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => onFiltersChange(DEFAULT_FILTERS)}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <>
          {/* Mobile card layout (<768 px) */}
          <div className="md:hidden">
            {tasks.length === 0 && !hasActiveFilters && groups.length === 0 ? (
              <div className="rounded-lg border border-[#E6E9EF] bg-white p-8 text-center text-sm text-[#676879]">
                No tasks yet. Create a group or click New task.
              </div>
            ) : (
              <MobileTaskCards
                groups={displaySections}
                members={members}
                collapsedIds={prefs.collapsedGroupIds}
                onToggleCollapse={prefs.toggleGroupCollapsed}
                onOpenTask={(t) => setActiveTaskId(t.id)}
                onQuickAddTask={async (groupId, title) => {
                  await taskMutations.createTask.mutateAsync({
                    workspace_id: workspaceId,
                    group_id: groupId,
                    title,
                  });
                }}
              />
            )}
          </div>

          {/* Desktop Monday-style table */}
          <div className="hidden md:block">
            {tasks.length === 0 && groups.length === 0 ? (
              <div className="rounded-lg border border-[#E6E9EF] bg-white p-10 text-center">
                <p className="text-sm font-medium text-[#323338]">
                  No tasks yet
                </p>
                <p className="mt-1 text-xs text-[#676879]">
                  Add a group below or click New task to get started.
                </p>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={displaySections.map((s) => `group:${s.id}`)}
                  strategy={verticalListSortingStrategy}
                >
                  {displaySections.map((sec) => {
                    const realGroup =
                      prefs.groupBy === 'group'
                        ? groups.find((g) => g.id === sec.id)
                        : undefined;
                    return (
                      <GroupSection
                        key={sec.id}
                        sectionId={sec.id}
                        title={sec.title}
                        color={sec.color}
                        tasks={sec.tasks}
                        allGroups={groups}
                        members={members}
                        attachmentsByTask={attachmentsByTask}
                        hiddenColumns={prefs.hiddenColumns}
                        selectedTaskIds={selectedTaskIds}
                        collapsed={prefs.collapsedGroupIds.includes(sec.id)}
                        isRealGroup={Boolean(realGroup)}
                        sortableEnabled={sortableEnabled}
                        defaultGroupIdForAdd={sec.defaultGroupIdForAdd}
                        onToggleCollapse={() =>
                          prefs.toggleGroupCollapsed(sec.id)
                        }
                        onRenameGroup={
                          realGroup
                            ? (name) =>
                                groupMutations.updateGroup.mutate({
                                  groupId: realGroup.id,
                                  patch: { name },
                                })
                            : undefined
                        }
                        onRecolorGroup={
                          realGroup
                            ? (color) =>
                                groupMutations.updateGroup.mutate({
                                  groupId: realGroup.id,
                                  patch: { color },
                                })
                            : undefined
                        }
                        onDeleteGroup={
                          realGroup
                            ? () => setGroupToDelete(realGroup)
                            : undefined
                        }
                        onToggleSelectTask={toggleSelectTask}
                        onQuickAddTask={async (groupId, title) => {
                          await taskMutations.createTask.mutateAsync({
                            workspace_id: workspaceId,
                            group_id: groupId,
                            title,
                          });
                        }}
                        onUpdateTask={(taskId, patch) =>
                          taskMutations.updateTask.mutate({ taskId, patch })
                        }
                        onDeleteTask={(task) => setTaskToDelete(task)}
                        onOpenDetails={(task) => setActiveTaskId(task.id)}
                        onOpenLightbox={(att) => setLightboxAttachment(att)}
                      />
                    );
                  })}
                </SortableContext>
              </DndContext>
            )}

            {prefs.groupBy === 'group' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddGroup}
                disabled={groupMutations.createGroup.isPending}
              >
                <FolderPlus className="h-4 w-4" />+ Add new group
              </Button>
            )}
          </div>
        </>
      )}

      {/* Bulk actions bar */}
      <BulkActionsBar
        selectedCount={selectedTaskIds.size}
        groups={groups}
        onMoveToGroup={(groupId) => {
          taskMutations.moveTasks.mutate(
            { taskIds: Array.from(selectedTaskIds), groupId },
            { onSuccess: () => setSelectedTaskIds(new Set()) },
          );
        }}
        onDeleteSelected={() => setBulkDeleteOpen(true)}
        onClearSelection={() => setSelectedTaskIds(new Set())}
      />

      {/* New Task Modal */}
      {groups.length > 0 && (
        <NewTaskModal
          open={newTaskOpen}
          onOpenChange={setNewTaskOpen}
          workspaceId={workspaceId}
          groups={groups}
          members={members}
          quotaBytes={quotaBytes}
          usedBytes={usedBytes}
          onCreateTask={(input) => taskMutations.createTask.mutateAsync(input)}
        />
      )}

      {/* Task Detail Panel */}
      <TaskPanel
        task={activeTask}
        workspaceId={workspaceId}
        groups={groups}
        members={members}
        attachments={activeTaskAttachments}
        quotaBytes={quotaBytes}
        usedBytes={usedBytes}
        onClose={() => setActiveTaskId(null)}
        onUpdateTask={(taskId, patch) =>
          taskMutations.updateTask.mutateAsync({ taskId, patch })
        }
        onDeleteTask={(t) => setTaskToDelete(t)}
        onOpenLightbox={(att) => setLightboxAttachment(att)}
        onDeleteAttachment={handleDeleteAttachment}
      />

      {/* Attachment Lightbox */}
      <AttachmentLightbox
        attachments={lightboxTaskAttachments}
        activeAttachment={lightboxAttachment}
        members={members}
        onClose={() => setLightboxAttachment(null)}
        onSelect={(att) => setLightboxAttachment(att)}
        onDelete={handleDeleteAttachment}
      />

      {/* Confirm Delete Group */}
      <ConfirmDialog
        open={Boolean(groupToDelete)}
        onOpenChange={(open) => !open && setGroupToDelete(null)}
        title={`Delete group "${groupToDelete?.name ?? ''}"?`}
        description={`Deleting this group will permanently delete ${groupDeleteTaskCount} ${
          groupDeleteTaskCount === 1 ? 'task' : 'tasks'
        } and their attachments.`}
        confirmLabel="Delete group"
        loading={groupMutations.deleteGroup.isPending}
        onConfirm={() => {
          if (!groupToDelete) return;
          groupMutations.deleteGroup.mutate(groupToDelete.id, {
            onSuccess: () => setGroupToDelete(null),
          });
        }}
      />

      {/* Confirm Delete Single Task */}
      <ConfirmDialog
        open={Boolean(taskToDelete)}
        onOpenChange={(open) => !open && setTaskToDelete(null)}
        title="Delete task?"
        description={`"${taskToDelete?.title ?? ''}" and its attachments will be permanently deleted.`}
        confirmLabel="Delete task"
        loading={taskMutations.deleteTasks.isPending}
        onConfirm={() => {
          if (!taskToDelete) return;
          const id = taskToDelete.id;
          taskMutations.deleteTasks.mutate([id], {
            onSuccess: () => {
              if (activeTaskId === id) setActiveTaskId(null);
              setTaskToDelete(null);
            },
          });
        }}
      />

      {/* Confirm Bulk Delete */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedTaskIds.size} selected tasks?`}
        description="This action permanently deletes the selected tasks and all of their attachments."
        confirmLabel="Delete selected"
        loading={taskMutations.deleteTasks.isPending}
        onConfirm={() => {
          taskMutations.deleteTasks.mutate(Array.from(selectedTaskIds), {
            onSuccess: () => {
              setSelectedTaskIds(new Set());
              setBulkDeleteOpen(false);
            },
          });
        }}
      />
    </div>
  );
}
