import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useDroppable } from '@dnd-kit/core';
import { MoreVertical, CheckCircle2, Circle, User, Calendar, Briefcase, Edit2, Sparkles, Lock, EyeOff } from 'lucide-react';
import { format, isPast, isToday } from 'date-fns';
import { Task, Project } from '@/lib/firestore';
import Image from 'next/image';
import { CONFIG } from '@/config';

interface SortableTaskItemProps {
  task: Task;
  onToggle: () => void;
  onEdit: () => void;
  onDetail: () => void;
  projects: Project[];
  isHistoricalDone?: boolean;
}

export function SortableTaskItem({ task, onToggle, onEdit, onDetail, projects, isHistoricalDone }: SortableTaskItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id! });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 150ms ease',
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 100 : 1,
    position: 'relative' as const,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 w-full select-none">
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab text-gray-400 hover:text-gray-600 active:cursor-grabbing"
        style={{
          touchAction: isDragging ? 'none' : 'pan-y',
          display: 'flex',
          alignItems: 'center',
          marginLeft: '-24px',
          paddingLeft: '24px',
          paddingRight: '0px',
          marginRight: '0px',
          paddingTop: '16px',
          paddingBottom: '16px'
        }}
      >
        <MoreVertical size={24} />
      </div>
      <div className="flex-1 min-w-0" style={{ opacity: isDragging ? 0.3 : 1 }}>
        <TaskCard task={task} onToggle={onToggle} onEdit={onEdit} onDetail={onDetail} projects={projects} isHistoricalDone={isHistoricalDone} />
      </div>
    </div>
  );
}

interface DroppableBucketContainerProps {
  id: string;
  items: string[];
  children: React.ReactNode;
}

export function DroppableBucketContainer({ id, items, children }: DroppableBucketContainerProps) {
  const { setNodeRef } = useDroppable({ id: `bucket-${id}` });
  return (
    <div ref={setNodeRef} style={{ minHeight: '50px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </div>
  );
}

export function TaskCard({ task, onToggle, onEdit, onDetail, projects, isHistoricalDone, isDragging }: { task: Task, onToggle: () => void, onEdit: () => void, onDetail: () => void, projects: Project[], isHistoricalDone?: boolean, isDragging?: boolean }) {
  const project = projects?.find(p => p.id === task.projectId);
  const projectName = project?.name;
  const isEffectivePrivate = task.isPrivate || !!project?.isPrivate;
  const isEffectiveHidden = task.hideFromHome === true || (task.hideFromHome === undefined && !!project?.hideFromHome);
  const isDone = task.status === "Done";

  return (
    <div
      className={`card task-card select-none ${isDragging ? 'dragging' : ''}`}
      style={{
        opacity: isDone ? 0.6 : 1,
        padding: '12px 10px 12px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        borderRadius: '12px',
        border: isDragging ? '2px solid var(--accent-rust)' : '1px solid transparent',
        boxShadow: isDragging ? 'var(--shadow-md)' : undefined
      }}
    >
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }}
        style={{ color: isDone ? 'var(--accent-color)' : 'var(--border-color)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        {isDone ? <CheckCircle2 size={24} /> : <Circle size={24} />}
      </button>
      <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={onDetail}>
        <div style={{ fontSize: '15px', fontWeight: 700, textDecoration: isDone ? 'line-through' : 'none', color: isDone ? 'var(--text-light)' : 'var(--text-main)', wordBreak: 'break-word', lineHeight: 1.4 }}>
          <span>{task.title}</span>
          {(isEffectivePrivate || isEffectiveHidden) && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', marginLeft: '6px' }}>
              {isEffectivePrivate && <Lock size={14} strokeWidth={2.5} style={{ color: 'var(--accent-rust)' }} />}
              {isEffectiveHidden && <EyeOff size={14} strokeWidth={2.5} style={{ color: 'var(--accent-olive)' }} />}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
          {task.owner !== "Unassigned" && (
            <span className="task-badge"><User size={10} /> {task.owner}</span>
          )}
          {task.dueDate && !isHistoricalDone && (
            <span className={`task-badge ${!isDone && isPast(task.dueDate.toDate()) && !isToday(task.dueDate.toDate()) ? 'text-red-500' : ''}`}>
              <Calendar size={10} /> {format(task.dueDate.toDate(), "MMM d")}
            </span>
          )}
          {isHistoricalDone && task.completedAt && (
            <span className="task-badge text-green-600">
              <CheckCircle2 size={10} /> {format(task.completedAt.toDate(), "MMM d")}
            </span>
          )}
          {projectName && (
            <span className="task-badge"><Briefcase size={10} /> {projectName}</span>
          )}
        </div>
      </div>
      <div className="flex items-center">
        {CONFIG.features.askJerry && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              window.location.href = `/ask-jerry?taskId=${task.id}&taskTitle=${encodeURIComponent(task.title)}`;
            }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-color)', padding: 0, width: '28px', height: '28px' }}
            title="Ask Jerry for help"
          >
            <div style={{ position: 'relative', width: '28px', height: '28px', borderRadius: '8px', overflow: 'hidden', backgroundColor: 'white' }} className="hover:scale-110 transition-transform">
              <Image src="/jerry-portrait-new.png" alt="Jerry" fill style={{ objectFit: 'contain', mixBlendMode: 'multiply' }} />
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
