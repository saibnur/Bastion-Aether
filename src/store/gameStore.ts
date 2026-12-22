import { create } from 'zustand';
import {
  BUILDINGS_DATA,
  computeStorageCaps,
  computeTotalValor,
  createStarterBuildings,
  createStarterHeroes,
  getBubbleCap,
  getBuildCost,
  getHeroStats,
  getProductionPerMin,
  getUpgradeCost,
  getUpgradeDurationMs,
  GRID_SIZE,
  HERO_MAP,
  QUESTS_DATA,
  rollSummonHero,
  SHOP_DATA,
  WAVES_DATA,
} from '../game/catalog';
import type {
  ActiveModal,
  BattlePhase,
  BattleSummary,
  BuildingInstance,
  BuildingType,
  HeroInstance,
  HeroTemplate,
  LeaderboardEntry,
  PlayerProgressStats,
  ToastMessage,
} from '../game/types';
import { soundEngine } from '../game/sound';
import { loadCloudBase, saveCloudBase, type BaseSavePayload } from '../lib/cloudSave';

interface GameState {
  // Account & Cloud sync
  authMode: 'gate' | 'guest' | 'cloud';
  userId: string | null;
  displayName: string;
  guildName: string;
  cloudSyncStatus: 'idle' | 'saving' | 'saved' | 'error';
  cloudError: string | null;
  hasSeenIntro: boolean;

  // Resources & Epoch timers
  gold: number;
  aether: number;
  astralShards: number;
  buildersTotal: number;
  shieldEndsAtMs: number;
  lastCollectedAtMs: number;
  dailyRelicReadyAtMs: number;

  // Entities
  buildings: BuildingInstance[];
  heroes: HeroInstance[];
  inventory: Record<string, number>;
  claimedQuests: string[];
  waveRecord: number;
  valor: number;
  stats: PlayerProgressStats;

  // UI & Interaction state
  activeModal: ActiveModal;
  selectedBuildingId: string | null;
  placementType: BuildingType | null;
  movingBuildingId: string | null;
  lastSummonedHero: { template: HeroTemplate; isDuplicate: boolean; shardsRefunded: number } | null;
  toasts: ToastMessage[];
  muted: boolean;
  cameraZoomCmd: { delta: number; seq: number };
  cameraCenterCmd: { seq: number };

  // Battle state
  selectedWave: number;
  battlePhase: BattlePhase;
  battleEnemiesRemaining: number;
  battleEnemiesTotal: number;
  battleCitadelHp: number;
  battleCitadelMaxHp: number;
  battleSummary: BattleSummary | null;
  battleStartCmd: { wave: number; seq: number };

  // Leaderboard
  leaderboard: LeaderboardEntry[];

  // Actions
  enterGuestMode: () => void;
  setAuthenticatedUser: (uid: string, name: string) => Promise<void>;
  clearAuthToGuest: () => void;
  setActiveModal: (modal: ActiveModal) => void;
  selectBuilding: (id: string | null) => void;
  startPlacement: (type: BuildingType | null) => void;
  startMovingBuilding: (id: string | null) => void;
  toggleMute: () => void;
  zoomCamera: (delta: number) => void;
  centerCamera: () => void;
  setDisplayName: (name: string) => void;
  setGuildName: (name: string) => void;
  setLeaderboard: (entries: LeaderboardEntry[]) => void;

  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Game Loop Actions
  canOccupy: (gridX: number, gridY: number, w: number, h: number, ignoreId?: string | null) => boolean;
  placeBuildingAt: (type: BuildingType, gridX: number, gridY: number) => boolean;
  moveBuildingTo: (id: string, gridX: number, gridY: number) => boolean;
  upgradeSelectedBuilding: (id: string) => boolean;
  speedupBuilding: (id: string, useFreeIfShort?: boolean) => boolean;
  removeBuilding: (id: string) => boolean;
  collectBuildingBubble: (id: string) => number;
  collectDailyRelic: () => boolean;
  tickEpochTimers: () => void;

  // Hero & Altar Actions
  summonHero: () => boolean;
  clearLastSummonedHero: () => void;
  upgradeHero: (heroId: string) => boolean;
  assignHeroToPedestal: (pedestalId: string, heroId: string | null) => void;

  // Shop & Quests
  buyShopItem: (itemId: string) => boolean;
  claimQuest: (questId: string) => boolean;

  // Battle Actions
  setSelectedWave: (wave: number) => void;
  launchWaveBattle: (wave: number) => void;
  updateBattleHud: (enemiesRem: number, enemiesTot: number, citadelHp: number, citadelMaxHp: number) => void;
  finishWaveBattle: (summary: BattleSummary) => void;
  exitBattleToBase: () => void;

