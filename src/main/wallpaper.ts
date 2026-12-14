import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import type { WallpaperState } from '../shared/types';

function queryRegValue(keyPath: string, valueName: string): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const output = execFileSync('reg', ['query', keyPath, '/v', valueName], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 2500,
    });
    const line = output
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.toLowerCase().startsWith(valueName.toLowerCase()));
    if (!line) return null;
    const match = line.match(/REG_\w+\s+(.*)$/);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function mapWallpaperStyle(styleCode: string | null, tileCode: string | null): WallpaperState['wallpaperStyle'] {
  if (tileCode === '1') return 'tile';
  switch (styleCode) {
    case '10':
      return 'fill';
    case '6':
      return 'fit';
    case '2':
      return 'stretch';
    case '22':
      return 'span';
    case '0':
      return 'center';
    default:
      return 'fill';
  }
}

function parseRgbColor(raw: string | null): string {
  if (!raw) return 'rgb(32, 46, 68)';
  const parts = raw.trim().split(/\s+/).map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return `rgb(${parts[0]}, ${parts[1]}, ${parts[2]})`;
  }
  return 'rgb(32, 46, 68)';
}

function detectMimeType(buf: Buffer): string {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp';
  }
  return 'image/jpeg';
}

export class WallpaperService {
  private version = 0;
  private cachedPath: string | null = null;
  private cachedState: WallpaperState;
  private watcher: FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.cachedState = this.readState();
  }

  private resolveWallpaperFile(): string | null {
    const appData = process.env.APPDATA;
    if (appData) {
      const transcoded = path.join(appData, 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');
      if (existsSync(transcoded)) {
        return transcoded;
      }
    }

    const regPath = queryRegValue('HKCU\\Control Panel\\Desktop', 'WallPaper');
    if (regPath && existsSync(regPath)) {
      return regPath;
    }

    return null;
  }

  public readState(): WallpaperState {
    this.version += 1;
    const filePath = this.resolveWallpaperFile();
    this.cachedPath = filePath;

    const styleCode = queryRegValue('HKCU\\Control Panel\\Desktop', 'WallpaperStyle');
    const tileCode = queryRegValue('HKCU\\Control Panel\\Desktop', 'TileWallpaper');
    const bgColor = queryRegValue('HKCU\\Control Panel\\Colors', 'Background');

    this.cachedState = {
      imageUrl: filePath ? `glass-wallpaper://current?v=${this.version}` : null,
      fallbackColor: parseRgbColor(bgColor),
      wallpaperStyle: mapWallpaperStyle(styleCode, tileCode),
      version: this.version,
    };

    return this.cachedState;
  }

  public getState(): WallpaperState {
    return this.cachedState;
  }

  public readImageBuffer(): { data: Buffer; mimeType: string } | null {
    const target = this.cachedPath ?? this.resolveWallpaperFile();
    if (!target || !existsSync(target)) return null;
    try {
      const data = readFileSync(target);
      return { data, mimeType: detectMimeType(data) };
    } catch {
      return null;
    }
  }

  public startWatching(onChange: (state: WallpaperState) => void): void {
    const appData = process.env.APPDATA;
    if (!appData) return;
    const themesDir = path.join(appData, 'Microsoft', 'Windows', 'Themes');
    if (!existsSync(themesDir)) return;

    try {
      this.watcher = watch(themesDir, (_event, filename) => {
        if (filename && !filename.toLowerCase().includes('transcodedwallpaper')) return;
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          const next = this.readState();
          onChange(next);
        }, 700);
      });
    } catch (err) {
      console.warn('[WallpaperService] Failed to watch themes directory:', err);
    }
  }

  public dispose(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}
