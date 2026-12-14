import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  screen,
  Tray,
} from 'electron';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type {
  AppBootstrapPayload,
  AppSettings,
  Task,
  WindowGeometrySync,
  WindowMode,
  WindowRect,
} from '../shared/types';
import { LocalStore } from './store';
import { WallpaperService } from './wallpaper';
import {
  applyDesktopMode,
  applyFloatingMode,
  applyToolWindowStyle,
  sendWindowToBottom,
} from './win32Desktop';

// Must be registered before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'glass-wallpaper',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
    },
  },
]);

const DEFAULT_EXPANDED_W = 372; // 340 card + 16*2 shadow margin
const DEFAULT_EXPANDED_H = 548; // 516 card + 16*2 shadow margin
const MIN_EXPANDED_W = 312;
const MAX_EXPANDED_W = 560;
const MIN_EXPANDED_H = 380;
const MAX_EXPANDED_H = 860;

const PILL_W = 248; // 216 capsule + 16*2 shadow margin
const PILL_H = 78;  // 46 capsule + 16*2 shadow margin

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: LocalStore | null = null;
let wallpaperService: WallpaperService | null = null;
let isQuitting = false;
let boundsSaveTimer: ReturnType<typeof setTimeout> | null = null;
let midnightTimer: ReturnType<typeof setInterval> | null = null;
let registeredHotkey: string | null = null;

function resolveAssetPath(filename: string): string {
  if (app.isPackaged) {
    const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', 'assets', filename);
    if (existsSync(unpacked)) return unpacked;
    const direct = path.join(process.resourcesPath, 'assets', filename);
    if (existsSync(direct)) return direct;
  }
  return path.join(__dirname, '..', 'assets', filename);
}

function clampRectToWorkArea(rect: WindowRect): WindowRect {
  const display = screen.getDisplayMatching(rect);
  const wa = display.workArea;

  const width = Math.min(rect.width, wa.width);
  const height = Math.min(rect.height, wa.height);
  const minX = wa.x - 12;
  const maxX = wa.x + wa.width - width + 12;
  const minY = wa.y - 12;
  const maxY = wa.y + wa.height - height + 12;

  return {
    x: Math.round(Math.min(Math.max(rect.x, minX), Math.max(minX, maxX))),
    y: Math.round(Math.min(Math.max(rect.y, minY), Math.max(minY, maxY))),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function getDefaultExpandedBounds(): WindowRect {
  const primary = screen.getPrimaryDisplay();
  const wa = primary.workArea;
  return {
    x: Math.round(wa.x + wa.width - DEFAULT_EXPANDED_W - 20),
    y: Math.round(wa.y + 20),
    width: DEFAULT_EXPANDED_W,
    height: DEFAULT_EXPANDED_H,
  };
}

function getWindowGeometrySync(win: BrowserWindow): WindowGeometrySync {
  const wb = win.getBounds();
  const display = screen.getDisplayMatching(wb);
  return {
    windowBounds: { x: wb.x, y: wb.y, width: wb.width, height: wb.height },
    displayBounds: {
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
    },
    scaleFactor: display.scaleFactor,
  };
}

function broadcastGeometry(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('window:geometry', getWindowGeometrySync(mainWindow));
}

function broadcastSettings(settings: AppSettings): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('settings:changed', settings);
  rebuildTrayMenu();
}

function applyAutoStartSetting(enabled: boolean): void {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
    });
  } catch (err) {
    console.error('[main] setLoginItemSettings failed:', err);
  }
}

function applyWindowMode(win: BrowserWindow, mode: WindowMode): void {
  if (mode === 'desktop') {
    applyDesktopMode(win);
  } else {
    applyFloatingMode(win);
  }
}

