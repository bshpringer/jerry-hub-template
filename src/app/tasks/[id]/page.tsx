"use client";

import { useState, useEffect, use } from "react";
import { ArrowLeft, Calendar, User, Briefcase, CheckCircle2, Circle, SquarePen, Share, Lock, EyeOff } from "lucide-react";
import { doc, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { updateTask, updateTaskStatus, Task, Project, TaskStatus } from "@/lib/firestore";
import Link from "next/link";
import { format } from "date-fns";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import EditTaskModal from "@/components/EditTaskModal";
import { deleteTask } from "@/lib/firestore";
import { collection, getDocs } from "firebase/firestore";
import { useAuth } from "@/components/AuthProvider";
import { CONFIG } from "@/config";

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromProject = searchParams.get("fromProject");
  const fromAskJerry = searchParams.get("fromAskJerry");
  const taskId = searchParams.get("taskId");
  const taskTitle = searchParams.get("taskTitle");
  const projectId = searchParams.get("projectId");
  const projectTitle = searchParams.get("projectTitle");
  const { user } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editBuffer, setEditBuffer] = useState<Task | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [toast, setToast] = useState<string>("");

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "tasks", id), (docSnap) => {
      if (docSnap.exists()) {
        const data = { id: docSnap.id, ...docSnap.data() } as Task;
        setTask(data);
      }
    });

    // Fetch projects for the modal
    const fetchProjects = async () => {
      const projsSnap = await getDocs(collection(db, "projects"));
      setProjects(projsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as Project[]);
    };
    fetchProjects();

    return () => unsub();
  }, [id]);

  // Privacy guard: redirect non-owners away from private tasks (or tasks in private projects).
  // Mirrors the pattern in /projects/[id]/page.tsx.
  useEffect(() => {
    if (!task || !user) return;
    const project = task.projectId ? projects.find(p => p.id === task.projectId) : undefined;
    const isEffectivePrivate = task.isPrivate || project?.isPrivate;
    if (isEffectivePrivate && task.createdBy && task.createdBy !== user.uid) {
      router.push("/");
    }
  }, [task, projects, user, router]);

  const taskProject = task ? projects.find(p => p.id === task.projectId) : undefined;
  const fromProjectObj = fromProject ? projects.find(p => p.id === fromProject) : undefined;
  const isEffectivePrivate = !!(task?.isPrivate || taskProject?.isPrivate);
  const isEffectiveHidden = !!(task?.hideFromHome || taskProject?.hideFromHome);

  const handleShare = async () => {
    if (!task || !task.id || isEffectivePrivate) return;
    const url = `${window.location.origin}/tasks/${task.id}`;
    const isMobile = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    if (isMobile && navigator.share) {
      try { await navigator.share({ url }); } catch { /* user cancelled */ }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        setToast("Link copied");
        setTimeout(() => setToast(""), 1500);
      } catch {
        setToast("Could not copy link");
        setTimeout(() => setToast(""), 1500);
      }
    }
  };

  const handleToggle = async () => {
    if (!task || !task.id) return;
    const newStatus = task.status === "Done" ? "To-Do" : "Done";
    await updateTaskStatus(task.id, newStatus as TaskStatus);
  };

  const handleSave = async (updatedTask: Task) => {
    if (!updatedTask.id) return;
    await updateTask(updatedTask.id, updatedTask);
    setShowEditModal(false);
  };

  const handleDelete = async (taskId: string) => {
    if (confirm("Are you sure you want to delete this task?")) {
      await deleteTask(taskId);
      if (fromProject) {
        router.push(`/projects/${fromProject}`);
      } else {
        router.push('/');
      }
    }
  };

  if (!task) return <div className="container py-20 text-center text-muted">Loading task...</div>;

  return (
    <main className="container pb-20">
      <header className="mb-0 mt-4" style={{ position: 'relative', marginBottom: '22px' }}>
        <button
          onClick={() => {
            if (fromAskJerry) {
              // Reconstruct Ask Jerry URL with same context params
              const params = new URLSearchParams();
              if (taskId) params.set('taskId', taskId);
              if (taskTitle) params.set('taskTitle', taskTitle);
              if (projectId) params.set('projectId', projectId);
              if (projectTitle) params.set('projectTitle', projectTitle);
              router.push(`/ask-jerry?${params.toString()}`);
            } else if (fromProject) {
              router.push(`/projects/${fromProject}`);
            } else {
              router.back();
            }
          }}
          className="text-muted text-sm mb-4 inline-flex items-center gap-1 hover:text-[var(--text-main)]"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
        >
          <ArrowLeft size={16} /> {fromProjectObj ? `Back to ${fromProjectObj.name}` : fromAskJerry ? "Back to conversation" : "Back"}
        </button>

        {/* Controls in the very top right corner */}
        <button
          onClick={isEffectivePrivate ? undefined : handleShare}
          disabled={isEffectivePrivate}
          style={{
            position: 'absolute',
            top: '-11px',
            right: '50px',
            background: 'none',
            border: 'none',
            cursor: isEffectivePrivate ? 'not-allowed' : 'pointer',
            color: 'var(--text-light)',
            opacity: isEffectivePrivate ? 0.35 : 1,
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title={isEffectivePrivate ? "Private task — can't share" : "Share Task"}
        >
          <Share size={22} />
        </button>

        <button
          onClick={() => setShowEditModal(true)}
          style={{ position: 'absolute', top: '-10px', right: '10px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          title="Edit Task"
        >
          <SquarePen size={22} />
        </button>

        {toast && (
          <div
            style={{
              position: 'fixed',
              bottom: '90px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'var(--accent-rust)',
              color: 'white',
              padding: '10px 18px',
              borderRadius: '999px',
              fontSize: '14px',
              fontWeight: 600,
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              zIndex: 1000,
              pointerEvents: 'none'
            }}
          >
            {toast}
          </div>
        )}
        
        <div style={{ marginTop: '10px' }}>
          {/* Circle + title row: items-center scoped to just these two, so circle centers against text height only */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', paddingRight: '60px', position: 'relative' }}>
            <button onClick={handleToggle} style={{ background: 'none', border: 'none', cursor: 'pointer', color: task.status === 'Done' ? 'var(--accent-color)' : 'var(--border-color)', display: 'flex', flexShrink: 0 }}>
              {task.status === "Done" ? <CheckCircle2 size={32} /> : <Circle size={32} />}
            </button>
            <div>
              <h2 className={task.status === 'Done' ? 'line-through text-muted' : ''} style={{ margin: 0, lineHeight: 1.2, fontWeight: 700, display: 'inline' }}>{task.title}</h2>
              {(isEffectivePrivate || isEffectiveHidden) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', marginLeft: '8px' }}>
                  {isEffectivePrivate && <Lock size={17} strokeWidth={2.5} style={{ color: 'var(--accent-rust)' }} />}
                  {isEffectiveHidden && <EyeOff size={17} strokeWidth={2.5} style={{ color: 'var(--accent-olive)' }} />}
                </span>
              )}
            </div>

            {/* Jerry portrait — absolute so it doesn't affect circle centering */}
            {CONFIG.features.askJerry && (
              <button
                onClick={() => router.push(`/ask-jerry?taskId=${task.id}&taskTitle=${encodeURIComponent(task.title)}`)}
                style={{ position: 'absolute', right: '12px', top: '0', background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Ask Jerry for help"
              >
                <div style={{ position: 'relative', width: '36px', height: '36px', borderRadius: '10px', overflow: 'hidden' }}>
                  <Image src="/jerry-portrait-new.png" alt="Jerry" fill style={{ objectFit: 'contain', mixBlendMode: 'multiply' }} />
                </div>
              </button>
            )}
          </div>

          {/* Tags — indented to align under the title text (past circle 32px + gap 16px) */}
          <div className="flex flex-wrap gap-3 mt-2" style={{ paddingLeft: '48px' }}>
            <div className="task-badge py-1 px-2">
              <User size={12} /> {task.owner}
            </div>
            {task.dueDate && (
              <div className="task-badge py-1 px-2">
                <Calendar size={12} /> Due: {format(task.dueDate.toDate(), "MMM d")}
              </div>
            )}
            {task.projectId && (
              <div className="task-badge py-1 px-2">
                <Briefcase size={12} /> {taskProject?.name ?? 'Project'}
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="card" style={{minHeight: '400px', padding: '32px'}}>
        <div className="flex-between mb-4">
          <h2 className="text-sm font-bold uppercase tracking-widest text-muted">Details & Notes</h2>
        </div>

        <div className="prose max-w-none">
          {task.notes ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {task.notes}
            </ReactMarkdown>
          ) : (
            <p className="text-muted italic">No details yet. Click edit to add a recipe, link, or notes.</p>
          )}
        </div>
      </section>

      {showEditModal && task && (
        <EditTaskModal 
          task={task}
          projects={projects}
          onClose={() => setShowEditModal(false)}
          onSave={handleSave}
          onDelete={handleDelete}
          setTask={setTask}
        />
      )}
    </main>
  );
}
