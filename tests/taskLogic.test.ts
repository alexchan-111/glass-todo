import { describe, expect, it } from 'vitest';
import {
  createTask,
  deleteTaskById,
  formatChineseDateHeader,
  getDayProgress,
  getDayTasks,
  getISOWeekKey,
  getWeekDaysForDate,
  getWeeklyProgress,
  getWeekPoolTasks,
  moveTaskToWeekPool,
  promoteTaskToDate,
  reorderTasksByIds,
  restoreTask,
  rolloverUnfinishedTasks,
  toggleTaskCompletion,
  toggleTaskImportant,
  updateTaskTitle,
} from '../src/shared/taskLogic';
import type { Task } from '../src/shared/types';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? 't-1',
    title: overrides.title ?? 'Sample task',
    completed: overrides.completed ?? false,
    completedAt: overrides.completedAt ?? null,
    important: overrides.important ?? false,
    scope: overrides.scope ?? 'day',
    scheduledDate: overrides.scheduledDate === undefined ? '2026-12-14' : overrides.scheduledDate,
    weekKey: overrides.weekKey ?? '2026-W51',
    originalDate: overrides.originalDate ?? null,
    carriedOverCount: overrides.carriedOverCount ?? 0,
    order: overrides.order ?? 0,
    createdAt: overrides.createdAt ?? '2026-12-14T08:00:00.000Z',
  };
}

describe('Date and ISO week helpers', () => {
  it('computes ISO week keys correctly across week boundaries', () => {
    // 2026-12-14 is Monday of W51; 2026-12-13 is Sunday of W50
    expect(getISOWeekKey('2026-12-13')).toBe('2026-W50');
    expect(getISOWeekKey('2026-12-14')).toBe('2026-W51');
    expect(getISOWeekKey('2026-12-20')).toBe('2026-W51');
    expect(getISOWeekKey('2026-12-21')).toBe('2026-W52');
  });

  it('builds Monday-Sunday week days accurately', () => {
    const days = getWeekDaysForDate('2026-12-16', '2026-12-14');
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ dateStr: '2026-12-14', weekdayLabel: '一', isToday: true });
    expect(days[6]).toMatchObject({ dateStr: '2026-12-20', weekdayLabel: '日', isToday: false });
  });

  it('formats Chinese date header cleanly', () => {
    expect(formatChineseDateHeader('2026-12-14')).toBe('12月14日 · 周一');
    expect(formatChineseDateHeader('2026-12-20')).toBe('12月20日 · 周日');
  });
});

describe('rolloverUnfinishedTasks', () => {
  it('rolls over unfinished past daily tasks and preserves originalDate', () => {
    const tasks: Task[] = [
      makeTask({ id: 'past-unfinished', scheduledDate: '2026-12-12', weekKey: '2026-W50' }),
      makeTask({
        id: 'past-completed',
        scheduledDate: '2026-12-12',
        weekKey: '2026-W50',
        completed: true,
        completedAt: '2026-12-12T18:00:00.000Z',
      }),
      makeTask({ id: 'today-task', scheduledDate: '2026-12-14', weekKey: '2026-W51' }),
      makeTask({ id: 'future-task', scheduledDate: '2026-12-16', weekKey: '2026-W51' }),
    ];

    const { tasks: next, changed } = rolloverUnfinishedTasks(tasks, '2026-12-14');
    expect(changed).toBe(true);

    const rolled = next.find((t) => t.id === 'past-unfinished')!;
    expect(rolled.scheduledDate).toBe('2026-12-14');
    expect(rolled.weekKey).toBe('2026-W51');
    expect(rolled.originalDate).toBe('2026-12-12');
    expect(rolled.carriedOverCount).toBe(2);

    // Completed task stays on its original day for history
    const done = next.find((t) => t.id === 'past-completed')!;
    expect(done.scheduledDate).toBe('2026-12-12');
    expect(done.carriedOverCount).toBe(0);

    // Today & future tasks untouched
    expect(next.find((t) => t.id === 'today-task')!.carriedOverCount).toBe(0);
    expect(next.find((t) => t.id === 'future-task')!.scheduledDate).toBe('2026-12-16');
  });

  it('keeps the very first originalDate across multiple consecutive rollovers', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'multi',
        scheduledDate: '2026-12-14',
        originalDate: '2026-12-11',
        carriedOverCount: 3,
      }),
    ];

    const { tasks: next, changed } = rolloverUnfinishedTasks(tasks, '2026-12-15');
    expect(changed).toBe(true);
    expect(next[0].originalDate).toBe('2026-12-11');
    expect(next[0].scheduledDate).toBe('2026-12-15');
    expect(next[0].carriedOverCount).toBe(4);
  });

  it('rolls over unfinished previous-week pool items into current week', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'old-pool',
        scope: 'week',
        scheduledDate: null,
        weekKey: '2026-W50',
      }),
      makeTask({
        id: 'old-pool-done',
        scope: 'week',
        scheduledDate: null,
        weekKey: '2026-W50',
        completed: true,
        completedAt: '2026-12-13T10:00:00.000Z',
      }),
    ];

    const { tasks: next, changed } = rolloverUnfinishedTasks(tasks, '2026-12-14');
    expect(changed).toBe(true);
    expect(next.find((t) => t.id === 'old-pool')!.weekKey).toBe('2026-W51');
    expect(next.find((t) => t.id === 'old-pool')!.carriedOverCount).toBe(1);
    expect(next.find((t) => t.id === 'old-pool-done')!.weekKey).toBe('2026-W50');
  });
});

