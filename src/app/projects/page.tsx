"use client";

import { useState, useEffect } from "react";
import { Plus, Briefcase, ChevronRight, X, MoreVertical, Sparkles, ChevronDown, Lock, Eye, EyeOff, Users, CheckCircle2 } from "lucide-react";
import { getProjectIcon, DEFAULT_PROJECT_ICON, DEFAULT_PROJECT_COLOR, PROJECT_COLORS } from "@/lib/projectIcons";
import ProjectIconPicker from "@/components/ProjectIconPicker";
import Image from "next/image";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addProject, batchUpdateProjects, updateTask, updateTaskStatus, deleteTask, Project, Task, normalizeBucket } from "@/lib/firestore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import EditTaskModal from "@/components/EditTaskModal";
import { CONFIG } from "@/config";
import { DndContext, closestCorners, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';

class MouseOnlyPointerSensor extends PointerSensor {
  static activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent }: React.PointerEvent) =>
        nativeEvent.pointerType === 'mouse',
    },
  ];
}
import { restrictToVerticalAxis, restrictToWindowEdges } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TaskCard } from "@/components/TaskDnd";
import { isToday } from "date-fns";


interface SortableProjectItemProps {
  project: Project;
  progress: number;
  tasks: Task[];
  onToggleTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDetailTask: (id: string) => void;
  projects: Project[];
}

