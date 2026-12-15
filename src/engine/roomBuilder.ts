import * as THREE from 'three';
import { CATALOG_MAP } from '../data/catalog';
import { MOOD_CONFIGS } from '../data/surfaces';
import { LightingMood, PlacedItem, RoomState, WallSide } from '../store/types';
import { getFloorTexture, getWallTexture } from './textures';

export const WALL_THICKNESS = 0.20;
export const FLOOR_SLAB_HEIGHT = 0.22;

export interface OpeningObjectRef {
  uid: string;
  group: THREE.Group;
  blindsGroup?: THREE.Group;
  doorPivot?: THREE.Group;
  sunbeamMesh?: THREE.Mesh;
}

export interface BuiltRoom {
  group: THREE.Group;
  floorMesh: THREE.Mesh;
  wallHitNorth: THREE.Mesh;
  wallHitWest: THREE.Mesh;
  openingRefs: Map<string, OpeningObjectRef>;
  dispose: () => void;
}

interface CutoutInterval {
  item: PlacedItem;
  center: number; // along wall 0..wallLen
  width: number;
  bottom: number;
  top: number;
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/**
 * Builds an entire architectural wall (along local +X from 0..wallLen, thickness in -Z..0, height 0..wallH)
 * with TRUE geometric rectangular cutouts for all windows and doors placed on that wall!
 */
function buildWallWithCutouts(
  side: WallSide,
  wallLen: number,
  wallH: number,
  wallMat: THREE.Material,
  outerMat: THREE.Material,
  trimMat: THREE.Material,
  openings: PlacedItem[],
  mood: LightingMood,
  openingRefs: Map<string, OpeningObjectRef>
): THREE.Group {
  const wallGroup = new THREE.Group();
  const T = WALL_THICKNESS;

  // Convert opening items to non-overlapping sorted intervals along 0..wallLen
  const raw: CutoutInterval[] = [];
  for (const item of openings) {
    const def = CATALOG_MAP[item.catalogId];
    if (!def || def.placement !== 'opening') continue;
    const ow = Math.min(def.size[0], wallLen - 0.6);
    const oh = Math.min(def.size[1], wallH - 0.25);
    const bottom = def.id.startsWith('door_') ? 0.0 : Math.min(Math.max(0.4, item.y), wallH - oh - 0.18);
    const center = Math.max(ow / 2 + 0.25, Math.min(wallLen - ow / 2 - 0.25, item.wallPos ?? wallLen / 2));
    raw.push({ item, center, width: ow, bottom, top: bottom + oh });
  }
  raw.sort((a, b) => a.center - b.center);

  // Filter out overlapping openings cleanly so geometry never z-fights
  const valid: CutoutInterval[] = [];
  for (const iv of raw) {
    const prev = valid[valid.length - 1];
    if (!prev || iv.center - iv.width / 2 >= prev.center + prev.width / 2 + 0.08) {
      valid.push(iv);
    }
  }

  // Slice wall horizontally into solid full-height pillars & opening bays
  let cursor = 0;
  const addSolidBay = (x0: number, x1: number) => {
    const segW = x1 - x0;
    if (segW <= 0.005) return;
    const cx = (x0 + x1) / 2;
    // Main structural wall block (inner face at local z = 0, outer face at z = -T)
    wallGroup.add(makeBox(segW, wallH, T, [outerMat, outerMat, outerMat, outerMat, wallMat, outerMat], cx, wallH / 2, -T / 2));
    // Crisp interior baseboard along floor
    wallGroup.add(makeBox(segW, 0.13, 0.028, trimMat, cx, 0.065, 0.014, false, true));
  };

  for (const iv of valid) {
    const x0 = iv.center - iv.width / 2;
    const x1 = iv.center + iv.width / 2;
    addSolidBay(cursor, x0);

    // Below opening (window sill wall)
    if (iv.bottom > 0.02) {
      wallGroup.add(
        makeBox(iv.width, iv.bottom, T, [outerMat, outerMat, outerMat, outerMat, wallMat, outerMat], iv.center, iv.bottom / 2, -T / 2)
      );
      wallGroup.add(makeBox(iv.width, 0.13, 0.028, trimMat, iv.center, 0.065, 0.014, false, true));
    }
    // Header above opening
    const headH = wallH - iv.top;
    if (headH > 0.02) {
      wallGroup.add(
        makeBox(iv.width, headH, T, [outerMat, outerMat, outerMat, outerMat, wallMat, outerMat], iv.center, iv.top + headH / 2, -T / 2)
      );
    }

    // Build detailed 3D Window / Door assembly right inside the cutout!
    const ref = buildOpeningAssembly(iv, mood, side);
    wallGroup.add(ref.group);
    openingRefs.set(iv.item.uid, ref);

    cursor = x1;
  }
  addSolidBay(cursor, wallLen);

  // Subtle top wall crown cap (gives crisp architectural dollhouse rim!)
  wallGroup.add(makeBox(wallLen + 0.01, 0.026, T + 0.01, trimMat, wallLen / 2, wallH + 0.013, -T / 2, false, true));

  return wallGroup;
}

function buildOpeningAssembly(iv: CutoutInterval, mood: LightingMood, side: WallSide): OpeningObjectRef {
  const { item, center, width, bottom, top } = iv;
  const h = top - bottom;
  const T = WALL_THICKNESS;
  const moodCfg = MOOD_CONFIGS[mood];

  const group = new THREE.Group();
  group.position.set(center, bottom, 0);
  group.userData = { uid: item.uid, isOpening: true, wall: side };

  const frameHex = item.colors.frame || '#FAF5EB';
  const sillHex = item.colors.sill || item.colors.wood_main || '#BD8E5E';

  const frameMat = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.62 });
  const sillMat = new THREE.MeshStandardMaterial({ color: sillHex, roughness: 0.58 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#D6B16A', roughness: 0.3, metalness: 0.7 });

  const isDoor = item.catalogId.startsWith('door_');
  const isPatio = item.catalogId === 'door_patio';
  const isArch = item.catalogId === 'window_arch';
  const isWide = item.catalogId === 'window_wide';

  // Outer casing jambs & header
  const ft = 0.065;
  group.add(makeBox(ft, h, T + 0.04, frameMat, -width / 2 + ft / 2, h / 2, -T / 2));
  group.add(makeBox(ft, h, T + 0.04, frameMat, width / 2 - ft / 2, h / 2, -T / 2));
  group.add(makeBox(width + 0.04, ft, T + 0.04, frameMat, 0, h - ft / 2, -T / 2));

  // Sky / Exterior backdrop pane recessed inside the opening
  const skyMat = new THREE.MeshBasicMaterial({ color: moodCfg.skyColor });
  const glassMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#253359' : mood === 'golden' ? '#FFE2BF' : '#D5EEF9',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
  });

  const ref: OpeningObjectRef = { uid: item.uid, group };

  if (!isDoor) {
    // Protruding warm wooden window sill!
    group.add(makeBox(width + 0.14, 0.06, T + 0.12, sillMat, 0, 0.025, -T / 2 + 0.035));

    // Exterior sky view + tiny stars at night or warm clouds in morning!
    const skyPane = makeBox(width - ft * 1.6, h - ft * 1.4, 0.015, skyMat, 0, h / 2, -T + 0.015, false, false);
    group.add(skyPane);

    if (mood === 'night') {
      const starMat = new THREE.MeshBasicMaterial({ color: '#FFF6CC' });
      const stars = [
        [-0.28, 0.72], [0.22, 0.78], [-0.08, 0.62], [0.30, 0.55], [-0.22, 0.42],
      ];
      for (const [sx, sy] of stars) {
        const star = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), starMat);
        star.position.set(sx * width * 0.75, sy * h, -T + 0.03);
        group.add(star);
      }
    } else if (mood === 'morning' || mood === 'golden') {
      // Soft decorative sun/cloud hint outside
      const orbMat = new THREE.MeshBasicMaterial({ color: mood === 'golden' ? '#FFE6A8' : '#FFFFFF' });
      const orb = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), orbMat);
      orb.position.set(width * 0.18, h * 0.72, -T + 0.03);
      group.add(orb);
    }

    // Translucent glass pane
    group.add(makeBox(width - ft * 1.6, h - ft * 1.4, 0.014, glassMat, 0, h / 2, -T * 0.45, false, false));

    // Mullions
    if (isWide) {
      group.add(makeBox(0.038, h - ft * 1.4, 0.045, frameMat, -width / 6, h / 2, -T * 0.38));
      group.add(makeBox(0.038, h - ft * 1.4, 0.045, frameMat, width / 6, h / 2, -T * 0.38));
    } else if (isArch) {
      // Decorative rounded arch spandrel corners inside top of frame
      const cornerMat = frameMat;
      for (const sx of [-1, 1]) {
        const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, T + 0.02, 12), cornerMat);
        wedge.rotation.x = Math.PI / 2;
        wedge.position.set(sx * (width / 2 - 0.10), h - 0.12, -T / 2);
        wedge.scale.set(0.55, 1, 0.55);
        group.add(wedge);
      }
      group.add(makeBox(0.036, h - ft * 1.5, 0.04, frameMat, 0, h / 2, -T * 0.38));
      group.add(makeBox(width - ft * 1.5, 0.036, 0.04, frameMat, 0, h * 0.52, -T * 0.38));
    } else {
      group.add(makeBox(0.038, h - ft * 1.5, 0.045, frameMat, 0, h / 2, -T * 0.38));
      group.add(makeBox(width - ft * 1.5, 0.038, 0.045, frameMat, 0, h / 2, -T * 0.38));
    }

    // Interactive Slatted Blinds (open = compactly tucked near top; closed = lowered across window!)
    const blindsGroup = new THREE.Group();
    const slatCount = 10;
    const innerH = h - 0.14;
    const isClosed = Boolean(item.active);
    const dropFrac = isClosed ? 0.92 : 0.20;
    for (let i = 0; i < slatCount; i++) {
      const sy = h - 0.10 - (i / slatCount) * innerH * dropFrac;
      const slat = makeBox(width - ft * 2 - 0.02, 0.026, 0.038, sillMat, 0, sy, -0.02, false, false);
      slat.rotation.x = isClosed ? 0.15 : 0.55;
      blindsGroup.add(slat);
    }
    group.add(blindsGroup);
    ref.blindsGroup = blindsGroup;

    // Soft glowing sunlight patch cast onto floor when blinds are open during day/golden hour!
    if (!isClosed && mood !== 'night') {
      const beamGeo = new THREE.PlaneGeometry(width * 0.92, 1.35);
      const beamMat = new THREE.MeshBasicMaterial({
        color: mood === 'golden' ? '#FFCF88' : '#FFF7DA',
        transparent: true,
        opacity: mood === 'golden' ? 0.24 : 0.16,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, -bottom + 0.008, 0.78);
      beam.userData.ignoreBounds = true;
      beam.userData.ignoreRaycast = true;
      group.add(beam);
      ref.sunbeamMesh = beam;
    }
  } else {
    // Door assembly (Cozy Wood Door or French Patio Glass Door)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-width / 2 + ft, 0, -T * 0.35);
    const leafW = width - ft * 2;
    const leafH = h - ft;

    if (isPatio) {
      // Sky backdrop behind glass patio doors
      group.add(makeBox(leafW, leafH, 0.015, skyMat, 0, leafH / 2, -T + 0.015, false, false));
      const leaf = new THREE.Group();
      leaf.add(makeBox(leafW, leafH, 0.02, glassMat, leafW / 2, leafH / 2, 0, false, false));
      leaf.add(makeBox(0.055, leafH, 0.055, frameMat, leafW / 2, leafH / 2, 0.01));
      leaf.add(makeBox(leafW, 0.04, 0.05, frameMat, leafW / 2, leafH * 0.33, 0.01));
      leaf.add(makeBox(leafW, 0.04, 0.05, frameMat, leafW / 2, leafH * 0.66, 0.01));
      leaf.add(makeBox(0.02, 0.15, 0.04, metalMat, leafW / 2 - 0.06, 0.98, 0.04));
      leaf.add(makeBox(0.02, 0.15, 0.04, metalMat, leafW / 2 + 0.06, 0.98, 0.04));
      doorPivot.add(leaf);
    } else {
      const doorWood = new THREE.MeshStandardMaterial({ color: item.colors.wood_main || '#B8895A', roughness: 0.62 });
      const doorAccent = new THREE.MeshStandardMaterial({ color: '#966A40', roughness: 0.68 });
      // Dark hallway hint behind door when swung open
      group.add(makeBox(leafW, leafH, 0.015, new THREE.MeshBasicMaterial({ color: '#3E3631' }), 0, leafH / 2, -T + 0.015, false, false));
      doorPivot.add(makeBox(leafW, leafH, 0.055, doorWood, leafW / 2, leafH / 2, 0));
      doorPivot.add(makeBox(leafW - 0.22, 0.72, 0.02, doorAccent, leafW / 2, 1.42, 0.028));
      doorPivot.add(makeBox(leafW - 0.22, 0.64, 0.02, doorAccent, leafW / 2, 0.56, 0.028));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), metalMat);
      knob.position.set(leafW - 0.12, 0.96, 0.055);
      doorPivot.add(knob);
    }
    if (item.active) {
      doorPivot.rotation.y = Math.PI * 0.32;
    }
    group.add(doorPivot);
    ref.doorPivot = doorPivot;
  }

  // Ensure every interactive child carries uid for effortless raycast clicking (skip sunbeams!)
  group.traverse((ch) => {
    if (ch.userData.ignoreRaycast) return;
    ch.userData.uid = item.uid;
    ch.userData.isOpening = true;
  });

  return ref;
}

