export type WindowMode = 'desktop' | 'floating';
export type GlassTheme = 'light' | 'dark';
export type ViewTab = 'today' | 'week';
export type TaskScope = 'day' | 'week';

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  completedAt: string | null;
  important: boolean;
  scope: TaskScope;
  scheduledDate: string | null; // YYYY-MM-DD (local time) when scope === 'day'
  weekKey: string;              // ISO week key e.g. '2026-W51'
  originalDate: string | null;  // First scheduled date before rollover
  carriedOverCount: number;     // Days/weeks rolled over (0 = not rolled over)
  order: number;
  createdAt: string;
}

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface AppSettings {
  theme: GlassTheme;
  glassOpacity: number;         // 0.18 to 0.88
  windowMode: WindowMode;
  locked: boolean;
  collapsed: boolean;
  autoStart: boolean;
  hotkey: string;               // e.g. 'Alt+T'
  activeTab: ViewTab;
  completedExpanded: boolean;
  expandedBounds: WindowRect | null;
  pillPosition: Point | null;
}

export interface WallpaperState {
  imageUrl: string | null;      // custom glass-wallpaper:// or data URL
  fallbackColor: string;        // CSS rgb(...) from Windows registry
  wallpaperStyle: 'fill' | 'fit' | 'stretch' | 'tile' | 'center' | 'span';
  version: number;
}

export interface WindowGeometrySync {
  windowBounds: WindowRect;
  displayBounds: WindowRect;
  scaleFactor: number;
}

export interface AppBootstrapPayload {
  tasks: Task[];
  settings: AppSettings;
  wallpaper: WallpaperState;
  geometry: WindowGeometrySync;
  todayStr: string;
}

export interface GlassTodoApi {
  getBootstrap: () => Promise<AppBootstrapPayload>;
  saveTasks: (tasks: Task[]) => Promise<{ ok: boolean }>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  setCollapsed: (collapsed: boolean) => Promise<AppSettings>;
  setWindowMode: (mode: WindowMode) => Promise<AppSettings>;
  hideToTray: () => Promise<void>;
  refreshWallpaper: () => Promise<WallpaperState>;
  startResize: (edge: ResizeEdge, bounds: WindowRect) => void;
  setWindowBounds: (bounds: WindowRect) => void;
  quitApp: () => Promise<void>;
  onGeometryChanged: (cb: (geo: WindowGeometrySync) => void) => () => void;
  onWallpaperChanged: (cb: (wp: WallpaperState) => void) => () => void;
  onTasksRolledOver: (cb: (payload: { tasks: Task[]; todayStr: string }) => void) => () => void;
  onSettingsChanged: (cb: (settings: AppSettings) => void) => () => void;
  onFocusQuickAdd: (cb: () => void) => () => void;
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

declare global {
  interface Window {
    glassTodo: GlassTodoApi;
  }
}
