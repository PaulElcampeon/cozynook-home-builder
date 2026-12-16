import * as THREE from 'three';
import { FLOOR_PRESETS } from '../data/surfaces';

const floorCache = new Map<string, THREE.CanvasTexture>();
const wallCache = new Map<string, THREE.CanvasTexture>();

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v + delta)));
  return `rgb(${cl(r)}, ${cl(g)}, ${cl(b)})`;
}

export function getFloorTexture(floorId: string, repeatX: number, repeatZ: number, customHex?: string): THREE.CanvasTexture {
  const baseKey = customHex ? `${floorId}_${customHex}` : floorId;
  let base = floorCache.get(baseKey);
  if (!base) {
    const preset = FLOOR_PRESETS.find((f) => f.id === floorId) ?? FLOOR_PRESETS[0];
    const mainColor = customHex || preset.previewColor;
    const accentColor = customHex ? shade(customHex, -22) : preset.accentColor;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    if (preset.kind === 'oak' || preset.kind === 'birch') {
      // Crisp cozy warm wood planks matching the reference aesthetic!
      ctx.fillStyle = mainColor;
      ctx.fillRect(0, 0, 512, 512);
      const rows = 8;
      const rowH = 512 / rows;
      const tones = [-10, -4, 4, 9, -7, 2, 6, -3];
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 160 + ((r * 73) % 90);
        const plankW = 256;
        for (let px = -plankW; px < 512 + plankW; px += plankW) {
          const x = px + (offset % plankW);
          const idx = Math.abs(r * 3 + Math.floor(px / plankW)) % tones.length;
          ctx.fillStyle = shade(mainColor, tones[idx]);
          ctx.fillRect(x, y, plankW, rowH);
          // Soft subtle wood grain lines
          ctx.strokeStyle = shade(accentColor, 12);
          ctx.globalAlpha = 0.16;
          ctx.lineWidth = 1.5;
          for (let g = 0; g < 4; g++) {
            const gy = y + 10 + g * (rowH / 4.2);
            ctx.beginPath();
            ctx.moveTo(x + 4, gy);
            ctx.bezierCurveTo(x + plankW * 0.35, gy + 2, x + plankW * 0.65, gy - 2, x + plankW - 4, gy);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // Crisp bevel seam
          ctx.strokeStyle = shade(accentColor, -12);
          ctx.lineWidth = 2.2;
          ctx.strokeRect(x + 1, y + 1, plankW - 2, rowH - 2);
          // Warm highlight along upper bevel edge
          ctx.fillStyle = 'rgba(255,250,240,0.22)';
          ctx.fillRect(x + 2, y + 2, plankW - 4, 2);
        }
      }
    } else if (preset.kind === 'walnut_herringbone') {
      ctx.fillStyle = mainColor;
      ctx.fillRect(0, 0, 512, 512);
      const step = 64;
      for (let y = -step; y < 512 + step; y += step) {
        for (let x = -step; x < 512 + step; x += step) {
          const even = ((Math.floor(x / step) + Math.floor(y / step)) & 1) === 0;
          ctx.fillStyle = shade(mainColor, even ? 8 : -10);
          ctx.fillRect(x, y, step, step);
          ctx.strokeStyle = shade(accentColor, -18);
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (even) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + step, y + step);
          } else {
            ctx.moveTo(x + step, y);
            ctx.lineTo(x, y + step);
          }
          ctx.stroke();
          ctx.strokeRect(x, y, step, step);
        }
      }
    } else if (preset.kind === 'terracotta') {
      ctx.fillStyle = customHex ? '#EDE4D8' : accentColor;
      ctx.fillRect(0, 0, 512, 512);
      const cells = 4;
      const s = 512 / cells;
      const deltas = [-8, 5, -3, 9, 4, -6, 7, -4];
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          ctx.fillStyle = shade(mainColor, deltas[(r * 4 + c) % deltas.length]);
          ctx.fillRect(c * s + 5, r * s + 5, s - 10, s - 10);
          ctx.fillStyle = 'rgba(255,244,230,0.12)';
          ctx.fillRect(c * s + 7, r * s + 7, s - 14, 6);
        }
      }
    } else if (preset.kind === 'sage_checker') {
      const cells = 4;
      const s = 512 / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const isA = (r + c) % 2 === 0;
          ctx.fillStyle = isA ? mainColor : '#F2EAE0';
          ctx.fillRect(c * s, r * s, s, s);
          ctx.strokeStyle = 'rgba(130, 120, 108, 0.22)';
          ctx.lineWidth = 3;
          ctx.strokeRect(c * s + 1.5, r * s + 1.5, s - 3, s - 3);
        }
      }
    } else if (preset.kind === 'terrazzo') {
      ctx.fillStyle = mainColor;
      ctx.fillRect(0, 0, 512, 512);
      const flecks = ['#C98A63', '#7E9F9A', '#D6B67C', '#B6A89A', '#9A7863'];
      let seed = 42;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = flecks[i % flecks.length];
        const x = rand() * 512;
        const y = rand() * 512;
        const r = 4 + rand() * 12;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        for (let k = 1; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + rand() * 0.4;
          ctx.lineTo(x + Math.cos(a) * r * (0.6 + rand() * 0.5), y + Math.sin(a) * r * (0.6 + rand() * 0.5));
        }
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Plush oatmeal carpet weave
      ctx.fillStyle = mainColor;
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 8) {
        for (let x = 0; x < 512; x += 8) {
          ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? shade(mainColor, 5) : shade(accentColor, -2);
          ctx.fillRect(x, y, 7, 7);
        }
      }
    }

    base = new THREE.CanvasTexture(canvas);
    base.wrapS = THREE.RepeatWrapping;
    base.wrapT = THREE.RepeatWrapping;
    base.colorSpace = THREE.SRGBColorSpace;
    base.anisotropy = 4;
    floorCache.set(baseKey, base);
  }

  const tex = base.clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, repeatX / 2.2), Math.max(1, repeatZ / 2.2));
  return tex;
}

