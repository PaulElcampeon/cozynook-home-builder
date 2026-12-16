import * as THREE from 'three';
import { CATALOG_MAP } from '../data/catalog';
import { PlacedItem, RoomState } from '../store/types';

export interface ObstacleRect {
  uid: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  height: number;
  cos: number;
  sin: number;
}

const CELL_SIZE = 0.24;
const CAT_RADIUS = 0.16;

/** Collect all solid floor-blocking furniture obstacles (excludes rugs, wall decor, and elevated clutter). */
export function buildFloorObstacles(state: RoomState, excludeUid?: string): ObstacleRect[] {
  const obs: ObstacleRect[] = [];
  for (const item of state.items) {
    if (item.uid === excludeUid || item.wall || item.parentUid) continue;
    const def = CATALOG_MAP[item.catalogId];
    if (!def) continue;
    if (def.placement === 'rug' || def.placement === 'wall' || def.placement === 'opening') continue;
    // Ceiling fixtures hang overhead (>2.2m) — never block floor walking!
    if (item.catalogId === 'ceiling_fan' || item.catalogId === 'pendant_lamp') continue;
    // Interior Archway has an open walkthrough center — only its left & right piers block floor walking!
    if (item.catalogId === 'divider_arch') {
      const cos = Math.cos(item.rotation);
      const sin = Math.sin(item.rotation);
      for (const localX of [-0.71, 0.71]) {
        obs.push({
          uid: item.uid,
          cx: item.x + localX * cos,
          cz: item.z - localX * sin,
          halfW: 0.19,
          halfD: 0.10,
          height: def.size[1],
          cos,
          sin,
        });
      }
      continue;
    }
    const halfW = def.size[0] / 2;
    const halfD = def.size[2] / 2;
    obs.push({
      uid: item.uid,
      cx: item.x,
      cz: item.z,
      halfW,
      halfD,
      height: def.size[1],
      cos: Math.cos(item.rotation),
      sin: Math.sin(item.rotation),
    });
  }
  return obs;
}

export function pointHitsObstacle(x: number, z: number, ob: ObstacleRect, pad = CAT_RADIUS): boolean {
  const dx = x - ob.cx;
  const dz = z - ob.cz;
  // Exact inverse Three.js Y-rotation (World -> Local)
  const lx = dx * ob.cos - dz * ob.sin;
  const lz = dx * ob.sin + dz * ob.cos;
  return Math.abs(lx) < ob.halfW + pad && Math.abs(lz) < ob.halfD + pad;
}

export function isWalkableFloor(
  x: number,
  z: number,
  state: RoomState,
  obstacles: ObstacleRect[],
  pad = CAT_RADIUS,
  ignoreObstacleUid?: string
): boolean {
  const margin = 0.30;
  if (Math.abs(x) > state.dimensions.width / 2 - margin) return false;
  if (Math.abs(z) > state.dimensions.depth / 2 - margin) return false;
  for (const ob of obstacles) {
    if (ob.uid === ignoreObstacleUid) continue;
    if (pointHitsObstacle(x, z, ob, pad)) return false;
  }
  return true;
}

/** Check if a jump segment (from -> to) with parabolic peak stays clear of all unrelated obstacles! */
export function isJumpArcClear(
  from: THREE.Vector3,
  to: THREE.Vector3,
  arcHeight: number,
  obstacles: ObstacleRect[],
  ignoreUids: Set<string>
): boolean {
  const samples = 10;
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const x = THREE.MathUtils.lerp(from.x, to.x, t);
    const z = THREE.MathUtils.lerp(from.z, to.z, t);
    const y = THREE.MathUtils.lerp(from.y, to.y, t) + Math.sin(t * Math.PI) * arcHeight;
    for (const ob of obstacles) {
      if (ignoreUids.has(ob.uid)) continue;
      if (pointHitsObstacle(x, z, ob, 0.10) && y < ob.height + 0.14) {
        return false;
      }
    }
  }
  return true;
}

/** Find the closest unobstructed walkable floor point right around a piece of furniture (checks all sides!). */
export function findClearFloorSpotAround(
  item: PlacedItem,
  preferNear: THREE.Vector3,
  state: RoomState,
  obstacles: ObstacleRect[]
): THREE.Vector3 | null {
  const def = CATALOG_MAP[item.catalogId];
  if (!def) return null;
  const hw = def.size[0] / 2 + 0.28;
  const hd = def.size[2] / 2 + 0.28;
  const cos = Math.cos(item.rotation);
  const sin = Math.sin(item.rotation);

  // Sample 12 perimeter candidates around the furniture footprint (front, sides, corners, back)
  const localCandidates: [number, number][] = [
    [0, hd],
    [-hw * 0.55, hd],
    [hw * 0.55, hd],
    [hw, 0],
    [-hw, 0],
    [hw, hd * 0.65],
    [-hw, hd * 0.65],
    [hw, -hd * 0.55],
    [-hw, -hd * 0.55],
    [0, -hd],
    [0, hd + 0.28],
    [hw + 0.25, 0],
    [-hw - 0.25, 0],
  ];

  let best: THREE.Vector3 | null = null;
  let bestDist = Infinity;

  for (const [lx, lz] of localCandidates) {
    // Exact Three.js Y-rotation (Local -> World)
    const wx = item.x + lx * cos + lz * sin;
    const wz = item.z - lx * sin + lz * cos;
    if (!isWalkableFloor(wx, wz, state, obstacles, CAT_RADIUS)) continue;
    const d = Math.hypot(wx - preferNear.x, wz - preferNear.z);
    if (d < bestDist) {
      bestDist = d;
      best = new THREE.Vector3(wx, 0.025, wz);
    }
  }
  return best;
}

