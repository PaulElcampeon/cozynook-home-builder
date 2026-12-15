import * as THREE from 'three';
import { ExteriorSetting, LightingMood, RoomState } from '../store/types';
import { FLOOR_SLAB_HEIGHT, WALL_THICKNESS } from './roomBuilder';
import { getContactShadowTexture, getSoftDotTexture } from './textures';

export const EXTERIOR_SETTINGS: { id: ExteriorSetting; label: string; emoji: string }[] = [
  { id: 'garden', label: 'Garden', emoji: '🏡' },
  { id: 'forest', label: 'Forest', emoji: '🌲' },
  { id: 'street', label: 'Busy Street', emoji: '🏙️' },
  { id: 'snow', label: 'Snowy Peaks', emoji: '🏔️' },
  { id: 'penthouse', label: 'Penthouse', emoji: '🌆' },
];

export interface AnimatedTree {
  crown: THREE.Object3D;
  phase: number;
  amp: number;
}

export interface AnimatedButterfly {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
}

export interface AnimatedCar {
  group: THREE.Group;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
}

export interface AnimatedCloud {
  group: THREE.Group;
  minX: number;
  maxX: number;
  speed: number;
  baseY: number;
  phase: number;
}

export interface BuiltExterior {
  group: THREE.Group;
  trees: AnimatedTree[];
  butterflies: AnimatedButterfly[];
  cars: AnimatedCar[];
  clouds: AnimatedCloud[];
  fireflies?: THREE.Points;
  snowFlakes?: THREE.Points;
  rainLines?: THREE.LineSegments;
  rainBounds?: { minX: number; maxX: number; minZ: number; maxZ: number; houseMinX: number; houseMaxX: number; houseMinZ: number; houseMaxZ: number };
  dispose: () => void;
}

function makeSpeckledTexture(baseHex: string, dotHex: string, lightHex: string, repeat = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 320; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.5 + rand() * 4.5;
    ctx.fillStyle = i % 3 === 0 ? lightHex : dotHex;
    ctx.globalAlpha = 0.24 + rand() * 0.22;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStylizedTree(
  kind: 'oak' | 'pine' | 'blossom' | 'snow_pine',
  x: number,
  y: number,
  z: number,
  scale: number,
  mood: LightingMood,
  rain: boolean,
  trunkMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; crown: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.scale.setScalar(scale);

  const shMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), shMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.012;
  group.add(sh);
  disposables.push(shMat);

  const isPine = kind === 'pine' || kind === 'snow_pine';
  const trunkH = isPine ? 0.65 : 0.92;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, trunkH, 7), trunkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = trunkH - 0.05;

  const leafColors: Record<'oak' | 'pine' | 'blossom' | 'snow_pine', Record<LightingMood, [string, string]>> = {
    oak: {
      morning: ['#6BA35E', '#83BA71'],
      golden: ['#799E52', '#B3B85B'],
      night: ['#274B45', '#346158'],
    },
    pine: {
      morning: ['#457A52', '#589166'],
      golden: ['#49724B', '#668B54'],
      night: ['#1D3A39', '#284D49'],
    },
    snow_pine: {
      morning: ['#3F6F5B', '#EAF2F8'],
      golden: ['#496A5E', '#F7ECE6'],
      night: ['#1F3B42', '#9DB4CC'],
    },
    blossom: {
      morning: ['#EFA8B8', '#F8C7D2'],
      golden: ['#EEA29E', '#F8C4AE'],
      night: ['#6D4E6D', '#8C678A'],
    },
  };
  const [c1, c2] = leafColors[kind][mood];
  const mat1 = new THREE.MeshStandardMaterial({ color: c1, roughness: rain ? 0.62 : 0.84, flatShading: true });
  const mat2 = new THREE.MeshStandardMaterial({ color: c2, roughness: rain ? 0.62 : 0.84, flatShading: true });
  disposables.push(mat1, mat2);

  if (isPine) {
    const tiers: [number, number, number][] = [
      [0.72, 0.95, 0.42],
      [0.56, 0.84, 0.94],
      [0.38, 0.72, 1.38],
    ];
    tiers.forEach(([r, h, cy], idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), kind === 'snow_pine' ? mat1 : idx % 2 === 0 ? mat1 : mat2);
      cone.position.y = cy;
      cone.rotation.y = idx * 0.45;
      cone.castShadow = true;
      cone.receiveShadow = true;
      crown.add(cone);
      if (kind === 'snow_pine') {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.48, 7), mat2);
        cap.position.y = cy + h * 0.27;
        cap.rotation.y = idx * 0.45;
        crown.add(cap);
      }
    });
  } else {
    const puffs: [number, number, number, number, boolean][] = [
      [0, 0.68, 0, 0.62, false],
      [-0.36, 0.48, 0.18, 0.44, true],
      [0.36, 0.50, -0.14, 0.45, false],
      [0.10, 0.56, 0.34, 0.42, true],
      [-0.14, 0.54, -0.32, 0.42, false],
      [0.05, 0.98, 0.04, 0.40, true],
    ];
    for (const [px, py, pz, r, alt] of puffs) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), alt ? mat2 : mat1);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      puff.receiveShadow = true;
      crown.add(puff);
    }
  }

  group.add(crown);
  return { group, crown };
}

function buildBushWithFlowers(
  x: number,
  y: number,
  z: number,
  scale: number,
  bushMat: THREE.Material,
  flowerColors: string[],
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const puffs: [number, number, number, number][] = [
    [0, 0.22, 0, 0.28],
    [-0.20, 0.17, 0.08, 0.21],
    [0.21, 0.16, -0.06, 0.20],
  ];
  for (const [px, py, pz, r] of puffs) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), bushMat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  const flowerOffsets: [number, number, number][] = [
    [-0.16, 0.34, 0.14],
    [0.14, 0.36, 0.12],
    [0.02, 0.44, -0.06],
    [0.24, 0.27, 0.06],
  ];
  flowerOffsets.forEach(([fx, fy, fz], idx) => {
    const fm = new THREE.MeshStandardMaterial({
      color: flowerColors[idx % flowerColors.length],
      roughness: 0.7,
    });
    disposables.push(fm);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 7), fm);
    fl.position.set(fx, fy, fz);
    g.add(fl);
  });

  return g;
}