  // Sync
  flushCloudSave: () => Promise<void>;
}

const starterBuildings = createStarterBuildings();
const starterHeroes = createStarterHeroes();
const initialNow = Date.now();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleCloudSave(getState: () => GameState) {
  const st = getState();
  if (st.authMode !== 'cloud' || !st.userId) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    getState().flushCloudSave().catch(() => {});
  }, 1500);
}

function toSafeInt(val: number, fallback = 0): number {
  return Number.isFinite(val) ? Math.floor(val) : fallback;
}

export function buildSavePayload(st: GameState): BaseSavePayload {
  const citadel = st.buildings.find((b) => b.type === 'citadel');
  const safeInventory: Record<string, number> = {};
  for (const [k, v] of Object.entries(st.inventory)) {
    safeInventory[k] = Math.max(0, toSafeInt(v, 0));
  }
  return {
    displayName: st.displayName,
    gold: Math.max(0, toSafeInt(st.gold, 0)),
    aether: Math.max(0, toSafeInt(st.aether, 0)),
    astralShards: Math.max(0, toSafeInt(st.astralShards, 0)),
    buildersTotal: Math.max(1, toSafeInt(st.buildersTotal, 2)),
    shieldEndsAtMs: Math.max(0, Math.round(Number.isFinite(st.shieldEndsAtMs) ? st.shieldEndsAtMs : 0)),
    lastCollectedAtMs: Math.max(0, Math.round(Number.isFinite(st.lastCollectedAtMs) ? st.lastCollectedAtMs : 0)),
    dailyRelicReadyAtMs: Math.max(0, Math.round(Number.isFinite(st.dailyRelicReadyAtMs) ? st.dailyRelicReadyAtMs : 0)),
    waveRecord: Math.max(0, toSafeInt(st.waveRecord, 0)),
    valor: Math.max(0, toSafeInt(st.valor, 0)),
    citadelLevel: Math.max(1, toSafeInt(citadel?.level ?? 1, 1)),
    guildName: st.guildName,
    buildings: st.buildings.map((b) => ({
      ...b,
      gridX: Math.max(0, toSafeInt(b.gridX, 0)),
      gridY: Math.max(0, toSafeInt(b.gridY, 0)),
      level: Math.max(1, toSafeInt(b.level, 1)),
      upgradeEndsAtMs: Math.max(0, Math.round(Number.isFinite(b.upgradeEndsAtMs) ? b.upgradeEndsAtMs : 0)),
      pendingAmount: Math.max(0, toSafeInt(b.pendingAmount ?? 0, 0)),
    })),
    heroes: st.heroes.map((h) => ({
      ...h,
      level: Math.max(1, toSafeInt(h.level, 1)),
      xp: Math.max(0, toSafeInt(h.xp, 0)),
      stars: Math.max(1, toSafeInt(h.stars, 1)),
    })),
    inventory: safeInventory,
    claimedQuests: st.claimedQuests,
  };
}

function buildPayload(st: GameState): BaseSavePayload {
  return buildSavePayload(st);
}

function applyOfflineProgress(
  buildings: BuildingInstance[],
  lastCollectedAtMs: number,
  now: number,
): { buildings: BuildingInstance[]; finishedCount: number } {
  const elapsedMin = Math.max(0, Math.min(720, (now - lastCollectedAtMs) / 60000));
  let finishedCount = 0;
  const updated = buildings.map((b) => {
    let level = b.level;
    let upgradeEndsAtMs = b.upgradeEndsAtMs;
    if (upgradeEndsAtMs > 0 && now >= upgradeEndsAtMs) {
      const def = BUILDINGS_DATA[b.type];
      level = Math.min(def.maxLevel, level + 1);
      upgradeEndsAtMs = 0;
      finishedCount += 1;
    }
    const def = BUILDINGS_DATA[b.type];
    let pendingAmount = b.pendingAmount ?? 0;
    if (def.productionResource && elapsedMin > 0.05 && upgradeEndsAtMs === 0) {
      const rate = getProductionPerMin(def, level);
      const cap = getBubbleCap(def, level);
      pendingAmount = Math.min(cap, Math.round(pendingAmount + rate * elapsedMin));
    }
    return { ...b, level, upgradeEndsAtMs, pendingAmount };
  });
  return { buildings: updated, finishedCount };
}

