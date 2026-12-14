import React, { useEffect, useState } from 'react';
import {
  formatShortDate,
  getDayProgress,
  getDayTasks,
  getISOWeekKey,
  getISOWeekNumber,
  getWeekDaysForDate,
  getWeeklyProgress,
  getWeekPoolTasks,
} from '../../shared/taskLogic';
import type { Task } from '../../shared/types';
import { PlusIcon, StarIcon } from './Icons';
import { TaskRow } from './TaskRow';

interface WeekViewProps {
  tasks: Task[];
  todayStr: string;
  completingIds: Set<string>;
  quickAddInputRef: React.RefObject<HTMLInputElement | null>;
  onAddDayTask: (title: string, dateStr: string, important: boolean) => void;
  onAddWeekPoolTask: (title: string, important: boolean) => void;
  onToggleComplete: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onEditTitle: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onPromoteToToday: (id: string) => void;
}

export const WeekView: React.FC<WeekViewProps> = ({
  tasks,
  todayStr,
  completingIds,
  quickAddInputRef,
  onAddDayTask,
  onAddWeekPoolTask,
  onToggleComplete,
  onToggleImportant,
  onEditTitle,
  onDelete,
  onPromoteToToday,
}) => {
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [addTarget, setAddTarget] = useState<'pool' | 'day'>('pool');
  const [inputValue, setInputValue] = useState('');
  const [newImportant, setNewImportant] = useState(false);

  useEffect(() => {
    setSelectedDate(todayStr);
  }, [todayStr]);

  const weekKey = getISOWeekKey(todayStr);
  const weekNo = getISOWeekNumber(weekKey);
  const weekDays = getWeekDaysForDate(todayStr, todayStr);
  const weekProgress = getWeeklyProgress(tasks, weekKey);
  const allDone = weekProgress.total > 0 && weekProgress.completed === weekProgress.total;

  const selectedDayInfo = weekDays.find((d) => d.dateStr === selectedDate) ?? weekDays[0];
  const dayList = getDayTasks(tasks, selectedDate);
  const poolList = getWeekPoolTasks(tasks, weekKey);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    if (addTarget === 'pool') {
      onAddWeekPoolTask(trimmed, newImportant);
    } else {
      onAddDayTask(trimmed, selectedDate, newImportant);
    }
    setInputValue('');
    setNewImportant(false);
  };

  const dayTitle = selectedDayInfo.isToday
    ? `今日 · 周${selectedDayInfo.weekdayLabel}`
    : `周${selectedDayInfo.weekdayLabel} · ${formatShortDate(selectedDayInfo.dateStr)}`;

  return (
    <>
      <div className="sub-header">
        <div className="sub-header-row">
          <h1 className="date-title">第 {weekNo} 周</h1>
          <span className="progress-counter">
            {weekProgress.total === 0
              ? '本周暂无任务'
              : `${weekProgress.percent}% · ${weekProgress.completed}/${weekProgress.total}`}
          </span>
        </div>
        <div className="progress-track" aria-hidden="true">
          <div
            className={`progress-fill ${allDone ? 'is-complete' : ''}`}
            style={{ width: `${weekProgress.percent}%` }}
          />
        </div>
      </div>

      <div className="week-strip" role="tablist" aria-label="本周周一至周日日程">
        {weekDays.map((day) => {
          const stats = getDayProgress(tasks, day.dateStr);
          const hasActive = stats.total > stats.completed;
          const isDayAllDone = stats.total > 0 && stats.completed === stats.total;
          const isSelected = day.dateStr === selectedDate;

          return (
            <button
              key={day.dateStr}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={[
                'day-pill',
                isSelected ? 'is-selected' : '',
                day.isToday ? 'is-today' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                setSelectedDate(day.dateStr);
                setAddTarget('day');
              }}
            >
              <span className="day-label">{day.weekdayLabel}</span>
              <span className="day-num">{day.dayNumber}</span>
              <span className="day-dot-row" aria-hidden="true">
                {hasActive && <span className="day-dot" />}
                {isDayAllDone && <span className="day-dot is-done" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="scroll-area">
        <div className="section-heading">
          <span>{dayTitle}</span>
          <span className="progress-counter" style={{ fontSize: '0.72rem' }}>
            {dayList.active.length + dayList.completed.length} 项
          </span>
        </div>

        {dayList.active.length === 0 && dayList.completed.length === 0 ? (
          <p
            style={{
              margin: '4px 8px 8px',
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
              userSelect: 'none',
            }}
          >
            这一天暂未安排具体任务
          </p>
        ) : (
          <div className="task-list">
            {dayList.active.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                isCompleting={completingIds.has(task.id)}
                showPromoteToToday={!selectedDayInfo.isToday}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onEditTitle={onEditTitle}
                onDelete={onDelete}
                onPromoteToToday={onPromoteToToday}
              />
            ))}
            {dayList.completed.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onEditTitle={onEditTitle}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}

        <div className="week-divider" />

        <div className="section-heading">
          <span>本周待办池</span>
          <span className="progress-counter" style={{ fontSize: '0.72rem' }}>
            {poolList.active.length} 待办
          </span>
        </div>

        {poolList.active.length === 0 && poolList.completed.length === 0 ? (
          <p
            style={{
              margin: '4px 8px 8px',
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
              userSelect: 'none',
            }}
          >
            把这周要做的事放进这里，随时一键加入今日
          </p>
        ) : (
          <div className="task-list">
            {poolList.active.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                isCompleting={completingIds.has(task.id)}
                showPromoteToToday={true}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onEditTitle={onEditTitle}
                onDelete={onDelete}
                onPromoteToToday={onPromoteToToday}
              />
            ))}
            {poolList.completed.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onEditTitle={onEditTitle}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </div>

      <form className="quick-add-bar" onSubmit={handleSubmit}>
        <span className="quick-add-icon" aria-hidden="true">
          <PlusIcon size={14} />
        </span>
        <input
          ref={quickAddInputRef}
          type="text"
          className="quick-add-input"
          placeholder={
            addTarget === 'pool'
              ? '添加到本周待办池…'
              : `添加到周${selectedDayInfo.weekdayLabel}…`
          }
          maxLength={140}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
        />
        <button
          type="button"
          className="promote-pill-btn"
          title="点击切换添加目标：本周待办池 / 当前选中日期"
          onClick={() => setAddTarget((t) => (t === 'pool' ? 'day' : 'pool'))}
        >
          {addTarget === 'pool' ? '本周池' : `周${selectedDayInfo.weekdayLabel}`}
        </button>
        <button
          type="button"
          className={`row-action-btn ${newImportant ? 'is-starred' : ''}`}
          aria-label={newImportant ? '取消预标重要' : '标记新任务为重要'}
          onClick={() => setNewImportant((v) => !v)}
        >
          <StarIcon filled={newImportant} size={13} />
        </button>
      </form>
    </>
  );
};
