import * as THREE from 'three';
import { ExteriorSetting, LightingMood, RoomState } from '../store/types';
import { FLOOR_SLAB_HEIGHT, WALL_THICKNESS } from './roomBuilder';
import { getContactShadowTexture, getSoftDotTexture } from './textures';

export const EXTERIOR_SETTINGS: { id: ExteriorSetting; label: string; emoji: string; vibe: string }[] = [
  { id: 'garden', label: 'Garden', emoji: '🏡', vibe: 'Meadow, pond & blossoms' },
  { id: 'forest', label: 'Forest', emoji: '🌲', vibe: 'Pine woods & fireflies' },
  { id: 'street', label: 'Busy Street', emoji: '🏙️', vibe: 'Twin avenues, cafés & taxis' },
  { id: 'snow', label: 'Snowy Peaks', emoji: '🏔️', vibe: 'Alpine pines & falling snow' },
  { id: 'penthouse', label: 'Penthouse', emoji: '🌆', vibe: 'Skyscraper terrace & skyline' },
  { id: 'beach', label: 'Tropical Beach', emoji: '🏖️', vibe: 'Golden sand, waves & palms' },
  { id: 'zen', label: 'Sakura Zen', emoji: '🌸', vibe: 'Raked gravel, koi & red bridge' },
  { id: 'autumn', label: 'Autumn Park', emoji: '🍂', vibe: 'Crimson maples, brook & leaves' },
  { id: 'desert', label: 'Desert Oasis', emoji: '🏜️', vibe: 'Red-rock mesas, cacti & oasis' },
  { id: 'sky_island', label: 'Sky Island', emoji: '☁️', vibe: 'Floating clouds & balloons' },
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
  // Glowing taxi sign on yellow cabs + soft headlight beam pool on road at night!
  if (colorHex.toUpperCase() === '#F2C138' || colorHex.toUpperCase() === '#E5B952') {
    const signMat = new THREE.MeshBasicMaterial({ color: '#FFF4B8' });
    disposables.push(signMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.20), signMat);
    sign.position.set(-0.02, 0.56, 0);
    g.add(sign);
  }
  if (isNight) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#FFF2B8',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const tailGlowMat = new THREE.MeshBasicMaterial({
      color: '#FF4A4A',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    disposables.push(beamMat, tailGlowMat);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.56), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0.92, 0.02, 0);
    g.add(beam);
    const tglow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.48), tailGlowMat);
    tglow.rotation.x = -Math.PI / 2;
    tglow.position.set(-0.68, 0.02, 0);
    g.add(tglow);
  }
  return g;
}

function buildCityBus(
  colorHex: string,
  isNight: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.5 });
  const winMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFE5A3' : '#94BDD4' });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#26282C', roughness: 0.8 });
  disposables.push(bodyMat, roofMat, winMat, wheelMat);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 0.58), bodyMat);
  body.position.y = 0.39;
  body.castShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.54), roofMat);
  roof.position.y = 0.69;
  g.add(roof);
  // Glowing passenger side windows & front windshield
  const sideWins = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.20, 0.60), winMat);
  sideWins.position.set(-0.04, 0.46, 0);
  g.add(sideWins);
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.46), winMat);
  frontWin.position.set(0.80, 0.46, 0);
  g.add(frontWin);
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.28, 0.28]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(sx, 0.11, sz);
      g.add(w);
    }
  }
  if (isNight) {
    const beamMat = new THREE.MeshBasicMaterial({ color: '#FFF3BD', transparent: true, opacity: 0.30, depthWrite: false });
    disposables.push(beamMat);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.64), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(1.36, 0.02, 0);
    g.add(beam);
  }
  return g;
}

function buildPedestrian(
  coatHex: string,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#F0C9A8', roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#384050', roughness: 0.85 });
  disposables.push(coatMat, skinMat, pantsMat);

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 8), pantsMat);
  legs.position.y = 0.11;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.26, 8), coatMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skinMat);
  head.position.y = 0.54;
  g.add(legs, torso, head);
  return g;
}

function buildTrafficLight(
  x: number,
  y: number,
  z: number,
  rotY: number,
  isGreen: boolean,
  postMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.85, 8), postMat);
  pole.position.y = 0.925;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), postMat);
  arm.position.set(0.24, 1.76, 0);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.40, 0.16), postMat);
  housing.position.set(0.46, 1.62, 0);
  g.add(pole, arm, housing);

  const colors: [string, number, boolean][] = [
    ['#FF4B4B', 1.73, !isGreen],
    ['#FFBF3C', 1.62, false],
    ['#48E57C', 1.51, isGreen],
  ];
  for (const [col, ly, lit] of colors) {
    const lMat = new THREE.MeshBasicMaterial({ color: lit ? col : '#262B33' });
    disposables.push(lMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), lMat);
    bulb.position.set(0.46, ly, 0.075);
    g.add(bulb);
    const bulbB = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), lMat);
    bulbB.position.set(0.46, ly, -0.075);
    g.add(bulbB);
  }
  return g;
}

function buildStorefrontAwning(
  w: number,
  colorA: string,
  colorB: string,
  isNight: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const winMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFE3A0' : '#D9ECF5' });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2B313D', roughness: 0.55 });
  const matA = new THREE.MeshStandardMaterial({ color: colorA, roughness: 0.70 });
  const matB = new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.70 });
  const signMat = new THREE.MeshBasicMaterial({ color: isNight ? colorA : colorA });
  const signGlowMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFF3C4' : '#FAF6EE' });
  disposables.push(winMat, frameMat, matA, matB, signMat, signGlowMat);

  // Warm illuminated ground-floor shopfront window + mullion frame
  const shopFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.02, 0.04), frameMat);
  shopFrame.position.set(0, 0.58, 0.01);
  g.add(shopFrame);
  const shopWin = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, 0.88), winMat);
  shopWin.position.set(0, 0.58, 0.036);
  g.add(shopWin);

  // Warm light spill onto the sidewalk in front of the café at night
  if (isNight) {
    const spillMat = new THREE.MeshBasicMaterial({
      color: '#FFDF91',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    disposables.push(spillMat);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, 0.95), spillMat);
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.025, 0.50);
    g.add(spill);
  }

  // Glowing shop signboard above the awning
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 0.24, 0.06), signMat);
  signBack.position.set(0, 1.54, 0.04);
  const signBar = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.52, 0.08), signGlowMat);
  signBar.position.set(0, 1.54, 0.075);
  g.add(signBack, signBar);

  // Striped café/bakery fabric awning projecting over the sidewalk!
  const stripes = 6;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.055, 0.56), i % 2 === 0 ? matA : matB);
    s.position.set(-w / 2 + sw / 2 + i * sw, 1.22, 0.28);
    s.rotation.x = 0.28;
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

function buildSidewalkCafeSet(
  umbrellaHex: string,
  isNight: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: '#39414E', roughness: 0.45 });
  const topMat = new THREE.MeshStandardMaterial({ color: '#F5EFE4', roughness: 0.6 });
  const umbMat = new THREE.MeshStandardMaterial({ color: umbrellaHex, roughness: 0.72, flatShading: true });
  disposables.push(metalMat, topMat, umbMat);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.12, 8), metalMat);
  pole.position.y = 0.56;
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 12), topMat);
  tbl.position.y = 0.44;
  tbl.castShadow = true;
  const umb = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.26, 8), umbMat);
  umb.position.y = 1.14;
  umb.castShadow = true;
  g.add(pole, tbl, umb);

  // Two cute sidewalk bistro chairs
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8), metalMat);
    seat.position.set(sx, 0.26, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.26, 6), metalMat);
    leg.position.set(sx, 0.13, 0);
    g.add(seat, leg);
  }
  if (isNight) {
    const candleMat = new THREE.MeshBasicMaterial({ color: '#FFE599' });
    disposables.push(candleMat);
    const candle = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), candleMat);
    candle.position.y = 0.49;
    g.add(candle);
  }
  return g;
}

function buildCornerKiosk(
  isNight: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: isNight ? '#2F5C58' : '#3C7A75', roughness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#D65A4F', roughness: 0.68 });
  const winMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFE59E' : '#EBF4F8' });
  const counterMat = new THREE.MeshStandardMaterial({ color: '#D9B88C', roughness: 0.72 });
  disposables.push(baseMat, roofMat, winMat, counterMat);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 1.18), baseMat);
  body.position.y = 0.48;
  body.castShadow = true;
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.42, 0.96), winMat);
  win.position.y = 0.68;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 1.06), counterMat);
  counter.position.y = 0.46;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 1.36), roofMat);
  roof.position.y = 1.04;
  roof.castShadow = true;
  g.add(body, win, counter, roof);

  if (isNight) {
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#FFE08A',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    disposables.push(glowMat);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16), glowMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.02;
    g.add(pool);
  }
  return g;
}

function makeCityGridTexture(isNight: boolean, isGolden: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Concrete city block sidewalk base
  ctx.fillStyle = isNight ? '#2B3140' : isGolden ? '#B9AEA0' : '#BEC2C6';
  ctx.fillRect(0, 0, size, size);

  // Subtle sidewalk paving lines
  ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Two-lane avenues (horizontal & vertical) forming Manhattan city blocks
  const roadW = 108;
  const roadColor = isNight ? '#191E29' : isGolden ? '#4A4D56' : '#4E555E';
  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, size, roadW);
  ctx.fillRect(0, 0, roadW, size);

  // Curb edge highlights
  ctx.fillStyle = isNight ? '#3A4254' : '#D2D4D6';
  ctx.fillRect(roadW, roadW, size - roadW, 6);
  ctx.fillRect(roadW, roadW, 6, size - roadW);

  // Dashed yellow/cream center lane lines
  ctx.fillStyle = isNight ? '#CFA84E' : '#F0CA65';
  for (let p = roadW + 24; p < size - 12; p += 34) {
    ctx.fillRect(p, roadW / 2 - 2, 18, 4);
    ctx.fillRect(roadW / 2 - 2, p, 4, 18);
  }

  // Crisp white zebra crosswalk stripes around the intersection
  ctx.fillStyle = isNight ? '#68738A' : '#E8ECEF';
  for (let s = 14; s < roadW - 14; s += 16) {
    ctx.fillRect(roadW + 6, s, 14, 8);
    ctx.fillRect(s, roadW + 6, 8, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

function makeSkyscraperFacadeTexture(
  style: 'artdeco' | 'modern' | 'curtain',
  wallHex: string,
  winDarkHex: string,
  winLitHex: string,
  isNight: boolean,
  cols: number,
  rows: number,
  seed: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural stone/concrete vertical piers for Art-Deco towers
  if (style === 'artdeco') {
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let c = 0; c <= cols; c++) {
      const px = Math.round((c / cols) * w);
      ctx.fillRect(px - 2, 0, 4, h);
    }
  }

  const padX = style === 'curtain' ? 6 : 10;
  const padY = style === 'curtain' ? 14 : 12;
  const cellW = (w - padX * 2) / cols;
  const cellH = (h - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    if (style === 'modern' || style === 'curtain') {
      ctx.fillStyle = wallHex;
      ctx.fillRect(0, padY + r * cellH - 3, w, style === 'curtain' ? 8 : 6);
    }
    for (let c = 0; c < cols; c++) {
      const hash = ((r * 37 + c * 17 + seed * 53) % 100 + 100) % 100;
      const litChance = isNight ? 48 : 28;
      const isLit = hash < litChance;
      const insetX = style === 'curtain' ? 2 : style === 'modern' ? 3 : 5;
      const insetY = style === 'curtain' ? 5 : style === 'modern' ? 5 : 4;
      const rx = padX + c * cellW + insetX;
      const ry = padY + r * cellH + insetY;
      const rw = Math.max(4, cellW - insetX * 2);
      const rh = Math.max(6, cellH - insetY * 2);

      ctx.fillStyle = isLit ? winLitHex : winDarkHex;
      ctx.fillRect(rx, ry, rw, rh);

      // Subtle sky reflection band inside glass panes
      ctx.fillStyle = isLit ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(rx, ry, rw, Math.max(2, rh * 0.28));

      // Crisp dark mullion frame
      ctx.strokeStyle = 'rgba(20, 26, 36, 0.45)';
      ctx.lineWidth = style === 'curtain' ? 2 : 1.5;
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeZenGravelTexture(isNight: boolean, isGolden: boolean): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isNight ? '#444C5E' : isGolden ? '#E6D9C7' : '#EAE5DC';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.08)' : 'rgba(130,118,104,0.18)';
  ctx.lineWidth = 3;
  for (let y = 8; y < size; y += 16) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 2) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function buildPalmTree(
  x: number,
  y: number,
  z: number,
  scale: number,
  lean: number,
  mood: LightingMood,
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; crown: THREE.Object3D } {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#4F3C2F' : '#9B724E',
    roughness: 0.86,
    flatShading: true,
  });
  const frondMat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#255645' : mood === 'golden' ? '#58944C' : '#4BA356',
    roughness: 0.78,
    flatShading: true,
  });
  const nutMat = new THREE.MeshStandardMaterial({ color: '#63412A', roughness: 0.8 });
  disposables.push(trunkMat, frondMat, nutMat);

  let cx = 0;
  let cy = 0;
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const h = 0.44 * scale;
    const rBot = (0.14 - i * 0.015) * scale;
    const rTop = (0.12 - i * 0.014) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), trunkMat);
    const tilt = lean * (i + 1) * 0.09;
    seg.position.set(cx + Math.sin(tilt) * h * 0.5, cy + h * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    g.add(seg);
    cx += Math.sin(tilt) * h * 0.88;
    cy += Math.cos(tilt) * h * 0.96;
  }

  const crown = new THREE.Group();
  crown.position.set(cx, cy, 0);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.2;
    const leaf = new THREE.Group();
    leaf.rotation.y = ang;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.26 * scale, 1.35 * scale, 5), frondMat);
    blade.scale.set(1.0, 1.0, 0.25);
    blade.rotation.z = -Math.PI * 0.42;
    blade.position.set(0.58 * scale, 0.08 * scale, 0);
    blade.castShadow = true;
    leaf.add(blade);
    crown.add(leaf);
  }
  for (const [nx, nz] of [[0.10, 0.08], [-0.10, 0.06], [0.0, -0.10]]) {
    const nut = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085 * scale, 0), nutMat);
    nut.position.set(nx * scale, -0.06 * scale, nz * scale);
    crown.add(nut);
  }
  g.add(crown);
  return { group: g, crown };
}