export const useGameStore = create<GameState>((set, get) => ({
  authMode: 'gate',
  userId: null,
  displayName: 'Komandan',
  guildName: 'Ordo Surya',
  cloudSyncStatus: 'idle',
  cloudError: null,
  hasSeenIntro: false,

  gold: 88000,
  aether: 72000,
  astralShards: 480,
  buildersTotal: 2,
  shieldEndsAtMs: initialNow + 6 * 3600_000 + 47 * 60_000,
  lastCollectedAtMs: initialNow,
  dailyRelicReadyAtMs: initialNow,

  buildings: starterBuildings,
  heroes: starterHeroes,
  inventory: { speedup_1m: 3 },
  claimedQuests: [],
  waveRecord: 0,
  valor: computeTotalValor(starterBuildings, starterHeroes, 0),
  stats: {
    goldCollected: 0,
    upgradesStarted: 0,
    heroSummons: 0,
  },

  activeModal: null,
  selectedBuildingId: null,
  placementType: null,
  movingBuildingId: null,
  lastSummonedHero: null,
  toasts: [],
  muted: false,
  cameraZoomCmd: { delta: 0, seq: 0 },
  cameraCenterCmd: { seq: 0 },

  selectedWave: 1,
  battlePhase: 'idle',
  battleEnemiesRemaining: 0,
  battleEnemiesTotal: 0,
  battleCitadelHp: 2200,
  battleCitadelMaxHp: 2200,
  battleSummary: null,
  battleStartCmd: { wave: 1, seq: 0 },

  leaderboard: [],

  enterGuestMode: () => {
    soundEngine.playClick();
    set({ authMode: 'guest', hasSeenIntro: true, cloudError: null });
    get().pushToast('Mode lokal aktif. Masuk Google kapan saja untuk Cloud Save.', 'info');
  },

  setAuthenticatedUser: async (uid, name) => {
    const current = get();
    if (current.userId === uid && current.authMode === 'cloud') {
      return;
    }
    const cleanName = (name || 'Komandan').trim().slice(0, 40) || 'Komandan';
    set({
      authMode: 'cloud',
      userId: uid,
      displayName: cleanName,
      hasSeenIntro: true,
      cloudSyncStatus: 'saving',
      cloudError: null,
    });
    try {
      const remote = await loadCloudBase(uid);
      const now = Date.now();
      if (remote && remote.buildings.length > 0) {
        const { buildings, finishedCount } = applyOfflineProgress(
          remote.buildings,
          remote.lastCollectedAtMs,
          now,
        );
        const valor = computeTotalValor(buildings, remote.heroes, remote.waveRecord);
        set({
          displayName: remote.displayName,
          guildName: remote.guildName,
          gold: remote.gold,
          aether: remote.aether,
          astralShards: remote.astralShards,
          buildersTotal: remote.buildersTotal,
          shieldEndsAtMs: remote.shieldEndsAtMs,
          lastCollectedAtMs: now,
          dailyRelicReadyAtMs: remote.dailyRelicReadyAtMs,
          waveRecord: remote.waveRecord,
          buildings,
          heroes: remote.heroes,
          inventory: remote.inventory,
          claimedQuests: remote.claimedQuests,
          valor,
          cloudSyncStatus: 'saved',
        });
        get().pushToast(
          finishedCount > 0
            ? `Cloud dimuat! ${finishedCount} upgrade selesai saat offline.`
            : 'Markas dimuat dari Cloud Save.',
          'success',
        );
      } else {
        // First time Google login: persist current starter base
        await get().flushCloudSave();
        get().pushToast('Markas baru berhasil disimpan ke Cloud!', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat Cloud Save';
      set({ cloudSyncStatus: 'error', cloudError: msg });
      get().pushToast('Gagal sinkron Cloud. Data tetap aktif di sesi ini.', 'error');
    }
  },

  clearAuthToGuest: () => {
    set({ authMode: 'guest', userId: null, cloudSyncStatus: 'idle', cloudError: null });
    get().pushToast('Keluar dari akun Google.', 'info');
  },

  setActiveModal: (modal) => {
    soundEngine.playClick();
    set({
      activeModal: modal,
      placementType: null,
      movingBuildingId: null,
      ...(modal ? { selectedBuildingId: null } : {}),
    });
  },

  selectBuilding: (id) => {
    if (id) soundEngine.playClick();
    set({ selectedBuildingId: id });
  },

  startPlacement: (type) => {
    soundEngine.playClick();
    set({
      placementType: type,
      movingBuildingId: null,
      selectedBuildingId: null,
      activeModal: null,
    });
    if (type) {
      const def = BUILDINGS_DATA[type];
      get().pushToast(`Ketuk petak hijau untuk menempatkan ${def.name}.`, 'info');
    }
  },

  startMovingBuilding: (id) => {
    soundEngine.playClick();
    set({
      movingBuildingId: id,
      placementType: null,
      activeModal: null,
    });
    if (id) {
      get().pushToast('Ketuk petak baru untuk memindahkan bangunan.', 'info');
    }
  },

  toggleMute: () => {
    const next = !get().muted;
    soundEngine.muted = next;
    set({ muted: next });
  },

  zoomCamera: (delta) => {
    set((st) => ({ cameraZoomCmd: { delta, seq: st.cameraZoomCmd.seq + 1 } }));
  },

  centerCamera: () => {
    soundEngine.playClick();
    set((st) => ({ cameraCenterCmd: { seq: st.cameraCenterCmd.seq + 1 } }));
  },

  setDisplayName: (name) => {
    const clean = name.trim().slice(0, 40) || 'Komandan';
    set({ displayName: clean });
    scheduleCloudSave(get);
  },

  setGuildName: (name) => {
    const clean = name.trim().slice(0, 36);
    set({ guildName: clean });
    scheduleCloudSave(get);
  },

  setLeaderboard: (entries) => set({ leaderboard: entries }),

  pushToast: (text, tone = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((st) => ({ toasts: [...st.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 3200);
  },

  dismissToast: (id) => {
    set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) }));
  },

  canOccupy: (gridX, gridY, w, h, ignoreId = null) => {
    if (gridX < 2 || gridY < 2 || gridX + w > GRID_SIZE - 2 || gridY + h > GRID_SIZE - 2) {
      return false;
    }
    const buildings = get().buildings;
    for (const b of buildings) {
      if (ignoreId && b.id === ignoreId) continue;
      const def = BUILDINGS_DATA[b.type];
      if (!def) continue;
      const overlapX = gridX < b.gridX + def.footprintW && gridX + w > b.gridX;
      const overlapY = gridY < b.gridY + def.footprintH && gridY + h > b.gridY;
      if (overlapX && overlapY) return false;
    }
    return true;
  },

  placeBuildingAt: (type, gridX, gridY) => {
    const st = get();
    const def = BUILDINGS_DATA[type];
    if (!def) return false;
    const count = st.buildings.filter((b) => b.type === type).length;
    if (count >= def.maxCount) {
      soundEngine.playError();
      st.pushToast(`Batas maksimum ${def.name} (${def.maxCount}) tercapai.`, 'warning');
      return false;
    }
    if (!st.canOccupy(gridX, gridY, def.footprintW, def.footprintH)) {
      soundEngine.playError();
      st.pushToast('Area terhalang atau di luar batas benteng.', 'warning');
      return false;
    }
    const cost = getBuildCost(def);
    if (st.gold < cost.gold || st.aether < cost.aether) {
      soundEngine.playError();
      const missing: string[] = [];
      if (st.gold < cost.gold) missing.push(`${cost.gold.toLocaleString('id-ID')} Gold`);
      if (st.aether < cost.aether) missing.push(`${cost.aether.toLocaleString('id-ID')} Aether`);
      st.pushToast(`Saldo kurang! Butuh ${missing.join(' & ')}.`, 'error');
      return false;
    }

    const newBuilding: BuildingInstance = {
      id: `b_${type}_${Date.now().toString(36)}`,
      type,
      gridX,
      gridY,
      level: 1,
      upgradeEndsAtMs: 0,
      assignedHeroId: null,
      pendingAmount: def.productionResource ? 2500 : 0,
    };
    const nextBuildings = [...st.buildings, newBuilding];
    const nextValor = computeTotalValor(nextBuildings, st.heroes, st.waveRecord);
    soundEngine.playBuild();
    set({
      gold: Math.max(0, Math.floor(st.gold - cost.gold)),
      aether: Math.max(0, Math.floor(st.aether - cost.aether)),
      buildings: nextBuildings,
      valor: nextValor,
      placementType: type === 'wall' ? 'wall' : null,
      selectedBuildingId: type === 'wall' ? null : newBuilding.id,
    });
    st.pushToast(`${def.name} berhasil dibangun!`, 'success');
    scheduleCloudSave(get);
    return true;
  },

  moveBuildingTo: (id, gridX, gridY) => {
    const st = get();
    const target = st.buildings.find((b) => b.id === id);
    if (!target) return false;
    const def = BUILDINGS_DATA[target.type];
    if (!st.canOccupy(gridX, gridY, def.footprintW, def.footprintH, id)) {
      soundEngine.playError();
      st.pushToast('Petak tujuan sudah terpakai.', 'warning');
      return false;
    }
    const nextBuildings = st.buildings.map((b) => (b.id === id ? { ...b, gridX, gridY } : b));
    soundEngine.playBuild();
    set({ buildings: nextBuildings, movingBuildingId: null, selectedBuildingId: id });
    st.pushToast(`${def.name} dipindahkan.`, 'info');
    scheduleCloudSave(get);
    return true;
  },

  upgradeSelectedBuilding: (id) => {
    const st = get();
    const target = st.buildings.find((b) => b.id === id);
    if (!target) return false;
    const def = BUILDINGS_DATA[target.type];
    const now = Date.now();
    if (target.upgradeEndsAtMs > now) {
      st.pushToast('Bangunan sedang di-upgrade.', 'warning');
      return false;
    }
    if (target.level >= def.maxLevel) {
      st.pushToast('Sudah mencapai level maksimum.', 'info');
      return false;
    }
    const busyBuilders = st.buildings.filter((b) => b.upgradeEndsAtMs > now).length;
    if (busyBuilders >= st.buildersTotal) {
      soundEngine.playError();
      st.pushToast(`Semua tukang (${busyBuilders}/${st.buildersTotal}) sedang sibuk.`, 'warning');
      return false;
    }
    const cost = getUpgradeCost(def, target.level);
    if (st.gold < cost.gold || st.aether < cost.aether) {
      soundEngine.playError();
      const missing: string[] = [];
      if (st.gold < cost.gold) missing.push(`${cost.gold.toLocaleString('id-ID')} Gold`);
      if (st.aether < cost.aether) missing.push(`${cost.aether.toLocaleString('id-ID')} Aether`);
      st.pushToast(`Saldo kurang! Butuh ${missing.join(' & ')}.`, 'error');
      return false;
    }
    const durationMs = getUpgradeDurationMs(def, target.level);
    const nextBuildings = st.buildings.map((b) =>
      b.id === id ? { ...b, upgradeEndsAtMs: now + durationMs } : b,
    );
    soundEngine.playBuild();
    set({
      gold: Math.max(0, Math.floor(st.gold - cost.gold)),
      aether: Math.max(0, Math.floor(st.aether - cost.aether)),
      buildings: nextBuildings,
      stats: { ...st.stats, upgradesStarted: st.stats.upgradesStarted + 1 },
    });
    st.pushToast(`Upgrade ${def.name} dimulai!`, 'success');
    scheduleCloudSave(get);
    return true;
  },

  speedupBuilding: (id, useFreeIfShort = false) => {
    const st = get();
    const target = st.buildings.find((b) => b.id === id);
    if (!target) return false;
    const now = Date.now();
    const remaining = target.upgradeEndsAtMs - now;
    if (remaining <= 0) return false;
    const def = BUILDINGS_DATA[target.type];

    // Free finish if <= 10 seconds left
    if (useFreeIfShort && remaining <= 10_000) {
      const nextBuildings = st.buildings.map((b) =>
        b.id === id
          ? { ...b, level: Math.min(def.maxLevel, b.level + 1), upgradeEndsAtMs: 0 }
          : b,
      );
      soundEngine.playSummon();
      set({
        buildings: nextBuildings,
        valor: computeTotalValor(nextBuildings, st.heroes, st.waveRecord),
      });
      st.pushToast(`${def.name} selesai lebih cepat!`, 'success');
      scheduleCloudSave(get);
      return true;
    }

    const tokenCount = st.inventory.speedup_1m ?? 0;
    let nextInventory = { ...st.inventory };
    let nextShards = st.astralShards;
    if (tokenCount > 0) {
      nextInventory.speedup_1m = tokenCount - 1;
    } else if (nextShards >= 15) {
      nextShards -= 15;
    } else {
      soundEngine.playError();
      st.pushToast('Tidak punya item Percepat atau 15 Astral Shards.', 'error');
      return false;
    }

    const reducedEnd = target.upgradeEndsAtMs - 60_000;
    const completed = reducedEnd <= now;
    const nextBuildings = st.buildings.map((b) =>
      b.id === id
        ? {
            ...b,
            level: completed ? Math.min(def.maxLevel, b.level + 1) : b.level,
            upgradeEndsAtMs: completed ? 0 : reducedEnd,
          }
        : b,
    );
    soundEngine.playSummon();
    set({
      inventory: nextInventory,
      astralShards: nextShards,
      buildings: nextBuildings,
      valor: computeTotalValor(nextBuildings, st.heroes, st.waveRecord),
    });
    st.pushToast(completed ? `${def.name} naik ke Lv ${target.level + 1}!` : 'Waktu dipangkas 1 menit.', 'success');
    scheduleCloudSave(get);
    return true;
  },

  removeBuilding: (id) => {
    const st = get();
    const target = st.buildings.find((b) => b.id === id);
    if (!target) return false;
    if (target.type === 'citadel' || target.type === 'astral_altar') {
      soundEngine.playError();
      st.pushToast('Bangunan inti tidak dapat dihapus.', 'warning');
      return false;
    }
    const def = BUILDINGS_DATA[target.type];
    const buildCost = getBuildCost(def);
    const refundGold = Math.floor(buildCost.gold * 0.5);
    const refundAether = Math.floor(buildCost.aether * 0.5);
    const caps = computeStorageCaps(st.buildings);
    const nextBuildings = st.buildings.filter((b) => b.id !== id);
    soundEngine.playClick();
    set({
      buildings: nextBuildings,
      gold: Math.min(caps.goldCap, Math.floor(st.gold + refundGold)),
      aether: Math.min(caps.aetherCap, Math.floor(st.aether + refundAether)),
      selectedBuildingId: null,
      valor: computeTotalValor(nextBuildings, st.heroes, st.waveRecord),
    });
    const parts: string[] = [];
    if (refundGold > 0) parts.push(`+${refundGold.toLocaleString('id-ID')} Gold`);
    if (refundAether > 0) parts.push(`+${refundAether.toLocaleString('id-ID')} Aether`);
    st.pushToast(`${def.name} dibongkar${parts.length ? ` (${parts.join(', ')})` : ''}.`, 'info');
    scheduleCloudSave(get);
    return true;
  },

  collectBuildingBubble: (id) => {
    const st = get();
    const target = st.buildings.find((b) => b.id === id);
    if (!target) return 0;
    const def = BUILDINGS_DATA[target.type];
    const amount = Math.floor(target.pendingAmount ?? 0);
    if (!def.productionResource || amount <= 0) return 0;

    const caps = computeStorageCaps(st.buildings);
    const nextBuildings = st.buildings.map((b) => (b.id === id ? { ...b, pendingAmount: 0 } : b));
    if (def.productionResource === 'gold') {
      soundEngine.playCollectGold();
      set({
        gold: Math.min(caps.goldCap, st.gold + amount),
        buildings: nextBuildings,
        stats: { ...st.stats, goldCollected: st.stats.goldCollected + amount },
      });
    } else {
      soundEngine.playCollectAether();
      set({
        aether: Math.min(caps.aetherCap, st.aether + amount),
        buildings: nextBuildings,
      });
    }
    scheduleCloudSave(get);
    return amount;
  },

  collectDailyRelic: () => {
    const st = get();
    const now = Date.now();
    if (now < st.dailyRelicReadyAtMs) return false;
    soundEngine.playSummon();
    set({
      astralShards: st.astralShards + 60,
      gold: st.gold + 10000,
      dailyRelicReadyAtMs: now + 3 * 60_000,
    });
    st.pushToast('Relik Astral dipanen: +60 Shards & +10.000 Gold!', 'success');
    scheduleCloudSave(get);
    return true;
  },

  tickEpochTimers: () => {
    const st = get();
    const now = Date.now();
    const deltaMin = (now - st.lastCollectedAtMs) / 60000;
    if (deltaMin < 0.015) return;

    let anyFinished = false;
    let finishedName = '';
    let changed = false;

    const nextBuildings = st.buildings.map((b) => {
      const def = BUILDINGS_DATA[b.type];
      if (!def) return b;
      let level = b.level;
      let upgradeEndsAtMs = b.upgradeEndsAtMs;
      let pendingAmount = b.pendingAmount ?? 0;

      if (upgradeEndsAtMs > 0 && now >= upgradeEndsAtMs) {
        level = Math.min(def.maxLevel, level + 1);
        upgradeEndsAtMs = 0;
        anyFinished = true;
        finishedName = `${def.name} Lv ${level}`;
        changed = true;
      }

      if (def.productionResource && upgradeEndsAtMs === 0) {
        const cap = getBubbleCap(def, level);
        const rate = getProductionPerMin(def, level);
        // Keep float accumulator in memory so small tick deltas never truncate to 0;
        // display, harvest claim, and cloud save serialization apply Math.floor().
        const nextPending = Math.min(cap, pendingAmount + rate * deltaMin);
        if (nextPending > pendingAmount) {
          pendingAmount = nextPending;
          changed = true;
        }
      }
      return { ...b, level, upgradeEndsAtMs, pendingAmount };
    });

    if (changed || anyFinished) {
      set({
        buildings: nextBuildings,
        lastCollectedAtMs: now,
        ...(anyFinished ? { valor: computeTotalValor(nextBuildings, st.heroes, st.waveRecord) } : {}),
      });
      if (anyFinished) {
        soundEngine.playSummon();
        st.pushToast(`Upgrade selesai: ${finishedName}!`, 'success');
        scheduleCloudSave(get);
      }
    }
  },

  summonHero: () => {
    const st = get();
    const SUMMON_COST = 150;
    if (st.astralShards < SUMMON_COST) {
      soundEngine.playError();
      st.pushToast(`Butuh ${SUMMON_COST} Astral Shards untuk summon.`, 'error');
      return false;
    }

    const rolled = rollSummonHero();
    const existing = st.heroes.find((h) => h.templateId === rolled.id);
    let nextHeroes: HeroInstance[];
    let isDuplicate = false;
    let shardsRefunded = 0;
    let nextBuildings = st.buildings;

    if (existing) {
      isDuplicate = true;
      shardsRefunded = rolled.rarity === 'Legendaris' ? 65 : 40;
      nextHeroes = st.heroes.map((h) =>
        h.id === existing.id ? { ...h, stars: Math.min(6, h.stars + 1), level: Math.min(100, h.level + 1) } : h,
      );
    } else {
      const newHero: HeroInstance = {
        id: `hero_${rolled.id}_${Date.now().toString(36)}`,
        templateId: rolled.id,
        level: 1,
        xp: 0,
        stars: rolled.rarity === 'Legendaris' ? 2 : 1,
      };
      nextHeroes = [...st.heroes, newHero];
      // Auto-assign to first empty pedestal for instant visual gratification
      const emptyPed = st.buildings.find((b) => b.type === 'hero_pedestal' && !b.assignedHeroId);
      if (emptyPed) {
        nextBuildings = st.buildings.map((b) =>
          b.id === emptyPed.id ? { ...b, assignedHeroId: newHero.id } : b,
        );
      }
    }

    soundEngine.playSummon();
    set({
      astralShards: st.astralShards - SUMMON_COST + shardsRefunded,
      heroes: nextHeroes,
      buildings: nextBuildings,
      valor: computeTotalValor(nextBuildings, nextHeroes, st.waveRecord),
      lastSummonedHero: { template: rolled, isDuplicate, shardsRefunded },
      stats: { ...st.stats, heroSummons: st.stats.heroSummons + 1 },
    });
    scheduleCloudSave(get);
    return true;
  },

  clearLastSummonedHero: () => set({ lastSummonedHero: null }),

  upgradeHero: (heroId) => {
    const st = get();
    const hero = st.heroes.find((h) => h.id === heroId);
    if (!hero) return false;
    const tpl = HERO_MAP[hero.templateId];
    if (!tpl) return false;
    const cost = getHeroStats(tpl, hero.level).upgradeAetherCost;
    if (st.aether < cost) {
      soundEngine.playError();
      st.pushToast(`Aether kurang! Butuh ${cost.toLocaleString('id-ID')} Aether.`, 'error');
      return false;
    }
    const nextHeroes = st.heroes.map((h) => (h.id === heroId ? { ...h, level: Math.min(100, h.level + 1) } : h));
    soundEngine.playBuild();
    set({
      aether: st.aether - cost,
      heroes: nextHeroes,
      valor: computeTotalValor(st.buildings, nextHeroes, st.waveRecord),
    });
    st.pushToast(`${tpl.name} naik ke Level ${hero.level + 1}!`, 'success');
    scheduleCloudSave(get);
    return true;
  },

  assignHeroToPedestal: (pedestalId, heroId) => {
    const st = get();
    const nextBuildings = st.buildings.map((b) => {
      if (b.id === pedestalId) return { ...b, assignedHeroId: heroId };
      if (heroId && b.type === 'hero_pedestal' && b.assignedHeroId === heroId) {
        return { ...b, assignedHeroId: null };
      }
      return b;
    });
    soundEngine.playClick();
    set({ buildings: nextBuildings });
    scheduleCloudSave(get);
  },

  buyShopItem: (itemId) => {
    const st = get();
    const item = SHOP_DATA.find((i) => i.id === itemId);
    if (!item) return false;
    if (item.effect === 'builder' && st.buildersTotal >= 5) {
      st.pushToast('Batas maksimum 5 tukang sudah terbuka.', 'info');
      return false;
    }
    const balance = Math.floor(st[item.currency]);
    const price = Math.max(0, Math.floor(item.price));
    if (balance < price) {
      soundEngine.playError();
      const label =
        item.currency === 'gold'
          ? 'Gold'
          : item.currency === 'aether'
            ? 'Aether'
            : 'Astral Shards';
      st.pushToast(`${label} tidak mencukupi.`, 'error');
      return false;
    }

    const caps = computeStorageCaps(st.buildings);
    const patch: Partial<GameState> = { [item.currency]: Math.max(0, Math.floor(balance - price)) } as Partial<GameState>;
    if (item.effect === 'inventory') {
      patch.inventory = { ...st.inventory, [item.id]: (st.inventory[item.id] ?? 0) + 1 };
    } else if (item.effect === 'shield') {
      const baseMs = Math.max(Date.now(), st.shieldEndsAtMs);
      patch.shieldEndsAtMs = Math.round(baseMs + (item.value ?? 14400000));
    } else if (item.effect === 'gold') {
      patch.gold = Math.min(caps.goldCap, Math.floor(st.gold + (item.value ?? 50000)));
    } else if (item.effect === 'aether') {
      patch.aether = Math.min(caps.aetherCap, Math.floor(st.aether + (item.value ?? 50000)));
    } else if (item.effect === 'builder') {
      patch.buildersTotal = Math.min(5, Math.floor(st.buildersTotal + 1));
    }
    soundEngine.playCollectGold();
    set(patch);
    st.pushToast(`${item.name} berhasil dibeli!`, 'success');
    scheduleCloudSave(get);
    return true;
  },

  claimQuest: (questId) => {
    const st = get();
    if (st.claimedQuests.includes(questId)) return false;
    const quest = QUESTS_DATA.find((q) => q.id === questId);
    if (!quest) return false;
    const progress =
      quest.targetKey === 'waveRecord' ? st.waveRecord : st.stats[quest.targetKey];
    if (progress < quest.targetValue) return false;

    const caps = computeStorageCaps(st.buildings);
    soundEngine.playSummon();
    set({
      claimedQuests: [...st.claimedQuests, questId],
      gold: Math.min(caps.goldCap, st.gold + quest.rewardGold),
      aether: Math.min(caps.aetherCap, st.aether + quest.rewardAether),
      astralShards: st.astralShards + quest.rewardShards,
    });
    st.pushToast(`Hadiah misi "${quest.title}" diklaim!`, 'success');
    scheduleCloudSave(get);
    return true;
  },

  setSelectedWave: (wave) => set({ selectedWave: Math.max(1, Math.min(WAVES_DATA.length, wave)) }),

  launchWaveBattle: (wave) => {
    const clamped = Math.max(1, Math.min(WAVES_DATA.length, wave));
    soundEngine.playClick();
    set((st) => ({
      activeModal: null,
      selectedBuildingId: null,
      placementType: null,
      movingBuildingId: null,
      selectedWave: clamped,
      battlePhase: 'fighting',
      battleSummary: null,
      battleStartCmd: { wave: clamped, seq: st.battleStartCmd.seq + 1 },
    }));
  },

  updateBattleHud: (enemiesRem, enemiesTot, citadelHp, citadelMaxHp) => {
    set({
      battleEnemiesRemaining: enemiesRem,
      battleEnemiesTotal: enemiesTot,
      battleCitadelHp: Math.max(0, Math.round(citadelHp)),
      battleCitadelMaxHp: Math.max(1, Math.round(citadelMaxHp)),
    });
  },

  finishWaveBattle: (summary) => {
    const st = get();
    if (summary.won) {
      soundEngine.playVictory();
      const caps = computeStorageCaps(st.buildings);
      const nextWaveRecord = Math.max(st.waveRecord, summary.wave);
      const nextValor = computeTotalValor(st.buildings, st.heroes, nextWaveRecord) + summary.rewards.valor;
      set({
        battlePhase: 'victory',
        battleSummary: summary,
        waveRecord: nextWaveRecord,
        gold: Math.min(caps.goldCap, st.gold + summary.rewards.gold),
        aether: Math.min(caps.aetherCap, st.aether + summary.rewards.aether),
        astralShards: st.astralShards + summary.rewards.astralShards,
        valor: nextValor,
      });
      scheduleCloudSave(get);
    } else {
      soundEngine.playDefeat();
      set({ battlePhase: 'defeat', battleSummary: summary });
    }
  },

  exitBattleToBase: () => {
    soundEngine.playClick();
    set({ battlePhase: 'idle', battleSummary: null });
  },

  flushCloudSave: async () => {
    const st = get();
    if (st.authMode !== 'cloud' || !st.userId) return;
    set({ cloudSyncStatus: 'saving', cloudError: null });
    try {
      await saveCloudBase(st.userId, buildPayload(st));
      set({ cloudSyncStatus: 'saved' });
    } catch (err) {
      set({
        cloudSyncStatus: 'error',
        cloudError: err instanceof Error ? err.message : 'Gagal menyimpan ke Cloud',
      });
    }
  },
}));
