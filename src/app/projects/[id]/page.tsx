"use client";

import { useState, useEffect, use } from "react";
import { Plus, CheckCircle2, Circle, ArrowLeft, Calendar, User, X, Edit2, Trash2, ListPlus, ChevronDown, Snowflake, Sparkles, EyeOff, Eye, SquarePen, Lock, Unlock, Users } from "lucide-react";
import { PROJECT_COLORS, DEFAULT_PROJECT_ICON, DEFAULT_PROJECT_COLOR, getProjectIcon } from "@/lib/projectIcons";
import ProjectIconPicker from "@/components/ProjectIconPicker";
import Image from "next/image";
import { collection, query, where, onSnapshot, doc, getDoc, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addTask, updateTask, updateTaskStatus, deleteTask, updateProject, deleteProject, getUncategorizedTasks, batchUpdateTasks, Task, Project, TaskStatus, TimeBucket, normalizeBucket } from "@/lib/firestore";
import Link from "next/link";
import { format, isPast, isToday, isThisWeek, isThisMonth } from "date-fns";
import { ChevronRight } from "lucide-react";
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
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { SortableTaskItem, DroppableBucketContainer, TaskCard } from "@/components/TaskDnd";
import EditTaskModal from "@/components/EditTaskModal";
import GrowingTextarea from "@/components/GrowingTextarea";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { CONFIG } from "@/config";

