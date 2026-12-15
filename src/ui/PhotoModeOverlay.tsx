import React from 'react';
import { Camera, Moon, Sun, Sunset, X } from 'lucide-react';
import { LightingMood } from '../store/types';

interface Props {
  roomName: string;
  mood: LightingMood;
  onSetMood: (mood: LightingMood) => void;
  onSnapPostcard: () => void;
  onExit: () => void;
}

export const PhotoModeOverlay: React.FC<Props> = ({
  roomName,
  mood,
  onSetMood,
  onSnapPostcard,
  onExit,
}) => {
  return (
    <div className="photo-hud" data-testid="photo-mode-overlay">
      <div className="photo-frame-corners" />

      <div className="photo-bar panel-glass">
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, padding: '0 8px' }}>
          📸 {roomName}
        </span>
        <button type="button" className="btn-icon" onClick={onExit} title="Exit Photo Mode">
          <X size={16} />
        </button>
      </div>

      <div className="photo-bar panel-glass">
        <button type="button" className={`mood-btn ${mood === 'morning' ? 'active' : ''}`} onClick={() => onSetMood('morning')}>
          <Sun size={15} />
          Day
        </button>
        <button type="button" className={`mood-btn ${mood === 'golden' ? 'active' : ''}`} onClick={() => onSetMood('golden')}>
          <Sunset size={15} />
          Golden
        </button>
        <button type="button" className={`mood-btn ${mood === 'night' ? 'active' : ''}`} onClick={() => onSetMood('night')}>
          <Moon size={15} />
          Night
        </button>
        <button type="button" className="btn-pill primary" onClick={onSnapPostcard}>
          <Camera size={15} />
          Save Postcard PNG
        </button>
      </div>
    </div>
  );
};
