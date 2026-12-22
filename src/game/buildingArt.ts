import { Texture } from 'pixi.js';
import { HALF_TILE_H, HALF_TILE_W } from './isoMath';
import type { BuildingType } from './types';

const INK = '#2B1B17';
const SHADOW = 'rgba(20, 48, 36, 0.38)';

interface CachedTex {
  texture: Texture;
  anchorX: number;
  anchorY: number;
}

const textureCache = new Map<string, CachedTex>();

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

function isoPoint(cx: number, cy: number, gx: number, gy: number, gz = 0): [number, number] {
  return [cx + (gx - gy) * HALF_TILE_W, cy + (gx + gy) * HALF_TILE_H - gz];
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  topCol: string,
  leftCol: string,
  rightCol: string,
  lineWidth = 2.2,
) {
  const tN = isoPoint(cx, cy, x0, y0, z1);
  const tE = isoPoint(cx, cy, x1, y0, z1);
  const tS = isoPoint(cx, cy, x1, y1, z1);
  const tW = isoPoint(cx, cy, x0, y1, z1);

  const bE = isoPoint(cx, cy, x1, y0, z0);
  const bS = isoPoint(cx, cy, x1, y1, z0);
  const bW = isoPoint(cx, cy, x0, y1, z0);

  // Left (SW) face — catches warm upper-left light
  ctx.beginPath();
  ctx.moveTo(tW[0], tW[1]);
  ctx.lineTo(tS[0], tS[1]);
  ctx.lineTo(bS[0], bS[1]);
  ctx.lineTo(bW[0], bW[1]);
  ctx.closePath();
  ctx.fillStyle = leftCol;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // Right (SE) face — cooler shaded side
  ctx.beginPath();
  ctx.moveTo(tS[0], tS[1]);
  ctx.lineTo(tE[0], tE[1]);
  ctx.lineTo(bE[0], bE[1]);
  ctx.lineTo(bS[0], bS[1]);
  ctx.closePath();
  ctx.fillStyle = rightCol;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // Top face — brightest
  ctx.beginPath();
  ctx.moveTo(tN[0], tN[1]);
  ctx.lineTo(tE[0], tE[1]);
  ctx.lineTo(tS[0], tS[1]);
  ctx.lineTo(tW[0], tW[1]);
  ctx.closePath();
  ctx.fillStyle = topCol;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawIsoBasePlate(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  fw: number,
  fh: number,
  topCol: string,
  edgeCol: string,
  shadowShift = 10,
) {
  // Cast ground shadow toward bottom-right
  ctx.beginPath();
  const sN = isoPoint(cx + shadowShift, cy + shadowShift * 0.6, 0.08, 0.08);
  const sE = isoPoint(cx + shadowShift, cy + shadowShift * 0.6, fw - 0.02, 0.08);
  const sS = isoPoint(cx + shadowShift, cy + shadowShift * 0.6, fw - 0.02, fh - 0.02);
  const sW = isoPoint(cx + shadowShift, cy + shadowShift * 0.6, 0.08, fh - 0.02);
  ctx.moveTo(sN[0], sN[1]);
  ctx.lineTo(sE[0], sE[1]);
  ctx.lineTo(sS[0], sS[1]);
  ctx.lineTo(sW[0], sW[1]);
  ctx.closePath();
  ctx.fillStyle = SHADOW;
  ctx.fill();

  drawIsoBox(ctx, cx, cy, 0.05, 0.05, fw - 0.05, fh - 0.05, 0, 8, topCol, edgeCol, '#64594c', 2);
}

function drawPyramidRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  zBase: number,
  zPeak: number,
  leftCol: string,
  rightCol: string,
  backCol: string,
) {
  const apex = isoPoint(cx, cy, (x0 + x1) / 2, (y0 + y1) / 2, zPeak);
  const tN = isoPoint(cx, cy, x0, y0, zBase);
  const tE = isoPoint(cx, cy, x1, y0, zBase);
  const tS = isoPoint(cx, cy, x1, y1, zBase);
  const tW = isoPoint(cx, cy, x0, y1, zBase);

  const faces: Array<[number[], number[], number[], string]> = [
    [tN, tW, apex, backCol],
    [tW, tS, apex, leftCol],
    [tS, tE, apex, rightCol],
  ];
  for (const [a, b, c, col] of faces) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
}

