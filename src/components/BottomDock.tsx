import {
  Backpack,
  Compass,
  Crown,
  Minus,
  Plus,
  Settings,
  Sparkles,
  Store,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { BUILDINGS_DATA } from '../game/catalog';
import { resolveHudIconUrl } from '../game/assetLoader';
import { useGameStore } from '../store/gameStore';

export function BottomDock() {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const startPlacement = useGameStore((s) => s.startPlacement);
  const startMovingBuilding = useGameStore((s) => s.startMovingBuilding);
  const placementType = useGameStore((s) => s.placementType);
  const movingBuildingId = useGameStore((s) => s.movingBuildingId);
  const battlePhase = useGameStore((s) => s.battlePhase);
  const zoomCamera = useGameStore((s) => s.zoomCamera);
  const centerCamera = useGameStore((s) => s.centerCamera);

  if (battlePhase === 'fighting') return null;

  const navItems: Array<{
    id: 'guild' | 'inventory' | 'altar' | 'heroes' | 'shop';
    label: string;
    icon: typeof Users;
    hudIconId?: string;
    accent?: string;
  }> = [
    { id: 'guild', label: 'Guild', icon: Crown, hudIconId: 'hud_guild' },
    { id: 'inventory', label: 'Gudang', icon: Backpack },
    { id: 'altar', label: 'Astral Altar', icon: Sparkles, hudIconId: 'hud_altar', accent: 'text-[#6b21a8]' },
    { id: 'heroes', label: 'Hero', icon: Users, hudIconId: 'hud_heroes' },
    { id: 'shop', label: 'Toko', icon: Store, hudIconId: 'hud_shop' },
  ];
  const battleIconUrl = resolveHudIconUrl('hud_battle');

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 p-2.5 sm:p-4">
      {/* Placement / Move Contextual Banner */}
      {(placementType || movingBuildingId) && (
        <div className="pointer-events-auto mx-auto flex items-center gap-3 rounded-xl border-2 border-[#f5c542] bg-[#3b2419]/95 px-4 py-2 shadow-xl">
          <span className="text-xs font-bold text-[#fff6df] sm:text-sm">
            {placementType
              ? `Mode Bangun: Ketuk petak hijau untuk ${BUILDINGS_DATA[placementType].name}`
              : 'Mode Pindah: Ketuk petak kosong tujuan'}
          </span>
          <button
            type="button"
            onClick={() => {
              startPlacement(null);
              startMovingBuilding(null);
            }}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#2b1b17] bg-[#ef4444] px-2.5 py-1 text-xs font-extrabold text-[#fff6df]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Batal</span>
          </button>
        </div>
      )}

      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => zoomCamera(0.14)}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#fde047] hover:brightness-110"
            aria-label="Perbesar Peta"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => zoomCamera(-0.14)}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#fde047] hover:brightness-110"
            aria-label="Perkecil Peta"
          >
            <Minus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={centerCamera}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#fde047] hover:brightness-110"
            aria-label="Pusatkan ke Citadel"
          >
            <Compass className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#fde047] hover:brightness-110"
            aria-label="Pengaturan"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>

        {/* Bottom-Right Primary Medallion Dock */}
        <div className="pointer-events-auto flex items-end gap-2 sm:gap-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const iconUrl = item.hudIconId ? resolveHudIconUrl(item.hudIconId) : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModal(item.id)}
                className="group flex cursor-pointer flex-col items-center gap-1"
              >
                <span className="hud-dock-medal flex h-12 w-12 items-center justify-center overflow-hidden rounded-full sm:h-14 sm:w-14">
                  {iconUrl ? (
                    <img src={iconUrl} alt={item.label} className="h-9 w-9 object-contain sm:h-11 sm:w-11" />
                  ) : (
                    <Icon className={`h-6 w-6 sm:h-7 sm:w-7 ${item.accent ?? 'text-[#2b1b17]'}`} strokeWidth={2.3} />
                  )}
                </span>
                <span className="whitespace-nowrap text-[10px] font-extrabold text-[#fff6df] text-stroke-ink sm:text-[11px]">
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Dominant Battle CTA */}
          <button
            type="button"
            onClick={() => setActiveModal('battle_prep')}
            className="group ml-1 flex cursor-pointer flex-col items-center gap-1"
          >
            <span className="hud-dock-medal-battle flex h-16 w-16 items-center justify-center overflow-hidden rounded-full sm:h-20 sm:w-20">
              {battleIconUrl ? (
                <img src={battleIconUrl} alt="Pertempuran" className="h-12 w-12 object-contain drop-shadow sm:h-15 sm:w-15" />
              ) : (
                <Swords className="h-8 w-8 text-[#fff6df] drop-shadow sm:h-10 sm:w-10" strokeWidth={2.3} />
              )}
            </span>
            <span className="font-display whitespace-nowrap text-[11px] font-extrabold text-[#fde047] text-stroke-ink sm:text-xs">
              Pertempuran
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
