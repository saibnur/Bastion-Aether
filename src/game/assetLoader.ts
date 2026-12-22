import { Assets, Texture } from 'pixi.js';
import manifestJson from '../data/asset-manifest.json';
import { getBuildingTexture } from './buildingArt';
import type { BuildingType } from './types';

export type AssetCategory = 'building' | 'hero' | 'prop' | 'pet' | 'gear' | 'icon' | 'ui';
export type PaddingMode = 'center' | 'bottom-anchor';

export interface AssetVariantEntry {
  ready: boolean;
  spritePath: string;
  shadowPath?: string | null;
  anchor?: { x: number; y: number };
  scale?: number;
}

export interface AssetManifestEntry {
  id: string;
  category: AssetCategory;
  ready: boolean;
  lazy: boolean;
  spritePath: string;
  shadowPath: string | null;
  canvasPx: { width: number; height: number };
  footprint?: { w: number; h: number };
  anchor: { x: number; y: number };
  scale?: number;
  paddingMode: PaddingMode;
  fallbackPortrait?: string;
  variants?: Record<string, AssetVariantEntry>;
}

export interface AssetManifest {
  version: number;
  description: string;
  defaults: {
    tileW: number;
    tileH: number;
    outlineHex: string;
    shadowRgba: string;
    maxEdgePx: number;
  };
  entries: Record<string, AssetManifestEntry>;
}

export interface LoadedSpriteAsset {
  texture: Texture;
  shadowTexture?: Texture;
  anchorX: number;
  anchorY: number;
  scale: number;
  source: 'webp' | 'procedural';
}

export const ASSET_MANIFEST = manifestJson as AssetManifest;

const loadedTextures = new Map<string, LoadedSpriteAsset>();
const inFlightLoads = new Map<string, Promise<LoadedSpriteAsset | null>>();
const failedKeys = new Set<string>();
const assetListeners = new Set<() => void>();
let assetRevision = 0;

function notifyAssetLoaded() {
  assetRevision += 1;
  assetListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Listener errors must never break texture loading
    }
  });
}

export function getAssetRevision(): number {
  return assetRevision;
}

export function onAssetLoaded(listener: () => void): () => void {
  assetListeners.add(listener);
  return () => {
    assetListeners.delete(listener);
  };
}

function getEntry(key: string): AssetManifestEntry | undefined {
  return ASSET_MANIFEST.entries[key];
}

async function fetchTextureAsset(
  cacheKey: string,
  spritePath: string,
  shadowPath: string | null | undefined,
  anchorX: number,
  anchorY: number,
  scale = 1,
): Promise<LoadedSpriteAsset | null> {
  const cached = loadedTextures.get(cacheKey);
  if (cached) return cached;
  if (failedKeys.has(cacheKey)) return null;

  const pending = inFlightLoads.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<LoadedSpriteAsset | null> => {
    try {
      const texture = await Assets.load<Texture>(spritePath);
      let shadowTexture: Texture | undefined;
      if (shadowPath) {
        try {
          shadowTexture = await Assets.load<Texture>(shadowPath);
        } catch {
          // Optional shadow texture; primary sprite still renders cleanly
          shadowTexture = undefined;
        }
      }
      const asset: LoadedSpriteAsset = {
        texture,
        shadowTexture,
        anchorX,
        anchorY,
        scale,
        source: 'webp',
      };
      loadedTextures.set(cacheKey, asset);
      notifyAssetLoaded();
      return asset;
    } catch {
      failedKeys.add(cacheKey);
      return null;
    } finally {
      inFlightLoads.delete(cacheKey);
    }
  })();

  inFlightLoads.set(cacheKey, task);
  return task;
}

/**
 * Loads a single manifest entry (or wall bitmask variant) ONLY if `ready === true`
 * so no 404 requests are emitted while sprites are still migrating.
 */
export async function loadManifestAsset(key: string, variantKey?: string): Promise<LoadedSpriteAsset | null> {
  const entry = getEntry(key);
  if (!entry) return null;

  if (variantKey !== undefined) {
    const variant = entry.variants?.[variantKey];
    if (!variant || !variant.ready) return null;
    return fetchTextureAsset(
      `${key}@${variantKey}`,
      variant.spritePath,
      variant.shadowPath ?? entry.shadowPath,
      variant.anchor?.x ?? entry.anchor.x,
      variant.anchor?.y ?? entry.anchor.y,
      variant.scale ?? entry.scale ?? 1,
    );
  }

  if (!entry.ready) return null;
  return fetchTextureAsset(
    key,
    entry.spritePath,
    entry.shadowPath,
    entry.anchor.x,
    entry.anchor.y,
    entry.scale ?? 1,
  );
}

/**
 * Preloads all non-lazy manifest entries (and ready variants) marked `ready: true`.
 * Performs zero network requests when no entries are marked ready.
 */
