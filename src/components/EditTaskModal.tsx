"use client";

import { Plus, CheckCircle2, Circle, ArrowLeft, Calendar, User, X, Edit2, Trash2, ListPlus, ChevronDown, Snowflake, Sparkles, EyeOff, Eye, SquarePen, Lock, Unlock, Users, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import { Timestamp } from "firebase/firestore";
import { Task, Project, TaskStatus, TimeBucket, addProject, normalizeBucket } from "@/lib/firestore";
import { useState, useEffect } from "react";
import GrowingTextarea from "./GrowingTextarea";
import { useAuth } from "./AuthProvider";
import { CONFIG } from "@/config";

interface EditTaskModalProps {
  task: Task;
  projects: Project[];
  onClose: () => void;
  onSave: (updatedTask: Task) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  setTask: (task: Task) => void;
}

export default function EditTaskModal({ task: initialTask, projects, onClose, onSave, onDelete }: EditTaskModalProps) {
  const { user } = useAuth();
  const [task, setLocalTask] = useState<Task>({ ...initialTask });
  // Local mirror of projects so newly-created projects show up in the dropdown
  // immediately, before the parent's Firestore subscription catches up.
  const [localProjects, setLocalProjects] = useState<Project[]>(projects);
  useEffect(() => { setLocalProjects(projects); }, [projects]);
  const projectIsPrivate = task.projectId ? localProjects.find(p => p.id === task.projectId)?.isPrivate : false;
  
  useEffect(() => {
    // Prevent background scrolling
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, []);

  const handleUpdateTask = () => {
    onSave(task);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="flex-between mb-6">
          <h2 className="text-lg font-bold">Edit Task</h2>
          <button 
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)' }}
          >
            <X size={24} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Save Changes moved to top */}
          <button 
            onClick={handleUpdateTask} 
            className="btn btn-primary"
            style={{ padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: 600 }}
          >
            Save Changes
          </button>

          <div>
            <label className="label">Title</label>
            <GrowingTextarea
              value={task.title}
              onChange={(e) => setLocalTask({...task, title: e.target.value})}
              placeholder="Task title..."
            />
          </div>

          <div className="flex gap-4">
            <div style={{flex: 1, minWidth: 0}}>
              <label className="label">Time Bucket</label>
              <select
                value={normalizeBucket(task.timeBucket)}
                onChange={(e) => setLocalTask({...task, timeBucket: e.target.value as TimeBucket})}
                className="input-field"
              >
                <option value="Today">Today</option>
                <option value="This Week">This Week</option>
                <option value="This Month">This Month</option>
                <option value="Backlog">Backlog</option>
              </select>
            </div>
            <div style={{flex: 1, minWidth: 0}}>
              <label className="label">Due Date (Optional)</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  type="date" 
                  value={task.dueDate ? format(task.dueDate.toDate(), "yyyy-MM-dd") : ""}
                  onChange={(e) => {
                    if (e.target.value) {
                      // Create date at 11:59:59 PM local time for the selected day
                      const [year, month, day] = e.target.value.split('-').map(Number);
                      const localDate = new Date(year, month - 1, day, 23, 59, 59);
                      setLocalTask({...task, dueDate: Timestamp.fromDate(localDate)});
                    } else {
                      setLocalTask({...task, dueDate: null});
                    }
                  }}
                  className="input-field"
                  style={{ flex: 1 }}
                />
                {task.dueDate && (
                  <button 
                    onClick={() => setLocalTask({...task, dueDate: null})}
                    className="btn" 
                    style={{ padding: '0 12px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: 'var(--text-light)', width: 'auto' }}
                    title="Clear Due Date"
                  >
                    <X size={20} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex gap-4">
            {CONFIG.members.length > 1 && (
              <div style={{flex: 1, minWidth: 0}}>
                <label className="label">Owner</label>
                <select
                  value={task.owner}
                  onChange={(e) => setLocalTask({...task, owner: e.target.value})}
                  className="input-field"
                >
                  <option value="Unassigned">Unassigned</option>
                  {CONFIG.members.map(m => (
                    <option key={m.name} value={m.name}>{m.name}</option>
                  ))}
                  <option value="Shared">Shared</option>
                </select>
              </div>
            )}
            <div style={{flex: 1, minWidth: 0}}>
              <label className="label">Link to Project</label>
              <select
                value={task.projectId || ""}
                onChange={async (e) => {
                  if (e.target.value === "__create__") {
                    const name = prompt("Enter new project name:");
                    if (name && name.trim()) {
                      const newProjectRef = await addProject({ name: name.trim() });
                      // Optimistically add the new project so the dropdown shows
                      // it as selected before the parent's snapshot updates.
                      setLocalProjects(prev => [...prev, { id: newProjectRef.id, name: name.trim() } as Project]);
                      setLocalTask({...task, projectId: newProjectRef.id});
                    }
                    return;
                  }
                  setLocalTask({...task, projectId: e.target.value || null});
                }}
                className="input-field"
              >
                <option value="">No Project</option>
                {[...localProjects]
                  .sort((a, b) => {
                    if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
                    return (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
                  })
                  .map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))
                }
                <option value="__create__">＋ New project…</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label">Privacy</label>
            <div
              onClick={() => {
                if (projectIsPrivate) return;
                const newPrivate = !task.isPrivate;
                const newOwner = task.owner;
                setLocalTask({
                  ...task,
                  isPrivate: newPrivate,
                  owner: newOwner,
                  createdBy: newPrivate ? (task.createdBy || user?.uid) : task.createdBy
                });
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: '12px', padding: '16px',
                background: 'var(--bg-secondary)', borderRadius: '12px',
                border: '1px solid var(--border-color)',
                cursor: projectIsPrivate ? 'not-allowed' : 'pointer',
                opacity: projectIsPrivate ? 0.7 : 1
              }}
            >
              <div style={{ color: task.isPrivate ? 'var(--accent-rust)' : 'var(--text-light)' }}>
                {task.isPrivate ? <Lock size={20} /> : <Users size={20} />}
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                  {(task.isPrivate || projectIsPrivate) ? 'Private Task' : 'Shared Task'}
                </p>
                <p style={{ fontSize: '12px', color: projectIsPrivate ? 'var(--accent-rust)' : 'var(--text-light)', margin: '2px 0 0 0' }}>
                  {projectIsPrivate ? 'Required by project' : (task.isPrivate ? 'Only visible to you' : 'Visible to everyone')}
                </p>
              </div>
              <div style={{ width: '40px', height: '24px', background: task.isPrivate ? 'var(--accent-rust)' : 'var(--border-color)', borderRadius: '12px', position: 'relative', transition: 'background 0.2s' }}>
                <div style={{ width: '18px', height: '18px', background: 'white', borderRadius: '50%', position: 'absolute', top: '3px', left: task.isPrivate ? '19px' : '3px', transition: 'left 0.2s' }} />
              </div>
            </div>
          </div>

          <div>
            <label className="label">Visibility</label>
            <div 
              onClick={() => {
                if (task.projectId) {
                  const project = localProjects.find(p => p.id === task.projectId);
                  const isEffectiveHidden = task.hideFromHome === true || (task.hideFromHome === undefined && project?.hideFromHome);
                  setLocalTask({...task, hideFromHome: !isEffectiveHidden});
                }
              }}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '12px', 
                padding: '12px 16px', 
                background: task.projectId ? 'var(--bg-secondary)' : '#f9fafb', 
                borderRadius: '12px', 
                border: '1px solid var(--border-color)',
                cursor: task.projectId ? 'pointer' : 'not-allowed',
                opacity: task.projectId ? 1 : 0.6
              }}
            >
              {(() => {
                const project = localProjects.find(p => p.id === task.projectId);
                const isEffectiveHidden = task.hideFromHome === true || (task.hideFromHome === undefined && project?.hideFromHome);
                
                return (
                  <>
                    <div style={{ color: isEffectiveHidden ? 'var(--accent-olive)' : 'var(--text-light)' }}>
                      {isEffectiveHidden ? <EyeOff size={20} /> : <Eye size={20} />}
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                        {isEffectiveHidden ? 'Hidden from Main List' : 'Visible on Main List'}
                      </p>
                      {!task.projectId ? (
                        <p style={{ fontSize: '11px', color: 'var(--text-light)', margin: '2px 0 0 0' }}>
                          Tasks must be in a project to be hidden.
                        </p>
                      ) : (task.hideFromHome === undefined && project?.hideFromHome) && (
                        <p style={{ fontSize: '11px', color: 'var(--accent-rust)', margin: '2px 0 0 0' }}>
                          Hidden by project settings.
                        </p>
                      )}
                    </div>
                    {task.projectId && (
                      <div style={{
                        width: '40px',
                        height: '24px',
                        background: isEffectiveHidden ? 'var(--accent-olive)' : 'var(--border-color)',
                        borderRadius: '12px',
                        position: 'relative',
                        transition: 'background 0.2s'
                      }}>
                        <div style={{
                          width: '18px',
                          height: '18px',
                          background: 'white',
                          borderRadius: '50%',
                          position: 'absolute',
                          top: '3px',
                          left: isEffectiveHidden ? '19px' : '3px',
                          transition: 'left 0.2s'
                        }} />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
          

          {/* Added Summary Notes section */}
          <div>
            <label className="label">Summary Notes (Markdown)</label>
            <textarea 
              className="input-field"
              style={{ width: '90%', minHeight: '300px', resize: 'vertical', fontFamily: 'inherit', margin: '0 auto', display: 'block' }}
              value={task.notes || ""}
              onChange={(e) => setLocalTask({...task, notes: e.target.value})}
              placeholder="Add details, links, or notes here..."
            />
          </div>

          {/* Delete at the very bottom */}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', marginTop: '10px' }}>
            <button 
              onClick={() => task.id && onDelete(task.id)} 
              className="btn" 
              style={{ background: '#FFF5F5', color: '#E53E3E', border: '1px solid #FED7D7' }}
            >
              <Trash2 size={20}/> Delete Task
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
