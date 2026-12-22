import buildingsRaw from '../data/buildings.json';
import heroesRaw from '../data/heroes.json';
import wavesRaw from '../data/waves.json';
import shopRaw from '../data/shop.json';
import questsRaw from '../data/quests.json';
import type {
  BuildingDefinition,
  BuildingInstance,
  BuildingType,
  HeroInstance,
  HeroTemplate,
  QuestDefinition,
  ShopItemDefinition,
  WaveDefinition,
} from './types';

export const BUILDINGS_DATA = buildingsRaw as Record<BuildingType, BuildingDefinition>;
export const HEROES_DATA = heroesRaw as HeroTemplate[];
export const WAVES_DATA = wavesRaw as WaveDefinition[];
export const SHOP_DATA = shopRaw as ShopItemDefinition[];
export const QUESTS_DATA = questsRaw as QuestDefinition[];

export const COMMANDER_AVATAR = '/src/assets/images/commander_avatar_1797951477516.jpg';

export const HERO_MAP: Record<string, HeroTemplate> = Object.fromEntries(
  HEROES_DATA.map((h) => [h.id, h]),
);

export const GRID_SIZE = 40;
export const TILE_W = 128;
export const TILE_H = 64;

export interface CurrencyCost {
  gold: number;
  aether: number;
}

export function getBuildCost(def: BuildingDefinition): CurrencyCost {
  return {
    gold: Math.max(0, Math.floor(def.buildCostGold || 0)),
    aether: Math.max(0, Math.floor(def.buildCostAether ?? 0)),
  };
}

export function getUpgradeCost(def: BuildingDefinition, currentLevel: number): CurrencyCost {
  if (currentLevel >= def.maxLevel) return { gold: 0, aether: 0 };
  const lvl = Math.max(1, Math.floor(currentLevel));
  const goldBase = Math.max(0, def.upgradeCostGold || 0);
  const aetherBase = Math.max(0, def.upgradeCostAether ?? 0);
  const aetherStart = Math.max(1, Math.floor(def.upgradeAetherStartLevel ?? 1));

  const gold = goldBase > 0 ? Math.floor(goldBase * Math.pow(def.upgradeCostMult, lvl - 1)) : 0;
  const aether =
    aetherBase > 0 && lvl >= aetherStart
      ? Math.floor(aetherBase * Math.pow(def.upgradeCostMult, lvl - aetherStart))
      : 0;
  return { gold, aether };
}

export function getUpgradeCostGold(def: BuildingDefinition, currentLevel: number): number {
  return getUpgradeCost(def, currentLevel).gold;
}

export function getUpgradeDurationMs(def: BuildingDefinition, currentLevel: number): number {
  if (currentLevel >= def.maxLevel || def.upgradeTimeSec <= 0) return 0;
  return Math.round(def.upgradeTimeSec * Math.pow(def.upgradeTimeMult, currentLevel - 1)) * 1000;
}

export function getBuildingHp(def: BuildingDefinition, level: number): number {
  return def.baseHp + def.hpPerLevel * Math.max(0, level - 1);
}

export function getBuildingDamage(def: BuildingDefinition, level: number): number {
  return (def.attackDamage ?? 0) + (def.damagePerLevel ?? 0) * Math.max(0, level - 1);
}

export function getProductionPerMin(def: BuildingDefinition, level: number): number {
  return (def.productionPerMinBase ?? 0) + (def.productionPerMinLevel ?? 0) * Math.max(0, level - 1);
}

export function getBubbleCap(def: BuildingDefinition, level: number): number {
  return (def.storageBubbleCapBase ?? 0) + (def.storageBubbleCapLevel ?? 0) * Math.max(0, level - 1);
}

export function getHeroStats(tpl: HeroTemplate, level: number) {
  return {
    hp: tpl.baseHp + tpl.hpPerLevel * Math.max(0, level - 1),
    atk: tpl.baseAtk + tpl.atkPerLevel * Math.max(0, level - 1),
    valor: tpl.valorBase + tpl.valorPerLevel * Math.max(0, level - 1),
    upgradeAetherCost: Math.floor(4500 * Math.pow(1.42, Math.max(0, level - 1))),
  };
}

export function computeStorageCaps(buildings: BuildingInstance[]): { goldCap: number; aetherCap: number } {
  let goldCap = 250000;
  let aetherCap = 250000;
  for (const b of buildings) {
    const def = BUILDINGS_DATA[b.type];
    if (!def) continue;
    if (def.goldCapBonus) goldCap += def.goldCapBonus * b.level;
    if (def.aetherCapBonus) aetherCap += def.aetherCapBonus * b.level;
  }
  return { goldCap, aetherCap };
}

export function computeTotalValor(
  buildings: BuildingInstance[],
  heroes: HeroInstance[],
  waveRecord: number,
): number {
  let score = waveRecord * 450;
  for (const b of buildings) {
    const def = BUILDINGS_DATA[b.type];
    if (!def) continue;
    score += def.valorPerLevel * b.level;
  }
  for (const h of heroes) {
    const tpl = HERO_MAP[h.templateId];
    if (!tpl) continue;
    score += getHeroStats(tpl, h.level).valor + (h.stars - 1) * 350;
  }
  return Math.round(score);
}

export function rollSummonHero(): HeroTemplate {
  const totalWeight = HEROES_DATA.reduce((sum, h) => sum + h.summonWeight, 0);
  let r = Math.random() * totalWeight;
  for (const h of HEROES_DATA) {
    r -= h.summonWeight;
    if (r <= 0) return h;
  }
  return HEROES_DATA[HEROES_DATA.length - 1];
}

