import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  createWelcomeTasks,
  DEFAULT_SETTINGS,
  getLocalDateStr,
  rolloverUnfinishedTasks,
} from '../shared/taskLogic';
import type { AppSettings, Task } from '../shared/types';

interface TaskDataFile {
  version: number;
  tasks: Task[];
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  renameSync(tmpPath, filePath);
}

export class LocalStore {
  private readonly dataPath: string;
  private readonly settingsPath: string;
  private tasks: Task[] = [];
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private lastKnownDate: string;

  constructor(userDataDir: string) {
    this.dataPath = path.join(userDataDir, 'data.json');
    this.settingsPath = path.join(userDataDir, 'settings.json');
    this.lastKnownDate = getLocalDateStr();
    this.loadAll();
  }

  private loadAll(): void {
    this.settings = this.loadSettingsFromDisk();
    const todayStr = getLocalDateStr();
    this.lastKnownDate = todayStr;

    if (!existsSync(this.dataPath)) {
      this.tasks = createWelcomeTasks(todayStr);
      this.saveTasks(this.tasks);
      return;
    }

    try {
      const raw = readFileSync(this.dataPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<TaskDataFile>;
      const loaded = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      const rolled = rolloverUnfinishedTasks(loaded, todayStr);
      this.tasks = rolled.tasks;
      if (rolled.changed) {
        this.saveTasks(this.tasks);
      }
    } catch (err) {
      console.error('[LocalStore] Corrupted data.json, backing up and resetting:', err);
      try {
        renameSync(this.dataPath, `${this.dataPath}.corrupt.${Date.now()}`);
      } catch {
        // ignore backup failure
      }
      this.tasks = [];
      this.saveTasks(this.tasks);
    }
  }

  private loadSettingsFromDisk(): AppSettings {
    if (!existsSync(this.settingsPath)) {
      atomicWriteJson(this.settingsPath, DEFAULT_SETTINGS);
      return { ...DEFAULT_SETTINGS };
    }
    try {
      const raw = readFileSync(this.settingsPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        glassOpacity:
          typeof parsed.glassOpacity === 'number'
            ? Math.min(0.88, Math.max(0.18, parsed.glassOpacity))
            : DEFAULT_SETTINGS.glassOpacity,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  public getTasks(): Task[] {
    return this.tasks;
  }

  public saveTasks(tasks: Task[]): void {
    this.tasks = tasks;
    const payload: TaskDataFile = { version: 1, tasks };
    atomicWriteJson(this.dataPath, payload);
  }

  public getSettings(): AppSettings {
    return this.settings;
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.settings = {
      ...this.settings,
      ...patch,
    };
    atomicWriteJson(this.settingsPath, this.settings);
    return this.settings;
  }

  public getTodayDate(): string {
    return this.lastKnownDate;
  }

  /**
   * Checks whether the local calendar day has advanced (e.g. past 00:00).
   * If so, rolls over unfinished tasks and persists immediately.
   */
  public checkMidnightRollover(): { rolled: boolean; tasks: Task[]; todayStr: string } {
    const nowDate = getLocalDateStr();
    if (nowDate === this.lastKnownDate) {
      return { rolled: false, tasks: this.tasks, todayStr: nowDate };
    }
    this.lastKnownDate = nowDate;
    const result = rolloverUnfinishedTasks(this.tasks, nowDate);
    this.tasks = result.tasks;
    if (result.changed) {
      this.saveTasks(this.tasks);
    }
    return { rolled: true, tasks: this.tasks, todayStr: nowDate };
  }
}