function setCollapsedState(collapsed: boolean): AppSettings {
  if (!store || !mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Window not ready');
  }
  const current = store.getSettings();
  if (current.collapsed === collapsed) return current;

  const curBounds = mainWindow.getBounds();
  let patch: Partial<AppSettings>;

  if (collapsed) {
    const expandedBounds: WindowRect = {
      x: curBounds.x,
      y: curBounds.y,
      width: curBounds.width,
      height: curBounds.height,
    };
    const pillRect = clampRectToWorkArea({
      x: current.pillPosition?.x ?? expandedBounds.x + expandedBounds.width - PILL_W,
      y: current.pillPosition?.y ?? expandedBounds.y,
      width: PILL_W,
      height: PILL_H,
    });

    mainWindow.setMinimumSize(PILL_W, PILL_H);
    mainWindow.setBounds(pillRect, false);
    patch = {
      collapsed: true,
      expandedBounds,
      pillPosition: { x: pillRect.x, y: pillRect.y },
    };
  } else {
    const pillPosition = { x: curBounds.x, y: curBounds.y };
    const savedExpanded = current.expandedBounds ?? {
      x: curBounds.x + curBounds.width - DEFAULT_EXPANDED_W,
      y: curBounds.y,
      width: DEFAULT_EXPANDED_W,
      height: DEFAULT_EXPANDED_H,
    };
    const nextExpanded = clampRectToWorkArea({
      x: savedExpanded.x,
      y: savedExpanded.y,
      width: Math.min(MAX_EXPANDED_W, Math.max(MIN_EXPANDED_W, savedExpanded.width)),
      height: Math.min(MAX_EXPANDED_H, Math.max(MIN_EXPANDED_H, savedExpanded.height)),
    });

    mainWindow.setMinimumSize(MIN_EXPANDED_W, MIN_EXPANDED_H);
    mainWindow.setBounds(nextExpanded, false);
    patch = {
      collapsed: false,
      pillPosition,
      expandedBounds: nextExpanded,
    };
  }

  const updated = store.updateSettings(patch);
  broadcastGeometry();
  broadcastSettings(updated);
  return updated;
}

function scheduleSaveBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !store) return;
  if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
  boundsSaveTimer = setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return;
    const settings = store.getSettings();
    const b = mainWindow.getBounds();
    if (settings.collapsed) {
      store.updateSettings({ pillPosition: { x: b.x, y: b.y } });
    } else {
      store.updateSettings({
        expandedBounds: { x: b.x, y: b.y, width: b.width, height: b.height },
      });
    }
  }, 380);
}

function handleGlobalHotkey(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !store) return;
  const settings = store.getSettings();

  if (!mainWindow.isVisible()) {
    mainWindow.show();
    if (settings.collapsed) {
      setCollapsedState(false);
    }
    mainWindow.focus();
    mainWindow.webContents.send('ui:focus-quick-add');
    return;
  }

  if (settings.collapsed) {
    setCollapsedState(false);
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('ui:focus-quick-add');
    return;
  }

  if (mainWindow.isFocused()) {
    setCollapsedState(true);
  } else {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('ui:focus-quick-add');
  }
}

function registerAppHotkey(accelerator: string): void {
  if (registeredHotkey) {
    try {
      globalShortcut.unregister(registeredHotkey);
    } catch {
      // ignore
    }
    registeredHotkey = null;
  }
  const clean = accelerator.trim() || 'Alt+T';
  try {
    const ok = globalShortcut.register(clean, handleGlobalHotkey);
    if (ok) {
      registeredHotkey = clean;
    } else {
      console.warn(`[main] Could not register global shortcut: ${clean}`);
    }
  } catch (err) {
    console.warn(`[main] Invalid global shortcut ${clean}:`, err);
  }
}

