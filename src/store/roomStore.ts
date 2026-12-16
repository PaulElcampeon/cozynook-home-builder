import { ROOM_PRESETS } from '../data/presets';
import { PlacedItem, RoomOp, RoomState, SavedRoomSlot } from './types';

const STORAGE_SLOTS_KEY = 'cozynook_saved_slots_v1';
const STORAGE_AUTOSAVE_KEY = 'cozynook_autosave_v1';
const MAX_HISTORY = 60;

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function applyOp(state: RoomState, op: RoomOp): RoomState {
  const next = deepClone(state);
  switch (op.type) {
    case 'LOAD_STATE':
      return deepClone(op.state);
    case 'SET_NAME':
      next.name = op.name;
      return next;
    case 'SET_DIMENSIONS': {
      next.dimensions = {
        width: clamp(op.dimensions.width ?? next.dimensions.width, 4.0, 10.0),
        depth: clamp(op.dimensions.depth ?? next.dimensions.depth, 4.0, 10.0),
        height: clamp(op.dimensions.height ?? next.dimensions.height, 2.6, 4.2),
      };
      const halfW = next.dimensions.width / 2 - 0.35;
      const halfD = next.dimensions.depth / 2 - 0.35;
      // Keep items cleanly inside resized bounds
      for (const item of next.items) {
        if (item.wall === 'north') {
          item.wallPos = clamp(item.wallPos ?? next.dimensions.width / 2, 0.55, next.dimensions.width - 0.55);
        } else if (item.wall === 'west') {
          item.wallPos = clamp(item.wallPos ?? next.dimensions.depth / 2, 0.55, next.dimensions.depth - 0.55);
        } else {
          item.x = clamp(item.x, -halfW, halfW);
          item.z = clamp(item.z, -halfD, halfD);
        }
      }
      return next;
    }
    case 'SET_SURFACES':
      next.surfaces = { ...next.surfaces, ...op.surfaces };
      return next;
    case 'SET_MOOD':
      next.mood = op.mood;
      return next;
    case 'SET_RAIN':
      next.rain = op.rain;
      return next;
    case 'SET_SETTING':
      next.setting = op.setting;
      return next;
    case 'PLACE_ITEM':
      next.items.push(deepClone(op.item));
      return next;
    case 'MOVE_ITEM': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        const dx = op.x - target.x;
        const dy = op.y - target.y;
        const dz = op.z - target.z;
        target.x = op.x;
        target.y = op.y;
        target.z = op.z;
        if (op.wall !== undefined) target.wall = op.wall;
        if (op.wallPos !== undefined) target.wallPos = op.wallPos;
        if (op.parentUid !== undefined) target.parentUid = op.parentUid || undefined;
        if (op.rotation !== undefined) target.rotation = op.rotation;
        // Move stacked children together with their parent table/shelf!
        if (!target.wall && (dx !== 0 || dy !== 0 || dz !== 0)) {
          for (const child of next.items) {
            if (child.parentUid === target.uid) {
              child.x += dx;
              child.y += dy;
              child.z += dz;
            }
          }
        }
      }
      return next;
    }
    case 'ROTATE_ITEM': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        target.rotation = op.rotation;
      }
      return next;
    }
    case 'SCALE_ITEM': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        target.scale = clamp(op.scale, 0.5, 2.0);
      }
      return next;
    }
    case 'UPDATE_ITEM_COLOR': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        target.colors = { ...target.colors, [op.slot]: op.hex };
      }
      return next;
    }
    case 'TOGGLE_ITEM_ACTIVE': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        target.active = op.active !== undefined ? op.active : !target.active;
      }
      return next;
    }
    case 'SET_ITEM_VARIANT': {
      const target = next.items.find((i) => i.uid === op.uid);
      if (target) {
        target.variant = op.variant;
      }
      return next;
    }
    case 'DELETE_ITEM': {
      next.items = next.items.filter((i) => i.uid !== op.uid);
      // Unparent any children that were on it (drop them to floor cleanly)
      for (const item of next.items) {
        if (item.parentUid === op.uid) {
          item.parentUid = undefined;
          item.y = 0;
        }
      }
      return next;
    }
    case 'CLEAR_ITEMS':
      next.items = [];
      return next;
  }
}

