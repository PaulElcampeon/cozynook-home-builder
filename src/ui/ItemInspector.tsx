import React from 'react';
import { Copy, DoorOpen, Heart, Lightbulb, RotateCw, Sparkles, Trash2, X } from 'lucide-react';
import { CATALOG_MAP } from '../data/catalog';
import { COLOR_PALETTES } from '../data/surfaces';
import { PlacedItem } from '../store/types';

interface Props {
  item: PlacedItem;
  onChangeColor: (slot: string, hex: string) => void;
  onInteract: () => void;
  onRotate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ItemInspector: React.FC<Props> = ({
  item,
  onChangeColor,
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
      return item.active !== false ? 'Turn Light Off' : 'Turn Light On';
    }
    if (def.interactive === 'blinds') return item.active ? 'Open Window Blinds' : 'Close Window Blinds';
    if (def.interactive === 'door') return item.active ? 'Close Door' : 'Open Door';
    if (def.interactive === 'pet') return 'Poke Cat (Meow & Hop!) 🐱';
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
          {def.interactive === 'door' && <DoorOpen size={15} />}
          {def.interactive === 'blinds' && <Sparkles size={15} />}
          <span>{label}</span>
        </button>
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
