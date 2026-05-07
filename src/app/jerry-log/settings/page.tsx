"use client";

import { useState, useEffect } from "react";
import { Save, Plus, X, Loader2, ArrowLeft } from "lucide-react";
import { getAppSettings, updateAppSettings, initializeDefaultSettings, AppSettings, DEFAULT_EMOJI_MAPPINGS } from "@/lib/firestore";
import Link from "next/link";

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notesAlwaysExpanded, setNotesAlwaysExpanded] = useState(false);
  const [daysLimit, setDaysLimit] = useState(5);
  const [businessThreshold, setBusinessThreshold] = useState(10);
  const [mealThreshold, setMealThreshold] = useState(15);

  useEffect(() => {
    const stored = localStorage.getItem("jerry_notes_expanded");
    if (stored === "true") setNotesAlwaysExpanded(true);
    setDaysLimit(parseInt(localStorage.getItem("jerry_days_limit") || "5") || 5);
    setBusinessThreshold(parseInt(localStorage.getItem("jerry_business_threshold") || "10") || 10);
    setMealThreshold(parseInt(localStorage.getItem("jerry_meal_threshold") || "15") || 15);
  }, []);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        let fetched = await getAppSettings();
        if (!fetched) {
          await initializeDefaultSettings();
          fetched = await getAppSettings();
        }
        if (fetched) {
          setSettings(fetched);
          setSettingsId((fetched as any).id);
        }
      } catch (e) {
        console.error("Failed to load settings", e);
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, []);

  const handleSave = async () => {
    if (!settings || !settingsId) return;
    setSaving(true);
    await updateAppSettings(settingsId, settings);
    setSaving(false);
  };

  const handleArrayChange = (field: "locations" | "treats", index: number, value: string) => {
    if (!settings) return;
    const newArray = [...settings[field]];
    newArray[index] = value;
    setSettings({ ...settings, [field]: newArray });
  };

  const removeArrayItem = (field: "locations" | "treats", index: number) => {
    if (!settings) return;
    const newArray = [...settings[field]];
    newArray.splice(index, 1);
    setSettings({ ...settings, [field]: newArray });
  };

  const addArrayItem = (field: "locations" | "treats") => {
    if (!settings) return;
    setSettings({ ...settings, [field]: [...settings[field], ""] });
  };

  if (loading) {
    return <div className="container flex-center py-20"><Loader2 className="animate-spin text-muted" /></div>;
  }

  if (!settings) return null;

  return (
    <main className="container pb-20">
      <Link href="/jerry-log" className="text-muted text-sm mb-4 inline-flex items-center gap-1 hover:text-[var(--text-main)]" style={{textDecoration: 'none'}}>
        <ArrowLeft size={16} /> Back to Jerry Log
      </Link>
      <header className="mb-8 flex-between">
        <div>
          <h1 className="mb-1">Settings</h1>
          <p className="text-muted text-sm">Configure app logic and dropdowns.</p>
        </div>
        <button 
          onClick={handleSave} 
          disabled={saving}
          className="btn btn-primary"
          style={{width: 'auto', padding: '8px 16px'}}
        >
          {saving ? "Saving..." : <><Save size={16} /> Save</>}
        </button>
      </header>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4 text-main">Jerry Log Locations</h2>
        <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {settings.locations.map((loc, idx) => (
            <div key={idx} className="flex-between gap-2">
              <input 
                type="text" 
                value={loc} 
                onChange={(e) => handleArrayChange("locations", idx, e.target.value)}
                className="w-full"
                style={{padding: '8px', border: '1px solid var(--border-color)', borderRadius: '6px', outline: 'none'}}
              />
              <button onClick={() => removeArrayItem("locations", idx)} className="text-muted"><X size={20}/></button>
            </div>
          ))}
          <button onClick={() => addArrayItem("locations")} className="text-sm text-muted flex-center gap-1 mt-2 p-2" style={{border: '1px dashed var(--border-color)', borderRadius: '6px'}}>
            <Plus size={16} /> Add Location
          </button>
        </div>
      </div>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-1 text-main">Jerry Log Treats</h2>
        <p className="text-xs text-muted mb-4">Tap the emoji box to pick an icon for the log.</p>
        <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {settings.treats.map((treat, idx) => {
            const key = treat.toLowerCase();
            const emoji = settings.emojiMappings?.[key] ?? DEFAULT_EMOJI_MAPPINGS[key] ?? "";
            return (
              <div key={idx} className="flex-between gap-2">
                <input
                  type="text"
                  value={treat}
                  onChange={(e) => handleArrayChange("treats", idx, e.target.value)}
                  style={{flex: 1, padding: '8px', border: '1px solid var(--border-color)', borderRadius: '6px', outline: 'none'}}
                />
                <input
                  type="text"
                  value={emoji}
                  onChange={(e) => {
                    const val = [...e.target.value].slice(-1).join("");
                    setSettings({...settings, emojiMappings: {...(settings.emojiMappings ?? DEFAULT_EMOJI_MAPPINGS), [key]: val}});
                  }}
                  style={{width: '44px', textAlign: 'center', fontSize: '20px', padding: '4px', border: '1px solid var(--border-color)', borderRadius: '6px', outline: 'none', flexShrink: 0}}
                />
                <button onClick={() => removeArrayItem("treats", idx)} className="text-muted"><X size={20}/></button>
              </div>
            );
          })}
          <button onClick={() => addArrayItem("treats")} className="text-sm text-muted flex-center gap-1 mt-2 p-2" style={{border: '1px dashed var(--border-color)', borderRadius: '6px'}}>
            <Plus size={16} /> Add Treat
          </button>
        </div>
      </div>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-1 text-main">Meal Emojis</h2>
        <p className="text-xs text-muted mb-4">Emoji shown next to each meal type in the log.</p>
        <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {(["Breakfast", "Lunch", "Dinner", "Biscuit"] as const).map((mealType) => {
            const key = mealType.toLowerCase();
            const emoji = settings.emojiMappings?.[key] ?? DEFAULT_EMOJI_MAPPINGS[key] ?? "";
            return (
              <div key={key} className="flex-between gap-2">
                <span style={{flex: 1, padding: '8px', fontSize: '14px', fontWeight: 500}}>{mealType}</span>
                <input
                  type="text"
                  value={emoji}
                  onChange={(e) => {
                    const val = [...e.target.value].slice(-1).join("");
                    setSettings({...settings, emojiMappings: {...(settings.emojiMappings ?? DEFAULT_EMOJI_MAPPINGS), [key]: val}});
                  }}
                  style={{width: '44px', textAlign: 'center', fontSize: '20px', padding: '4px', border: '1px solid var(--border-color)', borderRadius: '6px', outline: 'none', flexShrink: 0}}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4 text-main">Meal Time Windows (24hr decimal)</h2>
        <p className="text-xs text-muted mb-4">Example: 7.5 = 7:30 AM, 13.0 = 1:00 PM</p>

        {['breakfast', 'lunch', 'dinner', 'biscuit'].map(meal => (
          <div key={meal} className="mb-4">
            <label className="text-sm font-semibold capitalize mb-2 block">{meal}</label>
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ flex: 1 }}>
                <span className="text-xs text-muted">Start</span>
                <input
                  type="number" step="0.5"
                  value={(settings.mealWindows as any)[`${meal}Start`] ?? ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? "" : parseFloat(e.target.value);
                    setSettings({...settings, mealWindows: {...settings.mealWindows, [`${meal}Start`]: val as any}});
                  }}
                  className="input-field"
                />
              </div>
              <div style={{ flex: 1 }}>
                <span className="text-xs text-muted">End</span>
                <input
                  type="number" step="0.5"
                  value={(settings.mealWindows as any)[`${meal}End`] ?? ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? "" : parseFloat(e.target.value);
                    setSettings({...settings, mealWindows: {...settings.mealWindows, [`${meal}End`]: val as any}});
                  }}
                  className="input-field"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card mb-6" style={{borderStyle: 'dashed'}}>
        <h2 className="text-lg font-semibold mb-1 text-main">Personal Preferences</h2>
        <p className="text-xs text-muted mb-4">Stored on this device only — each person can set their own preference.</p>

        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '20px'}}>
          <div>
            <label className="text-sm font-semibold block">Always show notes</label>
            <p className="text-xs text-muted mt-1">Notes will be visible on all tiles without needing to expand them.</p>
          </div>
          <label style={{position: 'relative', display: 'inline-block', width: '44px', height: '24px', flexShrink: 0}}>
            <input
              type="checkbox"
              checked={notesAlwaysExpanded}
              onChange={(e) => {
                setNotesAlwaysExpanded(e.target.checked);
                localStorage.setItem("jerry_notes_expanded", e.target.checked ? "true" : "false");
              }}
              style={{opacity: 0, width: 0, height: 0}}
            />
            <span style={{
              position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
              background: notesAlwaysExpanded ? 'var(--accent-color)' : 'var(--border-color)',
              borderRadius: '24px', transition: 'background 0.2s'
            }}>
              <span style={{
                position: 'absolute', content: '""', height: '18px', width: '18px',
                left: notesAlwaysExpanded ? '23px' : '3px', bottom: '3px',
                background: 'white', borderRadius: '50%', transition: 'left 0.2s',
                boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
              }} />
            </span>
          </label>
        </div>

        <div style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
          <div>
            <label className="text-sm font-semibold mb-2 block">Timeline Days Limit</label>
            <input
              type="number" min="1"
              value={daysLimit}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setDaysLimit("" as any);
                  return;
                }
                const val = parseInt(raw);
                if (!isNaN(val)) {
                  setDaysLimit(val);
                  localStorage.setItem("jerry_days_limit", String(val));
                }
              }}
              className="input-field"
            />
            <p className="text-xs text-muted mt-1">Number of past days to show in the Jerry Log.</p>
          </div>
          <div>
            <label className="text-sm font-semibold mb-2 block">Pee/Poop Grouping Threshold (min)</label>
            <input
              type="number" min="0"
              value={businessThreshold}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setBusinessThreshold("" as any);
                  return;
                }
                const val = parseInt(raw);
                if (!isNaN(val)) {
                  setBusinessThreshold(val);
                  localStorage.setItem("jerry_business_threshold", String(val));
                }
              }}
              className="input-field"
            />
            <p className="text-xs text-muted mt-1">How close in time (min) pees/poops group on the same line.</p>
          </div>
          <div>
            <label className="text-sm font-semibold mb-2 block">Meal Grouping Threshold (min)</label>
            <input
              type="number" min="0"
              value={mealThreshold}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setMealThreshold("" as any);
                  return;
                }
                const val = parseInt(raw);
                if (!isNaN(val)) {
                  setMealThreshold(val);
                  localStorage.setItem("jerry_meal_threshold", String(val));
                }
              }}
              className="input-field"
            />
            <p className="text-xs text-muted mt-1">How close in time (min) meals group on the same line.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
