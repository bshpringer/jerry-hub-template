# Jerry Hub Roadmap

This document tracks the current progress and upcoming features for Jerry Hub.

## ✅ Completed Recently
- [x] **Snappy DND**: Real-time task shifting, jitter guards, and 150ms transitions.
- [x] **Perfect Input Centering**: 64px height with dynamic 20px padding for single-line input.
- [x] **Project Auto-Sorting**: Completed projects move to the bottom of the list.
- [x] **Bucket-Aware Indexing**: Fixed the cross-bucket "jump" bug.
- [x] **Mobile First Standards**: Created [MOBILE_FIRST.md](file:///Users/beni/.gemini/antigravity/scratch/beni-sara-hub/MOBILE_FIRST.md).

## 🚀 Active Roadmap

### Phase 1: Customization & Privacy
- [ ] **Shareable Task Links**: Share button on task detail page using `navigator.share()` (iOS sheet) with clipboard fallback. Required because PWA "Add to Home Screen" mode hides the URL bar, so there's no way to send a task link to someone otherwise.
- [ ] **Custom Project Icons**: Allow choosing icons (e.g., ShoppingCart, Home, Work) for project tiles instead of the default Briefcase.
- [x] **User-Private Tasks**: Secure task privacy tied to Firebase UIDs with "Smart Privacy" auto-assignment.
- [x] **Inbox & Project Quick-Add**: Symmetrical, high-performance task entry bars with privacy toggles and smart counters.
- [ ] **Custom Project Buckets**: Allow specific projects (like "Recipes") to define their own buckets (e.g., "Breakfast", "Lunch") instead of the default time-based ones.

### Phase 2: UI Polish
- [x] **Jerry Log Radio Buttons**: Convert size/type dropdowns in the Jerry Log to large, easy-to-tap radio buttons for better mobile ergonomics.
- [ ] **Task History Filtering**: Improve the "Completed" section filtering (e.g., "Last 7 Days", "Last 30 Days").
- [ ] **Project Dashboard Charts**: Add simple progress visualizations inside each project.
- [ ] **Jerry Log Density Timeline** (part of analytics dashboard): Kernel-density-style timeline (x = time of day) faceted by event type. Lunch ≈ bell curve at noon; poops ≈ trimodal (~8am/2pm/9pm). Surfaces routine drift at a glance.

### Phase 3: Reliability & Backups
- [ ] **Firestore Backup Strategy** *(L)*: Automated nightly export so accidental deletions can be rolled back. Options: scheduled GCP export job to GCS, or a small Vercel cron snapshotting collections to JSON. Pick one when we get there.

### Phase 4: "Ask Jerry" AI Enhancements
- [ ] **Jerry Suggestions**: AI-driven suggestions for task owners or buckets based on task titles.
- [ ] **[ICEBOX] Jerry Log Unbounded Firestore Query**: The jerry_events query fetches all events with no server-side limit. At ~20 events/day this grows to thousands of reads per page load per year. Fix: add a `where timestamp >= cutoffDate` server-side filter, and store `lastAccidentDate` in AppSettings so streak is computed from one document without scanning all events. localStorage cache masks the latency for now but doesn't reduce read cost.
- [ ] **[ICEBOX] Optimize Ask Jerry's AI Backend**: Current model (Gemini 3.1 Pro) is working well. Research notes saved in `scratch/ask-jerry-ai-research.md`. Candidates: Gemini 2.5 Pro (easiest upgrade), OpenAI GPT-4o Responses API, Claude Sonnet 4.6 + Tavily. Key driver will be research query accuracy (local services, contractor sourcing) and Jerry-specific reasoning quality. Revisit when current model degrades or a clear winner emerges.

---
> [!NOTE]
> All designs must prioritize the "Wedding Palette" (Rust, Peach, Periwinkle, Olive) and adhere to the mobile-first interaction rules.
