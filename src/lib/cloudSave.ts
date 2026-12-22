import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { BuildingInstance, HeroInstance, LeaderboardEntry } from '../game/types';

export interface BaseSavePayload {
  displayName: string;
  gold: number;
  aether: number;
  astralShards: number;
  buildersTotal: number;
  shieldEndsAtMs: number;
  lastCollectedAtMs: number;
  dailyRelicReadyAtMs: number;
  waveRecord: number;
  valor: number;
  citadelLevel: number;
  guildName: string;
  buildings: BuildingInstance[];
  heroes: HeroInstance[];
  inventory: Record<string, number>;
  claimedQuests: string[];
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function safeString(val: string, maxLen: number, fallback: string): string {
  const trimmed = (val ?? '').trim();
  const clean = trimmed.length > 0 ? trimmed : fallback;
  return clean.slice(0, maxLen);
}

function sanitizeBuildings(buildings: BuildingInstance[]) {
  return buildings.slice(0, 220).map((b) => ({
    id: b.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'b_item',
    type: b.type,
    gridX: clampInt(b.gridX, 0, 39),
    gridY: clampInt(b.gridY, 0, 39),
    level: clampInt(b.level, 1, 20),
    upgradeEndsAtMs: clampInt(b.upgradeEndsAtMs, 0, 4102444800000),
    assignedHeroId: b.assignedHeroId ?? null,
    pendingAmount: clampInt(b.pendingAmount ?? 0, 0, 50000000),
  }));
}

function sanitizeHeroes(heroes: HeroInstance[]) {
  return heroes.slice(0, 40).map((h) => ({
    id: h.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'h_item',
    templateId: h.templateId,
    level: clampInt(h.level, 1, 200),
    xp: clampInt(h.xp, 0, 10000000),
    stars: clampInt(h.stars, 1, 10),
  }));
}

function sanitizeInventory(inv: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  const keys = Object.keys(inv).slice(0, 20);
  for (const k of keys) {
    out[k.slice(0, 40)] = clampInt(inv[k], 0, 99999);
  }
  return out;
}

export async function loadCloudBase(uid: string): Promise<BaseSavePayload | null> {
  const basePath = `bases/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'bases', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const rawBuildings = Array.isArray(d.buildings) ? (d.buildings as BuildingInstance[]) : [];
    const buildings = sanitizeBuildings(rawBuildings);
    const rawHeroes = Array.isArray(d.heroes) ? (d.heroes as HeroInstance[]) : [];
    const heroes = sanitizeHeroes(rawHeroes);
    const citadel = buildings.find((b) => b.type === 'citadel');
    return {
      displayName: typeof d.displayName === 'string' ? d.displayName : 'Komandan',
      gold: typeof d.gold === 'number' ? clampInt(d.gold, 0, 200000000) : 65000,
      aether: typeof d.aether === 'number' ? clampInt(d.aether, 0, 200000000) : 55000,
      astralShards: typeof d.astralShards === 'number' ? clampInt(d.astralShards, 0, 10000000) : 420,
      buildersTotal: typeof d.buildersTotal === 'number' ? clampInt(d.buildersTotal, 1, 5) : 2,
      shieldEndsAtMs: typeof d.shieldEndsAtMs === 'number' ? clampInt(d.shieldEndsAtMs, 0, 4102444800000) : Date.now() + 6 * 3600_000,
      lastCollectedAtMs: typeof d.lastCollectedAtMs === 'number' ? clampInt(d.lastCollectedAtMs, 0, 4102444800000) : Date.now(),
      dailyRelicReadyAtMs: typeof d.dailyRelicReadyAtMs === 'number' ? clampInt(d.dailyRelicReadyAtMs, 0, 4102444800000) : Date.now(),
      waveRecord: typeof d.waveRecord === 'number' ? clampInt(d.waveRecord, 0, 500) : 0,
      valor: typeof d.valor === 'number' ? clampInt(d.valor, 0, 50000000) : 0,
      citadelLevel: citadel?.level ?? 1,
      guildName: typeof d.guildName === 'string' ? d.guildName : '',
      buildings,
      heroes,
      inventory: d.inventory && typeof d.inventory === 'object' ? sanitizeInventory(d.inventory as Record<string, number>) : {},
      claimedQuests: Array.isArray(d.claimedQuests) ? (d.claimedQuests as string[]) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, basePath);
  }
}

let saveInFlight: Promise<void> = Promise.resolve();

export function saveCloudBase(uid: string, payload: BaseSavePayload): Promise<void> {
  const run = () => performSaveCloudBase(uid, payload);
  saveInFlight = saveInFlight.then(run, run);
  return saveInFlight;
}

async function performSaveCloudBase(uid: string, payload: BaseSavePayload): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }

  const displayName = safeString(payload.displayName, 40, 'Komandan');
  const guildName = (payload.guildName ?? '').trim().slice(0, 36);
  const safeBaseFields = {
    displayName,
    gold: clampInt(payload.gold, 0, 200000000),
    aether: clampInt(payload.aether, 0, 200000000),
    astralShards: clampInt(payload.astralShards, 0, 10000000),
    buildersTotal: clampInt(payload.buildersTotal, 1, 5),
    shieldEndsAtMs: clampInt(payload.shieldEndsAtMs, 0, 4102444800000),
    lastCollectedAtMs: clampInt(payload.lastCollectedAtMs, 0, 4102444800000),
    dailyRelicReadyAtMs: clampInt(payload.dailyRelicReadyAtMs, 0, 4102444800000),
    waveRecord: clampInt(payload.waveRecord, 0, 500),
    valor: clampInt(payload.valor, 0, 50000000),
    guildName,
    buildings: sanitizeBuildings(payload.buildings),
    heroes: sanitizeHeroes(payload.heroes),
    inventory: sanitizeInventory(payload.inventory),
    claimedQuests: payload.claimedQuests.slice(0, 60).map((q) => q.slice(0, 60)),
  };

  const baseRef = doc(db, 'bases', uid);
  const basePath = `bases/${uid}`;
  let baseExists = false;
  try {
    const existing = await getDoc(baseRef);
    baseExists = existing.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, basePath);
  }

  if (!baseExists) {
    try {
      await setDoc(baseRef, {
        ownerId: uid,
        ...safeBaseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, basePath);
    }
  } else {
    try {
      await updateDoc(baseRef, {
        ...safeBaseFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, basePath);
    }
  }

  // Sync non-PII public leaderboard profile
  const profileRef = doc(db, 'players', uid);
  const profilePath = `players/${uid}`;
  const profileFields = {
    displayName,
    avatarId: 'commander_default',
    valor: safeBaseFields.valor,
    citadelLevel: clampInt(payload.citadelLevel, 1, 20),
    waveRecord: safeBaseFields.waveRecord,
    guildName,
    isPublic: true,
  };

  let profileExists = false;
  try {
    const existingProfile = await getDoc(profileRef);
    profileExists = existingProfile.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!profileExists) {
    try {
      await setDoc(profileRef, {
        ownerId: uid,
        ...profileFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, profilePath);
    }
  } else {
    try {
      await updateDoc(profileRef, {
        ...profileFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }
  }
}

export async function fetchValorLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  const listPath = 'players';
  try {
    const q = query(collection(db, listPath), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    const entries: LeaderboardEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      entries.push({
        ownerId: typeof d.ownerId === 'string' ? d.ownerId : docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Komandan',
        avatarId: typeof d.avatarId === 'string' ? d.avatarId : 'commander_default',
        valor: typeof d.valor === 'number' ? d.valor : 0,
        citadelLevel: typeof d.citadelLevel === 'number' ? d.citadelLevel : 1,
        waveRecord: typeof d.waveRecord === 'number' ? d.waveRecord : 0,
        guildName: typeof d.guildName === 'string' ? d.guildName : '',
      });
    });
    entries.sort((a, b) => b.valor - a.valor);
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listPath);
  }
}
