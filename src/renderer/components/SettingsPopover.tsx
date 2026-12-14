import React from 'react';
import type { AppSettings, GlassTheme } from '../../shared/types';
import { LockIcon } from './Icons';

interface SettingsPopoverProps {
  settings: AppSettings;
  onChangeTheme: (theme: GlassTheme) => void;
  onChangeOpacity: (opacity: number) => void;
  onToggleLocked: () => void;
  onToggleAutoStart: () => void;
  onHideToTray: () => void;
  onRefreshWallpaper: () => void;
  onClose: () => void;
}

export const SettingsPopover: React.FC<SettingsPopoverProps> = ({
  settings,
  onChangeTheme,
  onChangeOpacity,
  onToggleLocked,
  onToggleAutoStart,
  onHideToTray,
  onRefreshWallpaper,
  onClose,
}) => {
  const opacityPercent = Math.round(settings.glassOpacity * 100);

  return (
    <>
      <div className="popover-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="settings-popover" role="dialog" aria-label="外观与偏好设置">
        <div className="setting-group">
          <div className="setting-label-row">
            <span>玻璃质感</span>
          </div>
          <div className="theme-pills">
            <button
              type="button"
              className={`theme-pill-btn ${settings.theme === 'light' ? 'is-active' : ''}`}
              onClick={() => onChangeTheme('light')}
            >
              浅色清透
            </button>
            <button
              type="button"
              className={`theme-pill-btn ${settings.theme === 'dark' ? 'is-active' : ''}`}
              onClick={() => onChangeTheme('dark')}
            >
              深色烟熏
            </button>
          </div>
        </div>

        <div className="setting-group">
          <div className="setting-label-row">
            <span>磨砂浓度</span>
            <span className="setting-val">{opacityPercent}%</span>
          </div>
          <input
            type="range"
            className="glass-slider"
            min={0.18}
            max={0.86}
            step={0.02}
            value={settings.glassOpacity}
            aria-label="玻璃磨砂浓度"
            onChange={(e) => onChangeOpacity(parseFloat(e.target.value))}
          />
        </div>

        <div className="popover-divider" />

        <div className="setting-switch-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <LockIcon locked={settings.locked} size={13} />
            锁定位置与尺寸
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.locked}
            className={`apple-switch ${settings.locked ? 'is-on' : ''}`}
            onClick={onToggleLocked}
          >
            <span className="apple-switch-knob" />
          </button>
        </div>

        <div className="setting-switch-row">
          <span>开机自动启动</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoStart}
            className={`apple-switch ${settings.autoStart ? 'is-on' : ''}`}
            onClick={onToggleAutoStart}
          >
            <span className="apple-switch-knob" />
          </button>
        </div>

        <div className="popover-divider" />

        <div className="popover-footer-actions">
          <button
            type="button"
            className="popover-link-btn"
            onClick={() => {
              onRefreshWallpaper();
              onClose();
            }}
          >
            刷新壁纸折射
          </button>
          <button
            type="button"
            className="popover-link-btn"
            onClick={() => {
              onClose();
              onHideToTray();
            }}
          >
            隐藏到托盘
          </button>
        </div>

        <div className="hotkey-hint">全局快捷键 {settings.hotkey} 随时唤出或收起</div>
      </aside>
    </>
  );
};
