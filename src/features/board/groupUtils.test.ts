import { describe, expect, it } from 'vitest';
import { buildDisplaySections, computeMidPosition } from './groupUtils';
import type { Task, TaskGroup, WorkspaceMember } from '@/types/board';

const groups: TaskGroup[] = [
  {
    id: 'g1',
    workspace_id: 'w1',
    name: 'To-Do',
    color: '#579BFC',
    position: 1000,
    created_at: '2026-12-15T00:00:00Z',
  },
  {
    id: 'g2',
    workspace_id: 'w1',
    name: 'Completed',
    color: '#00C875',
    position: 2000,
    created_at: '2026-12-15T00:00:00Z',
  },
];

const tasks: Task[] = [
  {
    id: 't1',
    workspace_id: 'w1',
    group_id: 'g1',
    title: 'First task',
    owner_id: 'u1',
    status: 'working',
    priority: 'high',
    due_date: '2020-01-01',
    notes: '',
    timeline_start: null,
    timeline_end: null,
    position: 1000,
    created_at: '2026-12-15T00:00:00Z',
    created_by: 'u1',
    updated_at: '2026-12-15T00:00:00Z',
    updated_by: 'u1',
  },
  {
    id: 't2',
    workspace_id: 'w1',
    group_id: 'g2',
    title: 'Done task',
    owner_id: null,
    status: 'done',
    priority: null,
    due_date: null,
    notes: '',
    timeline_start: null,
    timeline_end: null,
    position: 2000,
    created_at: '2026-12-15T00:00:00Z',
    created_by: 'u1',
    updated_at: '2026-12-15T00:00:00Z',
    updated_by: 'u1',
  },
];

const members: WorkspaceMember[] = [
  {
    workspace_id: 'w1',
    user_id: 'u1',
    role: 'admin',
    joined_at: '2026-12-15T00:00:00Z',
    profile: {
      id: 'u1',
      display_name: 'Ana',
      email: 'ana@example.com',
      avatar_path: null,
      must_change_password: false,
      created_at: '2026-12-15T00:00:00Z',
    },
  },
];

describe('groupUtils', () => {
  it('groups by real groups when groupBy is group', () => {
    const sections = buildDisplaySections({
      groupBy: 'group',
      groups,
      tasks,
      members,
    });
    expect(sections).toHaveLength(2);
    expect(sections[0].tasks.map((t) => t.id)).toEqual(['t1']);
    expect(sections[1].tasks.map((t) => t.id)).toEqual(['t2']);
  });

  it('groups by owner including unassigned', () => {
    const sections = buildDisplaySections({
      groupBy: 'owner',
      groups,
      tasks,
      members,
    });
    expect(sections.find((s) => s.id === 'owner:u1')?.tasks).toHaveLength(1);
    expect(sections.find((s) => s.id === 'owner:unassigned')?.tasks).toHaveLength(1);
  });

  it('computes midpoint positions cleanly', () => {
    const items = [
      { id: 'a', position: 1000 },
      { id: 'b', position: 2000 },
      { id: 'c', position: 3000 },
    ];
    expect(computeMidPosition(items, 0)).toBe(0);
    expect(computeMidPosition(items, 1)).toBe(1500);
    expect(computeMidPosition(items, 3)).toBe(4000);
  });
});
