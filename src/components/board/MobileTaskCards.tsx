import { useState } from 'react';
import { AlertCircle, Calendar, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { UserAvatar } from '@/components/ui/user-avatar';
import { STATUS_CONFIG } from '@/lib/constants';
import { formatDueDate, isTaskOverdue } from '@/lib/dates';
import type { Task, WorkspaceMember } from '@/types/board';

export interface DisplayGroup {
  id: string;
  title: string;
  color: string;
  tasks: Task[];
  defaultGroupIdForAdd?: string;
}

interface MobileTaskCardsProps {
  groups: DisplayGroup[];
  members: WorkspaceMember[];
  collapsedIds: string[];
  onToggleCollapse: (id: string) => void;
  onOpenTask: (task: Task) => void;
  onQuickAddTask: (groupId: string, title: string) => Promise<void>;
}

export function MobileTaskCards({
  groups,
  members,
  collapsedIds,
  onToggleCollapse,
  onOpenTask,
  onQuickAddTask,
}: MobileTaskCardsProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  return (
    <div className="space-y-4">
      {groups.map((grp) => {
        const collapsed = collapsedIds.includes(grp.id);
        const draft = drafts[grp.id] ?? '';

        return (
          <div key={grp.id} className="space-y-2">
            <button
              type="button"
              onClick={() => onToggleCollapse(grp.id)}
              className="flex w-full items-center gap-2 text-left"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" style={{ color: grp.color }} />
              ) : (
                <ChevronDown className="h-4 w-4" style={{ color: grp.color }} />
              )}
              <span
                className="text-sm font-semibold"
                style={{ color: grp.color }}
              >
                {grp.title}
              </span>
              <span className="text-xs text-[#676879]">
                {grp.tasks.length === 0 ? 'No Tasks' : `${grp.tasks.length} Tasks`}
              </span>
            </button>

            {!collapsed && (
              <div className="space-y-2">
                {grp.tasks.map((task) => {
                  const statusCfg = STATUS_CONFIG[task.status];
                  const owner = members.find((m) => m.user_id === task.owner_id);
                  const overdue = isTaskOverdue(task.due_date, task.status);

                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      style={{ borderLeft: `4px solid ${grp.color}` }}
                      className="flex w-full flex-col gap-2 rounded-md border border-[#E6E9EF] bg-white p-3 text-left shadow-2xs active:bg-[#F6F7FB]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-[#323338]">
                          {task.title}
                        </span>
                        {owner && (
                          <UserAvatar
                            name={owner.profile.display_name}
                            avatarPath={owner.profile.avatar_path}
                            userId={owner.user_id}
                            size="xs"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={{
                            backgroundColor: statusCfg.bg,
                            color: statusCfg.text,
                          }}
                          className="rounded px-2 py-0.5 text-[11px] font-medium"
                        >
                          {statusCfg.label}
                        </span>

                        {task.due_date && (
                          <span
                            className={`inline-flex items-center gap-1 text-xs ${
                              overdue ? 'font-medium text-[#DF2F4A]' : 'text-[#676879]'
                            }`}
                          >
                            {overdue ? (
                              <AlertCircle className="h-3.5 w-3.5 text-[#DF2F4A]" />
                            ) : (
                              <Calendar className="h-3.5 w-3.5" />
                            )}
                            {formatDueDate(task.due_date)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {grp.defaultGroupIdForAdd && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const t = draft.trim();
                      if (!t) return;
                      await onQuickAddTask(grp.defaultGroupIdForAdd!, t);
                      setDrafts((prev) => ({ ...prev, [grp.id]: '' }));
                    }}
                    className="flex items-center gap-2 rounded-md border border-dashed border-[#D0D4E4] bg-white px-3 py-2"
                  >
                    <Plus className="h-4 w-4 text-[#676879]" />
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [grp.id]: e.target.value }))
                      }
                      placeholder="+ Add task"
                      className="w-full bg-transparent text-xs text-[#323338] focus:outline-none"
                    />
                  </form>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
