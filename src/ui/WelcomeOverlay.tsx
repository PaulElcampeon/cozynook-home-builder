import React from 'react';
import { Sparkles, Users } from 'lucide-react';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';

interface Props {
  activePresetId: string;
  onSelectPreset: (preset: RoomPreset) => void;
  onStartPlay: () => void;
  onShowRoadmap: () => void;
}

export const WelcomeOverlay: React.FC<Props> = ({
  activePresetId,
  onSelectPreset,
  onStartPlay,
  onShowRoadmap,
}) => {
  return (
    <div className="welcome-layer" data-testid="welcome-overlay">
      <div className="welcome-card panel-glass">
        <div className="brand-badge">
          <Sparkles size={14} />
          100% FREE SANDBOX • NO SIGN-UP
        </div>

        <h1 className="welcome-title">
          Cozy<span>Nook</span>
        </h1>

        <p className="welcome-sub">
          Build &amp; decorate your dream isometric 3D room! Swap floors, carve real windows, stack
          mugs on tables, turn on glowing fairy lights, and pet the cozy cat.
        </p>

        <div className="welcome-perks">
          <span className="perk-chip">🪵 Custom Room Size</span>
          <span className="perk-chip">🎨 Paint Everything</span>
          <span className="perk-chip">📱 Mouse &amp; Touch</span>
          <span className="perk-chip">🌙 Day &amp; Night Glow</span>
        </div>

        <div className="preset-section-label">Pick a starter room (preview live!)</div>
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

        <button type="button" className="cta-play" data-testid="start-playing-btn" onClick={onStartPlay}>
          <Sparkles size={19} />
          Start Furnishing
        </button>

        <div className="welcome-footer-row">
          <span>Drag to move • Pinch/scroll to zoom</span>
          <button type="button" className="coop-pill" onClick={onShowRoadmap}>
            <Users size={12} />
            2P Co-op Roadmap
          </button>
        </div>
      </div>
    </div>
  );
};