export async function preloadReadyAssets(): Promise<number> {
  const tasks: Array<Promise<LoadedSpriteAsset | null>> = [];

  for (const [key, entry] of Object.entries(ASSET_MANIFEST.entries)) {
    if (entry.lazy) continue;
    if (entry.ready) {
      tasks.push(loadManifestAsset(key));
    }
    if (entry.variants) {
      for (const [vKey, variant] of Object.entries(entry.variants)) {
        if (variant.ready) {
          tasks.push(loadManifestAsset(key, vKey));
        }
      }
    }
  }

  if (tasks.length === 0) return 0;
  const results = await Promise.all(tasks);
  return results.filter(Boolean).length;
}

/**
 * On-demand loader for `lazy: true` entries (such as owned/stationed heroes).
 * Safe to invoke repeatedly; skips entries with `ready: false` and caches loaded textures.
 */
export async function ensureHeroAssetLoaded(heroId: string): Promise<LoadedSpriteAsset | null> {
  const key = `hero:${heroId}`;
  const entry = getEntry(key);
  if (!entry || !entry.ready) return null;
  return loadManifestAsset(key);
}

/**
 * Synchronous sprite lookup for hero figures stationed on pedestals.
 * Returns the cached WebP asset when ready & loaded; otherwise triggers lazy load
 * (if `ready: true`) and returns null so the engine draws the procedural hero figure.
 */
export function resolveHeroSprite(heroId: string): LoadedSpriteAsset | null {
  const key = `hero:${heroId}`;
  const entry = getEntry(key);
  if (!entry?.ready) return null;

  const cached = loadedTextures.get(key);
  if (cached) return cached;

  if (!failedKeys.has(key) && !inFlightLoads.has(key)) {
    void loadManifestAsset(key);
  }
  return null;
}

/**
 * Synchronous sprite lookup for the PixiJS building render loop.
 * - For `wall`, checks bitmask variant `0..15` first if `ready: true`.
 * - Falls back to base `ready: true` WebP entry if available.
 * - Otherwise seamlessly falls back to procedural `buildingArt.ts` per bitmask/level.
 */
export function resolveBuildingSprite(
  type: BuildingType,
  level: number,
  wallMask = 0,
): LoadedSpriteAsset {
  const key = `building:${type}`;
  const entry = getEntry(key);

  if (entry) {
    if (type === 'wall' && entry.variants) {
      const vKey = String(wallMask & 15);
      const variant = entry.variants[vKey];
      if (variant?.ready) {
        const cacheKey = `${key}@${vKey}`;
        const cachedVariant = loadedTextures.get(cacheKey);
        if (cachedVariant) return cachedVariant;
        if (!failedKeys.has(cacheKey) && !inFlightLoads.has(cacheKey)) {
          void loadManifestAsset(key, vKey);
        }
      }
    }

    if (entry.ready) {
      const cached = loadedTextures.get(key);
      if (cached) return cached;
      if (!failedKeys.has(key) && !inFlightLoads.has(key)) {
        void loadManifestAsset(key);
      }
    }
  }

  const procedural = getBuildingTexture(type, level, wallMask);
  return {
    texture: procedural.texture,
    anchorX: procedural.anchorX,
    anchorY: procedural.anchorY,
    scale: 1,
    source: 'procedural',
  };
}

/**
 * Resolves a hero portrait URL for UI modals & cards.
 * Always preserves the high-res portrait bundled in `src/assets/images/`
 * so world idle sprites never overwrite HUD/modal portraits.
 */
export function resolveHeroPortraitUrl(heroId: string, fallbackUrl: string): string {
  const entry = getEntry(`hero:${heroId}`);
  return entry?.fallbackPortrait ?? fallbackUrl;
}

/**
 * Resolves a HUD icon WebP path strictly if marked `ready: true` in manifest,
 * otherwise returns null so UI components fall back cleanly to Lucide icons.
 */
export function resolveHudIconUrl(iconId: string): string | null {
  const entry = getEntry(`icon:${iconId}`);
  if (entry?.ready) return entry.spritePath;
  return null;
}

export function getAssetManifestStats() {
  const entries = Object.values(ASSET_MANIFEST.entries);
  let readyVariants = 0;
  let totalVariants = 0;
  for (const e of entries) {
    if (e.variants) {
      const vals = Object.values(e.variants);
      totalVariants += vals.length;
      readyVariants += vals.filter((v) => v.ready).length;
    }
  }
  return {
    total: entries.length,
    ready: entries.filter((e) => e.ready).length,
    buildings: entries.filter((e) => e.category === 'building').length,
    heroes: entries.filter((e) => e.category === 'hero').length,
    totalVariants,
    readyVariants,
    loaded: loadedTextures.size,
  };
}

export function clearAssetLoaderCache() {
  loadedTextures.forEach((asset) => {
    asset.texture.destroy(false);
    asset.shadowTexture?.destroy(false);
  });
  loadedTextures.clear();
  inFlightLoads.clear();
  failedKeys.clear();
}
