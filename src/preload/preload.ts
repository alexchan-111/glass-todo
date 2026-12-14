import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppBootstrapPayload,
  AppSettings,
  GlassTodoApi,
  Task,
  WallpaperState,
  WindowGeometrySync,
  WindowMode,
  WindowRect,
} from '../shared/types';

const api: GlassTodoApi = {
  getBootstrap: () => ipcRenderer.invoke('app:get-bootstrap') as Promise<AppBootstrapPayload>,
  saveTasks: (tasks: Task[]) => ipcRenderer.invoke('tasks:save', tasks) as Promise<{ ok: boolean }>,
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', patch) as Promise<AppSettings>,
  setCollapsed: (collapsed: boolean) =>
    ipcRenderer.invoke('window:set-collapsed', collapsed) as Promise<AppSettings>,
  setWindowMode: (mode: WindowMode) =>
    ipcRenderer.invoke('window:set-mode', mode) as Promise<AppSettings>,
  hideToTray: () => ipcRenderer.invoke('window:hide-to-tray') as Promise<void>,
  refreshWallpaper: () => ipcRenderer.invoke('wallpaper:refresh') as Promise<WallpaperState>,
  startResize: (_edge, bounds: WindowRect) => {
    ipcRenderer.send('window:set-bounds', bounds);
  },
  setWindowBounds: (bounds: WindowRect) => {
    ipcRenderer.send('window:set-bounds', bounds);
  },
  quitApp: () => ipcRenderer.invoke('app:quit') as Promise<void>,

  onGeometryChanged: (cb: (geo: WindowGeometrySync) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, geo: WindowGeometrySync) => cb(geo);
    ipcRenderer.on('window:geometry', listener);
    return () => ipcRenderer.removeListener('window:geometry', listener);
  },
  onWallpaperChanged: (cb: (wp: WallpaperState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, wp: WallpaperState) => cb(wp);
    ipcRenderer.on('wallpaper:changed', listener);
    return () => ipcRenderer.removeListener('wallpaper:changed', listener);
  },
  onTasksRolledOver: (cb: (payload: { tasks: Task[]; todayStr: string }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { tasks: Task[]; todayStr: string }
    ) => cb(payload);
    ipcRenderer.on('tasks:rolled-over', listener);
    return () => ipcRenderer.removeListener('tasks:rolled-over', listener);
  },
  onSettingsChanged: (cb: (settings: AppSettings) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: AppSettings) => cb(settings);
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.removeListener('settings:changed', listener);
  },
  onFocusQuickAdd: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('ui:focus-quick-add', listener);
    return () => ipcRenderer.removeListener('ui:focus-quick-add', listener);
  },
};

contextBridge.exposeInMainWorld('glassTodo', api);
