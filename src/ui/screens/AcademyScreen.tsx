import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  GraduationCap,
  Sparkles,
  Star,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { canPlayBiMonthlyRushTournament } from '../../core-domain/academy-ecosystem';
import { getDatapackStarRating } from '../../core-domain/datapack-ui-bridge';
import {
  getDevelopmentPlanForPlayer,
  getDevelopmentPlansForPosition,
} from '../../core-domain/development-plans';
import { PLAYSTYLES_CATALOG } from '../../core-domain/playstyles';
import { SCOUTABLE_COUNTRIES, getPotentialTag } from '../../core-domain/spawning';
import {
  CareerState,
  Player,
  Position,
  YouthScout,
  getPositionGroup,
} from '../../core-domain/types';
import {
  NATION_YOUTH_RATINGS,
  getScoutMonthlyOperatingCost,
} from '../../core-domain/youth-scouting';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PlayStyleIcon } from '../components/PlayStyleIcon';
import { AuraButton, FcViewTransition } from '../components/motion';
import { formatMoney, getPositionBadgeClasses } from '../utils/format';
import { computeScoutProgress } from '../utils/transfer-hub-helpers';

type AcademySection = 'menu' | 'squad' | 'scouts' | 'development';

const ALL_POSITIONS: Position[] = [
  'GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST',
];

interface AcademyScreenProps {
  state: CareerState;
  initialSection?: AcademySection;
  onInspectPlayer: (player: Player) => void;
  onUpdateScout: (
    scoutId: string,
    patch: Partial<Pick<YouthScout, 'assignedCountry' | 'targetPositions' | 'targetRoles' | 'active'>>
  ) => void;
  onHireScout?: (candidateId: string) => { ok: boolean; message: string };
  onFireScout?: (scoutId: string) => void;
  onPlayRushTournament?: () => { ok: boolean; message: string };
  onPromoteProspect: (prospectId: string) => void;
  onReleaseProspect: (prospectId: string) => void;
  onUpdateDevelopmentPlan?: (playerId: string, planId: string) => void;
}

