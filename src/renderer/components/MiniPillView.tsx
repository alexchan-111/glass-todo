import React, { useRef } from 'react';
import type { ProgressStats } from '../../shared/taskLogic';
import type { WindowGeometrySync } from '../../shared/types';
import { ChevronIcon } from './Icons';

interface MiniPillViewProps {
  progress: ProgressStats;
  locked: boolean;
  geometry: WindowGeometrySync;
  onExpand: () => void;
}

export const MiniPillView: React.FC<MiniPillViewProps> = ({
  progress,
  locked,
  geometry,
  onExpand,
}) => {
  const dragRef = useRef<{
    startScreenX: number;
    startScreenY: number;
    startWinX: number;
    startWinY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      startWinX: geometry.windowBounds.x,
      startWinY: geometry.windowBounds.y,
      width: geometry.windowBounds.width,
      height: geometry.windowBounds.height,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || locked) return;
    const dx = e.screenX - state.startScreenX;
    const dy = e.screenY - state.startScreenY;
    if (!state.moved && Math.hypot(dx, dy) >= 4) {
      state.moved = true;
    }
    if (state.moved) {
      window.glassTodo.setWindowBounds({
        x: Math.round(state.startWinX + dx),
        y: Math.round(state.startWinY + dy),
        width: state.width,
        height: state.height,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (state && !state.moved) {
      onExpand();
    }
  };

  const radius = 8.5;
  const circumference = 2 * Math.PI * radius;
  const ratio = progress.total === 0 ? 0 : progress.completed / progress.total;
  const dashOffset = circumference * (1 - ratio);
  const allDone = progress.total > 0 && progress.completed === progress.total;

  return (
    <div
      className="pill-content"
      role="button"
      tabIndex={0}
      aria-label="展开今日任务清单"
      title={locked ? '点击展开任务清单（已锁定位置）' : '点击展开 · 拖动移动胶囊'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onExpand();
        }
      }}
    >
      <div className="pill-left">
        <svg className="pill-ring" viewBox="0 0 22 22" aria-hidden="true">
          <circle
            className="pill-ring-track"
            cx="11"
            cy="11"
            r={radius}
            fill="none"
            strokeWidth="2.3"
          />
          <circle
            className={`pill-ring-fill ${allDone ? 'is-complete' : ''}`}
            cx="11"
            cy="11"
            r={radius}
            fill="none"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 11 11)"
          />
          {allDone && (
            <path
              d="M8.2 11.2L10.2 13.2L14 9.2"
              fill="none"
              stroke="var(--success)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        <span className="pill-label">
          {progress.total === 0 ? (
            <>
              今日 <span className="pill-sub">暂无任务</span>
            </>
          ) : allDone ? (
            <>
              今日已完成 <span className="pill-sub">{progress.completed}/{progress.total}</span>
            </>
          ) : (
            <>
              今日 <span className="pill-sub">{progress.completed}/{progress.total}</span>
            </>
          )}
        </span>
      </div>

      <span className="pill-chevron">
        <ChevronIcon direction="down" size={14} />
      </span>
    </div>
  );
};