export default function ProjectView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromAskJerry = searchParams.get("fromAskJerry");
  const projectId = searchParams.get("projectId");
  const projectTitle = searchParams.get("projectTitle");
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [selectedBucket, setSelectedBucket] = useState<TimeBucket>("Today");
  const [loading, setLoading] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [uncategorizedTasks, setUncategorizedTasks] = useState<Task[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [isNewTaskPrivate, setIsNewTaskPrivate] = useState(false);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    "Today": true,
    "This Week": true,
    "This Month": true,
    "Backlog": true,
    "Completed": false
  });

  const sensors = useSensors(
    useSensor(MouseOnlyPointerSensor, { activationConstraint: { distance: 20 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 20 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (editingProject || showBulkAdd || editingTask) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [editingProject, showBulkAdd, editingTask]);

  useEffect(() => {
    if (project && project.isPrivate && project.createdBy && user && project.createdBy !== user.uid) {
      router.push("/projects");
    }
  }, [project, user, router]);

  useEffect(() => {
    // Fetch Project Info
    const fetchProject = async () => {
      const docRef = doc(db, "projects", id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setProject({ id: docSnap.id, ...docSnap.data() } as Project);
      }
    };
    fetchProject();

    // Real-time Tasks - Removed orderBy("createdAt", "desc") to fix composite index requirement
    const q = query(
      collection(db, "tasks"),
      where("projectId", "==", id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Task[];

      const bucketOrder: Record<string, number> = { "Today": 0, "This Week": 1, "This Month": 2, "Backlog": 3 };

      fetchedTasks.sort((a, b) => {
        const aBucket = bucketOrder[normalizeBucket(a.timeBucket)] ?? 3;
        const bBucket = bucketOrder[normalizeBucket(b.timeBucket)] ?? 3;
        if (aBucket !== bBucket) return aBucket - bBucket;
        if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
        return (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
      });
      setTasks(fetchedTasks);
    });

    return () => unsubscribe();
  }, [id]);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    setLoading(true);
    const taskIsPrivate = project?.isPrivate ? true : isNewTaskPrivate;
    await addTask({
      title: newTaskTitle.trim(),
      status: "To-Do",
      owner: taskIsPrivate ? "Unassigned" : (activeFilter === "All" ? "Unassigned" : activeFilter),
      projectId: id,
      timeBucket: selectedBucket,
      order: 0,
      createdBy: user?.uid,
      isPrivate: taskIsPrivate
    });
    setNewTaskTitle("");
    setIsNewTaskPrivate(false);
    setLoading(false);
  };

  const toggleTaskStatus = async (task: Task) => {
    if (!task.id) return;
    const newStatus = task.status === "Done" ? "To-Do" : "Done";
    await updateTaskStatus(task.id, newStatus as TaskStatus);
  };

  const handleUpdateTask = async () => {
    if (!editingTask || !editingTask.id) return;
    await updateTask(editingTask.id, editingTask);
    setEditingTask(null);
  };

  const handleDeleteTask = async (id: string) => {
    if (confirm("Delete this task?")) {
      await deleteTask(id);
      setEditingTask(null);
    }
  };

  // --- Project Actions ---
  const handleUpdateProject = async () => {
    if (!editingProject || !editingProject.id) return;
    const projectToSave = editingProject.isPrivate && !editingProject.createdBy && user?.uid
      ? { ...editingProject, createdBy: user.uid }
      : editingProject;
    await updateProject(projectToSave.id!, projectToSave);
    setProject(projectToSave);
    setEditingProject(null);
  };
  const handleDeleteProject = async (id: string) => {
    if (confirm("Delete project and all its settings? (Tasks will remain but be unlinked)")) {
      await deleteProject(id);
      router.push("/projects");
    }
  };

  // --- Bulk Add Tasks Actions ---
  const openBulkAdd = async () => {
    const tasks = await getUncategorizedTasks();
    setUncategorizedTasks(tasks);
    setSelectedTaskIds(new Set());
    setShowBulkAdd(true);
  };

  const handleBulkAdd = async () => {
    if (selectedTaskIds.size === 0) return;
    const updates = Array.from(selectedTaskIds).map(taskId => ({
      id: taskId,
      data: { projectId: id }
    }));
    await batchUpdateTasks(updates);
    setShowBulkAdd(false);
  };

  // Filter by owner and privacy
  const filteredTasks = tasks.filter(t => {
    if (activeFilter === "Shared") {
      if (t.owner !== "Unassigned" || t.isPrivate) return false;
    } else if (activeFilter !== "All" && t.owner !== activeFilter) {
      return false;
    }

    if (t.isPrivate && t.createdBy) {
      if (!user || t.createdBy !== user.uid) return false;
    }
    return true;
  });

  const groupedTasks: Record<TimeBucket, Task[]> = {
    "Today": [],
    "This Week": [],
    "This Month": [],
    "Backlog": []
  };
  const doneHistorical: Task[] = [];

  filteredTasks.forEach(task => {
    if (task.status === "Done") {
      const completedAt = task.completedAt?.toDate();
      if (completedAt && !isToday(completedAt)) {
        doneHistorical.push(task);
        return;
      }
    }

    let bucket: TimeBucket = normalizeBucket();
    if (task.timeBucket) {
      bucket = task.timeBucket;
    } else if (task.dueDate) {
      const date = task.dueDate.toDate();
      if (isToday(date) || isPast(date)) bucket = "Today";
      else if (isThisWeek(date)) bucket = "This Week";
      else if (isThisMonth(date)) bucket = "This Month";
    }

    if (!groupedTasks[bucket]) bucket = "Backlog";
    groupedTasks[bucket].push(task);
  });

  // Sort historical done by completed date descending
  doneHistorical.sort((a, b) => (b.completedAt?.toMillis() || 0) - (a.completedAt?.toMillis() || 0));

  // --- Drag and Drop Handlers ---
  const handleDragStart = (event: any) => {
    setActiveId(event.active.id);
  };

  const handleDragOver = (event: any) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    let targetBucket: TimeBucket | null = null;
    if (String(overId).startsWith("bucket-")) {
      targetBucket = String(overId).replace("bucket-", "") as TimeBucket;
    } else {
      const overTask = tasks.find(t => t.id === overId);
      if (overTask) targetBucket = normalizeBucket(overTask.timeBucket);
    }

    if (!targetBucket) return;

    const sourceBucket = normalizeBucket(activeTask.timeBucket);

    // If bucket changed OR we moved over another task
    if (sourceBucket !== targetBucket || !String(overId).startsWith("bucket-")) {
      setTasks((prev) => {
        const activeIndex = prev.findIndex(t => t.id === activeId);
        let overIndex = prev.findIndex(t => t.id === overId);

        if (overIndex === -1 && String(overId).startsWith("bucket-")) {
          const bucketOrder = ["Today", "This Week", "This Month", "Backlog"];
          const targetIdx = bucketOrder.indexOf(targetBucket!);
          // Find the first task that belongs to a bucket AFTER the target bucket
          overIndex = prev.findIndex(t => bucketOrder.indexOf(normalizeBucket(t.timeBucket)) > targetIdx);
          if (overIndex === -1) overIndex = prev.length;
        }

        if (activeIndex === -1 || overIndex === -1) return prev;

        return arrayMove(prev, activeIndex, overIndex).map(t =>
          t.id === activeId ? { ...t, timeBucket: targetBucket } : t
        );
      });
    }
  };

  const handleDragEnd = async (event: any) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    // handleDragOver has already handled the optimistic state move.
    // We use a functional update to ensure we're working with the latest state
    // that includes the onDragOver movements.
    setTasks((currentTasks) => {
      const updates: { id: string, data: any }[] = [];
      const bucketGroups: Record<string, Task[]> = {
        "Today": [], "This Week": [], "This Month": [], "Backlog": []
      };

      // Group current tasks by their bucket
      currentTasks.forEach(t => {
        const b = normalizeBucket(t.timeBucket);
        if (bucketGroups[b]) bucketGroups[b].push(t);
      });

      // For each bucket, identify tasks whose 'order' property needs updating
      Object.entries(bucketGroups).forEach(([bucketName, items]) => {
        items.forEach((t, idx) => {
          if (t.order !== idx || t.timeBucket !== bucketName) {
            updates.push({
              id: t.id!,
              data: { order: idx, timeBucket: bucketName as TimeBucket }
            });
          }
        });
      });

      if (updates.length > 0) {
        batchUpdateTasks(updates);
      }

      return currentTasks;
    });
  };

  const activeTaskObj = tasks.find(t => t.id === activeId);

  return (
    <main className="container pb-28">
      <header className="mb-0 mt-4" style={{ position: 'relative', marginBottom: '20px' }}>
        <button
          onClick={() => {
            if (fromAskJerry) {
              // Reconstruct Ask Jerry URL with same context params
              const params = new URLSearchParams();
              if (projectId) params.set('projectId', projectId);
              if (projectTitle) params.set('projectTitle', projectTitle);
              router.push(`/ask-jerry?${params.toString()}`);
            } else {
              router.push("/projects");
            }
          }}
          className="text-muted text-sm mb-4 inline-flex items-center gap-1 hover:text-[var(--text-main)]"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit', textDecoration: 'none' }}
        >
          <ArrowLeft size={16} /> Back to {fromAskJerry ? "Conversation" : "Projects"}
        </button>

        {project && (
          <>
            {/* SquarePen/Edit in the top right */}
            <button
              onClick={() => setEditingProject(project)}
              style={{ position: 'absolute', top: '-10px', right: '10px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title="Edit Project"
            >
              <SquarePen size={22} />
            </button>

            <div className="flex items-center" style={{ marginTop: '19px', position: 'relative' }}>
              <div className="flex-1" style={{ position: 'relative' }}>
                <div className="flex items-center" style={{ minHeight: '36px', paddingRight: '60px' }}>
                  <div>
                    <h2 style={{ margin: 0, lineHeight: 1.2, fontWeight: 700, display: 'inline' }}>{project.name}</h2>
                    {(project.isPrivate || project.hideFromHome) && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', marginLeft: '8px' }}>
                        {project.isPrivate && <Lock size={17} strokeWidth={2.5} style={{ color: 'var(--accent-rust)' }} />}
                        {project.hideFromHome && <EyeOff size={17} strokeWidth={2.5} style={{ color: 'var(--accent-olive)' }} />}
                      </span>
                    )}
                  </div>

                  {/* Jerry icon */}
                  {CONFIG.features.askJerry && (
                    <button
                      onClick={() => window.location.href = `/ask-jerry?projectId=${project.id}&projectTitle=${encodeURIComponent(project.name)}`}
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex'
                      }}
                      title="Ask Jerry about this project"
                    >
                      <div style={{ position: 'relative', width: '36px', height: '36px', borderRadius: '8px', overflow: 'hidden' }}>
                        <Image
                          src="/jerry-portrait-new.png"
                          alt="Jerry"
                          fill
                          style={{ objectFit: 'contain', mixBlendMode: 'multiply' }}
                        />
                      </div>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {project && project.summary && (
          <p className="text-muted text-sm mt-[10px] p-3 bg-gray-50 rounded-lg border border-gray-100">{project.summary}</p>
        )}
      </header>

      <form onSubmit={handleAddTask} className="mb-8">
        <div className="flex flex-col gap-3">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
            <GrowingTextarea
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder={`Add to ${selectedBucket}...`}
              disabled={loading}
              style={{
                flex: 1,
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                fontSize: '16px',
                outline: 'none',
                fontFamily: 'inherit',
                backgroundColor: 'white'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleAddTask(e as any);
                }
              }}
            />
            <button
              type="submit"
              disabled={loading || !newTaskTitle.trim()}
              className="btn btn-primary"
              style={{ width: '60px', padding: '0', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'auto' }}
            >
              <Plus size={30} />
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <select
              value={selectedBucket} onChange={(e) => setSelectedBucket(e.target.value as TimeBucket)}
              style={{ flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'white', fontSize: '14px', outline: 'none', height: '46px' }}
            >
              <option value="Today">Today</option>
              <option value="This Week">Week</option>
              <option value="This Month">Month</option>
              <option value="Backlog">Backlog</option>
            </select>

            <div
              onClick={() => { if (!project?.isPrivate) setIsNewTaskPrivate(!isNewTaskPrivate); }}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '0 12px',
                background: 'white',
                borderRadius: '12px',
                border: `1px solid ${(project?.isPrivate || isNewTaskPrivate) ? 'var(--accent-rust)' : 'var(--border-color)'}`,
                cursor: project?.isPrivate ? 'not-allowed' : 'pointer',
                height: '46px',
                opacity: project?.isPrivate ? 0.7 : 1
              }}
            >
              <div style={{ color: (project?.isPrivate || isNewTaskPrivate) ? 'var(--accent-rust)' : 'var(--text-main)', display: 'flex' }}>
                {(project?.isPrivate || isNewTaskPrivate) ? <Lock size={16} /> : <Unlock size={16} />}
              </div>
              <span style={{ fontSize: '14px', fontWeight: 500, color: (project?.isPrivate || isNewTaskPrivate) ? 'var(--accent-rust)' : 'var(--text-main)' }}>
                {(project?.isPrivate || isNewTaskPrivate) ? 'Private' : 'Shared'}
              </span>
            </div>
          </div>
        </div>
      </form>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', borderBottom: project?.isPrivate ? 'none' : '1px solid var(--border-color)', justifyContent: 'space-between', alignItems: 'center' }}>
        {!project?.isPrivate && CONFIG.members.length > 1 && (
          <div style={{ display: 'flex', gap: '16px' }}>
            {["All", ...CONFIG.members.map(m => m.name), "Shared"].map(f => {
              const count = tasks.filter(t => {
                if (t.status === "Done") return false;
                if (normalizeBucket(t.timeBucket) === "Backlog") return false;
                if (f === "Shared") {
                  if (t.owner !== "Unassigned" || t.isPrivate) return false;
                } else if (f !== "All" && t.owner !== f) {
                  return false;
                }
                if (t.isPrivate && t.createdBy && (!user || t.createdBy !== user.uid)) return false;
                return true;
              }).length;

              return (
                <button
                  key={f} onClick={() => setActiveFilter(f)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: 600,
                    color: activeFilter === f ? 'var(--accent-color)' : 'var(--text-light)',
                    borderBottom: activeFilter === f ? '2px solid var(--accent-color)' : '2px solid transparent', paddingBottom: '8px',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {f}
                  {f !== "All" && (
                    <span style={{ fontSize: '12px', opacity: 0.7, fontWeight: 500 }}>
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={openBulkAdd}
          className="btn"
          style={{ background: 'white', border: '1px solid var(--border-color)', color: 'var(--text-main)', padding: '0 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '14px', height: '36px', width: 'auto', marginTop: '-18px', marginBottom: '0px', marginLeft: 'auto' }}
        >
          <ListPlus size={18} /> Existing
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        {/* Main Buckets */}
        {["Today", "This Week", "This Month", "Backlog"].map((bucket) => (
          <section key={bucket} className="mb-6">
            <button
              onClick={() => toggleSection(bucket)}
              style={{ width: '100%', background: 'none', border: 'none', padding: '0', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '12px' }}
            >
              <h2 style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: bucket === 'Backlog' ? 'var(--accent-periwinkle)' : 'var(--text-light)', letterSpacing: '0.05em', display: 'flex', alignItems: 'center' }}>
                {bucket === 'Backlog' && <Snowflake size={14} style={{ marginRight: '6px' }} />}
                {bucket} ({groupedTasks[bucket as TimeBucket].length})
              </h2>
              <ChevronDown size={14} style={{ transform: expandedSections[bucket] ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', color: 'var(--text-light)' }} />
            </button>

            {expandedSections[bucket] && (
              <DroppableBucketContainer id={bucket} items={groupedTasks[bucket as TimeBucket].map(t => t.id!)}>
                {groupedTasks[bucket as TimeBucket].length === 0 ? (
                  <div style={{ padding: '12px', border: '1px dashed var(--border-color)', borderRadius: '12px', textAlign: 'center', fontSize: '13px', color: 'var(--text-light)' }}>
                    Drop tasks here
                  </div>
                ) : (
                  groupedTasks[bucket as TimeBucket].map((task) => (
                    <SortableTaskItem key={task.id} task={task} onToggle={() => toggleTaskStatus(task)} onEdit={() => setEditingTask(task)} onDetail={() => router.push(`/tasks/${task.id}?fromProject=${id}`)} projects={project ? [project] : []} />
                  ))
                )}
              </DroppableBucketContainer>
            )}
          </section>
        ))}

        <DragOverlay>
          {activeId && activeTaskObj ? (
            <div className="shadow-2xl rounded-xl scale-105 transition-transform" style={{ cursor: 'grabbing' }}>
              <TaskCard task={activeTaskObj} onToggle={() => { }} onEdit={() => { }} onDetail={() => { }} projects={project ? [project] : []} isDragging={true} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Completed */}
      <section className="mb-6 mt-12">
        <button
          onClick={() => toggleSection("Completed")}
          style={{ width: '100%', background: 'none', border: 'none', padding: '0', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '12px' }}
        >
          <h2 style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-light)', letterSpacing: '0.05em', display: 'flex', alignItems: 'center' }}>
            <CheckCircle2 size={14} style={{ marginRight: '6px' }} />
            Completed ({doneHistorical.length})
          </h2>
          <ChevronDown size={14} style={{ transform: expandedSections["Completed"] ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', color: 'var(--text-light)' }} />
        </button>

        {expandedSections["Completed"] && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {doneHistorical.length === 0 ? (
              <div style={{ padding: '12px', border: '1px dashed var(--border-color)', borderRadius: '12px', textAlign: 'center', fontSize: '13px', color: 'var(--text-light)' }}>
                No completed tasks yet.
              </div>
            ) : (
              doneHistorical.map((task) => (
                <TaskCard key={task.id} task={task} onToggle={() => toggleTaskStatus(task)} onEdit={() => setEditingTask(task)} onDetail={() => router.push(`/tasks/${task.id}?fromProject=${id}`)} projects={project ? [project] : []} isHistoricalDone={true} />
              ))
            )}
          </div>
        )}
      </section>

      {/* Edit Task Modal */}
      {editingTask && (
        <EditTaskModal
          task={editingTask}
          projects={project ? [project] : []}
          onClose={() => setEditingTask(null)}
          onSave={async (updatedTask) => {
            await updateTask(updatedTask.id!, updatedTask);
            setEditingTask(null);
          }}
          onDelete={handleDeleteTask}
          setTask={setEditingTask}
        />
      )}

      {/* Icon picker — stacks on top of Edit modal */}
      {editingProject && showIconPicker && (
        <ProjectIconPicker
          currentIcon={editingProject.icon ?? DEFAULT_PROJECT_ICON}
          currentColor={editingProject.iconColor ?? DEFAULT_PROJECT_COLOR}
          onSelect={(iconName) => setEditingProject({ ...editingProject, icon: iconName })}
          onClose={() => setShowIconPicker(false)}
        />
      )}

      {/* Project Edit Modal */}
      {editingProject && (
        <div className="modal-overlay" onClick={() => setEditingProject(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="flex-between mb-6">
              <h2 className="text-lg font-bold">Edit Project</h2>
              <button onClick={() => setEditingProject(null)}><X size={24} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Save at top — matches Edit Task modal */}
              <button
                onClick={handleUpdateProject}
                className="btn btn-primary"
                style={{ padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: 600 }}
              >
                Save Changes
              </button>

              <div>
                <label className="label">Project Title</label>
                <input
                  type="text" value={editingProject.name}
                  onChange={e => setEditingProject({ ...editingProject, name: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="label">Privacy</label>
                <div
                  onClick={() => setEditingProject({ ...editingProject, isPrivate: !editingProject.isPrivate })}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '12px', padding: '16px',
                    background: 'var(--bg-secondary)', borderRadius: '12px',
                    border: '1px solid var(--border-color)', cursor: 'pointer'
                  }}
                >
                  <div style={{ color: editingProject.isPrivate ? 'var(--accent-rust)' : 'var(--text-light)' }}>
                    {editingProject.isPrivate ? <Lock size={20} /> : <Users size={20} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                      {editingProject.isPrivate ? 'Private Project' : 'Shared Project'}
                    </p>
                    <p style={{ fontSize: '12px', color: 'var(--text-light)', margin: '2px 0 0 0' }}>
                      {editingProject.isPrivate ? 'Only visible to you' : 'Visible to everyone'}
                    </p>
                  </div>
                  <div style={{ width: '40px', height: '24px', background: editingProject.isPrivate ? 'var(--accent-rust)' : 'var(--border-color)', borderRadius: '12px', position: 'relative', transition: 'background 0.2s' }}>
                    <div style={{ width: '18px', height: '18px', background: 'white', borderRadius: '50%', position: 'absolute', top: '3px', left: editingProject.isPrivate ? '19px' : '3px', transition: 'left 0.2s' }} />
                  </div>
                </div>
              </div>

              <div>
                <label className="label">Visibility</label>
                <div
                  onClick={() => setEditingProject({ ...editingProject, hideFromHome: !editingProject.hideFromHome })}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '12px', padding: '16px',
                    background: 'var(--bg-secondary)', borderRadius: '12px',
                    border: '1px solid var(--border-color)', cursor: 'pointer'
                  }}
                >
                  <div style={{ color: editingProject.hideFromHome ? 'var(--accent-olive)' : 'var(--text-light)' }}>
                    {editingProject.hideFromHome ? <EyeOff size={20} /> : <Eye size={20} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                      {editingProject.hideFromHome ? 'Tasks Hidden from Main List' : 'Tasks Visible on Main List'}
                    </p>
                  </div>
                  <div style={{
                    width: '40px', height: '24px',
                    background: editingProject.hideFromHome ? 'var(--accent-olive)' : 'var(--border-color)',
                    borderRadius: '12px', position: 'relative', transition: 'background 0.2s'
                  }}>
                    <div style={{
                      width: '18px', height: '18px', background: 'white', borderRadius: '50%',
                      position: 'absolute', top: '3px',
                      left: editingProject.hideFromHome ? '19px' : '3px', transition: 'left 0.2s'
                    }} />
                  </div>
                </div>
              </div>

              <div>
                <label className="label">Icon</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {(() => {
                    const Icon = getProjectIcon(editingProject.icon ?? DEFAULT_PROJECT_ICON);
                    const color = editingProject.iconColor ?? DEFAULT_PROJECT_COLOR;
                    return (
                      <div className="project-icon-box" style={{ width: '48px', height: '48px', flexShrink: 0, color }}>
                        <Icon size={24} />
                      </div>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setShowIconPicker(true)}
                    className="btn btn-outline"
                    style={{ flex: 1, padding: '12px', fontSize: '14px' }}
                  >
                    Change Icon
                  </button>
                </div>
              </div>

              <div>
                <label className="label">Icon Color</label>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${PROJECT_COLORS.length}, 1fr)`, gap: '6px' }}>
                  {PROJECT_COLORS.map(({ value, label }) => {
                    const selected = (editingProject.iconColor ?? DEFAULT_PROJECT_COLOR) === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setEditingProject({ ...editingProject, iconColor: value })}
                        title={label}
                        style={{
                          aspectRatio: '1', width: '100%', borderRadius: '50%', background: value,
                          border: selected ? `3px solid var(--text-main)` : '3px solid transparent',
                          outline: selected ? `2px solid ${value}` : 'none',
                          outlineOffset: '2px', cursor: 'pointer', padding: 0,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="label">Summary (Notes for all tasks)</label>
                <textarea
                  value={editingProject.summary || ""}
                  onChange={e => setEditingProject({ ...editingProject, summary: e.target.value })}
                  className="input-field"
                  rows={3}
                  placeholder="e.g. Dimensions for the new fence..."
                />
              </div>

              <div>
                <label className="label">Status</label>
                <select
                  value={editingProject.status || "Active"}
                  onChange={e => setEditingProject({ ...editingProject, status: e.target.value as "Active" | "Completed" })}
                  className="input-field"
                >
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="mt-4 pt-4 border-t border-[var(--border-color)]">
                <button
                  onClick={() => handleDeleteProject(editingProject.id!)}
                  className="btn w-full"
                  style={{ background: '#FEF2F2', color: '#DC2626', border: '1px solid #FCA5A5' }}
                >
                  Delete Project
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Add Tasks Modal */}
      {showBulkAdd && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div className="flex-between mb-4">
              <div>
                <h2 className="text-lg font-bold">Add Existing Tasks to {project?.name}</h2>
                <p className="text-sm text-muted">Select uncategorized tasks to move to this project.</p>
              </div>
              <button onClick={() => setShowBulkAdd(false)}><X size={24} /></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '4px' }}>
              {uncategorizedTasks.length === 0 ? (
                <div className="text-center text-muted py-8">No active uncategorized tasks found.</div>
              ) : (
                uncategorizedTasks.map(task => (
                  <div
                    key={task.id}
                    onClick={() => {
                      const newSet = new Set(selectedTaskIds);
                      if (newSet.has(task.id!)) newSet.delete(task.id!);
                      else newSet.add(task.id!);
                      setSelectedTaskIds(newSet);
                    }}
                    className={`card ${selectedTaskIds.has(task.id!) ? 'border-[var(--accent-color)] bg-[#FAFAFC]' : ''}`}
                    style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', transition: 'all 0.2s', border: selectedTaskIds.has(task.id!) ? '2px solid var(--accent-color)' : '1px solid var(--border-color)' }}
                  >
                    <div style={{ color: selectedTaskIds.has(task.id!) ? 'var(--accent-color)' : 'var(--text-light)' }}>
                      {selectedTaskIds.has(task.id!) ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                    </div>
                    <div style={{ fontWeight: 500, fontSize: '14px', flex: 1 }}>{task.title}</div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-[var(--border-color)]">
              <button
                onClick={handleBulkAdd}
                disabled={selectedTaskIds.size === 0}
                className="btn btn-primary w-full"
              >
                Add {selectedTaskIds.size} Task{selectedTaskIds.size !== 1 ? 's' : ''} to Project
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
