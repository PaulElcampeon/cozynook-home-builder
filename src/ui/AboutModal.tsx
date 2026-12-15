import React from 'react';
import { Heart, Home, Sparkles, Users, X } from 'lucide-react';

interface Props {
  onClose: () => void;
  onStartFlipMode: () => void;
}

export const AboutModal: React.FC<Props> = ({ onClose, onStartFlipMode }) => {
  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="about-modal">
      <div className="modal-card panel-glass" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Heart size={19} color="#e06b5c" fill="#e06b5c" />
            <h2 className="drawer-title">About CozyNook</h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 14, lineHeight: 1.55, color: 'var(--ink)' }}>
          <p style={{ margin: 0 }}>
            <strong>Why CozyNook exists:</strong> I created CozyNook because my wife loves designing
            houses and unwinding with slower-paced, cozy games—the kind where you can take a deep
            breath, move furniture around at your own pace, play with warm lighting, and simply enjoy
            making a space feel like home.
          </p>

          <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
            So many home-decorating apps lock every cute sofa, plant, or wallpaper behind coins,
            timers, or paywalls. CozyNook is different: <strong>every single item is 100% free</strong>,
            unlocked from the very first second, and works smoothly on phones, tablets, and desktops.
          </p>

          <div className="save-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="#4c9a98" /> Two Ways to Play
            </strong>
            <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
              <strong>🎨 Design Mode:</strong> Pure relaxing creative sandbox—resize the room, swap
              floors, paint walls, carve real windows, and decorate with zero rules.
              <br />
              <strong>🏡 Flip &amp; Sell Mode:</strong> A gentle, timer-free game mode where you tidy up
              fixer-uppers and decorate them to match charming buyers&apos; tastes!
            </span>
          </div>

          <div className="save-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={15} color="#c78b52" /> Coming Next: 2-Player Cozy Co-op
            </strong>
            <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
              On our roadmap: inviting your partner, family, or friends into the exact same 3D room to
              decorate together in real time.
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          <button
            type="button"
            className="btn-pill primary"
            style={{ flex: 1 }}
            onClick={() => {
              onClose();
              onStartFlipMode();
            }}
          >
            <Home size={15} />
            Try Flip &amp; Sell Mode
          </button>
          <button type="button" className="btn-pill" onClick={onClose}>
            Back to Room
          </button>
        </div>
      </div>
    </div>
  );
};
