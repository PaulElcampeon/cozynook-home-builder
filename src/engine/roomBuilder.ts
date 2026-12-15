import * as THREE from 'three';
import { CATALOG_MAP } from '../data/catalog';
import { LightingMood, PlacedItem, RoomState, WallSide } from '../store/types';
import {
  createRainGlassTexture,
  createWindowSkyTexture,
  getContactShadowTexture,
  getEdgeAOTexture,
  getFloorTexture,
  getSoftDotTexture,
  getWallTexture,
} from './textures';

export const WALL_THICKNESS = 0.20;
export const FLOOR_SLAB_HEIGHT = 0.22;

export interface OpeningObjectRef {
  uid: string;
  group: THREE.Group;
  blindsGroup?: THREE.Group;
  doorPivot?: THREE.Group;
  sunbeamMesh?: THREE.Mesh;
  skyTex?: THREE.CanvasTexture;
  rainTex?: THREE.CanvasTexture;
  twinkleStars?: THREE.Mesh[];
  dustMotes?: THREE.Points;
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
  rain: boolean,
  openingRefs: Map<string, OpeningObjectRef>,
  disposables: Array<{ dispose: () => void }>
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
    const ref = buildOpeningAssembly(iv, mood, rain, side, disposables);
    wallGroup.add(ref.group);
    openingRefs.set(iv.item.uid, ref);

    cursor = x1;
  }
  addSolidBay(cursor, wallLen);

  // Subtle top wall crown cap (gives crisp architectural dollhouse rim!)
  wallGroup.add(makeBox(wallLen + 0.01, 0.026, T + 0.01, trimMat, wallLen / 2, wallH + 0.013, -T / 2, false, true));

  return wallGroup;
}