function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, trim: string) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y - 32);
  ctx.lineTo(x + 22, y - 26);
  ctx.lineTo(x, y - 16);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.arc(x, y - 35, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export interface BuildingCanvasSpec {
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export function getBuildingCanvasSpec(type: BuildingType): BuildingCanvasSpec {
  if (type === 'citadel') {
    return { w: 460, h: 420, cx: 230, cy: 216 };
  }
  if (type === 'wall' || type === 'lantern_statue' || type === 'pine_tree') {
    return { w: 180, h: 200, cx: 90, cy: 112 };
  }
  return { w: 320, h: 280, cx: 160, cy: 152 };
}

export function renderBuildingCanvas(
  type: BuildingType,
  level: number,
  wallMask = 0,
): { canvas: HTMLCanvasElement; spec: BuildingCanvasSpec } {
  const tier = Math.min(3, Math.floor((Math.max(1, level) - 1) / 2));
  const spec = getBuildingCanvasSpec(type);
  const { w, h, cx, cy } = spec;
  const [canvas, ctx] = createCanvas(w, h);
  drawBuildingArtwork(ctx, type, tier, cx, cy, wallMask);
  return { canvas, spec };
}

export function getBuildingTexture(type: BuildingType, level: number, wallMask = 0): CachedTex {
  const tier = Math.min(3, Math.floor((Math.max(1, level) - 1) / 2));
  const key = type === 'wall' ? `wall_${tier}_${wallMask}` : `${type}_${tier}`;
  const found = textureCache.get(key);
  if (found) return found;

  const spec = getBuildingCanvasSpec(type);
  const { w, h, cx, cy } = spec;
  const [canvas, ctx] = createCanvas(w, h);
  drawBuildingArtwork(ctx, type, tier, cx, cy, wallMask);

  const texture = Texture.from(canvas);
  const cached: CachedTex = {
    texture,
    anchorX: cx / w,
    anchorY: cy / h,
  };
  textureCache.set(key, cached);
  return cached;
}

function drawBuildingArtwork(
  ctx: CanvasRenderingContext2D,
  type: BuildingType,
  tier: number,
  cx: number,
  cy: number,
  wallMask: number,
) {

  switch (type) {
    case 'citadel': {
      drawIsoBasePlate(ctx, cx, cy, 3, 3, '#ded3b6', '#9b8d72', 18);
      // Corner stone courtyard trim
      drawIsoBox(ctx, cx, cy, 0.2, 0.2, 2.8, 2.8, 8, 22, '#cfc3a4', '#9e927c', '#7c7160', 2.4);
      // Main fortress keep
      const roofMain = tier >= 2 ? '#2563eb' : tier === 1 ? '#d97706' : '#c2410c';
      const roofLight = tier >= 2 ? '#60a5fa' : tier === 1 ? '#fbbf24' : '#ea580c';
      const roofDark = tier >= 2 ? '#1e3a8a' : tier === 1 ? '#92400e' : '#7c2d12';
      drawIsoBox(ctx, cx, cy, 0.55, 0.55, 2.45, 2.45, 22, 92, '#e2e8f0', '#cbd5e1', '#94a3b8', 2.8);

      // Gold frieze band
      drawIsoBox(ctx, cx, cy, 0.5, 0.5, 2.5, 2.5, 84, 96, '#fde047', '#f5c542', '#b87c18', 2.2);

      // Four corner turrets
      const turrets: Array<[number, number]> = [
        [0.35, 0.35],
        [2.1, 0.35],
        [0.35, 2.1],
        [2.1, 2.1],
      ];
      for (const [tx, ty] of turrets) {
        drawIsoBox(ctx, cx, cy, tx, ty, tx + 0.55, ty + 0.55, 22, 114, '#f1f5f9', '#cbd5e1', '#8d99a6', 2.2);
        drawPyramidRoof(ctx, cx, cy, tx - 0.06, ty - 0.06, tx + 0.61, ty + 0.61, 114, 152, roofLight, roofDark, roofMain);
      }

      // Central grand spire
      drawIsoBox(ctx, cx, cy, 0.95, 0.95, 2.05, 2.05, 96, 148, '#f8fafc', '#d7e0ea', '#94a3b8', 2.5);
      drawPyramidRoof(ctx, cx, cy, 0.85, 0.85, 2.15, 2.15, 148, 212, roofLight, roofDark, roofMain);

      // Arched front gate facing south-east
      const gateBase = isoPoint(cx, cy, 1.5, 2.46, 22);
      ctx.beginPath();
      ctx.moveTo(gateBase[0] - 20, gateBase[1] + 8);
      ctx.lineTo(gateBase[0] - 20, gateBase[1] - 26);
      ctx.arc(gateBase[0], gateBase[1] - 26, 20, Math.PI, 0, false);
      ctx.lineTo(gateBase[0] + 20, gateBase[1] + 8);
      ctx.closePath();
      ctx.fillStyle = '#4f3322';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Golden crest windows
      const win1 = isoPoint(cx, cy, 1.5, 2.06, 122);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(win1[0], win1[1], 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Banners & Apex Flag
      const apex = isoPoint(cx, cy, 1.5, 1.5, 212);
      drawFlag(ctx, apex[0], apex[1], '#2563eb', '#f5c542');
      const leftB = isoPoint(cx, cy, 0.62, 2.38, 150);
      drawFlag(ctx, leftB[0], leftB[1], '#f59e0b', '#fef08a');
      break;
    }

    case 'gold_mine': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#b99c6b', '#7d6644', 12);
      // Timber scaffolding & quarry shaft
      drawIsoBox(ctx, cx, cy, 0.28, 0.25, 1.65, 1.55, 8, 22, '#6b5344', '#574236', '#433128', 2.2);
      // Rock mound with glowing gold veins
      const rockL = isoPoint(cx, cy, 0.35, 0.85, 22);
      const rockP = isoPoint(cx, cy, 0.85, 0.65, 76);
      const rockR = isoPoint(cx, cy, 1.55, 0.95, 22);
      ctx.beginPath();
      ctx.moveTo(rockL[0], rockL[1]);
      ctx.lineTo(rockP[0] - 22, rockP[1] + 12);
      ctx.lineTo(rockP[0], rockP[1]);
      ctx.lineTo(rockP[0] + 28, rockP[1] + 16);
      ctx.lineTo(rockR[0], rockR[1]);
      ctx.closePath();
      ctx.fillStyle = '#9ca3af';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Timber support frame
      drawIsoBox(ctx, cx, cy, 0.95, 1.15, 1.6, 1.72, 8, 52, '#d97706', '#b45309', '#78350f', 2.2);
      // Sparkling gold nuggets piled high
      const nuggets: Array<[number, number, number, number]> = [
        [0.75, 0.9, 50, 9],
        [1.15, 1.38, 56, 8],
        [1.36, 1.44, 58, 7],
        [0.95, 1.1, 66, 8],
      ];
      for (const [gx, gy, gz, rad] of nuggets) {
        const pt = isoPoint(cx, cy, gx, gy, gz);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(pt[0] - 2.5, pt[1] - 2.5, rad * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hoist wheel
      const roof = isoPoint(cx, cy, 0.65, 1.35, 62);
      drawIsoBox(ctx, cx, cy, 0.3, 0.9, 0.85, 1.55, 8, 62, '#c27834', '#9a5b25', '#6b3e1a', 2);
      ctx.fillStyle = '#f5c542';
      ctx.beginPath();
      ctx.arc(roof[0], roof[1] - 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }

    case 'aether_well': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#b6cedb', '#6d8a9c', 12);
      // Stone basin ring
      drawIsoBox(ctx, cx, cy, 0.25, 0.25, 1.75, 1.75, 8, 28, '#dbeafe', '#94a3b8', '#64748b', 2.4);
      // Glowing Aether liquid pool
      const poolPt = isoPoint(cx, cy, 1, 1, 30);
      ctx.beginPath();
      ctx.ellipse(poolPt[0], poolPt[1], 44, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0ea5e9';
      ctx.fill();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Central floating crystal spire
      const cBase = isoPoint(cx, cy, 1, 1, 30);
      const cTop = isoPoint(cx, cy, 1, 1, 102);
      ctx.beginPath();
      ctx.moveTo(cTop[0], cTop[1]);
      ctx.lineTo(cBase[0] + 22, cBase[1] - 28);
      ctx.lineTo(cBase[0], cBase[1]);
      ctx.lineTo(cBase[0] - 22, cBase[1] - 28);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Left bright facet highlight
      ctx.beginPath();
      ctx.moveTo(cTop[0], cTop[1]);
      ctx.lineTo(cBase[0], cBase[1]);
      ctx.lineTo(cBase[0] - 22, cBase[1] - 28);
      ctx.closePath();
      ctx.fillStyle = '#bae6fd';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Golden brass collar
      ctx.beginPath();
      ctx.ellipse(cBase[0], cBase[1] - 10, 26, 11, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 4;
      ctx.stroke();
      break;
    }

    case 'gold_vault': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#d9cbb0', '#96876d', 12);
      drawIsoBox(ctx, cx, cy, 0.25, 0.25, 1.75, 1.75, 8, 56, '#fde68a', '#e2b857', '#b8861e', 2.6);
      drawIsoBox(ctx, cx, cy, 0.35, 0.35, 1.65, 1.65, 56, 72, '#fef08a', '#f5c542', '#a16207', 2.4);
      // Vault door wheel
      const door = isoPoint(cx, cy, 1.0, 1.76, 30);
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(door[0], door[1], 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(door[0], door[1], 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'aether_vault': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#cbd5e1', '#7f8ea3', 12);
      drawIsoBox(ctx, cx, cy, 0.3, 0.3, 1.7, 1.7, 8, 30, '#e2e8f0', '#94a3b8', '#64748b', 2.4);
      // Large crystal sphere cistern
      const center = isoPoint(cx, cy, 1, 1, 66);
      const grad = ctx.createRadialGradient(center[0] - 14, center[1] - 16, 6, center[0], center[1], 44);
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(0.42, '#38bdf8');
      grad.addColorStop(1, '#0369a1');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(center[0], center[1], 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // Golden cradle band
      ctx.beginPath();
      ctx.ellipse(center[0], center[1] + 10, 40, 15, 0, 0, Math.PI);
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'watchtower': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#cfc3a7', '#8c806a', 12);
      const roofCol = tier >= 2 ? '#0284c7' : tier === 1 ? '#ea580c' : '#b45309';
      const roofLight = tier >= 2 ? '#7dd3fc' : tier === 1 ? '#fb923c' : '#d97706';
      drawIsoBox(ctx, cx, cy, 0.48, 0.48, 1.52, 1.52, 8, 96, '#e2e8f0', '#cbd5e1', '#94a3b8', 2.4);
      drawIsoBox(ctx, cx, cy, 0.34, 0.34, 1.66, 1.66, 96, 114, '#fde68a', '#d97706', '#92400e', 2.4);
      drawPyramidRoof(ctx, cx, cy, 0.28, 0.28, 1.72, 1.72, 114, 152, roofLight, '#7c2d12', roofCol);
      const tip = isoPoint(cx, cy, 1, 1, 152);
      drawFlag(ctx, tip[0], tip[1], '#ef4444', '#fde047');
      break;
    }

    case 'cannon_bastion': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#d5c7ad', '#8c7e65', 12);
      drawIsoBox(ctx, cx, cy, 0.32, 0.32, 1.68, 1.68, 8, 42, '#cbd5e1', '#94a3b8', '#64748b', 2.4);
      drawIsoBox(ctx, cx, cy, 0.44, 0.44, 1.56, 1.56, 42, 54, '#fde047', '#ca8a04', '#854d0e', 2.2);
      // Heavy bronze cannon barrel
      const p = isoPoint(cx, cy, 1, 1, 68);
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(-0.42);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-24, -14, 52, 28, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5c542';
      ctx.fillRect(-10, -14, 7, 28);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(26, 0, 7, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'hero_pedestal': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#cbd5e1', '#8190a3', 10);
      const center = isoPoint(cx, cy, 1, 1, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(center[0], center[1], 56, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(center[0], center[1] - 2, 42, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(center[0], center[1] - 2, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'barrack': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#d4be96', '#947e5c', 12);
      drawIsoBox(ctx, cx, cy, 0.25, 0.25, 1.75, 1.75, 8, 52, '#f3e8d2', '#d6c3a5', '#a69274', 2.4);
      drawPyramidRoof(ctx, cx, cy, 0.16, 0.16, 1.84, 1.84, 52, 98, '#fb923c', '#9a3412', '#ea580c');
      const tip = isoPoint(cx, cy, 1, 1, 98);
      drawFlag(ctx, tip[0], tip[1], '#16a34a', '#fde047');
      break;
    }

    case 'astral_altar': {
      drawIsoBasePlate(ctx, cx, cy, 2, 2, '#d8b4fe', '#7e22ce', 12);
      drawIsoBox(ctx, cx, cy, 0.25, 0.25, 1.75, 1.75, 8, 28, '#fef3c7', '#e9d5ff', '#9333ea', 2.4);
      const c = isoPoint(cx, cy, 1, 1, 34);
      ctx.fillStyle = '#f5c542';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], 42, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Radiant portal halo
      const halo = isoPoint(cx, cy, 1, 1, 82);
      const grad = ctx.createRadialGradient(halo[0], halo[1], 4, halo[0], halo[1], 36);
      grad.addColorStop(0, '#fdf4ff');
      grad.addColorStop(0.5, '#d946ef');
      grad.addColorStop(1, 'rgba(134, 25, 143, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(halo[0], halo[1], 36, 0, Math.PI * 2);
      ctx.fill();

      // Central floating shard diamond
      ctx.beginPath();
      ctx.moveTo(halo[0], halo[1] - 28);
      ctx.lineTo(halo[0] + 18, halo[1]);
      ctx.lineTo(halo[0], halo[1] + 28);
      ctx.lineTo(halo[0] - 18, halo[1]);
      ctx.closePath();
      ctx.fillStyle = '#e879f9';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      break;
    }

    case 'wall': {
      // Auto-tiling stone rampart wall based on 4-bit mask: N=1, E=2, S=4, W=8
      const topC = tier >= 2 ? '#fef08a' : tier === 1 ? '#e2e8f0' : '#d6d3d1';
      const leftC = tier >= 2 ? '#cbd5e1' : '#b8b2a6';
      const rightC = tier >= 2 ? '#94a3b8' : '#857d70';
      const sPt = isoPoint(cx + 8, cy + 5, 0.5, 0.5, 0);
      ctx.fillStyle = SHADOW;
      ctx.beginPath();
      ctx.ellipse(sPt[0], sPt[1], 34, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      const hWall = 36 + tier * 5;
      // Draw core pillar
      drawIsoBox(ctx, cx, cy, 0.22, 0.22, 0.78, 0.78, 0, hWall, topC, leftC, rightC, 2);
      // Connecting arms toward neighbors
      if (wallMask & 1) drawIsoBox(ctx, cx, cy, 0.28, 0.0, 0.72, 0.28, 0, hWall - 4, topC, leftC, rightC, 1.8);
      if (wallMask & 2) drawIsoBox(ctx, cx, cy, 0.72, 0.28, 1.0, 0.72, 0, hWall - 4, topC, leftC, rightC, 1.8);
      if (wallMask & 4) drawIsoBox(ctx, cx, cy, 0.28, 0.72, 0.72, 1.0, 0, hWall - 4, topC, leftC, rightC, 1.8);
      if (wallMask & 8) drawIsoBox(ctx, cx, cy, 0.0, 0.28, 0.28, 0.72, 0, hWall - 4, topC, leftC, rightC, 1.8);
      // Crenellation crown
      drawIsoBox(ctx, cx, cy, 0.26, 0.26, 0.74, 0.74, hWall, hWall + 8, '#fde047', '#f5c542', '#b87c18', 1.8);
      break;
    }

    case 'lantern_statue': {
      const sh = isoPoint(cx + 8, cy + 5, 0.5, 0.5, 0);
      ctx.fillStyle = SHADOW;
      ctx.beginPath();
      ctx.ellipse(sh[0], sh[1], 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      drawIsoBox(ctx, cx, cy, 0.28, 0.28, 0.72, 0.72, 0, 26, '#e2e8f0', '#cbd5e1', '#94a3b8', 2);
      const glow = isoPoint(cx, cy, 0.5, 0.5, 42);
      const grad = ctx.createRadialGradient(glow[0], glow[1], 2, glow[0], glow[1], 26);
      grad.addColorStop(0, '#fef9c3');
      grad.addColorStop(0.6, '#facc15');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(glow[0], glow[1], 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(glow[0], glow[1], 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'pine_tree': {
      const sh = isoPoint(cx + 12, cy + 8, 0.5, 0.5, 0);
      ctx.fillStyle = SHADOW;
      ctx.beginPath();
      ctx.ellipse(sh[0], sh[1], 30, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      const base = isoPoint(cx, cy, 0.5, 0.5, 0);
      // Trunk
      ctx.fillStyle = '#784824';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(base[0] - 8, base[1] - 24, 16, 26);
      ctx.strokeRect(base[0] - 8, base[1] - 24, 16, 26);

      // 3 layered pine cones with bright upper-left sunlight highlight
      const tiers = [
        { y: -20, w: 38, h: 36, c: '#2e7d32', hi: '#4caf50' },
        { y: -44, w: 31, h: 34, c: '#388e3c', hi: '#66bb6a' },
        { y: -66, w: 23, h: 30, c: '#43a047', hi: '#81c784' },
      ];
      for (const tr of tiers) {
        ctx.beginPath();
        ctx.moveTo(base[0], base[1] + tr.y - tr.h);
        ctx.lineTo(base[0] + tr.w, base[1] + tr.y);
        ctx.lineTo(base[0] - tr.w, base[1] + tr.y);
        ctx.closePath();
        ctx.fillStyle = tr.c;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(base[0], base[1] + tr.y - tr.h);
        ctx.lineTo(base[0], base[1] + tr.y);
        ctx.lineTo(base[0] - tr.w, base[1] + tr.y);
        ctx.closePath();
        ctx.fillStyle = tr.hi;
        ctx.fill();
      }
      break;
    }
  }
}

export function clearBuildingTextureCache() {
  textureCache.forEach((entry) => entry.texture.destroy(true));
  textureCache.clear();
}
