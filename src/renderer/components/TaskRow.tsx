import React, { useEffect, useRef, useState } from 'react';
import { formatShortDate } from '../../shared/taskLogic';
import type { Task } from '../../shared/types';
import { ArrowTodayIcon, CheckMarkSvg, CloseIcon, StarIcon } from './Icons';

interface TaskRowProps {
  task: Task;
  isCompleting?: boolean;
  showPromoteToToday?: boolean;
  draggableEnabled?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onToggleComplete: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onEditTitle: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onPromoteToToday?: (id: string) => void;
  onDragStart?: (id: string) => void;
  onDragOver?: (id: string) => void;
  onDrop?: (id: string) => void;
  onDragEnd?: () => void;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  isCompleting = false,
  showPromoteToToday = false,
  draggableEnabled = false,
  isDragging = false,
  isDragOver = false,
  onToggleComplete,
  onToggleImportant,
  onEditTitle,
  onDelete,
  onPromoteToToday,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commitEdit = () => {
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed && trimmed !== task.title) {
      onEditTitle(task.id, trimmed);
    } else {
      setDraft(task.title);
    }
  };

  const visualChecked = task.completed || isCompleting;
  const carryTooltip = task.originalDate
    ? `原计划于 ${formatShortDate(task.originalDate)}，已顺延 ${task.carriedOverCount} 天`
    : '顺延任务';

  return (
    <div
      className={[
        'task-row',
        isDragging ? 'is-dragging' : '',
        isDragOver ? 'is-drag-over' : '',
        isCompleting ? 'is-completing' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      draggable={draggableEnabled && !editing && !task.completed}
      onDragStart={(e) => {
        if (!draggableEnabled || editing || task.completed) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', task.id);
        onDragStart?.(task.id);
      }}
      onDragOver={(e) => {
        if (!draggableEnabled || task.completed) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver?.(task.id);
      }}
      onDrop={(e) => {
        if (!draggableEnabled || task.completed) return;
        e.preventDefault();
        onDrop?.(task.id);
      }}
      onDragEnd={() => onDragEnd?.()}
    >
      <button
        type="button"
        className={`check-btn ${visualChecked ? 'is-checked' : ''}`}
        aria-label={visualChecked ? `取消完成：${task.title}` : `标记完成：${task.title}`}
        onClick={() => onToggleComplete(task.id)}
      >
        <CheckMarkSvg checked={visualChecked} />
      </button>

      <div className="task-main">
        {editing ? (
          <input
            ref={inputRef}
            className="task-edit-input"
            value={draft}
            maxLength={140}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitEdit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(task.title);
                setEditing(false);
              }
            }}
          />
        ) : (
          <div className="task-title-wrap">
            <span
              className={`task-title ${visualChecked ? 'is-done' : ''}`}
              onDoubleClick={() => {
                setDraft(task.title);
                setEditing(true);
              }}
              title="双击编辑任务内容"
            >
              {task.title}
            </span>
          </div>
        )}
      </div>

      {!editing && (
        <>
          {(task.important || (!task.completed && task.carriedOverCount > 0)) && (
            <div className="task-meta-inline">
              {task.important && !task.completed && (
                <span className="important-dot" title="重要任务" aria-label="重要" />
              )}
              {!task.completed && task.carriedOverCount > 0 && (
                <span className="carry-badge" title={carryTooltip}>
                  顺延
                </span>
              )}
            </div>
          )}

          <div className="task-actions">
            {showPromoteToToday && !task.completed && onPromoteToToday && (
              <button
                type="button"
                className="promote-pill-btn"
                title="一键加入今日任务"
                onClick={() => onPromoteToToday(task.id)}
              >
                <ArrowTodayIcon size={11} />
                今日
              </button>
            )}

            {!task.completed && (
              <button
                type="button"
                className={`row-action-btn ${task.important ? 'is-starred' : ''}`}
                aria-label={task.important ? '取消重要标记' : '标记为重要'}
                title={task.important ? '取消重要标记' : '标记为重要'}
                onClick={() => onToggleImportant(task.id)}
              >
                <StarIcon filled={task.important} size={13} />
              </button>
            )}

            <button
              type="button"
              className="row-action-btn is-danger"
              aria-label={`删除：${task.title}`}
              title="删除任务"
              onClick={() => onDelete(task.id)}
            >
              <CloseIcon size={12} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
