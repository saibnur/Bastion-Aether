import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Cloud,
  Crown,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  BUILDINGS_DATA,
  getBuildCost,
  getHeroStats,
  HERO_MAP,
  HEROES_DATA,
  QUESTS_DATA,
  SHOP_DATA,
  WAVES_DATA,
} from '../game/catalog';
import { formatCompact, formatCountdown } from '../game/isoMath';
import type { BuildingCategory, BuildingType } from '../game/types';
import { useGameStore } from '../store/gameStore';
import { fetchValorLeaderboard } from '../lib/cloudSave';
import { signInWithGooglePopup, signOutAccount } from '../lib/firebase';
import { CostBadges } from './CostBadges';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#1c140f]/68 p-3 backdrop-blur-[2px] sm:p-5">
      <div className="hud-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#d9a441]/35 bg-[#2b1b17]/65 px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#fde047] sm:text-xl">{title}</h2>
            {subtitle && <p className="text-xs text-[#fff6df]/75">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#d9a441] bg-[#3b2419] text-[#fff6df] hover:brightness-115"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="hud-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

export function GameModals() {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const buildings = useGameStore((s) => s.buildings);
  const heroes = useGameStore((s) => s.heroes);
  const gold = useGameStore((s) => s.gold);
  const aether = useGameStore((s) => s.aether);
  const astralShards = useGameStore((s) => s.astralShards);
  const buildersTotal = useGameStore((s) => s.buildersTotal);
  const inventory = useGameStore((s) => s.inventory);
  const shieldEndsAtMs = useGameStore((s) => s.shieldEndsAtMs);
  const claimedQuests = useGameStore((s) => s.claimedQuests);
  const stats = useGameStore((s) => s.stats);
  const waveRecord = useGameStore((s) => s.waveRecord);
  const selectedWave = useGameStore((s) => s.selectedWave);
  const displayName = useGameStore((s) => s.displayName);
  const guildName = useGameStore((s) => s.guildName);
  const authMode = useGameStore((s) => s.authMode);
  const cloudSyncStatus = useGameStore((s) => s.cloudSyncStatus);
  const lastSummonedHero = useGameStore((s) => s.lastSummonedHero);
  const leaderboard = useGameStore((s) => s.leaderboard);
  const valor = useGameStore((s) => s.valor);

  const startPlacement = useGameStore((s) => s.startPlacement);
  const summonHero = useGameStore((s) => s.summonHero);
  const clearLastSummonedHero = useGameStore((s) => s.clearLastSummonedHero);
  const upgradeHero = useGameStore((s) => s.upgradeHero);
  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const claimQuest = useGameStore((s) => s.claimQuest);
  const setSelectedWave = useGameStore((s) => s.setSelectedWave);
  const launchWaveBattle = useGameStore((s) => s.launchWaveBattle);
  const setDisplayName = useGameStore((s) => s.setDisplayName);
  const setGuildName = useGameStore((s) => s.setGuildName);
  const setLeaderboard = useGameStore((s) => s.setLeaderboard);
  const flushCloudSave = useGameStore((s) => s.flushCloudSave);
  const pushToast = useGameStore((s) => s.pushToast);
  const setAuthenticatedUser = useGameStore((s) => s.setAuthenticatedUser);
  const clearAuthToGuest = useGameStore((s) => s.clearAuthToGuest);
  const speedupBuilding = useGameStore((s) => s.speedupBuilding);

  const [buildFilter, setBuildFilter] = useState<'all' | BuildingCategory>('all');
  const [nameInput, setNameInput] = useState(displayName);
  const [guildInput, setGuildInput] = useState(guildName);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    setNameInput(displayName);
  }, [displayName]);
  useEffect(() => {
    setGuildInput(guildName);
  }, [guildName]);

  useEffect(() => {
    if (activeModal === 'guild' && authMode === 'cloud') {
      setLoadingBoard(true);
      fetchValorLeaderboard()
        .then((rows) => setLeaderboard(rows))
        .catch(() => pushToast('Gagal memuat peringkat Valor.', 'error'))
        .finally(() => setLoadingBoard(false));
    }
  }, [activeModal, authMode, setLeaderboard, pushToast]);

  if (!activeModal) return null;

  const close = () => {
    clearLastSummonedHero();
    setActiveModal(null);
  };

  if (activeModal === 'build') {
    const buildable = Object.values(BUILDINGS_DATA).filter(
      (b) => b.type !== 'citadel' && b.type !== 'astral_altar' && (buildFilter === 'all' || b.category === buildFilter),
    );
    const tabs: Array<{ id: 'all' | BuildingCategory; label: string }> = [
      { id: 'all', label: 'Semua' },
      { id: 'resource', label: 'Sumber Daya' },
      { id: 'defense', label: 'Pertahanan' },
      { id: 'military', label: 'Militer' },
      { id: 'decor', label: 'Dekorasi' },
    ];
    return (
      <ModalFrame
        title="Bangun Markas"
        subtitle="Pilih struktur baru untuk ditempatkan pada peta isometrik 40x40."
        onClose={close}
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBuildFilter(t.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                buildFilter === t.id
                  ? 'bg-[#f5c542] text-[#2b1b17]'
                  : 'bg-[#2b1b17]/65 text-[#fff6df] hover:bg-[#2b1b17]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {buildable.map((def) => {
            const count = buildings.filter((b) => b.type === def.type).length;
            const maxed = count >= def.maxCount;
            const cost = getBuildCost(def);
            const canAfford = gold >= cost.gold && aether >= cost.aether;
            return (
              <div
                key={def.type}
                className="flex flex-col justify-between rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/55 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#fde047]">{def.name}</h3>
                    <span className="text-[11px] font-bold tabular-nums text-[#fff6df]/70">
                      {count}/{def.maxCount} · {def.footprintW}×{def.footprintH}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#fff6df]/80">{def.description}</p>
                </div>
                <button
                  type="button"
                  disabled={maxed || !canAfford}
                  onClick={() => startPlacement(def.type as BuildingType)}
                  className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold ${
                    maxed || !canAfford
                      ? 'cursor-not-allowed border border-[#ef4444]/35 bg-[#3b2419] text-[#fff6df]/70'
                      : 'hud-btn-gold cursor-pointer'
                  }`}
                >
                  {maxed ? (
                    'Batas Tercapai'
                  ) : (
                    <>
                      <span>Bangun</span>
                      <CostBadges gold={cost.gold} aether={cost.aether} curGold={gold} curAether={aether} />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === 'altar') {
    return (
      <ModalFrame
        title="Astral Altar"
        subtitle="Panggil hero orisinal menggunakan Astral Shards. Duplikat menaikkan bintang & level hero."
        onClose={close}
      >
        <div className="flex flex-col gap-4">
          {lastSummonedHero && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-[#e879f9] bg-gradient-to-b from-[#4a1d6b]/85 to-[#2b1b17]/90 p-5 text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-[#f5d0fe]">
                {lastSummonedHero.isDuplicate
                  ? `Penguatan Hero (+1 Bintang · +${lastSummonedHero.shardsRefunded} Shards)`
                  : 'Hero Baru Bergabung!'}
              </div>
              <div className="h-28 w-28 overflow-hidden rounded-2xl border-2 border-[#f5c542] shadow-lg">
                <img
                  src={lastSummonedHero.template.portrait}
                  alt={lastSummonedHero.template.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <h3 className="font-display text-xl font-extrabold text-[#fde047]">
                  {lastSummonedHero.template.name}
                </h3>
                <p className="text-xs font-semibold text-[#fff6df]/85">
                  {lastSummonedHero.template.title} · {lastSummonedHero.template.role} ·{' '}
                  {lastSummonedHero.template.rarity}
                </p>
              </div>
              <button
                type="button"
                onClick={clearLastSummonedHero}
                className="cursor-pointer rounded-lg border border-[#d9a441] bg-[#2b1b17] px-4 py-1.5 text-xs font-bold text-[#fff6df]"
              >
                Tutup Hasil
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {HEROES_DATA.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col items-center rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/55 p-2.5 text-center"
              >
                <div className="h-20 w-20 overflow-hidden rounded-xl border-2 border-[#d9a441]">
                  <img
                    src={tpl.portrait}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-2 font-display text-xs font-bold text-[#fde047]">{tpl.name}</div>
                <div className="text-[11px] text-[#fff6df]/75">
                  {tpl.role} · {tpl.rarity}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-[#e879f9]">{tpl.summonWeight}% peluang</div>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-[#e879f9]/45 bg-[#2b1b17]/70 p-4 sm:flex-row">
            <div>
              <div className="text-sm font-extrabold text-[#fff6df]">Panggilan Astral ×1</div>
              <div className="text-xs text-[#fff6df]/75 tabular-nums">
                Saldo Anda: {astralShards.toLocaleString('id-ID')} Astral Shards
              </div>
            </div>
            <button
              type="button"
              onClick={summonHero}
              className="hud-btn-gold flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold"
            >
              <Sparkles className="h-4 w-4 text-[#86198f]" />
              <span>Summon · 150 Shards</span>
            </button>
          </div>
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === 'heroes') {
    return (
      <ModalFrame
        title="Daftar Hero"
        subtitle="Tingkatkan level hero dengan Aether untuk menaikkan pertahanan & Valor."
        onClose={close}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {heroes.map((h) => {
            const tpl = HERO_MAP[h.templateId];
            if (!tpl) return null;
            const hs = getHeroStats(tpl, h.level);
            const assignedPed = buildings.find((b) => b.type === 'hero_pedestal' && b.assignedHeroId === h.id);
            const canAfford = aether >= hs.upgradeAetherCost;
            return (
              <div
                key={h.id}
                className="flex gap-3 rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/60 p-3"
              >
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 border-[#f5c542]">
                  <img
                    src={tpl.portrait}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#fde047] truncate">
                        {tpl.name} · Lv {h.level}
                      </h3>
                      <span className="text-[11px] font-bold text-[#facc15]">{'★'.repeat(Math.min(6, h.stars))}</span>
                    </div>
                    <div className="text-[11px] text-[#fff6df]/75 tabular-nums">
                      {tpl.role} · HP {hs.hp} · ATK {hs.atk}
                    </div>
                    <div className="mt-1 text-[11px] text-[#38bdf8]">
                      {assignedPed ? 'Siaga di Pedestal' : 'Belum ditempatkan'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => upgradeHero(h.id)}
                    className={`mt-2 flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold ${
                      canAfford
                        ? 'hud-btn-gold cursor-pointer'
                        : 'cursor-not-allowed border border-[#ef4444]/35 bg-[#3b2419] text-[#fff6df]/70'
                    }`}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Naik Level</span>
                    <CostBadges aether={hs.upgradeAetherCost} curAether={aether} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === 'shop') {
    return (
      <ModalFrame
        title="Toko Bastion"
        subtitle="Tukar Gold, Aether, atau Astral Shards dengan percepatan waktu, perisai, sumber daya, atau slot tukang."
        onClose={close}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e879f9]/35 bg-[#2b1b17]/65 px-4 py-2 text-xs font-bold tabular-nums">
          <span>Gold: {formatCompact(gold)} · Aether: {formatCompact(aether)}</span>
          <span>Shards: {astralShards.toLocaleString('id-ID')} · Tukang: {buildersTotal}/5</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SHOP_DATA.map((item) => {
            const maxed = item.effect === 'builder' && buildersTotal >= 5;
            const balance =
              item.currency === 'gold'
                ? gold
                : item.currency === 'aether'
                  ? aether
                  : astralShards;
            const affordable = balance >= item.price;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/55 p-3.5"
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-[#fde047]">{item.name}</h3>
                  <p className="mt-1 text-xs text-[#fff6df]/80">{item.description}</p>
                </div>
                <button
                  type="button"
                  disabled={maxed || !affordable}
                  onClick={() => buyShopItem(item.id)}
                  className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold ${
                    maxed || !affordable
                      ? 'cursor-not-allowed border border-[#ef4444]/35 bg-[#3b2419] text-[#fff6df]/70'
                      : 'hud-btn-gold cursor-pointer'
                  }`}
                >
                  {maxed ? (
                    'Sudah Maksimum'
                  ) : (
                    <>
                      <span>Beli</span>
                      <CostBadges
                        gold={item.currency === 'gold' ? item.price : 0}
                        aether={item.currency === 'aether' ? item.price : 0}
                        shards={item.currency === 'astralShards' ? item.price : 0}
                        curGold={gold}
                        curAether={aether}
                        curShards={astralShards}
                      />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === 'inventory') {
    const activeUpgrades = buildings.filter((b) => b.upgradeEndsAtMs > Date.now());
    const speedups = inventory.speedup_1m ?? 0;
    const shieldLeft = Math.max(0, shieldEndsAtMs - Date.now());
    return (
      <ModalFrame title="Gudang & Perlengkapan" subtitle="Kelola item percepatan dan status perisai markas." onClose={close}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/60 p-4">
            <div className="text-sm font-extrabold text-[#fde047]">Percepat 1 Menit</div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#fff6df]">{speedups}×</div>
            <p className="mt-1 text-xs text-[#fff6df]/75">Potong 60 detik timer konstruksi bangunan.</p>
          </div>
          <div className="rounded-xl border border-[#38bdf8]/40 bg-[#2b1b17]/60 p-4">
            <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#38bdf8]">
              <Shield className="h-4 w-4" />
              <span>Perisai Benteng</span>
            </div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#fff6df]">
              {shieldLeft > 0 ? formatCountdown(shieldLeft) : 'Tidak Aktif'}
            </div>
            <p className="mt-1 text-xs text-[#fff6df]/75">Beli tambahan durasi perisai di Toko.</p>
          </div>
        </div>

        <h3 className="mt-5 font-display text-sm font-bold text-[#fde047]">Konstruksi Berjalan</h3>
        {activeUpgrades.length === 0 ? (
          <p className="mt-2 text-xs text-[#fff6df]/70">Tidak ada upgrade yang sedang berjalan saat ini.</p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {activeUpgrades.map((b) => {
              const def = BUILDINGS_DATA[b.type];
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-[#d9a441]/30 bg-[#2b1b17]/60 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-bold text-[#fff6df]">
                      {def.name} Lv.{b.level} → Lv.{b.level + 1}
                    </div>
                    <div className="text-xs tabular-nums text-[#fde047]">
                      Sisa: {formatCountdown(b.upgradeEndsAtMs - Date.now())}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speedupBuilding(b.id, true)}
                    className="hud-btn-green cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold"
                  >
                    Percepat
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </ModalFrame>
    );
  }

  if (activeModal === 'quests') {
    return (
      <ModalFrame title="Misi Harian" subtitle="Selesaikan misi untuk memperoleh Gold, Aether, dan Astral Shards." onClose={close}>
        <div className="flex flex-col gap-3">
          {QUESTS_DATA.map((q) => {
            const claimed = claimedQuests.includes(q.id);
            const prog = q.targetKey === 'waveRecord' ? waveRecord : stats[q.targetKey];
            const done = prog >= q.targetValue;
            const pct = Math.min(100, Math.round((prog / q.targetValue) * 100));
            return (
              <div
                key={q.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/60 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex-1">
                  <div className="font-display text-sm font-bold text-[#fde047]">{q.title}</div>
                  <p className="text-xs text-[#fff6df]/80">{q.description}</p>
                  <div className="mt-2 h-2 w-full max-w-xs overflow-hidden rounded-full bg-[#1b120e]">
                    <div className="h-full bg-[#4ade80]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-1 text-[11px] tabular-nums text-[#fff6df]/75">
                    {formatCompact(prog)} / {formatCompact(q.targetValue)} · Hadiah: {formatCompact(q.rewardGold)} Gold,{' '}
                    {formatCompact(q.rewardAether)} Aether, {q.rewardShards} Shards
                  </div>
                </div>
                <button
                  type="button"
                  disabled={claimed || !done}
                  onClick={() => claimQuest(q.id)}
                  className={`flex items-center justify-center gap-1 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap ${
                    claimed
                      ? 'cursor-default bg-[#14532d]/60 text-[#bbf7d0]'
                      : done
                        ? 'hud-btn-gold cursor-pointer'
                        : 'cursor-not-allowed bg-[#3b2419] text-[#fff6df]/40'
                  }`}
                >
                  {claimed ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Diklaim</span>
                    </>
                  ) : (
                    <span>Klaim</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === 'guild') {
    return (
      <ModalFrame
        title="Guild & Peringkat Valor"
        subtitle="Atur nama Guild Anda dan lihat jajaran komandan terkuat di Cloud Save."
        onClose={close}
      >
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/65 p-3.5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <label className="text-xs font-bold text-[#fde047]">Nama Guild Anda</label>
            <input
              type="text"
              maxLength={36}
              value={guildInput}
              onChange={(e) => setGuildInput(e.target.value)}
              placeholder="Contoh: Ordo Surya"
              className="mt-1 w-full rounded-lg border border-[#d9a441]/50 bg-[#1e130e] px-3 py-1.5 text-sm text-[#fff6df] outline-none focus:border-[#f5c542]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setGuildName(guildInput);
              pushToast('Nama Guild diperbarui.', 'success');
            }}
            className="hud-btn-gold cursor-pointer rounded-lg px-4 py-2 text-xs font-extrabold sm:mt-5"
          >
            Simpan Guild
          </button>
        </div>

        <h3 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#fde047]">
          <Crown className="h-4 w-4" />
          <span>Peringkat Valor Global</span>
        </h3>
        {authMode !== 'cloud' ? (
          <div className="rounded-xl border border-[#d9a441]/30 bg-[#2b1b17]/55 p-4 text-center text-xs text-[#fff6df]/85">
            Masuk dengan akun Google untuk melihat dan bersaing pada Peringkat Valor global dari Firestore.
            <div className="mt-2 font-bold text-[#fde047]">Valor Anda saat ini: {valor.toLocaleString('id-ID')}</div>
          </div>
        ) : loadingBoard ? (
          <p className="py-4 text-center text-xs text-[#fff6df]/75">Memuat peringkat dari Cloud...</p>
        ) : leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#fff6df]/75">Belum ada data peringkat tersimpan.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {leaderboard.map((row, idx) => (
              <div
                key={row.ownerId}
                className="flex items-center justify-between rounded-xl border border-[#d9a441]/25 bg-[#2b1b17]/60 px-3.5 py-2 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center font-extrabold tabular-nums text-[#fde047]">#{idx + 1}</span>
                  <div>
                    <div className="font-bold text-[#fff6df]">{row.displayName}</div>
                    <div className="text-[11px] text-[#fff6df]/65">
                      {row.guildName || 'Pengelana'} · Citadel Lv {row.citadelLevel} · Wave {row.waveRecord}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 font-extrabold tabular-nums text-[#fde047]">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>{row.valor.toLocaleString('id-ID')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalFrame>
    );
  }

  if (activeModal === 'battle_prep') {
    const waveDef = WAVES_DATA.find((w) => w.wave === selectedWave) ?? WAVES_DATA[0];
    return (
      <ModalFrame
        title="Pertahanan Gelombang"
        subtitle="Pilih gelombang musuh. Menara, meriam, dan hero di pedestal akan bertahan otomatis!"
        onClose={close}
      >
        <div className="grid grid-cols-5 gap-2">
          {WAVES_DATA.map((w) => {
            const active = w.wave === selectedWave;
            const cleared = waveRecord >= w.wave;
            return (
              <button
                key={w.wave}
                type="button"
                onClick={() => setSelectedWave(w.wave)}
                className={`cursor-pointer rounded-xl border-2 px-2 py-2.5 text-center transition-transform active:scale-95 ${
                  active
                    ? 'border-[#fde047] bg-[#8f2424] text-[#fff6df]'
                    : cleared
                      ? 'border-[#4ade80]/70 bg-[#14532d]/60 text-[#dcfce7]'
                      : 'border-[#d9a441]/35 bg-[#2b1b17]/65 text-[#fff6df]/85'
                }`}
              >
                <div className="text-xs font-extrabold">W{w.wave}</div>
                <div className="text-[10px] opacity-80">{cleared ? 'Lulus' : 'Siap'}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-[#d9a441]/40 bg-[#2b1b17]/70 p-4">
          <h3 className="font-display text-base font-bold text-[#fde047]">{waveDef.title}</h3>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#fff6df]/85 tabular-nums">
            {waveDef.enemies.map((e, i) => (
              <span key={i}>
                {e.count}× {e.kind === 'raider' ? 'Penyerbu' : e.kind === 'archer' ? 'Pemanah' : 'Raksasa'} (HP {e.hp})
              </span>
            ))}
          </div>
          <div className="mt-3 border-t border-[#d9a441]/25 pt-3 text-xs font-bold tabular-nums text-[#bbf7d0]">
            Hadiah Kemenangan: +{formatCompact(waveDef.rewards.gold)} Gold · +{formatCompact(waveDef.rewards.aether)}{' '}
            Aether · +{waveDef.rewards.astralShards} Shards · +{waveDef.rewards.valor} Valor
          </div>
        </div>

        <button
          type="button"
          onClick={() => launchWaveBattle(waveDef.wave)}
          className="hud-dock-medal-battle mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-base font-extrabold text-[#fff6df]"
        >
          <Swords className="h-5 w-5" />
          <span>Mulai Gelombang {waveDef.wave}</span>
        </button>
      </ModalFrame>
    );
  }

  // Settings & Cloud Account modal
  return (
    <ModalFrame
      title="Profil & Cloud Save"
      subtitle="Kelola nama komandan dan sinkronisasi Firebase Firestore."
      onClose={close}
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/65 p-4">
          <label className="text-xs font-bold text-[#fde047]">Nama Komandan</label>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              maxLength={40}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="flex-1 rounded-lg border border-[#d9a441]/50 bg-[#1e130e] px-3 py-2 text-sm text-[#fff6df] outline-none focus:border-[#f5c542]"
            />
            <button
              type="button"
              onClick={() => {
                setDisplayName(nameInput);
                pushToast('Nama komandan disimpan.', 'success');
              }}
              className="hud-btn-gold cursor-pointer rounded-lg px-4 py-2 text-xs font-extrabold"
            >
              Simpan
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-[#38bdf8]/40 bg-[#2b1b17]/65 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#fff6df]">
              <Cloud className={`h-4 w-4 ${authMode === 'cloud' ? 'text-[#4ade80]' : 'text-[#fde047]'}`} />
              <span>{authMode === 'cloud' ? 'Cloud Save Aktif (Google)' : 'Mode Lokal (Belum Sinkron)'}</span>
            </div>
            <p className="mt-0.5 text-xs text-[#fff6df]/75">
              {authMode === 'cloud'
                ? `Status sinkron: ${cloudSyncStatus === 'saving' ? 'Menyimpan...' : cloudSyncStatus === 'error' ? 'Gangguan' : 'Tersimpan'}`
                : 'Masuk Google untuk menyimpan progres markas & timer offline lintas perangkat.'}
            </p>
          </div>
          {authMode === 'cloud' ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  flushCloudSave()
                    .then(() => pushToast('Progres berhasil disimpan ke Cloud.', 'success'))
                    .catch(() => pushToast('Gagal menyimpan ke Cloud.', 'error'));
                }}
                className="hud-btn-green cursor-pointer rounded-lg px-3.5 py-2 text-xs font-extrabold"
              >
                Simpan Cloud
              </button>
              <button
                type="button"
                onClick={() => {
                  signOutAccount()
                    .then(() => clearAuthToGuest())
                    .catch(() => pushToast('Gagal keluar akun.', 'error'));
                }}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#ef4444]/60 bg-[#5c1919] px-3 py-2 text-xs font-bold text-[#fecaca]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  const cred = await signInWithGooglePopup();
                  if (useGameStore.getState().userId !== cred.user.uid) {
                    await setAuthenticatedUser(cred.user.uid, cred.user.displayName || 'Komandan');
                  }
                } catch {
                  pushToast('Login Google dibatalkan atau gagal.', 'error');
                }
              }}
              className="hud-btn-gold flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold"
            >
              <LogIn className="h-4 w-4" />
              <span>Masuk Google</span>
            </button>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