function buildStoneToroLantern(
  x: number,
  y: number,
  z: number,
  lit: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoneMat = new THREE.MeshStandardMaterial({ color: lit ? '#7B828E' : '#B8B4AA', roughness: 0.9, flatShading: true });
  const glowMat = new THREE.MeshBasicMaterial({ color: lit ? '#FFE28A' : '#E7DEC8' });
  disposables.push(stoneMat, glowMat);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 6), stoneMat);
  base.position.y = 0.07;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.48, 6), stoneMat);
  stem.position.y = 0.38;
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.10, 6), stoneMat);
  plat.position.y = 0.66;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), glowMat);
  box.position.y = 0.82;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.22, 6), stoneMat);
  roof.position.y = 1.04;
  roof.castShadow = true;
  g.add(base, stem, plat, box, roof);
  return g;
}

function buildSaguaroCactus(
  x: number,
  y: number,
  z: number,
  scale: number,
  mood: LightingMood,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mat = new THREE.MeshStandardMaterial({
    color: mood === 'night' ? '#2A5944' : '#4E8F5B',
    roughness: 0.82,
    flatShading: true,
  });
  disposables.push(mat);

  const mainH = 1.85 * scale;
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * scale, mainH, 6, 8), mat);
  trunk.position.y = mainH / 2 + 0.12 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const armL1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.38 * scale, 5, 8), mat);
  armL1.rotation.z = Math.PI / 2;
  armL1.position.set(-0.24 * scale, 1.05 * scale, 0);
  const armL2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.56 * scale, 5, 8), mat);
  armL2.position.set(-0.42 * scale, 1.34 * scale, 0);
  armL2.castShadow = true;

  const armR1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * scale, 0.34 * scale, 5, 8), mat);
  armR1.rotation.z = Math.PI / 2;
  armR1.position.set(0.22 * scale, 0.78 * scale, 0);
  const armR2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * scale, 0.46 * scale, 5, 8), mat);
  armR2.position.set(0.38 * scale, 1.02 * scale, 0);
  armR2.castShadow = true;

  g.add(armL1, armL2, armR1, armR2);
  return g;
}

function buildHotAirBalloon(
  colA: string,
  colB: string,
  scale: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: colA, roughness: 0.65, flatShading: true });
  const matB = new THREE.MeshStandardMaterial({ color: colB, roughness: 0.65, flatShading: true });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#9C734B', roughness: 0.85 });
  disposables.push(matA, matB, basketMat);

  const env = new THREE.Mesh(new THREE.SphereGeometry(0.75 * scale, 10, 8), matA);
  env.scale.set(1, 1.18, 1);
  env.position.y = 1.35 * scale;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.76 * scale, 0.72 * scale, 0.34 * scale, 10), matB);
  band.position.y = 1.36 * scale;
  const neck = new THREE.Mesh(new THREE.ConeGeometry(0.45 * scale, 0.58 * scale, 10), matA);
  neck.rotation.x = Math.PI;
  neck.position.y = 0.55 * scale;
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.26 * scale, 0.32 * scale), basketMat);
  basket.position.y = 0.05 * scale;
  g.add(env, band, neck, basket);
  return g;
}

function buildSunLounger(
  woodMat: THREE.Material,
  cushionMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.50), woodMat);
  frame.position.set(0, 0.17, 0);
  frame.castShadow = true;
  frame.receiveShadow = true;
  g.add(frame);

  for (const [lx, lz] of [[-0.48, -0.20], [-0.48, 0.20], [0.46, -0.20], [0.46, 0.20]] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.05), woodMat);
    leg.position.set(lx, 0.085, lz);
    g.add(leg);
  }

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.065, 0.46), cushionMat);
  pad.position.set(0.18, 0.23, 0);
  pad.castShadow = true;
  pad.receiveShadow = true;
  g.add(pad);

  const backGroup = new THREE.Group();
  backGroup.position.set(-0.20, 0.21, 0);
  backGroup.rotation.z = -0.52;
  const backWood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.48), woodMat);
  backWood.position.set(-0.22, 0, 0);
  const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.45), cushionMat);
  backPad.position.set(-0.21, 0.048, 0);
  backPad.castShadow = true;
  backGroup.add(backWood, backPad);
  g.add(backGroup);

  const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.34, 10), cushionMat);
  pillow.rotation.x = Math.PI / 2;
  pillow.position.set(-0.46, 0.43, 0);
  g.add(pillow);

  return g;
}

