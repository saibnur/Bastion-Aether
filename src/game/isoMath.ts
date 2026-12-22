import { TILE_H, TILE_W } from './catalog';

export const HALF_TILE_W = TILE_W / 2;
export const HALF_TILE_H = TILE_H / 2;

/**
 * Canonical True Dimetric 2:1 projection (elevation ~26.565 deg)
 * Matches AGENTS.md global rules exactly.
 */
export function gridToScreen(gridX: number, gridY: number): { x: number; y: number } {
  return {
    x: (gridX - gridY) * HALF_TILE_W,
    y: (gridX + gridY) * HALF_TILE_H,
  };
}

export function screenToGrid(screenX: number, screenY: number): { x: number; y: number } {
  return {
    x: (screenX / HALF_TILE_W + screenY / HALF_TILE_H) / 2,
    y: (screenY / HALF_TILE_H - screenX / HALF_TILE_W) / 2,
  };
}

export function formatCompact(num: number): string {
  const n = Math.floor(num);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 100_000) return `${Math.round(n / 1_000)}K`;
  return n.toLocaleString('id-ID');
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}
