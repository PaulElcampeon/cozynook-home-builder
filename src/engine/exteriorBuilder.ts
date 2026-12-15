import * as THREE from 'three';
import { LightingMood, RoomState } from '../store/types';
import { FLOOR_SLAB_HEIGHT, WALL_THICKNESS } from './roomBuilder';
import { getContactShadowTexture, getSoftDotTexture } from './textures';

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

export interface BuiltExterior {
  group: THREE.Group;
  trees: AnimatedTree[];
  butterflies: AnimatedButterfly[];
  fireflies?: THREE.Points;
  rainLines?: THREE.LineSegments;
  rainBounds?: { minX: number; maxX: number; minZ: number; maxZ: number; houseMinX: number; houseMaxX: number; houseMinZ: number; houseMaxZ: number };
  dispose: () => void;
}

function makeGrassTexture(baseHex: string, dotHex: string, lightHex: string): THREE.CanvasTexture {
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
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStylizedTree(
  kind: 'oak' | 'pine' | 'blossom',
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

  // Soft contact shadow under tree trunk
  const shMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), shMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.012;
  group.add(sh);
  disposables.push(shMat);

  const trunkH = kind === 'pine' ? 0.65 : 0.92;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, trunkH, 7), trunkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = trunkH - 0.05;

  const leafColors: Record<'oak' | 'pine' | 'blossom', Record<LightingMood, [string, string]>> = {
    oak: {
      morning: ['#6BA35E', '#83BA71'],
      golden: ['#799E52', '#B3B85B'],
      night: ['#274B45', '#346158'],
    },
    pine: {
      morning: ['#4C8258', '#5E986B'],
      golden: ['#4D7950', '#6B9158'],
      night: ['#1F3E3D', '#2A524E'],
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

  if (kind === 'pine') {
    const tiers: [number, number, number][] = [
      [0.72, 0.95, 0.42],
      [0.56, 0.84, 0.94],
      [0.38, 0.72, 1.38],
    ];
    tiers.forEach(([r, h, cy], idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), idx % 2 === 0 ? mat1 : mat2);
      cone.position.y = cy;
      cone.rotation.y = idx * 0.45;
      cone.castShadow = true;
      cone.receiveShadow = true;
      crown.add(cone);
    });
  } else {
    // Cozy multi-puff low-poly deciduous / cherry-blossom canopy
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

  // Tiny cheerful blossoms tucked onto the shrub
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
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.54, 6), postMat);
  post.position.y = 0.27;
  post.castShadow = true;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 6), postMat);
  cap.position.y = 0.66;
  g.add(cap);

  const glassMat = new THREE.MeshStandardMaterial({
    color: isLit ? '#FFF0C2' : '#E8E2D4',
    emissive: isLit ? '#FFA845' : '#000000',
    emissiveIntensity: isLit ? 2.4 : 0,
    roughness: 0.3,
  });
  disposables.push(glassMat);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.14, 6), glassMat);
  bulb.position.y = 0.56;
  g.add(bulb);

  if (isLit) {
    // Baked soft radial warm light pool on the grass — zero extra PBR PointLight shader cost on mobile!
    const poolMat = new THREE.MeshBasicMaterial({
      map: getSoftDotTexture(),
      color: '#FFB85C',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.015;
    g.add(pool);
    disposables.push(poolMat);
  }

  return g;
}

function buildFenceSegment(
  length: number,
  woodMat: THREE.Material
): THREE.Group {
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

/**
 * Builds a lush, handcrafted floating miniature garden diorama outside the cutaway room!
 * Dynamically scales to any custom room width/depth, adapts to Day/Golden/Night + Cozy Rain,
 * and tags every mesh ignoreBounds + ignoreRaycast so indoor interaction stays 100% crisp.
 */
export function buildExterior(state: RoomState): BuiltExterior {
  const { width, depth } = state.dimensions;
  const mood = state.mood;
  const rain = Boolean(state.rain);
  const T = WALL_THICKNESS;
  const lawnY = -FLOOR_SLAB_HEIGHT - 0.04;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trees: AnimatedTree[] = [];
  const butterflies: AnimatedButterfly[] = [];

  // Generous countryside garden apron: deeper behind walls (for grove/fence) & open scenic front lawn (pond, bench, path!)
  const marginBack = 3.15;
  const marginFront = 2.45;

  const minX = -width / 2 - T - marginBack;
  const maxX = width / 2 + marginFront;
  const minZ = -depth / 2 - T - marginBack;
  const maxZ = depth / 2 + marginFront;
  const islandW = maxX - minX;
  const islandD = maxZ - minZ;
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  // 1. Floating Meadow Lawn + Terracotta Earth Underside
  const grassPalette: Record<LightingMood, [string, string, string]> = {
    morning: rain ? ['#6F976E', '#5D845D', '#85AD81'] : ['#87B56E', '#75A35D', '#9EC881'],
    golden: rain ? ['#6D8662', '#5C7453', '#879B74'] : ['#93AE62', '#7E9951', '#B3C675'],
    night: ['#273F42', '#1F3337', '#355457'],
  };
  const [gBase, gDot, gLight] = grassPalette[mood];
  const grassTex = makeGrassTexture(gBase, gDot, gLight);
  const grassTopMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: rain ? 0.62 : 0.88,
    metalness: 0.02,
  });
  const grassSideMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#203336' : '#6B9455',
    roughness: 0.86,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#3B312C' : '#9B7A5B',
    roughness: 0.92,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#6D7684' : '#D4C8B4',
    roughness: 0.84,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#4B392F' : '#8A6244',
    roughness: 0.85,
  });
  const fenceMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#5E534A' : '#DECBB2',
    roughness: 0.78,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#303945' : '#4C5259',
    roughness: 0.45,
    metalness: 0.35,
  });
  const bushMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#274E46' : mood === 'golden' ? '#6E9B52' : '#5F9A58',
    roughness: 0.85,
    flatShading: true,
  });
  disposables.push(grassTex, grassTopMat, grassSideMat, soilMat, stoneMat, trunkMat, fenceMat, postMat, bushMat);

  const grassH = 0.15;
  const lawnMesh = new THREE.Mesh(
    new THREE.BoxGeometry(islandW, grassH, islandD),
    [grassSideMat, grassSideMat, grassTopMat, soilMat, grassSideMat, grassSideMat]
  );
  lawnMesh.position.set(centerX, lawnY - grassH / 2, centerZ);
  lawnMesh.receiveShadow = true;
  lawnMesh.castShadow = true;
  group.add(lawnMesh);

  // Handcrafted terracotta earth layer underneath the grass slab
  const soilH = 0.22;
  const soilMesh = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.16, soilH, islandD - 0.16), soilMat);
  soilMesh.position.set(centerX, lawnY - grassH - soilH / 2, centerZ);
  soilMesh.castShadow = true;
  soilMesh.receiveShadow = true;
  group.add(soilMesh);

  // Soft studio drop shadow beneath the entire floating garden island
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

  // 2. Stylized Trees framing the wider back-corner & outer lawn (never blocking front view!)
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

  // 2b. Shimmering Miniature Garden Pond with smooth river pebbles & lily pads on the visible right lawn!
  const pondX = width / 2 + 1.42;
  const pondZ = -0.75;
  const waterMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#244A64' : mood === 'golden' ? '#6CA6B2' : '#6CC2D4',
    roughness: 0.15,
    metalness: 0.12,
  });
  const lilyMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#2D5E47' : '#5EA45B',
    roughness: 0.72,
  });
  const lotusMat = new THREE.MeshStandardMaterial({ color: '#F5A9BC', roughness: 0.65 });
  disposables.push(waterMat, lilyMat, lotusMat);

  const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.035, 22), waterMat);
  pondWater.scale.set(0.88, 1, 1.28);
  pondWater.position.set(pondX, lawnY + 0.008, pondZ);
  pondWater.receiveShadow = true;
  group.add(pondWater);

  // Smooth river pebbles rimming the pond
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const px = pondX + Math.cos(ang) * 0.60;
    const pz = pondZ + Math.sin(ang) * 0.86;
    const r = 0.075 + (i % 3) * 0.025;
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stoneMat);
    pebble.scale.set(1.2, 0.55, 1.0);
    pebble.position.set(px, lawnY + 0.025, pz);
    pebble.castShadow = true;
    group.add(pebble);
  }
  // Floating lily pads + tiny pink lotus flower
  for (const [lx, lz, lr] of [[pondX - 0.16, pondZ - 0.18, 0.14], [pondX + 0.14, pondZ + 0.24, 0.12]] as [number, number, number][]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.012, 14), lilyMat);
    pad.position.set(lx, lawnY + 0.030, lz);
    group.add(pad);
  }
  const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), lotusMat);
  lotus.scale.set(1.1, 0.7, 1.1);
  lotus.position.set(pondX - 0.16, lawnY + 0.052, pondZ - 0.18);
  group.add(lotus);

  // 2c. Cozy Wooden Garden Bench on the front-left lawn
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
    leg.castShadow = true;
    benchGroup.add(leg);
  }
  group.add(benchGroup);

  // 2d. Cute Garden Mailbox by the front stepping-stone path
  const mbGroup = new THREE.Group();
  mbGroup.position.set(width / 2 + 1.18, lawnY, depth / 2 + 1.55);
  const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 8), trunkMat);
  mbPost.position.y = 0.34;
  mbPost.castShadow = true;
  mbGroup.add(mbPost);
  const mbMat = new THREE.MeshStandardMaterial({ color: '#D6705A', roughness: 0.55 });
  disposables.push(mbMat);
  const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.32), mbMat);
  mbBox.position.y = 0.72;
  mbBox.castShadow = true;
  mbGroup.add(mbBox);
  group.add(mbGroup);

  // 3. Cozy Wooden Garden Fence along back exterior edges
  const northFenceLen = Math.max(2.6, width + 0.6);
  const northFence = buildFenceSegment(northFenceLen, fenceMat);
  northFence.position.set(0.15, lawnY, minZ + 0.28);
  group.add(northFence);

  const westFenceLen = Math.max(2.6, depth + 0.6);
  const westFence = buildFenceSegment(westFenceLen, fenceMat);
  westFence.rotation.y = Math.PI / 2;
  westFence.position.set(minX + 0.28, lawnY, 0.15);
  group.add(westFence);

  // 4. Flower-dotted Garden Bushes around the wider perimeter
  const flowerPalette = mood === 'night' ? ['#E8D6A8', '#D8A2B8', '#A5B8D8'] : ['#FFF4CC', '#F28B82', '#F7B764', '#C9A7EB'];
  const bushSpots: [number, number, number][] = [
    [width / 2 + 0.75, -depth / 2 + 0.25, 0.98],
    [width / 2 + 1.65, -depth / 2 + 1.15, 0.85],
    [width / 2 + 0.88, depth / 2 - 0.55, 0.86],
    [-width / 2 + 0.25, depth / 2 + 0.78, 0.92],
    [-width / 2 - 0.85, depth / 2 + 1.45, 0.95],
    [0.05, -depth / 2 - T - 0.88, 1.08],
    [-width / 2 - T - 0.85, -depth / 2 + 0.65, 0.98],
  ];
  for (const [bx, bz, bs] of bushSpots) {
    group.add(buildBushWithFlowers(bx, lawnY, bz, bs, bushMat, flowerPalette, disposables));
  }

  // 5. Stepping-Stone Garden Walkway extending across the wider lawn
  const stones: [number, number, number, number][] = [
    [0.18, depth / 2 + 0.62, 0.34, 0.22],
    [0.74, depth / 2 + 0.82, 0.30, 0.22],
    [1.26, depth / 2 + 1.05, 0.30, 0.22],
    [1.76, depth / 2 + 1.28, 0.28, 0.22],
    [width / 2 + 0.58, 0.55, 0.26, 0.32],
    [width / 2 + 0.66, 1.18, 0.26, 0.30],
    [width / 2 + 0.78, 1.78, 0.26, 0.28],
    [width / 2 + 0.58, -0.15, 0.25, 0.28],
  ];
  for (const [sx, sz, rx, rz] of stones) {
    if (sx > maxX - 0.25 || sz > maxZ - 0.25) continue;
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.045, 8), stoneMat);
    stone.scale.set(1, 1, rz / rx);
    stone.position.set(sx, lawnY + 0.015, sz);
    stone.receiveShadow = true;
    group.add(stone);
  }

  // 6. Warm Exterior Pathway Lanterns (glow softly in Golden Hour & Night!)
  const lanternsLit = mood === 'night' || mood === 'golden';
  group.add(buildGardenLantern(width / 2 + 0.92, lawnY, depth / 2 + 0.78, lanternsLit, postMat, disposables));
  group.add(buildGardenLantern(-width / 2 + 0.95, lawnY, depth / 2 + 0.92, lanternsLit, postMat, disposables));
  group.add(buildGardenLantern(width / 2 + 0.96, lawnY, -depth / 2 + 0.90, lanternsLit, postMat, disposables));

  // 7. Living Outdoor Atmosphere: Butterflies (Day/Golden), Fireflies (Night), or 3D Rain Streaks (Rain)!
  let fireflies: THREE.Points | undefined;
  let rainLines: THREE.LineSegments | undefined;

  if (rain) {
    // 3D falling diagonal rain streaks strictly OUTSIDE the room footprint!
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
      // Skip drops that would fall inside the cozy dry room!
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
  } else if (mood === 'night') {
    // Warm golden fireflies drifting lazily over the garden lawn at night!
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
  } else {
    // Cheerful tiny butterflies fluttering around the sunny flower beds!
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
    fireflies,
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
