import React from 'react';
import { Heart, Home, Sparkles, Star, Users } from 'lucide-react';
import { BUYER_PROFILES, BuyerProfile, SoldRecord } from '../data/buyers';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';

export type GameMode = 'design' | 'flip';

interface Props {
  mode: GameMode;
  activePresetId: string;
  activeBuyerId: string;
  soldRecords: Record<string, SoldRecord>;
  onSelectMode: (mode: GameMode) => void;
  onSelectPreset: (preset: RoomPreset) => void;
  onSelectBuyer: (buyer: BuyerProfile) => void;
  onStartPlay: () => void;
  onShowAbout: () => void;
  onShowRoadmap: () => void;
}

export const WelcomeOverlay: React.FC<Props> = ({
  mode,
  activePresetId,
  activeBuyerId,
  soldRecords,
  onSelectMode,
  onSelectPreset,
  onSelectBuyer,
  onStartPlay,
  onShowAbout,
  onShowRoadmap,
}) => {
  return (
    <div className="welcome-layer" data-testid="welcome-overlay">
      <div className="welcome-card panel-glass">
        <div className="brand-badge">
          <Sparkles size={14} />
          100% FREE COZY SANDBOX • NO TIMERS
        </div>

        <h1 className="welcome-title">
          Cozy<span>Nook</span>
        </h1>

        <p className="welcome-sub">
          {mode === 'design'
            ? 'Unwind & decorate your dream isometric 3D room at your own pace—every sofa, floor, window, and glowing fairy light is free.'
            : 'Tidy up cozy fixer-uppers and redecorate them to match charming prospective buyers’ tastes—zero timers, pure relaxing fun!'}
        </p>

        {/* Mode Switcher: Design Mode vs Flip & Sell Mode */}
        <div className="mode-tabs" role="tablist" aria-label="Game Mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'design'}
            className={`mode-tab ${mode === 'design' ? 'active' : ''}`}
            data-testid="mode-design-tab"
            onClick={() => onSelectMode('design')}
          >
            🎨 Design Mode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'flip'}
            className={`mode-tab ${mode === 'flip' ? 'active' : ''}`}
            data-testid="mode-flip-tab"
            onClick={() => onSelectMode('flip')}
          >
            🏡 Flip &amp; Sell Mode
          </button>
        </div>

        {mode === 'design' ? (
          <>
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
          </>
        ) : (
          <>
            <div className="preset-section-label">Choose a prospective buyer (fixer-upper preview!)</div>
            <div className="preset-grid">
              {BUYER_PROFILES.map((buyer) => {
                const sold = soldRecords[buyer.id];
                return (
                  <button
                    key={buyer.id}
                    type="button"
                    className={`preset-btn ${activeBuyerId === buyer.id ? 'selected' : ''}`}
                    data-testid={`buyer-card-${buyer.id}`}
                    onClick={() => onSelectBuyer(buyer)}
                  >
                    <span className="preset-emoji">{buyer.emoji}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="preset-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>{buyer.name}</span>
                        {sold && (
                          <span className="sold-mini-badge">
                            <Star size={10} fill="#e5a93c" color="#e5a93c" />
                            {sold.stars}
                          </span>
                        )}
                      </div>
                      <div className="preset-sub">{buyer.title}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <button type="button" className="cta-play" data-testid="start-playing-btn" onClick={onStartPlay}>
          {mode === 'design' ? <Sparkles size={19} /> : <Home size={19} />}
          {mode === 'design' ? 'Start Furnishing' : 'Renovate for This Buyer'}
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
