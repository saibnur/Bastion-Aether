#!/usr/bin/env node
/**
 * Aether Bastion — Chroma Key / Gradient Studio Background Removal & WebP Exporter
 *
 * Modes:
 *   - Default: Euclidean RGB distance from corner key (#FF00FF / #00FF00) + spill suppression
 *   - --flood: Edge BFS flood-fill (handles vignetted/gradient magenta & green backgrounds
 *              plus cast ground shadows without erasing interior purple/green/white details)
 *
 * Usage:
 *   node scripts/assets/remove_bg.mjs --in input.png --out output.webp \
 *     [--key auto|#FF00FF|#00FF00|magenta|green|dark-green] [--flood] [--strip-guides] \
 *     [--sat-min 0.22] [--rg-min 18] [--bg-min 8] [--clear-enclosed-chroma] [--largest-only] \
 *     [--tolerance 70] [--feather 32] [--mode center|bottom-anchor] \
 *     [--width 320] [--height 280] [--anchor-y 0.88] [--margin 4] [--quality 90]
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const CHROMA_PRESETS = [
  { name: 'magenta', hex: '#FF00FF', r: 255, g: 0, b: 255 },
  { name: 'green', hex: '#00FF00', r: 0, g: 255, b: 0 },
];

const INK_RGB = { r: 0x2b, g: 0x1b, b: 0x17 }; // #2B1B17

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eq = token.indexOf('=');
    if (eq !== -1) {
      args[token.slice(2, eq)] = token.slice(eq + 1);
    } else {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

function rgbDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function parseHexColor(hex) {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Format warna hex tidak valid: ${hex}`);
  }
  return {
    hex: `#${clean.toUpperCase()}`,
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function sampleCornerKey(data, width, height) {
  const patch = Math.max(1, Math.min(8, Math.floor(Math.min(width, height) / 8)));
  const corners = [
    [0, 0],
    [width - patch, 0],
    [0, height - patch],
    [width - patch, height - patch],
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] < 200) continue;
        rSum += data[idx];
        gSum += data[idx + 1];
        bSum += data[idx + 2];
        count++;
      }
    }
  }

  if (count === 0) {
    return { ...CHROMA_PRESETS[0], detectedFrom: 'fallback' };
  }

  const avgR = rSum / count;
  const avgG = gSum / count;
  const avgB = bSum / count;
  const { h, s, v } = rgbToHsv(avgR, avgG, avgB);

  if (avgG > avgR * 1.15 && avgG > avgB * 1.15 && v < 0.35) {
    return {
      name: 'dark-green',
      hex: `#${[avgR, avgG, avgB].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase()}`,
      r: Math.round(avgR),
      g: Math.round(avgG),
      b: Math.round(avgB),
      detectedFrom: `corner hsv(${Math.round(h)},${s.toFixed(2)},${v.toFixed(2)})`,
    };
  }
  if (h >= 75 && h <= 160 && s > 0.35) {
    return { ...CHROMA_PRESETS[1], detectedFrom: `corner hsv(${Math.round(h)},${s.toFixed(2)},${v.toFixed(2)})` };
  }
  if ((h >= 275 || h <= 15) && avgR > avgG && avgB > avgG * 0.85 && s > 0.2) {
    return { ...CHROMA_PRESETS[0], detectedFrom: `corner hsv(${Math.round(h)},${s.toFixed(2)},${v.toFixed(2)})` };
  }

  let best = CHROMA_PRESETS[0];
  let bestDist = Infinity;
  for (const preset of CHROMA_PRESETS) {
    const d = rgbDist(avgR, avgG, avgB, preset.r, preset.g, preset.b);
    if (d < bestDist) {
      bestDist = d;
      best = preset;
    }
  }
  return {
    ...best,
    detectedFrom: `corner avg (${Math.round(avgR)},${Math.round(avgG)},${Math.round(avgB)})`,
  };
}

function isFloodBgPixel(r, g, b, keyName, stripGuides, opts) {
  const { h, s, v } = rgbToHsv(r, g, b);
  if (keyName === 'magenta') {
    const satMin = opts.satMin;
    const rgMin = opts.rgMin;
    const bgMin = opts.bgMin;
    // Handles bright #FF00FF, vignetted plum/burgundy corners, and magenta cast shadows
    if (r > g + rgMin && b > g + bgMin && ((h >= 268 && h <= 359) || h <= 8) && s >= satMin) {
      return true;
    }
    // Deep cast shadows resting on the magenta floor (dark purple/violet)
    if (v < 0.3 && s >= Math.max(0.24, satMin * 0.72) && r >= g + Math.max(10, rgMin * 0.4) && b >= g + Math.max(12, bgMin * 0.5) && ((h >= 255 && h <= 359) || h <= 10)) {
      return true;
    }
    // Thin white/pale-pink guide diamond lines on magenta sheets
    if (stripGuides && v > 0.84 && s < 0.22 && r >= g && b >= g - 8) {
      return true;
    }
    return false;
  }
  if (keyName === 'green') {
    // Bright chroma green & green cast shadows, sparing warm olive grass tufts (h < 82 or low sat)
    if (g > r + 26 && g > b + 22 && h >= 86 && h <= 152 && s >= 0.42) {
      return true;
    }
    if (v < 0.36 && g > r + 14 && g > b + 12 && h >= 92 && h <= 150 && s >= 0.4) {
      return true;
    }
    return false;
  }
  if (keyName === 'dark-green') {
    // Dark green UI icon sheet backdrop
    if (v <= 0.3 && g >= r - 2 && g >= b - 2) {
      return true;
    }
    return false;
  }
  return false;
}

function isPureEnclosedChroma(r, g, b, keyName) {
  const { h, s, v } = rgbToHsv(r, g, b);
  if (keyName === 'magenta') {
    // Only very bright, saturated pure magenta pockets (spares purple crystals, warm wood, white highlights)
    return h >= 285 && h <= 345 && s >= 0.62 && v >= 0.5 && r - g >= 70 && b - g >= 55;
  }
  if (keyName === 'green') {
    // Only pure neon chroma green pockets (spares olive grass, emerald gems, purple orbs)
    return h >= 94 && h <= 142 && s >= 0.62 && v >= 0.48 && g - r >= 60 && g - b >= 55;
  }
  return false;
}

function suppressSpill(r, g, b, keyName, strength) {
  const s = Math.max(0, Math.min(1, strength));
  if (keyName === 'magenta') {
    const maxAllowed = Math.max(g * 1.05, (r + b) * 0.28 + g * 0.44);
    const nr = r > maxAllowed ? Math.round(r + (maxAllowed - r) * s) : r;
    const nb = b > maxAllowed ? Math.round(b + (maxAllowed - b) * s) : b;
    return [nr, g, nb];
  }
  if (keyName === 'green') {
    const maxAllowed = Math.max(r, b);
    const ng = g > maxAllowed ? Math.round(g + (maxAllowed - g) * s) : g;
    return [r, ng, b];
  }
  return [r, g, b];
}

function detectEdgeClipping(data, width, height) {
  const edges = { top: false, bottom: false, left: false, right: false };
  for (let x = 0; x < width; x++) {
    if (data[x * 4 + 3] > 24) edges.top = true;
    if (data[((height - 1) * width + x) * 4 + 3] > 24) edges.bottom = true;
  }
  for (let y = 0; y < height; y++) {
    if (data[y * width * 4 + 3] > 24) edges.left = true;
    if (data[(y * width + (width - 1)) * 4 + 3] > 24) edges.right = true;
  }
  return Object.entries(edges)
    .filter(([, hit]) => hit)
    .map(([name]) => name);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help === 'true' || !args.in || !args.out) {
    console.log('Usage: node scripts/assets/remove_bg.mjs --in <file> --out <webp> [--flood] [--strip-guides] [--clear-enclosed-chroma] [--largest-only] [--sat-min 0.22] [--rg-min 18] [--bg-min 8] [--key auto|magenta|green|dark-green|#HEX] [--mode center|bottom-anchor] [--width px] [--height px] [--anchor-y 0..1] [--margin px] [--tolerance n] [--feather n]');
    process.exit(args.help === 'true' ? 0 : 1);
  }

  const inputPath = path.resolve(args.in);
  const outputPath = path.resolve(args.out);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`File input tidak ditemukan: ${inputPath}`);
  }

  const useFlood = args.flood === 'true';
  const stripGuides = args['strip-guides'] === 'true';
  const clearEnclosedChroma = args['clear-enclosed-chroma'] === 'true';
  const largestOnly = args['largest-only'] === 'true';
  const satMin = Number(args['sat-min'] ?? 0.22);
  const rgMin = Number(args['rg-min'] ?? 18);
  const bgMin = Number(args['bg-min'] ?? 8);
  const floodOpts = { satMin, rgMin, bgMin };
  const keepRatio = args['keep-ratio'] !== 'false';
  const tolerance = Number(args.tolerance ?? 70);
  const feather = Number(args.feather ?? 32);
  const mode = args.mode === 'center' ? 'center' : 'bottom-anchor';
  const margin = Math.max(0, Math.round(Number(args.margin ?? 4)));
  const anchorY = Math.max(0.1, Math.min(1, Number(args['anchor-y'] ?? 0.9)));
  const quality = Math.max(1, Math.min(100, Math.round(Number(args.quality ?? 90))));
  const maxEdge = Math.max(64, Math.min(2048, Math.round(Number(args['max-edge'] ?? 2048))));
  const reqWidth = args.width ? Math.round(Number(args.width)) : null;
  const reqHeight = args.height ? Math.round(Number(args.height)) : null;
  const minArea = Math.max(0, Math.round(Number(args['min-component'] ?? 0)));

  const { data: srcBuf, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const outBuf = Buffer.from(srcBuf);

  let keyInfo;
  if (!args.key || args.key === 'auto') {
    keyInfo = sampleCornerKey(outBuf, width, height);
  } else if (args.key === 'magenta' || args.key === 'green' || args.key === 'dark-green') {
    const preset = CHROMA_PRESETS.find((p) => p.name === args.key) ?? { name: 'dark-green', hex: '#0C1909', r: 12, g: 25, b: 9 };
    keyInfo = { ...preset, detectedFrom: 'cli' };
  } else {
    const c = parseHexColor(args.key);
    keyInfo = { ...c, name: c.hex === '#00FF00' ? 'green' : c.hex === '#FF00FF' ? 'magenta' : 'custom', detectedFrom: 'cli' };
  }

  let removedPixels = 0;

  if (useFlood) {
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const enqueue = (x, y) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const p = y * width + x;
      if (visited[p]) return;
      visited[p] = 1;
      const idx = p * 4;
      if (outBuf[idx + 3] === 0 || isFloodBgPixel(outBuf[idx], outBuf[idx + 1], outBuf[idx + 2], keyInfo.name, stripGuides, floodOpts)) {
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      enqueue(x, 0);
      enqueue(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      enqueue(0, y);
      enqueue(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const idx = p * 4;
      if (outBuf[idx + 3] > 0) {
        outBuf[idx + 3] = 0;
        removedPixels++;
      }
      const x = p % width;
      const y = (p - x) / width;
      enqueue(x - 1, y);
      enqueue(x + 1, y);
      enqueue(x, y - 1);
      enqueue(x, y + 1);
    }

    // Optional: remove trapped pure bright chroma pockets (e.g. wheel spokes, railings, halos, pine gaps)
    if (clearEnclosedChroma) {
      const pocketSeeds = [];
      for (let p = 0; p < width * height; p++) {
        const idx = p * 4;
        if (outBuf[idx + 3] === 0) continue;
        if (isPureEnclosedChroma(outBuf[idx], outBuf[idx + 1], outBuf[idx + 2], keyInfo.name)) {
          outBuf[idx + 3] = 0;
          removedPixels++;
          pocketSeeds.push(p);
        }
      }
      // Also peel soft 1px anti-aliased fringe immediately bordering newly cleared pure chroma pockets
      for (const seed of pocketSeeds) {
        const sx = seed % width;
        const sy = (seed - sx) / width;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = sx + dx;
            const ny = sy + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const ni = (ny * width + nx) * 4;
            if (outBuf[ni + 3] === 0) continue;
            const { h, s } = rgbToHsv(outBuf[ni], outBuf[ni + 1], outBuf[ni + 2]);
            const fringeHit =
              (keyInfo.name === 'magenta' && outBuf[ni] > outBuf[ni + 1] + 24 && outBuf[ni + 2] > outBuf[ni + 1] + 16 && h >= 275 && h <= 350 && s >= 0.35) ||
              (keyInfo.name === 'green' && outBuf[ni + 1] > outBuf[ni] + 26 && outBuf[ni + 1] > outBuf[ni + 2] + 22 && h >= 90 && h <= 148 && s >= 0.44);
            if (fringeHit) {
              outBuf[ni + 3] = 0;
              removedPixels++;
            }
          }
        }
      }
    }

    // Optional: drop small disconnected floating specks/puddles or keep only the largest component
    if (minArea > 0 || largestOnly) {
      const compVis = new Uint8Array(width * height);
      const stack = [];
      const components = [];
      for (let p = 0; p < width * height; p++) {
        if (compVis[p] || outBuf[p * 4 + 3] <= 12) continue;
        const pixels = [];
        stack.length = 0;
        stack.push(p);
        compVis[p] = 1;
        while (stack.length > 0) {
          const cur = stack.pop();
          pixels.push(cur);
          const cx = cur % width;
          const cy = (cur - cx) / width;
          const neighbors = [
            cx > 0 ? cur - 1 : -1,
            cx + 1 < width ? cur + 1 : -1,
            cy > 0 ? cur - width : -1,
            cy + 1 < height ? cur + width : -1,
          ];
          for (const nb of neighbors) {
            if (nb >= 0 && !compVis[nb] && outBuf[nb * 4 + 3] > 12) {
              compVis[nb] = 1;
              stack.push(nb);
            }
          }
        }
        components.push(pixels);
      }
      if (largestOnly && components.length > 1) {
        let bestIdx = 0;
        for (let i = 1; i < components.length; i++) {
          if (components[i].length > components[bestIdx].length) bestIdx = i;
        }
        for (let i = 0; i < components.length; i++) {
          if (i === bestIdx) continue;
          for (const dead of components[i]) {
            outBuf[dead * 4 + 3] = 0;
            removedPixels++;
          }
        }
      } else if (minArea > 0) {
        for (const pixels of components) {
          if (pixels.length < minArea) {
            for (const dead of pixels) {
              outBuf[dead * 4 + 3] = 0;
              removedPixels++;
            }
          }
        }
      }
    }

    // De-fringe + soften 1px ring bordering transparency
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const a = outBuf[idx + 3];
        if (a < 20) continue;
        let tCount = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (outBuf[((y + dy) * width + (x + dx)) * 4 + 3] === 0) tCount++;
          }
        }
        if (tCount > 0) {
          const r = outBuf[idx];
          const g = outBuf[idx + 1];
          const b = outBuf[idx + 2];
          const [sr, sg, sb] = suppressSpill(r, g, b, keyInfo.name, 0.9);
          outBuf[idx] = sr;
          outBuf[idx + 1] = sg;
          outBuf[idx + 2] = sb;
          // If outer pixel still looks strongly chroma-tinted, fade it smoothly
          const { h, s } = rgbToHsv(r, g, b);
          const chromaHit =
            (keyInfo.name === 'magenta' && r > g + 22 && b > g + 14 && (h >= 270 || h <= 10) && s > 0.25) ||
            (keyInfo.name === 'green' && g > r + 24 && g > b + 20 && h >= 88 && h <= 152 && s > 0.4);
          if (chromaHit) {
            outBuf[idx + 3] = Math.round(a * Math.max(0.15, 1 - tCount * 0.16));
          }
        }
      }
    }
  } else {
    // Pass 1: Euclidean chroma removal with feather band
    for (let i = 0; i < outBuf.length; i += 4) {
      const r = outBuf[i];
      const g = outBuf[i + 1];
      const b = outBuf[i + 2];
      const a = outBuf[i + 3];
      if (a === 0) continue;
      const d = rgbDist(r, g, b, keyInfo.r, keyInfo.g, keyInfo.b);
      if (d <= tolerance) {
        outBuf[i + 3] = 0;
        removedPixels++;
      } else if (feather > 0 && d < tolerance + feather) {
        const t = (d - tolerance) / feather;
        outBuf[i + 3] = Math.round(a * t);
        const [sr, sg, sb] = suppressSpill(r, g, b, keyInfo.name, 1 - t * 0.65);
        outBuf[i] = sr;
        outBuf[i + 1] = sg;
        outBuf[i + 2] = sb;
      }
    }

    // Pass 2: Spill suppression along border pixels
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const a = outBuf[idx + 3];
        if (a < 20) continue;
        let isBorder = false;
        for (let dy = -1; dy <= 1 && !isBorder; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height || outBuf[(ny * width + nx) * 4 + 3] < 200) {
              isBorder = true;
              break;
            }
          }
        }
        if (!isBorder) continue;
        const [sr, sg, sb] = suppressSpill(outBuf[idx], outBuf[idx + 1], outBuf[idx + 2], keyInfo.name, 0.85);
        const inkDist = rgbDist(sr, sg, sb, INK_RGB.r, INK_RGB.g, INK_RGB.b);
        if (inkDist < 75 && a < 240) {
          outBuf[idx] = Math.round(sr * 0.65 + INK_RGB.r * 0.35);
          outBuf[idx + 1] = Math.round(sg * 0.65 + INK_RGB.g * 0.35);
          outBuf[idx + 2] = Math.round(sb * 0.65 + INK_RGB.b * 0.35);
        } else {
          outBuf[idx] = sr;
          outBuf[idx + 1] = sg;
          outBuf[idx + 2] = sb;
        }
      }
    }
  }

  const clippedEdges = detectEdgeClipping(outBuf, width, height);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (outBuf[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error('Seluruh piksel menjadi transparan. Periksa nilai --key atau --tolerance.');
  }

  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;

  let trimmedBuf = await sharp(outBuf, { raw: { width, height, channels: 4 } })
    .extract({ left: minX, top: minY, width: trimW, height: trimH })
    .png()
    .toBuffer();

  let targetW = reqWidth ?? trimW + margin * 2;
  let targetH = reqHeight ?? trimH + margin * 2;

  if (targetW > maxEdge || targetH > maxEdge) {
    const scale = maxEdge / Math.max(targetW, targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  const availW = Math.max(1, targetW - margin * 2);
  const availH = mode === 'bottom-anchor'
    ? Math.max(1, Math.round(targetH * anchorY) - margin)
    : Math.max(1, targetH - margin * 2);

  let spriteW = trimW;
  let spriteH = trimH;
  if (keepRatio && (spriteW > availW || spriteH > availH || (reqWidth && reqHeight && args.upscale === 'true'))) {
    const fitScale = Math.min(availW / spriteW, availH / spriteH);
    spriteW = Math.max(1, Math.round(spriteW * fitScale));
    spriteH = Math.max(1, Math.round(spriteH * fitScale));
    trimmedBuf = await sharp(trimmedBuf)
      .resize(spriteW, spriteH, { fit: 'inside' })
      .png()
      .toBuffer();
  }

  const left = Math.max(0, Math.round((targetW - spriteW) / 2));
  const top = mode === 'bottom-anchor'
    ? Math.max(0, Math.min(targetH - spriteH, Math.round(targetH * anchorY) - spriteH))
    : Math.max(0, Math.round((targetH - spriteH) / 2));

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await sharp({
    create: {
      width: targetW,
      height: targetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: trimmedBuf, left, top }])
    .webp({ quality, alphaQuality: 100 })
    .toFile(outputPath);

  const stats = fs.statSync(outputPath);
  const warnings = [];
  if (clippedEdges.length > 0) warnings.push(`Edge clipping di sisi: ${clippedEdges.join(', ')}`);

  console.log(JSON.stringify({
    status: 'ok',
    input: path.relative(process.cwd(), inputPath),
    output: path.relative(process.cwd(), outputPath),
    mode,
    flood: useFlood,
    keyDetected: keyInfo.hex,
    keyName: keyInfo.name,
    outputSize: `${targetW}x${targetH}`,
    spritePlaced: { left, top, width: spriteW, height: spriteH },
    fileSizeKB: Number((stats.size / 1024).toFixed(2)),
    removedPixels,
    warnings,
  }));
}

main().catch((err) => {
  console.error('remove_bg error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