export function getWallTexture(patternId: string, baseHex: string, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const key = `${patternId}_${baseHex}`;
  let base = wallCache.get(key);
  if (!base) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    if (patternId === 'plaster') {
      // Soft matte painterly plaster variation
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? shade(baseHex, 4) : shade(baseHex, -4);
        ctx.globalAlpha = 0.14;
        ctx.beginPath();
        ctx.arc(rand() * 512, rand() * 512, 6 + rand() * 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (patternId === 'shiplap') {
      const boards = 8;
      const bw = 512 / boards;
      for (let i = 0; i < boards; i++) {
        ctx.fillStyle = shade(baseHex, i % 2 === 0 ? 3 : -3);
        ctx.fillRect(i * bw, 0, bw, 512);
        ctx.fillStyle = shade(baseHex, -18);
        ctx.fillRect(i * bw, 0, 3, 512);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(i * bw + 3, 0, 2, 512);
      }
    } else if (patternId === 'stripe') {
      const stripes = 8;
      const sw = 512 / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? baseHex : shade(baseHex, -11);
        ctx.fillRect(i * sw, 0, sw, 512);
      }
    } else if (patternId === 'brick') {
      const rows = 12;
      const rh = 512 / rows;
      const bw = 128;
      ctx.fillStyle = shade(baseHex, -16);
      ctx.fillRect(0, 0, 512, 512);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw / 2);
        for (let x = -bw; x < 512 + bw; x += bw) {
          ctx.fillStyle = shade(baseHex, ((r * 5 + Math.floor(x / bw)) % 3 - 1) * 6);
          ctx.fillRect(x + off + 3, r * rh + 3, bw - 6, rh - 6);
        }
      }
    } else if (patternId === 'terrazzo_wall') {
      const cols = ['#C98A63', '#7E9F9A', '#E0B974', '#B5A8C4'];
      let seed = 99;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(rand() * 512, rand() * 512, 2 + rand() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    base = new THREE.CanvasTexture(canvas);
    base.wrapS = THREE.RepeatWrapping;
    base.wrapT = THREE.RepeatWrapping;
    base.colorSpace = THREE.SRGBColorSpace;
    wallCache.set(key, base);
  }

  const tex = base.clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, repeatX / 2.2), Math.max(1, repeatY / 2.2));
  return tex;
}

export function createBackdropGridTexture(bgHex: string, lineHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 253, 253);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const skyBgCache = new Map<string, THREE.CanvasTexture>();

/**
 * Full-viewport atmospheric painted sky gradient (blue sky & clouds in Day,
 * warm peach-gold sunset in Golden, starry midnight sky in Night, moody slate in Rain).
 * Eliminates blank white background space at any zoom level!
 */
