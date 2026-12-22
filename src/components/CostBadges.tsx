import { Coins, Droplets, Sparkles } from 'lucide-react';
import { resolveHudIconUrl } from '../game/assetLoader';
import { formatCompact } from '../game/isoMath';

interface CostBadgesProps {
  gold?: number;
  aether?: number;
  shards?: number;
  curGold?: number;
  curAether?: number;
  curShards?: number;
}

export function CostBadges({
  gold = 0,
  aether = 0,
  shards = 0,
  curGold = Infinity,
  curAether = Infinity,
  curShards = Infinity,
}: CostBadgesProps) {
  const goldIcon = resolveHudIconUrl('hud_gold');
  const aetherIcon = resolveHudIconUrl('hud_aether');
  const shardIcon = resolveHudIconUrl('hud_astral_shard');

  const shortGold = gold > 0 && curGold < gold;
  const shortAether = aether > 0 && curAether < aether;
  const shortShards = shards > 0 && curShards < shards;

  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-2 tabular-nums">
      {gold > 0 && (
        <span className={`inline-flex items-center gap-1 ${shortGold ? 'text-[#f87171]' : ''}`}>
          {goldIcon ? (
            <img src={goldIcon} alt="Gold" className="h-4 w-4 shrink-0 object-contain" />
          ) : (
            <Coins className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{formatCompact(gold)}</span>
        </span>
      )}
      {aether > 0 && (
        <span className={`inline-flex items-center gap-1 ${shortAether ? 'text-[#f87171]' : ''}`}>
          {aetherIcon ? (
            <img src={aetherIcon} alt="Aether" className="h-4 w-4 shrink-0 object-contain" />
          ) : (
            <Droplets className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{formatCompact(aether)}</span>
        </span>
      )}
      {shards > 0 && (
        <span className={`inline-flex items-center gap-1 ${shortShards ? 'text-[#f87171]' : ''}`}>
          {shardIcon ? (
            <img src={shardIcon} alt="Astral Shards" className="h-4 w-4 shrink-0 object-contain" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{shards.toLocaleString('id-ID')}</span>
        </span>
      )}
    </span>
  );
}
