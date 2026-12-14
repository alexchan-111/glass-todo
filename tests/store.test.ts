import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalStore } from '../src/main/store';
import { getLocalDateStr } from '../src/shared/taskLogic';
import type { Task } from '../src/shared/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'glasstodo-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('LocalStore atomic persistence & rollover', () => {
  it('seeds welcome tasks on first run and persists settings updates', () => {
    const dir = makeTempDir();
    const store = new LocalStore(dir);

    expect(store.getTasks().length).toBeGreaterThanOrEqual(3);
    expect(existsSync(path.join(dir, 'data.json'))).toBe(true);
    expect(existsSync(path.join(dir, 'settings.json'))).toBe(true);

    const updated = store.updateSettings({ theme: 'dark', glassOpacity: 0.62, locked: true });
    expect(updated.theme).toBe('dark');
    expect(updated.glassOpacity).toBe(0.62);
    expect(updated.locked).toBe(true);

    // Reload from disk and verify persistence
    const reloaded = new LocalStore(dir);
    expect(reloaded.getSettings()).toMatchObject({
      theme: 'dark',
      glassOpacity: 0.62,
      locked: true,
    });
  });

  it('automatically rolls over yesterday unfinished tasks on startup', () => {
    const dir = makeTempDir();
    const today = getLocalDateStr();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = getLocalDateStr(yesterdayDate);

    const seedTasks: Task[] = [
      {
        id: 'old-unfinished',
        title: '昨天没写完的方案',
        completed: false,
        completedAt: null,
        important: true,
        scope: 'day',
        scheduledDate: yesterday,
        weekKey: '2026-W50',
        originalDate: null,
        carriedOverCount: 0,
        order: 0,
        createdAt: yesterdayDate.toISOString(),
      },
    ];

    writeFileSync(
      path.join(dir, 'data.json'),
      JSON.stringify({ version: 1, tasks: seedTasks }, null, 2),
      'utf8'
    );

    const store = new LocalStore(dir);
    const tasks = store.getTasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].scheduledDate).toBe(today);
    expect(tasks[0].originalDate).toBe(yesterday);
    expect(tasks[0].carriedOverCount).toBe(1);

    // Confirm rollover was persisted atomically to disk
    const persisted = JSON.parse(readFileSync(path.join(dir, 'data.json'), 'utf8'));
    expect(persisted.tasks[0].scheduledDate).toBe(today);
  });

  it('recovers gracefully if data.json is corrupted', () => {
    const dir = makeTempDir();
    writeFileSync(path.join(dir, 'data.json'), '{not valid json', 'utf8');

    const store = new LocalStore(dir);
    expect(store.getTasks()).toEqual([]);
  });
});
