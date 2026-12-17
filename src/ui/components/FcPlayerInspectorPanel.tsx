import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  HeartPulse,
  Smile,
  Star,
  Zap,
} from 'lucide-react';
import { HeadCoachPotentialEstimate } from '../../core-domain/coaching-staff';
import {
  getDatapackFatigueSummary,
  getDatapackRoleFamiliarityMeta,
  getDatapackStarRating,
} from '../../core-domain/datapack-ui-bridge';
import { PLAYSTYLES_CATALOG } from '../../core-domain/playstyles';
import { computeDynamicOvrBreakdown } from '../../core-domain/growth';
import { getPotentialTag } from '../../core-domain/spawning';
import { Player, TacticalSlot } from '../../core-domain/types';
import { formatMoney } from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayStyleIcon } from './PlayStyleIcon';

interface FcPlayerInspectorPanelProps {
  player: Player | null;
  slot?: TacticalSlot | null;
  headEstimate?: HeadCoachPotentialEstimate | null;
  onOpenFullProfile: (player: Player) => void;
}

function clampStat(val: number): number {
  return Math.max(32, Math.min(99, Math.round(val)));
}

function getAttrToneClass(val: number): string {
  if (val >= 80) return 'text-emerald-400';
  if (val >= 70) return 'text-white';
  if (val >= 60) return 'text-amber-300';
  return 'text-rose-400';
}

function getFormLabel(mod: number): { label: string; cls: string } {
  if (mod >= 2) return { label: 'Excellent', cls: 'text-emerald-300' };
  if (mod === 1) return { label: 'Good', cls: 'text-emerald-400' };
  if (mod === 0) return { label: 'Ok', cls: 'text-slate-200' };
  return { label: 'Poor', cls: 'text-amber-400' };
}

function getMoraleLabel(morale: number): { label: string; cls: string } {
  if (morale >= 85) return { label: 'Ecstatic', cls: 'text-emerald-300' };
  if (morale >= 68) return { label: 'Happy', cls: 'text-emerald-400' };
  if (morale >= 48) return { label: 'Content', cls: 'text-slate-200' };
  return { label: 'Unhappy', cls: 'text-rose-400' };
}

function getConditionLabel(fitness: number): { label: string; cls: string } {
  if (fitness >= 92) return { label: 'Peak', cls: 'text-emerald-300' };
  if (fitness >= 80) return { label: 'Ready', cls: 'text-emerald-400' };
  if (fitness >= 65) return { label: 'Decent', cls: 'text-amber-300' };
  return { label: 'Recovering', cls: 'text-rose-400' };
}

const StarsRow: React.FC<{ count: number }> = ({ count }) => (
  <span className="inline-flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((i) => (
      <Star
        key={i}
        className={`h-3 w-3 ${
          i <= count ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
        }`}
      />
    ))}
  </span>
);