function SortableProjectItem({ project, progress, tasks, onToggleTask, onEditTask, onDetailTask, projects }: SortableProjectItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: project.id! });
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const tasksCount = tasks.length;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 w-full select-none">
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab text-gray-400 hover:text-gray-600 active:cursor-grabbing"
        style={{
          display: 'flex',
          alignItems: 'center',
          touchAction: 'none',
          marginLeft: '-24px',          // Pull hitbox to screen edge
          paddingLeft: '24px',          // Balanced padding for dots
          paddingRight: '0px',          // No right-side hitbox
          marginRight: '0px',           // Tightest possible layout
          paddingTop: '16px',
          paddingBottom: '16px'
        }}
      >
        <MoreVertical size={24} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="card project-card select-none" style={{ padding: '12px', display: 'block', textDecoration: 'none', color: 'inherit', borderLeftColor: project.iconColor ?? DEFAULT_PROJECT_COLOR }}>
          <div className="flex-between" style={{ alignItems: 'flex-start' }}>
            <Link href={`/projects/${project.id}`} className="flex items-center gap-3 flex-1 min-w-0" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="project-icon-box" style={{ width: '36px', height: '36px', marginTop: '2px', color: project.iconColor ?? DEFAULT_PROJECT_COLOR }}>
                {(() => { const Icon = getProjectIcon(project.icon ?? DEFAULT_PROJECT_ICON); return <Icon size={18} />; })()}
              </div>
              <div className="min-w-0">
                <div>
                  <h3 className="font-bold text-base" style={{ color: 'var(--text-main)', margin: 0, display: 'inline' }}>{project.name}</h3>
                  {(project.isPrivate || project.hideFromHome) && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', marginLeft: '6px' }}>
                      {project.isPrivate && <Lock size={16} strokeWidth={2.5} style={{ color: 'var(--accent-rust)' }} />}
                      {project.hideFromHome && <EyeOff size={16} strokeWidth={2.5} style={{ color: 'var(--accent-olive)' }} />}
                    </span>
                  )}
                </div>
                {project.status === "Completed" && <span className="task-badge mt-1 bg-green-100 text-green-700 border-green-200" style={{ fontSize: '10px' }}>Completed</span>}
              </div>
            </Link>
            <div className="flex items-center gap-2" style={{ marginTop: '4px' }}>
              {CONFIG.features.askJerry && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    window.location.href = `/ask-jerry?projectId=${project.id}&projectTitle=${encodeURIComponent(project.name)}`;
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-color)', padding: '4px', display: 'flex' }}
                  title="Ask Jerry about this project"
                >
                  <div style={{ position: 'relative', width: '28px', height: '28px', borderRadius: '6px', overflow: 'hidden', backgroundColor: 'white' }} className="hover:scale-110 transition-transform">
                    <Image src="/jerry-portrait-new.png" alt="Jerry" fill style={{ objectFit: 'contain', mixBlendMode: 'multiply' }} />
                  </div>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div style={{ flex: 1 }}>
              <div className="flex-between mb-1 font-semibold uppercase tracking-wider text-muted" style={{ fontSize: '10px' }}>
                <span>{progress}% Complete</span>
                <span>{tasksCount} Tasks</span>
              </div>
              <div className="progress-bar-bg" style={{ height: '6px' }}>
                <div className="progress-bar-fill" style={{ width: `${progress}%`, height: '6px', background: project.iconColor ?? DEFAULT_PROJECT_COLOR }}></div>
              </div>
            </div>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: project.iconColor ?? DEFAULT_PROJECT_COLOR, padding: '8px', display: 'flex', transition: 'transform 0.2s', transform: isExpanded ? 'rotate(180deg)' : 'none' }}
            >
              <ChevronDown size={24} strokeWidth={3} />
            </button>
          </div>

          {isExpanded && (
            <div className="mt-4 pt-4 border-t border-[var(--border-color)] flex flex-col gap-2">
              {tasks.length === 0 ? (
                <p className="text-center py-4 text-sm text-muted">No tasks in this project yet.</p>
              ) : (
                (() => {
                  const activeTasks: Task[] = [];
                  const doneToday: Task[] = [];
                  const doneHistorical: Task[] = [];

                  tasks.forEach((t: Task) => {
                    if (t.status !== "Done") {
                      activeTasks.push(t);
                    } else {
                      const completedAt = t.completedAt?.toDate();
                      if (completedAt && isToday(completedAt)) {
                        doneToday.push(t);
                      } else {
                        doneHistorical.push(t);
                      }
                    }
                  });

                  const bucketOrder: Record<string, number> = { "Today": 0, "This Week": 1, "This Month": 2, "Backlog": 3 };
                  activeTasks.sort((a, b) => {
                    const aBucket = bucketOrder[normalizeBucket(a.timeBucket)] ?? 3;
                    const bBucket = bucketOrder[normalizeBucket(b.timeBucket)] ?? 3;
                    if (aBucket !== bBucket) return aBucket - bBucket;
                    return (a.order ?? 0) - (b.order ?? 0);
                  });
                  // Sort historical done by completed date descending
                  doneHistorical.sort((a, b) => (b.completedAt?.toMillis() || 0) - (a.completedAt?.toMillis() || 0));

                  const displayTasks = [...activeTasks, ...doneToday];

                  return (
                    <>
                      {displayTasks.map((task: any) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onToggle={() => onToggleTask(task)}
                          onEdit={() => onEditTask(task)}
                          onDetail={() => onDetailTask(task.id)}
                          projects={projects}
                          isHistoricalDone={false}
                        />
                      ))}
                      {doneHistorical.length > 0 && (
                        <>
                          <button
                            onClick={() => setShowCompleted(s => !s)}
                            style={{ width: '100%', background: 'none', border: 'none', padding: '4px 0', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '4px' }}
                          >
                            <h2 style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-light)', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', margin: 0 }}>
                              <CheckCircle2 size={14} style={{ marginRight: '6px' }} />
                              Completed ({doneHistorical.length})
                            </h2>
                            <ChevronDown size={14} style={{ transform: showCompleted ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', color: 'var(--text-light)' }} />
                          </button>
                          {showCompleted && doneHistorical.map((task: any) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              onToggle={() => onToggleTask(task)}
                              onEdit={() => onEditTask(task)}
                              onDetail={() => onDetailTask(task.id)}
                              projects={projects}
                              isHistoricalDone={true}
                            />
                          ))}
                        </>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newProject, setNewProject] = useState({ name: "", summary: "" });
  const [newProjectIsPrivate, setNewProjectIsPrivate] = useState(false);
  const [newProjectHideFromHome, setNewProjectHideFromHome] = useState(false);
  const [newProjectIcon, setNewProjectIcon] = useState(DEFAULT_PROJECT_ICON);
  const [newProjectIconColor, setNewProjectIconColor] = useState(DEFAULT_PROJECT_COLOR);
  const [showNewProjectIconPicker, setShowNewProjectIconPicker] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(MouseOnlyPointerSensor, { activationConstraint: { distance: 20 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 20 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    const unsubProjects = onSnapshot(collection(db, "projects"), (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Project[]);
    });
    const unsubTasks = onSnapshot(collection(db, "tasks"), (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      const fetchedTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Task[];
      fetchedTasks.sort((a, b) => {
        if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
        return (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
      });
      setTasks(fetchedTasks);
    });
    return () => {
      unsubProjects();
      unsubTasks();
    };
  }, []);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name) return;
    await addProject({
      ...newProject,
      order: 0,
      isPrivate: newProjectIsPrivate,
      hideFromHome: newProjectHideFromHome,
      icon: newProjectIcon,
      iconColor: newProjectIconColor,
      createdBy: user?.uid,
    } as Project);
    setNewProject({ name: "", summary: "" });
    setNewProjectIsPrivate(false);
    setNewProjectHideFromHome(false);
    setNewProjectIcon(DEFAULT_PROJECT_ICON);
    setNewProjectIconColor(DEFAULT_PROJECT_COLOR);
    setIsCreating(false);
  };

  const getProgress = (projectId: string) => {
    const projectTasks = tasks.filter(t => t.projectId === projectId);
    if (projectTasks.length === 0) return 0;
    const done = projectTasks.filter(t => t.status === "Done").length;
    return Math.round((done / projectTasks.length) * 100);
  };

  const toggleTaskStatus = async (task: Task) => {
    if (!task.id) return;
    await updateTaskStatus(task.id, task.status === "Done" ? "To-Do" : "Done");
  };

  const handleUpdateTask = async (updatedTask: Task) => {
    if (!updatedTask.id) return;
    await updateTask(updatedTask.id, updatedTask);
    setEditingTask(null);
  };

  const handleDeleteTask = async (id: string) => {
    if (confirm("Delete this task?")) {
      await deleteTask(id);
      setEditingTask(null);
    }
  };

  const filteredProjects = [...projects]
    .filter(p => !p.isPrivate || !p.createdBy || (user && p.createdBy === user.uid))
    .sort((a, b) => {
      if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
      return (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
    });

  const handleDragStart = (event: any) => {
    setActiveId(event.active.id);
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  const handleDragEnd = async (event: any) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    if (active.id !== over.id) {
      const oldIndex = filteredProjects.findIndex((p) => p.id === active.id);
      const newIndex = filteredProjects.findIndex((p) => p.id === over.id);

      if (oldIndex === -1 || newIndex === -1) return;

      const newOrder = arrayMove(filteredProjects, oldIndex, newIndex).map((p, idx) => ({
        ...p,
        order: idx
      }));
      setProjects(newOrder);

      const updates = newOrder.map((proj, idx) => ({
        id: proj.id!,
        data: { order: idx },
      }));

      try {
        await batchUpdateProjects(updates);
      } catch (err) {
        console.error("Failed to update projects order:", err);
      }
    }
  };

  return (
    <main className="container pb-28">
      <header className="mb-8 mt-4 flex-between">
        <div>
          <h1 className="mb-1">Projects</h1>
          <p className="text-muted text-sm">Focus areas and big goals.</p>
        </div>
        <button onClick={() => setIsCreating(true)} className="btn btn-primary" style={{ width: 'auto', padding: '8px 16px' }}>
          <Plus size={20} />
        </button>
      </header>

      {showNewProjectIconPicker && (
        <ProjectIconPicker
          currentIcon={newProjectIcon}
          currentColor={newProjectIconColor}
          onSelect={(name) => setNewProjectIcon(name)}
          onClose={() => setShowNewProjectIconPicker(false)}
        />
      )}

      {isCreating && (
        <div className="card mb-8 animate-in slide-in-from-top-4 duration-300">
          <div className="flex-between mb-4">
            <h2 className="font-bold">New Project</h2>
            <button
              onClick={() => {
                setIsCreating(false);
                setNewProjectIsPrivate(false);
                setNewProjectHideFromHome(false);
                setNewProjectIcon(DEFAULT_PROJECT_ICON);
                setNewProjectIconColor(DEFAULT_PROJECT_COLOR);
              }}
              className="text-muted"
            >
              <X size={20} />
            </button>
          </div>
          <form onSubmit={handleCreateProject} className="flex flex-col gap-4">
            <input
              type="text" placeholder="Project Name (e.g. Kitchen Remodel)"
              value={newProject.name} onChange={e => setNewProject({ ...newProject, name: e.target.value })}
              className="input-field"
            />

            <input
              type="text" placeholder="Project Summary (optional)"
              value={newProject.summary} onChange={e => setNewProject({ ...newProject, summary: e.target.value })}
              className="input-field"
            />

            {/* Privacy toggle */}
            <button
              type="button"
              onClick={() => setNewProjectIsPrivate(!newProjectIsPrivate)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px',
                background: 'white', borderRadius: '12px',
                border: `1px solid ${newProjectIsPrivate ? 'var(--accent-rust)' : 'var(--border-color)'}`,
                cursor: 'pointer', height: '46px', width: '100%',
              }}
            >
              <span style={{ color: newProjectIsPrivate ? 'var(--accent-rust)' : 'var(--text-light)', display: 'flex' }}>
                {newProjectIsPrivate ? <Lock size={16} /> : <Users size={16} />}
              </span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: newProjectIsPrivate ? 'var(--accent-rust)' : 'var(--text-main)', flex: 1, textAlign: 'left' }}>
                {newProjectIsPrivate ? 'Private Project' : 'Shared Project'}
              </span>
              <div style={{ width: '36px', height: '20px', background: newProjectIsPrivate ? 'var(--accent-rust)' : 'var(--border-color)', borderRadius: '10px', position: 'relative', transition: 'background 0.2s' }}>
                <div style={{ width: '14px', height: '14px', background: 'white', borderRadius: '50%', position: 'absolute', top: '3px', left: newProjectIsPrivate ? '19px' : '3px', transition: 'left 0.2s' }} />
              </div>
            </button>

            {/* Visibility toggle */}
            <button
              type="button"
              onClick={() => setNewProjectHideFromHome(!newProjectHideFromHome)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px',
                background: 'white', borderRadius: '12px',
                border: `1px solid ${newProjectHideFromHome ? 'var(--accent-olive)' : 'var(--border-color)'}`,
                cursor: 'pointer', height: '46px', width: '100%',
              }}
            >
              <span style={{ color: newProjectHideFromHome ? 'var(--accent-olive)' : 'var(--text-light)', display: 'flex' }}>
                {newProjectHideFromHome ? <EyeOff size={16} /> : <Eye size={16} />}
              </span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: newProjectHideFromHome ? 'var(--accent-olive)' : 'var(--text-main)', flex: 1, textAlign: 'left' }}>
                {newProjectHideFromHome ? 'Tasks Hidden from Main List' : 'Tasks Visible on Main List'}
              </span>
              <div style={{ width: '36px', height: '20px', background: newProjectHideFromHome ? 'var(--accent-olive)' : 'var(--border-color)', borderRadius: '10px', position: 'relative', transition: 'background 0.2s' }}>
                <div style={{ width: '14px', height: '14px', background: 'white', borderRadius: '50%', position: 'absolute', top: '3px', left: newProjectHideFromHome ? '19px' : '3px', transition: 'left 0.2s' }} />
              </div>
            </button>

            {/* Icon picker */}
            <div>
              <label className="label">Icon</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {(() => {
                  const Icon = getProjectIcon(newProjectIcon);
                  return (
                    <div className="project-icon-box" style={{ width: '44px', height: '44px', flexShrink: 0, color: newProjectIconColor }}>
                      <Icon size={22} />
                    </div>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setShowNewProjectIconPicker(true)}
                  className="btn btn-outline"
                  style={{ flex: 1, padding: '11px', fontSize: '14px' }}
                >
                  Change Icon
                </button>
              </div>
            </div>

            {/* Color picker — grid so all swatches fit one line */}
            <div>
              <label className="label">Icon Color</label>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${PROJECT_COLORS.length}, 1fr)`, gap: '6px' }}>
                {PROJECT_COLORS.map(({ value, label }) => {
                  const selected = newProjectIconColor === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setNewProjectIconColor(value)}
                      title={label}
                      style={{
                        aspectRatio: '1', width: '100%', borderRadius: '50%', background: value,
                        border: selected ? '3px solid var(--text-main)' : '3px solid transparent',
                        outline: selected ? `2px solid ${value}` : 'none',
                        outlineOffset: '2px', cursor: 'pointer', padding: 0,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <button type="submit" className="btn btn-primary">Create Project</button>
          </form>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredProjects.length === 0 && !isCreating && (
            <div className="text-center py-12 card text-muted">
              No projects yet. Click the + to start one!
            </div>
          )}
          <SortableContext items={filteredProjects.map(p => p.id!)} strategy={verticalListSortingStrategy}>
            {filteredProjects.map((project) => (
              <SortableProjectItem
                key={project.id}
                project={project}
                progress={getProgress(project.id!)}
                tasks={tasks.filter(t => t.projectId === project.id && (!t.isPrivate || !t.createdBy || (user && t.createdBy === user.uid)))}
                onToggleTask={toggleTaskStatus}
                onEditTask={setEditingTask}
                onDetailTask={(taskId: string) => router.push(`/tasks/${taskId}`)}
                projects={projects}
              />
            ))}
          </SortableContext>
        </div>

        <DragOverlay>
          {activeId ? (
            <div className="flex items-center gap-2 w-full opacity-80 scale-105 transition-transform">
              <div className="p-4 -ml-2 text-gray-400">
                <MoreVertical size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="card project-card" style={{ padding: '12px', display: 'block', backgroundColor: 'white', boxShadow: 'var(--shadow-lg)' }}>
                  <div className="flex items-center gap-3">
                    {(() => { const ap = projects.find(p => p.id === activeId); const Icon = getProjectIcon(ap?.icon); return (
                      <div className="project-icon-box" style={{ width: '36px', height: '36px', color: ap?.iconColor ?? DEFAULT_PROJECT_COLOR }}>
                        <Icon size={18} />
                      </div>
                    ); })()}
                    <div className="min-w-0">
                      <h3 className="font-bold text-base truncate" style={{ margin: 0 }}>
                        {projects.find(p => p.id === activeId)?.name}
                      </h3>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          projects={projects}
          onClose={() => setEditingTask(null)}
          onSave={handleUpdateTask}
          onDelete={handleDeleteTask}
          setTask={setEditingTask}
        />
      )}
    </main>
  );
}
