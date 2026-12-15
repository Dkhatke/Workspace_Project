import { describe, expect, it } from 'vitest';
import {
  formatDueDate,
  formatTimelineRange,
  getTimelineVariant,
  isTaskOverdue,
  todayIsoDate,
} from './dates';

describe('dates utilities', () => {
  it('formats due date cleanly', () => {
    expect(formatDueDate('2026-12-14')).toBe('Dec 14');
    expect(formatDueDate(null)).toBe('');
  });

  it('detects overdue tasks excluding done status', () => {
    expect(isTaskOverdue('2020-01-01', 'todo')).toBe(true);
    expect(isTaskOverdue('2020-01-01', 'working')).toBe(true);
    expect(isTaskOverdue('2020-01-01', 'stuck')).toBe(true);
    expect(isTaskOverdue('2020-01-01', 'done')).toBe(false);
    expect(isTaskOverdue('2099-12-31', 'todo')).toBe(false);
    expect(isTaskOverdue(null, 'todo')).toBe(false);
  });

  it('collapses same-month timeline ranges', () => {
    expect(formatTimelineRange('2026-12-14', '2026-12-15')).toBe('Dec 14 - 15');
    expect(formatTimelineRange('2026-12-28', '2027-01-04')).toBe('Dec 28 - Jan 4');
    expect(formatTimelineRange('2026-12-14', '2026-12-14')).toBe('Dec 14');
    expect(formatTimelineRange(null, null)).toBe('');
  });

  it('computes timeline pill variant accurately', () => {
    const today = todayIsoDate();
    expect(getTimelineVariant(today, today, 'todo')).toBe('active');
    expect(getTimelineVariant('2099-01-01', '2099-01-05', 'todo')).toBe('upcoming');
    expect(getTimelineVariant('2020-01-01', '2020-01-05', 'working')).toBe(
      'ended_overdue',
    );
    expect(getTimelineVariant('2020-01-01', '2020-01-05', 'done')).toBe(
      'ended_done',
    );
  });
});
