"use client";

import { X } from 'lucide-react';
import { PROJECT_ICONS, DEFAULT_PROJECT_COLOR } from '@/lib/projectIcons';

interface ProjectIconPickerProps {
  currentIcon: string;
  currentColor: string;
  onSelect: (iconName: string) => void;
  onClose: () => void;
}

export default function ProjectIconPicker({ currentIcon, currentColor, onSelect, onClose }: ProjectIconPickerProps) {
  const color = currentColor || DEFAULT_PROJECT_COLOR;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal-content"
        onClick={e => e.stopPropagation()}
        style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 0 }}
      >
        <div className="flex-between" style={{ marginBottom: '16px' }}>
          <h2 className="text-lg font-bold">Choose Icon</h2>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)' }}
          >
            <X size={24} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, paddingBottom: '8px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px' }}>
            {PROJECT_ICONS.map(({ name, icon: Icon, label }) => {
              const selected = currentIcon === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => { onSelect(name); onClose(); }}
                  title={label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '48px',
                    borderRadius: '10px',
                    border: '2px solid',
                    borderColor: selected ? color : 'var(--border-color)',
                    background: selected ? `${color}1A` : 'var(--bg-secondary)',
                    color: selected ? color : 'var(--text-light)',
                    cursor: 'pointer',
                    padding: '10px',
                  }}
                >
                  <Icon size={22} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
