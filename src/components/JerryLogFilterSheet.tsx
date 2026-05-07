"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { JerryEvent, JerryEventType, AppSettings } from "@/lib/firestore";

export type AdvancedFilter = {
  types: JerryEventType[];
  mealTypes: string[];
  treatTypes: string[];
  locations: string[];
  sizes: string[];
};

export const EMPTY_FILTER: AdvancedFilter = {
  types: [],
  mealTypes: [],
  treatTypes: [],
  locations: [],
  sizes: [],
};

export const isFilterActive = (f: AdvancedFilter) =>
  f.types.length + f.mealTypes.length + f.treatTypes.length + f.locations.length + f.sizes.length > 0;

export const matchesFilter = (ev: JerryEvent, f: AdvancedFilter): boolean => {
  const hasMealSubs = f.mealTypes.length > 0 || f.treatTypes.length > 0;
  const hasBusinessSubs = f.locations.length > 0 || f.sizes.length > 0;
  const hasTypeFilter = f.types.length > 0;

  if (!hasTypeFilter && !hasMealSubs && !hasBusinessSubs) return true;

  // Each event type is checked independently — filters are a union of groups.
  if (ev.type === "Pee") {
    // Active if explicitly selected, or if business subs are set with no type filter
    if (!f.types.includes("Pee") && !(hasBusinessSubs && !hasTypeFilter)) return false;
    if (f.locations.length && !f.locations.includes(ev.location || "")) return false;
    if (f.sizes.length && !f.sizes.includes(ev.size || "")) return false;
    return true;
  }
  if (ev.type === "Poop") {
    if (!f.types.includes("Poop") && !(hasBusinessSubs && !hasTypeFilter)) return false;
    if (f.locations.length && !f.locations.includes(ev.location || "")) return false;
    if (f.sizes.length && !f.sizes.includes(ev.size || "")) return false;
    return true;
  }
  if (ev.type === "Meal") {
    const mealActive = f.types.includes("Meal") || hasMealSubs;
    if (!mealActive) return false;
    // No sub-filters → show all meals
    if (f.mealTypes.length === 0 && f.treatTypes.length === 0) return true;
    // Union: match if mealType is selected OR if a specific treat type is selected
    if (f.mealTypes.length > 0 && f.mealTypes.includes(ev.mealType || "")) return true;
    if (f.treatTypes.length > 0 && ev.mealType === "Treat" && f.treatTypes.includes((ev.treatType || "").toLowerCase())) return true;
    return false;
  }
  if (ev.type === "False Alarm") {
    return f.types.includes("False Alarm");
  }
  return false;
};

const RANGE_PRESETS: { label: string; days: number | null }[] = [
  { label: "Default", days: null },
  { label: "7d", days: 7 },
  { label: "30d", days: 30 },
  { label: "All", days: Infinity },
];

const TOP_TYPES: JerryEventType[] = ["Pee", "Poop", "Meal", "False Alarm"];
const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Biscuit", "Treat"];
const SIZES = ["small", "medium", "large"];

interface Props {
  filter: AdvancedFilter;
  setFilter: (f: AdvancedFilter) => void;
  rangeDays: number | null;
  setRangeDays: (d: number | null) => void;
  events: JerryEvent[];
  settings: AppSettings | null;
  onClose: () => void;
}

