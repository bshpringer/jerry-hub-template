import { NextResponse } from 'next/server';
import { GoogleGenerativeAI, Tool, SchemaType } from '@google/generative-ai';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getJerryProfile } from '@/lib/sheets';
import * as admin from 'firebase-admin';
import { CONFIG } from '@/config';

const fileManager = new GoogleAIFileManager(process.env.GEMINI_API_KEY || '');
const IMAGE_CONTEXT_LIMIT = 5;
const GEMINI_FILE_TTL_MS = 47 * 60 * 60 * 1000; // 47h — safely under 48h expiry

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

const taskTools: Tool[] = [
  {
    functionDeclarations: [
      {
        name: 'update_task_notes',
        description: 'REPLACES all existing notes on a task with new content. Destructive — wipes prior notes. Use only when the user explicitly asks to rewrite, replace, or start over. For additions, use append_to_task_notes instead.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            taskId: { type: SchemaType.STRING, description: 'The ID of the task to update' },
            notes: { type: SchemaType.STRING, description: 'The full new notes (supports markdown). This REPLACES all prior content.' }
          },
          required: ['taskId', 'notes']
        } as any
      },
      {
        name: 'append_to_task_notes',
        description: 'APPENDS new content to existing task notes (preserves prior content). Use this for "add", "include", "also note", or any additive edit.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            taskId: { type: SchemaType.STRING, description: 'The ID of the task to append to' },
            content: { type: SchemaType.STRING, description: 'Content to append (supports markdown). Will be added below existing notes with a blank line separator.' }
          },
          required: ['taskId', 'content']
        } as any
      },
      {
        name: 'create_task',
        description: 'Creates a new task in the hub. Always include projectId if the user mentioned a project.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            title: { type: SchemaType.STRING, description: 'The title of the task' },
            notes: { type: SchemaType.STRING, description: 'Optional initial notes or description for the task' },
            owner: { type: SchemaType.STRING, enum: [...CONFIG.members.map(m => m.name), 'Unassigned'], description: 'The owner of the task' },
            timeBucket: { type: SchemaType.STRING, enum: ['Today', 'This Week', 'This Month', 'Backlog'], description: 'Where to put the task' },
            projectId: { type: SchemaType.STRING, description: 'The Firestore ID of the project to assign this task to. Must match an ID from the PROJECTS list.' }
          },
          required: ['title', 'owner']
        } as any
      }
    ]
  }
];

const personalContextTool: Tool = {
  functionDeclarations: [
    {
      name: 'get_personal_context',
      description: 'Retrieves household-specific context from a configured Google Sheet (e.g. pet info, household notes, schedules, preferences). Use when the user asks about anything that might be in the household reference document.',
      parameters: {
        type: SchemaType.OBJECT,
        properties: {}
      } as any
    }
  ]
};