export function getSkyBackgroundTexture(
  mood: 'morning' | 'golden' | 'night',
  setting: 'garden' | 'forest' | 'street' | 'snow' | 'penthouse' | 'beach' | 'zen' | 'autumn' | 'desert' | 'sky_island',
  rain: boolean
): THREE.CanvasTexture {
  const key = `${mood}_${setting}_${rain ? 'r' : 'c'}`;
  const cached = skyBgCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (mood === 'night') {
    if (setting === 'penthouse' || setting === 'street') {
      grad.addColorStop(0.0, '#091021');
      grad.addColorStop(0.45, '#14203C');
      grad.addColorStop(0.78, '#1E2D4F');
      grad.addColorStop(1.0, '#27385C');
    } else {
      grad.addColorStop(0.0, '#091124');
      grad.addColorStop(0.5, '#132240');
      grad.addColorStop(1.0, '#1D3052');
    }
  } else if (mood === 'golden') {
    if (rain) {
      grad.addColorStop(0.0, '#6F798F');
      grad.addColorStop(0.45, '#A79999');
      grad.addColorStop(0.82, '#CBB5A9');
      grad.addColorStop(1.0, '#D9C8BC');
    } else {
      grad.addColorStop(0.0, '#6B82AE');
      grad.addColorStop(0.32, '#B69BB0');
      grad.addColorStop(0.62, '#EAA882');
      grad.addColorStop(0.88, '#F9D6A5');
      grad.addColorStop(1.0, '#FDE6C4');
    }
  } else {
    // Morning / Day
    if (rain) {
      grad.addColorStop(0.0, '#6E859E');
      grad.addColorStop(0.45, '#99AFC2');
      grad.addColorStop(0.82, '#BDCBD7');
      grad.addColorStop(1.0, '#D2DCE4');
    } else if (setting === 'snow') {
      grad.addColorStop(0.0, '#6CA9DE');
      grad.addColorStop(0.45, '#A9D3F2');
      grad.addColorStop(0.82, '#DCEEFB');
      grad.addColorStop(1.0, '#EEF6FC');
    } else {
      grad.addColorStop(0.0, '#6BAEE5');
      grad.addColorStop(0.38, '#9FD0F4');
      grad.addColorStop(0.72, '#D3EAF9');
      grad.addColorStop(1.0, '#ECF4F9');
    }
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft sun or moon atmospheric glow
  if (!rain) {
    const gx = mood === 'golden' ? w * 0.76 : mood === 'night' ? w * 0.22 : w * 0.78;
    const gy = mood === 'golden' ? h * 0.34 : mood === 'night' ? h * 0.16 : h * 0.18;
    const haloR = mood === 'golden' ? 420 : mood === 'night' ? 160 : 320;
    const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, haloR);
    if (mood === 'night') {
      glow.addColorStop(0.0, 'rgba(235, 244, 255, 0.42)');
      glow.addColorStop(0.28, 'rgba(180, 210, 255, 0.14)');
      glow.addColorStop(1.0, 'rgba(180, 210, 255, 0.0)');
    } else if (mood === 'golden') {
      glow.addColorStop(0.0, 'rgba(255, 245, 210, 0.65)');
      glow.addColorStop(0.35, 'rgba(255, 206, 145, 0.28)');
      glow.addColorStop(1.0, 'rgba(255, 190, 130, 0.0)');
    } else {
      glow.addColorStop(0.0, 'rgba(255, 252, 232, 0.55)');
      glow.addColorStop(0.4, 'rgba(255, 250, 225, 0.18)');
      glow.addColorStop(1.0, 'rgba(255, 250, 225, 0.0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  // Twinkling stars in Night mode
  if (mood === 'night') {
    const rand = mulberry32(8821);
    for (let i = 0; i < 150; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.78;
      const sr = 0.7 + rand() * 1.9;
      const alpha = rain ? 0.18 + rand() * 0.25 : 0.35 + rand() * 0.62;
      ctx.fillStyle = i % 7 === 0 ? `rgba(255, 236, 188, ${alpha})` : `rgba(238, 246, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft layered painted clouds drifting across the sky!
  const drawPaintedCloud = (cx: number, cy: number, scale: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle =
      mood === 'night'
        ? `rgba(48, 66, 104, ${alpha * 0.55})`
        : mood === 'golden'
        ? `rgba(255, 228, 198, ${alpha})`
        : rain
        ? `rgba(220, 229, 238, ${alpha * 0.85})`
        : `rgba(255, 255, 255, ${alpha})`;
    const puffs: [number, number, number][] = [
      [-65, 8, 36],
      [-26, -6, 46],
      [22, -10, 50],
      [68, 4, 38],
      [0, 14, 42],
    ];
    ctx.beginPath();
    for (const [px, py, pr] of puffs) {
      ctx.moveTo(px + pr, py);
      ctx.arc(px, py, pr, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  };

  drawPaintedCloud(w * 0.16, h * 0.15, 1.35, 0.52);
  drawPaintedCloud(w * 0.54, h * 0.11, 1.05, 0.42);
  drawPaintedCloud(w * 0.84, h * 0.20, 1.45, 0.50);
  drawPaintedCloud(w * 0.30, h * 0.34, 0.95, 0.32);
  drawPaintedCloud(w * 0.72, h * 0.42, 1.15, 0.30);
  drawPaintedCloud(w * 0.12, h * 0.52, 1.10, 0.26);

  // Subtle atmospheric lower mist band so distant horizon blends softly
  const mistGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
  if (mood === 'night') {
    mistGrad.addColorStop(0, 'rgba(26, 38, 66, 0.0)');
    mistGrad.addColorStop(1, 'rgba(26, 38, 66, 0.42)');
  } else if (mood === 'golden') {
    mistGrad.addColorStop(0, 'rgba(253, 228, 196, 0.0)');
    mistGrad.addColorStop(1, 'rgba(253, 228, 196, 0.45)');
  } else {
    mistGrad.addColorStop(0, 'rgba(236, 245, 252, 0.0)');
    mistGrad.addColorStop(1, 'rgba(236, 245, 252, 0.45)');
  }
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  skyBgCache.set(key, tex);
  return tex;
}

export const ART_GALLERY_NAMES = [
  'Sunset Dunes',
  'Botanical Monstera',
  'Starry Night',
  'Bauhaus Modern',
  'Alpine Peaks',
  'Cozy Cat Portrait',
] as const;

const artGalleryCache = new Map<number, THREE.CanvasTexture>();

/** Renders 1 of 6 crisp miniature canvas paintings for clickable Wall Art Gallery! */
export function getArtPaintingTexture(variant: number): THREE.CanvasTexture {
  const idx = ((variant % ART_GALLERY_NAMES.length) + ART_GALLERY_NAMES.length) % ART_GALLERY_NAMES.length;
  const cached = artGalleryCache.get(idx);
  if (cached) return cached;

  const w = 256;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  if (idx === 0) {
    // 0: Sunset Dunes (warm terracotta & teal desert hills)
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#F7DFC2');
    g.addColorStop(0.65, '#F2B88B');
    g.addColorStop(1, '#DF8B67');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFF5D6';
    ctx.beginPath();
    ctx.arc(w * 0.62, h * 0.34, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C96D52';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.35, h * 0.54, w, h * 0.68);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.fillStyle = '#4E8E88';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.84);
    ctx.quadraticCurveTo(w * 0.62, h * 0.68, w, h * 0.86);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  } else if (idx === 1) {
    // 1: Botanical Monstera Print
    ctx.fillStyle = '#F6F0E4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E8DAC4';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.52, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3E7A56';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.88);
    ctx.quadraticCurveTo(w * 0.52, h * 0.55, w * 0.54, h * 0.24);
    ctx.stroke();
    ctx.fillStyle = '#4B8E62';
    for (const [ang, lx, ly, rx, ry] of [
      [-0.55, 102, 175, 42, 22],
      [0.52, 166, 165, 44, 22],
      [-0.45, 104, 122, 38, 20],
      [0.45, 162, 114, 38, 20],
      [0.05, 134, 80, 28, 36],
    ] as [number, number, number, number, number][]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (idx === 2) {
    // 2: Starry Night Sky
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#101C3B');
    g.addColorStop(0.65, '#1F3561');
    g.addColorStop(1, '#314B75');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFE499';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.26, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#182A52';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.23, 25, 0, Math.PI * 2);
    ctx.fill();
    const r = mulberry32(421);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#FFE8A8' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(r() * w, r() * h * 0.72, 1.5 + r() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#0D1529';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w * 0.28, h * 0.62);
    ctx.lineTo(w * 0.58, h * 0.75);
    ctx.lineTo(w * 0.84, h * 0.64);
    ctx.lineTo(w, h * 0.76);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  } else if (idx === 3) {
    // 3: Bauhaus Geometric Abstract
    ctx.fillStyle = '#F4ECE0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#D96B52';
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.34, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B6F7A';
    ctx.fillRect(w * 0.36, h * 0.44, 118, 126);
    ctx.fillStyle = '#E8B854';
    ctx.beginPath();
    ctx.arc(w * 0.70, h * 0.76, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2B2520';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(32, h * 0.56);
    ctx.lineTo(w - 32, h * 0.56);
    ctx.stroke();
  } else if (idx === 4) {
    // 4: Misty Alpine Peaks
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#A8D0E6');
    g.addColorStop(0.55, '#E4EEF4');
    g.addColorStop(1, '#F8F4EC');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const drawPeak = (cx: number, topY: number, halfW: number, bodyCol: string) => {
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW, h);
      ctx.lineTo(cx - halfW, h);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW * 0.35, topY + (h - topY) * 0.34);
      ctx.lineTo(cx, topY + (h - topY) * 0.28);
      ctx.lineTo(cx - halfW * 0.35, topY + (h - topY) * 0.36);
      ctx.fill();
    };
    drawPeak(w * 0.30, h * 0.32, 115, '#728FA6');
    drawPeak(w * 0.72, h * 0.24, 125, '#59758C');
    drawPeak(w * 0.52, h * 0.48, 105, '#8BA6B8');
  } else {
    // 5: Cozy Cat Portrait!
    ctx.fillStyle = '#E5EFEA';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#F7DFC4';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.52, 92, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.fillStyle = '#E08E48';
    ctx.beginPath();
    ctx.moveTo(76, 134); ctx.lineTo(66, 78); ctx.lineTo(116, 112); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(180, 134); ctx.lineTo(190, 78); ctx.lineTo(140, 112); ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.54, 64, 0, Math.PI * 2);
    ctx.fill();
    // Cream muzzle
    ctx.fillStyle = '#FFF5E8';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.60, 28, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eyes & nose
    ctx.fillStyle = '#2A221C';
    ctx.beginPath();
    ctx.arc(104, 162, 7, 0, Math.PI * 2);
    ctx.arc(152, 162, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D96B52';
    ctx.beginPath();
    ctx.arc(w * 0.5, 180, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  artGalleryCache.set(idx, tex);
  return tex;
}

export const TV_CHANNEL_NAMES = ['Off', 'Cozy Fireplace 🔥', 'Lo-Fi Rainy Window 🌧️', 'Retro Aquarium 🐠'] as const;

/** Draws an animated frame for the Cozy Smart TV screen channels! */
export function drawTvChannelFrame(ctx: CanvasRenderingContext2D, channel: number, t: number): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (channel <= 0) {
    ctx.fillStyle = '#141820';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (channel === 1) {
    // Channel 1: Cozy Crackling Fireplace!
    ctx.fillStyle = '#24140D';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.72, 10, w * 0.5, h * 0.68, 120);
    glow.addColorStop(0, 'rgba(255, 196, 84, 0.92)');
    glow.addColorStop(0.5, 'rgba(235, 96, 36, 0.55)');
    glow.addColorStop(1, 'rgba(36, 20, 13, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    // Logs
    ctx.fillStyle = '#4B2A18';
    ctx.fillRect(w * 0.24, h * 0.74, w * 0.52, 18);
    // Dancing layered flames
    for (let i = 0; i < 5; i++) {
      const fx = w * (0.34 + i * 0.08) + Math.sin(t * 7 + i * 1.9) * 6;
      const fh = 42 + Math.sin(t * 10 + i * 2.3) * 14 + (i === 2 ? 18 : 0);
      ctx.fillStyle = i % 2 === 0 ? '#FF7A26' : '#FFD24C';
      ctx.beginPath();
      ctx.moveTo(fx - 16, h * 0.76);
      ctx.quadraticCurveTo(fx, h * 0.76 - fh, fx + 16, h * 0.76);
      ctx.fill();
    }
  } else if (channel === 2) {
    // Channel 2: Lo-Fi Rainy Window + City Lights
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1D294D');
    g.addColorStop(0.65, '#3E4775');
    g.addColorStop(1, '#75567B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Distant silhouettes + warm city bokeh
    ctx.fillStyle = '#18203B';
    ctx.fillRect(14, 72, 42, 88);
    ctx.fillRect(64, 52, 50, 108);
    ctx.fillRect(124, 66, 48, 94);
    ctx.fillRect(182, 48, 56, 112);
    ctx.fillStyle = '#FFE099';
    for (let i = 0; i < 16; i++) {
      const bx = 22 + (i * 15) % (w - 36);
      const by = 68 + ((i * 29) % 72);
      ctx.fillRect(bx, by, 6, 8);
    }
    // Animated falling rain streaks
    ctx.strokeStyle = 'rgba(210, 232, 255, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const rx = ((i * 29 + t * 28) % (w + 20)) - 10;
      const ry = ((i * 37 + t * 145) % (h + 24)) - 12;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 14);
      ctx.stroke();
    }
  } else {
    // Channel 3: Retro Aquarium!
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2B8EBA');
    g.addColorStop(1, '#144B6E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Sandy bottom + swaying kelp
    ctx.fillStyle = '#D9C28E';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.strokeStyle = '#48A868';
    ctx.lineWidth = 6;
    for (const kx of [36, 54, 198, 218]) {
      ctx.beginPath();
      ctx.moveTo(kx, h - 18);
      ctx.quadraticCurveTo(kx + Math.sin(t * 2.5 + kx) * 10, h * 0.62, kx + Math.cos(t * 2 + kx) * 8, h * 0.36);
      ctx.stroke();
    }
    // Swimming colorful tropical fish!
    const fishSpecs = [
      { speed: 34, y: 52, col: '#FF933B', dir: 1 },
      { speed: 26, y: 92, col: '#FFE05C', dir: -1 },
      { speed: 42, y: 118, col: '#FF6B8A', dir: 1 },
    ];
    for (const f of fishSpecs) {
      const fx = f.dir > 0 ? ((t * f.speed + f.y * 3) % (w + 40)) - 20 : w + 20 - ((t * f.speed + f.y * 2) % (w + 40));
      const fy = f.y + Math.sin(t * 3.5 + f.y) * 6;
      ctx.fillStyle = f.col;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx - f.dir * 11, fy);
      ctx.lineTo(fx - f.dir * 21, fy - 7);
      ctx.lineTo(fx - f.dir * 21, fy + 7);
      ctx.fill();
    }
    // Rising bubbles
    ctx.fillStyle = 'rgba(220, 248, 255, 0.7)';
    for (let i = 0; i < 8; i++) {
      const bx = 40 + (i * 31) % (w - 60);
      const by = h - 24 - ((t * 36 + i * 27) % (h - 28));
      ctx.beginPath();
      ctx.arc(bx, by, 3 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

let cachedContactShadow: THREE.CanvasTexture | null = null;
/** Soft warm radial contact shadow placed directly under furniture feet/bases */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadow) return cachedContactShadow;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(42, 28, 16, 0.34)');
  g.addColorStop(0.45, 'rgba(42, 28, 16, 0.17)');
  g.addColorStop(0.78, 'rgba(42, 28, 16, 0.05)');
  g.addColorStop(1.0, 'rgba(42, 28, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadow = new THREE.CanvasTexture(c);
  cachedContactShadow.colorSpace = THREE.SRGBColorSpace;
  return cachedContactShadow;
}

let cachedEdgeAO: THREE.CanvasTexture | null = null;
/** Smooth linear ambient occlusion gradient (dark at top/edge v=1 -> clear at v=0) */
export function getEdgeAOTexture(): THREE.CanvasTexture {
  if (cachedEdgeAO) return cachedEdgeAO;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.0, 'rgba(44, 30, 18, 0.24)');
  g.addColorStop(0.35, 'rgba(44, 30, 18, 0.10)');
  g.addColorStop(0.72, 'rgba(44, 30, 18, 0.025)');
  g.addColorStop(1.0, 'rgba(44, 30, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  cachedEdgeAO = new THREE.CanvasTexture(c);
  cachedEdgeAO.colorSpace = THREE.SRGBColorSpace;
  return cachedEdgeAO;
}

let cachedSoftDot: THREE.CanvasTexture | null = null;
/** Soft radial glow dot used for sunbeam dust motes & placement dust puffs */
export function getSoftDotTexture(): THREE.CanvasTexture {
  if (cachedSoftDot) return cachedSoftDot;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 250, 236, 1.0)');
  g.addColorStop(0.45, 'rgba(255, 246, 224, 0.55)');
  g.addColorStop(1.0, 'rgba(255, 246, 224, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  cachedSoftDot = new THREE.CanvasTexture(c);
  cachedSoftDot.colorSpace = THREE.SRGBColorSpace;
  return cachedSoftDot;
}

/** Seamless horizontally-scrolling sky & cloud/star panorama rendered inside recessed windows */
export function createWindowSkyTexture(mood: 'morning' | 'golden' | 'night', rain: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (rain) {
    if (mood === 'night') {
      g.addColorStop(0, '#131A2D');
      g.addColorStop(1, '#25334F');
    } else if (mood === 'golden') {
      g.addColorStop(0, '#5A617A');
      g.addColorStop(0.65, '#8A8191');
      g.addColorStop(1, '#C5A49B');
    } else {
      g.addColorStop(0, '#728CA3');
      g.addColorStop(0.65, '#9DB3C4');
      g.addColorStop(1, '#C7D5DF');
    }
  } else if (mood === 'night') {
    g.addColorStop(0, '#121936');
    g.addColorStop(0.65, '#1D2954');
    g.addColorStop(1, '#2E3D72');
  } else if (mood === 'golden') {
    g.addColorStop(0, '#85A3CF');
    g.addColorStop(0.42, '#F4A97E');
    g.addColorStop(0.78, '#FFD28E');
    g.addColorStop(1, '#FFF0BF');
  } else {
    g.addColorStop(0, '#88C8EE');
    g.addColorStop(0.6, '#B8E0F7');
    g.addColorStop(1, '#E6F5FC');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const drawCloud = (cx: number, cy: number, s: number, color: string, alpha: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    const puffs = [
      [0, 0, 22],
      [-20, 4, 15],
      [20, 5, 16],
      [-8, -10, 14],
      [10, -8, 13],
    ];
    for (const wrap of [-256, 0, 256]) {
      for (const [dx, dy, r] of puffs) {
        ctx.beginPath();
        ctx.arc(cx + wrap + dx * s, cy + dy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  if (rain) {
    const col = mood === 'night' ? '#36476A' : mood === 'golden' ? '#B9AEBD' : '#CFDCE6';
    drawCloud(52, 66, 1.35, col, 0.72);
    drawCloud(164, 92, 1.45, col, 0.65);
    drawCloud(228, 52, 1.15, col, 0.60);
    drawCloud(112, 132, 1.2, col, 0.45);
  } else if (mood === 'night') {
    // Soft glowing stars scattered seamlessly across sky
    const rand = mulberry32(4049);
    for (let i = 0; i < 34; i++) {
      const sx = rand() * 256;
      const sy = 14 + rand() * 190;
      const sr = 1.0 + rand() * 2.0;
      ctx.fillStyle = i % 5 === 0 ? '#FFE8A6' : '#FFFDF2';
      ctx.globalAlpha = 0.5 + rand() * 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (mood === 'golden') {
    drawCloud(68, 76, 1.05, '#FFE8C7', 0.82);
    drawCloud(186, 112, 1.2, '#FFD3A6', 0.74);
    drawCloud(128, 52, 0.78, '#FFF2DC', 0.68);
  } else {
    drawCloud(56, 72, 1.05, '#FFFFFF', 0.88);
    drawCloud(176, 108, 1.22, '#FFFFFF', 0.82);
    drawCloud(124, 54, 0.72, '#FFFFFF', 0.76);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Seamless vertically-scrolling raindrop streaks & glistening glass droplets */
export function createRainGlassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const rand = mulberry32(9917);
  // Crisp diagonal rain streaks wrapping seamlessly vertically & horizontally
  ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 18 + rand() * 26;
    const tilt = -4 - rand() * 3;
    const alpha = 0.22 + rand() * 0.34;
    ctx.strokeStyle = `rgba(225, 240, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4 + rand() * 1.4;
    for (const wy of [-256, 0, 256]) {
      ctx.beginPath();
      ctx.moveTo(x, y + wy);
      ctx.lineTo(x + tilt, y + wy + len);
      ctx.stroke();
    }
  }
  // Tiny glistening droplets clinging to the pane
  for (let i = 0; i < 28; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.6 + rand() * 2.2;
    ctx.fillStyle = `rgba(236, 246, 255, ${(0.28 + rand() * 0.30).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
