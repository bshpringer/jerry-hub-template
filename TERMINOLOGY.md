# Jerry Hub — Terminology

Shared vocabulary so we can talk about the app without ambiguity. When in doubt, use these names.

## Pages

| Name | Route | What it is |
|---|---|---|
| **Home** | `/` | Landing page — task lists, weather, quick add |
| **Task page** | `/tasks/[id]` | Detail view of a single task |
| **Projects index** | `/projects` | Grid of all projects |
| **Project page** | `/projects/[id]` | Detail / unfurl view of a single project |
| **Ask Jerry** | `/ask-jerry` | AI chat surface — conversation list + new message input (home/landing screen) |
| **Ask Jerry Conversation** | `/ask-jerry?convId=...` | Active chat view with a specific conversation |
| **Jerry Log** | `/jerry-log` | Dog activity event log |
| **Login** | `/login` | Google sign-in |

## Components

| Name | What it is |
|---|---|
| **Task tile** | A single task row in any list (`TaskCard` in `src/components/TaskDnd.tsx`) |
| **Project tile** | A single project on the Projects index |
| **Edit Task modal** | The modal opened from a task tile or task page (`EditTaskModal.tsx`) |
| **Bottom nav** | The persistent bottom navigation bar (`Navigation.tsx`) |
| **Project badge** | Small pill on a task tile / task page indicating project linkage |
| **Owner badge** | Small pill showing Beni / Sara / Unassigned |
| **Task list** / **Owner list** | The Beni / Sara / All filtered task list on Home |

## Data

| Name | What it is |
|---|---|
| **Owner** | `Beni`, `Sara`, or `Unassigned` — the human responsible for a task |
| **Time bucket** | `Today`, `This Week`, `This Month`, `Backlog` |
| **Effective privacy** | `task.isPrivate || project.isPrivate` — true if either makes the task private |
| **Effective visibility** | Combined `hideFromHome` from task + project |