export async function POST(request: Request) {
  try {
    const { messages, contextId, contextType, modes } = await request.json();
    const personalContextMode = modes?.personalContext ?? false;
    const localMode = modes?.local ?? false;
    const adminDb = getAdminDb();

    // 1. Fetch Context Data
    const [tasksSnap, projectsSnap] = await Promise.all([
      adminDb.collection('tasks')
        .where('status', '!=', 'Done')
        .get(),
      adminDb.collection('projects').get()
    ]);

    const tasks = tasksSnap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
    const projects = projectsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));

    // 2. Format context data as clean, readable text (not raw JSON)
    const formatTasks = (tks: any[]) => {
      if (!tks.length) return 'No active tasks.';
      return tks.map(t => {
        const head = `- [${t.id}] ${t.title} | Owner: ${t.owner || 'Unassigned'} | Bucket: ${t.timeBucket || '—'} | Status: ${t.status || '—'}${
          t.projectId ? ` | Project: ${t.projectId}` : ''
        }`;
        if (t.notes && t.notes.trim()) {
          // Indent notes under the task so the model can clearly tell what's already written
          const indented = t.notes.split('\n').map((l: string) => `    ${l}`).join('\n');
          return `${head}\n  Notes:\n${indented}`;
        }
        return `${head}\n  Notes: (empty)`;
      }).join('\n');
    };

    const formatProjects = (projs: any[]) => {
      if (!projs.length) return 'No projects.';
      return projs.map(p => `- [${p.id}] ${p.name} (${p.status || 'active'})`).join('\n');
    };

    // 3. Build System Prompt
    const now = new Date();
    const nowET = now.toLocaleString('en-US', { timeZone: 'America/New_York' });
    const dayET = now.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' });
    const memberNames = CONFIG.members.map(m => m.name).join('-');

    const systemPrompt = `You are Ask Jerry, the ${memberNames} household assistant. You are warm, helpful, and witty.
You help with household tasks, research, and task management.
${personalContextMode ? `
## PERSONAL CONTEXT
Use the get_personal_context tool to retrieve household-specific information when relevant.
${CONFIG.members.filter(m => m.petNickname).map(m => `- ${m.name} calls the pet "${m.petNickname}".`).join('\n')}
` : ''}
## ACTIVE TASKS
${formatTasks(tasks)}

## PROJECTS (with IDs)
${formatProjects(projects)}

## CURRENT CONTEXT
- Current time: ${nowET} (Eastern Time)
- Day: ${dayET}
- The household is in ${CONFIG.location.city}
${contextType === 'task' ? `- Currently helping with task ID: ${contextId}` : ''}

## INSTRUCTIONS
- Be concise. Mobile-first.
- TONE: Warm concierge style.
${localMode
  ? `- LOCAL SEARCH: You have Google Maps grounding active with coordinates set as the location anchor — use them for all proximity and distance calculations.`
  : `- WEB SEARCH: You have Google Search available. Use it for current/live information and research. Always prefer real search results over guessing. Use ${CONFIG.location.city} as location context for local queries.`}

## CONFIRMATION RULE
You MUST NOT call write tools (update_task_notes, append_to_task_notes, create_task) until you have:
1. Told the user exactly what you plan to do (task title, notes content, owner, bucket, etc.)
2. Received explicit confirmation (e.g., user says "yes", "go ahead", "do it", etc.)
If the user has not confirmed, describe your plan and ask: "Should I go ahead?"

## NOTES EDITING RULES
- The current notes for every task are visible in the ACTIVE TASKS section above. Read them before any edit.
- DEFAULT TO append_to_task_notes for any additive request ("add X", "include Y", "also note Z"). It preserves existing content.
- ONLY use update_task_notes when the user explicitly says "rewrite", "replace", "start over", or "clear". This wipes everything.
- In your confirmation message, be explicit about which operation:
  - For appends: "I'll **add** the following to your existing notes: ..."
  - For replacements: "I'll **replace** the entire contents of your notes with: ... (this will wipe what's currently there)"
${messages.length === 1 ? `
## FIRST MESSAGE INSTRUCTION
This is the first message. Start your response with exactly this format:
TITLE: [3-7 word descriptive title]

