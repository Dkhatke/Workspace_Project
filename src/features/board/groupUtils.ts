import { STATUS_CONFIG, STATUS_ORDER } from '@/lib/constants';
import { formatDueDate, isTaskOverdue, todayIsoDate } from '@/lib/dates';
import type {
  GroupByMode,
  Task,
  TaskGroup,
  WorkspaceMember,
} from '@/types/board';
import type { DisplayGroup } from '@/components/board/MobileTaskCards';

export function buildDisplaySections(params: {
  groupBy: GroupByMode;
  groups: TaskGroup[];
  tasks: Task[];
  members: WorkspaceMember[];
}): DisplayGroup[] {
  const { groupBy, groups, tasks, members } = params;

  if (groupBy === 'group') {
    return groups.map((g) => ({
      id: g.id,
      title: g.name,
      color: g.color,
      tasks: tasks.filter((t) => t.group_id === g.id),
      defaultGroupIdForAdd: g.id,
    }));
  }

  if (groupBy === 'status') {
    return STATUS_ORDER.map((status) => ({
      id: `status:${status}`,
      title: STATUS_CONFIG[status].label,
      color: STATUS_CONFIG[status].bg,
      tasks: tasks.filter((t) => t.status === status),
    }));
  }

  if (groupBy === 'owner') {
    const sections: DisplayGroup[] = members.map((m) => ({
      id: `owner:${m.user_id}`,
      title: m.profile.display_name,
      color: '#579BFC',
      tasks: tasks.filter((t) => t.owner_id === m.user_id),
    }));
    const unassigned = tasks.filter((t) => !t.owner_id);
    sections.push({
      id: 'owner:unassigned',
      title: 'Unassigned',
      color: '#C4C4C4',
      tasks: unassigned,
    });
    return sections;
  }

  // groupBy === 'due_date'
  const today = todayIsoDate();
  const overdue: Task[] = [];
  const dueToday: Task[] = [];
  const upcoming: Task[] = [];
  const noDate: Task[] = [];

  for (const t of tasks) {
    if (!t.due_date) {
      noDate.push(t);
    } else if (isTaskOverdue(t.due_date, t.status)) {
      overdue.push(t);
    } else if (t.due_date === today) {
      dueToday.push(t);
    } else {
      upcoming.push(t);
    }
  }

  return [
    { id: 'due:overdue', title: 'Overdue', color: '#DF2F4A', tasks: overdue },
    { id: 'due:today', title: 'Due today', color: '#FDAB3D', tasks: dueToday },
    {
      id: 'due:upcoming',
      title: `Upcoming / Done (${formatDueDate(today)}+)`,
      color: '#579BFC',
      tasks: upcoming,
    },
    { id: 'due:none', title: 'No due date', color: '#C4C4C4', tasks: noDate },
  ];
}

export function computeMidPosition(
  items: Array<{ id: string; position: number }>,
  targetIndex: number,
  excludeId?: string,
): number {
  const list = excludeId ? items.filter((i) => i.id !== excludeId) : items;
  if (list.length === 0) return 1000;
  if (targetIndex <= 0) return list[0].position - 1000;
  if (targetIndex >= list.length) return list[list.length - 1].position + 1000;
  const prev = list[targetIndex - 1].position;
  const next = list[targetIndex].position;
  return (prev + next) / 2;
}