function rebuildTrayMenu(): void {
  if (!tray || !store) return;
  const settings = store.getSettings();
  const isVisible = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible());

  const menu = Menu.buildFromTemplate([
    {
      label: isVisible ? '隐藏到托盘' : '显示 GlassTodo',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          if (settings.windowMode === 'desktop') applyDesktopMode(mainWindow);
          mainWindow.focus();
        }
        rebuildTrayMenu();
      },
    },
    {
      label: settings.collapsed ? '展开任务卡片' : '收起为迷你胶囊',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (!mainWindow.isVisible()) mainWindow.show();
        setCollapsedState(!settings.collapsed);
      },
    },
    { type: 'separator' },
    {
      label: '贴在桌面层',
      type: 'radio',
      checked: settings.windowMode === 'desktop',
      click: () => {
        if (!mainWindow || !store) return;
        applyWindowMode(mainWindow, 'desktop');
        broadcastSettings(store.updateSettings({ windowMode: 'desktop' }));
      },
    },
    {
      label: '悬浮置顶',
      type: 'radio',
      checked: settings.windowMode === 'floating',
      click: () => {
        if (!mainWindow || !store) return;
        applyWindowMode(mainWindow, 'floating');
        broadcastSettings(store.updateSettings({ windowMode: 'floating' }));
      },
    },
    { type: 'separator' },
    {
      label: '浅色清透玻璃',
      type: 'radio',
      checked: settings.theme === 'light',
      click: () => {
        if (!store) return;
        broadcastSettings(store.updateSettings({ theme: 'light' }));
      },
    },
    {
      label: '深色烟熏玻璃',
      type: 'radio',
      checked: settings.theme === 'dark',
      click: () => {
        if (!store) return;
        broadcastSettings(store.updateSettings({ theme: 'dark' }));
      },
    },
    { type: 'separator' },
    {
      label: '锁定位置防误拖',
      type: 'checkbox',
      checked: settings.locked,
      click: (item) => {
        if (!store) return;
        broadcastSettings(store.updateSettings({ locked: item.checked }));
      },
    },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: settings.autoStart,
      click: (item) => {
        if (!store) return;
        applyAutoStartSetting(item.checked);
        broadcastSettings(store.updateSettings({ autoStart: item.checked }));
      },
    },
    {
      label: '刷新壁纸玻璃折射',
      click: () => {
        if (!wallpaperService || !mainWindow || mainWindow.isDestroyed()) return;
        const wp = wallpaperService.readState();
        mainWindow.webContents.send('wallpaper:changed', wp);
      },
    },
    { type: 'separator' },
    {
      label: `快捷键唤出 (${settings.hotkey})`,
      enabled: false,
    },
    {
      label: '退出 GlassTodo',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function createTray(): void {
  const iconPath = resolveAssetPath('tray.png');
  const icon = existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip('GlassTodo · 苹果液态玻璃桌面清单');
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return;
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
    if (store.getSettings().collapsed) {
      setCollapsedState(false);
    }
    mainWindow.focus();
    rebuildTrayMenu();
  });

  rebuildTrayMenu();
}