describe('Daily & weekly task mutations and progress', () => {
  it('promotes a weekly pool task to Today and computes weekly progress accurately', () => {
    const today = '2026-12-14';
    const t1 = createTask({
      id: 't1',
      title: '完成周报',
      scope: 'day',
      todayStr: today,
      existingTasks: [],
    });
    const t2 = createTask({
      id: 't2',
      title: '整理架构文档',
      scope: 'week',
      todayStr: today,
      existingTasks: [t1],
      important: true,
    });

    let tasks = [t1, t2];
    expect(getWeekPoolTasks(tasks, '2026-W51').active).toHaveLength(1);
    expect(getDayTasks(tasks, today).active).toHaveLength(1);

    tasks = promoteTaskToDate(tasks, 't2', today);
    expect(getWeekPoolTasks(tasks, '2026-W51').active).toHaveLength(0);
    expect(getDayTasks(tasks, today).active.map((t) => t.id)).toEqual(['t1', 't2']);

    tasks = toggleTaskCompletion(tasks, 't1', '2026-12-14T10:00:00.000Z');
    expect(getDayProgress(tasks, today)).toEqual({ completed: 1, total: 2, percent: 50 });
    expect(getWeeklyProgress(tasks, '2026-W51')).toEqual({ completed: 1, total: 2, percent: 50 });

    // Move back to week pool
    tasks = moveTaskToWeekPool(tasks, 't2', '2026-W51');
    expect(getWeekPoolTasks(tasks, '2026-W51').active).toHaveLength(1);
    expect(getWeeklyProgress(tasks, '2026-W51')).toEqual({ completed: 1, total: 2, percent: 50 });
  });

  it('supports inline edit, importance toggle, drag reorder, delete and undo restore', () => {
    const today = '2026-12-14';
    const a = createTask({ id: 'a', title: 'A', scope: 'day', todayStr: today, existingTasks: [] });
    const b = createTask({ id: 'b', title: 'B', scope: 'day', todayStr: today, existingTasks: [a] });
    const c = createTask({ id: 'c', title: 'C', scope: 'day', todayStr: today, existingTasks: [a, b] });

    let tasks = [a, b, c];
    tasks = reorderTasksByIds(tasks, ['c', 'a', 'b']);
    expect(getDayTasks(tasks, today).active.map((t) => t.id)).toEqual(['c', 'a', 'b']);

    tasks = updateTaskTitle(tasks, 'a', 'Updated A');
    tasks = toggleTaskImportant(tasks, 'a');
    expect(tasks.find((t) => t.id === 'a')).toMatchObject({ title: 'Updated A', important: true });

    const { tasks: afterDelete, removed } = deleteTaskById(tasks, 'b');
    expect(removed?.id).toBe('b');
    expect(afterDelete).toHaveLength(2);

    const restored = restoreTask(afterDelete, removed!);
    expect(restored).toHaveLength(3);
  });
});
