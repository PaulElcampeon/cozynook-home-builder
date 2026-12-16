import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MUSIC_TRACKS, MusicTrack } from '../audio/cozyAudio';
import { FLOOR_PRESETS, TRIM_COLORS, WALL_COLORS, WALL_PATTERNS } from '../data/surfaces';
import { EXTERIOR_SETTINGS } from '../engine/exteriorBuilder';
import { ExteriorSetting, RoomDimensions, RoomSurfaces } from '../store/types';

interface Props {
  dimensions: RoomDimensions;
  surfaces: RoomSurfaces;
  setting: ExteriorSetting;
  musicTrack: MusicTrack;
  onChangeDimensions: (dims: Partial<RoomDimensions>) => void;
  onChangeSurfaces: (surf: Partial<RoomSurfaces>) => void;
  onChangeSetting: (setting: ExteriorSetting) => void;
  onSelectMusicTrack: (track: MusicTrack) => void;
  onClose: () => void;
}

export const RoomDrawer: React.FC<Props> = ({
  dimensions,
  surfaces,
  setting,
  musicTrack,
  onChangeDimensions,
  onChangeSurfaces,
  onChangeSetting,
  onSelectMusicTrack,
  onClose,
}) => {
  const [wallTarget, setWallTarget] = useState<'both' | 'north' | 'west'>('both');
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

  const applyWallPattern = (patternId: string) => {
    if (wallTarget === 'both') {
      onChangeSurfaces({ wallNorthId: patternId, wallWestId: patternId });
    } else if (wallTarget === 'north') {
      onChangeSurfaces({ wallNorthId: patternId });
    } else {
      onChangeSurfaces({ wallWestId: patternId });
    }
  };

  const applyWallColor = (hex: string) => {
    if (wallTarget === 'both') {
      onChangeSurfaces({ wallColorNorth: hex, wallColorWest: hex });
    } else if (wallTarget === 'north') {
      onChangeSurfaces({ wallColorNorth: hex });
    } else {
      onChangeSurfaces({ wallColorWest: hex });
    }
  };

  const activePattern = wallTarget === 'west' ? surfaces.wallWestId : surfaces.wallNorthId;
  const activeColor = wallTarget === 'west' ? surfaces.wallColorWest : surfaces.wallColorNorth;

  return (
    <aside className="drawer-panel panel-glass" data-testid="room-drawer">
      <div className="drawer-header">
        <h2 className="drawer-title">Room Size &amp; Paint</h2>
        <button type="button" className="btn-icon" onClick={onClose} title="Close">
          <X size={16} />
        </button>
      </div>

      {/* Outside World / Terrain Setting Dropdown */}
      <div className="setting-dropdown-wrap" ref={settingDropdownRef} data-testid="setting-picker">
        <div className="swatch-group-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Outside Setting</span>
          <span style={{ fontWeight: 700, opacity: 0.72, fontSize: 10 }}>
            {activeSettingIdx + 1} / {EXTERIOR_SETTINGS.length}
          </span>
        </div>
        <div className="setting-dropdown-row">
          <button
            type="button"
            className={`setting-select-trigger ${settingMenuOpen ? 'open' : ''}`}
            data-testid="setting-dropdown-trigger"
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
              data-testid="setting-prev"
              title="Previous terrain"
              aria-label="Previous terrain"
              onClick={() => stepSetting(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              className="setting-step-btn"
              data-testid="setting-next"
              title="Next terrain"
              aria-label="Next terrain"
              onClick={() => stepSetting(1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {settingMenuOpen && (
          <div className="setting-dropdown-menu" role="listbox" aria-label="Outside Setting" data-testid="setting-dropdown-menu">
            {EXTERIOR_SETTINGS.map((s) => {
              const selected = s.id === setting;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`setting-dropdown-option ${selected ? 'active' : ''}`}
                  data-testid={`setting-${s.id}`}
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

      {/* Room Dimensions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div className="swatch-group-label">Room Dimensions</div>
        <div className="slider-row">
          <div className="slider-label">
            <span>Width</span>
            <span>{dimensions.width.toFixed(1)} m</span>
          </div>
          <input
            type="range"
            min={4}
            max={10}
            step={0.2}
            value={dimensions.width}
            onChange={(e) => onChangeDimensions({ width: parseFloat(e.target.value) })}
          />
        </div>
        <div className="slider-row">
          <div className="slider-label">
            <span>Depth</span>
            <span>{dimensions.depth.toFixed(1)} m</span>
          </div>
          <input
            type="range"
            min={4}
            max={10}
            step={0.2}
            value={dimensions.depth}
            onChange={(e) => onChangeDimensions({ depth: parseFloat(e.target.value) })}
          />
        </div>
        <div className="slider-row">
          <div className="slider-label">
            <span>Wall Height</span>
            <span>{dimensions.height.toFixed(2)} m</span>
          </div>
          <input
            type="range"
            min={2.6}
            max={4.2}
            step={0.1}
            value={dimensions.height}
            onChange={(e) => onChangeDimensions({ height: parseFloat(e.target.value) })}
          />
        </div>
      </div>

      {/* Flooring */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
          <div className="swatch-group-label" style={{ marginBottom: 0 }}>
            Flooring
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label className="rgb-picker-pill" title="Custom RGB Floor Color" data-testid="rgb-picker-floor">
              <span className="rgb-mini-ring" />
              <span>Custom RGB</span>
              <input
                type="color"
                value={surfaces.floorColor || '#D6AC7B'}
                onChange={(e) => onChangeSurfaces({ floorColor: e.target.value })}
              />
            </label>
            {surfaces.floorColor && (
              <button
                type="button"
                className="pattern-btn"
                onClick={() => onChangeSurfaces({ floorColor: undefined })}
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <div className="floor-grid">
          {FLOOR_PRESETS.map((floor) => (
            <button
              key={floor.id}
              type="button"
              className={`surface-chip ${surfaces.floorId === floor.id ? 'active' : ''}`}
              onClick={() => onChangeSurfaces({ floorId: floor.id, floorColor: undefined })}
            >
              <span
                className="surface-swatch-mini"
                style={{
                  background: `linear-gradient(135deg, ${floor.previewColor} 50%, ${floor.accentColor} 50%)`,
                }}
              />
              <span>{floor.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Walls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="swatch-group-label" style={{ marginBottom: 0 }}>
            Walls
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['both', 'north', 'west'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`pattern-btn ${wallTarget === t ? 'active' : ''}`}
                onClick={() => setWallTarget(t)}
              >
                {t === 'both' ? 'Both' : t === 'north' ? 'Right' : 'Left'}
              </button>
            ))}
          </div>
        </div>

        <div className="pattern-row">
          {WALL_PATTERNS.map((pat) => (
            <button
              key={pat.id}
              type="button"
              className={`pattern-btn ${activePattern === pat.id ? 'active' : ''}`}
              onClick={() => applyWallPattern(pat.id)}
            >
              {pat.name}
            </button>
          ))}
        </div>

        <div className="swatch-row">
          {WALL_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className={`swatch-dot ${activeColor === c.hex ? 'selected' : ''}`}
              style={{ backgroundColor: c.hex }}
              title={c.name}
              onClick={() => applyWallColor(c.hex)}
            />
          ))}
          <label className="rgb-picker-dot" title="Custom RGB Wall Paint" data-testid="rgb-picker-wall">
            <input type="color" value={activeColor} onChange={(e) => applyWallColor(e.target.value)} />
          </label>
        </div>
      </div>

      {/* Baseboard & Trim */}
      <div>
        <div className="swatch-group-label">Baseboard &amp; Trim</div>
        <div className="swatch-row">
          {TRIM_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className={`swatch-dot ${surfaces.trimColor === c.hex ? 'selected' : ''}`}
              style={{ backgroundColor: c.hex }}
              title={c.name}
              onClick={() => onChangeSurfaces({ trimColor: c.hex })}
            />
          ))}
          <label className="rgb-picker-dot" title="Custom RGB Trim Color" data-testid="rgb-picker-trim">
            <input
              type="color"
              value={surfaces.trimColor}
              onChange={(e) => onChangeSurfaces({ trimColor: e.target.value })}
            />
          </label>
        </div>
      </div>

      {/* Cozy Background Music Picker (especially handy on mobile!) */}
      <div>
        <div className="swatch-group-label">Background Music</div>
        <div className="pattern-row">
          {MUSIC_TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pattern-btn ${musicTrack === t.id ? 'active' : ''}`}
              onClick={() => onSelectMusicTrack(t.id)}
            >
              {t.emoji} {t.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
