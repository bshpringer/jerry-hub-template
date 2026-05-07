import { collection, addDoc, getDocs, updateDoc, deleteDoc, doc, query, orderBy, where, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

export type TaskStatus = "To-Do" | "In Progress" | "Done";
export type TaskOwner = string;
export type TimeBucket = "Today" | "This Week" | "This Month" | "Backlog";

export interface Task {
  id?: string;
  title: string;
  status: TaskStatus;
  owner: TaskOwner;
  projectId: string | null;
  createdAt?: Timestamp;
  dueDate?: Timestamp | null;
  completedAt?: Timestamp | null;
  timeBucket?: TimeBucket;
  notes?: string;
  order?: number;
  hideFromHome?: boolean;
  isPrivate?: boolean;
  createdBy?: string;
}

export interface Project {
  id?: string;
  name: string;
  focus?: string;
  summary?: string;
  status?: "Active" | "Completed";
  createdAt?: Timestamp;
  order?: number;
  hideFromHome?: boolean;
  isPrivate?: boolean;
  createdBy?: string;
  icon?: string;
  iconColor?: string;
}

export interface AskJerryAction {
  label: string;
  href: string;
}

export interface AskJerryAttachment {
  storagePath: string;      // Firebase Storage path (permanent)
  url: string;              // Firebase Storage download URL
  mimeType: string;         // e.g. 'image/jpeg'
  name: string;             // original filename
  geminiFileUri?: string;   // Gemini File API URI — expires 48h after upload
  geminiUploadedAt?: number; // unix ms when uploaded to Gemini
}

export interface AskJerryMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Timestamp;
  actions?: AskJerryAction[];
  attachments?: AskJerryAttachment[];
  error?: boolean;
}

