export type ResourceType = 'gold' | 'aether' | 'astralShards';

export type BuildingCategory = 'core' | 'resource' | 'defense' | 'military' | 'decor';

export type BuildingType =
  | 'citadel'
  | 'gold_mine'
  | 'aether_well'
  | 'gold_vault'
  | 'aether_vault'
  | 'watchtower'
  | 'cannon_bastion'
  | 'hero_pedestal'
  | 'barrack'
  | 'astral_altar'
  | 'wall'
  | 'lantern_statue'
  | 'pine_tree';

export interface BuildingDefinition {
  type: BuildingType;
  name: string;
  category: BuildingCategory;
  description: string;
  footprintW: number;
  footprintH: number;
  maxLevel: number;
  maxCount: number;
  baseHp: number;
  hpPerLevel: number;
  valorPerLevel: number;
  buildCostGold: number;
  buildCostAether?: number;
  upgradeCostGold: number;
  upgradeCostAether?: number;
  upgradeAetherStartLevel?: number;
  upgradeCostMult: number;
  upgradeTimeSec: number;
  upgradeTimeMult: number;
  goldCapBonus?: number;
  aetherCapBonus?: number;
  productionResource?: 'gold' | 'aether';
  productionPerMinBase?: number;
  productionPerMinLevel?: number;
  storageBubbleCapBase?: number;
  storageBubbleCapLevel?: number;
  attackDamage?: number;
  damagePerLevel?: number;
  attackRange?: number;
  attackCooldownMs?: number;
  splashRadius?: number;
  projectileType?: 'arrow' | 'cannon';
}

export interface BuildingInstance {
  id: string;
  type: BuildingType;
  gridX: number;
  gridY: number;
  level: number;
  upgradeEndsAtMs: number;
  assignedHeroId?: string | null;
  pendingAmount?: number;
}

export interface HeroTemplate {
  id: string;
  name: string;
  title: string;
  role: 'Vanguard' | 'Arcanist' | 'Ranger' | 'Guardian';
  rarity: 'Legendaris' | 'Epik';
  summonWeight: number;
  portrait: string;
  accentColor: string;
  baseHp: number;
  hpPerLevel: number;
  baseAtk: number;
  atkPerLevel: number;
  attackRange: number;
  attackCooldownMs: number;
  skillName: string;
  skillDesc: string;
  valorBase: number;
  valorPerLevel: number;
}

export interface HeroInstance {
  id: string;
  templateId: string;
  level: number;
  xp: number;
  stars: number;
}

export interface WaveEnemySpec {
  kind: 'raider' | 'archer' | 'brute';
  count: number;
  hp: number;
  atk: number;
  speed: number;
  color: string;
}

export interface WaveDefinition {
  wave: number;
  title: string;
  enemies: WaveEnemySpec[];
  rewards: {
    gold: number;
    aether: number;
    astralShards: number;
    valor: number;
  };
}

export interface ShopItemDefinition {
  id: string;
  name: string;
  category: 'item' | 'resource' | 'special';
  description: string;
  currency: ResourceType;
  price: number;
  effect: 'inventory' | 'shield' | 'gold' | 'aether' | 'builder';
  value?: number;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  targetKey: 'goldCollected' | 'upgradesStarted' | 'heroSummons' | 'waveRecord';
  targetValue: number;
  rewardGold: number;
  rewardAether: number;
  rewardShards: number;
}

export type ActiveModal =
  | null
  | 'build'
  | 'altar'
  | 'heroes'
  | 'shop'
  | 'inventory'
  | 'guild'
  | 'quests'
  | 'battle_prep'
  | 'settings';

export type BattlePhase = 'idle' | 'fighting' | 'victory' | 'defeat';

export interface BattleSummary {
  wave: number;
  won: boolean;
  enemiesDefeated: number;
  enemiesTotal: number;
  citadelHpPct: number;
  rewards: {
    gold: number;
    aether: number;
    astralShards: number;
    valor: number;
  };
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface LeaderboardEntry {
  ownerId: string;
  displayName: string;
  avatarId: string;
  valor: number;
  citadelLevel: number;
  waveRecord: number;
  guildName: string;
}

export interface PlayerProgressStats {
  goldCollected: number;
  upgradesStarted: number;
  heroSummons: number;
}
