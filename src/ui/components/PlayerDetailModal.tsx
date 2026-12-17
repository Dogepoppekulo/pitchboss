import React from 'react';
import { getMatchFitnessTier } from '../../core-domain/growth';
import { PLAYSTYLES_CATALOG } from '../../core-domain/playstyles';
import { getPotentialTag } from '../../core-domain/spawning';
import { Club, Player } from '../../core-domain/types';
import { formatMoney, getPositionBadgeClasses } from '../utils/format';
import { NativeDialog } from './NativeDialog';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayStyleIcon } from './PlayStyleIcon';

interface PlayerDetailModalProps {
  player: Player | null;
  club?: Club;
  onClose: () => void;
  onAction?: { label: string; onClick: (player: Player) => void };
}

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({
  player,
  club,
  onClose,
  onAction,
}) => {
  if (!player) {
    return (
      <NativeDialog open={false} onClose={onClose} title="Player">
        <div />
      </NativeDialog>
    );
  }

  const devPct = Math.max(0, Math.min(100, Math.round((player.growthProgress ?? 0) * 100)));
  const potentialTag = getPotentialTag(player);
  const fitnessTier = getMatchFitnessTier(player);
  const loanPlayedPct =
    player.loanAvailableMinutes && player.loanAvailableMinutes > 0
      ? Math.round(((player.loanMinutesPlayed ?? 0) / player.loanAvailableMinutes) * 100)
      : null;

  return (
    <NativeDialog
      open={Boolean(player)}
      onClose={onClose}
      title={`${player.firstName} ${player.lastName}`}
      subtitle={`${club?.name ?? 'Free Agent'} • ${player.nationality} • Age ${player.age}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-slate-900/60 p-3.5">
          <div className="flex items-center gap-4">
            <PlayerAvatar player={player} size="lg" />
            <div className="text-xs text-slate-300">
              <div className="font-bold text-white text-sm">
                {player.firstName} {player.lastName}
              </div>
              <div>
                {club?.name ?? 'Free Agent'} • {player.nationality} • {player.preferredFoot} Foot
              </div>
              <div className="text-slate-400">
                {player.heightCm} cm • {player.weightKg} kg • {player.bodyType}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="rounded-lg border border-white/[0.07] bg-slate-950/70 px-3 py-1.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">Fitness</div>
              <div className="font-mono-num font-bold text-emerald-300">{Math.round(player.fitness)}%</div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-slate-950/70 px-3 py-1.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">Sharpness</div>
              <div className="font-mono-num font-bold text-cyan-300">{Math.round(player.sharpness)}%</div>
            </div>
          </div>
        </div>
        {/* Top Rating Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">OVR Rating</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-3xl font-bold text-white">{player.baselineOvr}</span>
              <span
                className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  player.dynamicOvrMod > 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : player.dynamicOvrMod < 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                Form {player.dynamicOvrMod >= 0 ? `+${player.dynamicOvrMod}` : player.dynamicOvrMod}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Pot: {player.potential}</span>
                <span>Dev XP: {devPct}%</span>
              </div>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-white" style={{ width: `${devPct}%` }} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Market Value (xTV)</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-white">
              {formatMoney(player.xtv)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Wage {formatMoney(player.wageWeekly)}/wk • {player.contractYearsLeft}y
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Growth & Archetype</div>
            <div className="mt-1 text-sm font-semibold text-white">{player.growthProfile}</div>
            <div className="mt-1 text-[11px] text-cyan-300">
              {player.accelerate} • Fit: {fitnessTier}
            </div>
            {(potentialTag || (player.spawnType && player.spawnType !== 'REAL')) && (
              <div className="mt-1 flex flex-wrap gap-1">
                {potentialTag && (
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                    {potentialTag}
                  </span>
                )}
                {player.spawnType && player.spawnType !== 'REAL' && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                    {player.spawnType === 'NEWGEN_ACADEMY' ? 'Academy' : player.spawnType}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Psychology & Status</div>
            <div className="mt-1 text-sm font-semibold text-white">{player.personality}</div>
            <div className="mt-1 text-[11px] text-slate-400">
              Temper: {player.temper} • Role: {player.squadRolePromised}
            </div>
          </div>
        </div>

        {/* Positions & Roles */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Natural Positions:
            </span>
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${getPositionBadgeClasses(player.primaryPosition)}`}>
              {player.primaryPosition} ★
            </span>
            {player.secondaryPositions.map((pos) => (
              <span key={pos} className={`rounded px-2 py-0.5 text-xs font-medium ${getPositionBadgeClasses(pos)}`}>
                {pos}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Player Roles:
            </span>
            {player.preferredRoles.map((r) => (
              <span
                key={r.role}
                className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200"
              >
                {r.role}{' '}
                <span className={r.affinity === 'Role++' ? 'text-white font-bold' : 'text-cyan-300'}>
                  {r.affinity}
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* 6 Core Attributes & IGS */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Attributes (IGS {player.igs})
            </span>
            <span className="text-xs text-slate-400">
              {player.preferredFoot} Foot • {player.weakFoot}★ WF • {player.skillMoves}★ SM
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {(
              [
                ['PAC', player.attributes.pace],
                ['SHO', player.attributes.shooting],
                ['PAS', player.attributes.passing],
                ['DRI', player.attributes.dribbling],
                ['DEF', player.attributes.defending],
                ['PHY', player.attributes.physical],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="rounded-lg bg-slate-950/70 p-2.5 text-center border border-slate-800/80">
                <div className="text-[11px] text-slate-400 font-semibold">{label}</div>
                <div
                  className={`font-mono-num text-xl font-bold mt-0.5 ${
                    val >= 80 ? 'text-white' : val >= 70 ? 'text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  {val}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PlayStyles (36 Catalog, calibrated bonus) */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            PlayStyles
          </div>
          {player.playStyles.length === 0 ? (
            <p className="text-xs text-slate-500">None</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {player.playStyles.map((ps) => {
                const def = PLAYSTYLES_CATALOG[ps.id];
                return (
                  <div
                    key={ps.id}
                    className={`rounded-lg border p-2.5 ${
                      ps.level === 'Plus'
                        ? 'border-white/40 bg-white/10'
                        : 'border-slate-700/80 bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        <PlayStyleIcon
                          playStyleId={ps.id}
                          className={`h-3.5 w-3.5 shrink-0 ${
                            ps.level === 'Plus' ? 'text-amber-300' : 'text-white'
                          }`}
                          strokeWidth={2.2}
                        />
                        <span>
                          {def.name} {ps.level === 'Plus' ? '+' : ''}
                        </span>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        {def.category} (+{ps.level === 'Plus' ? def.plusBonusPct : def.baseBonusPct}%)
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{def.description}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Season Stats & Recent 8-Match Window */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Season Record
            </div>
            <div className="font-mono-num grid grid-cols-4 gap-2 text-center text-xs">
              <div>
                <div className="text-slate-400">Apps</div>
                <div className="text-base font-bold text-white">{player.seasonStats.appearances}</div>
              </div>
              <div>
                <div className="text-slate-400">Goals</div>
                <div className="text-base font-bold text-white">{player.seasonStats.goals}</div>
              </div>
              <div>
                <div className="text-slate-400">Assists</div>
                <div className="text-base font-bold text-cyan-300">{player.seasonStats.assists}</div>
              </div>
              <div>
                <div className="text-slate-400">Avg</div>
                <div className="text-base font-bold text-white">
                  {player.seasonStats.avgRating > 0 ? player.seasonStats.avgRating.toFixed(2) : '-'}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Last 8 Matches Form Window
            </div>
            {player.recentRatings.length === 0 ? (
              <p className="text-xs text-slate-500">No matches recorded yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {player.recentRatings.map((r, i) => (
                  <span
                    key={i}
                    className={`font-mono-num rounded px-2 py-0.5 text-xs font-bold ${
                      r >= 7.5
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : r < 6.1
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {r.toFixed(1)}
                  </span>
                ))}
              </div>
            )}
            {loanPlayedPct !== null && (
              <div className="mt-2 text-xs text-cyan-300">
                Loan Minutes Guarantee: {loanPlayedPct}% played (Target {player.loanMinMinutesPct}%)
              </div>
            )}
          </div>
        </div>

        {onAction && (
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => onAction.onClick(player)}
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-[#d8ff66] transition"
            >
              {onAction.label}
            </button>
          </div>
        )}
      </div>
    </NativeDialog>
  );
};
