import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Heart, Sparkles } from 'lucide-react';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';
import { EXTERIOR_SETTINGS } from '../engine/exteriorBuilder';
import { ExteriorSetting } from '../store/types';

interface Props {
  activePresetId: string;
  setting: ExteriorSetting;
  resumeRoomName?: string | null;
  resumeRoomSettingLabel?: string | null;
  onResumeRoom?: () => void;
  onSelectPreset: (preset: RoomPreset) => void;
  onChangeSetting: (setting: ExteriorSetting) => void;
  onStartPlay: () => void;
  onShowAbout: () => void;
}

export const WelcomeOverlay: React.FC<Props> = ({
  activePresetId,
  setting,
  resumeRoomName,
  resumeRoomSettingLabel,
  onResumeRoom,
  onSelectPreset,
  onChangeSetting,
  onStartPlay,
  onShowAbout,
}) => {
  const isResuming = activePresetId === 'autosave' && Boolean(resumeRoomName);
  const [settingMenuOpen, setSettingMenuOpen] = useState(false);
  const settingDropdownRef = useRef<HTMLDivElement | null>(null);

  const activeSettingIdx = Math.max(
    0,
    EXTERIOR_SETTINGS.findIndex((s) => s.id === setting)
  );
  const activeSetting = EXTERIOR_SETTINGS[activeSettingIdx] ?? EXTERIOR_SETTINGS[0];

  const stepSetting = (delta: number) => {
    const nextIdx = (activeSettingIdx + delta + EXTERIOR_SETTINGS.length) % EXTERIOR_SETTINGS.length;
    onChangeSetting(EXTERIOR_SETTINGS[nextIdx].id);
  };

  useEffect(() => {
    if (!settingMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingDropdownRef.current && !settingDropdownRef.current.contains(e.target as Node)) {
        setSettingMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSettingMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [settingMenuOpen]);

  return (
    <div className="welcome-layer" data-testid="welcome-overlay">
      <div className="welcome-card panel-glass">
        <h1 className="welcome-title">
          Cozy<span>Nook</span>
        </h1>

        <p className="welcome-sub">
          Unwind &amp; design your dream isometric 3D room at your own pace—every sofa, rug, radiator, window, pet, and glowing fairy light is free.
        </p>

        {resumeRoomName && onResumeRoom && (
          <>
            <div className="preset-section-label">Your last room (autosaved)</div>
            <button
              type="button"
              className={`preset-btn preset-resume ${isResuming ? 'selected' : ''}`}
              data-testid="resume-autosave-btn"
              onClick={onResumeRoom}
            >
              <span className="preset-emoji">💾</span>
              <div>
                <div className="preset-title">Continue: {resumeRoomName}</div>
                <div className="preset-sub">
                  Pick up right where you left off{resumeRoomSettingLabel ? ` · ${resumeRoomSettingLabel}` : ''}
                </div>
              </div>
            </button>
          </>
        )}

        <div className="preset-section-label">
          {resumeRoomName ? 'Or pick a fresh starter room (preview live!)' : 'Pick a starter room (preview live!)'}
        </div>
        <div className="preset-grid">
          {ROOM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-btn ${activePresetId === preset.id ? 'selected' : ''}`}
              onClick={() => onSelectPreset(preset)}
            >
              <span className="preset-emoji">{preset.emoji}</span>
              <div>
                <div className="preset-title">{preset.title}</div>
                <div className="preset-sub">{preset.subtitle}</div>
              </div>
            </button>
          ))}
        </div>

        <div className="welcome-setting-block" ref={settingDropdownRef} data-testid="welcome-setting-picker">
          <div className="preset-section-label welcome-setting-header">
            <span>Outside Setting (preview live!)</span>
            <span className="welcome-setting-count">
              {activeSettingIdx + 1} / {EXTERIOR_SETTINGS.length}
            </span>
          </div>
          <div className="setting-dropdown-row">
            <button
              type="button"
              className={`setting-select-trigger ${settingMenuOpen ? 'open' : ''}`}
              data-testid="welcome-setting-trigger"
              aria-haspopup="listbox"
              aria-expanded={settingMenuOpen}
              onClick={() => setSettingMenuOpen((v) => !v)}
            >
              <span className="setting-select-emoji">{activeSetting.emoji}</span>
              <span className="setting-select-copy">
                <span className="setting-select-name">{activeSetting.label}</span>
                <span className="setting-select-vibe">{activeSetting.vibe}</span>
              </span>
              <ChevronDown size={15} className={`setting-select-chevron ${settingMenuOpen ? 'open' : ''}`} />
            </button>
            <div className="setting-step-group">
              <button
                type="button"
                className="setting-step-btn"
                data-testid="welcome-setting-prev"
                title="Previous outside setting"
                aria-label="Previous outside setting"
                onClick={() => stepSetting(-1)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="setting-step-btn"
                data-testid="welcome-setting-next"
                title="Next outside setting"
                aria-label="Next outside setting"
                onClick={() => stepSetting(1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {settingMenuOpen && (
            <div
              className="setting-dropdown-menu"
              role="listbox"
              aria-label="Outside Setting"
              data-testid="welcome-setting-menu"
            >
              {EXTERIOR_SETTINGS.map((s) => {
                const selected = s.id === setting;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`setting-dropdown-option ${selected ? 'active' : ''}`}
                    data-testid={`welcome-setting-${s.id}`}
                    onClick={() => {
                      onChangeSetting(s.id);
                      setSettingMenuOpen(false);
                    }}
                  >
                    <span className="setting-opt-emoji">{s.emoji}</span>
                    <span className="setting-opt-copy">
                      <span className="setting-opt-name">{s.label}</span>
                      <span className="setting-opt-vibe">{s.vibe}</span>
                    </span>
                    {selected && <Check size={15} className="setting-opt-check" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button type="button" className="cta-play" data-testid="start-playing-btn" onClick={onStartPlay}>
          <Sparkles size={19} />
          {isResuming ? 'Continue Designing' : 'Start Furnishing'}
        </button>

        <div className="welcome-footer-row">
          <button type="button" className="about-link-btn" data-testid="about-us-btn" onClick={onShowAbout}>
            <Heart size={13} color="#e06b5c" fill="#e06b5c" />
            About Us
          </button>
        </div>
      </div>
    </div>
  );
};
