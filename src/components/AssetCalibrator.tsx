import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, RotateCcw, Upload, X } from 'lucide-react';
import { ASSET_MANIFEST, type AssetManifestEntry } from '../game/assetLoader';
import { renderBuildingCanvas } from '../game/buildingArt';
import { HALF_TILE_H, HALF_TILE_W } from '../game/isoMath';
import type { BuildingType } from '../game/types';

type BackdropMode = 'grass' | 'dark' | 'checker';

interface Props {
  onClose: () => void;
}

export default function AssetCalibrator({ onClose }: Props) {
  const entries = useMemo(() => Object.entries(ASSET_MANIFEST.entries), []);
  const [selectedKey, setSelectedKey] = useState<string>(entries[0]?.[0] ?? 'building:citadel');
  const entry: AssetManifestEntry = ASSET_MANIFEST.entries[selectedKey] ?? entries[0][1];

  const [anchorX, setAnchorX] = useState(entry.anchor.x);
  const [anchorY, setAnchorY] = useState(entry.anchor.y);
  const [spriteScale, setSpriteScale] = useState(entry.scale ?? 1);
  const [readyPreview, setReadyPreview] = useState(entry.ready);
  const [zoom, setZoom] = useState(1.25);
  const [backdrop, setBackdrop] = useState<BackdropMode>('grass');
  const [showGhost, setShowGhost] = useState(true);
  const [twoWallPreview, setTwoWallPreview] = useState(false);
  const [wallMask, setWallMask] = useState(0);
  const [copied, setCopied] = useState(false);

  const [localSpriteUrl, setLocalSpriteUrl] = useState<string | null>(null);
  const [localSpriteName, setLocalSpriteName] = useState<string>('');
  const [localSpriteSize, setLocalSpriteSize] = useState<{ w: number; h: number } | null>(null);
  const [localShadowUrl, setLocalShadowUrl] = useState<string | null>(null);
  const [spriteImgEl, setSpriteImgEl] = useState<HTMLImageElement | null>(null);
  const [shadowImgEl, setShadowImgEl] = useState<HTMLImageElement | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteInputRef = useRef<HTMLInputElement | null>(null);
  const shadowInputRef = useRef<HTMLInputElement | null>(null);

  // Sync defaults when selected manifest entry changes
  useEffect(() => {
    setAnchorX(entry.anchor.x);
    setAnchorY(entry.anchor.y);
    setSpriteScale(entry.scale ?? 1);
    setReadyPreview(entry.ready);
    setCopied(false);
  }, [entry]);

  // Cleanup object URLs on unmount or replace
  useEffect(() => {
    return () => {
      if (localSpriteUrl) URL.revokeObjectURL(localSpriteUrl);
    };
  }, [localSpriteUrl]);

  useEffect(() => {
    return () => {
      if (localShadowUrl) URL.revokeObjectURL(localShadowUrl);
    };
  }, [localShadowUrl]);

  // Decode uploaded local sprite OR live manifest sprite if marked ready:true
  useEffect(() => {
    const src = localSpriteUrl ?? (entry.ready ? entry.spritePath : null);
    if (!src) {
      setSpriteImgEl(null);
      setLocalSpriteSize(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      setSpriteImgEl(img);
      setLocalSpriteSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      setSpriteImgEl(null);
      setLocalSpriteSize(null);
    };
    img.src = src;
  }, [localSpriteUrl, entry.ready, entry.spritePath]);

  // Decode uploaded shadow image
  useEffect(() => {
    if (!localShadowUrl) {
      setShadowImgEl(null);
      return;
    }
    const img = new Image();
    img.onload = () => setShadowImgEl(img);
    img.onerror = () => setShadowImgEl(null);
    img.src = localShadowUrl;
  }, [localShadowUrl]);

  // Render preview stage matching IsometricEngine coordinates:
  // North vertex (0,0) of the footprint diamond aligns directly with sprite (anchorX, anchorY).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewW = canvas.clientWidth || 720;
    const viewH = canvas.clientHeight || 560;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Draw backdrop
    if (backdrop === 'grass') {
      ctx.fillStyle = '#6FA832';
      ctx.fillRect(0, 0, viewW, viewH);
    } else if (backdrop === 'dark') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, viewW, viewH);
    } else {
      const sz = 16;
      for (let y = 0; y < viewH; y += sz) {
        for (let x = 0; x < viewW; x += sz) {
          ctx.fillStyle = ((x / sz + y / sz) & 1) === 0 ? '#334155' : '#1e293b';
          ctx.fillRect(x, y, sz, sz);
        }
      }
    }

    const fw = entry.footprint?.w ?? 1;
    const fh = entry.footprint?.h ?? 1;
    const iso = (gx: number, gy: number): [number, number] => [
      (gx - gy) * HALF_TILE_W,
      (gx + gy) * HALF_TILE_H,
    ];

    // Place diamond center near middle-lower viewport so tall spires have headroom
    const diamondCenterOffsetY = ((fw + fh) * HALF_TILE_H) / 2;
    const originX = viewW / 2;
    const originY = viewH * 0.60 - diamondCenterOffsetY * zoom;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(zoom, zoom);

    // 2. Shadow layer (beneath sprite)
    if (shadowImgEl) {
      const sw = shadowImgEl.naturalWidth * spriteScale;
      const sh = shadowImgEl.naturalHeight * spriteScale;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(shadowImgEl, -sw * anchorX, -sh * anchorY, sw, sh);
      ctx.globalAlpha = 1;
    }

    // Helper to draw a neon isometric diamond tile at grid offset (ox, oy)
    const drawTileDiamond = (ox: number, oy: number, w: number, h: number) => {
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
      ctx.lineWidth = 1.2 / zoom;
      for (let gx = 0; gx < w; gx++) {
        for (let gy = 0; gy < h; gy++) {
          const n = iso(ox + gx, oy + gy);
          const e = iso(ox + gx + 1, oy + gy);
          const s = iso(ox + gx + 1, oy + gy + 1);
          const wpt = iso(ox + gx, oy + gy + 1);
          ctx.beginPath();
          ctx.moveTo(n[0], n[1]);
          ctx.lineTo(e[0], e[1]);
          ctx.lineTo(s[0], s[1]);
          ctx.lineTo(wpt[0], wpt[1]);
          ctx.closePath();
          ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
          ctx.fill();
          ctx.stroke();
        }
      }
      const pN = iso(ox, oy);
      const pE = iso(ox + w, oy);
      const pS = iso(ox + w, oy + h);
      const pW = iso(ox, oy + h);
      ctx.beginPath();
      ctx.moveTo(pN[0], pN[1]);
      ctx.lineTo(pE[0], pE[1]);
      ctx.lineTo(pS[0], pS[1]);
      ctx.lineTo(pW[0], pW[1]);
      ctx.closePath();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.6 / zoom;
      ctx.stroke();
    };

    // 3. Draw neon-green isometric diamond grid (+ optional adjacent 2nd wall tile)
    drawTileDiamond(0, 0, fw, fh);
    const drawTwoWalls = entry.id === 'wall' && twoWallPreview;
    if (drawTwoWalls) {
      drawTileDiamond(1, 0, 1, 1);
    }

    // 4. Optional procedural reference ghost for buildings
    if (entry.category === 'building' && showGhost) {
      const { canvas: procCanvas, spec } = renderBuildingCanvas(entry.id as BuildingType, 1, wallMask);
      ctx.save();
      ctx.globalAlpha = spriteImgEl ? 0.35 : 1;
      ctx.drawImage(procCanvas, -spec.cx, -spec.cy, spec.w, spec.h);
      ctx.restore();
    }

    // 5. Draw sprite using live anchor.x / anchor.y & scale
    if (spriteImgEl) {
      const sw = spriteImgEl.naturalWidth * spriteScale;
      const sh = spriteImgEl.naturalHeight * spriteScale;
      const drawX = -sw * anchorX;
      const drawY = -sh * anchorY;
      ctx.drawImage(spriteImgEl, drawX, drawY, sw, sh);

      if (drawTwoWalls) {
        const adj = iso(1, 0);
        ctx.drawImage(spriteImgEl, adj[0] + drawX, adj[1] + drawY, sw, sh);
      }

      // Dashed bounding box around primary sprite
      ctx.save();
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 1.4 / zoom;
      ctx.strokeRect(drawX, drawY, sw, sh);
      ctx.restore();
    }

    // 6. Origin crosshair pinned at North diamond vertex (0,0)
    const cross = 10 / zoom;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.moveTo(-cross, 0);
    ctx.lineTo(cross, 0);
    ctx.moveTo(0, -cross);
    ctx.lineTo(0, cross);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5 / zoom, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Legend overlay
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(12, 12, 340, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 12px monospace';
    ctx.fillText(`Origin (0,0) = anchor (${anchorX.toFixed(3)}, ${anchorY.toFixed(3)}) · scale ${spriteScale.toFixed(2)}×`, 20, 29);
  }, [entry, anchorX, anchorY, spriteScale, zoom, backdrop, showGhost, twoWallPreview, wallMask, spriteImgEl, shadowImgEl]);

  const jsonSnippet = useMemo(() => {
    const out: Record<string, unknown> = {
      [selectedKey]: {
        ...entry,
        ready: readyPreview,
        anchor: {
          x: Number(anchorX.toFixed(4)),
          y: Number(anchorY.toFixed(4)),
        },
        scale: Number(spriteScale.toFixed(3)),
      },
    };
    return JSON.stringify(out, null, 2);
  }, [selectedKey, entry, readyPreview, anchorX, anchorY, spriteScale]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSpriteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localSpriteUrl) URL.revokeObjectURL(localSpriteUrl);
    setLocalSpriteUrl(URL.createObjectURL(file));
    setLocalSpriteName(file.name);
    e.target.value = '';
  };

  const handleShadowFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localShadowUrl) URL.revokeObjectURL(localShadowUrl);
    setLocalShadowUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const resetToManifest = () => {
    setAnchorX(entry.anchor.x);
    setAnchorY(entry.anchor.y);
    setSpriteScale(entry.scale ?? 1);
    setReadyPreview(entry.ready);
  };

  const sizeMismatch =
    localSpriteSize &&
    (localSpriteSize.w !== entry.canvasPx.width || localSpriteSize.h !== entry.canvasPx.height);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100 md:flex-row">
      {/* Left Interactive Isometric Preview */}
      <div className="relative flex min-h-[380px] flex-1 flex-col border-b border-slate-800 md:border-r md:border-b-0">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
          <div>
            <h1 className="text-sm font-bold tracking-wide text-emerald-400">
              Asset Calibrator <span className="ml-1.5 text-[11px] font-medium text-amber-300">DEV ONLY</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              True Dimetric 2:1 (128×64) · Footprint {entry.footprint ? `${entry.footprint.w}×${entry.footprint.h}` : '1×1 (Hero)'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(['grass', 'dark', 'checker'] as BackdropMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setBackdrop(m)}
                className={`rounded px-2 py-1 text-[11px] font-semibold capitalize ${
                  backdrop === m
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {m === 'grass' ? 'Rumput' : m === 'dark' ? 'Gelap' : 'Alpha'}
              </button>
            ))}
            <button
              onClick={onClose}
              className="ml-2 inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" /> Tutup
            </button>
          </div>
        </header>

        <div className="relative flex-1 overflow-hidden">
          <canvas ref={canvasRef} className="h-full w-full block" />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
          <label className="flex items-center gap-2 text-slate-300">
            Zoom
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-28 accent-emerald-400"
            />
            <span className="w-10 font-mono text-emerald-300">{zoom.toFixed(2)}×</span>
          </label>
          {entry.category === 'building' && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowGhost((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded bg-slate-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-slate-700"
              >
                {showGhost ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5" />}
                Ghost Prosedural
              </button>
              {entry.id === 'wall' && (
                <>
                  <button
                    onClick={() => setTwoWallPreview((v) => !v)}
                    className={`rounded px-2.5 py-1 font-semibold ${
                      twoWallPreview
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    2 Tembok Berdampingan
                  </button>
                  <label className="flex items-center gap-1.5 text-slate-300">
                    Bitmask
                    <select
                      value={wallMask}
                      onChange={(e) => setWallMask(Number(e.target.value))}
                      className="rounded bg-slate-800 px-1.5 py-1 font-mono text-slate-100"
                    >
                      {Array.from({ length: 16 }, (_, i) => (
                        <option key={i} value={i}>
                          {i} (0b{i.toString(2).padStart(4, '0')})
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
          )}
        </footer>
      </div>

      {/* Right Calibration Inspector */}
      <aside className="flex w-full flex-col gap-4 overflow-y-auto bg-slate-900 p-4 md:w-96">
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Pilih Entri Manifest
          </label>
          <select
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          >
            {entries.map(([key, item]) => (
              <option key={key} value={key}>
                {key} ({item.footprint ? `${item.footprint.w}×${item.footprint.h}` : 'hero'}) {item.ready ? '[ready]' : ''}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-400">
            Target kanvas: <span className="font-mono text-slate-200">{entry.canvasPx.width}×{entry.canvasPx.height}px</span> ·{' '}
            {entry.paddingMode}
          </p>
        </div>

        <div className="space-y-2 rounded border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Uji Sprite Lokal (.webp / .png)
          </div>
          <input ref={spriteInputRef} type="file" accept=".webp,.png,.jpg,.jpeg" onChange={handleSpriteFile} className="hidden" />
          <input ref={shadowInputRef} type="file" accept=".webp,.png" onChange={handleShadowFile} className="hidden" />
          <div className="flex gap-2">
            <button
              onClick={() => spriteInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Upload className="h-3.5 w-3.5" /> Muat Sprite
            </button>
            <button
              onClick={() => shadowInputRef.current?.click()}
              className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              + Shadow
            </button>
          </div>
          {localSpriteName && (
            <p className="truncate text-[11px] text-emerald-300">
              File: {localSpriteName} {localSpriteSize ? `(${localSpriteSize.w}×${localSpriteSize.h}px)` : ''}
            </p>
          )}
          {sizeMismatch && (
            <p className="text-[11px] text-amber-300">
              Dimensi lokal berbeda dari manifest ({entry.canvasPx.width}×{entry.canvasPx.height}px).
            </p>
          )}
        </div>

        <div className="space-y-3 rounded border border-slate-800 bg-slate-950/60 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Kalibrasi Anchor</span>
            <button
              onClick={resetToManifest}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span>anchor.x</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.001}
                value={anchorX}
                onChange={(e) => setAnchorX(Math.max(0, Math.min(1, Number(e.target.value) || 0)))}
                className="w-20 rounded bg-slate-900 px-2 py-0.5 text-right font-mono text-emerald-300"
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={anchorX}
              onChange={(e) => setAnchorX(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span>anchor.y</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.001}
                value={anchorY}
                onChange={(e) => setAnchorY(Math.max(0, Math.min(1, Number(e.target.value) || 0)))}
                className="w-20 rounded bg-slate-900 px-2 py-0.5 text-right font-mono text-emerald-300"
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={anchorY}
              onChange={(e) => setAnchorY(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span>scale</span>
              <input
                type="number"
                min={0.25}
                max={2.5}
                step={0.01}
                value={spriteScale}
                onChange={(e) => setSpriteScale(Math.max(0.25, Math.min(2.5, Number(e.target.value) || 1)))}
                className="w-20 rounded bg-slate-900 px-2 py-0.5 text-right font-mono text-emerald-300"
              />
            </div>
            <input
              type="range"
              min={0.25}
              max={2.5}
              step={0.01}
              value={spriteScale}
              onChange={(e) => setSpriteScale(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={readyPreview}
              onChange={(e) => setReadyPreview(e.target.checked)}
              className="accent-emerald-400"
            />
            Set <code className="font-mono text-emerald-300">ready: true</code> di JSON snippet
          </label>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">JSON Snippet</span>
            <button
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 rounded bg-amber-400 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Tersalin!' : 'Copy JSON Snippet'}
            </button>
          </div>
          <pre className="max-h-56 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
            {jsonSnippet}
          </pre>
        </div>
      </aside>
    </div>
  );
}
