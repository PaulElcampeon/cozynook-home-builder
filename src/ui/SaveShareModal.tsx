import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Save, Trash2, Users, X } from 'lucide-react';
import { encodeRoomToHash, roomStore } from '../store/roomStore';
import { RoomState, SavedRoomSlot } from '../store/types';

interface Props {
  initialTab?: 'save' | 'roadmap';
  roomState: RoomState;
  onLoadState: (state: RoomState) => void;
  onClearRoom: () => void;
  onClose: () => void;
}

export const SaveShareModal: React.FC<Props> = ({
  initialTab = 'save',
  roomState,
  onLoadState,
  onClearRoom,
  onClose,
}) => {
  const [tab, setTab] = useState<'save' | 'roadmap'>(initialTab);
  const [roomName, setRoomName] = useState(roomState.name || 'My Cozy Room');
  const [slots, setSlots] = useState<SavedRoomSlot[]>(() => roomStore.getSavedSlots());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleSave = () => {
    roomStore.dispatch({ type: 'SET_NAME', name: roomName }, false);
    roomStore.saveToSlot(roomName);
    setSlots(roomStore.getSavedSlots());
  };

  const handleCopyShareLink = async () => {
    const hash = encodeRoomToHash({ ...roomState, name: roomName });
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      window.history.replaceState(null, '', `#${hash}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      window.location.hash = hash;
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="save-share-modal">
      <div className="modal-card panel-glass" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn-pill ${tab === 'save' ? 'active' : ''}`}
              onClick={() => setTab('save')}
            >
              <Save size={14} />
              Save &amp; Share
            </button>
            <button
              type="button"
              className={`btn-pill ${tab === 'roadmap' ? 'active' : ''}`}
              onClick={() => setTab('roadmap')}
            >
              <Users size={14} />
              2P Co-op Roadmap
            </button>
          </div>
          <button type="button" className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {tab === 'save' ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="swatch-group-label">Room Name</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input-text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="My Dream Living Room"
                />
                <button type="button" className="btn-pill primary" onClick={handleSave}>
                  <Save size={14} />
                  Save
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn-pill" style={{ flex: 1 }} onClick={handleCopyShareLink}>
                {copied ? <Check size={15} color="#268952" /> : <Link2 size={15} />}
                {copied ? 'Share Link Copied!' : 'Copy Shareable Room Link'}
              </button>
              <button
                type="button"
                className="btn-pill"
                style={{ color: 'var(--coral)', borderColor: '#f1c2bc' }}
                onClick={() => {
                  onClearRoom();
                  onClose();
                }}
              >
                <Trash2 size={14} />
                Clear Room
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div className="swatch-group-label">Saved Rooms ({slots.length})</div>
              {slots.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', padding: '6px 2px' }}>
                  No saved rooms yet. Click <strong>Save</strong> above to keep this design!
                </div>
              ) : (
                slots.map((slot) => (
                  <div key={slot.id} className="save-row">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 13.5 }}>{slot.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>
                        {slot.state.items.length} items • {slot.state.dimensions.width.toFixed(1)}×
                        {slot.state.dimensions.depth.toFixed(1)}m
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-pill primary"
                        onClick={() => {
                          onLoadState(slot.state);
                          onClose();
                        }}
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        className="btn-icon danger"
                        onClick={() => {
                          roomStore.deleteSlot(slot.id);
                          setSlots(roomStore.getSavedSlots());
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 13.5, lineHeight: 1.5 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 600 }}>
              🤝 Live 2-Player Room Decorating (v2 Roadmap)
            </div>
            <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
              CozyNook is already built on an <strong>event-sourced operation engine</strong> so live
              multiplayer decorating plugs straight in via <strong>Cloudflare Durable Objects</strong>:
            </p>
            <div className="save-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <strong>1. Instant Invite Codes</strong>
              <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                Share a 6-letter link (e.g. <code>NOOK-4821</code>) — both friends join the same room on phone, tablet, or desktop with zero accounts.
              </span>
            </div>
            <div className="save-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <strong>2. Real-Time Presence &amp; Soft Locks</strong>
              <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                See your friend&apos;s colored selection box gliding furniture across the floor in real time, plus floating emoji reactions!
              </span>
            </div>
            <div className="save-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <strong>3. Share Today via Link</strong>
              <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                Right now, you can already use <strong>Copy Shareable Room Link</strong> to send your exact room to a friend so they can remix and send it back!
              </span>
            </div>
            <button type="button" className="btn-pill primary" onClick={() => setTab('save')}>
              <Copy size={14} />
              Back to Save &amp; Share
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
