import React, { useState } from 'react';
import {
  formatChineseDateHeader,
  getDayProgress,
  getDayTasks,
} from '../../shared/taskLogic';
import type { Task } from '../../shared/types';
import { CheckMarkSvg, ChevronIcon, PlusIcon, StarIcon } from './Icons';
import { TaskRow } from './TaskRow';

interface TodayViewProps {
  tasks: Task[];
  todayStr: string;
  completingIds: Set<string>;
  completedExpanded: boolean;
  quickAddInputRef: React.RefObject<HTMLInputElement | null>;
  onAddTask: (title: string, important: boolean) => void;
  onToggleComplete: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onEditTitle: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onReorderActive: (orderedIds: string[]) => void;
  onToggleCompletedExpanded: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  tasks,
  todayStr,
  completingIds,
  completedExpanded,
  quickAddInputRef,
  onAddTask,
  onToggleComplete,
  onToggleImportant,
  onEditTitle,
  onDelete,
  onReorderActive,
  onToggleCompletedExpanded,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [newImportant, setNewImportant] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const { active, completed } = getDayTasks(tasks, todayStr);
  const progress = getDayProgress(tasks, todayStr);
  const allDone = progress.total > 0 && progress.completed === progress.total;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    onAddTask(trimmed, newImportant);
    setInputValue('');
    setNewImportant(false);
  };

  const handleDropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const ids = active.map((t) => t.id);
    const fromIdx = ids.indexOf(draggingId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    onReorderActive(nextIds);
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <>
      <div className="sub-header">
        <div className="sub-header-row">
          <h1 className="date-title">{formatChineseDateHeader(todayStr)}</h1>
          <span className="progress-counter">
            {progress.total === 0 ? '0 项' : `${progress.completed} / ${progress.total}`}
          </span>
        </div>
        <div className="progress-track" aria-hidden="true">
          <div
            className={`progress-fill ${allDone ? 'is-complete' : ''}`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      <div className="scroll-area">
        {active.length > 0 ? (
          <div className="task-list">
            {active.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                isCompleting={completingIds.has(task.id)}
                draggableEnabled={active.length > 1}
                isDragging={draggingId === task.id}
                isDragOver={dragOverId === task.id && draggingId !== task.id}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onEditTitle={onEditTitle}
                onDelete={onDelete}
                onDragStart={(id) => setDraggingId(id)}
                onDragOver={(id) => setDragOverId(id)}
                onDrop={handleDropOn}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-orb">
              <CheckMarkSvg checked={true} />
            </div>
            <p className="empty-title">
              {completed.length > 0 ? '今日任务已全部完成' : '今天还没有待办'}
            </p>
            <p className="empty-sub">
              {completed.length > 0
                ? '干得漂亮，好好休息或在下方添一条新计划'
                : '在下方输入一条任务，按回车快速记下'}
            </p>
          </div>
        )}

        {completed.length > 0 && (
          <div className="completed-section">
            <button
              type="button"
              className="completed-toggle"
              aria-expanded={completedExpanded}
              onClick={onToggleCompletedExpanded}
            >
              <ChevronIcon direction={completedExpanded ? 'down' : 'right'} size={12} />
              <span>已完成</span>
              <span className="completed-count">({completed.length})</span>
            </button>

            {completedExpanded && (
              <div className="task-list" style={{ marginTop: 2 }}>
                {completed.map((task) => (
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
          placeholder="添加今日任务…"
          maxLength={140}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
        />
        <button
          type="button"
          className={`row-action-btn ${newImportant ? 'is-starred' : ''}`}
          aria-label={newImportant ? '取消预标重要' : '标记新任务为重要'}
          title={newImportant ? '将创建为重要任务' : '标记为重要'}
          onClick={() => setNewImportant((v) => !v)}
        >
          <StarIcon filled={newImportant} size={13} />
        </button>
      </form>
    </>
  );
};