export function createStarterHeroes(): HeroInstance[] {
  return [
    { id: 'hero_valkor_1', templateId: 'valkor', level: 3, xp: 0, stars: 2 },
    { id: 'hero_lyraia_1', templateId: 'lyraia', level: 2, xp: 0, stars: 1 },
  ];
}

export function createStarterBuildings(): BuildingInstance[] {
  const list: BuildingInstance[] = [
    // Core Citadel at center of 40x40 map
    { id: 'b_citadel', type: 'citadel', gridX: 18, gridY: 18, level: 2, upgradeEndsAtMs: 0 },
    // Astral Altar inside east courtyard
    { id: 'b_altar', type: 'astral_altar', gridX: 22, gridY: 17, level: 1, upgradeEndsAtMs: 0 },

    // Resource producers with juicy ready-to-harvest bubbles
    { id: 'b_gmine_1', type: 'gold_mine', gridX: 14, gridY: 15, level: 2, upgradeEndsAtMs: 0, pendingAmount: 14500 },
    { id: 'b_gmine_2', type: 'gold_mine', gridX: 14, gridY: 22, level: 2, upgradeEndsAtMs: 0, pendingAmount: 12000 },
    { id: 'b_awell_1', type: 'aether_well', gridX: 22, gridY: 21, level: 2, upgradeEndsAtMs: 0, pendingAmount: 11800 },
    { id: 'b_awell_2', type: 'aether_well', gridX: 18, gridY: 14, level: 1, upgradeEndsAtMs: 0, pendingAmount: 9200 },

    // Vaults
    { id: 'b_gvault_1', type: 'gold_vault', gridX: 15, gridY: 18, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_avault_1', type: 'aether_vault', gridX: 22, gridY: 14, level: 2, upgradeEndsAtMs: 0 },

    // Defenses
    { id: 'b_tower_1', type: 'watchtower', gridX: 13, gridY: 13, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_tower_2', type: 'watchtower', gridX: 25, gridY: 13, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_tower_3', type: 'watchtower', gridX: 13, gridY: 25, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_tower_4', type: 'watchtower', gridX: 25, gridY: 25, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_cannon_1', type: 'cannon_bastion', gridX: 18, gridY: 23, level: 2, upgradeEndsAtMs: 0 },
    { id: 'b_cannon_2', type: 'cannon_bastion', gridX: 22, gridY: 24, level: 1, upgradeEndsAtMs: 0 },

    // Military & Hero Pedestals (visible stationed heroes!)
    { id: 'b_ped_1', type: 'hero_pedestal', gridX: 16, gridY: 21, level: 2, upgradeEndsAtMs: 0, assignedHeroId: 'hero_valkor_1' },
    { id: 'b_ped_2', type: 'hero_pedestal', gridX: 20, gridY: 21, level: 2, upgradeEndsAtMs: 0, assignedHeroId: 'hero_lyraia_1' },
    { id: 'b_ped_3', type: 'hero_pedestal', gridX: 16, gridY: 15, level: 1, upgradeEndsAtMs: 0, assignedHeroId: null },
    { id: 'b_barrack_1', type: 'barrack', gridX: 19, gridY: 25, level: 1, upgradeEndsAtMs: 0 },

    // Decor lanterns flanking south road
    { id: 'b_lan_1', type: 'lantern_statue', gridX: 17, gridY: 29, level: 1, upgradeEndsAtMs: 0 },
    { id: 'b_lan_2', type: 'lantern_statue', gridX: 21, gridY: 29, level: 1, upgradeEndsAtMs: 0 },
    { id: 'b_lan_3', type: 'lantern_statue', gridX: 29, gridY: 17, level: 1, upgradeEndsAtMs: 0 },
    { id: 'b_lan_4', type: 'lantern_statue', gridX: 29, gridY: 21, level: 1, upgradeEndsAtMs: 0 },
  ];

  // Auto-tiling fortified perimeter stone walls (x=11..28, y=11..28) with gates
  const minW = 11;
  const maxW = 28;
  let wIdx = 0;
  const addWall = (gx: number, gy: number) => {
    wIdx += 1;
    list.push({ id: `w_${wIdx}`, type: 'wall', gridX: gx, gridY: gy, level: 2, upgradeEndsAtMs: 0 });
  };
  for (let i = minW; i <= maxW; i++) {
    // Leave scenic 2-tile gates at center of each side (19..20)
    if (i === 19 || i === 20) continue;
    addWall(i, minW);
    addWall(i, maxW);
    addWall(minW, i);
    addWall(maxW, i);
  }

  // Outer lush pine grove accent clusters (kept compact so total buildings < 140 <= 220 Firestore limit)
  const treeCoords: Array<[number, number]> = [
    [6, 6], [7, 8], [5, 11], [8, 5], [12, 5], [15, 6], [24, 5], [27, 6], [31, 7], [33, 10],
    [34, 15], [33, 24], [32, 30], [28, 33], [24, 34], [14, 33], [9, 32], [6, 28], [5, 22], [6, 16],
    [30, 5], [34, 20], [8, 34], [19, 34],
  ];
  treeCoords.forEach(([tx, ty], idx) => {
    list.push({ id: `t_${idx + 1}`, type: 'pine_tree', gridX: tx, gridY: ty, level: 1, upgradeEndsAtMs: 0 });
  });

  return list;
}