export default function JerryLogFilterSheet({
  filter,
  setFilter,
  rangeDays,
  setRangeDays,
  events,
  settings,
  onClose,
}: Props) {
  // Scroll lock
  useEffect(() => {
    const scrollY = window.scrollY;
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    return () => {
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.left = "";
      document.body.style.right = "";
      window.scrollTo(0, scrollY);
    };
  }, []);

  const toggle = <K extends keyof AdvancedFilter>(key: K, value: AdvancedFilter[K][number]) => {
    const arr = filter[key] as string[];
    const next = arr.includes(value as string)
      ? arr.filter((v) => v !== value)
      : [...arr, value as string];
    setFilter({ ...filter, [key]: next } as AdvancedFilter);
  };

  // Counts in current range
  const countByType = (t: JerryEventType) => events.filter((e) => e.type === t).length;
  const countByMealType = (mt: string) => events.filter((e) => e.type === "Meal" && e.mealType === mt).length;
  const countByTreat = (tt: string) =>
    events.filter((e) => e.type === "Meal" && e.mealType === "Treat" && (e.treatType || "").toLowerCase() === tt.toLowerCase()).length;
  const countByLocation = (loc: string) => events.filter((e) => e.location === loc).length;
  const countBySize = (sz: string) => events.filter((e) => e.size === sz).length;

  // Section visibility is data-driven (based on time range), NOT filter-driven —
  // selecting filters never makes sections appear/disappear.
  const hasMeals = events.some((e) => e.type === "Meal");
  const hasTreats = events.some((e) => e.type === "Meal" && e.mealType === "Treat");
  const hasBusiness = events.some((e) => e.type === "Pee" || e.type === "Poop");

  const treats = settings?.treats || [];
  const locations = settings?.locations || [];

  const Chip = ({
    active,
    label,
    count,
    onClick,
    color,
    disabled,
  }: {
    active: boolean;
    label: string;
    count?: number;
    onClick: () => void;
    color?: string;
    disabled?: boolean;
  }) => (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "8px 14px",
        borderRadius: "20px",
        border: `1px solid ${active ? (color || "var(--text-main)") : "var(--border-color)"}`,
        background: active ? (color || "var(--text-main)") : "transparent",
        color: active ? "var(--bg-secondary)" : "var(--text-main)",
        fontSize: "13px",
        fontWeight: active ? 700 : 500,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.35 : 1,
        textTransform: "capitalize",
        transition: "all 0.15s",
      }}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span style={{ fontSize: "11px", opacity: active ? 0.85 : 0.55, fontWeight: 600 }}>{count}</span>
      )}
    </button>
  );

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div style={{ marginBottom: "20px" }}>
      <div
        style={{
          fontSize: "11px",
          fontWeight: 700,
          color: "var(--text-light)",
          textTransform: "uppercase",
          letterSpacing: "0.18em",
          marginBottom: "10px",
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{children}</div>
    </div>
  );

  const typeColor = (t: JerryEventType) => {
    switch (t) {
      case "Pee":
        return "var(--accent-periwinkle)";
      case "Poop":
        return "var(--accent-rust)";
      case "Meal":
        return "var(--accent-olive)";
      case "False Alarm":
        return "#c5ac7c";
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="flex-between mb-4">
          <h2>Filter Events</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer" }}>
            <X size={24} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "10px", marginBottom: "24px" }}>
          <button
            onClick={() => { setFilter(EMPTY_FILTER); setRangeDays(null); }}
            style={{ flex: 1, padding: "12px", background: "none", border: "1px solid var(--border-color)", borderRadius: "8px", cursor: "pointer", fontWeight: 600, fontSize: "14px", color: "var(--text-main)" }}
          >
            Clear All
          </button>
          <button
            onClick={onClose}
            style={{ flex: 1, padding: "12px", background: "var(--accent-rust)", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: 600, fontSize: "14px", color: "white" }}
          >
            Done
          </button>
        </div>

        <Section title="Time Range">
          {RANGE_PRESETS.map((p) => (
            <Chip
              key={p.label}
              active={rangeDays === p.days}
              label={p.label}
              onClick={() => setRangeDays(p.days)}
            />
          ))}
        </Section>

        <Section title="Type">
          {TOP_TYPES.map((t) => {
            const c = countByType(t);
            const active = filter.types.includes(t);
            return (
              <Chip
                key={t}
                active={active}
                label={t}
                count={c}
                color={typeColor(t)}
                disabled={c === 0 && !active}
                onClick={() => toggle("types", t)}
              />
            );
          })}
        </Section>

        {hasMeals && (
          <Section title="Meal">
            {MEAL_TYPES.map((mt) => {
              const c = countByMealType(mt);
              // "Treat" chip is active when all available treats are selected
              const allTreatsSelected = treats.length > 0 && treats.every(t => filter.treatTypes.includes(t.toLowerCase()));
              const active = mt === "Treat" ? allTreatsSelected : filter.mealTypes.includes(mt);
              const handleClick = mt === "Treat"
                ? () => {
                    if (allTreatsSelected) {
                      setFilter({ ...filter, treatTypes: [] });
                    } else {
                      setFilter({ ...filter, treatTypes: treats.map(t => t.toLowerCase()) });
                    }
                  }
                : () => toggle("mealTypes", mt);
              return (
                <Chip
                  key={mt}
                  active={active}
                  label={mt}
                  count={c}
                  disabled={c === 0 && !active}
                  onClick={handleClick}
                />
              );
            })}
          </Section>
        )}

        {hasTreats && (
          <Section title="Treat">
            {treats.map((tt) => {
              const c = countByTreat(tt);
              const active = filter.treatTypes.includes(tt.toLowerCase());
              return (
                <Chip
                  key={tt}
                  active={active}
                  label={tt}
                  count={c}
                  disabled={c === 0 && !active}
                  onClick={() => toggle("treatTypes", tt.toLowerCase())}
                />
              );
            })}
          </Section>
        )}

        {hasBusiness && (
          <>
            <Section title="Location">
              {locations.map((loc) => {
                const c = countByLocation(loc);
                const active = filter.locations.includes(loc);
                return (
                  <Chip
                    key={loc}
                    active={active}
                    label={loc}
                    count={c}
                    disabled={c === 0 && !active}
                    onClick={() => toggle("locations", loc)}
                  />
                );
              })}
            </Section>

            <Section title="Size">
              {SIZES.map((sz) => {
                const c = countBySize(sz);
                const active = filter.sizes.includes(sz);
                return (
                  <Chip
                    key={sz}
                    active={active}
                    label={sz}
                    count={c}
                    disabled={c === 0 && !active}
                    onClick={() => toggle("sizes", sz)}
                  />
                );
              })}
            </Section>
          </>
        )}

      </div>
    </div>
  );
}
