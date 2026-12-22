import { useEffect, useState } from 'react';
import {
  ClipboardList,
  Cloud,
  Hammer,
  Plus,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Coins,
  Droplets,
  Crown,
} from 'lucide-react';
import { COMMANDER_AVATAR, computeStorageCaps, QUESTS_DATA } from '../game/catalog';
import { resolveHudIconUrl } from '../game/assetLoader';
import { formatCompact, formatCountdown } from '../game/isoMath';
import { useGameStore } from '../store/gameStore';

export function TopHud() {
  const displayName = useGameStore((s) => s.displayName);
  const valor = useGameStore((s) => s.valor);
  const gold = useGameStore((s) => s.gold);
  const aether = useGameStore((s) => s.aether);
  const astralShards = useGameStore((s) => s.astralShards);
  const buildersTotal = useGameStore((s) => s.buildersTotal);
  const buildings = useGameStore((s) => s.buildings);
  const shieldEndsAtMs = useGameStore((s) => s.shieldEndsAtMs);
  const waveRecord = useGameStore((s) => s.waveRecord);
  const claimedQuests = useGameStore((s) => s.claimedQuests);
  const stats = useGameStore((s) => s.stats);
  const muted = useGameStore((s) => s.muted);
  const authMode = useGameStore((s) => s.authMode);
  const cloudSyncStatus = useGameStore((s) => s.cloudSyncStatus);
  const battlePhase = useGameStore((s) => s.battlePhase);
  const battleEnemiesRemaining = useGameStore((s) => s.battleEnemiesRemaining);
  const battleEnemiesTotal = useGameStore((s) => s.battleEnemiesTotal);
  const battleCitadelHp = useGameStore((s) => s.battleCitadelHp);
  const battleCitadelMaxHp = useGameStore((s) => s.battleCitadelMaxHp);
  const selectedWave = useGameStore((s) => s.selectedWave);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const toggleMute = useGameStore((s) => s.toggleMute);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const caps = computeStorageCaps(buildings);
  const busyBuilders = buildings.filter((b) => b.upgradeEndsAtMs > nowMs).length;
  const shieldLeftMs = Math.max(0, shieldEndsAtMs - nowMs);
  const goldPct = Math.min(100, Math.round((gold / Math.max(1, caps.goldCap)) * 100));
  const aetherPct = Math.min(100, Math.round((aether / Math.max(1, caps.aetherCap)) * 100));

  const readyQuestCount = QUESTS_DATA.filter((q) => {
    if (claimedQuests.includes(q.id)) return false;
    const progress = q.targetKey === 'waveRecord' ? waveRecord : stats[q.targetKey];
    return progress >= q.targetValue;
  }).length;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-2 p-2.5 sm:p-3">
      {/* Main Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        {/* Left: Commander Card */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            className="hud-panel-blue flex cursor-pointer items-center gap-2.5 rounded-xl py-1 pl-1 pr-3 text-left transition-transform active:scale-95"
            title="Profil & Pengaturan Akun"
          >
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border-2 border-[#f5c542] bg-[#3b2419]">
              <img
                src={COMMANDER_AVATAR}
                alt="Potret Komandan"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="max-w-[130px] truncate text-sm font-extrabold text-[#fff6df] text-stroke-ink">
                {displayName}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#fde047]">
                <Crown className="h-3.5 w-3.5 shrink-0" />
                <span>{valor.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </button>

          {/* Compact Builder & Wave Trophy readouts */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => setActiveModal('build')}
              className="hud-panel flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-extrabold tabular-nums text-[#fff6df] hover:brightness-110"
              title="Status Tukang & Bangun"
            >
              <Hammer className="h-4 w-4 text-[#f5c542]" />
              <span>
                {buildersTotal - busyBuilders}/{buildersTotal}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('battle_prep')}
              className="hud-panel flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-extrabold tabular-nums text-[#fff6df] hover:brightness-110"
              title="Rekor Gelombang"
            >
              <Trophy className="h-4 w-4 text-[#fde047]" />
              <span>{waveRecord}</span>
            </button>
          </div>
        </div>

        {/* Center: Gold, Shield Timer, Aether */}
        <div className="pointer-events-auto flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5 rounded-full border border-[#d9a441] bg-[#2b1b17]/88 px-3 py-0.5 text-[11px] font-bold tabular-nums text-[#fef08a]">
            {resolveHudIconUrl('hud_shield') ? (
              <img src={resolveHudIconUrl('hud_shield')!} alt="Perisai" className="h-4 w-4 object-contain" />
            ) : (
              <Shield className="h-3.5 w-3.5 text-[#38bdf8]" />
            )}
            <span>{shieldLeftMs > 0 ? formatCountdown(shieldLeftMs) : 'Tanpa Perisai'}</span>
          </div>
          <div className="flex items-center gap-2">
            {/* Gold Bar */}
            <button
              type="button"
              onClick={() => setActiveModal('shop')}
              className="relative flex h-8 w-32 cursor-pointer items-center overflow-hidden rounded-lg border-2 border-[#2b1b17] bg-[#2b1b17]/85 shadow-md sm:w-40"
              title={`Gold: ${gold.toLocaleString('id-ID')} / ${caps.goldCap.toLocaleString('id-ID')}`}
            >
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#ca8a04] to-[#facc15] transition-all duration-300"
                style={{ width: `${goldPct}%` }}
              />
              <div className="relative z-10 flex w-full items-center justify-between px-1.5 text-xs font-extrabold tabular-nums text-[#fff6df] text-stroke-ink">
                {resolveHudIconUrl('hud_gold') ? (
                  <img src={resolveHudIconUrl('hud_gold')!} alt="Gold" className="h-6 w-6 object-contain drop-shadow" />
                ) : (
                  <Coins className="h-4 w-4 text-[#fef08a]" />
                )}
                <span className="pr-0.5">{formatCompact(gold)}</span>
              </div>
            </button>

            {/* Aether Bar */}
            <button
              type="button"
              onClick={() => setActiveModal('shop')}
              className="relative flex h-8 w-32 cursor-pointer items-center overflow-hidden rounded-lg border-2 border-[#2b1b17] bg-[#2b1b17]/85 shadow-md sm:w-40"
              title={`Aether: ${aether.toLocaleString('id-ID')} / ${caps.aetherCap.toLocaleString('id-ID')}`}
            >
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-all duration-300"
                style={{ width: `${aetherPct}%` }}
              />
              <div className="relative z-10 flex w-full items-center justify-between px-1.5 text-xs font-extrabold tabular-nums text-[#fff6df] text-stroke-ink">
                {resolveHudIconUrl('hud_aether') ? (
                  <img src={resolveHudIconUrl('hud_aether')!} alt="Aether" className="h-6 w-6 object-contain drop-shadow" />
                ) : (
                  <Droplets className="h-4 w-4 text-[#bae6fd]" />
                )}
                <span className="pr-0.5">{formatCompact(aether)}</span>
              </div>
            </button>
          </div>
        </div>

        {/* Right: Astral Shards + Audio/Cloud */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hud-panel flex items-center gap-1.5 rounded-xl py-1 pl-2 pr-1">
            {resolveHudIconUrl('hud_astral_shard') ? (
              <img src={resolveHudIconUrl('hud_astral_shard')!} alt="Astral Shards" className="h-6 w-6 shrink-0 object-contain drop-shadow" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0 text-[#e879f9]" />
            )}
            <span className="min-w-[44px] text-right text-sm font-extrabold tabular-nums text-[#fff6df] text-stroke-ink">
              {astralShards.toLocaleString('id-ID')}
            </span>
            <button
              type="button"
              onClick={() => setActiveModal('shop')}
              className="hud-btn-green flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
              aria-label="Buka Toko Astral Shards"
            >
              <Plus className="h-4 w-4" strokeWidth={3} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#fff6df] hover:brightness-110"
            title={authMode === 'cloud' ? `Cloud Save: ${cloudSyncStatus}` : 'Mode Lokal — Klik untuk Cloud Save'}
            aria-label="Status Akun & Cloud Save"
          >
            <Cloud className={`h-5 w-5 ${authMode === 'cloud' ? 'text-[#4ade80]' : 'text-[#fde047]/70'}`} />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#fff6df] hover:brightness-110"
            aria-label={muted ? 'Nyalakan Audio' : 'Bisukan Audio'}
          >
            {muted ? <VolumeX className="h-5 w-5 text-[#fca5a5]" /> : <Volume2 className="h-5 w-5 text-[#fde047]" />}
          </button>
        </div>
      </div>

      {/* Live Battle Strip (only shown during Wave Defense) */}
      {battlePhase === 'fighting' && (
        <div className="pointer-events-auto mx-auto mt-1 flex items-center gap-4 rounded-xl border-2 border-[#f5c542] bg-[#5c1919]/92 px-4 py-1.5 shadow-lg">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#fde047]">
            Gelombang {selectedWave}
          </div>
          <div className="text-xs font-bold tabular-nums text-[#fff6df]">
            Musuh: {battleEnemiesRemaining}/{battleEnemiesTotal}
          </div>
          <div className="flex items-center gap-2 text-xs font-bold tabular-nums text-[#bbf7d0]">
            <span>Citadel</span>
            <div className="h-2.5 w-24 overflow-hidden rounded-full border border-[#2b1b17] bg-[#2b1b17]">
              <div
                className="h-full bg-gradient-to-r from-[#22c55e] to-[#4ade80] transition-all duration-150"
                style={{ width: `${Math.round((battleCitadelHp / Math.max(1, battleCitadelMaxHp)) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Left Shortcut Icons (Hidden during battle) */}
      {battlePhase === 'idle' && (
        <div className="pointer-events-auto mt-1 flex w-fit flex-col gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('quests')}
            className="hud-dock-medal relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-full"
            title="Misi Harian"
            aria-label="Misi Harian"
          >
            <ClipboardList className="h-6 w-6 text-[#2b1b17]" strokeWidth={2.4} />
            {readyQuestCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-[#2b1b17] bg-[#ef4444] px-1 text-[10px] font-extrabold text-[#fff6df]">
                {readyQuestCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('build')}
            className="hud-dock-medal flex h-12 w-12 cursor-pointer items-center justify-center rounded-full"
            title="Bangun Struktur Baru"
            aria-label="Bangun Struktur Baru"
          >
            <Hammer className="h-6 w-6 text-[#2b1b17]" strokeWidth={2.4} />
          </button>
        </div>
      )}
    </div>
  );
}
