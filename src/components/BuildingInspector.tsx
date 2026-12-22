import { useEffect, useState } from 'react';
import { ArrowUpCircle, FastForward, Move, Trash2, Users, X } from 'lucide-react';
import {
  BUILDINGS_DATA,
  getBuildingDamage,
  getBuildingHp,
  getProductionPerMin,
  getBuildCost,
  getUpgradeCost,
  HERO_MAP,
} from '../game/catalog';
import { formatCompact, formatCountdown } from '../game/isoMath';
import { useGameStore } from '../store/gameStore';
import { CostBadges } from './CostBadges';

export function BuildingInspector() {
  const selectedId = useGameStore((s) => s.selectedBuildingId);
  const buildings = useGameStore((s) => s.buildings);
  const heroes = useGameStore((s) => s.heroes);
  const gold = useGameStore((s) => s.gold);
  const aether = useGameStore((s) => s.aether);
  const inventory = useGameStore((s) => s.inventory);
  const battlePhase = useGameStore((s) => s.battlePhase);
  const activeModal = useGameStore((s) => s.activeModal);

  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const upgradeSelectedBuilding = useGameStore((s) => s.upgradeSelectedBuilding);
  const speedupBuilding = useGameStore((s) => s.speedupBuilding);
  const startMovingBuilding = useGameStore((s) => s.startMovingBuilding);
  const removeBuilding = useGameStore((s) => s.removeBuilding);
  const assignHeroToPedestal = useGameStore((s) => s.assignHeroToPedestal);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  if (!selectedId || battlePhase !== 'idle' || activeModal) return null;

  const building = buildings.find((b) => b.id === selectedId);
  if (!building) return null;
  const def = BUILDINGS_DATA[building.type];
  if (!def) return null;

  const isUpgrading = building.upgradeEndsAtMs > nowMs;
  const remMs = Math.max(0, building.upgradeEndsAtMs - nowMs);
  const upgradeCost = getUpgradeCost(def, building.level);
  const hasUpgradeCost = upgradeCost.gold > 0 || upgradeCost.aether > 0;
  const canAffordUpgrade = gold >= upgradeCost.gold && aether >= upgradeCost.aether;
  const buildCost = getBuildCost(def);
  const refundTitle =
    buildCost.aether > 0 && buildCost.gold > 0
      ? 'Bongkar (+50% Gold & Aether)'
      : buildCost.aether > 0
        ? 'Bongkar (+50% Aether)'
        : 'Bongkar (+50% Gold)';
  const hp = getBuildingHp(def, building.level);
  const dmg = getBuildingDamage(def, building.level);
  const prod = def.productionResource ? getProductionPerMin(def, building.level) : 0;
  const speedups = inventory.speedup_1m ?? 0;

  return (
    <div className="pointer-events-auto fixed bottom-24 left-1/2 z-30 w-[92vw] max-w-md -translate-x-1/2 sm:bottom-28">
      <div className="hud-panel rounded-2xl p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#fde047]">
              {def.name} · Lv {building.level}
            </h3>
            <p className="mt-0.5 text-xs text-[#fff6df]/80 tabular-nums">
              HP {hp.toLocaleString('id-ID')}
              {dmg > 0 ? ` · Serangan ${dmg}` : ''}
              {prod > 0 ? ` · +${formatCompact(prod)}/mnt` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => selectBuilding(null)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#d9a441]/50 bg-[#2b1b17]/60 text-[#fff6df]"
            aria-label="Tutup Panel Bangunan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Assign Hero selector on Pedestal */}
        {building.type === 'hero_pedestal' && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#d9a441]/25 pt-2.5">
            <span className="mr-1 flex items-center gap-1 text-xs font-bold text-[#fde047]">
              <Users className="h-3.5 w-3.5" /> Hero:
            </span>
            <button
              type="button"
              onClick={() => assignHeroToPedestal(building.id, null)}
              className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold ${
                !building.assignedHeroId ? 'bg-[#f5c542] text-[#2b1b17]' : 'bg-[#2b1b17]/60 text-[#fff6df]'
              }`}
            >
              Kosong
            </button>
            {heroes.map((h) => {
              const tpl = HERO_MAP[h.templateId];
              if (!tpl) return null;
              const active = building.assignedHeroId === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => assignHeroToPedestal(building.id, h.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold ${
                    active ? 'bg-[#38bdf8] text-[#2b1b17]' : 'bg-[#2b1b17]/60 text-[#fff6df]'
                  }`}
                >
                  {tpl.name} Lv{h.level}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {isUpgrading ? (
            <button
              type="button"
              onClick={() => speedupBuilding(building.id, true)}
              className="hud-btn-green flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold whitespace-nowrap"
            >
              <FastForward className="h-4 w-4" />
              <span>
                {remMs <= 10_000
                  ? 'Selesai Gratis'
                  : speedups > 0
                    ? `Percepat (${formatCountdown(remMs)})`
                    : `Percepat 15 Shards`}
              </span>
            </button>
          ) : (
            building.level < def.maxLevel &&
            hasUpgradeCost && (
              <button
                type="button"
                disabled={!canAffordUpgrade}
                onClick={() => upgradeSelectedBuilding(building.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold whitespace-nowrap ${
                  canAffordUpgrade
                    ? 'hud-btn-gold cursor-pointer'
                    : 'cursor-not-allowed border border-[#ef4444]/40 bg-[#3b2419] text-[#fff6df]/75'
                }`}
              >
                <ArrowUpCircle className="h-4 w-4 shrink-0" />
                <span>Upgrade</span>
                <CostBadges
                  gold={upgradeCost.gold}
                  aether={upgradeCost.aether}
                  curGold={gold}
                  curAether={aether}
                />
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => startMovingBuilding(building.id)}
            className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#d9a441] bg-[#2b1b17]/75 px-3 py-2 text-xs font-bold text-[#fff6df] hover:bg-[#3b2419]"
          >
            <Move className="h-3.5 w-3.5" />
            <span>Pindah</span>
          </button>

          {building.type !== 'citadel' && building.type !== 'astral_altar' && (
            <button
              type="button"
              onClick={() => removeBuilding(building.id)}
              className="flex cursor-pointer items-center justify-center rounded-xl border border-[#ef4444]/70 bg-[#5c1919]/80 px-2.5 py-2 text-xs font-bold text-[#fecaca] hover:bg-[#7f1d1d]"
              title={refundTitle}
              aria-label="Bongkar Bangunan"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