function buildOpeningAssembly(
  iv: CutoutInterval,
  mood: LightingMood,
  rain: boolean,
  side: WallSide,
  disposables: Array<{ dispose: () => void }>
): OpeningObjectRef {
  const { item, center, width, bottom, top } = iv;
  const h = top - bottom;
  const T = WALL_THICKNESS;

  const group = new THREE.Group();
  group.position.set(center, bottom, 0);
  group.userData = { uid: item.uid, isOpening: true, wall: side };

  const frameHex = item.colors.frame || '#FAF5EB';
  const sillHex = item.colors.sill || item.colors.wood_main || '#BD8E5E';

  const frameMat = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.62 });
  const sillMat = new THREE.MeshStandardMaterial({ color: sillHex, roughness: 0.58 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#D6B16A', roughness: 0.3, metalness: 0.7 });
  disposables.push(frameMat, sillMat, metalMat);

  const isDoor = item.catalogId.startsWith('door_');
  const isPatio = item.catalogId === 'door_patio';
  const isArch = item.catalogId === 'window_arch';
  const isWide = item.catalogId === 'window_wide';

  // Outer casing jambs & header
  const ft = 0.065;
  group.add(makeBox(ft, h, T + 0.04, frameMat, -width / 2 + ft / 2, h / 2, -T / 2));
  group.add(makeBox(ft, h, T + 0.04, frameMat, width / 2 - ft / 2, h / 2, -T / 2));
  group.add(makeBox(width + 0.04, ft, T + 0.04, frameMat, 0, h - ft / 2, -T / 2));

  // Living scrolling Sky / Exterior panorama recessed inside the opening
  const skyTex = createWindowSkyTexture(mood, rain);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
  disposables.push(skyTex, skyMat);

  const glassMat = new THREE.MeshStandardMaterial({
    color: rain
      ? mood === 'night' ? '#243554' : '#AFC4D6'
      : mood === 'night' ? '#253359' : mood === 'golden' ? '#FFE2BF' : '#D5EEF9',
    roughness: rain ? 0.18 : 0.10,
    metalness: 0.1,
    transparent: true,
    opacity: rain ? 0.48 : 0.38,
  });
  disposables.push(glassMat);

  const ref: OpeningObjectRef = { uid: item.uid, group, skyTex };

  if (!isDoor) {
    // Protruding warm wooden window sill!
    group.add(makeBox(width + 0.14, 0.06, T + 0.12, sillMat, 0, 0.025, -T / 2 + 0.035));

    // Exterior sky view with drifting clouds / sunset / night sky!
    const innerW = width - ft * 1.6;
    const innerH = h - ft * 1.4;
    const skyPane = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), skyMat);
    skyPane.position.set(0, h / 2, -T + 0.02);
    group.add(skyPane);

    if (mood === 'night' && !rain) {
      // Soft glowing moon + twinkling 3D stars inside the window recess
      const moonMat = new THREE.MeshBasicMaterial({ color: '#FFF4C4' });
      const moon = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), moonMat);
      moon.position.set(width * 0.20, h * 0.74, -T + 0.026);
      group.add(moon);
      disposables.push(moonMat);

      const twinkleStars: THREE.Mesh[] = [];
      const stars = [
        [-0.28, 0.72], [0.06, 0.80], [-0.10, 0.58], [0.28, 0.52], [-0.24, 0.42],
      ];
      for (const [sx, sy] of stars) {
        const sMat = new THREE.MeshBasicMaterial({ color: '#FFF8D6', transparent: true, opacity: 0.9 });
        const star = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), sMat);
        star.position.set(sx * width * 0.72, sy * h, -T + 0.028);
        group.add(star);
        twinkleStars.push(star);
        disposables.push(sMat);
      }
      ref.twinkleStars = twinkleStars;
    } else if (!rain && (mood === 'morning' || mood === 'golden')) {
      // Subtle sun glow orb behind drifting clouds
      const orbMat = new THREE.MeshBasicMaterial({
        color: mood === 'golden' ? '#FFE194' : '#FFFDF0',
        transparent: true,
        opacity: mood === 'golden' ? 0.85 : 0.65,
      });
      const orb = new THREE.Mesh(new THREE.CircleGeometry(mood === 'golden' ? 0.16 : 0.12, 18), orbMat);
      orb.position.set(width * 0.20, h * (mood === 'golden' ? 0.45 : 0.74), -T + 0.024);
      group.add(orb);
      disposables.push(orbMat);
    }

    // Translucent glass pane
    group.add(makeBox(innerW, innerH, 0.014, glassMat, 0, h / 2, -T * 0.45, false, false));

    // Animated raindrop glass overlay when Cozy Rain is active!
    if (rain) {
      const rainTex = createRainGlassTexture();
      const rainMat = new THREE.MeshBasicMaterial({
        map: rainTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const rainPane = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), rainMat);
      rainPane.position.set(0, h / 2, -T * 0.40);
      rainPane.userData.ignoreBounds = true;
      rainPane.userData.ignoreRaycast = true;
      group.add(rainPane);
      ref.rainTex = rainTex;
      disposables.push(rainTex, rainMat);
    }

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
    const innerBlindsH = h - 0.14;
    const isClosed = Boolean(item.active);
    const dropFrac = isClosed ? 0.92 : 0.20;
    for (let i = 0; i < slatCount; i++) {
      const sy = h - 0.10 - (i / slatCount) * innerBlindsH * dropFrac;
      const slat = makeBox(width - ft * 2 - 0.02, 0.026, 0.038, sillMat, 0, sy, -0.02, false, false);
      slat.rotation.x = isClosed ? 0.15 : 0.55;
      blindsGroup.add(slat);
    }
    group.add(blindsGroup);
    ref.blindsGroup = blindsGroup;

    // Soft glowing sunlight patch + floating golden dust motes when blinds are open & not raining!
    if (!isClosed && !rain && mood !== 'night') {
      const beamGeo = new THREE.PlaneGeometry(width * 0.92, 1.35);
      const beamMat = new THREE.MeshBasicMaterial({
        color: mood === 'golden' ? '#FFCF88' : '#FFF7DA',
        transparent: true,
        opacity: mood === 'golden' ? 0.24 : 0.15,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, -bottom + 0.009, 0.78);
      beam.userData.ignoreBounds = true;
      beam.userData.ignoreRaycast = true;
      group.add(beam);
      ref.sunbeamMesh = beam;
      disposables.push(beamMat);

      // Floating warm dust motes dancing gently in the sunlight shaft
      const moteCount = 14;
      const positions = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * width * 0.85;
        positions[i * 3 + 1] = -bottom + 0.18 + Math.random() * (bottom + h * 0.65);
        positions[i * 3 + 2] = 0.18 + Math.random() * 1.15;
      }
      const moteGeo = new THREE.BufferGeometry();
      moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const moteMat = new THREE.PointsMaterial({
        map: getSoftDotTexture(),
        color: mood === 'golden' ? '#FFE2A8' : '#FFFBF0',
        size: 6.5,
        sizeAttenuation: false,
        transparent: true,
        opacity: mood === 'golden' ? 0.72 : 0.56,
        depthWrite: false,
      });
      const motes = new THREE.Points(moteGeo, moteMat);
      motes.userData.ignoreBounds = true;
      motes.userData.ignoreRaycast = true;
      motes.userData.basePositions = new Float32Array(positions);
      group.add(motes);
      ref.dustMotes = motes;
      disposables.push(moteGeo, moteMat);
    }
  } else {
    // Door assembly (Cozy Wood Door or French Patio Glass Door)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-width / 2 + ft, 0, -T * 0.35);
    const leafW = width - ft * 2;
    const leafH = h - ft;

    if (isPatio) {
      // Sky backdrop behind glass patio doors
      const patioSky = new THREE.Mesh(new THREE.PlaneGeometry(leafW, leafH), skyMat);
      patioSky.position.set(0, leafH / 2, -T + 0.02);
      group.add(patioSky);
      const leaf = new THREE.Group();
      leaf.add(makeBox(leafW, leafH, 0.02, glassMat, leafW / 2, leafH / 2, 0, false, false));
      if (rain) {
        const rainTex = createRainGlassTexture();
        const rainMat = new THREE.MeshBasicMaterial({
          map: rainTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        const rainPane = new THREE.Mesh(new THREE.PlaneGeometry(leafW, leafH), rainMat);
        rainPane.position.set(leafW / 2, leafH / 2, 0.015);
        rainPane.userData.ignoreBounds = true;
        rainPane.userData.ignoreRaycast = true;
        leaf.add(rainPane);
        ref.rainTex = rainTex;
        disposables.push(rainTex, rainMat);
      }
      leaf.add(makeBox(0.055, leafH, 0.055, frameMat, leafW / 2, leafH / 2, 0.01));
      leaf.add(makeBox(leafW, 0.04, 0.05, frameMat, leafW / 2, leafH * 0.33, 0.01));
      leaf.add(makeBox(leafW, 0.04, 0.05, frameMat, leafW / 2, leafH * 0.66, 0.01));
      leaf.add(makeBox(0.02, 0.15, 0.04, metalMat, leafW / 2 - 0.06, 0.98, 0.04));
      leaf.add(makeBox(0.02, 0.15, 0.04, metalMat, leafW / 2 + 0.06, 0.98, 0.04));
      doorPivot.add(leaf);
    } else {
      const doorWood = new THREE.MeshStandardMaterial({ color: item.colors.wood_main || '#B8895A', roughness: 0.62 });
      const doorAccent = new THREE.MeshStandardMaterial({ color: '#966A40', roughness: 0.68 });
      const hallMat = new THREE.MeshBasicMaterial({ color: '#3E3631' });
      disposables.push(doorWood, doorAccent, hallMat);
      // Dark hallway hint behind door when swung open
      group.add(makeBox(leafW, leafH, 0.015, hallMat, 0, leafH / 2, -T + 0.015, false, false));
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

  const rain = Boolean(state.rain);

  // North Wall: runs along X from -width/2 to +width/2 at Z = -depth/2, facing +Z
  const northWall = buildWallWithCutouts('north', width, height, wallMatN, outerMat, trimMat, northOpenings, state.mood, rain, openingRefs, disposables);
  northWall.position.set(-width / 2, 0, -depth / 2);
  group.add(northWall);

  // West Wall: runs along Z from -depth/2 to +depth/2 at X = -width/2, facing +X
  const westWall = buildWallWithCutouts('west', depth, height, wallMatW, outerMat, trimMat, westOpenings, state.mood, rain, openingRefs, disposables);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(-width / 2, 0, depth / 2);
  group.add(westWall);

  // Solid corner pillar bridging the outer L-corner cleanly at (-width/2 - T/2, height/2, -depth/2 - T/2)
  group.add(makeBox(T, height + 0.026, T, outerMat, -width / 2 - T / 2, (height + 0.026) / 2, -depth / 2 - T / 2));

  // 3. Soft Architectural Ambient Occlusion (floor-wall contact + inner wall corner crease + plinth studio shadow)
  const aoMat = new THREE.MeshBasicMaterial({
    map: getEdgeAOTexture(),
    transparent: true,
    opacity: state.mood === 'night' ? 0.68 : 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(aoMat);

  const floorAoDepth = 0.54;
  // North floor-wall AO strip (dark edge at z = -depth/2, fades into +Z)
  const aoFloorNorth = new THREE.Mesh(new THREE.PlaneGeometry(width, floorAoDepth), aoMat);
  aoFloorNorth.rotation.x = -Math.PI / 2;
  aoFloorNorth.position.set(0, 0.0035, -depth / 2 + floorAoDepth / 2);
  aoFloorNorth.userData.ignoreBounds = true;
  aoFloorNorth.userData.ignoreRaycast = true;
  group.add(aoFloorNorth);

  // West floor-wall AO strip (dark edge at x = -width/2, fades into +X)
  const aoFloorWest = new THREE.Mesh(new THREE.PlaneGeometry(depth, floorAoDepth), aoMat);
  aoFloorWest.rotation.order = 'YXZ';
  aoFloorWest.rotation.y = Math.PI / 2;
  aoFloorWest.rotation.x = -Math.PI / 2;
  aoFloorWest.position.set(-width / 2 + floorAoDepth / 2, 0.0036, 0);
  aoFloorWest.userData.ignoreBounds = true;
  aoFloorWest.userData.ignoreRaycast = true;
  group.add(aoFloorWest);

  // Inner corner vertical AO crease along North & West walls
  const creaseW = 0.34;
  const aoCornerNorth = new THREE.Mesh(new THREE.PlaneGeometry(height, creaseW), aoMat);
  aoCornerNorth.rotation.z = Math.PI / 2;
  aoCornerNorth.position.set(-width / 2 + creaseW / 2, height / 2, -depth / 2 + 0.005);
  aoCornerNorth.userData.ignoreBounds = true;
  aoCornerNorth.userData.ignoreRaycast = true;
  group.add(aoCornerNorth);

  const aoCornerWest = new THREE.Mesh(new THREE.PlaneGeometry(height, creaseW), aoMat);
  aoCornerWest.rotation.order = 'YXZ';
  aoCornerWest.rotation.y = Math.PI / 2;
  aoCornerWest.rotation.z = -Math.PI / 2;
  aoCornerWest.position.set(-width / 2 + 0.005, height / 2, -depth / 2 + creaseW / 2);
  aoCornerWest.userData.ignoreBounds = true;
  aoCornerWest.userData.ignoreRaycast = true;
  group.add(aoCornerWest);

  // Soft studio drop shadow directly underneath the floating diorama plinth
  const plinthShadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: state.mood === 'night' ? 0.55 : 0.42,
    depthWrite: false,
  });
  const plinthShadow = new THREE.Mesh(new THREE.PlaneGeometry(slabW * 1.18, slabD * 1.18), plinthShadowMat);
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(-T / 2 + 0.14, -H - 0.0455, -T / 2 + 0.14);
  plinthShadow.userData.ignoreBounds = true;
  plinthShadow.userData.ignoreRaycast = true;
  group.add(plinthShadow);
  disposables.push(plinthShadowMat);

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
