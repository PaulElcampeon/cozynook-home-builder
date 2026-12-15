import * as THREE from 'three';
import { FLOOR_PRESETS } from '../data/surfaces';

const floorCache = new Map<string, THREE.CanvasTexture>();
const wallCache = new Map<string, THREE.CanvasTexture>();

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