function createMainWindow(): void {
  if (!store) return;
  const settings = store.getSettings();

  const initialExpanded = settings.expandedBounds
    ? clampRectToWorkArea(settings.expandedBounds)
    : getDefaultExpandedBounds();

  const initialBounds = settings.collapsed
    ? clampRectToWorkArea({
        x: settings.pillPosition?.x ?? initialExpanded.x + initialExpanded.width - PILL_W,
        y: settings.pillPosition?.y ?? initialExpanded.y,
        width: PILL_W,
        height: PILL_H,
      })
    : initialExpanded;

  const iconPath = resolveAssetPath('icon.png');

  mainWindow = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: settings.collapsed ? PILL_W : MIN_EXPANDED_W,
    minHeight: settings.collapsed ? PILL_H : MIN_EXPANDED_H,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false, // Handled smoothly via custom edge resize to prevent white flash
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#00000000',
    icon: existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return;
    applyToolWindowStyle(mainWindow);
    applyWindowMode(mainWindow, store.getSettings().windowMode);
    mainWindow.show();
    if (store.getSettings().windowMode === 'desktop') {
      sendWindowToBottom(mainWindow);
    }
    broadcastGeometry();
    rebuildTrayMenu();
  });

  mainWindow.on('move', () => {
    broadcastGeometry();
    scheduleSaveBounds();
  });

  mainWindow.on('resize', () => {
    broadcastGeometry();
    scheduleSaveBounds();
  });

  mainWindow.on('blur', () => {
    if (!mainWindow || !store) return;
    if (store.getSettings().windowMode === 'desktop') {
      sendWindowToBottom(mainWindow);
    }
  });

  // Guard against Win+D minimizing in desktop mode
  mainWindow.on('minimize', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return;
    if (store.getSettings().windowMode === 'desktop') {
      mainWindow.restore();
      applyDesktopMode(mainWindow);
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
      rebuildTrayMenu();
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-bootstrap', (): AppBootstrapPayload => {
    if (!store || !wallpaperService || !mainWindow) {
      throw new Error('App not initialized');
    }
    store.checkMidnightRollover();
    return {
      tasks: store.getTasks(),
      settings: store.getSettings(),
      wallpaper: wallpaperService.getState(),
      geometry: getWindowGeometrySync(mainWindow),
      todayStr: store.getTodayDate(),
    };
  });

  ipcMain.handle('tasks:save', (_event, tasks: Task[]) => {
    if (!store) return { ok: false };
    store.saveTasks(tasks);
    return { ok: true };
  });

  ipcMain.handle('settings:update', (_event, patch: Partial<AppSettings>) => {
    if (!store) throw new Error('Store not ready');
    const prev = store.getSettings();
    const updated = store.updateSettings(patch);

    if (patch.windowMode && patch.windowMode !== prev.windowMode && mainWindow) {
      applyWindowMode(mainWindow, patch.windowMode);
    }
    if (typeof patch.autoStart === 'boolean' && patch.autoStart !== prev.autoStart) {
      applyAutoStartSetting(patch.autoStart);
    }
    if (patch.hotkey && patch.hotkey !== prev.hotkey) {
      registerAppHotkey(patch.hotkey);
    }

    broadcastSettings(updated);
    return updated;
  });

  ipcMain.handle('window:set-collapsed', (_event, collapsed: boolean) => {
    return setCollapsedState(collapsed);
  });

  ipcMain.handle('window:set-mode', (_event, mode: WindowMode) => {
    if (!store || !mainWindow) throw new Error('Window not ready');
    applyWindowMode(mainWindow, mode);
    const updated = store.updateSettings({ windowMode: mode });
    broadcastSettings(updated);
    return updated;
  });

  ipcMain.handle('window:hide-to-tray', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
      rebuildTrayMenu();
    }
  });

  ipcMain.handle('wallpaper:refresh', () => {
    if (!wallpaperService) throw new Error('Wallpaper service not ready');
    const wp = wallpaperService.readState();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('wallpaper:changed', wp);
    }
    return wp;
  });

  ipcMain.on('window:set-bounds', (_event, bounds: WindowRect) => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return;
    const settings = store.getSettings();
    if (settings.locked) return;

    const clamped = settings.collapsed
      ? clampRectToWorkArea({
          x: bounds.x,
          y: bounds.y,
          width: PILL_W,
          height: PILL_H,
        })
      : {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.round(Math.min(MAX_EXPANDED_W, Math.max(MIN_EXPANDED_W, bounds.width))),
          height: Math.round(Math.min(MAX_EXPANDED_H, Math.max(MIN_EXPANDED_H, bounds.height))),
        };

    mainWindow.setBounds(clamped, false);
    broadcastGeometry();
    scheduleSaveBounds();
  });

  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

// Single-instance guard
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.isVisible()) mainWindow.show();
    if (store?.getSettings().collapsed) {
      setCollapsedState(false);
    }
    mainWindow.focus();
  });

  app.setName('GlassTodo');

  void app.whenReady().then(() => {
    store = new LocalStore(app.getPath('userData'));
    wallpaperService = new WallpaperService();

    // Serve desktop wallpaper smoothly through custom protocol (zero base64 overhead)
    protocol.handle('glass-wallpaper', () => {
      const img = wallpaperService?.readImageBuffer();
      if (!img) {
        return new Response(null, { status: 404 });
      }
      return new Response(new Uint8Array(img.data), {
        status: 200,
        headers: {
          'Content-Type': img.mimeType,
          'Cache-Control': 'no-store',
        },
      });
    });

    wallpaperService.startWatching((wp) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('wallpaper:changed', wp);
      }
    });

    registerIpcHandlers();
    createMainWindow();
    createTray();
    registerAppHotkey(store.getSettings().hotkey);
    applyAutoStartSetting(store.getSettings().autoStart);

    // Watch for display configuration changes (monitor plug/unplug, scaling)
    screen.on('display-metrics-changed', () => {
      broadcastGeometry();
    });

    // Live midnight rollover check every 30s
    midnightTimer = setInterval(() => {
      if (!store) return;
      const result = store.checkMidnightRollover();
      if (result.rolled && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('tasks:rolled-over', {
          tasks: result.tasks,
          todayStr: result.todayStr,
        });
      }
    }, 30_000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (midnightTimer) clearInterval(midnightTimer);
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    wallpaperService?.dispose();
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    // Keep tray alive unless explicitly quitting
    if (isQuitting) app.quit();
  });
}
