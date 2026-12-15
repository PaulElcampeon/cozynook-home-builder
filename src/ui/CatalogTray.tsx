import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Paintbrush, RotateCw, Trash2 } from 'lucide-react';
import { CATALOG, CATEGORIES } from '../data/catalog';
import { CategoryId } from '../store/types';

interface Props {
  hasSelection: boolean;
  inspectorOpen: boolean;
  onSpawnItem: (catalogId: string) => void;
  onRotateSelected: () => void;
  onDuplicateSelected: () => void;
  onToggleInspector: () => void;
  onDeleteSelected: () => void;
}

export const CatalogTray: React.FC<Props> = ({
  hasSelection,
  inspectorOpen,
  onSpawnItem,
  onRotateSelected,
  onDuplicateSelected,
  onToggleInspector,
  onDeleteSelected,
}) => {
  const [activeCategory, setActiveCategory] = useState<CategoryId>('seating');
  const [collapsed, setCollapsed] = useState(false);

  const items = CATALOG.filter((item) => item.category === activeCategory);

  return (
    <section className="catalog-wrap" data-testid="catalog-tray">
      <div className="catalog-top-row">
        {!collapsed ? (
          <div className="cat-tabs panel-glass" role="tablist" aria-label="Furniture Categories">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                className={`cat-tab ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          className="tray-collapse-btn panel-glass"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Open Furniture Catalog' : 'Hide Catalog for Bigger View'}
        >
          {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          <span>{collapsed ? 'Catalog' : 'Hide'}</span>
        </button>
      </div>

      {!collapsed && (
        <div className="catalog-dock panel-glass">
          <div className="catalog-cards">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="item-card"
                data-testid={`catalog-item-${item.id}`}
                onClick={() => onSpawnItem(item.id)}
                title={`Add ${item.name} (Free)`}
              >
                <span className="item-free-pill">FREE</span>
                <img className="item-card-thumb" src={item.thumb} alt={item.name} loading="lazy" />
                <span className="item-card-name">{item.name}</span>
              </button>
            ))}
          </div>

          {/* 2x2 Quick Action Pad matching the reference image */}
          <div className="action-pad">
            <button
              type="button"
              className="action-pad-btn"
              disabled={!hasSelection}
              onClick={onRotateSelected}
              title="Rotate 90° / Flip Wall (R)"
            >
              <RotateCw size={18} />
            </button>
            <button
              type="button"
              className="action-pad-btn"
              disabled={!hasSelection}
              onClick={onDuplicateSelected}
              title="Duplicate Item (D)"
            >
              <Copy size={18} />
            </button>
            <button
              type="button"
              className={`action-pad-btn ${inspectorOpen && hasSelection ? 'active' : ''}`}
              disabled={!hasSelection}
              onClick={onToggleInspector}
              title="Customize Colors & Options"
            >
              <Paintbrush size={18} />
            </button>
            <button
              type="button"
              className="action-pad-btn danger"
              disabled={!hasSelection}
              onClick={onDeleteSelected}
              title="Delete Item (Del)"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
