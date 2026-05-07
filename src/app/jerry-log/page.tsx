"use client";

import { useState, useEffect, useMemo } from "react";
import { format, subDays, isSameDay, differenceInMinutes, parseISO, differenceInCalendarDays, formatDistanceToNow } from "date-fns";
import { Droplets, Flame, Bone, TriangleAlert, X, Settings, ChevronDown, ChevronUp, ListFilter } from "lucide-react";
import { collection, query, orderBy, where, onSnapshot, getDocs, limit, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getAppSettings, initializeDefaultSettings, AppSettings, DEFAULT_EMOJI_MAPPINGS, logJerryEvent, deleteJerryEvent, updateJerryEvent, JerryEvent, JerryEventType } from "@/lib/firestore";
import JerryLogFilterSheet, { AdvancedFilter, EMPTY_FILTER, isFilterActive, matchesFilter } from "@/components/JerryLogFilterSheet";
import { CONFIG } from "@/config";

export default function JerryLog() {
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState<JerryEvent[]>([]);
  const [editingEvent, setEditingEvent] = useState<JerryEvent | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [filter, setFilter] = useState<AdvancedFilter>(EMPTY_FILTER);
  const [filterRangeDays, setFilterRangeDays] = useState<number | null>(null);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [notesAlwaysExpanded, setNotesAlwaysExpanded] = useState(false);
  const [currentStreak, setCurrentStreak] = useState<number | null>(null);
  const [daysLimit, setDaysLimit] = useState(5);
  const [mealThreshold, setMealThreshold] = useState(15);
  const [businessThreshold, setBusinessThreshold] = useState(10);

  const filterActive = isFilterActive(filter);
  // Range always controls the data window — independent of filter selections —
  // so chip counts stay stable when toggling filters.
  const effectiveDays = filterRangeDays ?? daysLimit;
  const filterPee = filter.types.includes("Pee");
  const filterPoop = filter.types.includes("Poop");
  const toggleType = (t: JerryEventType) =>
    setFilter((f) => ({ ...f, types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] }));
  useEffect(() => {
    if (editingEvent) {
      const scrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      return () => {
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        window.scrollTo(0, scrollY);
      };
    }
  }, [!!editingEvent]);

  useEffect(() => {
    // 1. Fetch Settings
    const loadSettings = async () => {
      let fetched = await getAppSettings();
      if (!fetched) {
        await initializeDefaultSettings();
        fetched = await getAppSettings();
      }
      setSettings(fetched);
    };
    loadSettings();
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem("jerry_notes_expanded");
    if (stored === "true") setNotesAlwaysExpanded(true);
    setDaysLimit(parseInt(localStorage.getItem("jerry_days_limit") || "5") || 5);
    setBusinessThreshold(parseInt(localStorage.getItem("jerry_business_threshold") || "10") || 10);
    setMealThreshold(parseInt(localStorage.getItem("jerry_meal_threshold") || "15") || 15);
  }, []);

  // Streak is calculated independently so it isn't affected by the display window filter.
  useEffect(() => {
    const FALLBACK = new Date(`${CONFIG.streakFallbackDate}T00:00:00`);
    const cached = localStorage.getItem("jerry_last_accident_date");
    // Seed from cache immediately, then refresh from Firestore.
    if (cached) {
      try {
        const d = new Date(cached);
        setCurrentStreak(Math.max(0, differenceInCalendarDays(new Date(), d) - 1));
      } catch {}
    }
    const refreshStreak = async () => {
      const snap = await getDocs(query(
        collection(db, "jerry_events"),
        orderBy("timestamp", "desc"),
        limit(200)
      ));
      let lastAccidentDate = FALLBACK;
      for (const doc of snap.docs) {
        const ev = doc.data() as JerryEvent;
        if (ev.location?.toLowerCase().includes("inside") && ev.timestamp) {
          const d = ev.timestamp.toDate();
          if (d > lastAccidentDate) lastAccidentDate = d;
          break; // ordered desc, first match is the most recent
        }
      }
      localStorage.setItem("jerry_last_accident_date", lastAccidentDate.toISOString());
      setCurrentStreak(Math.max(0, differenceInCalendarDays(new Date(), lastAccidentDate) - 1));
    };
    refreshStreak();
  }, []);

  useEffect(() => {
    if (!settings) return;

    // Fetch only the events within the display window — keeps Firestore reads bounded.
    const useAllTime = effectiveDays === Infinity;
    const cutoffDate = useAllTime ? null : subDays(new Date(), effectiveDays);

    const constraints: Parameters<typeof query>[1][] = [orderBy("timestamp", "desc")];
    if (cutoffDate) {
      constraints.push(where("timestamp", ">=", Timestamp.fromDate(cutoffDate)));
    }

    const q = query(collection(db, "jerry_events"), ...constraints);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as JerryEvent[];

      setEvents(data);
    });

    return () => unsubscribe();
  }, [settings, effectiveDays]);

  // --- Logic Helpers ---

  const calculateMealType = (date: Date): JerryEvent["mealType"] => {
    if (!settings) return "Treat";
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const timeNum = hours + (minutes / 60);
    const { mealWindows } = settings;

    if (timeNum >= (mealWindows as any).biscuitStart && timeNum <= (mealWindows as any).biscuitEnd) return "Biscuit";
    if (timeNum >= mealWindows.breakfastStart && timeNum <= mealWindows.breakfastEnd) return "Breakfast";
    if (timeNum >= mealWindows.lunchStart && timeNum <= mealWindows.lunchEnd) return "Lunch";
    if (timeNum >= mealWindows.dinnerStart && timeNum <= mealWindows.dinnerEnd) return "Dinner";
    return "Treat";
  };

  const handleLogEvent = async (type: JerryEventType) => {
    try {
      setLoading(true);
      const now = new Date();

      const newEvent: Partial<JerryEvent> = { type, timestamp: Timestamp.fromDate(now) };

      if (type === "Meal") {
        newEvent.mealType = calculateMealType(now);
      }

      const docRef = await logJerryEvent(newEvent);
      setEditingEvent({ id: docRef.id, ...newEvent } as JerryEvent);
    } catch (err) {
      console.error("Failed to log event", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleNote = (id: string) => {
    const newSet = new Set(expandedNotes);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setExpandedNotes(newSet);
  };

  // Full raw data for tallies
  const rawGroupedByDate: { [dateStr: string]: JerryEvent[] } = {};
  events.forEach(ev => {
    if (!ev.timestamp) return;
    const dStr = format(ev.timestamp.toDate(), 'yyyy-MM-dd');
    if (!rawGroupedByDate[dStr]) rawGroupedByDate[dStr] = [];
    rawGroupedByDate[dStr].push(ev);
  });

  // Filtered data for the timeline display
  const filteredEvents = filterActive ? events.filter((ev) => matchesFilter(ev, filter)) : events;

  // Banner shows whenever the user has set a non-default filter OR range.
  const rangeOverridden = filterRangeDays !== null;
  const showBanner = filterActive || rangeOverridden;

  const filterSummary = useMemo(() => {
    if (!showBanner) return null;
    const count = filteredEvents.length;
    // When a finite range is active (e.g. "last 7d"), use that as the denominator.
    // For "all time", fall back to distinct days that have any logged event.
    const days = effectiveDays !== Infinity
      ? effectiveDays
      : new Set(events.filter(e => e.timestamp).map(e => format(e.timestamp.toDate(), 'yyyy-MM-dd'))).size || 1;
    const perDay = count / days;
    const lastEvent = filteredEvents[0];
    const lastWhen = lastEvent?.timestamp ? formatDistanceToNow(lastEvent.timestamp.toDate(), { addSuffix: true }) : null;
    const rangeLabel = effectiveDays === Infinity ? "All time" : `Last ${effectiveDays}d`;
    return { count, perDay, lastWhen, rangeLabel };
  }, [showBanner, filteredEvents, events, effectiveDays]);

  const clearAllFilters = () => {
    setFilter(EMPTY_FILTER);
    setFilterRangeDays(null);
  };

  // Active filter chip labels (for header summary)
  const activeFilterLabels: string[] = [
    ...filter.types,
    ...filter.mealTypes,
    ...filter.treatTypes,
    ...filter.locations,
    ...filter.sizes,
  ];

  const groupedByDate: { [dateStr: string]: JerryEvent[][] } = {};

  filteredEvents.forEach((ev) => {
    if (!ev.timestamp) return;
    const dateStr = format(ev.timestamp.toDate(), 'yyyy-MM-dd');

    if (!groupedByDate[dateStr]) {
      groupedByDate[dateStr] = [];
    }

    const dateGroups = groupedByDate[dateStr];
    if (dateGroups.length === 0) {
      dateGroups.push([ev]);
    } else {
      const lastGroup = dateGroups[dateGroups.length - 1];
      const lastInGroup = lastGroup[lastGroup.length - 1];
      const time1 = ev.timestamp.toDate();
      const time2 = lastInGroup.timestamp.toDate();

      const isBusinessEvent = (e: JerryEvent) => e.type === "Pee" || e.type === "Poop";
      const isMealEvent = (e: JerryEvent) => e.type === "Meal";
      const timeDiff = Math.abs(differenceInMinutes(time2, time1));

      const canGroup =
        (isBusinessEvent(ev) && lastGroup.every(isBusinessEvent) && timeDiff <= businessThreshold) ||
        (isMealEvent(ev) && lastGroup.every(isMealEvent) && timeDiff <= mealThreshold);

      if (canGroup) {
        lastGroup.push(ev);
      } else {
        dateGroups.push([ev]);
      }
    }
  });

  // --- UI Components ---

  const getEventColor = (type: string) => {
    switch (type) {
      case "Pee": return "var(--accent-periwinkle)";
      case "Poop": return "var(--accent-rust)";
      case "Meal": return "var(--accent-olive)";
      case "False Alarm": return "#c5ac7c";
      default: return "var(--text-main)";
    }
  };

  const getEventIcon = (type: string, mealType?: string, treatType?: string) => {
    if (type === "Meal") {
      const key = (treatType || mealType || "").toLowerCase();
      const mappings = settings?.emojiMappings ?? DEFAULT_EMOJI_MAPPINGS;
      const emoji = mappings[key];
      if (emoji) return <span>{emoji}</span>;
      return <Bone size={16} />;
    }
    switch (type) {
      case "Pee": return <Droplets size={16} />;
      case "Poop": return <Flame size={16} />;
      case "False Alarm": return <TriangleAlert size={16} />;
      default: return null;
    }
  };

  return (
    <main className="container pb-20">
      <header className="mb-6 mt-6" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', width: '100%' }}>
        <div>
          <h1 className="mb-1" style={{ fontSize: '28px' }}>Jerry Log</h1>
          <p className="text-muted" style={{ fontSize: '14px', marginTop: '11px' }}>Tracking Jerry's Movements</p>
        </div>
        <div style={{ position: 'absolute', top: '-5px', right: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={() => setShowFilterSheet(true)}
            aria-label="Filter events"
            className="text-muted hover:text-[var(--text-main)] transition-colors"
            style={{ background: 'none', border: 'none', padding: '4px', cursor: 'pointer', position: 'relative', color: filterActive ? 'var(--accent-rust)' : undefined }}
          >
            <ListFilter size={22} />
            {filterActive && (
              <span style={{ position: 'absolute', top: '2px', right: '2px', width: '7px', height: '7px', borderRadius: '50%', background: 'var(--accent-rust)' }} />
            )}
          </button>
          <a href="/jerry-log/settings" className="text-muted hover:text-[var(--text-main)] transition-colors" style={{ padding: '4px' }}>
            <Settings size={22} />
          </a>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginTop: '35px' }}>
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl">
            {currentStreak !== null && <span style={{ fontSize: '24px' }}>{currentStreak === 0 ? '😭' : '🔥'}</span>}
            <div className="flex flex-col">
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.24em' }}>Streak</span>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1, marginTop: '2px', whiteSpace: 'nowrap' }}>
                {currentStreak !== null ? `${currentStreak} Days` : '—'}
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="mb-8">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <button onClick={() => handleLogEvent("Pee")} disabled={loading} className="action-btn action-pee">
            <Droplets size={32} /><span>Pee</span>
          </button>
          <button onClick={() => handleLogEvent("Poop")} disabled={loading} className="action-btn action-poop">
            <Flame size={32} /><span>Poop</span>
          </button>
          <button onClick={() => handleLogEvent("Meal")} disabled={loading} className="action-btn action-meal">
            <Bone size={32} /><span>Meal</span>
          </button>
          <button onClick={() => handleLogEvent("False Alarm")} disabled={loading} className="action-btn" style={{ color: '#c5ac7c' }}>
            <TriangleAlert size={32} /><span>False Alarm</span>
          </button>
        </div>
      </section>

      {filterSummary && (
        <section
          onClick={() => setShowFilterSheet(true)}
          role="button"
          tabIndex={0}
          style={{ marginTop: '12px', marginBottom: '8px', padding: '14px 16px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', cursor: 'pointer' }}
        >
          {/* Top row: range label + X */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', marginTop: '-5px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.18em' }}>
              {filterSummary.rangeLabel}
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); clearAllFilters(); }}
              aria-label="Clear filter"
              style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-main)', flexShrink: 0 }}
            >
              <X size={14} />
            </button>
          </div>

          {/* Middle row: filter labels (left) + stats (right) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '10px', marginBottom: filterActive && filterSummary.lastWhen ? '8px' : '0' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {filterActive ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 8px' }}>
                  {activeFilterLabels.map((label) => (
                    <span key={label} style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)', textTransform: 'capitalize' }}>{label}</span>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>All events</span>
              )}
            </div>
            {filterActive ? (
              <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexShrink: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1 }}>{filterSummary.count}</span>
                  <span style={{ fontSize: '10px', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.16em', marginTop: '3px' }}>events</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1 }}>
                    {filterSummary.perDay >= 1 ? filterSummary.perDay.toFixed(1) : filterSummary.perDay.toFixed(2)}
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.16em', marginTop: '3px' }}>per day</span>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 }}>
                <span style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1 }}>{filterSummary.count}</span>
                <span style={{ fontSize: '10px', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.16em', marginTop: '3px' }}>events</span>
              </div>
            )}
          </div>

          {/* Last seen */}
          {filterActive && filterSummary.lastWhen && (
            <div style={{ fontSize: '12px', color: 'var(--text-light)' }}>Last: {filterSummary.lastWhen}</div>
          )}
        </section>
      )}

      <section className="mt-8">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {Object.entries(groupedByDate).map(([dateStr, dateGroups], dateIdx) => {
            const dateObj = parseISO(dateStr);
            const dateDisplay = isSameDay(dateObj, new Date()) ? "Today" : format(dateObj, "EEEE, MMMM do");

            // Calculate daily tally from RAW data so counts don't hide
            const dailyRawEvents = rawGroupedByDate[dateStr] || [];
            const pees = dailyRawEvents.filter(e => e.type === "Pee").length;
            const poops = dailyRawEvents.filter(e => e.type === "Poop").length;

            return (
              <div key={dateStr} style={dateIdx > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: '24px' } : {}}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: dateDisplay === 'Today' ? '19px' : '18px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {dateDisplay}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'stretch', gap: '0', fontSize: '13px', background: 'none', borderRadius: '20px', border: '1px solid var(--border-color)', boxShadow: '0 1px 2px rgba(0,0,0,0.03)', overflow: 'hidden' }}>
                    <button
                      onClick={() => toggleType("Pee")}
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', color: filterPee ? 'var(--bg-secondary)' : 'var(--accent-periwinkle)', background: filterPee ? 'var(--accent-periwinkle)' : 'none', border: 'none', cursor: 'pointer', padding: '6px 12px', fontWeight: filterPee ? 800 : 600, transition: 'all 0.2s' }}
                    >
                      <Droplets size={12} /> {pees}
                    </button>
                    <div style={{ width: '1px', background: 'var(--border-color)', margin: '4px 0' }}></div>
                    <button
                      onClick={() => toggleType("Poop")}
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', color: filterPoop ? 'var(--bg-secondary)' : 'var(--accent-rust)', background: filterPoop ? 'var(--accent-rust)' : 'none', border: 'none', cursor: 'pointer', padding: '6px 12px', fontWeight: filterPoop ? 800 : 600, transition: 'all 0.2s' }}
                    >
                      <Flame size={12} /> {poops}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {dateGroups.map((group, gIdx) => {
                    const groupTime = group[group.length - 1].timestamp?.toDate();
                    if (!groupTime) return null;

                    return (
                      <div key={gIdx} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{ width: '45px', flexShrink: 0, textAlign: 'right', paddingTop: '12px' }}>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{format(groupTime, "h:mm")}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-light)' }}>{format(groupTime, "a")}</div>
                        </div>

                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', borderLeft: '2px solid var(--border-color)', paddingLeft: '16px', position: 'relative' }}>
                          <div style={{ position: 'absolute', left: '-5px', top: '16px', width: '8px', height: '8px', borderRadius: '50%', background: 'var(--border-color)' }}></div>

                          {/* Side-by-Side Flex Container */}
                          {/* Horizontal Flex Container for Grouped Events */}
                          <div style={{ display: 'flex', flexDirection: 'row', gap: '8px', width: '100%', flexWrap: 'wrap' }}>
                            {[...group].reverse().map((ev, idx) => {
                              const details = [];
                              if (ev.location) details.push(ev.location);
                              if (ev.size) details.push(ev.size);

                              const mainTitle = ev.type === "Meal" ? (ev.mealType === "Treat" ? ev.treatType : ev.mealType) : ev.type;
                              const isMeal = ev.type === "Meal";

                              if (isMeal) {
                                const isGroupedMeals = group.length > 1;
                                const isNoteVisible = notesAlwaysExpanded || expandedNotes.has(ev.id!);
                                return (
                                  <div key={ev.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: isGroupedMeals ? 'auto' : '100%', flex: isGroupedMeals ? 1 : undefined }}>
                                    <div
                                      onClick={() => setEditingEvent(ev)}
                                      style={{
                                        width: 'fit-content',
                                        background: '#F8F9F5',
                                        border: '1px solid #EBECE4',
                                        padding: '6px 16px',
                                        borderRadius: '20px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '8px',
                                        cursor: 'pointer',
                                        margin: '4px 0',
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
                                        flex: isGroupedMeals ? 1 : undefined,
                                        alignSelf: isGroupedMeals ? 'stretch' : 'center',
                                      }}
                                    >
                                      <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-main)', textTransform: 'capitalize' }}>{mainTitle}</span>
                                      <div style={{ color: getEventColor(ev.type), display: 'flex', alignItems: 'center' }}>
                                        {getEventIcon(ev.type, ev.mealType, ev.treatType)}
                                      </div>
                                      {ev.mealType === 'Treat' && ev.treatQuantity && (
                                        <span style={{ fontSize: '11px', color: 'var(--text-light)', fontWeight: 600 }}>
                                          {ev.treatType?.toLowerCase() === 'water' ? `${ev.treatQuantity}oz` : ev.treatQuantity > 1 ? `×${ev.treatQuantity}` : null}
                                        </span>
                                      )}
                                      {ev.notes && !notesAlwaysExpanded && (
                                        <button
                                          onClick={(e) => { e.stopPropagation(); ev.id && toggleNote(ev.id); }}
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-color)', padding: '2px', display: 'flex', alignItems: 'center', marginLeft: '4px' }}
                                        >
                                          {isNoteVisible ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                        </button>
                                      )}
                                    </div>
                                    {ev.notes && isNoteVisible && (
                                      <div style={{ marginTop: '4px', textAlign: 'center', fontSize: '12px', color: 'var(--text-main)', fontStyle: 'italic', paddingBottom: '8px' }}>
                                        {ev.notes}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={ev.id}
                                  className="jerry-card"
                                  onClick={() => setEditingEvent(ev)}
                                  style={{
                                    flex: 1,
                                    minWidth: group.length > 1 ? '120px' : '100%',
                                    padding: '12px 16px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '8px',
                                    borderLeft: `4px solid ${getEventColor(ev.type)}`,
                                    background: 'white',
                                    cursor: 'pointer',
                                    position: 'relative'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
                                      <span style={{ fontWeight: 600, fontSize: '15px', textTransform: 'capitalize' }}>{mainTitle}</span>
                                      <div style={{ color: getEventColor(ev.type), display: 'flex', alignItems: 'center' }}>
                                        {getEventIcon(ev.type, ev.mealType, ev.treatType)}
                                      </div>
                                      {ev.notes && !notesAlwaysExpanded && (
                                        <button
                                          onClick={(e) => { e.stopPropagation(); ev.id && toggleNote(ev.id); }}
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-color)', padding: '2px', display: 'flex', alignItems: 'center', marginLeft: '2px' }}
                                        >
                                          {(notesAlwaysExpanded || expandedNotes.has(ev.id!)) ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {details.length > 0 && (
                                    <div style={{
                                      fontSize: '12px',
                                      color: 'var(--text-light)',
                                      lineHeight: 1.3,
                                      display: 'flex',
                                      flexDirection: (group.length === 1 || (group.length % 2 !== 0 && idx === group.length - 1)) ? 'row' : 'column',
                                      gap: (group.length === 1 || (group.length % 2 !== 0 && idx === group.length - 1)) ? '12px' : '4px'
                                    }}>
                                      {details.map((detail, dIdx) => {
                                        const isSize = detail === "large" || detail === "medium" || detail === "small";
                                        let dynamicStyle = {};
                                        if (isSize) {
                                          if (detail === "large") dynamicStyle = { fontWeight: 800, fontSize: '13px', color: 'var(--text-main)' };
                                          if (detail === "small") dynamicStyle = { fontSize: '9px', opacity: 0.8 };
                                        }
                                        return (
                                          <div key={dIdx} style={{ textTransform: 'capitalize', display: 'flex', alignItems: 'center', gap: '6px', ...dynamicStyle }}>
                                            <span style={{ opacity: 0.5, fontSize: '12px', fontWeight: 400 }}>•</span>
                                            <span style={{ transform: detail === 'small' ? 'translateY(1px)' : 'none' }}>{detail}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {ev.notes && (notesAlwaysExpanded || expandedNotes.has(ev.id!)) && (
                                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-color)', fontSize: '12px', color: 'var(--text-main)', fontStyle: 'italic' }}>
                                      {ev.notes}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {filterActive && filteredEvents.length === 0 && (
        <div style={{ marginTop: '24px', padding: '24px', textAlign: 'center', color: 'var(--text-light)', fontSize: '14px' }}>
          No events match this filter in the selected range.
        </div>
      )}

      {showFilterSheet && (
        <JerryLogFilterSheet
          filter={filter}
          setFilter={setFilter}
          rangeDays={filterRangeDays}
          setRangeDays={setFilterRangeDays}
          events={events}
          settings={settings}
          onClose={() => setShowFilterSheet(false)}
        />
      )}

      {/* Edit Modal */}
      {editingEvent && (
        <div className="modal-overlay" onClick={() => setEditingEvent(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between mb-6">
              <h2>Edit {editingEvent.type}</h2>
              <button onClick={() => setEditingEvent(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={24} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>Time</label>
                <input
                  type="datetime-local"
                  defaultValue={format(editingEvent.timestamp.toDate(), "yyyy-MM-dd'T'HH:mm")}
                  onChange={(e) => setEditingEvent({ ...editingEvent, timestamp: Timestamp.fromDate(new Date(e.target.value)) })}
                  style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none' }}
                />
              </div>

              {(editingEvent.type === "Pee" || editingEvent.type === "Poop") && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>Location</label>
                    <select
                      value={editingEvent.location || ""}
                      onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value as any })}
                      style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none' }}
                    >
                      <option value="">Select location...</option>
                      {settings?.locations.map(loc => (
                        <option key={loc} value={loc} style={{ textTransform: 'capitalize' }}>{loc}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '8px' }}>Size</label>
                    <div className="segmented-control">
                      <button 
                        type="button"
                        className={editingEvent.size === 'small' ? 'active' : ''} 
                        onClick={() => setEditingEvent({ ...editingEvent, size: editingEvent.size === 'small' ? undefined : 'small' })}
                      >
                        Small
                      </button>
                      <button 
                        type="button"
                        className={editingEvent.size === 'medium' ? 'active' : ''} 
                        onClick={() => setEditingEvent({ ...editingEvent, size: editingEvent.size === 'medium' ? undefined : 'medium' })}
                      >
                        Medium
                      </button>
                      <button 
                        type="button"
                        className={editingEvent.size === 'large' ? 'active' : ''} 
                        onClick={() => setEditingEvent({ ...editingEvent, size: editingEvent.size === 'large' ? undefined : 'large' })}
                      >
                        Large
                      </button>
                    </div>
                  </div>
                </>
              )}

              {editingEvent.type === "Meal" && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>Meal Type</label>
                    <select
                      value={editingEvent.mealType || "Treat"}
                      onChange={(e) => setEditingEvent({ ...editingEvent, mealType: e.target.value as any })}
                      style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none' }}
                    >
                      <option value="Breakfast">Breakfast</option>
                      <option value="Lunch">Lunch</option>
                      <option value="Dinner">Dinner</option>
                      <option value="Biscuit">Biscuit</option>
                      <option value="Treat">Treat</option>
                    </select>
                  </div>
                  {editingEvent.mealType === "Treat" && (
                    <>
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>Treat Type</label>
                        <select
                          value={editingEvent.treatType || ""}
                          onChange={(e) => setEditingEvent({ ...editingEvent, treatType: e.target.value.toLowerCase() as any })}
                          style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none' }}
                        >
                          <option value="">Select treat...</option>
                          {settings?.treats.map(treat => (
                            <option key={treat} value={treat.toLowerCase()} style={{ textTransform: 'capitalize' }}>{treat}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>
                          {editingEvent.treatType?.toLowerCase() === 'water' ? 'oz' : 'Quantity'} <span style={{ fontWeight: 400, opacity: 0.6 }}>(optional)</span>
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={editingEvent.treatQuantity ?? ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, treatQuantity: e.target.value ? parseInt(e.target.value) : undefined })}
                          placeholder={editingEvent.treatType?.toLowerCase() === 'water' ? 'e.g. 8' : 'e.g. 2'}
                          style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none' }}
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', display: 'block', marginBottom: '4px' }}>Notes</label>
                <textarea
                  value={editingEvent.notes || ""}
                  onChange={(e) => setEditingEvent({ ...editingEvent, notes: e.target.value })}
                  rows={3}
                  style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none', resize: 'none' }}
                />
              </div>

              <button
                className="btn btn-primary mt-4"
                onClick={async () => {
                  if (editingEvent.id) {
                    await updateJerryEvent(editingEvent.id, editingEvent);
                    setEditingEvent(null);
                  }
                }}
              >
                Save Changes
              </button>
              <button
                onClick={async () => {
                  if (editingEvent.id && confirm("Are you sure you want to delete this log?")) {
                    await deleteJerryEvent(editingEvent.id);
                    setEditingEvent(null);
                  }
                }}
                style={{ width: '100%', marginTop: '8px', padding: '12px', background: 'none', border: '1px solid #ef4444', color: '#ef4444', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}
              >
                Delete Log
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