function buildSkyscraper(
  w: number,
  h: number,
  d: number,
  style: 'artdeco' | 'modern',
  wallHex: string,
  mood: LightingMood,
  seed: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const isNight = mood === 'night';
  const isGolden = mood === 'golden';

  const winDarkHex = isNight ? '#1B253A' : isGolden ? '#4A5B73' : '#587490';
  const winLitHex = isNight ? '#FFE099' : isGolden ? '#FFE2B5' : '#D9ECF7';
  const cols = Math.max(3, Math.round(w * 2.4));
  const rows = Math.max(8, Math.round(h * 1.8));

  const facadeTex = makeSkyscraperFacadeTexture(style, wallHex, winDarkHex, winLitHex, isNight, cols, rows, seed);
  const facadeMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: style === 'modern' ? 0.55 : 0.78,
    metalness: style === 'modern' ? 0.14 : 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isNight ? '#2B3447' : isGolden ? '#C5B8AC' : '#BFC8D2',
    roughness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    roughness: 0.75,
  });
  disposables.push(facadeTex, facadeMat, roofMat, trimMat);

  const sideMats = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
  const mainH = style === 'artdeco' ? h * 0.76 : h;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(w, mainH, d), sideMats);
  tower.position.y = mainH / 2;
  g.add(tower);

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), trimMat);
  parapet.position.y = mainH + 0.05;
  g.add(parapet);

  if (style === 'artdeco') {
    const tier1H = h * 0.15;
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, tier1H, d * 0.72), sideMats);
    tier1.position.y = mainH + tier1H / 2;
    g.add(tier1);

    const tier2H = h * 0.09;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, tier2H, d * 0.44), sideMats);
    tier2.position.y = mainH + tier1H + tier2H / 2;
    g.add(tier2);

    const spireMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#8A9BB8' : '#7D8794',
      roughness: 0.35,
      metalness: 0.55,
    });
    disposables.push(spireMat);
    const spireH = 1.15 + (seed % 3) * 0.45;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.06, spireH, 6), spireMat);
    spire.position.y = mainH + tier1H + tier2H + spireH / 2;
    g.add(spire);
  } else {
    const mech = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.38, d * 0.42), roofMat);
    mech.position.set(0.06, mainH + 0.24, -0.05);
    g.add(mech);
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.22, d * 0.22), trimMat);
    hvac.position.set(-w * 0.24, mainH + 0.16, d * 0.18);
    g.add(hvac);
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

  const marginBack = setting === 'penthouse' ? 0.32 : 6.4;
  const marginFront = setting === 'penthouse' ? 2.25 : 5.4;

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
    beach: {
      morning: ['#EED6A8', '#DFC18C', '#F7E7C4', '#D6B680', '#C4A26B'],
      golden: ['#E8BE8C', '#D6A470', '#F5D6AD', '#C49160', '#A8794F'],
      night: ['#4D4D5E', '#3D3E4E', '#5E5F72', '#353747', '#2B2D3C'],
    },
    zen: {
      morning: ['#EAE5DC', '#DAD2C5', '#F5F1EA', '#CCC2B2', '#8B8175'],
      golden: ['#E5D6C2', '#D4C0A8', '#F2E7D7', '#C2AE96', '#827364'],
      night: ['#444C5E', '#363E4F', '#555E72', '#2E3546', '#252B3A'],
    },
    autumn: {
      morning: ['#A49C54', '#C97B3A', '#D9A744', '#857F42', '#7E5E3E'],
      golden: ['#AE944D', '#D26E35', '#E5A942', '#8C743B', '#735337'],
      night: ['#3B3F3B', '#543A2E', '#525242', '#2D302D', '#2F2621'],
    },
    desert: {
      morning: ['#E5B785', '#D49E6A', '#F2CCA2', '#C58D5B', '#9E6944'],
      golden: ['#E2A274', '#C98355', '#F2BE94', '#B56E44', '#8E5236'],
      night: ['#524148', '#42333A', '#655059', '#392B32', '#2D2228'],
    },
    sky_island: {
      morning: ['#86C77A', '#73B568', '#A0DA92', '#64A35C', '#8C6E52'],
      golden: ['#95BA68', '#80A356', '#B2D17C', '#6F904A', '#85654B'],
      night: ['#2F4F52', '#233E42', '#3E6568', '#1F363A', '#3D312C'],
    },
  };
  if (setting !== 'penthouse' && setting !== 'sky_island') {
    const [tBase, tDot, tLight] = topPalette[setting][mood];
    const groundTex =
      setting === 'street'
        ? makeCityGridTexture(mood === 'night', mood === 'golden')
        : setting === 'zen'
          ? makeZenGravelTexture(mood === 'night', mood === 'golden')
          : makeSpeckledTexture(tBase, tDot, tLight, 14);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: setting === 'snow' ? 0.65 : rain ? 0.60 : 0.90,
    });
    disposables.push(groundTex, groundMat);

    // Expansive continuous world ground stretching seamlessly to the horizon!
    const worldGround = new THREE.Mesh(new THREE.PlaneGeometry(62, 62), groundMat);
    worldGround.rotation.x = -Math.PI / 2;
    worldGround.position.set(0, lawnY, 0);
    worldGround.receiveShadow = true;
    group.add(worldGround);
  }

  let fireflies: THREE.Points | undefined;
  let snowFlakes: THREE.Points | undefined;
  let rainLines: THREE.LineSegments | undefined;

  // ============================================================================
  // SETTING 1: EXPANSIVE COUNTRYSIDE GARDEN & MEADOW
  // ============================================================================
  if (setting === 'garden') {
    const fenceMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#5E534A' : '#DECBB2', roughness: 0.78 });
    const bushMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#274E46' : mood === 'golden' ? '#6E9B52' : '#5F9A58',
      roughness: 0.85,
      flatShading: true,
    });
    const hillMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#1E3538' : mood === 'golden' ? '#7E9C52' : '#73A45D',
      roughness: 0.90,
      flatShading: true,
    });
    disposables.push(fenceMat, bushMat, hillMat);

    // Gentle rolling countryside hills in the background
    for (const [hx, hz, rx, ry, rz] of [
      [-width / 2 - 5.5, -depth / 2 - 6.8, 5.2, 1.55, 3.8],
      [1.2, -depth / 2 - 7.8, 6.0, 1.85, 4.2],
      [width / 2 + 5.8, -depth / 2 - 6.0, 4.8, 1.45, 3.6],
      [-width / 2 - 7.4, 0.8, 4.4, 1.35, 5.2],
    ] as [number, number, number, number, number][]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), hillMat);
      hill.scale.set(rx, ry, rz);
      hill.position.set(hx, lawnY - ry * 0.32, hz);
      hill.receiveShadow = true;
      group.add(hill);
    }

    // Lush 16-tree botanical grove (oaks, pines & cherry blossoms across near + far rings!)
    const treeSpecs: Array<{ kind: 'oak' | 'pine' | 'blossom'; x: number; z: number; scale: number; phase: number }> = [
      { kind: 'oak', x: -width / 2 - T - 1.7, z: -depth / 2 - T - 1.6, scale: 1.24, phase: 0.4 },
      { kind: 'pine', x: width / 2 - 0.5, z: -depth / 2 - T - 1.9, scale: 1.18, phase: 1.7 },
      { kind: 'oak', x: width / 2 + 1.6, z: -depth / 2 - T - 1.1, scale: 0.98, phase: 2.2 },
      { kind: 'blossom', x: -width / 2 - T - 1.8, z: depth / 2 - 0.6, scale: 1.08, phase: 2.9 },
      { kind: 'pine', x: -width / 2 - T - 2.1, z: 0.2, scale: 0.96, phase: 4.1 },
      { kind: 'blossom', x: 0.15, z: -depth / 2 - T - 2.1, scale: 1.02, phase: 5.0 },
      // Outer sunlit meadow grove
      { kind: 'oak', x: -width / 2 - 4.4, z: -depth / 2 - 4.2, scale: 1.45, phase: 0.8 },
      { kind: 'blossom', x: -1.6, z: -depth / 2 - 4.8, scale: 1.32, phase: 1.5 },
      { kind: 'pine', x: 2.8, z: -depth / 2 - 4.6, scale: 1.42, phase: 2.4 },
      { kind: 'oak', x: width / 2 + 4.2, z: -depth / 2 - 3.6, scale: 1.35, phase: 3.1 },
      { kind: 'blossom', x: width / 2 + 4.4, z: -0.2, scale: 1.18, phase: 3.9 },
      { kind: 'oak', x: width / 2 + 4.8, z: depth / 2 + 2.2, scale: 1.12, phase: 4.7 },
      { kind: 'pine', x: -width / 2 - 4.6, z: -1.4, scale: 1.32, phase: 5.3 },
      { kind: 'oak', x: -width / 2 - 4.8, z: 2.4, scale: 1.25, phase: 0.2 },
      { kind: 'blossom', x: -width / 2 - 3.4, z: depth / 2 + 3.4, scale: 1.05, phase: 1.9 },
      { kind: 'pine', x: 1.4, z: depth / 2 + 4.6, scale: 0.92, phase: 2.7 },
    ];
    for (const ts of treeSpecs) {
      const built = buildStylizedTree(ts.kind, ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: rain ? 0.036 : 0.018 });
    }

    // Expanded garden pond with pebbles & lotus lily pads
    const pondX = width / 2 + 2.05;
    const pondZ = -0.65;
    const waterMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#244A64' : mood === 'golden' ? '#6CA6B2' : '#6CC2D4',
      roughness: 0.15,
      metalness: 0.12,
    });
    const lilyMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#2D5E47' : '#5EA45B', roughness: 0.72 });
    const lotusMat = new THREE.MeshStandardMaterial({ color: '#F5A9BC', roughness: 0.65 });
    disposables.push(waterMat, lilyMat, lotusMat);

    const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.035, 24), waterMat);
    pondWater.scale.set(0.92, 1, 1.35);
    pondWater.position.set(pondX, lawnY + 0.008, pondZ);
    group.add(pondWater);

    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.03, 0), stoneMat);
      pebble.scale.set(1.2, 0.55, 1.0);
      pebble.position.set(pondX + Math.cos(ang) * 0.94, lawnY + 0.025, pondZ + Math.sin(ang) * 1.36);
      group.add(pebble);
    }
    for (const [lx, lz, lr] of [
      [pondX - 0.25, pondZ - 0.32, 0.17],
      [pondX + 0.22, pondZ + 0.38, 0.15],
      [pondX - 0.12, pondZ + 0.52, 0.13],
    ] as [number, number, number][]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.012, 14), lilyMat);
      pad.position.set(lx, lawnY + 0.030, lz);
      group.add(pad);
    }
    const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), lotusMat);
    lotus.scale.set(1.1, 0.7, 1.1);
    lotus.position.set(pondX - 0.25, lawnY + 0.055, pondZ - 0.32);
    group.add(lotus);

    // Wooden bench & red mailbox
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-width / 2 + 0.75, lawnY, depth / 2 + 1.55);
    benchGroup.rotation.y = Math.PI;
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.35), fenceMat);
    bSeat.position.set(0, 0.30, 0);
    bSeat.castShadow = true;
    benchGroup.add(bSeat);
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.28, 0.05), fenceMat);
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
    mbGroup.position.set(width / 2 + 1.25, lawnY, depth / 2 + 1.65);
    const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 8), trunkMat);
    mbPost.position.y = 0.34;
    mbGroup.add(mbPost);
    const mbMat = new THREE.MeshStandardMaterial({ color: '#D6705A', roughness: 0.55 });
    disposables.push(mbMat);
    const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.32), mbMat);
    mbBox.position.y = 0.72;
    mbGroup.add(mbBox);
    group.add(mbGroup);

    // Cozy timber yard fences enclosing the inner garden
    const yardBackZ = -depth / 2 - T - 2.95;
    const yardLeftX = -width / 2 - T - 2.95;
    const northFence = buildFenceSegment(Math.max(4.8, width + 3.2), fenceMat);
    northFence.position.set(0.35, lawnY, yardBackZ);
    group.add(northFence);
    const westFence = buildFenceSegment(Math.max(4.8, depth + 3.2), fenceMat);
    westFence.rotation.y = Math.PI / 2;
    westFence.position.set(yardLeftX, lawnY, 0.35);
    group.add(westFence);

    const flowerPalette = mood === 'night' ? ['#E8D6A8', '#D8A2B8', '#A5B8D8'] : ['#FFF4CC', '#F28B82', '#F7B764', '#C9A7EB'];
    for (const [bx, bz, bs] of [
      [width / 2 + 0.85, -depth / 2 + 0.25, 1.02],
      [width / 2 + 2.85, -depth / 2 + 1.35, 0.95],
      [width / 2 + 0.95, depth / 2 - 0.45, 0.92],
      [width / 2 + 3.15, depth / 2 + 1.15, 1.08],
      [-width / 2 + 0.25, depth / 2 + 0.85, 0.95],
      [-width / 2 - 1.15, depth / 2 + 1.65, 1.05],
      [-width / 2 - 2.45, depth / 2 + 2.35, 1.12],
      [0.45, depth / 2 + 2.85, 0.96],
      [2.55, depth / 2 + 2.55, 1.04],
      [-width / 2 - 2.85, -0.85, 1.05],
    ] as [number, number, number][]) {
      group.add(buildBushWithFlowers(bx, lawnY, bz, bs, bushMat, flowerPalette, disposables));
    }

    // Winding stepping-stone garden walkway
    for (const [sx, sz, rx, rz] of [
      [0.18, depth / 2 + 0.62, 0.34, 0.22],
      [0.74, depth / 2 + 0.92, 0.30, 0.22],
      [1.32, depth / 2 + 1.25, 0.32, 0.22],
      [1.82, depth / 2 + 1.72, 0.32, 0.24],
      [2.25, depth / 2 + 2.32, 0.34, 0.24],
      [2.65, depth / 2 + 2.98, 0.32, 0.24],
      [width / 2 + 0.62, 0.55, 0.26, 0.32],
      [width / 2 + 0.70, 1.22, 0.26, 0.30],
    ] as [number, number, number, number][]) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.045, 8), stoneMat);
      stone.scale.set(1, 1, rz / rx);
      stone.position.set(sx, lawnY + 0.015, sz);
      group.add(stone);
    }

    group.add(buildGardenLantern(width / 2 + 0.95, lawnY, depth / 2 + 0.85, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.95, lawnY, depth / 2 + 0.95, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(width / 2 + 0.98, lawnY, -depth / 2 + 0.90, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(2.95, lawnY, depth / 2 + 2.85, lanternsLit, postMat, disposables));
  }

  // ============================================================================
  // SETTING 2: DEEP ENCHANTED WOODLAND FOREST
  // ============================================================================
  if (setting === 'forest') {
    const forestTrees: Array<{ kind: 'pine' | 'oak'; x: number; z: number; scale: number; phase: number }> = [
      // Inner woodland ring
      { kind: 'pine', x: -width / 2 - T - 1.35, z: -depth / 2 - T - 1.35, scale: 1.48, phase: 0.2 },
      { kind: 'pine', x: -width / 2 - T - 2.45, z: -depth / 2 - T - 0.25, scale: 1.28, phase: 1.1 },
      { kind: 'pine', x: -width / 2 - T - 1.65, z: 0.55, scale: 1.24, phase: 2.0 },
      { kind: 'oak', x: -width / 2 - T - 1.75, z: depth / 2 - 0.55, scale: 1.15, phase: 2.8 },
      { kind: 'pine', x: -0.45, z: -depth / 2 - T - 1.65, scale: 1.42, phase: 3.4 },
      { kind: 'oak', x: 1.25, z: -depth / 2 - T - 1.75, scale: 1.22, phase: 4.1 },
      { kind: 'pine', x: width / 2 + 0.65, z: -depth / 2 - T - 1.35, scale: 1.38, phase: 4.9 },
      { kind: 'pine', x: width / 2 + 1.85, z: -depth / 2 + 0.35, scale: 1.18, phase: 5.5 },
      { kind: 'pine', x: -width / 2 - T - 0.65, z: depth / 2 + 1.45, scale: 0.95, phase: 0.9 },
      // Deep outer spruce & oak canopy!
      { kind: 'pine', x: -width / 2 - 4.4, z: -depth / 2 - 4.2, scale: 1.75, phase: 0.6 },
      { kind: 'pine', x: -2.2, z: -depth / 2 - 4.8, scale: 1.68, phase: 1.3 },
      { kind: 'oak', x: 0.6, z: -depth / 2 - 5.2, scale: 1.52, phase: 2.1 },
      { kind: 'pine', x: 3.4, z: -depth / 2 - 4.6, scale: 1.65, phase: 2.9 },
      { kind: 'pine', x: width / 2 + 4.2, z: -depth / 2 - 3.4, scale: 1.58, phase: 3.6 },
      { kind: 'oak', x: width / 2 + 4.8, z: -0.8, scale: 1.38, phase: 4.2 },
      { kind: 'pine', x: width / 2 + 4.4, z: 1.8, scale: 1.32, phase: 4.8 },
      { kind: 'pine', x: width / 2 + 3.6, z: depth / 2 + 3.2, scale: 1.18, phase: 5.4 },
      { kind: 'pine', x: -width / 2 - 4.6, z: -1.8, scale: 1.62, phase: 0.4 },
      { kind: 'oak', x: -width / 2 - 5.2, z: 0.8, scale: 1.46, phase: 1.6 },
      { kind: 'pine', x: -width / 2 - 4.4, z: 3.2, scale: 1.38, phase: 2.5 },
      { kind: 'pine', x: -width / 2 - 2.4, z: depth / 2 + 3.8, scale: 1.15, phase: 3.2 },
      { kind: 'oak', x: -0.2, z: depth / 2 + 4.8, scale: 1.05, phase: 4.0 },
      { kind: 'pine', x: -width / 2 - 7.0, z: -depth / 2 - 2.2, scale: 1.72, phase: 1.8 },
      { kind: 'pine', x: width / 2 + 6.8, z: -depth / 2 - 1.5, scale: 1.62, phase: 3.9 },
    ];
    for (const ts of forestTrees) {
      const built = buildStylizedTree(ts.kind, ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: rain ? 0.036 : 0.020 });
    }

    // Winding crystal forest stream curving along the right & front-right clearing!
    const streamMat = new THREE.MeshStandardMaterial({
      color: mood === 'night' ? '#1E3F54' : mood === 'golden' ? '#5A8E9E' : '#5BB0C6',
      roughness: 0.14,
      metalness: 0.16,
    });
    const rockMat = new THREE.MeshStandardMaterial({ color: mood === 'night' ? '#49525E' : '#858B84', roughness: 0.90, flatShading: true });
    const mushCapMat = new THREE.MeshStandardMaterial({ color: '#D65A4F', roughness: 0.65 });
    const mushStemMat = new THREE.MeshStandardMaterial({ color: '#F5EBD8', roughness: 0.8 });
    disposables.push(streamMat, rockMat, mushCapMat, mushStemMat);

    for (const [bx, bz, rw, rl, rot] of [
      [width / 2 + 2.55, -depth / 2 - 1.5, 1.05, 3.6, 0.18],
      [width / 2 + 2.15, 0.85, 1.15, 3.8, -0.25],
      [width / 2 + 1.15, depth / 2 + 2.65, 1.20, 4.2, -0.78],
      [-1.15, depth / 2 + 4.05, 1.25, 4.8, -1.25],
    ] as [number, number, number, number, number][]) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.55, rw * 0.55, 0.03, 14), streamMat);
      seg.scale.set(1, 1, rl / rw);
      seg.rotation.y = rot;
      seg.position.set(bx, lawnY + 0.008, bz);
      group.add(seg);
    }

    // Mossy woodland boulders
    for (const [rx, rz, rs] of [
      [width / 2 + 1.35, 0.35, 0.45],
      [width / 2 + 1.72, 0.82, 0.30],
      [width / 2 + 3.05, 1.95, 0.52],
      [-width / 2 + 0.55, depth / 2 + 1.25, 0.40],
      [0.95, depth / 2 + 1.65, 0.36],
      [-width / 2 - 2.65, depth / 2 + 1.85, 0.48],
    ] as [number, number, number][]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.scale.set(1.2, 0.72, 1.05);
      rock.position.set(rx, lawnY + rs * 0.42, rz);
      rock.castShadow = true;
      group.add(rock);
    }

    // Fallen hollow logs
    for (const [lx, lz, rot, len] of [
      [-width / 2 + 1.35, depth / 2 + 1.35, 0.35, 1.55],
      [width / 2 + 2.85, -1.35, -0.55, 1.45],
    ] as [number, number, number, number][]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, len, 9), trunkMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      log.position.set(lx, lawnY + 0.16, lz);
      log.castShadow = true;
      group.add(log);
    }

    // Cute red-capped woodland toadstool mushroom clusters!
    for (const [mx, mz, ms] of [
      [width / 2 + 0.85, 0.65, 1.05],
      [width / 2 + 1.02, 0.85, 0.75],
      [-width / 2 + 0.95, depth / 2 + 0.88, 0.95],
      [-width / 2 + 1.18, depth / 2 + 0.78, 0.68],
      [-width / 2 - 1.45, depth / 2 + 1.75, 1.0],
      [0.65, depth / 2 + 2.25, 0.85],
    ] as [number, number, number][]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * ms, 0.04 * ms, 0.14 * ms, 8), mushStemMat);
      stem.position.set(mx, lawnY + 0.07 * ms, mz);
      group.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.10 * ms, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mushCapMat);
      cap.position.set(mx, lawnY + 0.13 * ms, mz);
      group.add(cap);
    }

    group.add(buildGardenLantern(width / 2 + 0.88, lawnY, depth / 2 + 0.88, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.25, lawnY, depth / 2 + 1.45, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(width / 2 + 1.65, lawnY, -depth / 2 + 1.15, lanternsLit, postMat, disposables));
  }

  // ============================================================================
  // SETTING 3: LIVELY BUSY CITY STREET (Open Twin Boulevards, Crosswalks, Traffic Lights, Bus, Taxis, Walkers & Cafés!)
  // ============================================================================
  if (setting === 'street') {
    const isNight = mood === 'night';
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#2E3647' : rain ? '#3E4552' : '#4A515E',
      roughness: rain ? 0.36 : 0.82,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#586278' : mood === 'golden' ? '#D6C8B8' : '#DDD7CE',
      roughness: 0.82,
    });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFDA66' : '#F4CA54' });
    const stripeMat = new THREE.MeshBasicMaterial({ color: isNight ? '#EFECE2' : '#FAF6EA' });
    const curbMat = new THREE.MeshStandardMaterial({ color: isNight ? '#6E7991' : '#BEB6AA', roughness: 0.78 });
    const hydrantMat = new THREE.MeshStandardMaterial({ color: '#E04E42', roughness: 0.45 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#7D6A5A', roughness: 0.8 });
    const glassShelterMat = new THREE.MeshStandardMaterial({
      color: '#B8DCF2',
      transparent: true,
      opacity: 0.44,
      roughness: 0.12,
      depthWrite: false,
    });
    disposables.push(asphaltMat, sidewalkMat, yellowLineMat, stripeMat, curbMat, hydrantMat, planterMat, glassShelterMat);

    // Tight raised concrete sidewalk framing the house & left café strip so streetlamps/signals never float!
    const sidePad = 0.62;
    const plazaMinX = -width / 2 - T - 4.2;
    const plazaMaxX = width / 2 + sidePad;
    const plazaMinZ = -depth / 2 - T - 2.6;
    const plazaMaxZ = depth / 2 + sidePad;
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(plazaMaxX - plazaMinX, 0.08, plazaMaxZ - plazaMinZ),
      sidewalkMat
    );
    plaza.position.set((plazaMinX + plazaMaxX) / 2, lawnY + 0.04, (plazaMinZ + plazaMaxZ) / 2);
    plaza.receiveShadow = true;
    group.add(plaza);

    // Bustling two-lane city boulevards RIGHT outside the front (+Z) & right (+X) sidewalks — 100% UNOBSTRUCTED!
    const roadW = 2.15;
    const roadZ = plazaMaxZ + roadW / 2 + 0.04;
    const roadFront = new THREE.Mesh(new THREE.BoxGeometry(44, 0.032, roadW), asphaltMat);
    roadFront.position.set(0, lawnY + 0.016, roadZ);
    roadFront.receiveShadow = true;
    group.add(roadFront);

    const roadX = plazaMaxX + roadW / 2 + 0.04;
    const roadSide = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.033, 44), asphaltMat);
    roadSide.position.set(roadX, lawnY + 0.017, 0);
    roadSide.receiveShadow = true;
    group.add(roadSide);

    // Opposite sidewalks split cleanly at the 4-way intersection so roads stay 100% continuous & unblocked!
    const addSidewalkSlab = (x0: number, x1: number, z0: number, z1: number) => {
      if (x1 <= x0 || z1 <= z0) return;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.075, z1 - z0), sidewalkMat);
      slab.position.set((x0 + x1) / 2, lawnY + 0.038, (z0 + z1) / 2);
      slab.receiveShadow = true;
      group.add(slab);
    };
    const roadLeftEdge = roadX - roadW / 2 - 0.04;
    const roadRightEdge = roadX + roadW / 2 + 0.04;
    const roadTopEdge = roadZ - roadW / 2 - 0.04;
    const roadBotEdge = roadZ + roadW / 2 + 0.04;
    // South-West opposite sidewalk (front boulevard, west of intersection)
    addSidewalkSlab(-22, roadLeftEdge, roadBotEdge, roadBotEdge + 2.2);
    // North-East opposite sidewalk (right boulevard, north of intersection)
    addSidewalkSlab(roadRightEdge, roadRightEdge + 2.2, -22, roadTopEdge);
    // South-East far corner plaza (cleanly across BOTH roads — zero road overlap or z-fighting!)
    addSidewalkSlab(roadRightEdge, 22, roadBotEdge, 22);

    // Bright dashed yellow center-lane dividers along both bustling boulevards
    for (let x = -16; x <= 16; x += 1.0) {
      if (Math.abs(x - roadX) < roadW * 0.72) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.09), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, lawnY + 0.039, roadZ);
      group.add(dash);
    }
    for (let z = -16; z <= 16; z += 1.0) {
      if (Math.abs(z - roadZ) < roadW * 0.72) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.54), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(roadX, lawnY + 0.040, z);
      group.add(dash);
    }

    // Crisp white zebra crosswalks at the corner intersection AND mid-block on BOTH left & right avenues!
    const drawCrosswalkX = (cx: number) => {
      for (let i = 0; i < 5; i++) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.21), stripeMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(cx, lawnY + 0.042, roadZ - 0.72 + i * 0.36);
        group.add(bar);
      }
    };
    const drawCrosswalkZ = (cz: number) => {
      for (let i = 0; i < 5; i++) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.68), stripeMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(roadX - 0.72 + i * 0.36, lawnY + 0.042, cz);
        group.add(bar);
      }
    };
    // Corner intersection crosswalks
    drawCrosswalkX(roadX - roadW / 2 - 0.48);
    drawCrosswalkZ(roadZ - roadW / 2 - 0.48);
    // Mid-block crosswalks clearly visible on the left & right flanks even with the Catalog open!
    drawCrosswalkX(-width / 2 - 1.35);
    drawCrosswalkZ(-0.55);

    // Working Traffic Lights right at the intersection AND flanking crosswalks!
    group.add(buildTrafficLight(plazaMaxX - 0.14, lawnY + 0.08, plazaMaxZ - 0.14, 0, true, postMat, disposables));
    group.add(buildTrafficLight(roadX + roadW / 2 + 0.24, lawnY + 0.08, -0.08, Math.PI, false, postMat, disposables));
    group.add(buildTrafficLight(-width / 2 - 1.95, lawnY + 0.08, plazaMaxZ - 0.16, Math.PI / 2, true, postMat, disposables));

    // Warm glowing city streetlamps illuminating BOTH sidewalks & roads (spaced cleanly away from bus stop!)
    const lampCoords: [number, number][] = [
      [-width / 2 - 2.35, plazaMaxZ - 0.18],
      [0.35, plazaMaxZ - 0.18],
      [plazaMaxX - 0.18, -depth / 2 + 0.55],
      [plazaMaxX - 0.18, 0.55],
      [-width / 2 - 0.65, roadZ + roadW / 2 + 0.34],
      [roadX + roadW / 2 + 0.36, -1.65],
      [roadX + roadW / 2 + 0.36, 1.35],
    ];
    for (const [lx, lz] of lampCoords) {
      group.add(buildGardenLantern(lx, lawnY + 0.08, lz, lanternsLit, postMat, disposables, true));
      if (isNight) {
        const streetPoolMat = new THREE.MeshBasicMaterial({
          color: '#FFDC80',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        disposables.push(streetPoolMat);
        const streetPool = new THREE.Mesh(new THREE.CircleGeometry(1.48, 20), streetPoolMat);
        streetPool.rotation.x = -Math.PI / 2;
        streetPool.position.set(lx, lawnY + 0.085, lz);
        group.add(streetPool);
      }
    }

    // Cozy Glass Bus Stop Shelter on the front-left sidewalk (completely clear of all streetlamps!)
    const shelter = new THREE.Group();
    shelter.position.set(-width / 2 - 0.58, lawnY + 0.08, plazaMaxZ - 0.30);
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.46), postMat);
    sRoof.position.y = 1.06;
    const sBack = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.00, 0.03), glassShelterMat);
    sBack.position.set(0, 0.53, -0.19);
    const sBench = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.22), planterMat);
    sBench.position.set(0, 0.26, -0.07);
    const adMat = new THREE.MeshBasicMaterial({ color: isNight ? '#FFE5A8' : '#F4D498' });
    const busSignMat = new THREE.MeshBasicMaterial({ color: '#3F8E88' });
    disposables.push(adMat, busSignMat);
    const adPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.38), adMat);
    adPanel.position.set(-0.55, 0.55, 0);
    const busPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.42, 6), postMat);
    busPole.position.set(0.68, 0.71, 0.14);
    const busSign = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.04), busSignMat);
    busSign.position.set(0.68, 1.32, 0.14);
    for (const sx of [-0.54, 0.54]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.06, 0.05), postMat);
      sp.position.set(sx, 0.53, -0.19);
      shelter.add(sp);
    }
    shelter.add(sRoof, sBack, sBench, adPanel, busPole, busSign);
    group.add(shelter);

    // Opposite-sidewalk open-air Sidewalk Café Bistro Sets & Corner Coffee Kiosk (low height = never blocks cars!)
    const cafe1 = buildSidewalkCafeSet('#D65A4F', isNight, disposables);
    cafe1.position.set(-width / 2 - 1.55, lawnY + 0.075, roadZ + roadW / 2 + 0.88);
    group.add(cafe1);
    const cafe2 = buildSidewalkCafeSet('#3F8E88', isNight, disposables);
    cafe2.position.set(-width / 2 + 0.25, lawnY + 0.075, roadZ + roadW / 2 + 0.88);
    group.add(cafe2);

    const kiosk = buildCornerKiosk(isNight, disposables);
    kiosk.position.set(roadX + roadW / 2 + 0.96, lawnY + 0.075, 0.52);
    group.add(kiosk);
    const cafe3 = buildSidewalkCafeSet('#E5A93C', isNight, disposables);
    cafe3.position.set(roadX + roadW / 2 + 0.96, lawnY + 0.075, 2.05);
    group.add(cafe3);

    // Red Fire Hydrant & Red Mail Pillar Box on the sidewalk!
    const hy = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.36, 10), hydrantMat);
    hy.position.set(width / 2 - 0.55, lawnY + 0.26, plazaMaxZ - 0.18);
    hy.castShadow = true;
    group.add(hy);

    const postBox = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 12), hydrantMat);
    postBox.position.set(plazaMaxX - 0.22, lawnY + 0.39, -depth / 2 + 1.15);
    group.add(postBox);

    // Leafy street trees in sidewalk planters (positioned clear of crosswalks & awnings)
    for (const [px, pz] of [
      [-width / 2 - 1.25, depth / 2 - 0.65],
      [roadX + roadW / 2 + 0.85, -depth / 2 + 0.35],
      [roadX + roadW / 2 + 0.92, 3.15],
      [-width / 2 - 2.65, roadZ + roadW / 2 + 0.85],
    ] as [number, number][]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.56), planterMat);
      box.position.set(px, lawnY + 0.19, pz);
      group.add(box);
      const stree = buildStylizedTree('oak', px, lawnY + 0.26, pz, 0.70, mood, rain, trunkMat, disposables);
      group.add(stree.group);
      trees.push({ crown: stree.crown, phase: px, amp: 0.015 });
    }

    // Downtown City Buildings framing the BACK & UPPER SIDES (leaving BOTH foreground avenues 100% open!)
    const bldgSpecs: Array<[number, number, number, number, number, 'artdeco' | 'modern', string, boolean]> = [
      [-width / 2 - 2.4, -depth / 2 - 2.2, 2.7, 5.4, 2.4, 'modern', isNight ? '#34415A' : '#C98A6B', true],
      [0.2, -depth / 2 - 2.5, 2.9, 4.8, 2.3, 'modern', isNight ? '#2F3D54' : '#85A3AE', false],
      [width / 2 + 0.6, -depth / 2 - 2.7, 2.6, 6.0, 2.3, 'artdeco', isNight ? '#3A4761' : '#D2C4B0', false],
      [-width / 2 - 2.7, 0.75, 2.3, 4.4, 2.5, 'modern', isNight ? '#3C4964' : '#C2A68C', true],
      [-width / 2 - 5.4, -0.4, 2.5, 5.6, 2.6, 'artdeco', isNight ? '#313E57' : '#B5C2C8', false],
      [roadX + roadW / 2 + 2.6, -depth / 2 - 1.35, 2.6, 5.0, 2.6, 'modern', isNight ? '#35435C' : '#C9977E', true],
      [roadX + roadW / 2 + 2.6, -depth / 2 - 4.3, 2.7, 6.2, 2.5, 'artdeco', isNight ? '#2F3C54' : '#9EB3AE', false],
    ];
    bldgSpecs.forEach(([bx, bz, bw, bh, bd, style, col, hasShop], idx) => {
      const bldg = buildSkyscraper(bw, bh, bd, style, col, mood, idx + 11, disposables);
      bldg.position.set(bx, lawnY, bz);
      group.add(bldg);
      if (hasShop) {
        const awning = buildStorefrontAwning(
          bw * 0.88,
          idx % 2 === 0 ? '#D65A4F' : '#3F8E88',
          '#FAF4E8',
          isNight,
          disposables
        );
        if (bx > roadX) {
          awning.rotation.y = -Math.PI / 2;
          awning.position.set(bx - bw / 2 - 0.01, lawnY, bz);
        } else {
          awning.position.set(bx, lawnY, bz + bd / 2 + 0.01);
        }
        group.add(awning);
      }
    });

    // 11 Animated City Vehicles (Red & Teal City Buses, Yellow Taxis & Sedans with Headlight Beams!) streaming non-stop!
    const traffic: Array<{ kind: 'car' | 'bus'; x: number; z: number; col: string; axis: 'x' | 'z'; speed: number }> = [
      { kind: 'bus', x: -4.2, z: roadZ + 0.50, col: '#D65249', axis: 'x', speed: 1.55 },
      { kind: 'car', x: -0.6, z: roadZ + 0.50, col: '#F2C138', axis: 'x', speed: 1.95 },
      { kind: 'car', x: 3.4, z: roadZ + 0.50, col: '#5BA3A8', axis: 'x', speed: 1.85 },
      { kind: 'car', x: 7.8, z: roadZ + 0.50, col: '#F2C138', axis: 'x', speed: 1.90 },
      { kind: 'car', x: 4.2, z: roadZ - 0.50, col: '#F2C138', axis: 'x', speed: -2.05 },
      { kind: 'car', x: -1.8, z: roadZ - 0.50, col: '#E8E3DA', axis: 'x', speed: -1.80 },
      { kind: 'car', x: -6.8, z: roadZ - 0.50, col: '#E06B5C', axis: 'x', speed: -1.95 },
      { kind: 'car', x: roadX + 0.50, z: -3.2, col: '#F2C138', axis: 'z', speed: 1.90 },
      { kind: 'bus', x: roadX + 0.50, z: 1.1, col: '#3F8E88', axis: 'z', speed: 1.48 },
      { kind: 'car', x: roadX - 0.50, z: 2.6, col: '#E06B5C', axis: 'z', speed: -1.95 },
      { kind: 'car', x: roadX - 0.50, z: -1.6, col: '#F2C138', axis: 'z', speed: -1.80 },
    ];
    for (const v of traffic) {
      const mesh = v.kind === 'bus' ? buildCityBus(v.col, isNight, disposables) : buildCityCar(v.col, isNight, disposables);
      mesh.position.set(v.x, lawnY + 0.036, v.z);
      mesh.rotation.y = v.axis === 'x' ? (v.speed > 0 ? 0 : Math.PI) : (v.speed > 0 ? -Math.PI / 2 : Math.PI / 2);
      group.add(mesh);
      cars.push({ group: mesh, axis: v.axis, min: -11, max: 11, speed: v.speed });
    }

    // 7 Strolling Sidewalk Pedestrians (strictly bounded to clear sidewalks — never clipping shelter, lamps or traffic!)
    const walkers: Array<{ x: number; z: number; col: string; axis: 'x' | 'z'; speed: number; min: number; max: number }> = [
      { x: -width / 2 + 0.85, z: plazaMaxZ - 0.36, col: '#E07A5F', axis: 'x', speed: 0.56, min: -width / 2 + 0.30, max: plazaMaxX - 0.45 },
      { x: width / 2 - 0.65, z: plazaMaxZ - 0.30, col: '#4F9E99', axis: 'x', speed: -0.50, min: -width / 2 + 0.30, max: plazaMaxX - 0.45 },
      { x: -2.2, z: roadZ + roadW / 2 + 0.34, col: '#F2C138', axis: 'x', speed: 0.48, min: -width / 2 - 3.2, max: roadLeftEdge - 0.35 },
      { x: plazaMaxX - 0.36, z: -depth / 2 + 0.6, col: '#E5B952', axis: 'z', speed: 0.54, min: -depth / 2 - 0.8, max: plazaMaxZ - 0.45 },
      { x: plazaMaxX - 0.32, z: depth / 2 - 0.8, col: '#8E78B8', axis: 'z', speed: -0.48, min: -depth / 2 - 0.8, max: plazaMaxZ - 0.45 },
      { x: roadX + roadW / 2 + 0.56, z: -1.4, col: '#D66B7A', axis: 'z', speed: 0.52, min: -depth / 2 - 1.4, max: roadTopEdge - 0.35 },
      { x: roadX + roadW / 2 + 0.56, z: 1.2, col: '#5B9BD5', axis: 'z', speed: -0.46, min: -depth / 2 - 1.4, max: roadTopEdge - 0.35 },
    ];
    for (const w of walkers) {
      const ped = buildPedestrian(w.col, disposables);
      ped.position.set(w.x, lawnY + 0.08, w.z);
      group.add(ped);
      cars.push({
        group: ped,
        axis: w.axis,
        min: w.min,
        max: w.max,
        speed: w.speed,
      });
    }
  }

  // ============================================================================
  // SETTING 4: EXPANSIVE SNOWY ALPINE VALLEY & MOUNTAIN RANGE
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

    // Majestic 10-peak alpine mountain range wrapping behind & flanking the valley!
    const peaks: [number, number, number, number][] = [
      [-width / 2 - T - 2.4, -depth / 2 - T - 2.6, 2.4, 5.8],
      [-0.4, -depth / 2 - T - 3.6, 2.9, 7.2],
      [width / 2 + 1.8, -depth / 2 - T - 3.0, 2.6, 6.2],
      [-width / 2 - T - 3.8, 0.2, 2.3, 5.2],
      [-width / 2 - 5.8, -depth / 2 - 5.4, 3.4, 8.6],
      [2.6, -depth / 2 - 6.6, 3.6, 9.2],
      [width / 2 + 5.6, -depth / 2 - 4.8, 3.1, 7.6],
      [-width / 2 - 6.4, -2.2, 2.8, 6.8],
      [-width / 2 - 5.8, 3.2, 2.4, 5.0],
      [width / 2 + 6.4, -0.6, 2.6, 5.8],
    ];
    for (const [px, pz, pr, ph] of peaks) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 6), mountainMat);
      peak.position.set(px, lawnY + ph / 2 - 0.15, pz);
      peak.rotation.y = px * 0.7;
      peak.castShadow = true;
      group.add(peak);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(pr * 0.56, ph * 0.44, 6), snowCapMat);
      cap.position.set(px, lawnY + ph * 0.76 - 0.15, pz);
      cap.rotation.y = px * 0.7;
      group.add(cap);
    }

    // Dense 18-tree snow-frosted evergreen alpine pine forest!
    for (const ts of [
      { x: -width / 2 - T - 1.35, z: depth / 2 - 0.75, scale: 1.15, phase: 0.4 },
      { x: width / 2 + 1.55, z: -depth / 2 + 0.15, scale: 1.18, phase: 1.9 },
      { x: -width / 2 - T - 1.55, z: -depth / 2 + 0.55, scale: 0.96, phase: 3.1 },
      { x: -width / 2 - 3.2, z: -depth / 2 - 0.8, scale: 1.35, phase: 0.8 },
      { x: -width / 2 - 3.6, z: 2.2, scale: 1.28, phase: 1.4 },
      { x: -width / 2 - 2.2, z: depth / 2 + 2.4, scale: 1.08, phase: 2.2 },
      { x: -0.6, z: -depth / 2 - 1.6, scale: 1.12, phase: 2.8 },
      { x: 2.2, z: -depth / 2 - 1.5, scale: 1.24, phase: 3.5 },
      { x: width / 2 + 3.4, z: -depth / 2 - 1.2, scale: 1.42, phase: 4.1 },
      { x: width / 2 + 3.8, z: 1.4, scale: 1.22, phase: 4.8 },
      { x: width / 2 + 3.2, z: depth / 2 + 2.6, scale: 1.10, phase: 5.3 },
      { x: -width / 2 - 5.2, z: -0.2, scale: 1.45, phase: 0.9 },
      { x: -width / 2 - 4.4, z: 4.2, scale: 1.20, phase: 1.7 },
      { x: 0.8, z: depth / 2 + 3.8, scale: 0.96, phase: 2.6 },
      { x: width / 2 + 5.2, z: 3.2, scale: 1.30, phase: 3.9 },
      { x: width / 2 + 5.4, z: -2.4, scale: 1.48, phase: 4.4 },
    ]) {
      const built = buildStylizedTree('snow_pine', ts.x, lawnY, ts.z, ts.scale, mood, rain, trunkMat, disposables);
      group.add(built.group);
      trees.push({ crown: built.crown, phase: ts.phase, amp: 0.016 });
    }

    // Expanded frozen alpine skating pond on the right valley lawn
    const icePond = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.03, 24), iceMat);
    icePond.scale.set(0.92, 1, 1.32);
    icePond.position.set(width / 2 + 2.05, lawnY + 0.01, 0.55);
    group.add(icePond);

    // Adorable Cozy Snowman on the front-left snowy lawn!
    const sm = new THREE.Group();
    sm.position.set(-width / 2 + 0.85, lawnY, depth / 2 + 1.35);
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

    group.add(buildGardenLantern(width / 2 + 0.95, lawnY, depth / 2 + 0.95, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.25, lawnY, depth / 2 + 1.45, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(width / 2 + 1.45, lawnY, -depth / 2 + 1.15, lanternsLit, postMat, disposables));

    // Gently falling 3D Snowflakes across the entire snowy alpine valley!
    const flakeCount = 150;
    const fPos = new Float32Array(flakeCount * 3);
    const houseMinX = -width / 2 - T - 0.1;
    const houseMaxX = width / 2 + 0.1;
    const houseMinZ = -depth / 2 - T - 0.1;
    const houseMaxZ = depth / 2 + 0.1;
    let fIdx = 0;
    let guard = 0;
    while (fIdx < flakeCount && guard < 2500) {
      guard++;
      const rx = minX + Math.random() * islandW;
      const rz = minZ + Math.random() * islandD;
      if (rx > houseMinX && rx < houseMaxX && rz > houseMinZ && rz < houseMaxZ) continue;
      fPos[fIdx * 3] = rx;
      fPos[fIdx * 3 + 1] = lawnY + 0.25 + Math.random() * 5.2;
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
  // SETTING 5: LUXURY SKYSCRAPER PENTHOUSE (Manhattan Tower + Sun-Deck Balcony + Dense Skyline)
  // ============================================================================
  if (setting === 'penthouse') {
    const isNight = mood === 'night';
    const isGolden = mood === 'golden';
    const concreteHex = isNight ? '#576072' : isGolden ? '#DDD4C8' : '#E2DED6';
    const deckHex = isNight ? '#444C5C' : isGolden ? '#CFC3B4' : '#CFCBC3';
    const deckDotHex = isNight ? '#363D4B' : isGolden ? '#BEB1A1' : '#BDB9B0';
    const deckLightHex = isNight ? '#535C6E' : isGolden ? '#DFD4C6' : '#DDD9D1';

    const concreteMat = new THREE.MeshStandardMaterial({ color: concreteHex, roughness: 0.72 });
    const deckTex = makeSpeckledTexture(deckHex, deckDotHex, deckLightHex, 3);
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.80 });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#1E242E' : '#2C333E',
      roughness: 0.38,
      metalness: 0.45,
    });
    const glassRailMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#7FA6CC' : isGolden ? '#C8DCEB' : '#B7D9ED',
      transparent: true,
      opacity: 0.38,
      roughness: 0.10,
      metalness: 0.25,
      depthWrite: false,
    });
    const loungerWoodMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#6E523A' : '#A9784E',
      roughness: 0.75,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#B8B0A4' : '#F4EEE4',
      roughness: 0.88,
    });
    const planterMat = new THREE.MeshStandardMaterial({ color: isNight ? '#38404E' : '#CFC9BF', roughness: 0.78 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: isNight ? '#244C40' : '#538E55', roughness: 0.82 });
    disposables.push(concreteMat, deckTex, deckMat, darkSteelMat, glassRailMat, loungerWoodMat, cushionMat, planterMat, hedgeMat);

    // 1. PENTHOUSE DECK + SUN-DECK BALCONY TERRACE (+X side deck + subtle +Z ledge)
    const deckH = 0.22;
    const deckY = -0.02;
    const terraceMinX = -width / 2 - T - 0.10;
    const terraceMaxX = width / 2 + 2.35;
    const terraceMinZ = -depth / 2 - T - 0.10;
    const terraceMaxZ = depth / 2 + 0.55;
    const terraceW = terraceMaxX - terraceMinX;
    const terraceD = terraceMaxZ - terraceMinZ;
    const terraceCX = (terraceMinX + terraceMaxX) / 2;
    const terraceCZ = (terraceMinZ + terraceMaxZ) / 2;

    const terraceSlab = new THREE.Mesh(
      new THREE.BoxGeometry(terraceW, deckH, terraceD),
      [concreteMat, concreteMat, deckMat, concreteMat, concreteMat, concreteMat]
    );
    terraceSlab.position.set(terraceCX, deckY - deckH / 2, terraceCZ);
    terraceSlab.receiveShadow = true;
    terraceSlab.castShadow = true;
    group.add(terraceSlab);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(terraceW + 0.14, 0.26, terraceD + 0.14), concreteMat);
    fascia.position.set(terraceCX, deckY - deckH - 0.11, terraceCZ);
    fascia.receiveShadow = true;
    group.add(fascia);

    // 2. OUR OWN MULTI-STORY GLASS SKYSCRAPER TOWER SHAFT DESCENDING TO STREET LEVEL!
    const streetY = deckY - 8.6;
    const shaftH = deckY - deckH - 0.22 - streetY;
    const shaftW = terraceW - 0.12;
    const shaftD = terraceD - 0.12;
    const curtainTex = makeSkyscraperFacadeTexture(
      'curtain',
      concreteHex,
      isNight ? '#1C2A3E' : isGolden ? '#3F566E' : '#4E7292',
      isNight ? '#FFCF82' : isGolden ? '#FFD495' : '#A9CCE3',
      isNight || isGolden,
      Math.max(5, Math.round(shaftW * 1.1)),
      4,
      7
    );
    const curtainMat = new THREE.MeshStandardMaterial({
      map: curtainTex,
      roughness: 0.26,
      metalness: 0.28,
    });
    disposables.push(curtainTex, curtainMat);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(shaftW, shaftH, shaftD), curtainMat);
    shaft.position.set(terraceCX, streetY + shaftH / 2, terraceCZ);
    group.add(shaft);

    for (let fl = 1; fl <= 3; fl++) {
      const slabY = deckY - deckH - 0.22 - fl * 2.35;
      if (slabY <= streetY + 0.4) continue;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 0.18, 0.22, shaftD + 0.18), concreteMat);
      ledge.position.set(terraceCX, slabY, terraceCZ);
      group.add(ledge);
    }

    // 2B. GROUND-LEVEL MANHATTAN CITY STREET GRID + MINIATURE CRUISING YELLOW TAXIS FAR BELOW!
    const cityGridTex = makeCityGridTexture(isNight, isGolden);
    const cityGroundMat = new THREE.MeshStandardMaterial({
      map: cityGridTex,
      roughness: 0.92,
    });
    disposables.push(cityGridTex, cityGroundMat);
    const cityGround = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), cityGroundMat);
    cityGround.rotation.x = -Math.PI / 2;
    cityGround.position.set(0, streetY, 0);
    cityGround.receiveShadow = true;
    group.add(cityGround);

    // 4 Miniature NYC Yellow Taxis & City Cars cruising along the avenues far below!
    const cabConfigs: Array<{ x: number; z: number; col: string; axis: 'x' | 'z'; dir: 1 | -1; speed: number }> = [
      { x: -6.0, z: depth / 2 + 2.75, col: '#F2C138', axis: 'x', dir: 1, speed: 1.55 },
      { x: 4.5, z: depth / 2 + 3.45, col: '#E06B5C', axis: 'x', dir: -1, speed: 1.35 },
      { x: width / 2 + 3.95, z: -4.0, col: '#F2C138', axis: 'z', dir: 1, speed: 1.45 },
      { x: -width / 2 - 2.35, z: 3.5, col: '#5C93C4', axis: 'z', dir: -1, speed: 1.25 },
    ];
    for (const cfg of cabConfigs) {
      const cab = buildCityCar(cfg.col, isNight, disposables);
      cab.scale.setScalar(0.62);
      cab.position.set(cfg.x, streetY + 0.02, cfg.z);
      cab.rotation.y = cfg.axis === 'x' ? (cfg.dir > 0 ? 0 : Math.PI) : (cfg.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      group.add(cab);
      cars.push({ group: cab, axis: cfg.axis, min: -14, max: 14, speed: cfg.speed * cfg.dir });
    }

    // 3. SLEEK GLASS BALUSTRADES + DARK STEEL POSTS AROUND BALCONY
    const railH = 0.62;
    const addGlassRailing = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;
      const angle = Math.atan2(dx, dz);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.035, railH, len), glassRailMat);
      pane.position.set(midX, deckY + railH / 2, midZ);
      pane.rotation.y = angle;
      group.add(pane);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, len + 0.04), darkSteelMat);
      topRail.position.set(midX, deckY + railH + 0.02, midZ);
      topRail.rotation.y = angle;
      group.add(topRail);

      const postCount = Math.max(2, Math.round(len / 1.15) + 1);
      for (let i = 0; i < postCount; i++) {
        const f = i / (postCount - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, railH + 0.03, 0.055), darkSteelMat);
        post.position.set(x1 + dx * f, deckY + railH / 2, z1 + dz * f);
        group.add(post);
      }
    };

    addGlassRailing(terraceMinX + 0.08, terraceMaxZ - 0.08, terraceMaxX - 0.08, terraceMaxZ - 0.08);
    addGlassRailing(terraceMaxX - 0.08, terraceMinZ + 0.08, terraceMaxX - 0.08, terraceMaxZ - 0.08);
    addGlassRailing(width / 2 + 0.05, terraceMinZ + 0.08, terraceMaxX - 0.08, terraceMinZ + 0.08);

    // 4. TWO OUTDOOR SUN LOUNGERS + TERRACE PLANTERS ON THE RIGHT BALCONY!
    const deckCenterX = width / 2 + 1.18;
    const lounger1 = buildSunLounger(loungerWoodMat, cushionMat);
    lounger1.position.set(deckCenterX, deckY, -0.45);
    lounger1.rotation.y = Math.PI / 2;
    group.add(lounger1);

    const lounger2 = buildSunLounger(loungerWoodMat, cushionMat);
    lounger2.position.set(deckCenterX, deckY, 1.05);
    lounger2.rotation.y = Math.PI / 2;
    group.add(lounger2);

    for (const [px, pz, pw, pd] of [
      [deckCenterX, terraceMinZ + 0.42, 1.35, 0.36],
      [-width / 2 + 0.85, terraceMaxZ - 0.32, 1.25, 0.28],
    ] as [number, number, number, number][]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.28, pd), planterMat);
      box.position.set(px, deckY + 0.14, pz);
      group.add(box);
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.10, 0.28, pd - 0.10), hedgeMat);
      hedge.position.set(px, deckY + 0.35, pz);
      group.add(hedge);
    }
    group.add(buildGardenLantern(terraceMaxX - 0.36, deckY, terraceMaxZ - 0.36, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(terraceMaxX - 0.36, deckY, terraceMinZ + 0.36, lanternsLit, postMat, disposables));

    // 5. DENSE MANHATTAN ART-DECO & MODERN SKYSCRAPER SKYLINE ALL AROUND!
    const towerPalette = isNight
      ? ['#263147', '#313E59', '#1F283B', '#3A4866', '#2A354D']
      : isGolden
      ? ['#D8CEBF', '#C9BBAE', '#B9B5BC', '#E0D4C2', '#C2BAC0']
      : ['#D4D9DF', '#C4CDD6', '#DFDDD6', '#B8C4D0', '#CFD4D9'];

    const skylineSpecs: Array<[number, number, number, number, number, 'artdeco' | 'modern', number]> = [
      // Dramatic tall Hero Art-Deco Towers behind the penthouse (stepped crowns & spires visible right above roofline!)
      [width / 2 + 3.6, -depth / 2 - 4.4, 2.4, 11.4, 2.2, 'artdeco', -8.2],
      [-width / 2 - 4.8, -depth / 2 - 3.6, 2.2, 11.0, 2.1, 'artdeco', -8.4],
      [-0.6, -depth / 2 - 5.2, 2.5, 10.6, 2.2, 'artdeco', -8.0],
      // Dense mid-rise row directly behind North (-Z) wall
      [-width / 2 - 2.0, -depth / 2 - 4.8, 2.1, 9.8, 2.0, 'modern', -8.2],
      [width / 2 - 0.2, -depth / 2 - 4.4, 2.0, 9.6, 1.9, 'modern', -8.3],
      [width / 2 + 6.2, -depth / 2 - 3.2, 2.1, 9.8, 2.0, 'modern', -8.5],
      // Lower neighboring rooftops on the right (+X) so our sun-deck & BOTH loungers stay 100% unobstructed!
      [width / 2 + 6.2, 0.2, 2.2, 7.6, 2.1, 'modern', -8.8],
      [width / 2 + 6.6, depth / 2 + 2.4, 2.1, 6.4, 2.0, 'artdeco', -9.2],
      // Dense West (-X) skyline flanking the left side of the penthouse
      [-width / 2 - 4.4, -0.8, 2.2, 9.8, 2.2, 'artdeco', -8.4],
      [-width / 2 - 4.8, 2.0, 2.0, 8.2, 2.0, 'modern', -8.6],
      [-width / 2 - 7.2, -depth / 2 - 1.2, 2.3, 11.6, 2.1, 'modern', -8.4],
      [-width / 2 - 7.4, 1.8, 2.1, 9.6, 2.0, 'artdeco', -8.5],
      [-width / 2 - 4.2, depth / 2 + 3.6, 2.2, 6.4, 2.1, 'modern', -9.2],
      // Distant background skyline peaks (wide outer ring so zoomed-out views feel like an endless city!)
      [-width / 2 - 4.0, -depth / 2 - 7.6, 2.5, 13.4, 2.3, 'modern', -8.5],
      [0.8, -depth / 2 - 8.2, 2.4, 12.8, 2.2, 'modern', -8.5],
      [width / 2 + 4.8, -depth / 2 - 7.2, 2.4, 13.6, 2.2, 'artdeco', -8.5],
      [-width / 2 - 8.2, -depth / 2 - 5.2, 2.5, 12.6, 2.3, 'artdeco', -8.6],
      [width / 2 + 8.6, -depth / 2 - 4.8, 2.4, 12.4, 2.2, 'modern', -8.6],
      [-width / 2 - 9.6, -0.4, 2.4, 11.2, 2.2, 'modern', -8.8],
      [width / 2 + 9.4, -0.6, 2.3, 10.6, 2.2, 'artdeco', -8.8],
      // Lower-elevation foreground city rooftops peeking below our balcony
      [-width / 2 - 1.2, depth / 2 + 5.0, 2.2, 5.2, 2.1, 'modern', -9.6],
      [width / 2 + 4.8, depth / 2 + 4.6, 2.3, 5.6, 2.1, 'modern', -9.6],
      [1.8, depth / 2 + 5.6, 2.0, 4.8, 2.0, 'modern', -9.6],
      [-width / 2 - 6.8, depth / 2 + 4.6, 2.3, 7.0, 2.2, 'modern', -9.4],
      [width / 2 + 8.4, depth / 2 + 3.4, 2.3, 7.2, 2.2, 'modern', -9.4],
    ];

    skylineSpecs.forEach(([tx, tz, tw, th, td, style, yOff], idx) => {
      // Ground every surrounding skyscraper solidly onto the city street plane (streetY)!
      const topY = deckY + yOff + th;
      const groundedH = Math.max(2.6, topY - streetY);
      const bldg = buildSkyscraper(
        tw,
        groundedH,
        td,
        style,
        towerPalette[idx % towerPalette.length],
        mood,
        idx + 1,
        disposables
      );
      bldg.position.set(tx, streetY, tz);
      group.add(bldg);
    });

    // 6. SOFT ATMOSPHERIC HAZE & PUFFY 3D CLOUDS (kept strictly behind the back skyline — never entering the room!)
    const cloudMat = new THREE.MeshBasicMaterial({
      color: isNight ? '#33405E' : isGolden ? '#FFE6C9' : '#FFFFFF',
      transparent: true,
      opacity: isNight ? 0.42 : 0.72,
    });
    disposables.push(cloudMat);
    const cloudSpecs: [number, number, number, number][] = [
      [-width / 2 - 3.6, deckY + 3.2, -depth / 2 - 6.4, 0.16],
      [width / 2 + 2.4, deckY + 2.5, -depth / 2 - 6.8, 0.13],
      [-0.5, deckY + 3.9, -depth / 2 - 9.2, 0.15],
    ];
    cloudSpecs.forEach(([cx, cy, cz, spd], idx) => {
      const cg = new THREE.Group();
      for (const [ox, oy, oz, r] of [[0, 0, 0, 0.72], [-0.62, -0.08, 0.10, 0.52], [0.65, -0.10, -0.08, 0.55]] as [number, number, number, number][]) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        puff.position.set(ox, oy, oz);
        cg.add(puff);
      }
      cg.position.set(cx, cy, cz);
      group.add(cg);
      clouds.push({ group: cg, minX: -width / 2 - 10.0, maxX: width / 2 + 10.0, speed: spd, baseY: cy, phase: idx * 2.1 });
    });
  }

  // ============================================================================
  // SETTING 6: TROPICAL BEACH COVE (Golden Sand, Turquoise Waves, Palms, Umbrellas & Surfboard!)
  // ============================================================================
  if (setting === 'beach') {
    const isNight = mood === 'night';
    const deckMat = new THREE.MeshStandardMaterial({ color: isNight ? '#5C4838' : '#C99E72', roughness: 0.78 });
    const oceanMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#194666' : mood === 'golden' ? '#2FA4B0' : '#32C0D1',
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.90,
    });
    const foamMat = new THREE.MeshBasicMaterial({ color: isNight ? '#7FA6BD' : '#FFFFFF', transparent: true, opacity: 0.82 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: '#FAF4E8', roughness: 0.85 });
    const surfMat = new THREE.MeshStandardMaterial({ color: '#F07568', roughness: 0.35 });
    const starMat = new THREE.MeshStandardMaterial({ color: '#E8735A', roughness: 0.7 });
    disposables.push(deckMat, oceanMat, foamMat, cushionMat, surfMat, starMat);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width + 1.5, 0.09, depth + 1.5), deckMat);
    deck.position.set(-T / 2, lawnY + 0.045, -T / 2);
    deck.receiveShadow = true;
    group.add(deck);

    const waterFront = new THREE.Mesh(new THREE.PlaneGeometry(58, 22), oceanMat);
    waterFront.rotation.x = -Math.PI / 2;
    waterFront.position.set(0, lawnY + 0.025, depth / 2 + 13.3);
    group.add(waterFront);
    const waterRight = new THREE.Mesh(new THREE.PlaneGeometry(22, 58), oceanMat);
    waterRight.rotation.x = -Math.PI / 2;
    waterRight.position.set(width / 2 + 13.3, lawnY + 0.026, 0);
    group.add(waterRight);

    const foamF = new THREE.Mesh(new THREE.PlaneGeometry(58, 0.36), foamMat);
    foamF.rotation.x = -Math.PI / 2;
    foamF.position.set(0, lawnY + 0.032, depth / 2 + 2.32);
    group.add(foamF);
    const foamR = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 58), foamMat);
    foamR.rotation.x = -Math.PI / 2;
    foamR.position.set(width / 2 + 2.32, lawnY + 0.033, 0);
    group.add(foamR);

    for (const [px, pz, ps, lean] of [
      [-width / 2 - 1.65, -depth / 2 - 1.25, 1.15, 0.55],
      [-width / 2 - 2.35, 1.15, 1.05, 0.72],
      [-width / 2 - 1.15, depth / 2 + 1.05, 0.92, -0.45],
      [0.85, -depth / 2 - 1.85, 1.18, 0.42],
      [width / 2 + 1.35, -depth / 2 - 1.35, 1.08, -0.58],
      [-width / 2 - 4.4, -depth / 2 + 0.6, 1.22, 0.50],
    ] as [number, number, number, number][]) {
      const palm = buildPalmTree(px, lawnY, pz, ps, lean, mood, disposables);
      group.add(palm.group);
      trees.push({ crown: palm.crown, phase: px * 0.7, amp: 0.028 });
    }

    const umb1 = buildSidewalkCafeSet('#E05D50', isNight, disposables);
    umb1.scale.setScalar(1.22);
    umb1.position.set(-width / 2 + 0.45, lawnY, depth / 2 + 1.35);
    group.add(umb1);
    const umb2 = buildSidewalkCafeSet('#39A0A6', isNight, disposables);
    umb2.scale.setScalar(1.18);
    umb2.position.set(width / 2 + 1.25, lawnY, -0.35);
    group.add(umb2);

    const l1 = buildSunLounger(deckMat, cushionMat);
    l1.position.set(0.35, lawnY, depth / 2 + 1.38);
    l1.rotation.y = Math.PI / 2;
    group.add(l1);
    const l2 = buildSunLounger(deckMat, cushionMat);
    l2.position.set(1.35, lawnY, depth / 2 + 1.38);
    l2.rotation.y = Math.PI / 2;
    group.add(l2);

    const surf = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.95, 6, 10), surfMat);
    surf.scale.set(1.0, 1.0, 0.22);
    surf.position.set(width / 2 + 1.25, lawnY + 0.56, 1.35);
    surf.rotation.z = 0.22;
    surf.rotation.y = -0.4;
    surf.castShadow = true;
    group.add(surf);

    for (const [sx, sz] of [[width / 2 + 1.65, 0.55], [-0.45, depth / 2 + 1.65], [width / 2 + 1.45, -1.65]]) {
      const star = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 5), starMat);
      star.position.set(sx, lawnY + 0.02, sz);
      group.add(star);
    }
    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, depth / 2 + 0.85, lanternsLit, deckMat, disposables));
    group.add(buildGardenLantern(-width / 2 - 0.85, lawnY, depth / 2 + 0.85, lanternsLit, deckMat, disposables));
    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, -depth / 2 + 0.55, lanternsLit, deckMat, disposables));
  }

  // ============================================================================
  // SETTING 7: JAPANESE SAKURA ZEN COURTYARD (Raked Gravel, Koi Pond, Red Bridge, Sakura & Toro Lanterns!)
  // ============================================================================
  if (setting === 'zen') {
    const isNight = mood === 'night';
    const pondMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#1D4257' : '#58AEC2',
      roughness: 0.12,
      metalness: 0.14,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: '#C94236', roughness: 0.58 });
    const bambooMat = new THREE.MeshStandardMaterial({ color: isNight ? '#4A5D3B' : '#8BA86A', roughness: 0.72 });
    const lilyMat = new THREE.MeshStandardMaterial({ color: '#5D9B5E', roughness: 0.7 });
    const koiMat = new THREE.MeshBasicMaterial({ color: '#FF7D3B' });
    const rockMat = new THREE.MeshStandardMaterial({ color: isNight ? '#5C6472' : '#96948E', roughness: 0.9, flatShading: true });
    disposables.push(pondMat, redMat, bambooMat, lilyMat, koiMat, rockMat);

    const pond = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.82, 0.03, 28), pondMat);
    pond.scale.set(0.95, 1, 1.55);
    pond.position.set(width / 2 + 2.05, lawnY + 0.015, 0.45);
    group.add(pond);

    const bridge = new THREE.Group();
    bridge.position.set(width / 2 + 1.95, lawnY + 0.04, 0.65);
    bridge.rotation.y = 0.25;
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      const archY = 0.26 * (1 - t * t);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.95), redMat);
      plank.position.set(i * 0.30, archY, 0);
      plank.rotation.z = -t * 0.24;
      plank.castShadow = true;
      bridge.add(plank);
    }
    for (const rz of [-0.46, 0.46]) {
      for (const rx of [-0.85, 0, 0.85]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.07), redMat);
        post.position.set(rx, 0.26 + (rx === 0 ? 0.24 : 0.06), rz);
        bridge.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 0.06), redMat);
      rail.position.set(0, 0.62, rz);
      bridge.add(rail);
    }
    group.add(bridge);

    for (const [lx, lz, lr] of [
      [width / 2 + 1.45, -0.55, 0.18],
      [width / 2 + 2.45, 1.85, 0.22],
      [width / 2 + 1.55, 2.05, 0.15],
    ]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.018, 12), lilyMat);
      pad.position.set(lx, lawnY + 0.036, lz);
      group.add(pad);
    }
    for (const [kx, kz, kr] of [
      [width / 2 + 1.75, -0.95, 0.4],
      [width / 2 + 2.35, -0.45, -1.1],
      [width / 2 + 1.95, 1.95, 2.2],
    ]) {
      const koi = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 4, 8), koiMat);
      koi.rotation.z = Math.PI / 2;
      koi.rotation.y = kr;
      koi.position.set(kx, lawnY + 0.032, kz);
      group.add(koi);
    }

    for (const [rx, rz, rs] of [
      [-width / 2 - 1.35, depth / 2 + 0.85, 0.46],
      [-width / 2 - 1.75, depth / 2 + 0.55, 0.28],
      [width / 2 + 1.35, -depth / 2 - 0.85, 0.42],
    ]) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      r.scale.set(1.2, 0.72, 1.0);
      r.position.set(rx, lawnY + rs * 0.42, rz);
      r.castShadow = true;
      group.add(r);
    }
    for (let i = 0; i < 6; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 8), rockMat);
      st.position.set(-width / 2 + 0.55 + i * 0.68, lawnY + 0.02, depth / 2 + 1.08 + Math.sin(i * 0.9) * 0.14);
      group.add(st);
    }

    const fBack = buildFenceSegment(width + 3.2, bambooMat);
    fBack.position.set(-0.2, lawnY, -depth / 2 - T - 1.05);
    group.add(fBack);
    const fLeft = buildFenceSegment(depth + 3.2, bambooMat);
    fLeft.rotation.y = Math.PI / 2;
    fLeft.position.set(-width / 2 - T - 1.05, lawnY, -0.2);
    group.add(fLeft);

    for (const [tx, tz, ts] of [
      [-width / 2 - 1.95, -depth / 2 - 1.55, 1.25],
      [-width / 2 - 2.35, 1.25, 1.12],
      [0.25, -depth / 2 - 2.15, 1.30],
      [width / 2 + 1.55, -depth / 2 - 1.45, 1.18],
      [width / 2 + 4.45, 3.15, 1.05],
      [-width / 2 - 0.65, depth / 2 + 2.55, 1.02],
      [1.25, depth / 2 + 2.85, 0.96],
    ] as [number, number, number][]) {
      const sakura = buildStylizedTree('blossom', tx, lawnY, tz, ts, mood, rain, trunkMat, disposables);
      group.add(sakura.group);
      trees.push({ crown: sakura.crown, phase: tx, amp: 0.020 });
    }

    group.add(buildStoneToroLantern(width / 2 + 0.72, lawnY, depth / 2 + 0.78, lanternsLit, disposables));
    group.add(buildStoneToroLantern(-width / 2 + 0.15, lawnY, depth / 2 + 1.45, lanternsLit, disposables));
    group.add(buildStoneToroLantern(width / 2 + 0.85, lawnY, -depth / 2 + 0.65, lanternsLit, disposables));

    const petalCount = 110;
    const pPos = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      pPos[i * 3] = minX + Math.random() * islandW;
      pPos[i * 3 + 1] = lawnY + 0.35 + Math.random() * 4.8;
      pPos[i * 3 + 2] = minZ + Math.random() * islandD;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      map: getSoftDotTexture(),
      color: '#FFB8CE',
      size: 8.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    snowFlakes = new THREE.Points(pGeo, pMat);
    group.add(snowFlakes);
    disposables.push(pGeo, pMat);
  }

  // ============================================================================
  // SETTING 8: AUTUMN MAPLE PARK (Crimson & Amber Maples, Falling Leaves, Pumpkins, Bench & Brook!)
  // ============================================================================
  if (setting === 'autumn') {
    const isNight = mood === 'night';
    const brookMat = new THREE.MeshStandardMaterial({ color: isNight ? '#244A63' : '#65B2CC', roughness: 0.14 });
    const woodMat = new THREE.MeshStandardMaterial({ color: isNight ? '#5C4432' : '#A67850', roughness: 0.8 });
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: '#E37429', roughness: 0.68, flatShading: true });
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4E6B3A', roughness: 0.85 });
    const mapleColors = isNight
      ? ['#8A3E2B', '#9E682B', '#7A2E2B']
      : ['#D9682B', '#E8A534', '#C23F34'];
    const mapleMats = mapleColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, flatShading: true }));
    disposables.push(brookMat, woodMat, pumpkinMat, stemMat, ...mapleMats);

    const brook = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.03, 32), brookMat);
    brook.position.set(width / 2 + 2.35, lawnY + 0.015, 0);
    group.add(brook);

    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 1.15), woodMat);
    bDeck.position.set(width / 2 + 2.35, lawnY + 0.14, 0.45);
    bDeck.castShadow = true;
    group.add(bDeck);
    for (const bz of [-0.08, 0.98]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.07, 0.07), woodMat);
      rail.position.set(width / 2 + 2.35, lawnY + 0.56, bz);
      group.add(rail);
    }

    for (let i = 0; i < 6; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 8), stoneMat);
      st.position.set(-width / 2 + 0.65 + i * 0.72, lawnY + 0.02, depth / 2 + 1.15 + Math.cos(i * 0.8) * 0.16);
      group.add(st);
    }

    for (const [px, pz, pr] of [
      [width / 2 + 0.62, depth / 2 + 0.55, 0.17],
      [width / 2 + 0.92, depth / 2 + 0.68, 0.13],
      [-width / 2 + 0.25, depth / 2 + 0.72, 0.15],
    ]) {
      const pk = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), pumpkinMat);
      pk.scale.set(1.15, 0.78, 1.15);
      pk.position.set(px, lawnY + pr * 0.72, pz);
      pk.castShadow = true;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.09, 6), stemMat);
      st.position.set(px, lawnY + pr * 1.48, pz);
      group.add(pk, st);
    }

    const mapleSpots: [number, number, number, number][] = [
      [-width / 2 - 1.85, -depth / 2 - 1.45, 1.28, 0],
      [-width / 2 - 2.45, 1.25, 1.15, 1],
      [0.35, -depth / 2 - 2.15, 1.34, 2],
      [width / 2 + 1.35, -depth / 2 - 1.55, 1.22, 0],
      [width / 2 + 3.95, -0.85, 1.25, 1],
      [width / 2 + 4.45, 2.95, 1.14, 2],
      [-width / 2 - 0.85, depth / 2 + 2.45, 1.10, 1],
      [1.45, depth / 2 + 2.75, 1.05, 0],
    ];
    for (const [tx, tz, ts, ci] of mapleSpots) {
      const tGrp = new THREE.Group();
      tGrp.position.set(tx, lawnY, tz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * ts, 0.17 * ts, 1.25 * ts, 7), trunkMat);
      tr.position.y = 0.62 * ts;
      tr.castShadow = true;
      tGrp.add(tr);
      const crown = new THREE.Group();
      crown.position.y = 1.45 * ts;
      const mMat = mapleMats[ci % mapleMats.length];
      for (const [cx, cy, cz, cr] of [[0, 0.25, 0, 0.78], [-0.45, -0.05, 0.22, 0.56], [0.46, 0.02, -0.18, 0.58]]) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(cr * ts, 1), mMat);
        puff.position.set(cx * ts, cy * ts, cz * ts);
        puff.castShadow = true;
        crown.add(puff);
      }
      tGrp.add(crown);
      group.add(tGrp);
      trees.push({ crown, phase: tx, amp: 0.018 });
    }

    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, depth / 2 + 0.95, lanternsLit, postMat, disposables, true));
    group.add(buildGardenLantern(-width / 2 + 0.15, lawnY, depth / 2 + 1.55, lanternsLit, postMat, disposables, true));
    group.add(buildGardenLantern(width / 2 + 1.05, lawnY, -depth / 2 + 0.55, lanternsLit, postMat, disposables, true));

    const leafCount = 120;
    const lPos = new Float32Array(leafCount * 3);
    for (let i = 0; i < leafCount; i++) {
      lPos[i * 3] = minX + Math.random() * islandW;
      lPos[i * 3 + 1] = lawnY + 0.35 + Math.random() * 5.0;
      lPos[i * 3 + 2] = minZ + Math.random() * islandD;
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    const lMat = new THREE.PointsMaterial({
      map: getSoftDotTexture(),
      color: '#F29938',
      size: 9.0,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    snowFlakes = new THREE.Points(lGeo, lMat);
    group.add(snowFlakes);
    disposables.push(lGeo, lMat);
  }

  // ============================================================================
  // SETTING 9: SUNSET DESERT OASIS (Red-Rock Mesas, Saguaro Cacti, Turquoise Oasis & Palms!)
  // ============================================================================
  if (setting === 'desert') {
    const isNight = mood === 'night';
    const mesaMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#5C3B3A' : mood === 'golden' ? '#C45B3F' : '#CF714E',
      roughness: 0.88,
      flatShading: true,
    });
    const mesaTopMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#704B46' : '#E08F63',
      roughness: 0.85,
      flatShading: true,
    });
    const oasisMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#1D5066' : '#3AB7C4',
      roughness: 0.12,
      metalness: 0.12,
    });
    const adobeMat = new THREE.MeshStandardMaterial({ color: isNight ? '#6E554B' : '#E2B794', roughness: 0.86 });
    disposables.push(mesaMat, mesaTopMat, oasisMat, adobeMat);

    for (const [mx, mz, mr, mh] of [
      [-width / 2 - 4.4, -depth / 2 - 3.6, 2.6, 4.4],
      [0.4, -depth / 2 - 4.8, 3.2, 5.4],
      [width / 2 + 3.8, -depth / 2 - 3.8, 2.5, 4.1],
      [-width / 2 - 5.2, 1.4, 2.2, 3.5],
    ] as [number, number, number, number][]) {
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.68, mr, mh, 7), mesaMat);
      m1.position.set(mx, lawnY + mh / 2, mz);
      m1.castShadow = true;
      const m2 = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.56, mr * 0.68, 0.35, 7), mesaTopMat);
      m2.position.set(mx, lawnY + mh + 0.16, mz);
      group.add(m1, m2);
    }

    const oasis = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.03, 24), oasisMat);
    oasis.scale.set(0.95, 1, 1.35);
    oasis.position.set(width / 2 + 2.25, lawnY + 0.015, 0.55);
    group.add(oasis);

    for (const [px, pz, ps, lean] of [
      [width / 2 + 1.45, -1.15, 1.05, 0.52],
      [width / 2 + 3.35, 1.65, 1.12, -0.48],
      [-width / 2 - 1.65, -depth / 2 - 0.95, 1.02, 0.42],
    ] as [number, number, number, number][]) {
      const palm = buildPalmTree(px, lawnY, pz, ps, lean, mood, disposables);
      group.add(palm.group);
      trees.push({ crown: palm.crown, phase: px, amp: 0.022 });
    }

    const wallB = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 0.72, 0.24), adobeMat);
    wallB.position.set(-0.2, lawnY + 0.36, -depth / 2 - T - 1.15);
    wallB.castShadow = true;
    group.add(wallB);

    for (const [cx, cz, cs, rot] of [
      [-width / 2 - 1.85, 1.45, 1.08, 0.4],
      [-width / 2 - 1.25, depth / 2 + 1.45, 0.92, -0.7],
      [0.35, depth / 2 + 2.15, 0.96, 0.9],
      [width / 2 + 1.35, depth / 2 + 1.85, 0.85, -0.3],
      [width / 2 + 3.45, -1.95, 1.15, 1.2],
    ] as [number, number, number, number][]) {
      const cact = buildSaguaroCactus(cx, lawnY, cz, cs, mood, disposables);
      cact.rotation.y = rot;
      group.add(cact);
    }
    for (const [rx, rz, rs] of [
      [-width / 2 - 0.95, depth / 2 + 0.85, 0.44],
      [width / 2 + 1.25, 1.75, 0.38],
      [width / 2 + 2.95, -0.55, 0.48],
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), mesaMat);
      rock.scale.set(1.25, 0.65, 1.0);
      rock.position.set(rx, lawnY + rs * 0.35, rz);
      group.add(rock);
    }

    group.add(buildGardenLantern(width / 2 + 0.85, lawnY, depth / 2 + 0.85, lanternsLit, adobeMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.15, lawnY, depth / 2 + 1.25, lanternsLit, adobeMat, disposables));
  }

  // ============================================================================
  // SETTING 10: FLOATING SKY ISLAND (Suspended Grassy Island, Cascading Waterfall, Clouds & Hot-Air Balloons!)
  // ============================================================================
  if (setting === 'sky_island') {
    const isNight = mood === 'night';
    const grassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#34595C' : mood === 'golden' ? '#96BD6A' : '#7BC476',
      roughness: 0.82,
      flatShading: true,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#443E4E' : '#A6876B',
      roughness: 0.9,
      flatShading: true,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#3D88B8' : '#6ED3F0',
      roughness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const cloudMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#485675' : mood === 'golden' ? '#FCE3CF' : '#FFFFFF',
      roughness: 0.92,
      flatShading: true,
      transparent: true,
      opacity: isNight ? 0.65 : 0.92,
    });
    disposables.push(grassMat, rockMat, waterMat, cloudMat);

    const rad = Math.max(width, depth) * 0.78 + 1.9;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.96, 0.42, 12), grassMat);
    cap.position.set(0, lawnY - 0.18, 0);
    cap.receiveShadow = true;
    group.add(cap);

    const under = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.94, 4.8, 9), rockMat);
    under.rotation.x = Math.PI;
    under.position.set(0, lawnY - 2.78, 0);
    group.add(under);

    for (const [ix, iy, iz, ir] of [
      [-rad - 1.9, lawnY - 0.6, 1.4, 1.15],
      [rad + 1.8, lawnY + 0.2, -2.4, 1.05],
      [1.2, lawnY - 1.1, rad + 2.2, 0.92],
    ]) {
      const iTop = new THREE.Mesh(new THREE.CylinderGeometry(ir, ir * 0.9, 0.28, 8), grassMat);
      iTop.position.set(ix, iy, iz);
      const iBot = new THREE.Mesh(new THREE.ConeGeometry(ir * 0.88, ir * 1.9, 7), rockMat);
      iBot.rotation.x = Math.PI;
      iBot.position.set(ix, iy - ir * 1.05, iz);
      group.add(iTop, iBot);
    }

    const spring = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.18, 0.04, 20), waterMat);
    spring.position.set(width / 2 + 1.45, lawnY + 0.05, 0.65);
    group.add(spring);
    const fall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 5.2, 0.18), waterMat);
    fall.position.set(width / 2 + 2.45, lawnY - 2.52, 0.72);
    fall.rotation.y = Math.PI / 2;
    group.add(fall);
    const mist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), cloudMat);
    mist.position.set(width / 2 + 2.52, lawnY - 0.12, 0.72);
    group.add(mist);

    for (const [tx, tz, kind, ts] of [
      [-width / 2 - 1.45, -depth / 2 - 1.05, 'blossom', 1.12],
      [-width / 2 - 1.65, 1.35, 'oak', 0.96],
      [width / 2 + 1.25, -depth / 2 - 1.15, 'blossom', 1.05],
      [-0.45, depth / 2 + 1.55, 'oak', 0.88],
    ] as [number, number, 'blossom' | 'oak', number][]) {
      const st = buildStylizedTree(kind, tx, lawnY + 0.03, tz, ts, mood, rain, trunkMat, disposables);
      group.add(st.group);
      trees.push({ crown: st.crown, phase: tx, amp: 0.022 });
    }

    for (const [cx, cy, cz, cs, spd] of [
      [-5.8, -1.8, 3.8, 1.45, 0.24],
      [4.2, -2.4, 4.6, 1.65, 0.18],
      [-6.4, 2.2, -4.8, 1.40, 0.26],
      [5.5, 2.8, -5.2, 1.55, 0.20],
      [0.2, -3.2, -4.5, 1.70, 0.22],
    ] as [number, number, number, number, number][]) {
      const cGrp = new THREE.Group();
      for (const [px, py, pz, pr] of [
        [0, 0, 0, 0.56],
        [-0.46, -0.08, 0.08, 0.44],
        [0.48, -0.06, -0.05, 0.45],
        [0.12, 0.18, 0.12, 0.38],
      ]) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(pr * cs, 1), cloudMat);
        puff.position.set(px * cs, py * cs, pz * cs);
        cGrp.add(puff);
      }
      cGrp.position.set(cx, cy, cz);
      group.add(cGrp);
      clouds.push({ group: cGrp, minX: -12, maxX: 12, speed: spd, baseY: cy, phase: cx });
    }

    for (const [bx, by, bz, c1, c2, bs] of [
      [-width / 2 - 2.65, 1.85, -depth / 2 - 1.55, '#E86C5D', '#FAF2DF', 0.88],
      [width / 2 + 2.75, 1.55, -depth / 2 - 1.45, '#4BA6A8', '#FFE08A', 0.82],
      [-width / 2 - 2.85, 0.45, depth / 2 + 1.65, '#A784C9', '#FFD1DC', 0.76],
    ] as [number, number, number, string, string, number][]) {
      const bal = buildHotAirBalloon(c1, c2, bs, disposables);
      bal.position.set(bx, by, bz);
      group.add(bal);
      clouds.push({ group: bal, minX: bx - 1.8, maxX: bx + 1.8, speed: 0.14, baseY: by, phase: bx });
    }

    group.add(buildGardenLantern(width / 2 + 0.75, lawnY + 0.03, depth / 2 + 0.75, lanternsLit, postMat, disposables));
    group.add(buildGardenLantern(-width / 2 + 0.25, lawnY + 0.03, depth / 2 + 1.05, lanternsLit, postMat, disposables));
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
