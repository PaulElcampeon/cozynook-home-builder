import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cozyAudio } from '../audio/cozyAudio';
import {
  BUYER_PROFILES,
  BuyerGoalAction,
  BuyerProfile,
  evaluateBuyer,
  getSoldRecords,
  saveSoldRecord,
  SoldRecord,
} from '../data/buyers';
import { ROOM_PRESETS, RoomPreset } from '../data/presets';
import { SceneEngine } from '../engine/sceneEngine';
import { roomStore } from '../store/roomStore';
import { CategoryId, LightingMood, RoomDimensions, RoomState, RoomSurfaces } from '../store/types';
import { AboutModal } from './AboutModal';
import { BuyerHud } from './BuyerHud';
import { CatalogTray } from './CatalogTray';
import { FloatingItemBar } from './FloatingItemBar';
import { ItemInspector } from './ItemInspector';
import { PhotoModeOverlay } from './PhotoModeOverlay';
import { RoomDrawer } from './RoomDrawer';
import { SaleModal } from './SaleModal';
import { SaveShareModal } from './SaveShareModal';
import { TopBar } from './TopBar';
import { GameMode, WelcomeOverlay } from './WelcomeOverlay';

const HINT_SEEN_KEY = 'cozynook_controls_hint_seen_v1';

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);

  const [roomState, setRoomState] = useState<RoomState>(() => roomStore.getState());
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [selectionAnchor, setSelectionAnchor] = useState<{ x: number; y: number } | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !window.location.hash.startsWith('#room='));
  const [gameMode, setGameMode] = useState<GameMode>('design');
  const [activePresetId, setActivePresetId] = useState<string>('cozy_living');
  const [activeBuyerId, setActiveBuyerId] = useState<string>(BUYER_PROFILES[0].id);
  const [soldRecords, setSoldRecords] = useState<Record<string, SoldRecord>>(() => getSoldRecords());
  const [catalogCategory, setCatalogCategory] = useState<CategoryId>('seating');
  const [catalogCollapsed, setCatalogCollapsed] = useState(false);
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
  const [showControlsTip, setShowControlsTip] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(HINT_SEEN_KEY);
    } catch {
      return true;
    }
  });
  const prevDoneCountRef = useRef<number>(0);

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
      showToast(`Tip: Tap any buyer wish to jump straight to what you need!`);
    } else {
      showToast('Tap any item to drag, rotate, or customize!');
    }
  };

  const handleGoalClick = (action?: BuyerGoalAction) => {
    if (!action) return;
    cozyAudio.playTick(1.08);
    if (action.kind === 'room_drawer') {
      setRoomDrawerOpen(true);
      setInspectorOpen(false);
      showToast('Pick a floor or wall style in Room & Paint →');
    } else if (action.kind === 'category') {
      setCatalogCategory(action.category);
      setCatalogCollapsed(false);
      setRoomDrawerOpen(false);
      showToast('Pick an item from the catalog below 👇');
    } else if (action.kind === 'mood') {
      roomStore.dispatch({ type: 'SET_MOOD', mood: action.mood });
      cozyAudio.playChime();
    } else if (action.kind === 'select_clutter') {
      const stray = roomState.items.find(
        (i) => ['coffee_mug', 'book_stack', 'laptop'].includes(i.catalogId) && !i.parentUid && i.y < 0.1
      );
      if (stray) {
        engineRef.current?.selectItem(stray.uid);
        showToast('Drag onto a table or tap 🗑️ to tidy up!');
      }
    } else if (action.kind === 'select_window') {
      const closedWin = roomState.items.find((i) => i.catalogId.startsWith('window_') && i.active);
      if (closedWin) {
        engineRef.current?.selectItem(closedWin.uid);
        showToast('Tap ✨ Open Window Blinds to let sunlight in!');
      }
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

  const handleToggleRain = () => {
    const nextRain = !roomState.rain;
    roomStore.dispatch({ type: 'SET_RAIN', rain: nextRain });
    cozyAudio.playSwitch(nextRain);
    showToast(nextRain ? 'Cozy Rain on 🌧️ Listen to the window!' : 'Skies cleared ☀️');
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

  const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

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
            rain={Boolean(roomState.rain)}
            canUndo={roomStore.canUndo()}
            canRedo={roomStore.canRedo()}
            roomDrawerOpen={roomDrawerOpen}
            closeUp={closeUp}
            muted={muted}
            musicOn={musicOn}
            onOpenWelcome={() => setShowWelcome(true)}
            onToggleRoomDrawer={() => {
              cozyAudio.playTick();
              setRoomDrawerOpen((o) => {
                const next = !o;
                if (next && gameMode === 'flip') setInspectorOpen(false);
                return next;
              });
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

          {/* Flip & Sell Buyer Brief Card — stays visible on desktop LEFT even when Room & Paint opens on RIGHT; hides on narrow mobile while Room & Paint or Color Sheet is open so the 3D room stays visible! */}
          {gameMode === 'flip' && (
            <div className={(selectedItem && inspectorOpen) || roomDrawerOpen ? 'hide-mobile' : ''}>
              <BuyerHud
                buyer={activeBuyer}
                evaluation={buyerEvaluation}
                onGoalClick={handleGoalClick}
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
              alignRight={gameMode === 'flip'}
              dimensions={roomState.dimensions}
              surfaces={roomState.surfaces}
              onChangeDimensions={handleChangeDimensions}
              onChangeSurfaces={handleChangeSurfaces}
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
