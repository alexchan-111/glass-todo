import type { AppSettings, Task, TaskScope } from './types';

const WEEKDAY_LABELS_CN = ['一', '二', '三', '四', '五', '六', '日'] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  glassOpacity: 0.54,
  windowMode: 'desktop',
  locked: false,
  collapsed: false,
  autoStart: true,
  hotkey: 'Alt+T',
  activeTab: 'today',
  completedExpanded: false,
  expandedBounds: null,
  pillPosition: null,
};

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Formats a Date into local YYYY-MM-DD (never UTC, avoids midnight drift in UTC+8).
 */
export function getLocalDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseLocalDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const a = parseLocalDateStr(fromDateStr);
  const b = parseLocalDateStr(toDateStr);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

/**
 * Returns ISO week string e.g. '2026-W51' (Monday-based week).
 */
export function getISOWeekKey(dateStr: string): string {
  const date = parseLocalDateStr(dateStr);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7; // Mon=1 .. Sun=7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${pad2(weekNo)}`;
}

export function getISOWeekNumber(weekKey: string): number {
  const parts = weekKey.split('-W');
  return Number(parts[1] ?? 1);
}

export interface WeekDayInfo {
  dateStr: string;
  weekdayIndex: number; // 0 (Mon) .. 6 (Sun)
  weekdayLabel: string; // '一' .. '日'
  dayNumber: number;
  monthNumber: number;
  isToday: boolean;
  isPast: boolean;
}

/**
 * Returns Monday..Sunday dates for the ISO week containing `anchorDateStr`.
 */
export function getWeekDaysForDate(anchorDateStr: string, todayStr: string): WeekDayInfo[] {
  const anchor = parseLocalDateStr(anchorDateStr);
  const dayNum = anchor.getDay() || 7; // Mon=1 .. Sun=7
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - (dayNum - 1));

  const days: WeekDayInfo[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const dateStr = getLocalDateStr(cur);
    days.push({
      dateStr,
      weekdayIndex: i,
      weekdayLabel: WEEKDAY_LABELS_CN[i],
      dayNumber: cur.getDate(),
      monthNumber: cur.getMonth() + 1,
      isToday: dateStr === todayStr,
      isPast: dateStr < todayStr,
    });
  }
  return days;
}

export function formatChineseDateHeader(dateStr: string): string {
  const d = parseLocalDateStr(dateStr);
  const dayNum = d.getDay() || 7;
  return `${d.getMonth() + 1}月${d.getDate()}日 · 周${WEEKDAY_LABELS_CN[dayNum - 1]}`;
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDateStr(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * Rolls over unfinished past daily tasks to `todayStr` and unfinished past weekly-pool tasks
 * to the current ISO week. Preserves `originalDate` and leaves completed & future tasks untouched.
 */
export function rolloverUnfinishedTasks(
  tasks: Task[],
  todayStr: string
): { tasks: Task[]; changed: boolean } {
  const currentWeekKey = getISOWeekKey(todayStr);
  let changed = false;

  const updated = tasks.map((task) => {
    if (task.completed) return task;

    if (task.scope === 'day' && task.scheduledDate && task.scheduledDate < todayStr) {
      changed = true;
      const originalDate = task.originalDate ?? task.scheduledDate;
      const daysLate = Math.max(1, diffDays(originalDate, todayStr));
      return {
        ...task,
        originalDate,
        scheduledDate: todayStr,
        weekKey: currentWeekKey,
        carriedOverCount: daysLate,
      };
    }

    if (task.scope === 'week' && task.weekKey < currentWeekKey) {
      changed = true;
      return {
        ...task,
        weekKey: currentWeekKey,
        carriedOverCount: Math.max(1, task.carriedOverCount + 1),
      };
    }

    return task;
  });

  return { tasks: updated, changed };
}

export interface CreateTaskInput {
  title: string;
  scope: TaskScope;
  scheduledDate?: string | null;
  todayStr: string;
  important?: boolean;
  existingTasks: Task[];
  id?: string;
  nowIso?: string;
}

export function createTask(input: CreateTaskInput): Task {
  const trimmed = input.title.trim();
  const scheduledDate = input.scope === 'day' ? (input.scheduledDate ?? input.todayStr) : null;
  const weekKey = getISOWeekKey(scheduledDate ?? input.todayStr);

  const siblingOrders = input.existingTasks
    .filter((t) =>
      input.scope === 'day'
        ? t.scope === 'day' && t.scheduledDate === scheduledDate && !t.completed
        : t.scope === 'week' && t.weekKey === weekKey && !t.completed
    )
    .map((t) => t.order);

  const nextOrder = siblingOrders.length > 0 ? Math.max(...siblingOrders) + 1 : 0;
  const generatedId =
    input.id ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  return {
    id: generatedId,
    title: trimmed,
    completed: false,
    completedAt: null,
    important: Boolean(input.important),
    scope: input.scope,
    scheduledDate,
    weekKey,
    originalDate: null,
    carriedOverCount: 0,
    order: nextOrder,
    createdAt: input.nowIso ?? new Date().toISOString(),
  };
}

export function toggleTaskCompletion(
  tasks: Task[],
  taskId: string,
  nowIso: string = new Date().toISOString()
): Task[] {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    const nextCompleted = !task.completed;
    return {
      ...task,
      completed: nextCompleted,
      completedAt: nextCompleted ? nowIso : null,
    };
  });
}