export function encodeRoomToHash(state: RoomState): string {
  try {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return 'room=' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeRoomFromHash(hash: string): RoomState | null {
  try {
    const clean = hash.replace(/^#/, '');
    if (!clean.startsWith('room=')) return null;
    const b64 = clean.slice(5).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const binary = atob(b64 + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as RoomState;
    if (parsed && parsed.dimensions && Array.isArray(parsed.items)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateUid(prefix = 'it'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

type Listener = (state: RoomState, lastOp?: RoomOp) => void;

class RoomStore {
  private state: RoomState;
  private past: RoomState[] = [];
  private future: RoomState[] = [];
  private listeners = new Set<Listener>();
  public readonly loadedFromAutosave: boolean = false;

  constructor() {
    // 1. Check URL share hash first
    const fromHash = typeof window !== 'undefined' ? decodeRoomFromHash(window.location.hash) : null;
    if (fromHash) {
      this.state = fromHash;
      return;
    }
    // 2. Check autosave
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_AUTOSAVE_KEY) : null;
      if (saved) {
        const parsed = JSON.parse(saved) as RoomState;
        if (parsed && parsed.dimensions && Array.isArray(parsed.items)) {
          this.state = parsed;
          this.loadedFromAutosave = true;
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    // 3. Default to the Cozy Living Room matching the reference aesthetic!
    this.state = deepClone(ROOM_PRESETS[0].state);
  }

  getState(): RoomState {
    return this.state;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  dispatch(op: RoomOp, recordHistory = true): void {
    if (recordHistory) {
      this.past.push(deepClone(this.state));
      if (this.past.length > MAX_HISTORY) this.past.shift();
      this.future = [];
    }
    this.state = applyOp(this.state, op);
    this.persistAutosave();
    for (const fn of this.listeners) fn(this.state, op);
  }

  /** Commit a snapshot onto undo stack before a live continuous drag starts */
  checkpoint(): void {
    this.past.push(deepClone(this.state));
    if (this.past.length > MAX_HISTORY) this.past.shift();
    this.future = [];
  }

  undo(): boolean {
    if (this.past.length === 0) return false;
    this.future.push(deepClone(this.state));
    this.state = this.past.pop()!;
    this.persistAutosave();
    for (const fn of this.listeners) fn(this.state);
    return true;
  }

  redo(): boolean {
    if (this.future.length === 0) return false;
    this.past.push(deepClone(this.state));
    this.state = this.future.pop()!;
    this.persistAutosave();
    for (const fn of this.listeners) fn(this.state);
    return true;
  }

  private persistAutosave(): void {
    try {
      localStorage.setItem(STORAGE_AUTOSAVE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
  }

  getSavedSlots(): SavedRoomSlot[] {
    try {
      const raw = localStorage.getItem(STORAGE_SLOTS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw) as SavedRoomSlot[];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  saveToSlot(name: string): SavedRoomSlot {
    const slots = this.getSavedSlots();
    const slot: SavedRoomSlot = {
      id: generateUid('save'),
      name: name.trim() || this.state.name || 'My Cozy Room',
      updatedAt: Date.now(),
      state: deepClone({ ...this.state, name: name.trim() || this.state.name }),
    };
    const nextSlots = [slot, ...slots].slice(0, 12);
    try {
      localStorage.setItem(STORAGE_SLOTS_KEY, JSON.stringify(nextSlots));
    } catch {
      // ignore
    }
    return slot;
  }

  deleteSlot(id: string): void {
    const slots = this.getSavedSlots().filter((s) => s.id !== id);
    try {
      localStorage.setItem(STORAGE_SLOTS_KEY, JSON.stringify(slots));
    } catch {
      // ignore
    }
  }

  findItem(uid: string | null): PlacedItem | undefined {
    if (!uid) return undefined;
    return this.state.items.find((i) => i.uid === uid);
  }
}

export const roomStore = new RoomStore();