function buildGardenLantern(
  x: number,
  y: number,
  z: number,
  isLit: boolean,
  postMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  tall = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const postH = tall ? 1.45 : 0.54;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, postH, 6), postMat);
  post.position.y = postH / 2;
  post.castShadow = true;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(tall ? 0.14 : 0.11, 0.10, 6), postMat);
  cap.position.y = postH + 0.14;
  g.add(cap);

  const glassMat = new THREE.MeshStandardMaterial({
    color: isLit ? '#FFF0C2' : '#E8E2D4',
    emissive: isLit ? '#FFA845' : '#000000',
    emissiveIntensity: isLit ? 2.4 : 0,
    roughness: 0.3,
  });
  disposables.push(glassMat);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.15, 6), glassMat);
  bulb.position.y = postH + 0.04;
  g.add(bulb);

  if (isLit) {
    const poolMat = new THREE.MeshBasicMaterial({
      map: getSoftDotTexture(),
      color: '#FFB85C',
      transparent: true,
      opacity: tall ? 0.50 : 0.42,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(tall ? 2.1 : 1.55, tall ? 2.1 : 1.55), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.015;
    g.add(pool);
    disposables.push(poolMat);
  }

  return g;
}

function buildFenceSegment(length: number, woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const posts = Math.max(2, Math.round(length / 0.72) + 1);
  for (let i = 0; i < posts; i++) {
    const px = -length / 2 + (i / (posts - 1)) * length;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.07), woodMat);
    post.position.set(px, 0.26, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);
  }
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.055, 0.035), woodMat);
  rail1.position.set(0, 0.40, 0);
  rail1.castShadow = true;
  g.add(rail1);

  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.055, 0.035), woodMat);
  rail2.position.set(0, 0.19, 0);
  rail2.castShadow = true;
  g.add(rail2);

  return g;
}

function buildCityCar(
  colorHex: string,
  isNight: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#F5F0E6', roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#394D63', roughness: 0.15 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#2B2B2E', roughness: 0.8 });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#FFF6D6',
    emissive: '#FFE08A',
    emissiveIntensity: isNight ? 2.6 : 0.3,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#E04848',
    emissive: '#FF3B3B',
    emissiveIntensity: isNight ? 1.8 : 0.2,
  });
  disposables.push(bodyMat, roofMat, glassMat, wheelMat, headMat, tailMat);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.48), bodyMat);
  lower.position.y = 0.20;
  lower.castShadow = true;
  g.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.22, 0.42), roofMat);
  cabin.position.set(-0.04, 0.42, 0);
  cabin.castShadow = true;
  g.add(cabin);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.36), glassMat);
  wind.position.set(-0.04, 0.42, 0);
  g.add(wind);

  for (const sx of [-0.28, 0.28]) {
    for (const sz of [-0.24, 0.24]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.06, 10), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(sx, 0.10, sz);
      g.add(w);
    }
  }
  for (const sz of [-0.15, 0.15]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.09), headMat);
    hl.position.set(0.46, 0.22, sz);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.09), tailMat);
    tl.position.set(-0.46, 0.22, sz);
    g.add(tl);
  }
  return g;
}

function buildSkyscraper(
  w: number,
  h: number,
  d: number,
  colorHex: string,
  isNight: boolean,
  isGolden: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });
  const winLitMat = new THREE.MeshBasicMaterial({
    color: isNight ? '#FFE39E' : isGolden ? '#FFD48F' : '#CDE4F2',
  });
  disposables.push(bodyMat, winLitMat);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  tower.position.y = h / 2;
  g.add(tower);

  // Crisp rows of glowing skyline windows on the front-facing sides
  const rows = Math.max(3, Math.floor(h / 0.52));
  const cols = Math.max(2, Math.floor(w / 0.34));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r * 7 + c * 13) % 3 === 0) continue; // natural lit/unlit pattern
      const wx = -w / 2 + 0.18 + c * ((w - 0.36) / Math.max(1, cols - 1));
      const wy = 0.35 + r * ((h - 0.55) / Math.max(1, rows - 1));
      const paneF = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.20), winLitMat);
      paneF.position.set(wx, wy, d / 2 + 0.01);
      g.add(paneF);
      const paneR = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.20), winLitMat);
      paneR.rotation.y = Math.PI / 2;
      paneR.position.set(w / 2 + 0.01, wy, -d / 2 + 0.18 + (c / Math.max(1, cols - 1)) * (d - 0.36));
      g.add(paneR);
    }
  }
  return g;
}

/**
 * Builds one of 5 handcrafted 3D exterior diorama settings around the room:
 *   - 'garden':    Cozy floating countryside garden with pond, bench, mailbox & blossom/oak/pine grove
 *   - 'forest':    Deep woodland pine forest with mossy rocks, toadstool mushrooms, fallen log & fireflies
 *   - 'street':    Busy city street with sidewalk, crosswalk, glowing streetlamps & cruising low-poly cars
 *   - 'snow':      Snowy alpine chalet with mountain peaks, snow-frosted pines, frozen pond, snowman & falling snow
 *   - 'penthouse': High-rise skyscraper rooftop terrace with glass railings, distant illuminated skyline & drifting clouds
 */