Then a blank line, then your actual response.` : ''}
`;

    // 4. Upload current message attachments to Gemini File API
    const currentMsg = messages[messages.length - 1];
    const uploadedAttachments: Record<string, { geminiFileUri: string; geminiUploadedAt: number }> = {};

    if (currentMsg.attachments?.length) {
      for (const att of currentMsg.attachments) {
        try {
          const imgRes = await fetch(att.url);
          const buffer = Buffer.from(await imgRes.arrayBuffer());
          const uploadResult = await fileManager.uploadFile(buffer, {
            mimeType: att.mimeType,
            displayName: att.name,
          });
          uploadedAttachments[att.storagePath] = {
            geminiFileUri: uploadResult.file.uri,
            geminiUploadedAt: Date.now(),
          };
        } catch (e) {
          console.error('Gemini File API upload failed for', att.name, e);
        }
      }
    }

    // 5. Build history with sliding image window (last IMAGE_CONTEXT_LIMIT valid images)
    const historyMessages = messages.slice(0, -1);
    const nowMs = Date.now();

    const isGeminiUriValid = (uploadedAt: number | undefined) =>
      !!uploadedAt && (nowMs - uploadedAt) < GEMINI_FILE_TTL_MS;

    // Walk newest-to-oldest to decide which messages get their images included
    let imagesIncluded = 0;
    const includeImageForMsg = historyMessages.map(() => false);
    for (let i = historyMessages.length - 1; i >= 0; i--) {
      const m = historyMessages[i];
      if (!m.attachments?.length || imagesIncluded >= IMAGE_CONTEXT_LIMIT) continue;
      const hasValidImage = m.attachments.some(
        (a: any) => a.geminiFileUri && isGeminiUriValid(a.geminiUploadedAt)
      );
      if (hasValidImage) {
        includeImageForMsg[i] = true;
        imagesIncluded++;
      }
    }

    const buildHistoryParts = (m: any, includeImage: boolean) => {
      const parts: any[] = [];
      if (includeImage && m.attachments?.length) {
        for (const att of m.attachments) {
          if (att.geminiFileUri && isGeminiUriValid(att.geminiUploadedAt)) {
            parts.push({ fileData: { mimeType: att.mimeType, fileUri: att.geminiFileUri } });
          }
        }
      }
      if (m.content) parts.push({ text: m.content });
      return parts;
    };

    // Build current message parts (text + newly uploaded image if any)
    const currentParts: any[] = [];
    if (currentMsg.attachments?.length) {
      for (const att of currentMsg.attachments) {
        const uploaded = uploadedAttachments[att.storagePath];
        if (uploaded) {
          currentParts.push({ fileData: { mimeType: att.mimeType, fileUri: uploaded.geminiFileUri } });
        }
      }
    }
    if (currentMsg.content) currentParts.push({ text: currentMsg.content });

    // 6. Initialize Model
    const model = genAI.getGenerativeModel({
      model: 'gemini-3.1-pro-preview',
      systemInstruction: systemPrompt,
      tools: [
        ...taskTools,
        ...(personalContextMode ? [personalContextTool] : []),
        localMode ? { googleMaps: {} } as any : { googleSearch: {} } as any,
        ...(localMode ? [] : [{ urlContext: {} } as any]),
      ],
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'medium' }
      } as any
    });

    // 7. Start Chat
    const chat = model.startChat({
      history: historyMessages.map((m: any, i: number) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: buildHistoryParts(m, includeImageForMsg[i]),
      })),
      toolConfig: {
        includeServerSideToolInvocations: true,
        ...(localMode ? { retrievalConfig: { latLng: { latitude: CONFIG.location.lat, longitude: CONFIG.location.lon } } } : {})
      } as any,
    });

    // Auto-retry once on 503 (preview model occasionally gets hammered)
    const sendWithRetry = async (retries = 1): Promise<any> => {
      try {
        return await chat.sendMessage(currentParts.length > 0 ? currentParts : currentMsg.content);
      } catch (err: any) {
        if (retries > 0 && err.message?.includes('503')) {
          await new Promise(r => setTimeout(r, 1500));
          return sendWithRetry(retries - 1);
        }
        throw err;
      }
    };
    const GEMINI_TIMEOUT_MS = 120_000;
    const result = await Promise.race([
      sendWithRetry(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out after 120s')), GEMINI_TIMEOUT_MS)
      ),
    ]);
    const response = result.response;
    const calls = response.functionCalls();

    // Helper to parse optional TITLE prefix from first response
    const parseResponse = (raw: string) => {
      const match = raw.match(/^TITLE:\s*(.+)\n+/);
      return {
        title: match ? match[1].trim() : null,
        content: match ? raw.replace(/^TITLE:\s*.+\n+/, '').trim() : raw,
      };
    };

    if (calls && calls.length > 0) {
      const toolResults = [];
      for (const call of calls) {
        let toolResponse;
        if (call.name === 'update_task_notes') {
          const { taskId, notes } = call.args as any;
          await adminDb.collection('tasks').doc(taskId).update({ notes });
          toolResponse = { success: true, taskId };
        } else if (call.name === 'append_to_task_notes') {
          const { taskId, content } = call.args as any;
          const snap = await adminDb.collection('tasks').doc(taskId).get();
          const existing = (snap.data()?.notes || '').trim();
          const merged = existing ? `${existing}\n\n${content}` : content;
          await adminDb.collection('tasks').doc(taskId).update({ notes: merged });
          toolResponse = { success: true, taskId };
        } else if (call.name === 'create_task') {
          const ref = adminDb.collection('tasks').doc();
          const taskData: any = {
            title: (call.args as any).title,
            status: 'To-Do',
            owner: (call.args as any).owner || 'Unassigned',
            timeBucket: (call.args as any).timeBucket || 'This Month',
            projectId: (call.args as any).projectId || null,
            notes: (call.args as any).notes || '',
            createdAt: admin.firestore.Timestamp.now()
          };
          await ref.set(taskData);
          toolResponse = { success: true, taskId: ref.id };
        } else if (call.name === 'get_personal_context') {
          const profile = await getJerryProfile();
          toolResponse = { data: profile };
        }
        toolResults.push({
          functionResponse: {
            name: call.name,
            response: toolResponse
          }
        });
      }

      const finalResult = await chat.sendMessage(toolResults as any);
      const { title, content } = parseResponse(finalResult.response.text());
      return NextResponse.json({
        role: 'assistant',
        content,
        title,
        toolCalls: calls.map((c: any) => c.name),
        toolResults: toolResults.map((tr: any) => tr.functionResponse.response),
        uploadedAttachments,
      });
    }

    const { title, content } = parseResponse(response.text());
    return NextResponse.json({ role: 'assistant', content, title, uploadedAttachments });

  } catch (error: any) {
    console.error('--- ASK JERRY API ERROR ---');
    console.error('Message:', error.message);
    console.error('Stack:', error.stack);
    if (error.code) console.error('Code:', error.code);
    const is503 = error.message?.includes('503');
    return NextResponse.json({
      error: is503 ? 'overloaded' : 'Internal Server Error',
      details: error.message,
      code: error.code
    }, { status: is503 ? 503 : 500 });
  }
}
