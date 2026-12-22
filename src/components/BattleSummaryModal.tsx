import { RotateCcw, Trophy, XCircle } from 'lucide-react';
import { formatCompact } from '../game/isoMath';
import { WAVES_DATA } from '../game/catalog';
import { useGameStore } from '../store/gameStore';

export function BattleSummaryModal() {
  const battlePhase = useGameStore((s) => s.battlePhase);
  const summary = useGameStore((s) => s.battleSummary);
  const exitBattleToBase = useGameStore((s) => s.exitBattleToBase);
  const launchWaveBattle = useGameStore((s) => s.launchWaveBattle);

  if ((battlePhase !== 'victory' && battlePhase !== 'defeat') || !summary) return null;

  const hasNext = summary.won && summary.wave < WAVES_DATA.length;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#1c140f]/68 p-4 backdrop-blur-[2px]">
      <div className="hud-panel w-full max-w-md rounded-2xl p-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#f5c542] bg-[#2b1b17]">
          {summary.won ? (
            <Trophy className="h-9 w-9 text-[#fde047]" />
          ) : (
            <XCircle className="h-9 w-9 text-[#ef4444]" />
          )}
        </div>
        <h2 className="font-display mt-3 text-2xl font-extrabold text-[#fde047]">
          {summary.won ? 'Kemenangan!' : 'Pertahanan Jebol'}
        </h2>
        <p className="mt-1 text-xs font-semibold text-[#fff6df]/80 tabular-nums">
          Gelombang {summary.wave} · Musuh tumbang {summary.enemiesDefeated}/{summary.enemiesTotal} · Sisa Citadel{' '}
          {summary.citadelHpPct}%
        </p>

        {summary.won && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#d9a441]/35 bg-[#2b1b17]/65 p-3 text-xs font-extrabold tabular-nums">
            <div className="text-[#facc15]">+{formatCompact(summary.rewards.gold)} Gold</div>
            <div className="text-[#38bdf8]">+{formatCompact(summary.rewards.aether)} Aether</div>
            <div className="text-[#e879f9]">+{summary.rewards.astralShards} Shards</div>
            <div className="text-[#bbf7d0]">+{summary.rewards.valor} Valor</div>
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={exitBattleToBase}
            className="flex-1 cursor-pointer rounded-xl border border-[#d9a441] bg-[#2b1b17] py-2.5 text-xs font-extrabold text-[#fff6df] hover:bg-[#3b2419]"
          >
            Kembali ke Markas
          </button>
          <button
            type="button"
            onClick={() => launchWaveBattle(hasNext ? summary.wave + 1 : summary.wave)}
            className="hud-btn-gold flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{hasNext ? `Gelombang ${summary.wave + 1}` : 'Main Lagi'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
