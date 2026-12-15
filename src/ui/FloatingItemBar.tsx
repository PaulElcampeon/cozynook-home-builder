import React from 'react';
import { DoorOpen, Droplets, Fish, Flame, Heart, Lightbulb, Music, Paintbrush, Play, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import { CATALOG_MAP } from '../data/catalog';
import { PlacedItem } from '../store/types';

interface Props {
  item: PlacedItem;
  anchor: { x: number; y: number };
  inspectorOpen: boolean;
  onInteract: () => void;
  onRotate: () => void;
  onToggleInspector: () => void;
  onDelete: () => void;
}

export const FloatingItemBar: React.FC<Props> = ({
  item,
  anchor,
  inspectorOpen,
  onInteract,
  onRotate,
  onToggleInspector,
  onDelete,
}) => {
  const def = CATALOG_MAP[item.catalogId];
  if (!def) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedX = Math.max(96, Math.min(vw - 96, anchor.x));
  const clampedY = Math.max(76, Math.min(vh - 210, anchor.y - 16));

  return (
    <div
      className="floating-item-bar panel-glass"
      data-testid="floating-item-bar"
      style={{ left: clampedX, top: clampedY }}
    >
      {def.interactive && (
        <button
          type="button"
          className="fab-btn accent"
          onClick={onInteract}
          title={
            def.interactive === 'pet'
              ? 'Pet Cozy Cat!'
              : def.interactive === 'fish'
              ? 'Feed Goldfish! 🐟'
              : def.interactive === 'light'
              ? 'Toggle Light / Screen'
              : def.interactive === 'blinds'
              ? 'Toggle Window Blinds'
              : def.interactive === 'door'
              ? 'Open/Close Door'
              : def.interactive === 'water'
              ? 'Toggle Water / Bubbles'
              : def.interactive === 'cook'
              ? 'Toggle Heat / Brew'
              : def.interactive === 'motion'
              ? 'Toggle Animation'
              : 'Use Item!'
          }
        >
          {def.interactive === 'light' && <Lightbulb size={15} />}
          {def.interactive === 'pet' && <Heart size={15} />}
          {def.interactive === 'fish' && <Fish size={15} />}
          {def.interactive === 'blinds' && <Sparkles size={15} />}
          {def.interactive === 'door' && <DoorOpen size={15} />}
          {def.interactive === 'water' && <Droplets size={15} />}
          {def.interactive === 'cook' && <Flame size={15} />}
          {def.interactive === 'motion' && <Music size={15} />}
          {def.interactive === 'action' && <Play size={15} />}
        </button>
      )}
      <button
        type="button"
        className="fab-btn"
        onClick={onRotate}
        title={def.placement === 'wall' || def.placement === 'opening' ? 'Flip Wall' : 'Rotate 90° (R)'}
      >
        <RotateCw size={15} />
      </button>
      <button
        type="button"
        className={`fab-btn ${inspectorOpen ? 'active' : ''}`}
        onClick={onToggleInspector}
        title="Customize Colors"
      >
        <Paintbrush size={15} />
      </button>
      <button type="button" className="fab-btn danger" onClick={onDelete} title="Delete (Del)">
        <Trash2 size={15} />
      </button>
    </div>
  );
};
