@AGENTS.md

# Context Continuity

## At the Start of Every Conversation
Read these two files before responding:
1. `scratch/PROJECT_MEMORY.md` — permanent project facts (tech stack, design, architecture, conventions)
2. `scratch/ACTIVE_SESSION.md` — current work state

If ACTIVE_SESSION.md has content, acknowledge what you're picking up ("Picking up from: [current focus]") and continue without asking the user to re-explain anything.

Memory files at `~/.claude/projects/-Users-beni-Desktop-apps-jerry-hub/memory/` are auto-loaded separately — those contain Claude-specific behavioral preferences, not project facts.

## scratch/PROJECT_MEMORY.md — canonical project knowledge
Single source of truth for project facts. Any agent (Claude or otherwise) reads and writes here. Update when:
- A permanent architectural decision is made
- A hard lesson is learned that must not be repeated
- A new convention is established
- A key doc is added or changes

## scratch/ACTIVE_SESSION.md — write early and often
Fully rewrite the file at each checkpoint (not appended — always a clean snapshot). Write it when:
- Any user-facing task completes (silently)
- "Aha moment": surprising discovery, non-obvious constraint, design decision
- Architecture or direction changes
- User says "checkpoint", "save state", "mark progress", or similar → confirm: "Checkpoint saved."
- You notice yourself re-reading earlier messages to stay oriented → write first, then tell the user
- You notice drift or uncertainty in your responses
- Before suggesting a context switch

## When to Suggest a Context Switch
Say "This might be a good time to start a new conversation" when ANY of:
- A major task just completed and next work is unrelated
- The conversation has covered 3+ distinct topics
- You are re-reading earlier messages to stay oriented — most important signal, act immediately
- You notice drift in your responses
- User asks "what have we done?" or seems disoriented

Write ACTIVE_SESSION.md first, then say: "I've updated scratch/ACTIVE_SESSION.md — start a new conversation and say 'read START_HERE.md' to pick up right where we left off." Never suggest while actively working on a user request. Finish first.

## What goes where
- `scratch/PROJECT_MEMORY.md` — project facts, readable and writable by any agent
- `scratch/ACTIVE_SESSION.md` — current thread state, readable and writable by any agent
- `~/.claude/projects/-Users-beni-Desktop-apps-jerry-hub/memory/` — Claude behavioral preferences only (auto-loaded): response style, user preferences, feedback on past behavior. Not project facts.

## Git Workflow
- **Do NOT commit or push without explicit user instruction.** Wait for user to say "commit" or "push".
- User will prompt when ready: "let's commit" or "commit this" means create a commit; "push" means push to remote.
- This prevents accidental commits and gives user full control over staging.

## Definition of "Done"
**IMPORTANT: Work is not "done" or "completed" until pushed to `main` (production).**
- Committed locally → still in progress
- Pushed to `staging` (Preview) → still in progress (testing only, not shipped)
- Pushed to `main` → completed ✓

In ACTIVE_SESSION.md, todo lists, and progress summaries, use this terminology:
- "in progress (uncommitted)" — written but not staged
- "in progress (committed)" — committed but not pushed
- "in progress (on staging)" — pushed to staging, pending main
- "completed" or "shipped" — pushed to main only

Never label work as "fixed" or "done" until it reaches main. Staging is for testing; main is for shipping.
