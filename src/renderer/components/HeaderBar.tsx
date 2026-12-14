import React from 'react';
import type { ViewTab, WindowMode } from '../../shared/types';
import { CollapsePillIcon, PinDesktopIcon, SettingsGearIcon } from './Icons';

interface HeaderBarProps {
  activeTab: ViewTab;
  windowMode: WindowMode;
  locked: boolean;
  settingsOpen: boolean;
  onTabChange: (tab: ViewTab) => void;
  onToggleWindowMode: () => void;
  onCollapse: () => void;
  onToggleSettings: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  windowMode,
  locked,
  settingsOpen,
  onTabChange,
  onToggleWindowMode,
  onCollapse,
  onToggleSettings,
}) => {
  const isDesktop = windowMode === 'desktop';

  return (
    <header className={`header-bar ${locked ? 'is-locked' : ''}`}>
      <div className="segmented-control" role="tablist" aria-label="任务视图切换">
        <span
          className={`segmented-thumb ${activeTab === 'week' ? 'is-week' : ''}`}
          aria-hidden="true"
        />
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'today'}
          className={`segmented-btn ${activeTab === 'today' ? 'is-active' : ''}`}
          onClick={() => onTabChange('today')}
        >
          今日
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'week'}
          className={`segmented-btn ${activeTab === 'week' ? 'is-active' : ''}`}
          onClick={() => onTabChange('week')}
        >
          本周
        </button>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className={`icon-btn ${!isDesktop ? 'is-active' : ''}`}
          onClick={onToggleWindowMode}
          aria-label={isDesktop ? '切换为悬浮置顶' : '切换为贴在桌面'}
          title={isDesktop ? '当前：贴在桌面（点击切换悬浮置顶）' : '当前：悬浮置顶（点击贴回桌面）'}
        >
          <PinDesktopIcon active={isDesktop} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onCollapse}
          aria-label="收起为迷你玻璃胶囊"
          title="收起为迷你胶囊条"
        >
          <CollapsePillIcon />
        </button>

        <button
          type="button"
          className={`icon-btn ${settingsOpen ? 'is-active' : ''}`}
          onClick={onToggleSettings}
          aria-label="外观与设置"
          aria-expanded={settingsOpen}
          title="玻璃外观与设置"
        >
          <SettingsGearIcon />
        </button>
      </div>
    </header>
  );
};
