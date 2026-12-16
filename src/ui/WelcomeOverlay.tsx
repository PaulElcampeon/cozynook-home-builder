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
    <div className="welcome-layer welcome-diorama" data-testid="welcome-overlay">
      {/* Top Bar: Brand Cluster Left + Outside World Dial Right */}
      <div className="welcome-top-row">
        <div className="welcome-brand-pill panel-glass">
          <div className="welcome-brand-copy">
            <h1 className="welcome-title">
              Cozy<span>Nook</span>
            </h1>
            <p className="welcome-tagline">Free 3D isometric room builder</p>
          </div>
          <button
            type="button"
            className="about-link-btn"
            data-testid="about-us-btn"
            onClick={onShowAbout}
          >
            <Heart size={13} color="#e06b5c" fill="#e06b5c" />
            <span>About</span>
          </button>
        </div>

        {/* Top-Right Outside World Dial */}
        <div className="welcome-world-dial" ref={settingDropdownRef} data-testid="welcome-setting-picker">
          <div className="world-dial-pill panel-glass">
            <button
              type="button"
              className="world-dial-arrow"
              data-testid="welcome-setting-prev"
              title="Previous outside setting"
              aria-label="Previous outside setting"
              onClick={() => stepSetting(-1)}
            >
              <ChevronLeft size={16} />
            </button>

            <button
              type="button"
              className={`world-dial-trigger ${settingMenuOpen ? 'open' : ''}`}
              data-testid="welcome-setting-trigger"
              aria-haspopup="listbox"
              aria-expanded={settingMenuOpen}
              onClick={() => setSettingMenuOpen((v) => !v)}
            >
              <span className="world-dial-emoji">{activeSetting.emoji}</span>
              <span className="world-dial-copy">
                <span className="world-dial-kicker">
                  Outside · {activeSettingIdx + 1}/{EXTERIOR_SETTINGS.length}
                </span>
                <span className="world-dial-name">
                  {activeSetting.label}
                  <ChevronDown size={14} className={`setting-select-chevron ${settingMenuOpen ? 'open' : ''}`} />
                </span>
              </span>
            </button>

            <button
              type="button"
              className="world-dial-arrow"
              data-testid="welcome-setting-next"
              title="Next outside setting"
              aria-label="Next outside setting"
              onClick={() => stepSetting(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {settingMenuOpen && (
            <div
              className="setting-dropdown-menu world-dial-popover panel-glass"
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
      </div>

      {/* Bottom Floating Diorama Dock */}
      <div className="welcome-dock-wrap">
        <div className="welcome-dock welcome-card panel-glass">
          <div className="preset-section-label dock-section-label">
            {resumeRoomName
              ? 'Continue your room or pick a starter room (preview live!)'
              : 'Pick a starter room (preview live!)'}
          </div>

          <div className="dock-main-row">
            <div className="dock-rooms-strip">
              {resumeRoomName && onResumeRoom && (
                <>
                  <button
                    type="button"
                    className={`dock-room-pill dock-resume-pill ${isResuming ? 'selected' : ''}`}
                    data-testid="resume-autosave-btn"
                    onClick={onResumeRoom}
                  >
                    <span className="dock-room-emoji">💾</span>
                    <span className="dock-room-copy">
                      <span className="dock-resume-kicker">Continue</span>
                      <span className="dock-room-name">
                        {resumeRoomName}
                        {resumeRoomSettingLabel ? ` · ${resumeRoomSettingLabel}` : ''}
                      </span>
                    </span>
                  </button>
                  <span className="dock-divider" aria-hidden="true" />
                </>
              )}

              {ROOM_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`dock-room-pill ${activePresetId === preset.id ? 'selected' : ''}`}
                  onClick={() => onSelectPreset(preset)}
                >
                  <span className="dock-room-emoji">{preset.emoji}</span>
                  <span className="dock-room-name">{preset.title}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="cta-play dock-cta"
              data-testid="start-playing-btn"
              onClick={onStartPlay}
            >
              <Sparkles size={18} />
              <span>{isResuming ? 'Continue Designing' : 'Start Furnishing'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
