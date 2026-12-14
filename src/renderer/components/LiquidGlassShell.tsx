import React, { useRef } from 'react';
import type { ResizeEdge, WallpaperState, WindowGeometrySync } from '../../shared/types';

const SHADOW_GUTTER = 16;
const MIN_W = 312;
const MAX_W = 560;
const MIN_H = 380;
const MAX_H = 860;

interface LiquidGlassShellProps {
  collapsed: boolean;
  locked: boolean;
  wallpaper: WallpaperState;
  geometry: WindowGeometrySync;
  children: React.ReactNode;
}

const RESIZE_EDGES: ResizeEdge[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];

export const LiquidGlassShell: React.FC<LiquidGlassShellProps> = ({
  collapsed,
  locked,
  wallpaper,
  geometry,
  children,
}) => {
  const resizeStateRef = useRef<{
    edge: ResizeEdge;
    startScreenX: number;
    startScreenY: number;
    startBounds: WindowGeometrySync['windowBounds'];
  } | null>(null);

  const handleResizePointerDown = (edge: ResizeEdge) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (locked || collapsed) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStateRef.current = {
      edge,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      startBounds: { ...geometry.windowBounds },
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = resizeStateRef.current;
    if (!state) return;

    const dx = e.screenX - state.startScreenX;
    const dy = e.screenY - state.startScreenY;
    const { x, y, width, height } = state.startBounds;

    let nextX = x;
    let nextY = y;
    let nextW = width;
    let nextH = height;

    if (state.edge.includes('e')) {
      nextW = Math.min(MAX_W, Math.max(MIN_W, width + dx));
    }
    if (state.edge.includes('s')) {
      nextH = Math.min(MAX_H, Math.max(MIN_H, height + dy));
    }
    if (state.edge.includes('w')) {
      const clampedW = Math.min(MAX_W, Math.max(MIN_W, width - dx));
      nextX = x + (width - clampedW);
      nextW = clampedW;
    }
    if (state.edge.includes('n')) {
      const clampedH = Math.min(MAX_H, Math.max(MIN_H, height - dy));
      nextY = y + (height - clampedH);
      nextH = clampedH;
    }

    window.glassTodo.setWindowBounds({
      x: Math.round(nextX),
      y: Math.round(nextY),
      width: Math.round(nextW),
      height: Math.round(nextH),
    });
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStateRef.current) return;
    resizeStateRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  // Compute exact display-aligned offset for the blurred desktop wallpaper behind the card
  const offsetX = -(geometry.windowBounds.x - geometry.displayBounds.x + SHADOW_GUTTER);
  const offsetY = -(geometry.windowBounds.y - geometry.displayBounds.y + SHADOW_GUTTER);

  let bgSize = 'cover';
  let bgRepeat = 'no-repeat';
  if (wallpaper.wallpaperStyle === 'fit') bgSize = 'contain';
  else if (wallpaper.wallpaperStyle === 'stretch') bgSize = '100% 100%';
  else if (wallpaper.wallpaperStyle === 'center') bgSize = 'auto';
  else if (wallpaper.wallpaperStyle === 'tile') {
    bgSize = 'auto';
    bgRepeat = 'repeat';
  }

  return (
    <div className="window-stage">
      {!collapsed &&
        !locked &&
        RESIZE_EDGES.map((edge) => (
          <div
            key={edge}
            className={`resize-handle resize-${edge}`}
            onPointerDown={handleResizePointerDown(edge)}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
          />
        ))}

      <div className={`glass-surface ${collapsed ? 'is-pill' : ''}`}>
        <div className="wallpaper-refraction-clip" aria-hidden="true">
          <div
            className="wallpaper-refraction-canvas"
            style={{
              width: `${geometry.displayBounds.width}px`,
              height: `${geometry.displayBounds.height}px`,
              transform: `translate3d(${offsetX}px, ${offsetY}px, 0)`,
              backgroundColor: wallpaper.fallbackColor,
              backgroundImage: wallpaper.imageUrl ? `url("${wallpaper.imageUrl}")` : undefined,
              backgroundSize: bgSize,
              backgroundRepeat: bgRepeat,
            }}
          />
        </div>
        <div className="glass-frost-layer" aria-hidden="true" />
        <div className="glass-rim-layer" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
};
