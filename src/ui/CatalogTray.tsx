import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Heart, Paintbrush, RotateCw, Search, Trash2, X } from 'lucide-react';
import { CATALOG, CATEGORIES } from '../data/catalog';
import { CategoryId } from '../store/types';

export type CatalogTabId = CategoryId | 'favorites';

const FAVORITES_KEY = 'cozynook_favorites_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface Props {
  activeCategory: CatalogTabId;
  collapsed: boolean;
  hasSelection: boolean;
  inspectorOpen: boolean;
  onChangeCategory: (cat: CatalogTabId) => void;
  onToggleCollapsed: () => void;
  onSpawnItem: (catalogId: string) => void;
  onGhostMove: (catalogId: string, clientX: number, clientY: number) => void;
  onGhostDrop: (catalogId: string, clientX: number, clientY: number) => void;
  onGhostCancel: () => void;
  onRotateSelected: () => void;
  onDuplicateSelected: () => void;
  onToggleInspector: () => void;
  onDeleteSelected: () => void;
}

export const CatalogTray: React.FC<Props> = ({
  activeCategory,
  collapsed,
  hasSelection,
  inspectorOpen,
  onChangeCategory,
  onToggleCollapsed,
  onSpawnItem,
  onGhostMove,
  onGhostDrop,
  onGhostCancel,
  onRotateSelected,
  onDuplicateSelected,
  onToggleInspector,
  onDeleteSelected,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const trayRef = useRef<HTMLElement | null>(null);
  const ghostDragRef = useRef<{
    catalogId: string;
    startX: number;
    startY: number;
    active: boolean;
    suppressNextClick: boolean;
  } | null>(null);

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Pointer drag-from-tray -> live 3D Ghost Placement Preview!
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = ghostDragRef.current;
      if (!drag) return;
      const dy = drag.startY - e.clientY; // positive when dragging UP toward the 3D room
      const dx = Math.abs(e.clientX - drag.startX);
      if (!drag.active) {
        if (dy > 26 && dy > dx * 1.15) {
          drag.active = true;
          drag.suppressNextClick = true;
        } else if (dx > 28 && dx > Math.abs(dy)) {
          // User is horizontally scrolling the catalog cards — yield cleanly!
          ghostDragRef.current = null;
          return;
        }
      }
      if (drag.active) {
        onGhostMove(drag.catalogId, e.clientX, e.clientY);
      }
    };

    const onUp = (e: PointerEvent) => {
      const drag = ghostDragRef.current;
      if (!drag) return;
      ghostDragRef.current = null;
      if (drag.active) {
        const trayRect = trayRef.current?.getBoundingClientRect();
        const overTray = trayRect && e.clientY >= trayRect.top;
        if (overTray) {
          onGhostCancel();
        } else {
          onGhostDrop(drag.catalogId, e.clientX, e.clientY);
        }
        window.setTimeout(() => {
          // Allow future clicks after browser finishes pointerup->click sequence
        }, 50);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [onGhostMove, onGhostDrop, onGhostCancel]);

  const trimmed = searchQuery.trim().toLowerCase();
  const items = trimmed
    ? CATALOG.filter(
        (item) =>
          item.name.toLowerCase().includes(trimmed) ||
          item.id.toLowerCase().includes(trimmed) ||
          item.category.toLowerCase().includes(trimmed)
      )
    : activeCategory === 'favorites'
    ? CATALOG.filter((item) => favorites.includes(item.id))
    : CATALOG.filter((item) => item.category === activeCategory);

  return (
    <section ref={trayRef} className="catalog-wrap" data-testid="catalog-tray">
      <div className="catalog-top-row">
        {!collapsed ? (
          <div className="cat-tabs panel-glass" role="tablist" aria-label="Furniture Categories">
            <button
              type="button"
              role="tab"
              aria-selected={!trimmed && activeCategory === 'favorites'}
              className={`cat-tab ${!trimmed && activeCategory === 'favorites' ? 'active' : ''}`}
              data-testid="cat-tab-favorites"
              onClick={() => {
                setSearchQuery('');
                onChangeCategory('favorites');
              }}
            >
              <span>❤️</span>
              <span>Favs{favorites.length > 0 ? ` (${favorites.length})` : ''}</span>
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={!trimmed && activeCategory === cat.id}
                className={`cat-tab ${!trimmed && activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => {
                  setSearchQuery('');
                  onChangeCategory(cat.id);
                }}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        {!collapsed && (
          <div className="catalog-search panel-glass">
            <Search size={13} className="catalog-search-icon" />
            <input
              type="text"
              className="catalog-search-input"
              data-testid="catalog-search-input"
              placeholder={`Search ${CATALOG.length} items…`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search furniture catalog"
            />
            {searchQuery && (
              <button
                type="button"
                className="catalog-search-clear"
                onClick={() => setSearchQuery('')}
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          className="tray-collapse-btn panel-glass"
          onClick={onToggleCollapsed}
          title={collapsed ? 'Open Furniture Catalog' : 'Hide Catalog for Bigger View'}
        >
          {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          <span>{collapsed ? 'Catalog' : 'Hide'}</span>
        </button>
      </div>

      {!collapsed && (
        <div className="catalog-dock panel-glass">
          <div className="catalog-cards">
            {items.length === 0 ? (
              <div className="catalog-empty-hint">
                {trimmed
                  ? `No items matching "${searchQuery}" — try "puppy", "arch", "fan", or "rug"!`
                  : 'Tap the ♥ on any item card to save your favorites here!'}
              </div>
            ) : (
              items.map((item) => {
                const isFav = favorites.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="item-card"
                    data-testid={`catalog-item-${item.id}`}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('.item-fav-btn')) return;
                      ghostDragRef.current = {
                        catalogId: item.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        active: false,
                        suppressNextClick: false,
                      };
                    }}
                    onClick={() => {
                      if (ghostDragRef.current?.suppressNextClick) {
                        ghostDragRef.current = null;
                        return;
                      }
                      onSpawnItem(item.id);
                    }}
                    title={`Click to add or drag up into room — ${item.name} (Free)`}
                  >
                    <span
                      role="button"
                      tabIndex={-1}
                      className={`item-fav-btn ${isFav ? 'active' : ''}`}
                      data-testid={`fav-btn-${item.id}`}
                      onClick={(e) => toggleFavorite(item.id, e)}
                      title={isFav ? 'Remove from Favorites' : 'Save to Favorites'}
                    >
                      <Heart size={11} fill={isFav ? '#e06b5c' : 'none'} />
                    </span>
                    <span className="item-free-pill">FREE</span>
                    <img className="item-card-thumb" src={item.thumb} alt={item.name} draggable={false} />
                    <span className="item-card-name">{item.name}</span>
                  </button>
                );
              })
            )}
          </div>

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
              title="Customize Colors"
            >
              <Paintbrush size={18} />
            </button>
            <button
              type="button"
              className="action-pad-btn danger"
              disabled={!hasSelection}
              onClick={onDeleteSelected}
              title="Delete Selected (Del)"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
