# Jerry Hub

A private household management app built for 1–2 people. Covers tasks, projects, a pet activity log, and an AI assistant ("Ask Jerry") powered by Gemini.

Mobile-first, optimized for iOS home-screen use. Android should work, though the experience is most polished on iOS.

---

## What's Included

- **Task Inbox** — time-bucketed (Today / This Week / This Month / Backlog), drag-and-drop reordering, assign tasks to household members
- **Projects** — group tasks under named projects with custom icons and colors
- **Jerry Log** — pet activity tracker (walks, meals, treats, potty) with a streak counter
- **Ask Jerry** — An AI assistant that can intelligently answer questions and directly update tasks in the app. If you need to fix the garage door but have no idea how to do so, you can Ask Jerry, and Jerry will give you the instructions AND store those instructions in your "Fix the Garage" task for easy reference. You can also hook up a Google sheet which Ask Jerry can read for extra context - things like:

  * What kind of car you have (so you can ask what type of oil to use if your check engine light is on, or to recommend a nearby mechanic that specializes in that make)

  * Your favorite kinds of foods (Ask Jerry for some recipes and he'll store them in your "Recipes" project for you)

  * Basically anything you don't want to repeat every time you talk to him, or just think he should know so he can more easily tailor what he says to you.


All features can be toggled on or off with a single setting.

---

## Quick Start

New to the terminal? No worries — we'll walk through everything step by step. All setup is done on a Mac or PC but the app will run on mobile once deployed.

### Step 1: Get the code

**Fork the repo** (recommended — this creates your own copy you can customize):

Click the **Fork** button at the top of this GitHub page. It'll create a copy under your own GitHub account.

Then clone your fork to your computer:

1. Open a terminal (on Mac: search for **Terminal** in Spotlight; on Windows: open **PowerShell**)
2. When it opens, you'll be in your home folder by default. Navigate to wherever you'd like the app folder to live — the Desktop is a good easy-to-find spot. To go there, type:
   ```bash
   cd Desktop
   ```
   Or if you prefer Documents:
   ```bash
   cd Documents
   ```
3. Then run:
   ```bash
   git clone https://github.com/YOUR_GITHUB_USERNAME/jerry-hub-template.git
   ```
   Replace `YOUR_GITHUB_USERNAME` with your actual GitHub username. This will create a `jerry-hub-template` folder right where you navigated to.

### Step 2: Navigate into the folder
In the terminal type:

```bash
cd jerry-hub-template
```

### Step 3: Install dependencies

In the terminal, after navigating into the folder type:

```bash
npm install
```

> If you get a "command not found: npm" error, you need to install Node.js first. Download the **LTS** version from [nodejs.org](https://nodejs.org), install it, then come back here.

### Step 4: Set up Firebase (required — do this first)

Firebase is the database and login system that powers the app. You need it before anything else will work. **[Follow the Firebase Setup steps below](#firebase-setup)**, then come back here. It takes about 5 minutes.

### Step 5: Run the setup wizard

<details>
<summary>Before running the setup wizard - if you want to use the AI assistant "Ask Jerry", click here for instructions on setting it up.</summary>

Ask Jerry requires a free Gemini API key from Google. Here's how to get one:

1. Go to [aistudio.google.com](https://aistudio.google.com) and sign in with your Google account
2. Click **Get API key** → **Create API key**
3. Copy the key — you'll paste it into the setup wizard in the next step

That's all you need to unlock Ask Jerry. Google Search grounding and AI task creation will work automatically once the key is in place.

**Want personal context too?** (so Ask Jerry knows about your pet, your routines, your car etc.) See [Personal Context: Google Sheets](#personal-context-google-sheets) after you finish setup.

</details>

Back in the terminal, from the jerry-hub-template folder, run:

```bash
node scripts/setup.js
```

This walks you through everything — names, email addresses, location, which features to enable. It writes a `.env.local` config file for you automatically. No manual file editing required.

### Step 6: Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your chrome browser. Sign in with Google — on first login you'll be asked to identify yourself.

---

## Adding a Second Member or Toggling Features Later

Started solo and want to add someone, or want to turn a feature on or off? Easy:

1. Re-run the setup wizard: `node scripts/setup.js`
2. Or open `.env.local` in any text editor (it's in the jerry-hub-template folder) and update the values directly, then restart the dev server

When a second member signs in for the first time, they'll be prompted to identify themselves — no manual config needed on their end.

---

## Firebase Setup

Firebase is free for personal use. This takes about 5 minutes.

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and sign in with your Google account
2. Click **Add project** and give it any name (e.g. "jerry-hub-project")
3. In the left sidebar, click **Firestore Database** → **Create database** → choose **Production mode** → pick any region
4. Click **Authentication** in the sidebar → **Get started** → **Google** → toggle it on → **Save**
5. Click the gear icon (**Project Settings**) → scroll to **Your apps** → click the **Web** icon (`</>`) → register the app
6. You'll see a config block with keys like `apiKey`, `authDomain`, etc. — copy these, they're your `NEXT_PUBLIC_FIREBASE_*` values for the setup wizard

If you're enabling the Google Sheets personal context feature, also do this:

7. In **Project Settings** → **Service accounts** → click **Generate new key** — this downloads a JSON file. You'll paste its contents as `FIREBASE_SERVICE_ACCOUNT_JSON` in your config.

---

## Deploying Your App (Vercel)

Vercel is free for personal projects and gets your app live on the internet in minutes.

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub
2. Click **Add New → Project** and import your forked jerry-hub-template repo
3. Go to **Project → Settings → Environment Variables** and add all the values from your `.env.local` file (open it in a text editor to copy them)
   - For `FIREBASE_SERVICE_ACCOUNT_JSON`, paste the full JSON as one line with no line breaks
4. Click **Deploy**

You'll get a public URL. To add it to your phone's home screen: on iPhone, open the URL in Safari → tap the Share button → **Add to Home Screen**. On Android, open in Chrome → tap the three-dot menu → **Add to Home Screen**.

---

## Personal Context: Google Sheets

Ask Jerry can read a Google Sheet you control — this is how it learns about your pet, your routines, and anything else you want it to know. Think of it as the AI's cheat sheet for your household.

To set this up:

1. **Enable the Google Sheets API**: Go to [console.cloud.google.com](https://console.cloud.google.com), make sure your Firebase project is selected in the top dropdown, search for "Google Sheets API" in the search bar, and click **Enable**
2. Create a new Google Sheet and organize it however you like — tabs for pet info, schedules, quirks, food, etc.
3. Share the Sheet with your Firebase service account email (found inside the JSON key file you downloaded in step 7 of Firebase Setup — look for `"client_email"`)
4. Copy the Sheet ID from the URL — it's the long string of letters and numbers between `/d/` and `/edit` in the Sheet's URL
5. Add that ID as `JERRY_SHEET_ID` in your `.env.local` (or Vercel environment variables)

Once this is set up, Ask Jerry will automatically read from your sheet to answer questions about your pet or household.

---

## Manual Setup

If you'd rather configure things by hand instead of using the setup wizard:

1. Copy `.env.example` to `.env.local`
2. Fill in the values manually

### Required

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_OWNER_1_NAME` | First member's name |
| `NEXT_PUBLIC_WHITELIST_EMAILS` | Comma-separated emails allowed to log in |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase project config (6 keys) |
| `NEXT_PUBLIC_APP_URL` | App URL (`http://localhost:3000` for local dev) |

### Feature flags (all default to `true`)

| Variable | Feature |
|---|---|
| `NEXT_PUBLIC_FEATURE_JERRY_LOG` | Pet activity tracker |
| `NEXT_PUBLIC_FEATURE_ASK_JERRY` | AI assistant |
| `NEXT_PUBLIC_FEATURE_WEATHER` | Weather widget |
| `NEXT_PUBLIC_FEATURE_LOCAL_SEARCH` | Google Maps grounding in Ask Jerry |
| `NEXT_PUBLIC_FEATURE_PERSONAL_CONTEXT` | Google Sheets context in Ask Jerry |

### Optional

| Variable | When needed |
|---|---|
| `NEXT_PUBLIC_OWNER_2_NAME` | Two-member household (enables owner filter bar) |
| `NEXT_PUBLIC_OWNER_1_PET_NICKNAME` | Pet nickname in Ask Jerry responses |
| `NEXT_PUBLIC_OWNER_2_PET_NICKNAME` | Pet nickname for member 2 |
| `NEXT_PUBLIC_LOCATION_CITY` | City name for weather & local search |
| `NEXT_PUBLIC_LOCATION_LAT` / `LON` | Coordinates (auto-filled by setup wizard) |
| `NEXT_PUBLIC_STREAK_FALLBACK_DATE` | Jerry Log streak start date (YYYY-MM-DD) |
| `GEMINI_API_KEY` | Ask Jerry AI (required if feature is on) |
| `JERRY_SHEET_ID` | Google Sheet ID for personal context |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account JSON for server-side Sheets |
| `INGEST_API_KEY` | Token for the `/api/ingest-task` endpoint |

---

## Tech Stack

- Next.js 16.2 · React 19 · TypeScript
- Firebase Auth + Firestore + Storage
- Gemini AI (`gemini-3.1-pro-preview`) with Google Search grounding
- Google Sheets API (personal context)
- dnd-kit (drag-and-drop)
- Vercel (hosting)