export interface AskJerryConversation {
  id?: string;
  userId: string;
  title: string;
  messages: AskJerryMessage[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
  contextType?: 'task' | 'project' | 'jerry-log' | 'general';
  contextId?: string;
  modes?: { personalContext: boolean; local: boolean };
}

// Normalize "Icebox" (old) to "Backlog" (new) for backward compatibility
export const normalizeBucket = (bucket?: string): TimeBucket => {
  if (bucket === "Icebox") return "Backlog";
  return (bucket as TimeBucket) || "Backlog";
};

// --- MEMBERS ---
export interface Member {
  uid: string;
  name: string;
  slot: 1 | 2;
  createdAt: Timestamp;
}

export const getMemberName = async (uid: string): Promise<string> => {
  try {
    const memberDoc = await getDocs(query(collection(db, "members"), where("uid", "==", uid)));
    if (!memberDoc.empty) {
      return memberDoc.docs[0].data().name;
    }
    return "Unknown";
  } catch {
    return "Unknown";
  }
};

export const registerMember = async (uid: string, name: string, slot: 1 | 2) => {
  return await addDoc(collection(db, "members"), {
    uid,
    name,
    slot,
    createdAt: serverTimestamp(),
  });
};

// --- TASKS ---
export const addTask = async (task: Omit<Task, "id" | "createdAt">) => {
  return await addDoc(collection(db, "tasks"), {
    ...task,
    timeBucket: normalizeBucket(task.timeBucket),
    createdAt: serverTimestamp(),
  });
};

export const updateTaskStatus = async (taskId: string, status: TaskStatus) => {
  const taskRef = doc(db, "tasks", taskId);
  const updateData: any = { status };
  if (status === "Done") {
    updateData.completedAt = serverTimestamp();
  } else {
    updateData.completedAt = null;
  }
  return await updateDoc(taskRef, updateData);
};

export const updateTask = async (taskId: string, updates: Partial<Task>) => {
  const taskRef = doc(db, "tasks", taskId);
  return await updateDoc(taskRef, updates);
};

export const deleteTask = async (taskId: string) => {
  return await deleteDoc(doc(db, "tasks", taskId));
};

export const batchUpdateTasks = async (updates: { id: string; data: Partial<Task> }[]) => {
  const batch = writeBatch(db);
  updates.forEach(({ id, data }) => {
    const taskRef = doc(db, "tasks", id);
    batch.update(taskRef, data);
  });
  await batch.commit();
};

export const getUncategorizedTasks = async () => {
  const q = query(collection(db, "tasks"), where("projectId", "==", null));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(doc => ({ id: doc.id, ...doc.data() } as Task))
    .filter(task => task.status !== "Done");
};

// --- PROJECTS ---
export const addProject = async (project: Project) => {
  return await addDoc(collection(db, "projects"), {
    ...project,
    createdAt: serverTimestamp(),
  });
};

export const getProjects = async () => {
  const q = query(collection(db, "projects"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
};

export const updateProject = async (projectId: string, updates: Partial<Project>) => {
  const projectRef = doc(db, "projects", projectId);
  return await updateDoc(projectRef, updates);
};

export const deleteProject = async (projectId: string) => {
  return await deleteDoc(doc(db, "projects", projectId));
};

export const batchUpdateProjects = async (updates: { id: string; data: Partial<Project> }[]) => {
  const batch = writeBatch(db);
  updates.forEach(({ id, data }) => {
    const projectRef = doc(db, "projects", id);
    batch.update(projectRef, data);
  });
  await batch.commit();
};

// --- SETTINGS ---
export interface AppSettings {
  locations: string[];
  treats: string[];
  mealWindows: {
    breakfastStart: number;
    breakfastEnd: number;
    lunchStart: number;
    lunchEnd: number;
    dinnerStart: number;
    dinnerEnd: number;
    biscuitStart: number;
    biscuitEnd: number;
  };
  emojiMappings?: Record<string, string>;
  timelineDaysLimit?: number;
  groupingThresholdMinutes?: number;
  mealGroupingThresholdMinutes?: number;
}

export const getAppSettings = async (): Promise<AppSettings | null> => {
  const q = query(collection(db, "app_settings"));
  const snapshot = await getDocs(q);
  if (!snapshot.empty) {
    return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as any;
  }
  return null;
};

export const updateAppSettings = async (settingsId: string, updates: Partial<AppSettings>) => {
  const settingsRef = doc(db, "app_settings", settingsId);
  return await updateDoc(settingsRef, updates);
};

export const DEFAULT_EMOJI_MAPPINGS: Record<string, string> = {
  breakfast: "🥣",
  lunch: "🎃",
  dinner: "🥣",
  biscuit: "🍪",
  "dental chew": "🦴",
  "ice cube": "🧊",
  cucumber: "🥒",
  "yak chew": "🦴",
  pumpkin: "🎃",
  water: "💦",
  "lick mat": "👅",
  other: "🍖",
};

export const initializeDefaultSettings = async () => {
  return await addDoc(collection(db, "app_settings"), {
    locations: ["in the patch", "on a walk", "inside"],
    treats: ["dental chew", "ice cube", "cucumber", "yak chew", "pumpkin", "water", "lick mat", "other"],
    mealWindows: {
      breakfastStart: 7.5, breakfastEnd: 9.0,
      lunchStart: 11.5, lunchEnd: 12.5,
      dinnerStart: 18.25, dinnerEnd: 19.25,
      biscuitStart: 22.0, biscuitEnd: 23.0
    },
    emojiMappings: DEFAULT_EMOJI_MAPPINGS,
  });
};

// --- JERRY LOG ---
// TODO: Gemini Integration — JerryEvent data (type, timestamp, size, location, mealType, treatType, treatQuantity)
// is intentionally structured for eventual ML/predictive analysis. When integrating Gemini, feed this
// structured event log to predict next business window, flag anomalies, or summarize Jerry's day.
export type JerryEventType = "Pee" | "Poop" | "Meal" | "False Alarm";

export interface JerryEvent {
  id?: string;
  type: JerryEventType;
  timestamp: any;
  notes?: string;

  // Pee/Poop details
  location?: "in the patch" | "on a walk" | "inside";
  size?: "small" | "medium" | "large";

  // Meal details
  mealType?: "Breakfast" | "Lunch" | "Dinner" | "Treat" | "Biscuit";
  treatType?: "dental chew" | "ice cube" | "cucumber" | "yak chew" | "water" | "other";
  treatQuantity?: number;
}

export const logJerryEvent = async (eventData: Partial<JerryEvent>) => {
  return await addDoc(collection(db, "jerry_events"), {
    ...eventData,
    timestamp: eventData.timestamp || serverTimestamp(), // Allow passing explicit time or use server time
  });
};

export const updateJerryEvent = async (eventId: string, updates: Partial<JerryEvent>) => {
  const eventRef = doc(db, "jerry_events", eventId);
  // Firestore rejects `undefined` values — replace them with deleteField() to cleanly remove optional fields
  const { deleteField } = await import("firebase/firestore");
  const sanitized = Object.fromEntries(
    Object.entries(updates).map(([k, v]) => [k, v === undefined ? deleteField() : v])
  );
  return await updateDoc(eventRef, sanitized);
};

export const deleteJerryEvent = async (eventId: string) => {
  return await deleteDoc(doc(db, "jerry_events", eventId));
};

// --- ASK JERRY ---
export const addConversation = async (conversation: Omit<AskJerryConversation, "id" | "createdAt" | "updatedAt">) => {
  return await addDoc(collection(db, "ask_jerry_conversations"), {
    ...conversation,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const updateConversation = async (id: string, messages: AskJerryMessage[], title?: string) => {
  const ref = doc(db, "ask_jerry_conversations", id);
  const payload: any = { messages, updatedAt: serverTimestamp() };
  if (title) payload.title = title;
  return await updateDoc(ref, payload);
};

export const updateConversationModes = async (id: string, modes: { personalContext: boolean; local: boolean }) => {
  return await updateDoc(doc(db, "ask_jerry_conversations", id), { modes });
};

export const deleteConversation = async (id: string) => {
  return await deleteDoc(doc(db, "ask_jerry_conversations", id));
};

