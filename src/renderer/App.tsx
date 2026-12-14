import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createTask,
  DEFAULT_SETTINGS,
  deleteTaskById,
  getDayProgress,
  getLocalDateStr,
  promoteTaskToDate,
  reorderTasksByIds,
  restoreTask,
  toggleTaskCompletion,
  toggleTaskImportant,
  updateTaskTitle,
} from '../shared/taskLogic';
import type {
  AppSettings,
  GlassTheme,
  Task,
  ViewTab,
  WallpaperState,
  WindowGeometrySync,
} from '../shared/types';
import { HeaderBar } from './components/HeaderBar';
import { LiquidGlassShell } from './components/LiquidGlassShell';
import { MiniPillView } from './components/MiniPillView';
import { SettingsPopover } from './components/SettingsPopover';
import { TodayView } from './components/TodayView';
import { WeekView } from './components/WeekView';

const DEFAULT_WALLPAPER: WallpaperState = {
  imageUrl: null,
  fallbackColor: 'rgb(38, 62, 92)',
  wallpaperStyle: 'fill',
  version: 0,
};

const DEFAULT_GEOMETRY: WindowGeometrySync = {
  windowBounds: { x: 100, y: 100, width: 372, height: 548 },
  displayBounds: { x: 0, y: 0, width: 1920, height: 1080 },
  scaleFactor: 1,
};

