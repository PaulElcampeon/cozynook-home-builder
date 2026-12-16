import React from 'react';
import { Copy, DoorOpen, Droplets, Fan, Fish, Flame, Heart, Image, Lightbulb, Music, Play, RotateCw, Sparkles, Trash2, Tv, X } from 'lucide-react';
import { CATALOG_MAP } from '../data/catalog';
import { COLOR_PALETTES } from '../data/surfaces';
import { PlacedItem } from '../store/types';

interface Props {
  item: PlacedItem;
  onChangeColor: (slot: string, hex: string) => void;
  onChangeScale: (scale: number, recordUndo?: boolean) => void;
  onInteract: () => void;
  onRotate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ItemInspector: React.FC<Props> = ({
  item,
  onChangeColor,
  onChangeScale,
  onInteract,
  onRotate,
  onDuplicate,
  onDelete,
  onClose,
}) => {
  const def = CATALOG_MAP[item.catalogId];
  if (!def) return null;

  const interactLabel = () => {
    if (def.interactive === 'light') {
      if (def.id === 'cozy_fireplace') return item.active !== false ? 'Extinguish Fire' : 'Light Fireplace 🔥';
      if (def.id === 'smart_tv') return item.active !== false ? 'Turn TV Off' : 'Turn TV On 📺';
      if (def.id === 'laptop' || def.id === 'desktop_pc' || def.id === 'dual_monitor') {
        return item.active !== false ? 'Sleep Screen' : 'Wake Screen 💻';
      }
      return item.active !== false ? 'Turn Light Off' : 'Turn Light On';
    }
    if (def.interactive === 'blinds') return item.active ? 'Open Window Blinds' : 'Close Window Blinds';
    if (def.interactive === 'door') return item.active ? 'Close Door' : 'Open Door';
    if (def.interactive === 'pet') {
      return def.id === 'golden_puppy' ? 'Pet Puppy (Woof & Trot!) 🐶' : 'Poke Cat (Meow & Hop!) 🐱';
    }
    if (def.interactive === 'art') return 'Next Gallery Painting 🎨';
    if (def.interactive === 'tv') {
      const ch = item.variant ?? (item.active === false ? 0 : 1);
      const names = ['TV Off', 'Fireplace Ch.', 'Lo-Fi Rain Ch.', 'Aquarium Ch.'];
      return `Switch Channel (${names[ch % 4]}) 📺`;
    }
    if (def.interactive === 'fan') {
      return item.active !== false ? 'Turn Fan & Light Off' : 'Spin Fan & Light On 🌀';
    }
    if (def.interactive === 'fish') return 'Feed Goldfish 🐟';
    if (def.interactive === 'water') {
      if (def.id === 'clawfoot_tub') return item.active ? 'Drain Bubble Bath' : 'Run Bubble Bath 🛁';
      return item.active ? 'Turn Off Faucet' : 'Run Tap Water 🚰';
    }
    if (def.interactive === 'cook') {
      if (def.id === 'kitchen_stove') return item.active ? 'Turn Off Burners' : 'Start Cooking 🍳';
      if (def.id === 'microwave_retro') return item.active ? 'Stop Microwave (Ding!)' : 'Heat in Microwave 📡';
      if (def.id === 'espresso_machine') return item.active ? 'Stop Brewing' : 'Brew Espresso ☕';
      if (def.id === 'coffee_mug') return item.active ? 'Cool Down Coffee' : 'Steaming Hot Coffee ☕';
      return item.active ? 'Turn Off' : 'Turn On';
    }
    if (def.interactive === 'motion') {
      if (def.id === 'vinyl_player') return item.active ? 'Stop Turntable' : 'Spin Vinyl Record 🎵';
      if (def.id === 'rocking_chair') return item.active ? 'Stop Rocking' : 'Rock Gently 🪑';
      return item.active ? 'Stop' : 'Start';
    }
    if (def.interactive === 'action') {
      if (def.id === 'toaster_retro') return 'Pop Golden Toast! 🍞';
      if (def.id === 'printer_desk') return 'Print a Page! 🖨️';
      if (def.id === 'piano_upright') return 'Play Piano Melody 🎹';
      if (def.id === 'wall_clock') return 'Chime Clock 🕰️';
      return 'Interact ✨';
    }
    return null;
  };

  const label = interactLabel();

  return (
    <aside className="inspector-card panel-glass" data-testid="item-inspector">
      <div className="inspector-head">
        <div>
          <h3 className="inspector-title">{def.name}</h3>
          <div style={{ fontSize: 11, color: 'var(--ink-soft)', fontWeight: 700 }}>
            {def.placement === 'opening'
              ? 'Drag along wall to reposition'
              : def.placement === 'wall'
              ? 'Drag across either wall'
              : def.placement === 'surface'
              ? 'Stacks onto tables & shelves!'
              : 'Drag anywhere on the floor'}
          </div>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} title="Close Inspector">
          <X size={16} />
        </button>
      </div>

      {label && (
        <button type="button" className="inspector-interact-btn" onClick={onInteract}>
          {def.interactive === 'light' && <Lightbulb size={15} />}
          {def.interactive === 'pet' && <Heart size={15} />}
          {def.interactive === 'fish' && <Fish size={15} />}
          {def.interactive === 'door' && <DoorOpen size={15} />}
          {def.interactive === 'blinds' && <Sparkles size={15} />}
          {def.interactive === 'water' && <Droplets size={15} />}
          {def.interactive === 'cook' && <Flame size={15} />}
          {def.interactive === 'motion' && <Music size={15} />}
          {def.interactive === 'action' && <Play size={15} />}
          {def.interactive === 'art' && <Image size={15} />}
          {def.interactive === 'tv' && <Tv size={15} />}
          {def.interactive === 'fan' && <Fan size={15} />}
          <span>{label}</span>
        </button>
      )}

      {def.placement === 'rug' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="swatch-group-label" style={{ margin: 0 }}>Rug Size</span>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--teal-dark)' }}>
              {Math.round((item.scale ?? 1) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={item.scale ?? 1}
            data-testid="rug-size-slider"
            onPointerDown={() => onChangeScale(item.scale ?? 1, true)}
            onChange={(e) => onChangeScale(parseFloat(e.target.value), false)}
            style={{ width: '100%', accentColor: 'var(--teal)' }}
          />
          <div style={{ display: 'flex', gap: 5 }}>
            {[
              { label: 'S', val: 0.72 },
              { label: 'M', val: 1.0 },
              { label: 'L', val: 1.4 },
              { label: 'XL', val: 1.75 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                className={`btn-pill ${Math.abs((item.scale ?? 1) - p.val) < 0.08 ? 'active' : ''}`}
                style={{ flex: 1, minHeight: 26, padding: '2px 6px', fontSize: 11 }}
                onClick={() => onChangeScale(p.val, true)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {def.customizableSlots?.map((slotDef) => {
        const swatches = COLOR_PALETTES[slotDef.paletteKey] || COLOR_PALETTES.fabric;
        const activeHex = item.colors[slotDef.slot];
        return (
          <div key={slotDef.slot}>
            <div className="swatch-group-label">{slotDef.label}</div>
            <div className="swatch-row">
              {swatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  className={`swatch-dot ${activeHex === sw.hex ? 'selected' : ''}`}
                  style={{ backgroundColor: sw.hex }}
                  title={sw.name}
                  onClick={() => onChangeColor(slotDef.slot, sw.hex)}
                />
              ))}
              <label
                className="rgb-picker-dot"
                title={`Custom RGB color for ${slotDef.label}`}
                data-testid={`rgb-picker-${slotDef.slot}`}
              >
                <input
                  type="color"
                  value={activeHex || swatches[0]?.hex || '#62A8A8'}
                  onChange={(e) => onChangeColor(slotDef.slot, e.target.value)}
                />
              </label>
            </div>
          </div>
        );
      })}

      <div style={{ display: 'flex', gap: 7, paddingTop: 4, borderTop: '1px solid var(--border)' }}>
        <button type="button" className="btn-pill" style={{ flex: 1 }} onClick={onRotate}>
          <RotateCw size={14} />
          {def.placement === 'wall' || def.placement === 'opening' ? 'Flip Wall' : 'Rotate 90°'}
        </button>
        <button type="button" className="btn-icon" onClick={onDuplicate} title="Duplicate item">
          <Copy size={15} />
        </button>
        <button type="button" className="btn-icon danger" onClick={onDelete} title="Remove item">
          <Trash2 size={15} />
        </button>
      </div>
    </aside>
  );
};