const StarRatingRow: React.FC<{ count: number }> = ({ count }) => (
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

export const AcademyScreen: React.FC<AcademyScreenProps> = ({
  state,
  initialSection = 'menu',
  onInspectPlayer,
  onUpdateScout,
  onHireScout,
  onFireScout,
  onPlayRushTournament,
  onPromoteProspect,
  onReleaseProspect,
  onUpdateDevelopmentPlan,
}) => {
  const userClub = state.clubs[state.userClubId];
  const reserveClub = userClub.reserveClubId ? state.clubs[userClub.reserveClubId] : undefined;
  const acad = state.youthAcademy;

  const [section, setSection] = useState<AcademySection>(initialSection);
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const prospects = useMemo(
    () =>
      [...(acad?.prospects ?? [])].sort(
        (a, b) => b.estimatedPotMax - a.estimatedPotMax || b.player.baselineOvr - a.player.baselineOvr
      ),
    [acad?.prospects]
  );

  const youthPosBreakdown = useMemo(() => {
    const counts = { FWD: 0, MID: 0, DEF: 0, GK: 0 };
    for (const pr of prospects) {
      counts[getPositionGroup(pr.player.primaryPosition)]++;
    }
    return counts;
  }, [prospects]);

  const rushStatus = useMemo(
    () =>
      acad
        ? canPlayBiMonthlyRushTournament(acad, state.currentDate)
        : { available: false, reason: 'Unavailable' },
    [acad, state.currentDate]
  );

  const selectedProspect =
    prospects.find((p) => p.id === selectedProspectId) ?? prospects[0] ?? null;

  const toggleScoutTargetPosition = (scout: YouthScout, pos: Position) => {
    const exists = scout.targetPositions.includes(pos);
    const next = exists
      ? scout.targetPositions.filter((p) => p !== pos)
      : scout.targetPositions.length >= 4
        ? [...scout.targetPositions.slice(1), pos]
        : [...scout.targetPositions, pos];
    onUpdateScout(scout.id, { targetPositions: next });
  };

  if (section === 'menu') {
    const activeScouts = acad?.scouts.filter((s) => s.active).length ?? 0;
    const cards: FcHubCardItem[] = [
      {
        id: 'squad',
        title: 'Youth Squad',
        subtitle: `${prospects.length} Prospects • ATT ${youthPosBreakdown.FWD} • MID ${youthPosBreakdown.MID} • DEF ${youthPosBreakdown.DEF}`,
        ctaLabel: 'Enter Youth Squad',
        preview: (
          <div className="w-full space-y-2.5 text-left">
            {prospects.slice(0, 3).map((pr) => (
              <div
                key={pr.id}
                className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 last:border-b-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PlayerAvatar player={pr.player} size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {pr.player.firstName.charAt(0)}. {pr.player.lastName}
                    </div>
                    <div className="text-[10.5px] text-teal-300 font-mono-num">
                      {pr.player.primaryPosition} • POT {pr.estimatedPotMin}-{pr.estimatedPotMax}
                    </div>
                  </div>
                </div>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/25 font-mono-num text-xs font-bold text-white shrink-0">
                  {pr.player.baselineOvr}
                </span>
              </div>
            ))}
            {prospects.length === 0 && (
              <div className="text-xs text-slate-400 text-center py-6">
                No youth prospects scouted yet.
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'scouts',
        title: 'Scout Network',
        subtitle: `${activeScouts}/${acad?.scouts.length ?? 0} Active Scouts`,
        ctaLabel: 'Enter Scout Network',
        preview: (
          <div className="w-full flex items-center justify-center">
            <Users className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
          </div>
        ),
      },
      {
        id: 'development',
        title: 'Development Plans',
        subtitle: 'Growth & Position Paths',
        ctaLabel: 'Enter Development Plans',
        preview: (
          <div className="w-full flex items-center justify-center">
            <TrendingUp className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
          </div>
        ),
      },
    ];

    return (
      <FcViewTransition viewKey="menu">
        <FcHubMenuCarousel
          items={cards}
          onEnter={(id) => setSection(id as AcademySection)}
        />
      </FcViewTransition>
    );
  }

  return (
    <FcViewTransition viewKey={section}>
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Clean Borderless Sub-Navigation Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSection('menu')}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Academy
          </button>
          <span className="font-display text-lg font-bold text-white">
            {section === 'squad'
              ? 'Youth Squad'
              : section === 'scouts'
                ? 'Scout Network'
                : 'Development Plans'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-slate-300">
          <span>
            ATT <strong className="text-sky-300">{youthPosBreakdown.FWD}</strong> • MID{' '}
            <strong className="text-emerald-300">{youthPosBreakdown.MID}</strong> • DEF{' '}
            <strong className="text-amber-300">{youthPosBreakdown.DEF}</strong> • GK{' '}
            <strong className="text-white">{youthPosBreakdown.GK}</strong>
          </span>
          {section === 'squad' && onPlayRushTournament && (
            <AuraButton
              disabled={!rushStatus.available}
              title={rushStatus.reason}
              onClick={() => {
                const res = onPlayRushTournament();
                setFeedback(res.message);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-teal-400 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-teal-300 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              5v5 Youth Rush
            </AuraButton>
          )}
        </div>
      </div>

      {feedback && (
        <div className="shrink-0 rounded-xl bg-teal-500/15 px-3.5 py-2 text-xs font-semibold text-teal-200">
          {feedback}
        </div>
      )}

      {/* VIEW 1: YOUTH SQUAD (FC 26 List + Player Info Card) */}
      {section === 'squad' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 pb-panel p-3.5 flex flex-col min-h-0">
            <div className="shrink-0 grid grid-cols-[44px_1fr_44px_54px_82px_1fr] items-center px-3 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
              <span>Pos</span>
              <span>Name</span>
              <span className="text-center">Age</span>
              <span className="text-center">OVR</span>
              <span className="text-center">POT</span>
              <span className="text-right">Plan / Action</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
              {prospects.map((pr) => {
                const p = pr.player;
                const isSel = selectedProspect?.id === pr.id;
                const plan = getDevelopmentPlanForPlayer(p);
                return (
                  <div
                    key={pr.id}
                    onClick={() => setSelectedProspectId(pr.id)}
                    className={`grid grid-cols-[44px_1fr_44px_54px_82px_1fr] items-center px-3 py-2 rounded-lg cursor-pointer transition text-xs ${
                      isSel ? 'fc-selected-card' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                        p.primaryPosition
                      )}`}
                    >
                      {p.primaryPosition}
                    </span>
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <PlayerAvatar player={p} size="xs" />
                      <span className="font-semibold text-white truncate">
                        {p.firstName.charAt(0)}. {p.lastName}
                      </span>
                    </div>
                    <span className="text-center font-mono-num text-slate-300">{p.age}</span>
                    <span className="text-center font-mono-num font-bold text-amber-300">
                      {p.baselineOvr}
                    </span>
                    <span className="text-center font-mono-num font-bold text-teal-300">
                      {pr.estimatedPotMin}-{pr.estimatedPotMax}
                    </span>
                    <div className="flex items-center justify-end gap-1.5 min-w-0">
                      <span className="hidden xl:inline text-[10.5px] text-slate-400 truncate max-w-[100px]">
                        {plan.label}
                      </span>
                      <button
                        type="button"
                        disabled={p.age < 16}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPromoteProspect(pr.id);
                        }}
                        title={
                          p.age < 16
                            ? 'Must be 16+ to promote'
                            : reserveClub
                              ? `Promote to ${reserveClub.shortName}`
                              : 'Promote to First Team'
                        }
                        className="rounded-lg bg-teal-400 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-teal-300 disabled:opacity-35"
                      >
                        Promote
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReleaseProspect(pr.id);
                        }}
                        className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30"
                      >
                        Release
                      </button>
                    </div>
                  </div>
                );
              })}
              {prospects.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  No talents in the Youth Academy right now. Activate your scouts in Scout Network.
                </div>
              )}
            </div>
          </div>

          {/* Right: FC 26 Youth Player Info Card */}
          <div className="lg:col-span-5 pb-panel p-5 flex flex-col justify-between min-h-0">
            {selectedProspect ? (
              (() => {
                const p = selectedProspect.player;
                const potTag = getPotentialTag(p);
                const starMeta = getDatapackStarRating(p.baselineOvr);
                const plan = getDevelopmentPlanForPlayer(p);
                const devPct = Math.max(4, Math.min(100, Math.round((p.growthProgress ?? 0) * 100)));
                const etaWeeks = Math.max(1, Math.round((1 - (p.growthProgress ?? 0)) * 18));

                return (
                  <>
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-emerald-400/50">
                        <div className="flex items-center gap-3 min-w-0">
                          <PlayerAvatar player={p} variant="cutout" size="inspector" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono-num text-2xl font-black text-amber-300">
                                {p.baselineOvr}
                              </span>
                              <span className="text-xs font-bold text-slate-300">
                                | {p.primaryPosition}
                              </span>
                              <span className="font-mono-num text-[10.5px] font-bold text-amber-300">
                                {starMeta.label}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">{p.firstName}</div>
                            <h3 className="font-display text-2xl font-bold uppercase text-white leading-none truncate">
                              {p.lastName}
                            </h3>
                          </div>
                        </div>
                        {potTag && (
                          <span className="rounded-md bg-teal-400/15 px-2 py-1 text-[10px] font-bold text-teal-200 shrink-0">
                            {potTag}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400">Potential</div>
                          <div className="font-mono-num font-bold text-teal-300">
                            {selectedProspect.estimatedPotMin}-{selectedProspect.estimatedPotMax}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Age</div>
                          <div className="font-mono-num font-bold text-white">{p.age}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Height</div>
                          <div className="font-mono-num font-bold text-white">{p.heightCm} cm</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Pref. Foot</div>
                          <div className="font-bold text-white">{p.preferredFoot}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-xs pt-2 border-t border-white/10">
                        {(
                          [
                            ['Pace', p.attributes.pace],
                            ['Shooting', p.attributes.shooting],
                            ['Passing', p.attributes.passing],
                            ['Dribbling', p.attributes.dribbling],
                            ['Defending', p.attributes.defending],
                            ['Physical', p.attributes.physical],
                          ] as [string, number][]
                        ).map(([lbl, val]) => (
                          <div key={lbl} className="flex items-center justify-between">
                            <span className="text-slate-300">{lbl}</span>
                            <span className="font-mono-num font-bold text-white">{val}</span>
                          </div>
                        ))}
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-slate-300">Skill Moves</span>
                          <StarRatingRow count={p.skillMoves} />
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-slate-300">Weak Foot</span>
                          <StarRatingRow count={p.weakFoot} />
                        </div>
                      </div>

                      {p.playStyles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                          {p.playStyles.slice(0, 6).map((ps) => (
                            <span
                              key={ps.id}
                              className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200"
                            >
                              <PlayStyleIcon playStyleId={ps.id} className="h-3 w-3" />
                              {PLAYSTYLES_CATALOG[ps.id].name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Development Plan</span>
                        <span className="font-bold text-white">{plan.label}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono-num">
                        <span className="font-bold text-white">{p.baselineOvr}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-teal-400 to-sky-400"
                            style={{ width: `${devPct}%` }}
                          />
                        </div>
                        <span className="font-bold text-teal-300">{p.baselineOvr + 1}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>ETA: {etaWeeks} weeks • {p.growthProfile}</span>
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p)}
                          className="font-bold text-teal-300 hover:text-teal-200"
                        >
                          Full Profile →
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                Select a youth prospect to inspect their FC 26 profile.
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: SCOUT NETWORK */}
      {section === 'scouts' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(acad?.scouts ?? []).map((scout) => {
              const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
              const monthlyCost =
                scout.monthlyOperatingCost ??
                getScoutMonthlyOperatingCost(
                  scout.experience,
                  scout.assignedCountry,
                  userLeague?.country
                );
              const { progressPct } = computeScoutProgress(
                scout,
                state.currentDate,
                (acad?.prospects ?? []).length
              );
              return (
                <div key={scout.id} className="pb-panel p-5 space-y-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-lg font-bold text-white">
                        {scout.name}
                      </div>
                      <div className="text-[11px] text-teal-300 font-semibold">
                        {scout.active ? 'Scouting in progress' : 'Scout Paused'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateScout(scout.id, { active: !scout.active })}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          scout.active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {scout.active ? 'Active' : 'Paused'}
                      </button>
                      {onFireScout && (
                        <button
                          type="button"
                          onClick={() => onFireScout(scout.id)}
                          className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                        >
                          Release
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 py-2 border-y border-white/10">
                    <div>
                      <div className="text-[10px] text-slate-400">Experience</div>
                      <StarRatingRow count={scout.experience} />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Judgement</div>
                      <StarRatingRow count={scout.judgement} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Mission Progress</span>
                      <span className="font-mono-num font-bold text-teal-300">
                        {progressPct}% • {formatMoney(monthlyCost)}/mo
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-400"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Location</span>
                    <select
                      value={scout.assignedCountry}
                      onChange={(e) => onUpdateScout(scout.id, { assignedCountry: e.target.value })}
                      className="w-full rounded-xl bg-slate-950 px-3 py-2 text-xs text-white outline-none"
                    >
                      {SCOUTABLE_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c} ({Math.round((NATION_YOUTH_RATINGS[c] ?? 0.5) * 100)})
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Target Positions (max 4)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {ALL_POSITIONS.map((pos) => {
                        const selected = scout.targetPositions.includes(pos);
                        return (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => toggleScoutTargetPosition(scout, pos)}
                            className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold transition ${
                              selected
                                ? 'bg-teal-400 text-slate-950'
                                : 'bg-slate-950/70 text-slate-400 hover:text-white'
                            }`}
                          >
                            {pos}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {(acad?.scoutMarket?.length ?? 0) > 0 && (acad?.scouts.length ?? 0) < 3 && onHireScout && (
            <div className="pb-panel p-4 space-y-2.5">
              <div className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-white" />
                Hire Youth Scout
              </div>
              <div className="flex flex-wrap gap-2">
                {acad!.scoutMarket!.slice(0, 6).map((cand) => {
                  const clubRep10k = Math.round(userClub.prestige * 100);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      disabled={
                        clubRep10k < cand.minClubRep10k ||
                        userClub.finances.balance < cand.hireCost
                      }
                      onClick={() => setFeedback(onHireScout(cand.id).message)}
                      className="rounded-xl bg-slate-950/75 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-400/20 disabled:opacity-40 transition"
                    >
                      {cand.name} (Exp ★{cand.experience} / Jud ★{cand.judgement}) •{' '}
                      {formatMoney(cand.hireCost)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: YOUTH DEVELOPMENT PLANS */}
      {section === 'development' && (
        <div className="flex-1 min-h-0 pb-panel p-4 flex flex-col">
          <div className="shrink-0 grid grid-cols-[48px_1fr_50px_64px_90px_190px_1fr] items-center px-3 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
            <span>Pos</span>
            <span>Talent</span>
            <span className="text-center">Age</span>
            <span className="text-center">OVR</span>
            <span className="text-center">POT</span>
            <span>Development Plan</span>
            <span className="text-right">Next Level Progress</span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
            {prospects.map((pr) => {
              const p = pr.player;
              const activePlan = getDevelopmentPlanForPlayer(p);
              const plans = getDevelopmentPlansForPosition(p.primaryPosition);
              const devPct = Math.max(4, Math.min(100, Math.round((p.growthProgress ?? 0) * 100)));
              const etaWeeks = Math.max(1, Math.round((1 - (p.growthProgress ?? 0)) * 18));
              return (
                <div
                  key={pr.id}
                  className="grid grid-cols-[48px_1fr_50px_64px_90px_190px_1fr] items-center px-3 py-2.5 text-xs gap-2"
                >
                  <span
                    className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                      p.primaryPosition
                    )}`}
                  >
                    {p.primaryPosition}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {p.firstName} {p.lastName}
                    </div>
                    <div className="text-[10px] text-slate-400">{p.growthProfile}</div>
                  </div>
                  <span className="text-center font-mono-num text-slate-300">{p.age}</span>
                  <span className="text-center font-mono-num font-bold text-amber-300">
                    {p.baselineOvr}
                  </span>
                  <span className="text-center font-mono-num font-bold text-teal-300">
                    {pr.estimatedPotMin}-{pr.estimatedPotMax}
                  </span>
                  <select
                    aria-label={`Development plan for ${p.lastName}`}
                    value={activePlan.id}
                    onChange={(e) => onUpdateDevelopmentPlan?.(p.id, e.target.value)}
                    className="rounded-lg bg-slate-950 px-2 py-1.5 text-[11px] font-semibold text-white outline-none"
                  >
                    {plans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-end gap-2 font-mono-num">
                    <div className="w-28 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-400 to-sky-400"
                        style={{ width: `${devPct}%` }}
                      />
                    </div>
                    <span className="text-[10.5px] font-bold text-teal-300 w-10 text-right">
                      {etaWeeks}w
                    </span>
                  </div>
                </div>
              );
            })}
            {prospects.length === 0 && (
              <div className="py-12 text-center text-xs text-slate-400">
                <GraduationCap className="h-8 w-8 mx-auto mb-2 text-slate-500" />
                No youth prospects available for development plans.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    </FcViewTransition>
  );
};
