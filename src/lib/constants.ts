import type { TaskPriority, TaskStatus } from '@/types/board';

export const STATUS_CONFIG: Record<
  TaskStatus,
  { label: string; bg: string; text: string }
> = {
  todo: { label: 'To-Do', bg: '#C4C4C4', text: '#FFFFFF' },
  working: { label: 'Working on it', bg: '#FDAB3D', text: '#FFFFFF' },
  done: { label: 'Done', bg: '#00C875', text: '#FFFFFF' },
  stuck: { label: 'Stuck', bg: '#DF2F4A', text: '#FFFFFF' },
};

export const STATUS_ORDER: TaskStatus[] = ['todo', 'working', 'done', 'stuck'];

export const PRIORITY_CONFIG: Record<
  TaskPriority,
  { label: string; bg: string; text: string }
> = {
  low: { label: 'Low', bg: '#579BFC', text: '#FFFFFF' },
  medium: { label: 'Medium', bg: '#5559DF', text: '#FFFFFF' },
  high: { label: 'High', bg: '#401694', text: '#FFFFFF' },
};

export const PRIORITY_ORDER: TaskPriority[] = ['low', 'medium', 'high'];

export const GROUP_COLORS = [
  '#579BFC', // Blue (To-Do default)
  '#00C875', // Green (Completed default)
  '#FDAB3D', // Orange
  '#DF2F4A', // Red
  '#A25DDC', // Purple
  '#5559DF', // Indigo
  '#037F4C', // Dark green
  '#FF5AC4', // Pink
  '#784BD1', // Violet
  '#66CCFF', // Sky
];

export type BoardColumnKey =
  | 'owner'
  | 'status'
  | 'due_date'
  | 'notes'
  | 'timeline'
  | 'files'
  | 'priority'
  | 'last_updated';

export const HIDEABLE_COLUMNS: { key: BoardColumnKey; label: string }[] = [
  { key: 'owner', label: 'Owner' },
  { key: 'status', label: 'Status' },
  { key: 'due_date', label: 'Due date' },
  { key: 'notes', label: 'Notes' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'files', label: 'Files' },
  { key: 'priority', label: 'Priority' },
  { key: 'last_updated', label: 'Last updated' },
];

export const AVATAR_PALETTE = [
  '#579BFC',
  '#00C875',
  '#FDAB3D',
  '#DF2F4A',
  '#A25DDC',
  '#5559DF',
  '#037F4C',
  '#E2445C',
];

export function getInitialsColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