export const FcPlayerInspectorPanel: React.FC<FcPlayerInspectorPanelProps> = ({
  player,
  slot,
  headEstimate,
  onOpenFullProfile,
}) => {
  const [page, setPage] = useState<0 | 1 | 2>(0);

  if (!player) {
    return (
      <div className="pb-panel p-6 flex flex-col items-center justify-center text-center min-h-[420px]">
        <p className="text-sm font-semibold text-slate-300">
          Select a player on the pitch or bench to inspect their FC 27 profile.
        </p>
      </div>
    );
  }

  const allPositions = [player.primaryPosition, ...player.secondaryPositions];
  const dynBreakdown = computeDynamicOvrBreakdown(player);
  const formMeta = getFormLabel(dynBreakdown.formDelta);
  const moraleMeta = getMoraleLabel(player.morale);
  const condMeta = getConditionLabel(player.fitness);
  const fitnessTier = dynBreakdown.fitnessTier;
  const potentialTag = getPotentialTag(player);

  const activeRole = slot?.role ?? player.preferredRoles[0]?.role ?? 'Balanced';
  const roleAffinity =
    player.preferredRoles.find((r) => r.role === activeRole)?.affinity ??
    (slot &&
    (player.primaryPosition === slot.positionLabel ||
      player.secondaryPositions.includes(slot.positionLabel))
      ? 'Familiar'
      : 'Base');

  const affinitySuffix =
    roleAffinity === 'Role++' ? '++' : roleAffinity === 'Role+' ? '+' : '';
  const starMeta = getDatapackStarRating(player.baselineOvr);
  const fatigueMeta = getDatapackFatigueSummary(player.fitness);
  const famMeta = getDatapackRoleFamiliarityMeta(roleAffinity);

  const playStyles = player.playStyles.slice(0, 9);
  const devPct = Math.max(0, Math.min(100, Math.round((player.growthProgress ?? 0) * 100)));

  const offset = (player.igs % 5) - 2;
  const detailedLeft: [string, number][] = [
    ['Acceleration', clampStat(player.attributes.pace + (player.accelerate === 'Explosive' ? 3 : -1))],
    ['Sprint Speed', clampStat(player.attributes.pace + (player.accelerate === 'Lengthy' ? 3 : 1))],
    ['Finishing', clampStat(player.attributes.shooting + 2 + offset)],
    ['Shot Power', clampStat(player.attributes.shooting + 1 - offset)],
    ['Vision', clampStat(player.attributes.passing + 1)],
    ['Short Passing', clampStat(player.attributes.passing + 3 + offset)],
    ['Agility', clampStat(player.attributes.dribbling + 1)],
  ];
  const detailedRight: [string, number][] = [
    ['Ball Control', clampStat(player.attributes.dribbling + 2 - offset)],
    ['Composure', clampStat((player.attributes.passing + player.attributes.dribbling) / 2 + 1)],
    ['Def. Aware', clampStat(player.attributes.defending + 1)],
    ['Interceptions', clampStat(player.attributes.defending + offset)],
    ['Stamina', clampStat(player.attributes.physical + 2)],
    ['Strength', clampStat(player.attributes.physical + (player.bodyType === 'Stocky' ? 4 : 0))],
    ['Jumping', clampStat(player.attributes.physical - 1 + offset)],
  ];

  const isInjured = player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0;
  const injDays = player.injuredDays ?? player.injuredWeeks * 7;

  return (
    <div className="pb-panel p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 h-full min-h-0 overflow-y-auto">
      <div className="space-y-2.5">
        {/* Top Header: Portrait + Emerald Underline + Positions/Name/Baseline|Potential + FC Diamond OVR */}
        <div className="flex items-start justify-between gap-3 pb-2 border-b border-emerald-400/50">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar player={player} variant="cutout" size="inspector" />
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300/80 truncate">
                {allPositions.join(' • ')}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                  {player.nationality.slice(0, 3)}
                </span>
                <h3 className="font-display text-2xl sm:text-[26px] font-extrabold uppercase tracking-wide text-white leading-none truncate">
                  {player.lastName}
                </h3>
              </div>
              <div className="text-xs text-slate-300 font-medium truncate flex items-center gap-1.5 flex-wrap">
                <span className="text-slate-400">{player.firstName}</span>
                <span className="text-slate-600">•</span>
                <span>Base <strong className="font-mono-num text-white">{player.baselineOvr}</strong></span>
                <span className="rounded bg-amber-400/15 border border-amber-400/35 px-1.5 py-0.2 font-mono-num text-[9.5px] font-bold text-amber-300">
                  {starMeta.label}
                </span>
                <span className="inline-block w-12 h-1.5 rounded-full bg-white/10 overflow-hidden align-middle" title={`Growth XP to next OVR: ${devPct}%`}>
                  <span className="block h-full bg-white" style={{ width: `${Math.max(4, devPct)}%` }} />
                </span>
                {player.baselineOvr < player.potential && (
                  <span
                    className="rounded bg-emerald-500/15 px-1.5 py-0.2 font-mono-num text-[9.5px] font-bold text-emerald-300"
                    title="Estimated time to next OVR level"
                  >
                    ~{Math.max(1, Math.round((1 - (player.growthProgress ?? 0)) * 12))}w
                  </span>
                )}
                <span className="text-slate-600">|</span>
                <span>
                  Pot{' '}
                  <strong className="font-mono-num text-white">
                    {headEstimate
                      ? headEstimate.exactKnown
                        ? headEstimate.estimatedPotMax
                        : `${headEstimate.estimatedPotMin}-${headEstimate.estimatedPotMax}`
                      : player.potential}
                  </strong>
                </span>
                {headEstimate && (
                  <span className="rounded bg-white/10 px-1.5 py-0.2 text-[9px] font-bold text-cyan-200">
                    {headEstimate.squadRank}
                  </span>
                )}
              </div>
              {(potentialTag || (player.spawnType && player.spawnType !== 'REAL')) && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {potentialTag && (
                    <span className="rounded bg-cyan-500/15 border border-cyan-400/35 px-1.5 py-0.2 text-[10px] font-bold text-cyan-200">
                      {potentialTag}
                    </span>
                  )}
                  {player.spawnType && player.spawnType !== 'REAL' && (
                    <span className="rounded bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.2 text-[10px] font-bold text-amber-200">
                      {player.spawnType === 'NEWGEN_ACADEMY' ? 'Academy' : player.spawnType}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* FC Diamond Fixed OVR Badge */}
          <div className="shrink-0 pt-1 pr-1 flex flex-col items-center gap-1.5">
            <div
              className="fc-ovr-diamond pb-preserve-dark"
              title={`Fixed Baseline OVR: ${player.baselineOvr}`}
            >
              <span className="fc-ovr-inner font-mono-num text-2xl font-extrabold text-white leading-none">
                {player.baselineOvr}
              </span>
            </div>
            {player.dynamicOvrMod !== 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-mono-num font-bold ${
                  player.dynamicOvrMod > 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
                title="Recent form modifier (kept separate from fixed OVR)"
              >
                {player.dynamicOvrMod > 0 ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                {player.dynamicOvrMod > 0 ? `+${player.dynamicOvrMod}` : player.dynamicOvrMod}
              </span>
            )}
          </div>
        </div>

        {/* 3-Column Form / Morale / Condition Strip */}
        <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-slate-400">
              <span>Form</span>
              <span className="rounded bg-white/10 px-1.5 py-0.2 font-mono-num text-[10px] font-bold text-slate-100">
                {dynBreakdown.formDelta >= 0 ? `+${dynBreakdown.formDelta}` : dynBreakdown.formDelta} OVR
              </span>
            </div>
            <div className={`font-bold flex items-center gap-1 ${formMeta.cls}`}>
              <Zap className="h-3 w-3 shrink-0" />
              {formMeta.label}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-slate-400 pr-1">
              <span>Morale</span>
              <span className="rounded bg-white/10 px-1.5 py-0.2 font-mono-num text-[10px] font-bold text-slate-100">
                {dynBreakdown.moraleDelta >= 0 ? `+${dynBreakdown.moraleDelta}` : dynBreakdown.moraleDelta} OVR
              </span>
            </div>
            <div className={`font-bold flex items-center gap-1 ${moraleMeta.cls}`}>
              <Smile className="h-3 w-3 shrink-0" />
              {moraleMeta.label}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-slate-400">
              <span>Match Fit</span>
              <span className="rounded bg-white/10 px-1.5 py-0.2 font-mono-num text-[10px] font-bold text-slate-100">
                {dynBreakdown.fitnessDelta >= 0 ? `+${dynBreakdown.fitnessDelta}` : dynBreakdown.fitnessDelta} OVR
              </span>
            </div>
            <div
              className={`font-bold flex items-center gap-1 ${condMeta.cls}`}
              title={`Datapack Fatigue Band: ${fatigueMeta.label} (${fatigueMeta.eventPct}% event eff, ${fatigueMeta.positioningPct}% pos eff)`}
            >
              <HeartPulse className="h-3 w-3 shrink-0" />
              <span>{fitnessTier}</span>
              <span className="font-mono-num text-[10px] opacity-85">({fatigueMeta.eventPct}%)</span>
            </div>
          </div>
        </div>

        {/* Status Ribbon Bar */}
        <div
          className={`rounded-md px-3 py-1.5 text-center text-xs font-semibold ${
            isInjured
              ? 'bg-rose-500/15 border border-rose-500/35 text-rose-200'
              : player.suspendedMatches > 0
                ? 'bg-amber-500/15 border border-amber-500/35 text-amber-200'
                : 'bg-white/[0.06] text-slate-100'
          }`}
        >
          {isInjured
            ? `${player.injuryType ?? 'Injury'} — Fully fit in: ${injDays} days`
            : player.suspendedMatches > 0
              ? `Suspended — ${player.suspendedMatches} match(es) remaining`
              : 'Ready to Play'}
        </div>

        {/* Paginated Body */}
        {page === 0 && (
          <div className="space-y-2 pt-0.5">
            <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-white pb-1 border-b border-white/10">
              Player Info
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              {/* Left column: 6 core attributes + Skill Moves */}
              <div className="space-y-1.5 border-r border-white/10 pr-4">
                {(
                  [
                    ['Pace', player.attributes.pace],
                    ['Shooting', player.attributes.shooting],
                    ['Passing', player.attributes.passing],
                    ['Dribbling', player.attributes.dribbling],
                    ['Defending', player.attributes.defending],
                    ['Physical', player.attributes.physical],
                  ] as [string, number][]
                ).map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-slate-300">{label}</span>
                    <span className={`font-mono-num font-bold ${getAttrToneClass(val)}`}>{val}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">Skill Moves</span>
                  <StarsRow count={player.skillMoves} />
                </div>
              </div>

              {/* Right column: Bio + Tactical Role & Focus */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Age</span>
                  <span className="font-mono-num font-semibold text-white">{player.age}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Height</span>
                  <span className="font-mono-num font-semibold text-white">{player.heightCm} cm</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300 shrink-0">Role</span>
                  <span className="font-semibold text-white truncate text-right">
                    {activeRole}
                    {affinitySuffix && (
                      <span className="ml-0.5 font-extrabold text-[#22e564]">
                        {affinitySuffix}
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300 shrink-0">Focus</span>
                  <span className="font-semibold text-white truncate text-right">
                    {slot ? `${slot.focus} (${slot.effort[0]})` : player.squadRolePromised}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300 shrink-0">Role Impact</span>
                  <span className="font-mono-num text-[11px] font-bold text-cyan-300 truncate text-right">
                    Pos {famMeta.posExecPct}% • Evt {famMeta.eventLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300 shrink-0">AcceleRATE</span>
                  <span className="font-semibold text-white truncate">{player.accelerate}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Foot</span>
                  <span className="font-semibold text-white">{player.preferredFoot}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">Weak Foot</span>
                  <StarsRow count={player.weakFoot} />
                </div>
              </div>
            </div>

            {/* PlayStyles 9-Diamond Strip */}
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">PlayStyles</div>
              <div className="flex flex-wrap items-center gap-2 pl-0.5">
                {Array.from({ length: 9 }, (_, i) => {
                  const ps = playStyles[i];
                  if (!ps) {
                    return (
                      <span
                        key={i}
                        className="inline-block h-6 w-6 rotate-45 rounded-[3px] border border-white/20 bg-white/[0.02]"
                      />
                    );
                  }
                  const def = PLAYSTYLES_CATALOG[ps.id];
                  const isPlus = ps.level === 'Plus';
                  return (
                    <span
                      key={ps.id}
                      title={`${def.name} (${isPlus ? '+10% Plus' : '+6% Base'}): ${def.description}`}
                      className={`relative inline-flex h-6 w-6 rotate-45 items-center justify-center rounded-[3px] border text-[10px] font-extrabold transition-transform hover:scale-110 ${
                        isPlus
                          ? 'border-amber-200 bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-sm shadow-amber-400/40'
                          : 'border-white/75 bg-white/15 text-white'
                      }`}
                    >
                      <span className="-rotate-45 inline-flex items-center justify-center leading-none">
                        <PlayStyleIcon playStyleId={ps.id} className="h-3.5 w-3.5" strokeWidth={2.2} />
                      </span>
                      {isPlus && (
                        <span className="-rotate-45 absolute -top-1.5 -right-1.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-200 border border-slate-950 text-[8px] font-black leading-none text-slate-950">
                          +
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>

              {playStyles.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {playStyles.map((ps) => {
                    const def = PLAYSTYLES_CATALOG[ps.id];
                    return (
                      <span
                        key={ps.id}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          ps.level === 'Plus'
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                            : 'bg-white/[0.07] text-slate-200 border border-white/10'
                        }`}
                      >
                        <PlayStyleIcon playStyleId={ps.id} className="h-3 w-3 shrink-0" strokeWidth={2.1} />
                        <span>
                          {def.name}
                          {ps.level === 'Plus' ? '+' : ''}
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {page === 1 && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-xs">
              <div className="space-y-1.5 border-r border-white/10 pr-4">
                {detailedLeft.map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-slate-300">{label}</span>
                    <span className={`font-mono-num font-bold ${getAttrToneClass(val)}`}>{val}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {detailedRight.map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-slate-300">{label}</span>
                    <span className={`font-mono-num font-bold ${getAttrToneClass(val)}`}>{val}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/25 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">
                  Dev XP ({player.growthProfile})
                </span>
                <span className="font-mono-num font-bold text-emerald-300">{devPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                  style={{ width: `${Math.max(4, devPct)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div>
                  <div className="text-slate-400">Market xTV</div>
                  <div className="font-mono-num font-bold text-white">{formatMoney(player.xtv)}</div>
                </div>
                <div>
                  <div className="text-slate-400">Weekly Wage</div>
                  <div className="font-mono-num font-bold text-white">{formatMoney(player.wageWeekly)}</div>
                </div>
                <div>
                  <div className="text-slate-400">Contract</div>
                  <div className="font-mono-num font-bold text-white">{player.contractYearsLeft} yr(s)</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {page === 2 && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                ['Apps', String(player.seasonStats.appearances)],
                ['Starts', String(player.seasonStats.starts)],
                ['Minutes', String(player.seasonStats.minutes)],
                ['Avg Rating', player.seasonStats.avgRating > 0 ? player.seasonStats.avgRating.toFixed(2) : '-'],
                ['Goals', String(player.seasonStats.goals)],
                ['Assists', String(player.seasonStats.assists)],
                ['Clean Sheets', String(player.seasonStats.cleanSheets)],
                ['Yel / Red', `${player.seasonStats.yellowCards} / ${player.seasonStats.redCards}`],
              ].map(([label, val]) => (
                <div key={label} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
                  <div className="font-mono-num text-sm font-extrabold text-white mt-0.5">{val}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-white/10 bg-black/25 p-3 space-y-2 text-xs">
              <div className="text-[11px] font-semibold text-slate-300">Recent Match Ratings</div>
              {player.recentRatings.length === 0 ? (
                <div className="text-slate-400 text-[11px]">No competitive match ratings recorded yet.</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {player.recentRatings.map((r, i) => (
                    <span
                      key={i}
                      className={`rounded-md px-2 py-1 font-mono-num text-[11px] font-bold ${
                        r >= 7.5
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : r >= 6.5
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                            : 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                      }`}
                    >
                      {r.toFixed(1)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer: Pagination Dots + Full Profile CTA */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((prev) => ((prev + 2) % 3) as 0 | 1 | 2)}
            aria-label="Previous inspector page"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 hover:border-white/40 hover:text-white transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-1.5 px-1">
            {[
              { idx: 0 as const, title: 'Overview & PlayStyles' },
              { idx: 1 as const, title: 'Detailed Attributes & Dev' },
              { idx: 2 as const, title: 'Season Performance' },
            ].map((dot) => (
              <button
                key={dot.idx}
                type="button"
                title={dot.title}
                onClick={() => setPage(dot.idx)}
                className={`h-2 rounded-full transition-all ${
                  page === dot.idx
                    ? 'w-4 bg-white'
                    : 'w-2 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPage((prev) => ((prev + 1) % 3) as 0 | 1 | 2)}
            aria-label="Next inspector page"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 hover:border-white/40 hover:text-white transition"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenFullProfile(player)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.08] px-3 py-1.5 text-xs font-bold text-white hover:bg-white/[0.16] transition"
        >
          <Eye className="h-3.5 w-3.5" />
          Full Profile
        </button>
      </div>
    </div>
  );
};
