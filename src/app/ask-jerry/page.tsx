"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/components/AuthProvider";
import { collection, query, where, orderBy, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addConversation, updateConversation, updateConversationModes, deleteConversation, AskJerryConversation, AskJerryMessage, AskJerryAttachment } from "@/lib/firestore";
import { storage } from "@/lib/firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { Send, Sparkles, ArrowLeft, Trash2, MessageCircle, Loader2, Dog, Paperclip, X, Search, RotateCw } from "lucide-react";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ImageCropModal from "@/components/ImageCropModal";
import { CONFIG } from "@/config";

function ModeToggles({ personalContextMode, localMode, setPersonalContextMode, setLocalMode, style }: {
  personalContextMode: boolean; localMode: boolean;
  setPersonalContextMode: (v: boolean) => void; setLocalMode: (v: boolean) => void;
  style?: React.CSSProperties;
}) {
  const chip = (active: boolean, onClick: () => void) => ({
    onClick,
    type: 'button' as const,
    style: {
      display: 'flex', alignItems: 'center', gap: '5px',
      padding: '6px 12px', borderRadius: '99px', cursor: 'pointer',
      fontSize: '13px', fontWeight: 600,
      border: `1.5px solid ${active ? 'transparent' : 'var(--border-color)'}`,
      background: active ? '#48800096' : 'transparent',
      color: active ? 'white' : 'var(--text-light)',
      transition: 'all 0.15s',
      minHeight: '36px',
    } as React.CSSProperties
  });
  return (
    <div style={{ display: 'flex', gap: '8px', ...style }}>
      {CONFIG.features.askJerryPersonalContext && (
        <button {...chip(personalContextMode, () => setPersonalContextMode(!personalContextMode))}>📋 Personal</button>
      )}
      {CONFIG.features.askJerryLocalSearch && (
        <button {...chip(localMode, () => setLocalMode(!localMode))}>📍 Local</button>
      )}
    </div>
  );
}

