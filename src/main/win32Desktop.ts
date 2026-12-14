import type { BrowserWindow } from 'electron';

const GWL_EXSTYLE = -20;
const GWLP_HWNDPARENT = -8;
const WS_EX_TOOLWINDOW = 0x00000080n;
const WS_EX_APPWINDOW = 0x00040000n;

const HWND_BOTTOM = 1n;
const HWND_NOTOPMOST = -2n;
const SWP_NOSIZE = 0x0001;
const SWP_NOMOVE = 0x0002;
const SWP_NOACTIVATE = 0x0010;
const SWP_FRAMECHANGED = 0x0020;

interface User32Api {
  FindWindowW: (cls: string | null, title: string | null) => bigint;
  FindWindowExW: (parent: bigint, after: bigint, cls: string | null, title: string | null) => bigint;
  GetWindowLongPtrW: (hwnd: bigint, index: number) => bigint;
  SetWindowLongPtrW: (hwnd: bigint, index: number, value: bigint) => bigint;
  SetWindowPos: (
    hwnd: bigint,
    insertAfter: bigint,
    x: number,
    y: number,
    cx: number,
    cy: number,
    flags: number
  ) => boolean;
}

let cachedUser32: User32Api | null = null;
let loadAttempted = false;

function getUser32(): User32Api | null {
  if (process.platform !== 'win32') return null;
  if (loadAttempted) return cachedUser32;
  loadAttempted = true;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    cachedUser32 = {
      FindWindowW: user32.func('uint64 __stdcall FindWindowW(str16 lpClassName, str16 lpWindowName)'),
      FindWindowExW: user32.func(
        'uint64 __stdcall FindWindowExW(uint64 hWndParent, uint64 hWndChildAfter, str16 lpszClass, str16 lpszWindow)'
      ),
      GetWindowLongPtrW: user32.func('int64 __stdcall GetWindowLongPtrW(uint64 hWnd, int nIndex)'),
      SetWindowLongPtrW: user32.func(
        'int64 __stdcall SetWindowLongPtrW(uint64 hWnd, int nIndex, int64 dwNewLong)'
      ),
      SetWindowPos: user32.func(
        'bool __stdcall SetWindowPos(uint64 hWnd, int64 hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)'
      ),
    };
  } catch (err) {
    console.error('[win32Desktop] Failed to load user32 via koffi:', err);
    cachedUser32 = null;
  }

  return cachedUser32;
}

function getHwnd(win: BrowserWindow): bigint | null {
  if (win.isDestroyed()) return null;
  const buf = win.getNativeWindowHandle();
  if (buf.length >= 8) {
    return buf.readBigUInt64LE(0);
  }
  return BigInt(buf.readUInt32LE(0));
}

/**
 * Locates the Windows desktop shell host (Progman or WorkerW holding SHELLDLL_DefView).
 * Compatible with Windows 10 and Windows 11 24H2/25H2 (Build 26xxx).
 */
function findDesktopOwnerHwnd(api: User32Api): bigint {
  const progman = api.FindWindowW('Progman', null);
  if (progman !== 0n) {
    const defView = api.FindWindowExW(progman, 0n, 'SHELLDLL_DefView', null);
    if (defView !== 0n) {
      return progman;
    }
  }

  // Fallback: walk top-level WorkerW windows to find the one hosting SHELLDLL_DefView
  let worker = api.FindWindowExW(0n, 0n, 'WorkerW', null);
  let guard = 0;
  while (worker !== 0n && guard < 64) {
    const defView = api.FindWindowExW(worker, 0n, 'SHELLDLL_DefView', null);
    if (defView !== 0n) {
      return worker;
    }
    worker = api.FindWindowExW(0n, worker, 'WorkerW', null);
    guard++;
  }

  return progman;
}

/**
 * Hides the window from Taskbar and Alt+Tab via WS_EX_TOOLWINDOW.
 */
export function applyToolWindowStyle(win: BrowserWindow): void {
  const api = getUser32();
  const hwnd = getHwnd(win);
  if (!api || !hwnd) return;

  try {
    const exStyle = api.GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    const nextStyle = (exStyle | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
    if (nextStyle !== exStyle) {
      api.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, nextStyle);
      api.SetWindowPos(hwnd, 0n, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }
  } catch (err) {
    console.error('[win32Desktop] applyToolWindowStyle failed:', err);
  }
}

/**
 * Pins the window to the desktop layer:
 * - Sets Progman/WorkerW as owner (GWLP_HWNDPARENT) so Win+D does not minimize it.
 * - Keeps it a top-level transparent window (preserves smooth drag, shadows, input).
 * - Sends Z-order to HWND_BOTTOM so normal apps cleanly appear above it.
 */
export function applyDesktopMode(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  win.setAlwaysOnTop(false);

  const api = getUser32();
  const hwnd = getHwnd(win);
  if (!api || !hwnd) return;

  try {
    applyToolWindowStyle(win);
    const owner = findDesktopOwnerHwnd(api);
    if (owner !== 0n) {
      api.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, owner);
    }
    api.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  } catch (err) {
    console.error('[win32Desktop] applyDesktopMode failed:', err);
  }
}

/**
 * Pushes the window cleanly to the bottom of the Z-order without stealing focus.
 */
export function sendWindowToBottom(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const api = getUser32();
  const hwnd = getHwnd(win);
  if (!api || !hwnd) return;

  try {
    api.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  } catch {
    // ignore transient Win32 errors
  }
}

/**
 * Detaches from desktop owner and floats always-on-top above regular windows.
 */
export function applyFloatingMode(win: BrowserWindow): void {
  if (win.isDestroyed()) return;

  const api = getUser32();
  const hwnd = getHwnd(win);
  if (api && hwnd) {
    try {
      applyToolWindowStyle(win);
      api.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0n);
      api.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    } catch (err) {
      console.error('[win32Desktop] applyFloatingMode cleanup failed:', err);
    }
  }

  win.setAlwaysOnTop(true, 'floating');
}
