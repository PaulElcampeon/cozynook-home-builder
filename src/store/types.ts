export type WallSide = 'north' | 'west';

export type LightingMood = 'morning' | 'golden' | 'night';

export type ExteriorSetting =
  | 'garden'
  | 'forest'
  | 'street'
  | 'snow'
  | 'penthouse'
  | 'beach'
  | 'zen'
  | 'autumn'
  | 'desert'
  | 'sky_island';

export type PlacementKind = 'floor' | 'rug' | 'surface' | 'wall' | 'opening';

export type CategoryId =
  | 'seating'
  | 'tables'
  | 'storage'
  | 'lighting'
  | 'plants'
  | 'rugs'
  | 'wall_art'
  | 'openings'
  | 'clutter'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom';

export interface SurfaceRect {
  y: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MaterialSlotDef {
  slot: string;
  label: string;
  paletteKey: 'fabric' | 'wood' | 'accent' | 'ceramic' | 'plant' | 'cat' | 'appliance' | 'frame';
}

export interface CatalogItem {
  id: string;
  name: string;
  category: CategoryId;
  placement: PlacementKind;
  /** Approximate bounding footprint (width X, height Y, depth Z) in meters */
  size: [number, number, number];
  /** Model file path (omit for architectural openings built procedurally into walls) */
  model?: string;
  thumb: string;
  /** Default wall mounting elevation (center or bottom Y) for wall & opening items */
  defaultMountY?: number;
  /** Surfaces on top of this item where 'surface' clutter items can snap */
  surfaces?: SurfaceRect[];
  /** Material slots the user can customize with swatches */
  customizableSlots?: MaterialSlotDef[];
  /** Interactive behavior when clicked or toggled in inspector */
  interactive?: 'light' | 'blinds' | 'pet' | 'door' | 'fish' | 'water' | 'cook' | 'action' | 'motion' | 'art' | 'tv' | 'fan';
  /** Swaying botanical animation */
  sway?: boolean;
  /** Emits real light when turned on */
  lightOffset?: [number, number, number];
  lightColor?: string;
  lightIntensity?: number;
  lightDistance?: number;
}

export interface RoomDimensions {
  width: number;  // X span in meters (4..10)
  depth: number;  // Z span in meters (4..10)
  height: number; // Y wall height in meters (2.6..4.2)
}

export interface RoomSurfaces {
  floorId: string;
  floorColor?: string;
  wallNorthId: string;
  wallWestId: string;
  wallColorNorth: string;
  wallColorWest: string;
  trimColor: string;
}

export interface PlacedItem {
  uid: string;
  catalogId: string;
  /** World X (or distance along wall for wall/opening items) */
  x: number;
  /** World Y (0 for floor/rug, tabletop Y for stacked clutter, mount Y for wall/opening) */
  y: number;
  /** World Z */
  z: number;
  /** Y rotation in radians (snapped or 90-deg steps) */
  rotation: number;
  /** Optional uniform XZ scale override (used for resizable rugs: 0.5..2.0) */
  scale?: number;
  /** Which wall if wall-mounted or opening */
  wall?: WallSide;
  /** Distance from left edge of wall (in meters, 0..wallLength) when wall-mounted/opening */
  wallPos?: number;
  /** Semantic material slot hex overrides */
  colors: Record<string, string>;
  /** Interactive toggle state (e.g., lamp on=true, blinds closed=true, door open=true) */
  active?: boolean;
  /** Optional artwork painting index (0..5) or TV channel index (0..3) */
  variant?: number;
  /** Optional parent item UID when stacked on a table/shelf */
  parentUid?: string;
}

export interface RoomState {
  name: string;
  dimensions: RoomDimensions;
  surfaces: RoomSurfaces;
  mood: LightingMood;
  rain?: boolean;
  setting?: ExteriorSetting;
  items: PlacedItem[];
}

/**
 * Event-sourced operations for RoomState.
 * Designed so Undo/Redo, URL Sharing, and future Cloudflare Durable Objects
 * 2-player real-time WebSocket co-op all speak the exact same op protocol!
 */
export type RoomOp =
  | { type: 'LOAD_STATE'; state: RoomState }
  | { type: 'SET_NAME'; name: string }
  | { type: 'SET_DIMENSIONS'; dimensions: Partial<RoomDimensions> }
  | { type: 'SET_SURFACES'; surfaces: Partial<RoomSurfaces> }
  | { type: 'SET_MOOD'; mood: LightingMood }
  | { type: 'SET_RAIN'; rain: boolean }
  | { type: 'SET_SETTING'; setting: ExteriorSetting }
  | { type: 'PLACE_ITEM'; item: PlacedItem }
  | { type: 'MOVE_ITEM'; uid: string; x: number; y: number; z: number; wall?: WallSide; wallPos?: number; parentUid?: string; rotation?: number }
  | { type: 'ROTATE_ITEM'; uid: string; rotation: number }
  | { type: 'SCALE_ITEM'; uid: string; scale: number }
  | { type: 'UPDATE_ITEM_COLOR'; uid: string; slot: string; hex: string }
  | { type: 'TOGGLE_ITEM_ACTIVE'; uid: string; active?: boolean }
  | { type: 'SET_ITEM_VARIANT'; uid: string; variant: number }
  | { type: 'DELETE_ITEM'; uid: string }
  | { type: 'CLEAR_ITEMS' };

export interface SavedRoomSlot {
  id: string;
  name: string;
  updatedAt: number;
  state: RoomState;
}