export default function AskJerryPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [conversations, setConversations] = useState<AskJerryConversation[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [activeConv, setActiveConv] = useState<AskJerryConversation | null>(null);
  const [input, setInput] = useState("");
  const [homeInput, setHomeInput] = useState("");
  const homeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [loading, setLoading] = useState(false);
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [personalContextMode, setPersonalContextMode] = useState(false);
  const [localMode, setLocalMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const homeInputRef = useRef<HTMLInputElement>(null); // kept for compat
  const initializedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const homeFileInputRef = useRef<HTMLInputElement>(null);
  const [pendingAttachment, setPendingAttachment] = useState<AskJerryAttachment | null>(null);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // URL context params (used for clearing logic)
  const urlContextId = searchParams.get('taskId') || searchParams.get('projectId');
  const urlContextType = searchParams.get('taskId') ? 'task' : searchParams.get('projectId') ? 'project' : null;
  const requestedConvId = searchParams.get('convId');

  // Display context (URL params + fallback to conversation's stored context for back arrow/breadcrumb)
  const contextId = urlContextId ||
    (activeConv?.contextType && ['task', 'project'].includes(activeConv.contextType) ? activeConv.contextId : null);
  const contextTitle = searchParams.get('taskTitle') || searchParams.get('projectTitle') ||
    (activeConv?.contextType && ['task', 'project'].includes(activeConv.contextType) ? activeConv.title : null);
  const contextType = urlContextType ||
    (activeConv?.contextType && ['task', 'project'].includes(activeConv.contextType) ? activeConv.contextType : null);

  // Sync convId into URL when the active conversation changes (not on every searchParams change,
  // which caused a loop where navigating to /ask-jerry home would immediately restore the conv).
  useEffect(() => {
    if (!activeConv?.id || activeConv.id === 'draft') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('convId') !== activeConv.id) {
      params.set('convId', activeConv.id);
      router.replace(`/ask-jerry?${params.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConv?.id, router]);

  // Remove convId from URL when there's no active conversation.
  useEffect(() => {
    if (activeConv !== null) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('convId')) {
      params.delete('convId');
      router.replace(`/ask-jerry?${params.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConv, router]);

  // Load this user's conversations
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "ask_jerry_conversations"),
      where("userId", "==", user.uid),
      orderBy("updatedAt", "desc")
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setConversations(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AskJerryConversation[]);
      setLoadingConvs(false);
    });
    return () => unsubscribe();
  }, [user]);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages]);

  // Handle deep link (by context OR by conversation ID)
  useEffect(() => {
    // Only attempt to initialize once conversations have loaded
    if (user && !loadingConvs && !activeConv && !initializedRef.current) {

      // 1. Try to find by specific convId in URL (Back button support)
      if (requestedConvId) {
        const existing = conversations.find(c => c.id === requestedConvId);
        if (existing) {
          initializedRef.current = true;
          setActiveConv(existing);
          return;
        }
      }

      // 2. Try to find by URL context (Deep link from card)
      if (urlContextId && contextTitle && urlContextType) {
        initializedRef.current = true;
        const existing = conversations.find(c => c.contextId === urlContextId && c.contextType === urlContextType);

        if (existing) {
          setActiveConv(existing);
          setInput("");
          setTimeout(() => inputRef.current?.focus(), 150);
        } else {
          // Create a DRAFT conversation locally (not in Firestore yet)
          const draftConv: any = {
            id: 'draft',
            userId: user.uid,
            title: contextTitle.slice(0, 60),
            messages: [],
            contextType: urlContextType,
            contextId: urlContextId,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          };
          setActiveConv(draftConv);
          setTimeout(() => inputRef.current?.focus(), 150);
        }
      }
    }
  }, [urlContextId, contextTitle, urlContextType, requestedConvId, user, conversations, activeConv, loadingConvs]);

  // Clear active conversation when navigating to clean /ask-jerry URL (no URL context, no convId)
  useEffect(() => {
    if (!requestedConvId && !urlContextId && activeConv) {
      setActiveConv(null);
    }
  }, [requestedConvId, urlContextId]);

  // Sync toggle state to the active conversation — restore on open, reset to false on index
  useEffect(() => {
    setPersonalContextMode(activeConv?.modes?.personalContext ?? false);
    setLocalMode(activeConv?.modes?.local ?? false);
  }, [activeConv?.id]);

  // Persist toggle changes to the conversation document immediately
  const setPersonalContextModeAndPersist = (v: boolean) => {
    setPersonalContextMode(v);
    if (activeConv?.id && activeConv.id !== 'draft') {
      updateConversationModes(activeConv.id, { personalContext: v, local: localMode });
    }
  };
  const setLocalModeAndPersist = (v: boolean) => {
    setLocalMode(v);
    if (activeConv?.id && activeConv.id !== 'draft') {
      updateConversationModes(activeConv.id, { personalContext: personalContextMode, local: v });
    }
  };

  // Upload an image file to Firebase Storage and set as pending attachment
  const uploadImageFile = async (file: File) => {
    if (!user) return;
    setAttachmentUploading(true);
    try {
      const ext = (file.name.split('.').pop() || file.type.split('/')[1] || 'jpg').toLowerCase();
      const fallbackName = file.name && file.name !== 'image.png' ? file.name : `pasted-${Date.now()}.${ext}`;
      const storagePath = `ask-jerry/${user.uid}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setPendingAttachment({ storagePath, url, mimeType: file.type || 'image/jpeg', name: fallbackName });
    } catch (err) {
      console.error('Image upload to Storage failed', err);
    } finally {
      setAttachmentUploading(false);
    }
  };

  // Open crop modal on pick (upload happens after crop confirm)
  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // reset so same file can be re-picked
    setCropFile(file);
  };

  // Paste handler — pulls image off clipboard and routes through crop modal
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (pendingAttachment || attachmentUploading) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          setCropFile(file);
          return;
        }
      }
    }
  };

  // Creates a new conversation from the home screen text input and immediately sends the first message
  const handleHomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!homeInput.trim() && !pendingAttachment) || !user) return;
    const text = homeInput.trim();
    setHomeInput("");
    // Reset textarea height
    if (homeTextareaRef.current) {
      homeTextareaRef.current.style.height = 'auto';
    }

    const newConvData: any = {
      userId: user.uid,
      title: text.slice(0, 60),
      messages: [],
      contextType: 'general',
      modes: { personalContext: personalContextMode, local: localMode },
    };
    const docRef = await addConversation(newConvData);
    const fullConv = { ...newConvData, id: docRef.id };
    setActiveConv(fullConv as any);
    await sendMessage(text, fullConv as any);
  };

  // Hits the API with a prepared message array, applies the response to state and Firestore, or throws.
  const callJerry = async (targetConv: AskJerryConversation, messagesToSend: AskJerryMessage[]) => {
    const lastUserMsg = messagesToSend[messagesToSend.length - 1];
    const res = await fetch('/api/ask-jerry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: messagesToSend,
        contextId: targetConv.contextId,
        contextType: targetConv.contextType,
        modes: { personalContext: personalContextMode, local: localMode },
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.details || data.error || "Unknown error");

    if (data.toolCalls) {
      const labels: Record<string, string> = {
        log_jerry_event: "✓ Jerry Log updated",
        update_task_notes: "✓ Task notes replaced",
        append_to_task_notes: "✓ Added to task notes",
        create_task: "✓ Task created",
      };
      setToolStatus(data.toolCalls.map((t: string) => labels[t] || `✓ ${t}`).join(" · "));
      setTimeout(() => setToolStatus(null), 4000);
    }

    const aiMsg: AskJerryMessage = {
      role: 'assistant',
      content: data.content,
      timestamp: Timestamp.now(),
      actions: [
        ...(data.toolCalls?.map((call: string, idx: number) => {
          const result = data.toolResults?.[idx];
          if ((call === 'update_task_notes' || call === 'append_to_task_notes' || call === 'create_task') && result?.taskId) {
            return { label: 'View Task', href: `/tasks/${result.taskId}` };
          }
          return null;
        }).filter(Boolean) || []),
        ...(targetConv.contextId && targetConv.contextType === 'project' ? [{ label: 'View Project', href: `/projects/${targetConv.contextId}` }] : []),
        ...(targetConv.contextId && targetConv.contextType === 'task' ? [{ label: 'View Task', href: `/tasks/${targetConv.contextId}` }] : []),
      ].filter((v, i, a) => a.findIndex(t => t?.href === v?.href) === i).filter(Boolean) as any[]
    };

    // Merge geminiFileUri back into the last user message and drop any prior error flag
    const { error: _err, ...lastNoError } = lastUserMsg as any;
    const cleanedLastUserMsg: AskJerryMessage = data.uploadedAttachments && lastNoError.attachments
      ? {
          ...lastNoError,
          attachments: lastNoError.attachments.map((a: AskJerryAttachment) => {
            const up = data.uploadedAttachments[a.storagePath];
            return up ? { ...a, ...up } : a;
          }),
        }
      : lastNoError;

    const finalMessages = [...messagesToSend.slice(0, -1), cleanedLastUserMsg, aiMsg];
    await updateConversation(targetConv.id!, finalMessages, data.title || undefined);
    setActiveConv({
      ...targetConv,
      messages: finalMessages,
      title: data.title || targetConv.title,
    } as AskJerryConversation);
  };

  const sendMessage = async (text: string, conversation?: AskJerryConversation, attachment?: AskJerryAttachment | null) => {
    let targetConv = conversation || activeConv;
    if ((!text.trim() && !attachment) || !user || !targetConv) return;

    // 1. If it's a draft, create it in Firestore first
    if (targetConv.id === 'draft') {
      const { id, ...saveData } = targetConv;
      const docRef = await addConversation(saveData as any);
      targetConv = { ...targetConv, id: docRef.id };
      setActiveConv(targetConv);
    }

    const att = attachment ?? pendingAttachment;
    const userMsg: AskJerryMessage = {
      role: 'user',
      content: text,
      timestamp: Timestamp.now(),
      ...(att ? { attachments: [att] } : {}),
    };
    const updatedMessages = [...(targetConv.messages || []), userMsg];
    setInput("");
    setPendingAttachment(null);

    // Reset textarea height after sending
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    setLoading(true);
    setToolStatus(null);
    setActiveConv({ ...targetConv, messages: updatedMessages });

    try {
      await callJerry(targetConv, updatedMessages);
    } catch (err: any) {
      console.error(err);
      const is503 = err.message?.includes('503') || err.message?.includes('overloaded');
      const msg = is503
        ? "Jerry's a little overwhelmed right now — tap retry in a moment 🐾"
        : `Error: ${err.message || 'Something went wrong.'}`;
      setErrorMessage(msg);
      setTimeout(() => setErrorMessage(null), 10000);
      // Flag the user message as errored so a retry button appears, and persist it
      const messagesWithError = [...updatedMessages.slice(0, -1), { ...userMsg, error: true }];
      setActiveConv({ ...targetConv, messages: messagesWithError } as AskJerryConversation);
      if (targetConv.id && targetConv.id !== 'draft') {
        try { await updateConversation(targetConv.id, messagesWithError); } catch (_) {}
      }
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  // Re-send a message that previously failed. Strips the error flag, calls the API, re-flags on failure.
  const retryMessage = async (idx: number) => {
    if (!activeConv || !activeConv.id || activeConv.id === 'draft' || !user || loading) return;
    const failedMsg = activeConv.messages[idx];
    if (!failedMsg || failedMsg.role !== 'user') return;

    const { error: _err, ...cleanMsg } = failedMsg as any;
    const messagesToSend = [...activeConv.messages.slice(0, idx), cleanMsg as AskJerryMessage];

    setLoading(true);
    setToolStatus(null);
    setErrorMessage(null);
    setActiveConv({ ...activeConv, messages: messagesToSend } as AskJerryConversation);

    try {
      await callJerry(activeConv, messagesToSend);
    } catch (err: any) {
      console.error(err);
      const is503 = err.message?.includes('503') || err.message?.includes('overloaded');
      const msg = is503
        ? "Jerry's a little overwhelmed right now — tap retry in a moment 🐾"
        : `Error: ${err.message || 'Something went wrong.'}`;
      setErrorMessage(msg);
      setTimeout(() => setErrorMessage(null), 10000);
      const messagesWithError = [...messagesToSend.slice(0, -1), { ...(cleanMsg as AskJerryMessage), error: true }];
      setActiveConv({ ...activeConv, messages: messagesWithError } as AskJerryConversation);
      try { await updateConversation(activeConv.id!, messagesWithError); } catch (_) {}
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm("Delete this conversation?")) {
      await deleteConversation(id);
      if (activeConv?.id === id) setActiveConv(null);
    }
  };

  const contextLabel = (conv: AskJerryConversation) => {
    if (conv.contextType === 'task') return 'Task Research';
    if (conv.contextType === 'project') return 'Project Research';
    if (conv.contextType === 'jerry-log') return 'Jerry Log';
    return 'General';
  };

  // ─── Home Screen ──────────────────────────────────────────────────────────
  if (!activeConv) {
    return (
      <main className="container" style={{ paddingBottom: '100px', paddingTop: '32px' }}>
        {/* Header */}
        <header style={{ marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '6px' }}>
            <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)' }}>Ask Jerry</h1>
            <div style={{ position: 'relative', width: '48px', height: '48px', flexShrink: 0, borderRadius: '12px', overflow: 'hidden', backgroundColor: 'var(--bg-color)' }}>
              <Image
                src="/jerry-portrait-new.png"
                alt="Jerry"
                fill
                style={{ objectFit: 'contain', mixBlendMode: 'multiply' }}
              />
            </div>
            <button
              onClick={() => { setSearchOpen(true); setSearchQuery(""); setTimeout(() => searchInputRef.current?.focus(), 80); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', padding: '4px', display: 'flex', marginLeft: 'auto', marginRight: '5px', alignSelf: 'flex-start' }}
            >
              <Search size={26} />
            </button>
          </div>
          <p style={{ color: 'var(--text-light)', fontSize: '15px', paddingLeft: '0' }}>
            Your household concierge — dog care, tasks, and more.
          </p>
        </header>

        {/* Home input */}
        <form onSubmit={handleHomeSubmit} style={{ marginBottom: '36px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <ModeToggles personalContextMode={personalContextMode} localMode={localMode} setPersonalContextMode={setPersonalContextModeAndPersist} setLocalMode={setLocalModeAndPersist} />
          {/* Textarea row with inline paperclip */}
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: '10px',
            background: 'white', border: '1px solid var(--border-color)',
            borderRadius: '12px', padding: '14px 16px',
          }}>
            <button
              type="button"
              disabled={attachmentUploading || !!pendingAttachment}
              onClick={() => homeFileInputRef.current?.click()}
              style={{
                background: 'none', border: 'none',
                cursor: attachmentUploading || pendingAttachment ? 'default' : 'pointer',
                color: pendingAttachment ? 'var(--accent-rust)' : 'var(--text-light)',
                padding: '4px 4px 0', display: 'flex', flexShrink: 0,
                opacity: attachmentUploading ? 0.4 : 1,
              }}
            >
              <Paperclip size={20} />
            </button>
            <textarea
              ref={homeTextareaRef}
              value={homeInput}
              onChange={(e) => {
                setHomeInput(e.target.value);
                e.target.style.height = 'auto';
                const maxHeight = 160;
                const newHeight = Math.min(e.target.scrollHeight, maxHeight);
                e.target.style.height = newHeight + 'px';
                e.target.style.overflowY = e.target.scrollHeight > maxHeight ? 'auto' : 'hidden';
              }}
              onKeyDown={(e) => {
                const isTouch = typeof window !== 'undefined' && (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
                if (e.key === 'Enter' && !e.shiftKey && !isTouch) {
                  e.preventDefault();
                  if (homeInput.trim() || pendingAttachment) handleHomeSubmit(e as any);
                }
              }}
              onPaste={handlePaste}
              placeholder="Ask Jerry anything…"
              rows={1}
              style={{
                flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none',
                fontSize: '16px', color: 'var(--text-main)',
                lineHeight: '1.5', maxHeight: '160px', overflowY: 'hidden',
                fontFamily: 'inherit', padding: 0,
              }}
            />
          </div>
          {/* Pending attachment preview */}
          {(pendingAttachment || attachmentUploading) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ position: 'relative', width: '52px', height: '52px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)', flexShrink: 0 }}>
                {pendingAttachment
                  ? <img src={pendingAttachment.url} alt="attachment" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ width: '100%', height: '100%', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /></div>
                }
                {pendingAttachment && (
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.5)', border: 'none', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                  >
                    <X size={11} color="white" />
                  </button>
                )}
              </div>
            </div>
          )}
          <button
            type="submit"
            disabled={(!homeInput.trim() && !pendingAttachment) || attachmentUploading}
            style={{
              background: (homeInput.trim() || pendingAttachment) && !attachmentUploading ? 'var(--accent-rust)' : 'var(--border-color)',
              color: 'white', border: 'none', borderRadius: '10px',
              padding: '14px', cursor: (homeInput.trim() || pendingAttachment) && !attachmentUploading ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              fontSize: '15px', fontWeight: 600, transition: 'background 0.2s', width: '100%',
            }}
          >
            <Send size={18} /> Ask Jerry
          </button>
        </form>
        {/* Hidden file input for home screen */}
        <input
          ref={homeFileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleImagePick}
        />

        {/* Past Conversations */}
        {conversations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-light)' }}>
            <Dog size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
            <p style={{ fontSize: '15px' }}>No conversations yet.</p>
            <p style={{ fontSize: '13px', marginTop: '4px' }}>Start one above!</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h2 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-light)', marginBottom: '4px' }}>
              Recent
            </h2>
            {conversations.map(conv => (
              <div
                key={conv.id}
                onClick={() => setActiveConv(conv)}
                className="card"
                style={{ cursor: 'pointer', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '14px', borderRadius: '10px' }}
              >
                <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px', color: 'var(--accent-rust)', flexShrink: 0 }}>
                  <MessageCircle size={18} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 600, fontSize: '15px' }}>{conv.title}</p>
                  <p style={{ fontSize: '12px', color: 'var(--text-light)', marginTop: '2px' }}>
                    {contextLabel(conv)} · {conv.updatedAt?.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                </div>
                <button
                  onClick={(e) => handleDeleteConversation(e, conv.id!)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--border-color)', padding: '4px', flexShrink: 0 }}
                  onMouseOver={(e) => (e.currentTarget.style.color = '#dc2626')}
                  onMouseOut={(e) => (e.currentTarget.style.color = 'var(--border-color)')}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        <ImageCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={async (cropped) => {
            setCropFile(null);
            await uploadImageFile(cropped);
          }}
        />

        {/* Search Modal */}
        {searchOpen && (() => {
          const q = searchQuery.trim().toLowerCase();
          const results = q.length < 2 ? [] : conversations.filter(conv => {
            if (conv.title.toLowerCase().includes(q)) return true;
            return conv.messages.some(m => m.content?.toLowerCase().includes(q));
          });

          return (
            <div
              className="modal-overlay"
              onClick={() => setSearchOpen(false)}
            >
              <div className="modal-content" onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', maxHeight: '75vh' }}>
                {/* Search input */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 0 16px', borderBottom: '1px solid var(--border-color)', marginBottom: '12px', flexShrink: 0 }}>
                  <Search size={18} style={{ color: 'var(--text-light)', flexShrink: 0 }} />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search conversations…"
                    style={{ flex: 1, border: 'none', outline: 'none', fontSize: '16px', color: 'var(--text-main)', background: 'transparent', fontFamily: 'inherit' }}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery("")} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', padding: '2px', display: 'flex' }}>
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Results */}
                <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {q.length < 2 ? (
                    <p style={{ textAlign: 'center', color: 'var(--text-light)', fontSize: '14px', padding: '24px 0' }}>Type at least 2 characters to search</p>
                  ) : results.length === 0 ? (
                    <p style={{ textAlign: 'center', color: 'var(--text-light)', fontSize: '14px', padding: '24px 0' }}>No conversations found</p>
                  ) : results.map(conv => {
                    const matchingMsg = conv.messages.find(m => m.content?.toLowerCase().includes(q) && m.role === 'assistant');
                    const snippet = matchingMsg?.content?.replace(/[#*`]/g, '').slice(0, 120);
                    return (
                      <div
                        key={conv.id}
                        onClick={() => { setSearchOpen(false); setActiveConv(conv); }}
                        className="card"
                        style={{ cursor: 'pointer', padding: '12px 14px', borderRadius: '10px' }}
                      >
                        <p style={{ fontWeight: 600, fontSize: '15px', marginBottom: snippet ? '4px' : 0 }}>{conv.title}</p>
                        {snippet && (
                          <p style={{ fontSize: '12px', color: 'var(--text-light)', lineHeight: 1.4 }}>
                            {snippet}{snippet.length === 120 ? '…' : ''}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}
      </main>
    );
  }

  // ─── Active Chat Screen ────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 84px - env(safe-area-inset-bottom))', background: 'var(--bg-color)' }}>

      {/* Sticky Header */}
      <header style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        padding: '12px 16px', background: 'white',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky', top: 0, zIndex: 10, flexShrink: 0
      }}>
        <button
          onClick={() => {
            if (contextId && contextType) {
              // Navigate to task/project with fromAskJerry flag so back button returns here with same context
              const params = new URLSearchParams();
              params.set('fromAskJerry', 'true');
              if (contextType === 'task') {
                params.set('taskId', contextId);
                if (contextTitle) params.set('taskTitle', contextTitle);
              } else if (contextType === 'project') {
                params.set('projectId', contextId);
                if (contextTitle) params.set('projectTitle', contextTitle);
              }
              router.push(`/${contextType}s/${contextId}?${params.toString()}`);
            } else {
              setActiveConv(null);
            }
          }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)', padding: '4px', display: 'flex' }}
        >
          <ArrowLeft size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontWeight: 700, fontSize: '16px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {activeConv.title}
          </p>
          {activeConv.contextType && activeConv.contextType !== 'general' && (
            <p style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent-rust)', marginTop: '1px' }}>
              {contextLabel(activeConv)}
            </p>
          )}
        </div>
        {/* Context badge — shown when conversation has loaded task/project context */}
        {activeConv.contextType === 'task' && (
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', whiteSpace: 'nowrap' }}>
            Task Context
          </div>
        )}
      </header>

      {/* Messages */}
      <div className="reading-font" style={{ flex: 1, overflowY: 'auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Empty state — shown when context is loaded but no messages sent yet */}
        {activeConv.messages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, textAlign: 'center', padding: '40px 24px', gap: '12px', color: 'var(--text-light)' }}>
            <div style={{ position: 'relative', width: '80px', height: '80px', margin: '0 auto', borderRadius: '20px', overflow: 'hidden', backgroundColor: 'var(--bg-color)' }}>
              <Image src="/jerry-portrait-new.png" alt="Jerry" fill style={{ objectFit: 'contain', mixBlendMode: 'multiply' }} />
            </div>
            {activeConv.contextType === 'task' ? (
              <>
                <p style={{ fontWeight: 600, fontSize: '16px', color: 'var(--text-main)' }}>Task context loaded</p>
                <p style={{ fontSize: '14px', maxWidth: '260px', lineHeight: 1.5 }}>
                  Jerry knows about this task. Edit the suggestion below or just hit send to get started.
                </p>
              </>
            ) : (
              <>
                <p style={{ fontWeight: 600, fontSize: '16px', color: 'var(--text-main)' }}>Ask away</p>
                <p style={{ fontSize: '14px', maxWidth: '260px', lineHeight: 1.5 }}>
                  Jerry knows about the dog, your tasks, and your household. What do you need?
                </p>
              </>
            )}
          </div>
        )}

        {/* Message bubbles */}
        {activeConv.messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start', gap: '4px', width: '100%' }}>
            {msg.role === 'assistant' && (
              <div style={{ position: 'relative', width: '32px', height: '32px', borderRadius: '50%', overflow: 'hidden', border: '1px solid var(--border-color)', marginBottom: '2px', backgroundColor: 'white' }}>
                <Image src="/jerry-portrait-new.png" alt="Jerry" fill style={{ objectFit: 'contain', mixBlendMode: 'multiply' }} />
              </div>
            )}
            {/* Image + delete button row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
              {/* Delete button for user images */}
              {msg.role === 'user' && msg.attachments?.length && (
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' }}>
                  {msg.attachments.map((att, attIdx) => (
                    <button
                      key={`delete-${attIdx}`}
                      onClick={async () => {
                        if (!confirm('Remove this image from the conversation?')) return;
                        const updated = msg.attachments!.filter((_: any, i: number) => i !== attIdx);
                        const msgIdx = activeConv!.messages.findIndex((m: any) => m === msg);
                        if (msgIdx >= 0) {
                          const newMessages = [...activeConv!.messages];
                          newMessages[msgIdx] = { ...msg, attachments: updated };
                          await updateConversation(activeConv!.id!, newMessages);
                          setActiveConv({ ...activeConv!, messages: newMessages } as AskJerryConversation);
                        }
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', padding: '2px', display: 'flex', flexShrink: 0 }}
                      onMouseOver={(e) => (e.currentTarget.style.color = 'var(--accent-rust)')}
                      onMouseOut={(e) => (e.currentTarget.style.color = 'var(--text-light)')}
                    >
                      <Trash2 size={18} />
                    </button>
                  ))}
                </div>
              )}
              {/* Retry button on errored user messages */}
              {msg.role === 'user' && msg.error && (
                <button
                  onClick={() => retryMessage(i)}
                  disabled={loading}
                  aria-label="Retry"
                  title="Retry"
                  style={{
                    background: 'none', border: 'none',
                    cursor: loading ? 'default' : 'pointer',
                    color: 'var(--accent-rust)',
                    padding: '6px', display: 'flex', flexShrink: 0,
                    opacity: loading ? 0.4 : 1,
                  }}
                >
                  <RotateCw size={18} />
                </button>
              )}
              <div style={{
                maxWidth: '85%',
                padding: msg.attachments?.length ? '8px' : '12px 16px',
              borderRadius: msg.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
              background: msg.role === 'user' ? 'var(--text-main)' : 'white',
              color: msg.role === 'user' ? 'white' : 'var(--text-main)',
              border: msg.role === 'user' && msg.error ? '1.5px solid var(--accent-rust)' : 'none',
              opacity: msg.role === 'user' && msg.error ? 0.7 : 1,
              boxShadow: msg.role === 'assistant' ? 'rgba(15,15,15,0.05) 0px 0px 0px 1px, rgba(15,15,15,0.08) 0px 2px 6px' : 'none',
              fontSize: '15px',
              lineHeight: '1.55',
              userSelect: 'text',
              overflow: 'hidden',
            }}>
              {/* Image attachments */}
              {msg.attachments?.map((att, attIdx) => (
                <img
                  key={attIdx}
                  src={att.url}
                  alt={att.name}
                  style={{ display: 'block', width: '100%', maxWidth: '240px', borderRadius: msg.content ? '10px 10px 0 0' : '10px', marginBottom: msg.content ? '0' : '0' }}
                />
              ))}
              {/* Text content */}
              {msg.content && (
              <div style={{ padding: msg.attachments?.length ? '10px 12px' : '0' }}>
              {msg.role === 'user' ? (
                <p>{msg.content}</p>
              ) : (
                <div className="prose prose-sm max-w-none" style={{ color: 'var(--text-main)' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                </div>
              )}
              </div>
              )}

              {/* Action Links */}
              {msg.actions && msg.actions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(0,0,0,0.05)', padding: '0 12px 10px' }}>
                  {msg.actions.map((action, idx) => (
                    <button
                      key={idx}
                      onClick={() => router.push(action.href)}
                      style={{
                        background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                        borderRadius: '6px', padding: '6px 10px', fontSize: '12px', fontWeight: 600,
                        color: 'var(--accent-rust)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                      }}
                    >
                      {action.label} →
                    </button>
                  ))}
                </div>
              )}
              </div>
            </div>
            {msg.timestamp && (
              <div style={{ fontSize: '11px', color: 'var(--text-light)', opacity: 0.7, marginTop: '2px' }}>
                {(() => {
                  const d = msg.timestamp.toDate?.() ?? new Date(msg.timestamp as any);
                  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
                })()}
              </div>
            )}
          </div>
        ))}

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{
              padding: '12px 16px', borderRadius: '18px 18px 18px 4px',
              background: 'white', boxShadow: 'rgba(15,15,15,0.05) 0 0 0 1px, rgba(15,15,15,0.08) 0 2px 6px',
              display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-light)', fontSize: '14px'
            }}>
              <Loader2 size={16} className="animate-spin" style={{ color: 'var(--accent-rust)' }} />
              Jerry is thinking…
            </div>
          </div>
        )}

        {/* Tool status */}
        {toolStatus && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: '99px' }}>
              {toolStatus}
            </div>
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ background: '#fff7f7', color: '#991b1b', border: '1px solid #fecaca', fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: '99px' }}>
              {errorMessage}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div style={{
        padding: '12px 16px',
        background: 'white',
        borderTop: '1px solid var(--border-color)',
        flexShrink: 0,
      }}>
        <ModeToggles personalContextMode={personalContextMode} localMode={localMode} setPersonalContextMode={setPersonalContextModeAndPersist} setLocalMode={setLocalModeAndPersist} style={{ marginBottom: '8px' }} />

        {/* 6th-image warning */}
        {(() => {
          const imageCount = (activeConv.messages || []).filter(m => m.attachments?.length).length;
          return imageCount >= 5 ? (
            <div style={{ fontSize: '12px', color: 'var(--text-light)', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '6px 10px', marginBottom: '8px', lineHeight: 1.4 }}>
              Jerry can only see the last 5 photos in a conversation. Adding another will drop the oldest from his view.
            </div>
          ) : null;
        })()}

        {/* Pending attachment preview */}
        {(pendingAttachment || attachmentUploading) && (
          <div style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ position: 'relative', width: '56px', height: '56px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)', flexShrink: 0, background: 'var(--bg-secondary)' }}>
              {pendingAttachment ? (
                <img src={pendingAttachment.url} alt="attachment" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Loader2 size={18} className="animate-spin" style={{ color: 'var(--accent-rust)' }} />
                </div>
              )}
            </div>
            {pendingAttachment && (
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pendingAttachment.name}</p>
                <p style={{ fontSize: '11px', color: 'var(--text-light)' }}>Ready to send</p>
              </div>
            )}
            {pendingAttachment && (
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', padding: '4px', display: 'flex' }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleImagePick}
        />

        <form
          onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
          style={{
            display: 'flex', gap: '10px', alignItems: 'center',
            background: 'var(--bg-secondary)', borderRadius: '12px',
            padding: '10px 10px 10px 14px', border: '1px solid var(--border-color)',
            minHeight: '52px'
          }}
        >
          {/* Paperclip button */}
          <button
            type="button"
            disabled={loading || attachmentUploading || !!pendingAttachment}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: 'none', border: 'none', cursor: loading || attachmentUploading || !!pendingAttachment ? 'default' : 'pointer',
              color: pendingAttachment ? 'var(--accent-rust)' : 'var(--text-light)',
              padding: '4px', display: 'flex', flexShrink: 0,
              opacity: loading || attachmentUploading ? 0.4 : 1,
            }}
          >
            <Paperclip size={20} />
          </button>

          <textarea
            ref={inputRef as any}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              // Auto-resize up to 4 lines (~96px), then scroll
              e.target.style.height = 'auto';
              const maxHeight = 96;
              const newHeight = Math.max(24, Math.min(e.target.scrollHeight, maxHeight));
              e.target.style.height = newHeight + 'px';
              e.target.style.overflowY = e.target.scrollHeight > maxHeight ? 'auto' : 'hidden';
            }}
            onKeyDown={(e) => {
              // Skip Enter-to-submit on touch devices so the return key inserts a newline.
              const isTouch = typeof window !== 'undefined' && (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
              if (e.key === 'Enter' && !e.shiftKey && !isTouch) {
                e.preventDefault();
                if ((input.trim() || pendingAttachment) && !loading) sendMessage(input);
              }
            }}
            onPaste={handlePaste}
            placeholder={
              activeConv.contextType === 'task' ? "Ask about this task…" :
                activeConv.contextType === 'project' ? "Ask about this project…" :
                  "Reply…"
            }
            disabled={loading}
            rows={1}
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              fontSize: '16px', color: 'var(--text-main)', resize: 'none',
              lineHeight: '1.5', maxHeight: '96px', overflowY: 'hidden',
              fontFamily: 'inherit', padding: 0,
            }}
          />
          <button
            type="submit"
            disabled={(!input.trim() && !pendingAttachment) || loading || attachmentUploading}
            style={{
              background: (input.trim() || pendingAttachment) && !loading && !attachmentUploading ? 'var(--accent-rust)' : 'var(--border-color)',
              color: 'white', border: 'none', borderRadius: '8px',
              padding: '8px 10px', cursor: (input.trim() || pendingAttachment) && !loading && !attachmentUploading ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', transition: 'background 0.2s', flexShrink: 0,
              alignSelf: 'flex-end',
            }}
          >
            <Send size={18} />
          </button>
        </form>
      </div>
      <ImageCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onConfirm={async (cropped) => {
          setCropFile(null);
          await uploadImageFile(cropped);
        }}
      />
    </div>
  );
}