export function buildRoom(state: RoomState): BuiltRoom {
  const { width, depth, height } = state.dimensions;
  const T = WALL_THICKNESS;
  const H = FLOOR_SLAB_HEIGHT;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const openingRefs = new Map<string, OpeningObjectRef>();

  // 1. Raised Diorama Floor Platform (warm wood / tile top + clean architectural side rim)
  const floorTex = getFloorTexture(state.surfaces.floorId, width, depth, state.surfaces.floorColor);
  disposables.push(floorTex);
  const floorTopMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.02 });
  const slabSideMat = new THREE.MeshStandardMaterial({ color: '#D8BE9A', roughness: 0.72 });
  const slabRimMat = new THREE.MeshStandardMaterial({ color: state.surfaces.trimColor, roughness: 0.75 });
  disposables.push(floorTopMat, slabSideMat, slabRimMat);

  // Main floor slab extends under the two back walls so there are zero exposed gaps at the outer corner!
  const slabW = width + T;
  const slabD = depth + T;
  const floorGeo = new THREE.BoxGeometry(slabW, H, slabD);
  const floorMesh = new THREE.Mesh(floorGeo, [
    slabSideMat, slabSideMat, floorTopMat, slabSideMat, slabSideMat, slabSideMat,
  ]);
  floorMesh.position.set(-T / 2, -H / 2, -T / 2);
  floorMesh.receiveShadow = true;
  floorMesh.castShadow = true;
  floorMesh.name = 'RoomFloor';
  group.add(floorMesh);
  disposables.push(floorGeo);

  // Subtle chamfered cream under-plinth lip (matches reference diorama floating base!)
  const plinthGeo = new THREE.BoxGeometry(slabW + 0.06, 0.045, slabD + 0.06);
  const plinthMesh = new THREE.Mesh(plinthGeo, slabRimMat);
  plinthMesh.position.set(-T / 2, -H - 0.022, -T / 2);
  plinthMesh.receiveShadow = true;
  plinthMesh.castShadow = true;
  group.add(plinthMesh);
  disposables.push(plinthGeo);

  // 2. Wall Materials
  const wallTexN = getWallTexture(state.surfaces.wallNorthId, state.surfaces.wallColorNorth, width, height);
  const wallTexW = getWallTexture(state.surfaces.wallWestId, state.surfaces.wallColorWest, depth, height);
  disposables.push(wallTexN, wallTexW);

  const wallMatN = new THREE.MeshStandardMaterial({ map: wallTexN, roughness: 0.88 });
  const wallMatW = new THREE.MeshStandardMaterial({ map: wallTexW, roughness: 0.88 });
  const outerMat = new THREE.MeshStandardMaterial({ color: '#EAE1D2', roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: state.surfaces.trimColor, roughness: 0.68 });
  disposables.push(wallMatN, wallMatW, outerMat, trimMat);

  const northOpenings = state.items.filter((i) => i.wall === 'north' && CATALOG_MAP[i.catalogId]?.placement === 'opening');
  const westOpenings = state.items.filter((i) => i.wall === 'west' && CATALOG_MAP[i.catalogId]?.placement === 'opening');

  // North Wall: runs along X from -width/2 to +width/2 at Z = -depth/2, facing +Z
  const northWall = buildWallWithCutouts('north', width, height, wallMatN, outerMat, trimMat, northOpenings, state.mood, openingRefs);
  northWall.position.set(-width / 2, 0, -depth / 2);
  group.add(northWall);

  // West Wall: runs along Z from -depth/2 to +depth/2 at X = -width/2, facing +X
  // Local +X of wallGroup maps to world +Z when rotated by -Math.PI/2 around Y!
  // Wait: let's double check! Rotation Y by +Math.PI/2 maps local (1,0,0) -> (0,0,-1) and local (0,0,1) -> (1,0,0)!
  // Let's verify: local z=+1 (inward normal) -> world x=+1 (+X inward!) when rotY = +Math.PI/2!
  // And local x=+1 -> world z=-1. So placing it at (-width/2, 0, +depth/2) makes local x=0..depth map to world z=+depth/2..-depth/2!
  // Let's make wallPos = 0 start at the back corner (-depth/2) and increase toward front (+depth/2) for intuitive West wall coordinates!
  // Wait: if rotY = +Math.PI/2: world_z = origin_z - local_x. If we want local_x=0 at back corner (-depth/2), we just map wallPos in sceneEngine cleanly!
  // Even simpler: with rotY = +Math.PI/2 and origin at (-width/2, 0, +depth/2):
  //   local_x = 0 -> world (-width/2, 0, +depth/2) [front-left]
  //   local_x = depth -> world (-width/2, 0, -depth/2) [back corner]
  //   local_z = +1 -> world (+1, 0, 0) [inward into room!]
  const westWall = buildWallWithCutouts('west', depth, height, wallMatW, outerMat, trimMat, westOpenings, state.mood, openingRefs);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(-width / 2, 0, depth / 2);
  group.add(westWall);

  // Solid corner pillar bridging the outer L-corner cleanly at (-width/2 - T/2, height/2, -depth/2 - T/2)
  group.add(makeBox(T, height + 0.026, T, outerMat, -width / 2 - T / 2, (height + 0.026) / 2, -depth / 2 - T / 2));

  // Invisible raycast hit planes for wall placement & dragging
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitMat);
  const wallHitNorth = new THREE.Mesh(new THREE.PlaneGeometry(width, height), hitMat);
  wallHitNorth.position.set(0, height / 2, -depth / 2 + 0.005);
  wallHitNorth.name = 'WallHitNorth';
  group.add(wallHitNorth);

  const wallHitWest = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), hitMat);
  wallHitWest.rotation.y = Math.PI / 2;
  wallHitWest.position.set(-width / 2 + 0.005, height / 2, 0);
  wallHitWest.name = 'WallHitWest';
  group.add(wallHitWest);

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
    for (const d of disposables) d.dispose();
  };

  return { group, floorMesh, wallHitNorth, wallHitWest, openingRefs, dispose };
}

/**
 * Helper to convert (wall, wallPos, mountY) <-> world (x, y, z, rotY) consistently across RoomBuilder & SceneEngine!
 * - North wall: wallPos 0..width maps left (-width/2) -> right (+width/2), faces +Z (rotY = 0)
 * - West wall:  wallPos 0..depth maps front (+depth/2) -> back (-depth/2), faces +X (rotY = +PI/2)
 */
export function wallToWorld(
  wall: WallSide,
  wallPos: number,
  mountY: number,
  width: number,
  depth: number,
  inwardOffset = 0.03
): { x: number; y: number; z: number; rotY: number } {
  if (wall === 'north') {
    return {
      x: -width / 2 + wallPos,
      y: mountY,
      z: -depth / 2 + inwardOffset,
      rotY: 0,
    };
  } else {
    return {
      x: -width / 2 + inwardOffset,
      y: mountY,
      z: depth / 2 - wallPos,
      rotY: Math.PI / 2,
    };
  }
}