/** Find the closest walkable floor spot around an arbitrary world position (e.g., if cat was manually dropped near furniture). */
export function findNearestWalkableFloor(
  origin: THREE.Vector3,
  state: RoomState,
  obstacles: ObstacleRect[]
): THREE.Vector3 | null {
  if (isWalkableFloor(origin.x, origin.z, state, obstacles)) {
    return new THREE.Vector3(origin.x, 0.025, origin.z);
  }
  for (let r = 0.28; r <= 2.2; r += 0.24) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const wx = origin.x + Math.cos(ang) * r;
      const wz = origin.z + Math.sin(ang) * r;
      if (isWalkableFloor(wx, wz, state, obstacles)) {
        return new THREE.Vector3(wx, 0.025, wz);
      }
    }
  }
  return null;
}

function hasLineOfSight(
  a: THREE.Vector3,
  b: THREE.Vector3,
  state: RoomState,
  obstacles: ObstacleRect[]
): boolean {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(2, Math.ceil(dist / 0.14));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    if (!isWalkableFloor(x, z, state, obstacles, CAT_RADIUS * 0.92)) return false;
  }
  return true;
}

/**
 * Fast 2D A* pathfinder with string-pulling smoothing.
 * Returns a clean list of floor waypoints (excluding start, including goal), or null if unreachable!
 */
export function findFloorPath(
  start: THREE.Vector3,
  goal: THREE.Vector3,
  state: RoomState,
  obstacles: ObstacleRect[]
): THREE.Vector3[] | null {
  if (Math.hypot(goal.x - start.x, goal.z - start.z) < 0.18) {
    return [new THREE.Vector3(goal.x, 0.025, goal.z)];
  }
  // Fast path: straight unobstructed line of sight!
  if (hasLineOfSight(start, goal, state, obstacles)) {
    return [new THREE.Vector3(goal.x, 0.025, goal.z)];
  }

  const w = state.dimensions.width;
  const d = state.dimensions.depth;
  const cols = Math.max(4, Math.floor(w / CELL_SIZE));
  const rows = Math.max(4, Math.floor(d / CELL_SIZE));

  const toGrid = (x: number, z: number): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor((x + w / 2) / CELL_SIZE))),
    Math.max(0, Math.min(rows - 1, Math.floor((z + d / 2) / CELL_SIZE))),
  ];
  const toWorld = (gx: number, gz: number) =>
    new THREE.Vector3(-w / 2 + (gx + 0.5) * CELL_SIZE, 0.025, -d / 2 + (gz + 0.5) * CELL_SIZE);

  const [sx, sz] = toGrid(start.x, start.z);
  const [ex, ez] = toGrid(goal.x, goal.z);

  // Precompute walkable grid
  const walkable = new Uint8Array(cols * rows);
  for (let gz = 0; gz < rows; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const wp = toWorld(gx, gz);
      walkable[gz * cols + gx] = isWalkableFloor(wp.x, wp.z, state, obstacles) ? 1 : 0;
    }
  }
  // Ensure start & goal cells are traversable
  walkable[sz * cols + sx] = 1;
  walkable[ez * cols + ex] = 1;

  const key = (x: number, z: number) => z * cols + x;
  const startK = key(sx, sz);
  const goalK = key(ex, ez);

  const gScore = new Float32Array(cols * rows).fill(Infinity);
  const fScore = new Float32Array(cols * rows).fill(Infinity);
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);
  const open: number[] = [startK];

  gScore[startK] = 0;
  fScore[startK] = Math.hypot(ex - sx, ez - sz);

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  while (open.length > 0) {
    // Pop lowest fScore
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestIdx]]) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    if (curr === goalK) {
      // Reconstruct raw grid path
      const raw: THREE.Vector3[] = [];
      let c = curr;
      while (c !== -1 && c !== startK) {
        const cx = c % cols;
        const cz = Math.floor(c / cols);
        raw.push(toWorld(cx, cz));
        c = cameFrom[c];
      }
      raw.reverse();
      if (raw.length > 0) raw[raw.length - 1].set(goal.x, 0.025, goal.z);
      else raw.push(new THREE.Vector3(goal.x, 0.025, goal.z));

      // String-pulling path smoothing so the cat walks in sleek natural lines instead of jagged grid steps!
      const smoothed: THREE.Vector3[] = [];
      let anchor = new THREE.Vector3(start.x, 0.025, start.z);
      let idx = 0;
      while (idx < raw.length) {
        let furthest = idx;
        for (let probe = raw.length - 1; probe > idx; probe--) {
          if (hasLineOfSight(anchor, raw[probe], state, obstacles)) {
            furthest = probe;
            break;
          }
        }
        smoothed.push(raw[furthest]);
        anchor = raw[furthest];
        idx = furthest + 1;
      }
      return smoothed;
    }

    closed[curr] = 1;
    const cx = curr % cols;
    const cz = Math.floor(curr / cols);

    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nk = key(nx, nz);
      if (closed[nk] || !walkable[nk]) continue;
      // Prevent diagonal corner-cutting through solid furniture!
      if (dx !== 0 && dz !== 0) {
        if (!walkable[key(cx + dx, cz)] || !walkable[key(cx, cz + dz)]) continue;
      }
      const tentative = gScore[curr] + cost;
      if (tentative < gScore[nk]) {
        cameFrom[nk] = curr;
        gScore[nk] = tentative;
        fScore[nk] = tentative + Math.hypot(ex - nx, ez - nz);
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }

  return null;
}
