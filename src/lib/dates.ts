import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import type { TaskStatus } from '@/types/board';

export function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function formatDueDate(dateStr: string | null): string {
  if (!dateStr) return '';
  try {
    return format(parseISO(dateStr), 'MMM d');
  } catch {
    return dateStr;
  }
}

export function isTaskOverdue(
  dueDate: string | null,
  status: TaskStatus,
): boolean {
  if (!dueDate || status === 'done') return false;
  return dueDate < todayIsoDate();
}

export type TimelinePillVariant = 'active' | 'upcoming' | 'ended_overdue' | 'ended_done';

export function formatTimelineRange(
  startStr: string | null,
  endStr: string | null,
): string {
  if (!startStr && !endStr) return '';
  const s = startStr ?? endStr!;
  const e = endStr ?? startStr!;

  try {
    const start = parseISO(s);
    const end = parseISO(e);

    if (s === e) {
      return format(start, 'MMM d');
    }

    const sameYear = start.getFullYear() === end.getFullYear();
    const sameMonth = sameYear && start.getMonth() === end.getMonth();

    if (sameMonth) {
      return `${format(start, 'MMM d')} - ${format(end, 'd')}`;
    }

    return `${format(start, 'MMM d')} - ${format(end, 'MMM d')}`;
  } catch {
    return `${s} - ${e}`;
  }
}

export function getTimelineVariant(
  startStr: string | null,
  endStr: string | null,
  status: TaskStatus,
): TimelinePillVariant {
  const s = startStr ?? endStr;
  const e = endStr ?? startStr;
  if (!s || !e) return 'upcoming';

  const today = todayIsoDate();
  if (today >= s && today <= e) {
    return 'active';
  }
  if (today < s) {
    return 'upcoming';
  }
  return status === 'done' ? 'ended_done' : 'ended_overdue';
}

export function formatRelativeTime(isoTimestamp: string): string {
  try {
    return formatDistanceToNowStrict(parseISO(isoTimestamp), {
      addSuffix: true,
    });
  } catch {
    return isoTimestamp;
  }
}

export function formatFullTimestamp(isoTimestamp: string): string {
  try {
    return format(parseISO(isoTimestamp), 'MMM d, yyyy HH:mm');
  } catch {
    return isoTimestamp;
  }
}