export function buildExterior(state: RoomState): BuiltExterior {
  const { width, depth } = state.dimensions;
  const mood = state.mood;
  const rain = Boolean(state.rain);
  const setting: ExteriorSetting = state.setting || 'garden';
  const T = WALL_THICKNESS;
  const lawnY = -FLOOR_SLAB_HEIGHT - 0.04;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trees: AnimatedTree[] = [];
  const butterflies: AnimatedButterfly[] = [];
  const cars: AnimatedCar[] = [];
  const clouds: AnimatedCloud[] = [];

  const marginBack = setting === 'penthouse' ? 1.55 : 3.15;
  const marginFront = setting === 'penthouse' ? 1.65 : 2.45;

  const minX = -width / 2 - T - marginBack;
  const maxX = width / 2 + marginFront;
  const minZ = -depth / 2 - T - marginBack;
  const maxZ = depth / 2 + marginFront;
  const islandW = maxX - minX;
  const islandD = maxZ - minZ;
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#4B392F' : '#8A6244',
    roughness: 0.85,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#6D7684' : '#D4C8B4',
    roughness: 0.84,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#2A323D' : '#3E454D',
    roughness: 0.45,
    metalness: 0.35,
  });
  const lanternsLit = mood === 'night' || mood === 'golden';
  disposables.push(trunkMat, stoneMat, postMat);

  // ---- BASE ISLAND SLAB (themed per setting!) ----
  const topPalette: Record<ExteriorSetting, Record<LightingMood, [string, string, string, string, string]>> = {
    garden: {
      morning: rain ? ['#6F976E', '#5D845D', '#85AD81', '#5D845D', '#9B7A5B'] : ['#87B56E', '#75A35D', '#9EC881', '#6B9455', '#9B7A5B'],
      golden: ['#93AE62', '#7E9951', '#B3C675', '#6E884B', '#9B7A5B'],
      night: ['#273F42', '#1F3337', '#355457', '#203336', '#3B312C'],
    },
    forest: {
      morning: ['#507A4E', '#3E653E', '#679161', '#3E613E', '#6B533E'],
      golden: ['#577746', '#466239', '#779158', '#465F3A', '#6B533E'],
      night: ['#1B3332', '#132626', '#284544', '#162A29', '#312824'],
    },
    street: {
      morning: ['#CFC8BC', '#BDB5A7', '#DFD9CE', '#ABA395', '#767370'],
      golden: ['#D1C1AE', '#BFA995', '#E3D5C5', '#A99684', '#6E6966'],
      night: ['#464D5C', '#3A404D', '#565F70', '#383E4A', '#262A34'],
    },
    snow: {
      morning: ['#EFF5FA', '#DCE7F2', '#FFFFFF', '#D2DFEC', '#7C8794'],
      golden: ['#F7ECE6', '#E5D3CE', '#FFF8F4', '#D6C4C1', '#7A767E'],
      night: ['#7E95B3', '#6A809E', '#9CB2CE', '#5E728E', '#3A4252'],
    },
    penthouse: {
      morning: ['#8B939C', '#78808A', '#9DA5AE', '#676F78', '#4E5660'],
      golden: ['#938A89', '#7E7676', '#AA9F9D', '#6B6466', '#4C484D'],
      night: ['#384050', '#2E3543', '#495264', '#29303D', '#1E232E'],
    },
  };
  const [tBase, tDot, tLight, sideCol, underCol] = topPalette[setting][mood];
  const topTex = makeSpeckledTexture(tBase, tDot, tLight, setting === 'street' ? 3 : 4);
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: setting === 'snow' ? 0.65 : rain ? 0.60 : 0.88 });
  const sideMat = new THREE.MeshStandardMaterial({ color: sideCol, roughness: 0.85 });
  const underMat = new THREE.MeshStandardMaterial({ color: underCol, roughness: 0.90 });
  disposables.push(topTex, topMat, sideMat, underMat);

  const grassH = 0.15;
  const lawnMesh = new THREE.Mesh(
    new THREE.BoxGeometry(islandW, grassH, islandD),
    [sideMat, sideMat, topMat, underMat, sideMat, sideMat]
  );
  lawnMesh.position.set(centerX, lawnY - grassH / 2, centerZ);
  lawnMesh.receiveShadow = true;
  lawnMesh.castShadow = true;
  group.add(lawnMesh);

  const soilH = setting === 'penthouse' ? 0.42 : 0.22;
  const soilMesh = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.14, soilH, islandD - 0.14), underMat);
  soilMesh.position.set(centerX, lawnY - grassH - soilH / 2, centerZ);
  soilMesh.castShadow = true;
  soilMesh.receiveShadow = true;
  group.add(soilMesh);

  // Soft studio drop shadow beneath the diorama island
  if (setting !== 'penthouse') {
    const islandShadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: mood === 'night' ? 0.52 : 0.36,
      depthWrite: false,
    });
    const islandShadow = new THREE.Mesh(new THREE.PlaneGeometry(islandW * 1.15, islandD * 1.15), islandShadowMat);
    islandShadow.rotation.x = -Math.PI / 2;
    islandShadow.position.set(centerX + 0.18, lawnY - grassH - soilH - 0.015, centerZ + 0.18);
    group.add(islandShadow);
    disposables.push(islandShadowMat);
  }

  let fireflies: THREE.Points | undefined;
  let snowFlakes: THREE.Points | undefined;
  let rainLines: THREE.LineSegments | undefined;

  // ============================================================================
  // SETTING 1: COZY GARDEN
  // ============================================================================
  if (setting === 'garden') {
    const fenceMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#5E534A' : '#DECBB2', roughness: 0.78 });
    const bushMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#274E46' : mood === 'golden' ? '#6E9B52' : '#5F9A58',
      roughness: 0.85,
      flatShading: true,
    });
    disposables.push(fenceMat, bushMat);

    const treeSpecs: Array<{ kind: 'oak' | 'pine' | 'blossom'; x: number; z: number; scale: number; phase: number }> = [
      { kind: 'oak', x: -width / 2 - T - 1.55, z: -depth / 2 - T - 1.45, scale: 1.18, phase: 0.4 },
      { kind: 'pine', x: width / 2 - 0.55, z: -depth / 2 - T - 1.65, scale: 1.12, phase: 1.7 },
      { kind: 'oak', x: width / 2 + 1.25, z: -depth / 2 - T - 0.95, scale: 0.92, phase: 2.2 },
      { kind: 'blossom', x: -width / 2 - T - 1.58, z: depth / 2 - 0.65, scale: 1.02, phase: 2.9 },
      { kind: 'pine', x: -width / 2 - T - 1.85, z: 0.12, scale: 0.92, phase: 4.1 },
      { kind: 'blossom', x: 0.15, z: -depth / 2 - T - 1.85, scale: 0.95, phase: 5.0 },
    ];
    for (const ts of treeSpecs) {
      const built = buildStylizedTree(ts.kind, ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: rain ? 0.036 : 0.018 });
    }

    // Miniature garden pond with pebbles & lotus lily pads
    const pondX = width / 2 + 1.42;
    const pondZ = -0.75;
    const waterMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#244A64' : mood === 'golden' ? '#6CA6B2' : '#6CC2D4',
      roughness: 0.15,
      metalness: 0.12,
    });
    const lilyMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#2D5E47' : '#5EA45B', roughness: 0.72 });
    const lotusMat = new THREE.MeshStandardMaterial({ color: '#F5A9BC', roughness: 0.65 });
    disposables.push(waterMat, lilyMat, lotusMat);

    const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.035, 22), waterMat);
    pondWater.scale.set(0.88, 1, 1.28);
    pondWater.position.set(pondX, lawnY + 0.008, pondZ);
    group.add(pondWater);

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075 + (i % 3) * 0.025, 0), stoneMat);
      pebble.scale.set(1.2, 0.55, 1.0);
      pebble.position.set(pondX + Math.cos(ang) * 0.60, lawnY + 0.025, pondZ + Math.sin(ang) * 0.86);
      group.add(pebble);
    }
    for (const [lx, lz, lr] of [[pondX - 0.16, pondZ - 0.18, 0.14], [pondX + 0.14, pondZ + 0.24, 0.12]] as [number, number, number][]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.012, 14), lilyMat);
      pad.position.set(lx, lawnY + 0.030, lz);
      group.add(pad);
    }
    const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), lotusMat);
    lotus.scale.set(1.1, 0.7, 1.1);
    lotus.position.set(pondX - 0.16, lawnY + 0.052, pondZ - 0.18);
    group.add(lotus);

    // Wooden bench & red mailbox
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-width / 2 + 0.75, lawnY, depth / 2 + 1.48);
    benchGroup.rotation.y = Math.PI;
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.34), fenceMat);
    bSeat.position.set(0, 0.30, 0);
    bSeat.castShadow = true;
    benchGroup.add(bSeat);
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.05), fenceMat);
    bBack.position.set(0, 0.50, -0.15);
    bBack.rotation.x = -0.15;
    bBack.castShadow = true;
    benchGroup.add(bBack);
    for (const sx of [-0.38, 0.38]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.30, 0.30), trunkMat);
      leg.position.set(sx, 0.15, 0);
      benchGroup.add(leg);
    }
    group.add(benchGroup);

    const mbGroup = new THREE.Group();
    mbGroup.position.set(width / 2 + 1.18, lawnY, depth / 2 + 1.55);
    const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 8), trunkMat);
    mbPost.position.y = 0.34;
    mbGroup.add(mbPost);
    const mbMat = new THREE.MeshStandardMaterial({ color: '#D6705A', roughness: 0.55 });
    disposables.push(mbMat);
    const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.32), mbMat);
    mbBox.position.y = 0.72;
    mbGroup.add(mbBox);
    group.add(mbGroup);

    // Fences, bushes, stepping stones, lanterns
    const northFence = buildFenceSegment(Math.max(2.6, width + 0.6), fenceMat);
    northFence.position.set(0.15, lawnY, minZ + 0.28);
    group.add(northFence);
    const westFence = buildFenceSegment(Math.max(2.6, depth + 0.6), fenceMat);
    westFence.rotation.y = Math.PI / 2;
    westFence.position.set(minX + 0.28, lawnY, 0.15);
    group.add(westFence);

    const flowerPalette = mood === 'night' ? ['#E8D6A8', '#D8A2B8', '#A5B8D8'] : ['#FFF4CC', '#F28B82', '#F7B764', '#C9A7EB'];
    for (const [bx, bz, bs] of [
      [width / 2 + 0.75, -depth / 2 + 0.25, 0.98],
      [width / 2 + 1.65, -depth / 2 + 1.15, 0.85],
      [width / 2 + 0.88, depth / 2 - 0.55, 0.86],
      [-width / 2 + 0.25, depth / 2 + 0.78, 0.92],
      [-width / 2 - 0.85, depth / 2 + 1.45, 0.95],
    ] as [number, number, number][]) {
      group.add(buildBushWithFlowers(bx, lawnY, bz, bs, bushMat, flowerPalette, disposables));
    }

    for (const [sx, sz, rx, rz] of [
      [0.18, depth / 2 + 0.62, 0.34, 0.22],
      [0.74, depth / 2 + 0.82, 0.30, 0.22],
      [1.26, depth / 2 + 1.05, 0.30, 0.22],
      [width / 2 + 0.58, 0.55, 0.26, 0.32],
      [width / 2 + 0.66, 1.18, 0.26, 0.30],
    ] as [number, number, number, number][]) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.045, 8), stoneMat);
      stone.scale.set(1, 1, rz / rx);
      stone.position.set(sx, lawnY + 0.015, sz);
      group.add(stone);
    }

    group.add(buildGardenLantern(width / 2 + 0.92, lawnY, depth / 2 + 0.78, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.95, lawnY, depth / 2 + 0.92, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(width / 2 + 0.96, lawnY, -depth / 2 + 0.90, lanternsLit, postMat, disposables));
  }

  // ============================================================================
  // SETTING 2: DEEP WOODLAND FOREST
  // ============================================================================
  if (setting === 'forest') {
    const forestTrees: Array<{ kind: 'pine' | 'oak'; x: number; z: number; scale: number; phase: number }> = [
      { kind: 'pine', x: -width / 2 - T - 1.35, z: -depth / 2 - T - 1.35, scale: 1.42, phase: 0.2 },
      { kind: 'pine', x: -width / 2 - T - 2.25, z: -depth / 2 - T - 0.35, scale: 1.22, phase: 1.1 },
      { kind: 'pine', x: -width / 2 - T - 1.55, z: 0.45, scale: 1.18, phase: 2.0 },
      { kind: 'oak', x: -width / 2 - T - 1.65, z: depth / 2 - 0.55, scale: 1.08, phase: 2.8 },
      { kind: 'pine', x: -0.45, z: -depth / 2 - T - 1.55, scale: 1.35, phase: 3.4 },
      { kind: 'oak', x: 1.15, z: -depth / 2 - T - 1.65, scale: 1.15, phase: 4.1 },
      { kind: 'pine', x: width / 2 + 0.55, z: -depth / 2 - T - 1.25, scale: 1.32, phase: 4.9 },
      { kind: 'pine', x: width / 2 + 1.55, z: -depth / 2 + 0.35, scale: 1.05, phase: 5.5 },
      { kind: 'pine', x: -width / 2 - T - 0.45, z: depth / 2 + 1.25, scale: 0.85, phase: 0.9 },
    ];
    for (const ts of forestTrees) {
      const built = buildStylizedTree(ts.kind, ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: rain ? 0.036 : 0.020 });
    }

    // Mossy woodland boulders
    const rockMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#49525E' : '#858B84', roughness: 0.90, flatShading: true });
    const mushCapMat = new THREE.MeshStandardMaterial({ color: '#D65A4F', roughness: 0.65 });
    const mushStemMat = new THREE.MeshStandardMaterial({ color: '#F5EBD8', roughness: 0.8 });
    disposables.push(rockMat, mushCapMat, mushStemMat);

    for (const [rx, rz, rs] of [
      [width / 2 + 1.15, 0.35, 0.42],
      [width / 2 + 1.52, 0.72, 0.28],
      [-width / 2 + 0.55, depth / 2 + 1.15, 0.36],
      [0.95, depth / 2 + 1.45, 0.32],
    ] as [number, number, number][]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.scale.set(1.2, 0.72, 1.05);
      rock.position.set(rx, lawnY + rs * 0.42, rz);
      rock.castShadow = true;
      group.add(rock);
    }

    // Fallen hollow log on front-left clearing
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 1.35, 9), trunkMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = 0.35;
    log.position.set(-width / 2 + 1.35, lawnY + 0.16, depth / 2 + 1.25);
    log.castShadow = true;
    group.add(log);

    // Cute red-capped woodland toadstool mushrooms!
    for (const [mx, mz, ms] of [
      [width / 2 + 0.82, 0.65, 1.0],
      [width / 2 + 0.98, 0.82, 0.72],
      [-width / 2 + 0.95, depth / 2 + 0.88, 0.9],
      [-width / 2 + 1.15, depth / 2 + 0.78, 0.65],
    ] as [number, number, number][]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * ms, 0.04 * ms, 0.14 * ms, 8), mushStemMat);
      stem.position.set(mx, lawnY + 0.07 * ms, mz);
      group.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.10 * ms, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mushCapMat);
      cap.position.set(mx, lawnY + 0.13 * ms, mz);
      group.add(cap);
    }

    // Warm woodland trail lanterns
    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, depth / 2 + 0.85, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.25, lawnY, depth / 2 + 1.35, lanternsLit, postMat, disposables));
  }

  // ============================================================================
  // SETTING 3: BUSY CITY STREET (Sidewalk, Asphalt Road, Crosswalk & Cruising Cars!)
  // ============================================================================
  if (setting === 'street') {
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#252A34' : rain ? '#3E4550' : '#4C525C',
      roughness: rain ? 0.42 : 0.85,
    });
    const stripeMat = new THREE.MeshBasicMaterial({ color: mood === 'night' ? '#D4CFC2' : '#FAF5E6' });
    const curbMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#586070' : '#B5ADA0', roughness: 0.82 });
    const hydrantMat = new THREE.MeshStandardMaterial({ color: '#D64D42', roughness: 0.48 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#7D6A5A', roughness: 0.8 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#244A40' : '#589456', roughness: 0.82 });
    disposables.push(asphaltMat, stripeMat, curbMat, hydrantMat, planterMat, shrubMat);

    // Wide two-lane asphalt street along the front-south (+Z) & right-east (+X) edges!
    const roadW = 1.62;
    const roadZ = maxZ - roadW / 2 - 0.10;
    const roadFront = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.08, 0.025, roadW), asphaltMat);
    roadFront.position.set(centerX, lawnY + 0.012, roadZ);
    roadFront.receiveShadow = true;
    group.add(roadFront);

    const roadX = maxX - roadW / 2 - 0.10;
    const roadSide = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.025, islandD - 0.08), asphaltMat);
    roadSide.position.set(roadX, lawnY + 0.013, centerZ);
    roadSide.receiveShadow = true;
    group.add(roadSide);

    // Raised sidewalk curb strip separating apartment sidewalk from road
    const curbFront = new THREE.Mesh(new THREE.BoxGeometry(islandW - roadW - 0.25, 0.06, 0.14), curbMat);
    curbFront.position.set(minX + (islandW - roadW - 0.25) / 2, lawnY + 0.03, roadZ - roadW / 2 - 0.07);
    group.add(curbFront);
    const curbSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, islandD - roadW - 0.25), curbMat);
    curbSide.position.set(roadX - roadW / 2 - 0.07, lawnY + 0.03, minZ + (islandD - roadW - 0.25) / 2);
    group.add(curbSide);

    // Dashed white lane divider lines along both roads
    for (let x = minX + 0.45; x < roadX - roadW / 2 - 0.35; x += 0.95) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.07), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, lawnY + 0.028, roadZ);
      group.add(dash);
    }
    for (let z = minZ + 0.45; z < roadZ - roadW / 2 - 0.35; z += 0.95) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.48), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(roadX, lawnY + 0.029, z);
      group.add(dash);
    }

    // Zebra crosswalk right near the corner intersection!
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.55), stripeMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(roadX - roadW / 2 - 0.48, lawnY + 0.029, roadZ - 0.46 + i * 0.30);
      group.add(bar);
    }

    // Tall classic city streetlamps (glow warmly at Golden Hour & Night!)
    group.add(buildGardenLantern(-width / 2 + 0.35, lawnY, roadZ - roadW / 2 - 0.26, lanternsLit, postMat, disposables, true));
    group.add(buildGardenLantern(roadX - roadW / 2 - 0.26, lawnY, -depth / 2 + 0.55, lanternsLit, postMat, disposables, true));

    // Red fire hydrant & sidewalk planters
    const hy = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.38, 10), hydrantMat);
    hy.position.set(width / 2 + 0.25, lawnY + 0.19, roadZ - roadW / 2 - 0.24);
    hy.castShadow = true;
    group.add(hy);

    for (const [px, pz] of [[-width / 2 - T - 1.1, depth / 2 - 0.5], [width / 2 - 0.6, -depth / 2 - T - 1.1]] as [number, number][]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.30, 0.64), planterMat);
      box.position.set(px, lawnY + 0.15, pz);
      group.add(box);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), shrubMat);
      bush.position.set(px, lawnY + 0.42, pz);
      group.add(bush);
    }

    // Neighboring brick/plaster city buildings tucked behind the back walls for urban depth!
    const bgBldg1 = buildSkyscraper(2.1, 3.6, 1.9, mood === 'night' ? '#323A4A' : '#C98A6B', mood === 'night', mood === 'golden', disposables);
    bgBldg1.position.set(-width / 2 - T - 1.65, lawnY, -depth / 2 - T - 1.55);
    group.add(bgBldg1);
    const bgBldg2 = buildSkyscraper(1.8, 3.1, 1.6, mood === 'night' ? '#2A3446' : '#7B9AA6', mood === 'night', mood === 'golden', disposables);
    bgBldg2.position.set(width / 2 - 0.65, lawnY, -depth / 2 - T - 1.65);
    group.add(bgBldg2);

    // 3 Animated Low-Poly City Cars cruising smoothly along the street!
    const car1 = buildCityCar('#E06B5C', mood === 'night', disposables);
    car1.position.set(minX + 1.2, lawnY + 0.025, roadZ + 0.36);
    group.add(car1);
    cars.push({ group: car1, axis: 'x', min: minX + 0.55, max: maxX - 0.55, speed: 1.55 });

    const car2 = buildCityCar('#5BA3A8', mood === 'night', disposables);
    car2.rotation.y = Math.PI;
    car2.position.set(maxX - 1.6, lawnY + 0.025, roadZ - 0.36);
    group.add(car2);
    cars.push({ group: car2, axis: 'x', min: minX + 0.55, max: maxX - 0.55, speed: -1.30 });

    const car3 = buildCityCar('#E5B952', mood === 'night', disposables);
    car3.rotation.y = -Math.PI / 2;
    car3.position.set(roadX + 0.36, lawnY + 0.025, minZ + 1.4);
    group.add(car3);
    cars.push({ group: car3, axis: 'z', min: minZ + 0.55, max: maxZ - 0.55, speed: 1.42 });
  }

  // ============================================================================
  // SETTING 4: SNOWY ALPINE MOUNTAINS (Peaks, Frosted Pines, Snowman & Snowfall!)
  // ============================================================================
  if (setting === 'snow') {
    const mountainMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#435570' : mood === 'golden' ? '#928FA6' : '#859DB3',
      roughness: 0.88,
      flatShading: true,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#AFC4DC' : '#FFFFFF',
      roughness: 0.65,
      flatShading: true,
    });
    const iceMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#4C7A9C' : '#A9DCF2',
      roughness: 0.12,
      metalness: 0.15,
    });
    const carrotMat = new THREE.MeshStandardMaterial({ color: '#E87A35', roughness: 0.6 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#D65A5A', roughness: 0.8 });
    disposables.push(mountainMat, snowCapMat, iceMat, carrotMat, scarfMat);

    // Dramatic snow-capped jagged mountain peaks rising behind the back walls!
    const peaks: [number, number, number, number][] = [
      [-width / 2 - T - 1.75, -depth / 2 - T - 1.55, 1.55, 4.1],
      [-0.35, -depth / 2 - T - 1.95, 1.75, 4.6],
      [width / 2 + 0.35, -depth / 2 - T - 1.65, 1.45, 3.7],
      [-width / 2 - T - 1.95, 0.25, 1.35, 3.3],
    ];
    for (const [px, pz, pr, ph] of peaks) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 6), mountainMat);
      peak.position.set(px, lawnY + ph / 2 - 0.1, pz);
      peak.rotation.y = px * 0.7;
      peak.castShadow = true;
      group.add(peak);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(pr * 0.56, ph * 0.44, 6), snowCapMat);
      cap.position.set(px, lawnY + ph * 0.76 - 0.1, pz);
      cap.rotation.y = px * 0.7;
      group.add(cap);
    }

    // Snow-frosted alpine pine trees
    for (const ts of [
      { x: -width / 2 - T - 1.15, z: depth / 2 - 0.75, scale: 1.05, phase: 0.4 },
      { x: width / 2 + 1.35, z: -depth / 2 + 0.15, scale: 1.08, phase: 1.9 },
      { x: -width / 2 - T - 1.35, z: -depth / 2 + 0.55, scale: 0.88, phase: 3.1 },
    ]) {
      const built = buildStylizedTree('snow_pine', ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: 0.016 });
    }

    // Frozen icy alpine pond on the right lawn
    const icePond = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.75, 0.03, 20), iceMat);
    icePond.scale.set(0.86, 1, 1.24);
    icePond.position.set(width / 2 + 1.35, lawnY + 0.01, 0.45);
    group.add(icePond);

    // Adorable Cozy Snowman on the front-left lawn!
    const sm = new THREE.Group();
    sm.position.set(-width / 2 + 0.85, lawnY, depth / 2 + 1.25);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), snowCapMat);
    b1.position.y = 0.24;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), snowCapMat);
    b2.position.y = 0.62;
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), snowCapMat);
    b3.position.y = 0.90;
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 16), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.78;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 7), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.90, 0.16);
    sm.add(b1, b2, b3, scarf, nose);
    group.add(sm);

    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, depth / 2 + 0.95, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.25, lawnY, depth / 2 + 1.35, lanternsLit, postMat, disposables));

    // Gently falling 3D Snowflakes outside the chalet!
    const flakeCount = 90;
    const fPos = new Float32Array(flakeCount * 3);
    const houseMinX = -width / 2 - T - 0.1;
    const houseMaxX = width / 2 + 0.1;
    const houseMinZ = -depth / 2 - T - 0.1;
    const houseMaxZ = depth / 2 + 0.1;
    let fIdx = 0;
    let guard = 0;
    while (fIdx < flakeCount && guard < 1500) {
      guard++;
      const rx = minX + Math.random() * islandW;
      const rz = minZ + Math.random() * islandD;
      if (rx > houseMinX && rx < houseMaxX && rz > houseMinZ && rz < houseMaxZ) continue;
      fPos[fIdx * 3] = rx;
      fPos[fIdx * 3 + 1] = lawnY + 0.25 + Math.random() * 4.5;
      fPos[fIdx * 3 + 2] = rz;
      fIdx++;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    const fMat = new THREE.PointsMaterial({
      map: getSoftDotTexture(),
      color: '#FFFFFF',
      size: 7.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    snowFlakes = new THREE.Points(fGeo, fMat);
    group.add(snowFlakes);
    disposables.push(fGeo, fMat);
  }

  // ============================================================================
  // SETTING 5: SKYSCRAPER PENTHOUSE (Rooftop Terrace, Glass Railings, City Skyline & Clouds!)
  // ============================================================================
  if (setting === 'penthouse') {
    const glassRailMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#6D9BC3' : '#C8E6F5',
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const metalRailMat = new THREE.MeshStandardMaterial({ color: '#39404A', roughness: 0.35, metalness: 0.6 });
    const planterMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#3B424E' : '#D2CCC2', roughness: 0.78 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#254C42' : '#589458', roughness: 0.82 });
    disposables.push(glassRailMat, metalRailMat, planterMat, hedgeMat);

    // Sleek rooftop glass balustrade along the front-right (+X) & front-south (+Z) penthouse terrace edges
    const railH = 0.52;
    const railFront = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.18, railH, 0.04), glassRailMat);
    railFront.position.set(centerX, lawnY + railH / 2, maxZ - 0.08);
    group.add(railFront);
    const capFront = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.16, 0.04, 0.07), metalRailMat);
    capFront.position.set(centerX, lawnY + railH + 0.02, maxZ - 0.08);
    group.add(capFront);

    const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, railH, islandD - 0.18), glassRailMat);
    railRight.position.set(maxX - 0.08, lawnY + railH / 2, centerZ);
    group.add(railRight);
    const capRight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, islandD - 0.16), metalRailMat);
    capRight.position.set(maxX - 0.08, lawnY + railH + 0.02, centerZ);
    group.add(capRight);

    // Modern terrace concrete planter boxes + warm rooftop bollard lights
    for (const [px, pz, pw, pd] of [
      [-width / 2 + 0.85, maxZ - 0.42, 1.35, 0.36],
      [maxX - 0.42, -depth / 2 + 0.95, 0.36, 1.35],
    ] as [number, number, number, number][]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.30, pd), planterMat);
      box.position.set(px, lawnY + 0.15, pz);
      group.add(box);
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.10, 0.28, pd - 0.10), hedgeMat);
      hedge.position.set(px, lawnY + 0.36, pz);
      group.add(hedge);
    }
    group.add(buildGardenLantern(maxX - 0.45, lawnY, maxZ - 0.45, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 - 0.55, lawnY, maxZ - 0.45, lanternsLit, postMat, disposables));

    // Distant illuminated skyscraper skyline rising from below behind the back walls!
    const towerPalette =
      mood === 'night'
        ? ['#242D42', '#2E3952', '#1F273B', '#35425E']
        : mood === 'golden'
        ? ['#8B889E', '#A08F96', '#79819B', '#968792']
        : ['#94AAC0', '#A4B8CB', '#849BB3', '#B0C2D4'];

    const skylineSpecs: [number, number, number, number, number][] = [
      [-width / 2 - 3.6, -depth / 2 - 2.6, 1.6, 6.2, 1.5],
      [-width / 2 - 1.5, -depth / 2 - 3.8, 1.8, 7.6, 1.6],
      [0.8, -depth / 2 - 3.6, 1.7, 6.8, 1.5],
      [width / 2 + 1.8, -depth / 2 - 2.8, 1.5, 5.9, 1.5],
      [-width / 2 - 3.8, -0.2, 1.5, 5.4, 1.6],
      [-width / 2 - 3.4, depth / 2 - 0.6, 1.4, 4.8, 1.4],
    ];
    skylineSpecs.forEach(([tx, tz, tw, th, td], idx) => {
      const bldg = buildSkyscraper(tw, th, td, towerPalette[idx % towerPalette.length], mood === 'night', mood === 'golden', disposables);
      bldg.position.set(tx, lawnY - 3.8, tz);
      group.add(bldg);
    });

    // Soft puffy 3D clouds drifting lazily past the penthouse!
    const cloudMat = new THREE.MeshBasicMaterial({
      color: mood === 'night' ? '#3B4869' : mood === 'golden' ? '#FFE1BF' : '#FFFFFF',
      transparent: true,
      opacity: mood === 'night' ? 0.55 : 0.85,
    });
    disposables.push(cloudMat);
    const cloudSpecs: [number, number, number, number][] = [
      [-width / 2 - 2.6, lawnY - 0.65, -depth / 2 - 1.8, 0.22],
      [width / 2 + 2.2, lawnY - 0.95, -depth / 2 - 1.4, 0.16],
      [-width / 2 - 2.8, lawnY - 1.15, depth / 2 + 0.8, 0.19],
    ];
    cloudSpecs.forEach(([cx, cy, cz, spd], idx) => {
      const cg = new THREE.Group();
      for (const [ox, oy, oz, r] of [[0, 0, 0, 0.45], [-0.40, -0.06, 0.08, 0.34], [0.42, -0.08, -0.05, 0.35]] as [number, number, number, number][]) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        puff.position.set(ox, oy, oz);
        cg.add(puff);
      }
      cg.position.set(cx, cy, cz);
      group.add(cg);
      clouds.push({ group: cg, minX: minX - 3.5, maxX: maxX + 3.5, speed: spd, baseY: cy, phase: idx * 2.1 });
    });
  }

  // ---- SHARED ATMOSPHERE: 3D Outdoor Rain (when Cozy Rain on), Night Fireflies (garden/forest), Butterflies (garden) ----
  if (rain) {
    const dropCount = 135;
    const positions = new Float32Array(dropCount * 6);
    const houseMinX = -width / 2 - T - 0.08;
    const houseMaxX = width / 2 + 0.08;
    const houseMinZ = -depth / 2 - T - 0.08;
    const houseMaxZ = depth / 2 + 0.08;
    let filled = 0;
    let guard = 0;
    while (filled < dropCount && guard < 2000) {
      guard++;
      const rx = minX + Math.random() * islandW;
      const rz = minZ + Math.random() * islandD;
      if (rx > houseMinX && rx < houseMaxX && rz > houseMinZ && rz < houseMaxZ) continue;
      const ry = lawnY + 0.35 + Math.random() * 4.2;
      const len = 0.24 + Math.random() * 0.16;
      const idx = filled * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx - 0.05;
      positions[idx + 4] = ry - len;
      positions[idx + 5] = rz + 0.03;
      filled++;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: mood === 'night' ? '#9EC0E6' : '#DCEBF7',
      transparent: true,
      opacity: mood === 'night' ? 0.42 : 0.52,
      depthWrite: false,
    });
    rainLines = new THREE.LineSegments(rainGeo, rainMat);
    group.add(rainLines);
    disposables.push(rainGeo, rainMat);
  } else if (mood === 'night' && (setting === 'garden' || setting === 'forest')) {
    const ffCount = 14;
    const pos = new Float32Array(ffCount * 3);
    const spots: [number, number][] = [
      [width / 2 + 0.85, 0.3],
      [width / 2 + 0.95, -0.8],
      [width / 2 + 0.55, depth / 2 + 0.65],
      [0.2, depth / 2 + 0.82],
      [-width / 2 + 0.6, depth / 2 + 0.72],
      [-width / 2 - 0.95, 0.4],
      [-width / 2 - 1.1, -0.9],
      [-0.6, -depth / 2 - 1.1],
      [0.9, -depth / 2 - 0.95],
      [width / 2 + 0.75, depth / 2 - 0.4],
      [-width / 2 - 0.85, depth / 2 - 0.6],
      [width / 2 - 0.4, -depth / 2 - 1.15],
      [-1.1, depth / 2 + 0.9],
      [1.2, depth / 2 + 0.85],
    ];
    for (let i = 0; i < ffCount; i++) {
      const [fx, fz] = spots[i % spots.length];
      pos[i * 3] = fx;
      pos[i * 3 + 1] = lawnY + 0.45 + (i % 4) * 0.26;
      pos[i * 3 + 2] = fz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ffMat = new THREE.PointsMaterial({
      map: getSoftDotTexture(),
      color: '#FFE680',
      size: 9.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    fireflies = new THREE.Points(ffGeo, ffMat);
    fireflies.userData.basePositions = new Float32Array(pos);
    group.add(fireflies);
    disposables.push(ffGeo, ffMat);
  } else if (setting === 'garden') {
    const bfSpecs: Array<{ x: number; z: number; col: string; phase: number }> = [
      { x: width / 2 + 0.75, z: 0.35, col: '#FFF2B2', phase: 0.2 },
      { x: -width / 2 + 0.65, z: depth / 2 + 0.72, col: '#FFD1DC', phase: 2.1 },
      { x: 0.25, z: -depth / 2 - T - 0.85, col: '#FFE0A3', phase: 4.3 },
    ];
    for (const bf of bfSpecs) {
      const bfGroup = new THREE.Group();
      const wingMat = new THREE.MeshBasicMaterial({ color: bf.col, side: THREE.DoubleSide });
      disposables.push(wingMat);
      const wingGeo = new THREE.PlaneGeometry(0.085, 0.065);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.position.x = -0.04;
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.x = 0.04;
      bfGroup.add(wingL, wingR);
      const center = new THREE.Vector3(bf.x, lawnY + 0.68, bf.z);
      bfGroup.position.copy(center);
      group.add(bfGroup);
      butterflies.push({
        group: bfGroup,
        wingL,
        wingR,
        center,
        radius: 0.42,
        speed: 0.85,
        phase: bf.phase,
      });
    }
  }

  // Guarantee zero interference with indoor selection, dragging, or gizmo bounds
  group.traverse((ch) => {
    ch.userData.ignoreBounds = true;
    ch.userData.ignoreRaycast = true;
  });

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
      }
    });
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    trees,
    butterflies,
    cars,
    clouds,
    fireflies,
    snowFlakes,
    rainLines,
    rainBounds: {
      minX,
      maxX,
      minZ,
      maxZ,
      houseMinX: -width / 2 - T - 0.08,
      houseMaxX: width / 2 + 0.08,
      houseMinZ: -depth / 2 - T - 0.08,
      houseMaxZ: depth / 2 + 0.08,
    },
    dispose,
  };
}
