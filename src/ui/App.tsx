import React, { useEffect, useRef, useState } from 'react';
import { cozyAudio } from '../audio/cozyAudio';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';
import { SceneEngine } from '../engine/sceneEngine';
import { roomStore } from '../store/roomStore';
import { LightingMood, RoomDimensions, RoomState, RoomSurfaces } from '../store/types';
import { CatalogTray } from './CatalogTray';
import { ItemInspector } from './ItemInspector';
import { PhotoModeOverlay } from './PhotoModeOverlay';
import { RoomDrawer } from './RoomDrawer';
import { SaveShareModal } from './SaveShareModal';
import { TopBar } from './TopBar';
import { WelcomeOverlay } from './WelcomeOverlay';

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);

  const [roomState, setRoomState] = useState<RoomState>(() => roomStore.getState());
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !window.location.hash.startsWith('#room='));
  const [activePresetId, setActivePresetId] = useState<string>('cozy_living');
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [photoMode, setPhotoMode] = useState(false);
  const [modalTab, setModalTab] = useState<'save' | 'roadmap' | null>(null);
  const [closeUp, setCloseUp] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout((showToast as unknown as { t?: number }).t);
    (showToast as unknown as { t?: number }).t = window.setTimeout(() => setToast(null), 2400);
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
        if (uid) setInspectorOpen(true);
      },
      onStatusHint: (msg) => showToast(msg),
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
    engineRef.current?.setWelcomeIdle(showWelcome);
  }, [showWelcome]);

  const selectedItem = selectedUid ? roomState.items.find((i) => i.uid === selectedUid) ?? null : null;

  const handleSelectPreset = (preset: RoomPreset) => {
    setActivePresetId(preset.id);
    roomStore.dispatch({ type: 'LOAD_STATE', state: preset.state });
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

  const handleChangeDimensions = (dimensions: Partial<RoomDimensions>) => {
    roomStore.dispatch({ type: 'SET_DIMENSIONS', dimensions }, false);
  };

  const handleChangeSurfaces = (surfaces: Partial<RoomSurfaces>) => {
    roomStore.dispatch({ type: 'SET_SURFACES', surfaces });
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

  return (
    <main className="app-root">
      {/* Live 3D Three.js Canvas */}
      <div ref={canvasHostRef} className="canvas-host" data-testid="three-canvas-host" />

      {/* Welcome Landing Overlay (over live breathing 3D diorama!) */}
      {showWelcome && (
        <WelcomeOverlay
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onStartPlay={handleStartPlay}
          onShowRoadmap={() => {
            setShowWelcome(false);
            setModalTab('roadmap');
          }}
        />
      )}

      {/* Play Mode HUD */}
      {!showWelcome && !photoMode && (
        <>
          <TopBar
            mood={roomState.mood}
            canUndo={roomStore.canUndo()}
            canRedo={roomStore.canRedo()}
            roomDrawerOpen={roomDrawerOpen}
            closeUp={closeUp}
            muted={muted}
            musicOn={musicOn}
            onOpenWelcome={() => setShowWelcome(true)}
            onToggleRoomDrawer={() => {
              cozyAudio.playTick();
              setRoomDrawerOpen((o) => !o);
            }}
            onSetMood={handleSetMood}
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
            onToggleMute={() => setMuted(cozyAudio.toggleMute())}
            onToggleMusic={() => setMusicOn(cozyAudio.toggleMusic())}
            onEnterPhotoMode={() => {
              engineRef.current?.selectItem(null);
              setRoomDrawerOpen(false);
              setPhotoMode(true);
              cozyAudio.playTick(1.1);
            }}
            onOpenSaveShare={() => setModalTab('save')}
          />

          {toast && <div className="toast-hint panel-glass">{toast}</div>}

          {roomDrawerOpen && (
            <RoomDrawer
              dimensions={roomState.dimensions}
              surfaces={roomState.surfaces}
              onChangeDimensions={handleChangeDimensions}
              onChangeSurfaces={handleChangeSurfaces}
              onClose={() => setRoomDrawerOpen(false)}
            />
          )}

          {selectedItem && inspectorOpen && !roomDrawerOpen && (
            <ItemInspector
              item={selectedItem}
              onChangeColor={(slot, hex) => {
                roomStore.dispatch({ type: 'UPDATE_ITEM_COLOR', uid: selectedItem.uid, slot, hex });
                cozyAudio.playTick(1.14);
              }}
              onInteract={() => engineRef.current?.triggerInteraction(selectedItem.uid)}
              onRotate={() => engineRef.current?.rotateSelected()}
              onDelete={() => engineRef.current?.deleteSelected()}
              onClose={() => setInspectorOpen(false)}
            />
          )}

          <CatalogTray
            hasSelection={Boolean(selectedItem)}
            inspectorOpen={inspectorOpen}
            onSpawnItem={(id) => {
              setRoomDrawerOpen(false);
              engineRef.current?.spawnCatalogItem(id);
            }}
            onRotateSelected={() => engineRef.current?.rotateSelected()}
            onDuplicateSelected={() => engineRef.current?.duplicateSelected()}
            onToggleInspector={() => setInspectorOpen((o) => !o)}
            onDeleteSelected={() => engineRef.current?.deleteSelected()}
          />
        </>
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
