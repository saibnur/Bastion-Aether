#!/usr/bin/env node
/**
 * Aether Bastion — Grid Sprite/Icon Sheet Splitter
 *
 * Usage:
 *   node scripts/assets/split_grid.mjs --in sheet.png --out public/assets/icons \
 *     --rows 3 --cols 3 [--inset 0] [--trim] [--max-size 512] \
 *     [--prefix icon] [--names coin,aether,shard,...] [--format webp|png] [--quality 90]
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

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

function printHelp() {
  console.log(`
Aether Bastion — split_grid.mjs
Memotong sheet ikon/sprite seragam (3x3, 4x4, dll.) menjadi file terpisah.

Opsi:
  --in <path>          File sheet input (png/jpg/webp) [wajib]
  --out <dir>          Folder output [wajib]
  --rows <num>         Jumlah baris (default: 3)
  --cols <num>         Jumlah kolom (default: 3)
  --inset <px>         Potong margin tiap sisi sel (default: 0)
  --trim               Auto-trim transparansi per sel
  --max-size <px>      Batas sisi maksimum per sel (default: 512)
  --prefix <str>       Prefiks nama file (default: tile)
  --names <a,b,c>      Daftar nama file terpisah koma (opsional)
  --format <webp|png>  Format ekspor (default: webp)
  --quality <1..100>   Kualitas WebP (default: 90)
  --help               Tampilkan bantuan ini
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help === 'true') {
    printHelp();
    process.exit(0);
  }
  if (!args.in || !args.out) {
    printHelp();
    console.error('Error: --in dan --out wajib diisi.');
    process.exit(1);
  }

  const inputPath = path.resolve(args.in);
  const outDir = path.resolve(args.out);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`File sheet tidak ditemukan: ${inputPath}`);
  }

  const rows = Math.max(1, Math.round(Number(args.rows ?? 3)));
  const cols = Math.max(1, Math.round(Number(args.cols ?? 3)));
  const inset = Math.max(0, Math.round(Number(args.inset ?? 0)));
  const trim = args.trim === 'true';
  const maxSize = Math.max(16, Math.min(2048, Math.round(Number(args['max-size'] ?? 512))));
  const prefix = (args.prefix || 'tile').replace(/[^a-zA-Z0-9_-]/g, '');
  const names = args.names ? args.names.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const format = args.format === 'png' ? 'png' : 'webp';
  const quality = Math.max(1, Math.min(100, Math.round(Number(args.quality ?? 90))));

  const meta = await sharp(inputPath).metadata();
  if (!meta.width || !meta.height) {
    throw new Error('Tidak dapat membaca dimensi file input.');
  }

  const cellW = Math.floor(meta.width / cols);
  const cellH = Math.floor(meta.height / rows);
  const extractW = cellW - inset * 2;
  const extractH = cellH - inset * 2;
  if (extractW <= 0 || extractH <= 0) {
    throw new Error(`Inset (${inset}px) terlalu besar untuk sel ${cellW}x${cellH}.`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const outputs = [];
  let index = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const name = names[index]
        ? names[index].replace(/[^a-zA-Z0-9_-]/g, '')
        : `${prefix}_r${r + 1}c${c + 1}`;
      const outPath = path.join(outDir, `${name}.${format}`);

      let pipeline = sharp(inputPath).ensureAlpha().extract({
        left: c * cellW + inset,
        top: r * cellH + inset,
        width: extractW,
        height: extractH,
      });

      if (trim) {
        pipeline = pipeline.trim({ threshold: 8 });
      }

      if (extractW > maxSize || extractH > maxSize) {
        pipeline = pipeline.resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true });
      }

      if (format === 'webp') {
        await pipeline.webp({ quality, alphaQuality: 100 }).toFile(outPath);
      } else {
        await pipeline.png().toFile(outPath);
      }

      const info = await sharp(outPath).metadata();
      const stat = fs.statSync(outPath);
      outputs.push({
        file: path.relative(process.cwd(), outPath),
        size: `${info.width}x${info.height}`,
        fileSizeKB: Number((stat.size / 1024).toFixed(2)),
      });
      index++;
    }
  }

  console.log(JSON.stringify({
    status: 'ok',
    input: path.relative(process.cwd(), inputPath),
    grid: `${rows}x${cols}`,
    cellSize: `${cellW}x${cellH}`,
    count: outputs.length,
    outputs,
  }, null, 2));
}

main().catch((err) => {
  console.error('split_grid error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