export function toggleTaskImportant(tasks: Task[], taskId: string): Task[] {
  return tasks.map((task) =>
    task.id === taskId ? { ...task, important: !task.important } : task
  );
}

export function updateTaskTitle(tasks: Task[], taskId: string, newTitle: string): Task[] {
  const trimmed = newTitle.trim();
  if (!trimmed) return tasks;
  return tasks.map((task) =>
    task.id === taskId ? { ...task, title: trimmed } : task
  );
}

export function deleteTaskById(tasks: Task[], taskId: string): { tasks: Task[]; removed: Task | null } {
  const target = tasks.find((t) => t.id === taskId) ?? null;
  if (!target) return { tasks, removed: null };
  return {
    tasks: tasks.filter((t) => t.id !== taskId),
    removed: target,
  };
}

export function restoreTask(tasks: Task[], task: Task): Task[] {
  if (tasks.some((t) => t.id === task.id)) return tasks;
  return [...tasks, task];
}

/**
 * Promotes a weekly-pool task or another day's task directly into Today's list.
 */
export function promoteTaskToDate(tasks: Task[], taskId: string, targetDateStr: string): Task[] {
  const targetWeekKey = getISOWeekKey(targetDateStr);
  const activeOrders = tasks
    .filter((t) => t.scope === 'day' && t.scheduledDate === targetDateStr && !t.completed)
    .map((t) => t.order);
  const nextOrder = activeOrders.length > 0 ? Math.max(...activeOrders) + 1 : 0;

  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      scope: 'day',
      scheduledDate: targetDateStr,
      weekKey: targetWeekKey,
      order: nextOrder,
    };
  });
}

export function moveTaskToWeekPool(tasks: Task[], taskId: string, weekKey: string): Task[] {
  const poolOrders = tasks
    .filter((t) => t.scope === 'week' && t.weekKey === weekKey && !t.completed)
    .map((t) => t.order);
  const nextOrder = poolOrders.length > 0 ? Math.max(...poolOrders) + 1 : 0;

  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      scope: 'week',
      scheduledDate: null,
      weekKey,
      order: nextOrder,
    };
  });
}

/**
 * Reorders active items according to a new ordered list of task IDs.
 */
export function reorderTasksByIds(tasks: Task[], orderedIds: string[]): Task[] {
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, idx) => orderMap.set(id, idx));

  return tasks.map((task) => {
    const nextOrder = orderMap.get(task.id);
    if (nextOrder === undefined) return task;
    return { ...task, order: nextOrder };
  });
}

export function sortActiveTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function sortCompletedTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const timeA = a.completedAt ?? a.createdAt;
    const timeB = b.completedAt ?? b.createdAt;
    return timeB.localeCompare(timeA);
  });
}

export function getDayTasks(tasks: Task[], dateStr: string): { active: Task[]; completed: Task[] } {
  const matching = tasks.filter((t) => t.scope === 'day' && t.scheduledDate === dateStr);
  return {
    active: sortActiveTasks(matching.filter((t) => !t.completed)),
    completed: sortCompletedTasks(matching.filter((t) => t.completed)),
  };
}

export function getWeekPoolTasks(tasks: Task[], weekKey: string): { active: Task[]; completed: Task[] } {
  const matching = tasks.filter((t) => t.scope === 'week' && t.weekKey === weekKey);
  return {
    active: sortActiveTasks(matching.filter((t) => !t.completed)),
    completed: sortCompletedTasks(matching.filter((t) => t.completed)),
  };
}

export interface ProgressStats {
  completed: number;
  total: number;
  percent: number;
}

export function getDayProgress(tasks: Task[], dateStr: string): ProgressStats {
  const matching = tasks.filter((t) => t.scope === 'day' && t.scheduledDate === dateStr);
  const completed = matching.filter((t) => t.completed).length;
  const total = matching.length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { completed, total, percent };
}

export function getWeeklyProgress(tasks: Task[], weekKey: string): ProgressStats {
  const matching = tasks.filter((t) => t.weekKey === weekKey);
  const completed = matching.filter((t) => t.completed).length;
  const total = matching.length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { completed, total, percent };
}

export function createWelcomeTasks(todayStr: string): Task[] {
  const weekKey = getISOWeekKey(todayStr);
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'welcome-1',
      title: '点击左侧圆圈体验打勾动画',
      completed: false,
      completedAt: null,
      important: true,
      scope: 'day',
      scheduledDate: todayStr,
      weekKey,
      originalDate: null,
      carriedOverCount: 0,
      order: 0,
      createdAt: nowIso,
    },
    {
      id: 'welcome-2',
      title: '双击任务可直接修改文字，拖拽可排序',
      completed: false,
      completedAt: null,
      important: false,
      scope: 'day',
      scheduledDate: todayStr,
      weekKey,
      originalDate: null,
      carriedOverCount: 0,
      order: 1,
      createdAt: nowIso,
    },
    {
      id: 'welcome-3',
      title: '在「本周」里规划这周目标并一键推入今日',
      completed: false,
      completedAt: null,
      important: false,
      scope: 'week',
      scheduledDate: null,
      weekKey,
      originalDate: null,
      carriedOverCount: 0,
      order: 0,
      createdAt: nowIso,
    },
  ];
}
