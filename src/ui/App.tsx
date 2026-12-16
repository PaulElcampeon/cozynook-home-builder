import React, { useEffect, useRef, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { cozyAudio, MUSIC_TRACKS, MusicTrack } from '../audio/cozyAudio';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';
import { SceneEngine } from '../engine/sceneEngine';
import { roomStore } from '../store/roomStore';
import { CategoryId, ExteriorSetting, LightingMood, RoomDimensions, RoomState, RoomSurfaces } from '../store/types';
import { AboutModal } from './AboutModal';
import { CatalogTabId, CatalogTray } from './CatalogTray';
import { FloatingItemBar } from './FloatingItemBar';
import { ItemInspector } from './ItemInspector';
import { PhotoModeOverlay } from './PhotoModeOverlay';
import { RoomDrawer } from './RoomDrawer';
import { SaveShareModal } from './SaveShareModal';
import { TopBar } from './TopBar';
import { WelcomeOverlay } from './WelcomeOverlay';

const HINT_SEEN_KEY = 'cozynook_controls_hint_seen_v1';

const SETTING_LABELS: Record<ExteriorSetting, string> = {
  garden: '🏡 Garden',
  forest: '🌲 Forest',
  street: '🏙️ Busy Street',
  snow: '🏔️ Snowy Peaks',
  penthouse: '🌆 Penthouse',
  beach: '🏖️ Tropical Beach',
  zen: '🌸 Sakura Zen',
  autumn: '🍂 Autumn Park',
  desert: '🏜️ Desert Oasis',
  sky_island: '☁️ Sky Island',
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const resumeSnapshotRef = useRef<RoomState | null>(
    roomStore.loadedFromAutosave ? JSON.parse(JSON.stringify(roomStore.getState())) : null
  );
  const welcomeCustomSettingRef = useRef(false);

  const [roomState, setRoomState] = useState<RoomState>(() => roomStore.getState());
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [selectionAnchor, setSelectionAnchor] = useState<{ x: number; y: number } | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !window.location.hash.startsWith('#room='));
  const [activePresetId, setActivePresetId] = useState<string>(() =>
    roomStore.loadedFromAutosave ? 'autosave' : 'cozy_living'
  );
  const [catalogCategory, setCatalogCategory] = useState<CatalogTabId>('seating');
  const [catalogCollapsed, setCatalogCollapsed] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [photoMode, setPhotoMode] = useState(false);
  const [modalTab, setModalTab] = useState<'save' | 'roadmap' | null>(null);
  const [closeUp, setCloseUp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [immersiveFallback, setImmersiveFallback] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicTrack, setMusicTrack] = useState<MusicTrack>('off');
  const [toast, setToast] = useState<string | null>(null);
  const [showControlsTip, setShowControlsTip] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(HINT_SEEN_KEY);
    } catch {
      return true;
    }
  });

  const dismissControlsTip = () => {
    setShowControlsTip(false);
    try {
      localStorage.setItem(HINT_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout((showToast as unknown as { t?: number }).t);
    (showToast as unknown as { t?: number }).t = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const unsub = roomStore.subscribe((next) => setRoomState(next));
    return unsub;
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const engine = new SceneEngine(host, {
      onSelect: (uid) => {
        setSelectedUid(uid);
        if (uid) {
          // On desktop, show side inspector immediately; on mobile portrait, show the compact floating bar first!
          setInspectorOpen(window.innerWidth >= 720);
        } else {
          setInspectorOpen(false);
        }
      },
      onStatusHint: (msg) => showToast(msg),
      onSelectionAnchor: (pos) => setSelectionAnchor(pos),
      onFirstInteraction: () => dismissControlsTip(),
    });
    engine.setWelcomeIdle(showWelcome);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const syncFs = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    if (!immersiveFallback) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImmersiveFallback(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [immersiveFallback]);

  const handleToggleFullscreen = async () => {
    cozyAudio.playTick();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } catch {
        // ignore
      }
      setImmersiveFallback(false);
      return;
    }

    if (immersiveFallback) {
      setImmersiveFallback(false);
      return;
    }

    try {
      if (rootEl.requestFullscreen) {
        await rootEl.requestFullscreen();
        return;
      }
      if (rootEl.webkitRequestFullscreen) {
        await rootEl.webkitRequestFullscreen();
        return;
      }
    } catch {
      // iOS Safari or blocked fullscreen -> fall back cleanly to 1-tap Immersive View!
    }
    setRoomDrawerOpen(false);
    setImmersiveFallback(true);
    showToast('Fullscreen view — tap Exit anytime');
  };

  useEffect(() => {
    engineRef.current?.setWelcomeIdle(showWelcome);
  }, [showWelcome]);

  const selectedItem = selectedUid ? roomState.items.find((i) => i.uid === selectedUid) ?? null : null;

  const handleResumeRoom = () => {
    const snap = resumeSnapshotRef.current;
    if (!snap) return;
    welcomeCustomSettingRef.current = false;
    setActivePresetId('autosave');
    roomStore.dispatch({ type: 'LOAD_STATE', state: snap });
    cozyAudio.playChime();
  };

  const handleSelectPreset = (preset: RoomPreset) => {
    setActivePresetId(preset.id);
    const nextSetting = welcomeCustomSettingRef.current
      ? roomState.setting || 'garden'
      : preset.state.setting ?? 'garden';
    roomStore.dispatch({ type: 'LOAD_STATE', state: { ...preset.state, setting: nextSetting } });
    cozyAudio.playChime();
  };

  const handleWelcomeChangeSetting = (setting: ExteriorSetting) => {
    welcomeCustomSettingRef.current = true;
    roomStore.dispatch({ type: 'SET_SETTING', setting });
    cozyAudio.playChime();
  };

  const handleStartPlay = () => {
    cozyAudio.playPop(1.1);
    setShowWelcome(false);
    showToast('Tap any item to drag, rotate, or customize!');
  };

  const handleSetMood = (mood: LightingMood) => {
    roomStore.dispatch({ type: 'SET_MOOD', mood });
    cozyAudio.playChime();
  };

  const handleToggleRain = () => {
    const nextRain = !roomState.rain;
    roomStore.dispatch({ type: 'SET_RAIN', rain: nextRain });
    cozyAudio.playSwitch(nextRain);
    showToast(nextRain ? 'Cozy Rain on 🌧️ Listen to the window!' : 'Skies cleared ☀️');
  };

  const handleSelectMusicTrack = (track: MusicTrack) => {
    const next = cozyAudio.setMusicTrack(track);
    setMusicTrack(next);
    if (muted && next !== 'off') {
      setMuted(cozyAudio.toggleMute());
    }
    const meta = MUSIC_TRACKS.find((t) => t.id === next);
    showToast(next === 'off' ? 'Background music off 🔇' : `Now playing: ${meta?.emoji} ${meta?.label}`);
  };

  const handleChangeDimensions = (dimensions: Partial<RoomDimensions>) => {
    roomStore.dispatch({ type: 'SET_DIMENSIONS', dimensions }, false);
  };

  const handleChangeSurfaces = (surfaces: Partial<RoomSurfaces>) => {
    roomStore.dispatch({ type: 'SET_SURFACES', surfaces });
    cozyAudio.playChime();
  };

  const handleChangeSetting = (setting: ExteriorSetting) => {
    roomStore.dispatch({ type: 'SET_SETTING', setting });
    cozyAudio.playChime();
  };

  const handleSnapPostcard = () => {
    const dataUrl = engineRef.current?.capturePostcard();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${(roomState.name || 'cozynook').toLowerCase().replace(/\s+/g, '-')}-postcard.png`;
    a.click();
    showToast('Postcard saved! 📸');
  };

  const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  return (
    <main className="app-root">
      {/* Live 3D Three.js Canvas */}
      <div ref={canvasHostRef} className="canvas-host" data-testid="three-canvas-host" />

      {/* Welcome Landing Overlay (over live breathing 3D diorama!) */}
      {showWelcome && (
        <WelcomeOverlay
          activePresetId={activePresetId}
          setting={roomState.setting || 'garden'}
          resumeRoomName={resumeSnapshotRef.current?.name ?? null}
          resumeRoomSettingLabel={
            resumeSnapshotRef.current
              ? SETTING_LABELS[resumeSnapshotRef.current.setting || 'garden']
              : null
          }
          onResumeRoom={handleResumeRoom}
          onSelectPreset={handleSelectPreset}
          onChangeSetting={handleWelcomeChangeSetting}
          onStartPlay={handleStartPlay}
          onShowAbout={() => setShowAbout(true)}
        />
      )}

      {/* Play Mode HUD */}
      {!showWelcome && !photoMode && !immersiveFallback && (
        <>
          <TopBar
            mood={roomState.mood}
            rain={Boolean(roomState.rain)}
            canUndo={roomStore.canUndo()}
            canRedo={roomStore.canRedo()}
            roomDrawerOpen={roomDrawerOpen}
            closeUp={closeUp}
            isFullscreen={isFullscreen || immersiveFallback}
            muted={muted}
            musicTrack={musicTrack}
            onOpenWelcome={() => {
              resumeSnapshotRef.current = JSON.parse(JSON.stringify(roomStore.getState()));
              welcomeCustomSettingRef.current = false;
              setActivePresetId('autosave');
              setShowWelcome(true);
            }}
            onToggleRoomDrawer={() => {
              cozyAudio.playTick();
              setRoomDrawerOpen((o) => !o);
            }}
            onSetMood={handleSetMood}
            onToggleRain={handleToggleRain}
            onUndo={() => {
              if (roomStore.undo()) cozyAudio.playTick(0.92);
            }}
            onRedo={() => {
              if (roomStore.redo()) cozyAudio.playTick(1.08);
            }}
            onCamRotate={(dir) => engineRef.current?.rotateCameraStep(dir)}
            onToggleCloseUp={() => {
              const on = engineRef.current?.toggleCloseUp() ?? false;
              setCloseUp(on);
            }}
            onResetCam={() => {
              engineRef.current?.resetCamera();
              setCloseUp(false);
              cozyAudio.playTick();
            }}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleMute={() => setMuted(cozyAudio.toggleMute())}
            onSelectMusicTrack={handleSelectMusicTrack}
            onOpenAbout={() => setShowAbout(true)}
            onEnterPhotoMode={() => {
              engineRef.current?.selectItem(null);
              setRoomDrawerOpen(false);
              setPhotoMode(true);
              cozyAudio.playTick(1.1);
            }}
            onOpenSaveShare={() => setModalTab('save')}
          />

          {toast && <div className="toast-hint panel-glass">{toast}</div>}

          {showControlsTip && !toast && !roomDrawerOpen && !selectedItem && (
            <button
              type="button"
              className="controls-tip-pill panel-glass"
              data-testid="controls-tip-pill"
              onClick={dismissControlsTip}
            >
              {isTouchDevice
                ? '👆 Drag item to move • Drag space to spin • Pinch to zoom'
                : '🖱️ Drag item to move • Drag space to orbit • Scroll to zoom • R to rotate'}
              <span className="tip-dismiss">Got it</span>
            </button>
          )}

          {roomDrawerOpen && (
            <RoomDrawer
              dimensions={roomState.dimensions}
              surfaces={roomState.surfaces}
              setting={roomState.setting || 'garden'}
              musicTrack={musicTrack}
              onChangeDimensions={handleChangeDimensions}
              onChangeSurfaces={handleChangeSurfaces}
              onChangeSetting={handleChangeSetting}
              onSelectMusicTrack={handleSelectMusicTrack}
              onClose={() => setRoomDrawerOpen(false)}
            />
          )}

          {/* Floating quick-action pill hovering cleanly right above the selected item (hidden when mobile bottom sheet is open!) */}
          {selectedItem && selectionAnchor && !roomDrawerOpen && (!inspectorOpen || window.innerWidth >= 720) && (
            <FloatingItemBar
              item={selectedItem}
              anchor={selectionAnchor}
              inspectorOpen={inspectorOpen}
              onInteract={() => engineRef.current?.triggerInteraction(selectedItem.uid)}
              onRotate={() => engineRef.current?.rotateSelected()}
              onToggleInspector={() => setInspectorOpen((o) => !o)}
              onDelete={() => engineRef.current?.deleteSelected()}
            />
          )}

          {selectedItem && inspectorOpen && !roomDrawerOpen && (
            <ItemInspector
              item={selectedItem}
              onChangeColor={(slot, hex) => {
                roomStore.dispatch({ type: 'UPDATE_ITEM_COLOR', uid: selectedItem.uid, slot, hex });
                cozyAudio.playTick(1.14);
              }}
              onChangeScale={(scale, recordUndo = false) => {
                roomStore.dispatch({ type: 'SCALE_ITEM', uid: selectedItem.uid, scale }, recordUndo);
              }}
              onInteract={() => engineRef.current?.triggerInteraction(selectedItem.uid)}
              onRotate={() => engineRef.current?.rotateSelected()}
              onDuplicate={() => engineRef.current?.duplicateSelected()}
              onDelete={() => engineRef.current?.deleteSelected()}
              onClose={() => setInspectorOpen(false)}
            />
          )}

          <CatalogTray
            activeCategory={catalogCategory}
            collapsed={catalogCollapsed}
            hasSelection={Boolean(selectedItem)}
            inspectorOpen={inspectorOpen}
            onChangeCategory={setCatalogCategory}
            onToggleCollapsed={() => setCatalogCollapsed((c) => !c)}
            onSpawnItem={(id) => {
              setRoomDrawerOpen(false);
              dismissControlsTip();
              engineRef.current?.spawnCatalogItem(id);
            }}
            onGhostMove={(id, cx, cy) => {
              setRoomDrawerOpen(false);
              engineRef.current?.updateGhostPreview(id, cx, cy);
            }}
            onGhostDrop={(id, cx, cy) => {
              dismissControlsTip();
              engineRef.current?.dropGhostPreview(id, cx, cy);
            }}
            onGhostCancel={() => engineRef.current?.cancelGhostPreview()}
            onRotateSelected={() => engineRef.current?.rotateSelected()}
            onDuplicateSelected={() => engineRef.current?.duplicateSelected()}
            onToggleInspector={() => setInspectorOpen((o) => !o)}
            onDeleteSelected={() => engineRef.current?.deleteSelected()}
          />
        </>
      )}

      {/* iOS / Immersive Fullscreen Floating Exit Pill (always 1 tap to exit!) */}
      {!showWelcome && !photoMode && immersiveFallback && (
        <button
          type="button"
          className="exit-fullscreen-pill panel-glass"
          data-testid="exit-fullscreen-pill"
          onClick={handleToggleFullscreen}
        >
          <Minimize2 size={15} />
          <span>Exit Fullscreen</span>
        </button>
      )}

      {/* Photo Mode Postcard Overlay */}
      {photoMode && (
        <PhotoModeOverlay
          roomName={roomState.name}
          mood={roomState.mood}
          onSetMood={handleSetMood}
          onSnapPostcard={handleSnapPostcard}
          onExit={() => setPhotoMode(false)}
        />
      )}

      {/* About Us Modal */}
      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      {/* Save / Share / 2P Roadmap Modal */}
      {modalTab && (
        <SaveShareModal
          initialTab={modalTab}
          roomState={roomState}
          onLoadState={(st) => {
            roomStore.dispatch({ type: 'LOAD_STATE', state: st });
            cozyAudio.playChime();
            showToast(`Loaded "${st.name}" ✨`);
          }}
          onClearRoom={() => {
            roomStore.dispatch({ type: 'CLEAR_ITEMS' });
            cozyAudio.playDelete();
            showToast('Room cleared — ready for a fresh start!');
          }}
          onClose={() => setModalTab(null)}
        />
      )}
    </main>
  );
};

export default App;
