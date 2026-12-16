import React, { useState } from 'react';
import {
  Camera,
  CloudRain,
  Heart,
  Home,
  LocateFixed,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Sun,
  Sunset,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { MUSIC_TRACKS, MusicTrack } from '../audio/cozyAudio';
import { LightingMood } from '../store/types';

interface Props {
  mood: LightingMood;
  rain: boolean;
  canUndo: boolean;
  canRedo: boolean;
  roomDrawerOpen: boolean;
  closeUp: boolean;
  isFullscreen: boolean;
  muted: boolean;
  musicTrack: MusicTrack;
  onOpenWelcome: () => void;
  onToggleRoomDrawer: () => void;
  onSetMood: (mood: LightingMood) => void;
  onToggleRain: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCamRotate: (dir: -1 | 1) => void;
  onToggleCloseUp: () => void;
  onResetCam: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onSelectMusicTrack: (track: MusicTrack) => void;
  onEnterPhotoMode: () => void;
  onOpenSaveShare: () => void;
  onOpenAbout: () => void;
}

export const TopBar: React.FC<Props> = ({
  mood,
  rain,
  canUndo,
  canRedo,
  roomDrawerOpen,
  closeUp,
  isFullscreen,
  muted,
  musicTrack,
  onOpenWelcome,
  onToggleRoomDrawer,
  onSetMood,
  onToggleRain,
  onUndo,
  onRedo,
  onCamRotate,
  onToggleCloseUp,
  onResetCam,
  onToggleFullscreen,
  onToggleMute,
  onSelectMusicTrack,
  onEnterPhotoMode,
  onOpenSaveShare,
  onOpenAbout,
}) => {
  const [musicMenuOpen, setMusicMenuOpen] = useState(false);
  return (
    <header className="top-bar" data-testid="top-bar">
      {/* Left: Brand & Room Size / Surfaces */}
      <div className="top-group panel-glass">
        <button type="button" className="logo-btn" onClick={onOpenWelcome} title="Templates & Home">
          <span className="logo-dot" />
          <span className="hide-mobile">CozyNook</span>
          <Home size={15} className="hide-tablet" style={{ display: 'none' }} />
        </button>

        <button
          type="button"
          className={`btn-pill ${roomDrawerOpen ? 'active' : ''}`}
          data-testid="room-drawer-btn"
          onClick={onToggleRoomDrawer}
          title="Room Size, Floor & Wall Paint"
        >
          <Ruler size={15} />
          <span>
            Room<span className="hide-mobile"> &amp; Paint</span>
          </span>
        </button>
      </div>

      {/* Center: Lighting Mood Switcher */}
      <div className="top-group panel-glass mood-pills" role="group" aria-label="Lighting Mood">
        <button
          type="button"
          className={`mood-btn ${mood === 'morning' ? 'active' : ''}`}
          data-testid="mood-morning"
          onClick={() => onSetMood('morning')}
          title="Morning Daylight"
        >
          <Sun size={15} />
          <span className="hide-mobile">Day</span>
        </button>
        <button
          type="button"
          className={`mood-btn ${mood === 'golden' ? 'active' : ''}`}
          data-testid="mood-golden"
          onClick={() => onSetMood('golden')}
          title="Golden Hour Sunset"
        >
          <Sunset size={15} />
          <span className="hide-mobile">Golden</span>
        </button>
        <button
          type="button"
          className={`mood-btn ${mood === 'night' ? 'active' : ''}`}
          data-testid="mood-night"
          onClick={() => onSetMood('night')}
          title="Cozy Night Glow"
        >
          <Moon size={15} />
          <span className="hide-mobile">Night</span>
        </button>
        <span className="mood-divider" aria-hidden="true" />
        <button
          type="button"
          className={`mood-btn ${rain ? 'rain-active' : ''}`}
          data-testid="rain-toggle-btn"
          onClick={onToggleRain}
          title={rain ? 'Turn Off Cozy Rain' : 'Turn On Cozy Rain'}
          aria-pressed={rain}
        >
          <CloudRain size={15} />
          <span className="hide-tablet">Rain</span>
        </button>
      </div>

      {/* Right: Undo/Redo, Camera, Audio, Photo, Save */}
      <div className="top-group panel-glass">
        <button type="button" className="btn-icon" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
          <Undo2 size={16} />
        </button>
        <button type="button" className="btn-icon hide-mobile" onClick={onRedo} disabled={!canRedo} title="Redo">
          <Redo2 size={16} />
        </button>

        <button type="button" className="btn-icon hide-tablet" onClick={() => onCamRotate(-1)} title="Orbit Left">
          <RotateCcw size={16} />
        </button>
        <button type="button" className="btn-icon hide-tablet" onClick={() => onCamRotate(1)} title="Orbit Right">
          <RotateCw size={16} />
        </button>
        <button
          type="button"
          className={`btn-icon hide-mobile ${closeUp ? 'active' : ''}`}
          onClick={onToggleCloseUp}
          title="Close-Up Inspect Mode"
        >
          <ZoomIn size={16} />
        </button>
        <button type="button" className="btn-icon" data-testid="reset-cam-btn" onClick={onResetCam} title="Reset Camera View">
          <LocateFixed size={15} />
        </button>

        <div className="music-menu-wrap hide-mobile">
          <button
            type="button"
            className={`btn-icon ${musicTrack !== 'off' && !muted ? 'active' : ''}`}
            data-testid="music-menu-btn"
            onClick={() => setMusicMenuOpen((o) => !o)}
            title="Background Music (3 Cozy Tracks)"
          >
            <Music size={15} />
          </button>
          {musicMenuOpen && (
            <div className="music-popover panel-glass" data-testid="music-popover">
              <div className="swatch-group-label" style={{ padding: '2px 6px 4px' }}>Background Music</div>
              {MUSIC_TRACKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`music-option ${musicTrack === t.id ? 'active' : ''}`}
                  data-testid={`music-track-${t.id}`}
                  onClick={() => {
                    onSelectMusicTrack(t.id);
                    setMusicMenuOpen(false);
                  }}
                >
                  <span>{t.emoji}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="btn-icon hide-mobile" onClick={onToggleMute} title={muted ? 'Unmute Sound' : 'Mute Sound'}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>

        <button type="button" className="btn-icon hide-tablet" onClick={onOpenAbout} title="About CozyNook">
          <Heart size={15} color="#e06b5c" />
        </button>
        <button type="button" className="btn-icon" data-testid="photo-mode-btn" onClick={onEnterPhotoMode} title="Photo Mode Postcard">
          <Camera size={16} />
        </button>
        <button
          type="button"
          className={`btn-icon ${isFullscreen ? 'active' : ''}`}
          data-testid="fullscreen-btn"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          aria-pressed={isFullscreen}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button type="button" className="btn-icon" data-testid="save-share-btn" onClick={onOpenSaveShare} title="Save & Share Room">
          <Save size={16} />
        </button>
      </div>
    </header>
  );
};