export const App: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [wallpaper, setWallpaper] = useState<WallpaperState>(DEFAULT_WALLPAPER);
  const [geometry, setGeometry] = useState<WindowGeometrySync>(DEFAULT_GEOMETRY);
  const [todayStr, setTodayStr] = useState<string>(() => getLocalDateStr());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const [undoTask, setUndoTask] = useState<Task | null>(null);

  const quickAddInputRef = useRef<HTMLInputElement | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const prevThemeRef = useRef<GlassTheme>(DEFAULT_SETTINGS.theme);

  // Apply theme & live glass optical tokens to root element
  useEffect(() => {
    const root = document.documentElement;
    const themeChanged = prevThemeRef.current !== settings.theme;
    if (themeChanged) {
      root.classList.add('theme-switching');
      void root.offsetHeight;
    }

    root.setAttribute('data-theme', settings.theme);
    root.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    const darkAlpha = Math.min(0.88, Number((settings.glassOpacity + 0.14).toFixed(2)));
    root.style.setProperty('--glass-opacity-dark', String(darkAlpha));
    root.style.setProperty(
      '--wp-layer-opacity',
      settings.windowMode === 'desktop' ? '0.94' : '0.68'
    );

    prevThemeRef.current = settings.theme;
    if (themeChanged) {
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    }
  }, [settings.theme, settings.glassOpacity, settings.windowMode]);

  // Bootstrap & IPC event subscriptions
  useEffect(() => {
    let active = true;
    void window.glassTodo.getBootstrap().then((payload) => {
      if (!active) return;
      setTasks(payload.tasks);
      setSettings(payload.settings);
      setWallpaper(payload.wallpaper);
      setGeometry(payload.geometry);
      setTodayStr(payload.todayStr);
      prevThemeRef.current = payload.settings.theme;
      setReady(true);
    });

    const unsubGeo = window.glassTodo.onGeometryChanged((geo) => setGeometry(geo));
    const unsubWp = window.glassTodo.onWallpaperChanged((wp) => setWallpaper(wp));
    const unsubRollover = window.glassTodo.onTasksRolledOver((payload) => {
      setTasks(payload.tasks);
      setTodayStr(payload.todayStr);
    });
    const unsubSettings = window.glassTodo.onSettingsChanged((next) => {
      setSettings(next);
      if (next.collapsed) setSettingsOpen(false);
    });
    const unsubFocus = window.glassTodo.onFocusQuickAdd(() => {
      setTimeout(() => {
        quickAddInputRef.current?.focus();
      }, 60);
    });

    return () => {
      active = false;
      unsubGeo();
      unsubWp();
      unsubRollover();
      unsubSettings();
      unsubFocus();
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      completingTimersRef.current.forEach((timer) => clearTimeout(timer));
      completingTimersRef.current.clear();
    };
  }, []);

  // Close settings popover on Escape
  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen]);

  const commitTasks = useCallback((updater: (prev: Task[]) => Task[]) => {
    setTasks((prev) => {
      const next = updater(prev);
      void window.glassTodo.saveTasks(next);
      return next;
    });
  }, []);

  const patchSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    void window.glassTodo.updateSettings(patch);
  }, []);

  const handleAddTodayTask = useCallback(
    (title: string, important: boolean) => {
      commitTasks((prev) => [
        ...prev,
        createTask({
          title,
          scope: 'day',
          scheduledDate: todayStr,
          todayStr,
          important,
          existingTasks: prev,
        }),
      ]);
    },
    [commitTasks, todayStr]
  );

  const handleAddDayTask = useCallback(
    (title: string, dateStr: string, important: boolean) => {
      commitTasks((prev) => [
        ...prev,
        createTask({
          title,
          scope: 'day',
          scheduledDate: dateStr,
          todayStr,
          important,
          existingTasks: prev,
        }),
      ]);
    },
    [commitTasks, todayStr]
  );

  const handleAddWeekPoolTask = useCallback(
    (title: string, important: boolean) => {
      commitTasks((prev) => [
        ...prev,
        createTask({
          title,
          scope: 'week',
          todayStr,
          important,
          existingTasks: prev,
        }),
      ]);
    },
    [commitTasks, todayStr]
  );

  const handleToggleComplete = useCallback(
    (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;

      // Cancel pending completion if user rapidly re-clicks
      const pendingTimer = completingTimersRef.current.get(taskId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        completingTimersRef.current.delete(taskId);
        setCompletingIds((prev) => {
          const next = new Set(prev);
          next.delete(taskId);
          return next;
        });
        return;
      }

      // Unchecking happens immediately
      if (target.completed) {
        commitTasks((prev) => toggleTaskCompletion(prev, taskId));
        return;
      }

      // Checking off shows crisp checkmark + strikethrough animation for 340ms before moving to Completed
      setCompletingIds((prev) => {
        const next = new Set(prev);
        next.add(taskId);
        return next;
      });

      const timer = setTimeout(() => {
        completingTimersRef.current.delete(taskId);
        setCompletingIds((prev) => {
          const next = new Set(prev);
          next.delete(taskId);
          return next;
        });
        commitTasks((prev) => toggleTaskCompletion(prev, taskId));
      }, 340);

      completingTimersRef.current.set(taskId, timer);
    },
    [tasks, commitTasks]
  );

  const handleToggleImportant = useCallback(
    (taskId: string) => {
      commitTasks((prev) => toggleTaskImportant(prev, taskId));
    },
    [commitTasks]
  );

  const handleEditTitle = useCallback(
    (taskId: string, newTitle: string) => {
      commitTasks((prev) => updateTaskTitle(prev, taskId, newTitle));
    },
    [commitTasks]
  );

  const handleDeleteTask = useCallback(
    (taskId: string) => {
      let deletedTask: Task | null = null;
      commitTasks((prev) => {
        const { tasks: next, removed } = deleteTaskById(prev, taskId);
        deletedTask = removed;
        return next;
      });
      if (deletedTask) {
        setUndoTask(deletedTask);
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        undoTimerRef.current = setTimeout(() => {
          setUndoTask(null);
        }, 4200);
      }
    },
    [commitTasks]
  );

  const handleUndoDelete = useCallback(() => {
    if (!undoTask) return;
    const toRestore = undoTask;
    setUndoTask(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    commitTasks((prev) => restoreTask(prev, toRestore));
  }, [undoTask, commitTasks]);

  const handleReorderActive = useCallback(
    (orderedIds: string[]) => {
      commitTasks((prev) => reorderTasksByIds(prev, orderedIds));
    },
    [commitTasks]
  );

  const handlePromoteToToday = useCallback(
    (taskId: string) => {
      commitTasks((prev) => promoteTaskToDate(prev, taskId, todayStr));
    },
    [commitTasks, todayStr]
  );

  const handleCollapseToggle = useCallback((collapsed: boolean) => {
    setSettingsOpen(false);
    void window.glassTodo.setCollapsed(collapsed).then((next) => setSettings(next));
  }, []);

  const handleToggleWindowMode = useCallback(() => {
    const nextMode = settings.windowMode === 'desktop' ? 'floating' : 'desktop';
    void window.glassTodo.setWindowMode(nextMode).then((next) => setSettings(next));
  }, [settings.windowMode]);

  if (!ready) {
    return null;
  }

  const todayProgress = getDayProgress(tasks, todayStr);

  return (
    <LiquidGlassShell
      collapsed={settings.collapsed}
      locked={settings.locked}
      wallpaper={wallpaper}
      geometry={geometry}
    >
      {settings.collapsed ? (
        <MiniPillView
          progress={todayProgress}
          locked={settings.locked}
          geometry={geometry}
          onExpand={() => handleCollapseToggle(false)}
        />
      ) : (
        <div className="glass-content">
          <HeaderBar
            activeTab={settings.activeTab}
            windowMode={settings.windowMode}
            locked={settings.locked}
            settingsOpen={settingsOpen}
            onTabChange={(tab: ViewTab) => patchSettings({ activeTab: tab })}
            onToggleWindowMode={handleToggleWindowMode}
            onCollapse={() => handleCollapseToggle(true)}
            onToggleSettings={() => setSettingsOpen((v) => !v)}
          />

          {settings.activeTab === 'today' ? (
            <TodayView
              tasks={tasks}
              todayStr={todayStr}
              completingIds={completingIds}
              completedExpanded={settings.completedExpanded}
              quickAddInputRef={quickAddInputRef}
              onAddTask={handleAddTodayTask}
              onToggleComplete={handleToggleComplete}
              onToggleImportant={handleToggleImportant}
              onEditTitle={handleEditTitle}
              onDelete={handleDeleteTask}
              onReorderActive={handleReorderActive}
              onToggleCompletedExpanded={() =>
                patchSettings({ completedExpanded: !settings.completedExpanded })
              }
            />
          ) : (
            <WeekView
              tasks={tasks}
              todayStr={todayStr}
              completingIds={completingIds}
              quickAddInputRef={quickAddInputRef}
              onAddDayTask={handleAddDayTask}
              onAddWeekPoolTask={handleAddWeekPoolTask}
              onToggleComplete={handleToggleComplete}
              onToggleImportant={handleToggleImportant}
              onEditTitle={handleEditTitle}
              onDelete={handleDeleteTask}
              onPromoteToToday={handlePromoteToToday}
            />
          )}

          {settingsOpen && (
            <SettingsPopover
              settings={settings}
              onChangeTheme={(theme) => patchSettings({ theme })}
              onChangeOpacity={(glassOpacity) => patchSettings({ glassOpacity })}
              onToggleLocked={() => patchSettings({ locked: !settings.locked })}
              onToggleAutoStart={() => patchSettings({ autoStart: !settings.autoStart })}
              onHideToTray={() => void window.glassTodo.hideToTray()}
              onRefreshWallpaper={() => void window.glassTodo.refreshWallpaper()}
              onClose={() => setSettingsOpen(false)}
            />
          )}

          {undoTask && (
            <div className="undo-toast" role="status" aria-live="polite">
              <span className="undo-text">已删除「{undoTask.title}」</span>
              <button type="button" className="undo-btn" onClick={handleUndoDelete}>
                撤销
              </button>
            </div>
          )}
        </div>
      )}
    </LiquidGlassShell>
  );
};
