"use client";

import { useState, useEffect } from "react";
import { CloudRain, Sun, Cloud, Plus, CheckCircle2, Circle, Calendar, User, Briefcase, X, Edit2, Trash2, Snowflake, ChevronDown, MapPin, GripVertical, Lock, Unlock } from "lucide-react";
import { collection, query, orderBy, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addTask, updateTask, updateTaskStatus, deleteTask, getProjects, addProject, batchUpdateTasks, Task, Project, TaskStatus, TimeBucket, normalizeBucket } from "@/lib/firestore";
import { format, isToday, isPast, isThisWeek, isThisMonth } from "date-fns";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { DndContext, closestCorners, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';
import { CONFIG } from "@/config";

// Prevents PointerSensor from intercepting touch events — touch is handled
// exclusively by TouchSensor so its delay constraint actually applies on iOS.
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
import { useDroppable } from '@dnd-kit/core';
import { useRouter } from "next/navigation";
import EditTaskModal from "@/components/EditTaskModal";
import GrowingTextarea from "@/components/GrowingTextarea";
import { useAuth } from "@/components/AuthProvider";


// Weather Widget (Compact Header Version)
function WeatherWidget() {
  const [forecast, setForecast] = useState<any>(null);

  useEffect(() => {
    const fetchWeather = async () => {
      try {
        const lat = CONFIG.location.lat;
        const lon = CONFIG.location.lon;
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=precipitation_probability&temperature_unit=fahrenheit&forecast_days=1`);
        const data = await res.json();
        setForecast(data);
      } catch (e) { }
    };
    fetchWeather();
    const interval = setInterval(fetchWeather, 300000);
    return () => clearInterval(interval);
  }, []);

  if (!forecast || !forecast.current_weather || !forecast.hourly) return <div style={{ minWidth: '80px', minHeight: '60px' }} />;

  const current = forecast.current_weather;
  const hourly = forecast.hourly;
  const currentHour = new Date().getHours();

  let nextEventHour = null;
  let isCurrentlyDry = hourly.precipitation_probability[currentHour] < 15;

  for (let i = currentHour + 1; i < hourly.precipitation_probability.length; i++) {
    if ((isCurrentlyDry && hourly.precipitation_probability[i] >= 15) || (!isCurrentlyDry && hourly.precipitation_probability[i] < 15)) {
      nextEventHour = i;
      break;
    }
  }

  const formatHour = (h: number) => {
    const hour = h % 12 || 12;
    return `${hour}${h >= 12 ? 'pm' : 'am'}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', textAlign: 'right' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {isCurrentlyDry ? <Sun size={20} className="text-yellow-500" /> : <CloudRain size={20} className="text-blue-500" />}
        <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)' }}>{Math.round(current.temperature)}°</span>
      </div>
      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
        {isCurrentlyDry ? "Clear" : "Raining"}
      </div>
      {nextEventHour && (
        <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-light)' }}>
          {isCurrentlyDry ? `Rain starts ${formatHour(nextEventHour)}` : `Rain stops ${formatHour(nextEventHour)}`}
        </div>
      )}
      {!nextEventHour && (
        <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-light)' }}>
          {isCurrentlyDry ? "Dry day" : "Rainy day"}
        </div>
      )}
    </div>
  );
}

import { SortableTaskItem, DroppableBucketContainer, TaskCard } from "@/components/TaskDnd";

export default function Dashboard() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const router = useRouter();
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [selectedBucket, setSelectedBucket] = useState<TimeBucket>("Today");
  const [loading, setLoading] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [isNewTaskPrivate, setIsNewTaskPrivate] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    "Today": true,
    "This Week": true,
    "This Month": true,
    "Backlog": false,
    "Completed": false
  });

  const sensors = useSensors(
    useSensor(MouseOnlyPointerSensor, { activationConstraint: { distance: 20 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 20 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    const unsubscribeTasks = onSnapshot(collection(db, "tasks"), (snapshot) => {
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
    const unsubscribeProjects = onSnapshot(collection(db, "projects"), (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Project[]);
    });
    return () => { unsubscribeTasks(); unsubscribeProjects(); };
  }, []);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setLoading(true);
    await addTask({
      title: newTaskTitle.trim(),
      status: "To-Do",
      owner: isNewTaskPrivate ? "Unassigned" : (activeFilter === "All" ? "Unassigned" : activeFilter),
      projectId: null,
      timeBucket: selectedBucket,
      order: 0,
      createdBy: user?.uid,
      isPrivate: isNewTaskPrivate
    });
    setNewTaskTitle("");
    setIsNewTaskPrivate(false);
    setLoading(false);
  };

  const toggleTaskStatus = async (task: Task) => {
    if (!task.id) return;
    await updateTaskStatus(task.id, task.status === "Done" ? "To-Do" : "Done");
  };

  const handleDeleteTask = async (id: string) => {
    if (confirm("Delete this task?")) {
      await deleteTask(id);
      setEditingTask(null);
    }
  };

  const handleUpdateTask = async () => {
    if (!editingTask || !editingTask.id) return;
    await updateTask(editingTask.id, editingTask);
    setEditingTask(null);
  };

  // --- Filtering & Grouping Logic ---
  // Single source of truth for "should this task appear on Home for this user?"
  // Used for both the rendered list AND the per-owner counts so they can't drift.
  const isVisibleOnHome = (t: Task, ownerFilter: string): boolean => {
    if (ownerFilter === "Shared") {
      if (t.owner !== "Unassigned" || t.isPrivate) return false;
    } else if (ownerFilter !== "All" && t.owner !== ownerFilter) {
      return false;
    }

    const project = projects.find(p => p.id === t.projectId);

    // Task-level explicit hide wins.
    if (t.hideFromHome === true) return false;
    // If task is not explicitly visible (false), inherit project hide.
    if (t.hideFromHome !== false && project?.hideFromHome) return false;

    // Privacy: private tasks only show to their creator.
    if (t.isPrivate && t.createdBy) {
      if (!user || t.createdBy !== user.uid) return false;
    }

    return true;
  };

  const filteredTasks = tasks.filter(t => isVisibleOnHome(t, activeFilter));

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

    let bucket: TimeBucket = normalizeBucket(task.timeBucket);
    if (bucket === "Backlog" && task.dueDate) {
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
      <header className="flex-between" style={{ marginTop: '-5px', marginBottom: '20px', alignItems: 'flex-end', minHeight: '65px' }}>
        <h1 style={{ fontSize: '36px', margin: 0, lineHeight: 1 }}>Inbox</h1>
        {CONFIG.features.weather && <WeatherWidget />}
      </header>

      <form onSubmit={handleAddTask} style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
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
              style={{ 
                width: '60px', 
                padding: '0', 
                borderRadius: '12px', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                height: 'auto'
              }}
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
              onClick={() => setIsNewTaskPrivate(!isNewTaskPrivate)}
              style={{ 
                flex: 1,
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                gap: '8px', 
                padding: '0 12px', 
                background: 'white', 
                borderRadius: '12px', 
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
                height: '46px'
              }}
            >
              <div style={{ color: isNewTaskPrivate ? 'var(--accent-rust)' : 'var(--text-main)', display: 'flex' }}>
                {isNewTaskPrivate ? <Lock size={16} /> : <Unlock size={16} />}
              </div>
              <span style={{ fontSize: '14px', fontWeight: 500, color: isNewTaskPrivate ? 'var(--accent-rust)' : 'var(--text-main)' }}>
                {isNewTaskPrivate ? 'Private' : 'Shared'}
              </span>
            </div>
          </div>
        </div>
      </form>

      {CONFIG.members.length > 1 && (
        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', borderBottom: '1px solid var(--border-color)' }}>
          {["All", ...CONFIG.members.map(m => m.name), "Shared"].map(f => {
            const count = tasks.filter(t => t.status !== "Done" && normalizeBucket(t.timeBucket) !== "Backlog" && isVisibleOnHome(t, f)).length;

            return (
              <button
                key={f} onClick={() => setActiveFilter(f)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: 600,
                  color: activeFilter === f ? 'var(--accent-color)' : 'var(--text-light)',
                  borderBottom: activeFilter === f ? '2px solid var(--accent-color)' : '2px solid transparent', paddingBottom: '8px',
                  transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', gap: '4px'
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
                    <SortableTaskItem key={task.id} task={task} onToggle={() => toggleTaskStatus(task)} onEdit={() => setEditingTask(task)} onDetail={() => router.push(`/tasks/${task.id}`)} projects={projects} />
                  ))
                )}
              </DroppableBucketContainer>
            )}
          </section>
        ))}

        <DragOverlay>
          {activeId && activeTaskObj ? (
            <div className="shadow-2xl rounded-xl scale-105 transition-transform" style={{ cursor: 'grabbing' }}>
              <TaskCard task={activeTaskObj} onToggle={() => { }} onEdit={() => { }} onDetail={() => { }} projects={projects} isDragging={true} />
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
                <TaskCard key={task.id} task={task} onToggle={() => toggleTaskStatus(task)} onEdit={() => setEditingTask(task)} onDetail={() => router.push(`/tasks/${task.id}`)} projects={projects} isHistoricalDone={true} />
              ))
            )}
          </div>
        )}
      </section>

      {/* Edit Modal */}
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


