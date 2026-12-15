import React from 'react';
import { Heart, Sparkles, Users } from 'lucide-react';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';

interface Props {
  activePresetId: string;
  onSelectPreset: (preset: RoomPreset) => void;
  onStartPlay: () => void;
  onShowAbout: () => void;
  onShowRoadmap: () => void;
}

export const WelcomeOverlay: React.FC<Props> = ({
  activePresetId,
  onSelectPreset,
  onStartPlay,
  onShowAbout,
  onShowRoadmap,
}) => {
  return (
    <div className="welcome-layer" data-testid="welcome-overlay">
      <div className="welcome-card panel-glass">
        <div className="brand-badge">
          <Sparkles size={14} />
          100% FREE COZY 3D SANDBOX • NO TIMERS
        </div>

        <h1 className="welcome-title">
          Cozy<span>Nook</span>
        </h1>

        <p className="welcome-sub">
          Unwind &amp; design your dream isometric 3D room at your own pace—every sofa, rug, radiator, window, pet, and glowing fairy light is free.
        </p>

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
          <button type="button" className="about-link-btn" data-testid="about-us-btn" onClick={onShowAbout}>
            <Heart size={13} color="#e06b5c" fill="#e06b5c" />
            About Us
          </button>
          <button type="button" className="coop-pill" onClick={onShowRoadmap}>
            <Users size={12} />
            2P Co-op Roadmap
          </button>
        </div>
      </div>
    </div>
  );
};
