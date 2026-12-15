import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cozyAudio } from '../audio/cozyAudio';
import {
  BUYER_PROFILES,
  BuyerProfile,
  evaluateBuyer,
  getSoldRecords,
  saveSoldRecord,
  SoldRecord,
} from '../data/buyers';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';
import { SceneEngine } from '../engine/sceneEngine';
import { roomStore } from '../store/roomStore';
import { LightingMood, RoomDimensions, RoomState, RoomSurfaces } from '../store/types';
import { AboutModal } from './AboutModal';
import { BuyerHud } from './BuyerHud';
import { CatalogTray } from './CatalogTray';
import { ItemInspector } from './ItemInspector';
import { PhotoModeOverlay } from './PhotoModeOverlay';
import { RoomDrawer } from './RoomDrawer';
import { SaleModal } from './SaleModal';
import { SaveShareModal } from './SaveShareModal';
import { TopBar } from './TopBar';
import { GameMode, WelcomeOverlay } from './WelcomeOverlay';

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);

  const [roomState, setRoomState] = useState<RoomState>(() => roomStore.getState());
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !window.location.hash.startsWith('#room='));
  const [gameMode, setGameMode] = useState<GameMode>('design');
  const [activePresetId, setActivePresetId] = useState<string>('cozy_living');
  const [activeBuyerId, setActiveBuyerId] = useState<string>(BUYER_PROFILES[0].id);
  const [soldRecords, setSoldRecords] = useState<Record<string, SoldRecord>>(() => getSoldRecords());
  const [showAbout, setShowAbout] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [photoMode, setPhotoMode] = useState(false);
  const [modalTab, setModalTab] = useState<'save' | 'roadmap' | null>(null);
  const [closeUp, setCloseUp] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const prevDoneCountRef = useRef<number>(0);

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

  const activeBuyer = useMemo(
    () => BUYER_PROFILES.find((b) => b.id === activeBuyerId) ?? BUYER_PROFILES[0],
    [activeBuyerId]
  );

  const buyerEvaluation = useMemo(
    () => evaluateBuyer(activeBuyer, roomState),
    [activeBuyer, roomState]
  );

  // Celebrate gently with a chime whenever the player completes a new buyer wish!
  useEffect(() => {
    if (gameMode !== 'flip' || showWelcome) {
      prevDoneCountRef.current = buyerEvaluation.doneCount;
      return;
    }
    if (buyerEvaluation.doneCount > prevDoneCountRef.current) {
      cozyAudio.playChime();
      if (buyerEvaluation.doneCount === buyerEvaluation.totalCount) {
        showToast(`5/5 Stars! ${activeBuyer.name} is ready to buy! 🏡✨`);
      } else {
        showToast(`Buyer wish completed! (${buyerEvaluation.doneCount}/${buyerEvaluation.totalCount}) ⭐`);
      }
    }
    prevDoneCountRef.current = buyerEvaluation.doneCount;
  }, [buyerEvaluation.doneCount, buyerEvaluation.totalCount, gameMode, showWelcome, activeBuyer.name]);

  const selectedItem = selectedUid ? roomState.items.find((i) => i.uid === selectedUid) ?? null : null;

  const handleSelectMode = (nextMode: GameMode) => {
    setGameMode(nextMode);
    cozyAudio.playTick(1.06);
    if (nextMode === 'flip') {
      const buyer = BUYER_PROFILES.find((b) => b.id === activeBuyerId) ?? BUYER_PROFILES[0];
      roomStore.dispatch({ type: 'LOAD_STATE', state: buyer.fixerUpper });
    } else {
      const preset = ROOM_PRESETS.find((p) => p.id === activePresetId) ?? ROOM_PRESETS[0];
      roomStore.dispatch({ type: 'LOAD_STATE', state: preset.state });
    }
  };

  const handleSelectPreset = (preset: RoomPreset) => {
    setActivePresetId(preset.id);
    setGameMode('design');
    roomStore.dispatch({ type: 'LOAD_STATE', state: preset.state });
    cozyAudio.playChime();
  };

  const handleSelectBuyer = (buyer: BuyerProfile) => {
    setActiveBuyerId(buyer.id);
    setGameMode('flip');
    roomStore.dispatch({ type: 'LOAD_STATE', state: buyer.fixerUpper });
    cozyAudio.playChime();
  };

  const handleStartPlay = () => {
    cozyAudio.playPop(1.1);
    setShowWelcome(false);
    if (gameMode === 'flip') {
      showToast(`Renovating for ${activeBuyer.name} — no rush, have fun!`);
    } else {
      showToast('Tap any item to drag, rotate, or customize!');
    }
  };

  const handleSellHouse = () => {
    cozyAudio.playChime();
    const updated = saveSoldRecord({
      buyerId: activeBuyer.id,
      stars: buyerEvaluation.stars,
      offerValue: buyerEvaluation.offerValue,
      soldAt: Date.now(),
    });
    setSoldRecords(updated);
    setShowSaleModal(true);
  };

  const handleNextBuyer = () => {
    const idx = BUYER_PROFILES.findIndex((b) => b.id === activeBuyer.id);
    const nextBuyer = BUYER_PROFILES[(idx + 1) % BUYER_PROFILES.length];
    setShowSaleModal(false);
    setActiveBuyerId(nextBuyer.id);
    setGameMode('flip');
    roomStore.dispatch({ type: 'LOAD_STATE', state: nextBuyer.fixerUpper });
    cozyAudio.playPop(1.1);
    showToast(`New fixer-upper for ${nextBuyer.name}! 🏡`);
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
          mode={gameMode}
          activePresetId={activePresetId}
          activeBuyerId={activeBuyerId}
          soldRecords={soldRecords}
          onSelectMode={handleSelectMode}
          onSelectPreset={handleSelectPreset}
          onSelectBuyer={handleSelectBuyer}
          onStartPlay={handleStartPlay}
          onShowAbout={() => setShowAbout(true)}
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

          {/* Flip & Sell Buyer Brief Card (hidden while RoomDrawer is open; also yields to ItemInspector on mobile via CSS) */}
          {gameMode === 'flip' && !roomDrawerOpen && (
            <div className={selectedItem && inspectorOpen ? 'hide-mobile' : ''}>
              <BuyerHud
                buyer={activeBuyer}
                evaluation={buyerEvaluation}
                onSellHouse={handleSellHouse}
                onSwitchBuyer={() => {
                  setGameMode('flip');
                  setShowWelcome(true);
                }}
              />
            </div>
          )}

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

      {/* About Us Modal */}
      {showAbout && (
        <AboutModal
          onClose={() => setShowAbout(false)}
          onStartFlipMode={() => {
            handleSelectMode('flip');
            setShowWelcome(false);
          }}
        />
      )}

      {/* Flip & Sell Celebration Modal */}
      {showSaleModal && (
        <SaleModal
          buyer={activeBuyer}
          evaluation={buyerEvaluation}
          hasNextBuyer={BUYER_PROFILES.length > 1}
          onNextBuyer={handleNextBuyer}
          onKeepDecorating={() => setShowSaleModal(false)}
          onSwitchToDesign={() => {
            setShowSaleModal(false);
            setGameMode('design');
            showToast('Switched to Free Design Mode ✨');
          }}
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
