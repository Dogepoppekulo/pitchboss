import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import {
  UefaRegistrationWindow,
  buildDefaultUefaListA,
  computePlayerAnnualUefaCost,
  evaluateUefaSquadRegistration,
  isPlayerAssocTrained,
  isPlayerClubTrained,
  isPlayerUefaListBExempt,
} from '../../core-domain/ffp-agreements';
import { CareerState, Player } from '../../core-domain/types';
import { PlayerDisciplinaryState } from '../../core-domain/uefa-ruleset';
import { formatMoney, getPositionBadgeClasses } from '../utils/format';
import { NativeDialog } from './NativeDialog';

interface UefaRegistrationModalProps {
  open: boolean;
  state: CareerState;
  onClose: () => void;
  onSubmitRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
}

type FilterMode = 'ALL' | 'LIST_A' | 'LIST_B' | 'GK' | 'HOMEGROWN';

export const UefaRegistrationModal: React.FC<UefaRegistrationModalProps> = ({
  open,
  state,
  onClose,
  onSubmitRegistration,
}) => {
  const club = state.clubs[state.userClubId];
  const league = state.leagues.find((l) => l.id === club.leagueId);
  const clubPlayers = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === club.id)
        .sort((a, b) => b.baselineOvr - a.baselineOvr),
    [state.players, club.id]
  );

  const month = Number(state.currentDate.slice(5, 7));
  const defaultWindow: UefaRegistrationWindow =
    month === 1 || month === 2 ? 'FEBRUARY' : 'SEPTEMBER';

  const [windowMode, setWindowMode] = useState<UefaRegistrationWindow>(defaultWindow);
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [selectedListA, setSelectedListA] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setWindowMode(month === 1 || month === 2 ? 'FEBRUARY' : 'SEPTEMBER');
    const existing =
      club.uefaSquadRegistration?.listAPlayerIds ??
      club.financialLedger?.previousUefaListAPlayerIds;
    const validExisting = (existing ?? []).filter((id) =>
      clubPlayers.some((p) => p.id === id)
    );
    setSelectedListA(
      validExisting.length > 0 ? validExisting : buildDefaultUefaListA(clubPlayers, league)
    );
    setFeedback(null);
  }, [open, club.id]);

  const userEuroCup = useMemo(() => {
    return state.cups.find(
      (c) => c.scope === 'European' && c.participatingClubIds.includes(club.id)
    );
  }, [state.cups, club.id]);

  const disciplineMap = useMemo<Record<string, PlayerDisciplinaryState>>(() => {
    return userEuroCup?.disciplineByPlayer ?? {};
  }, [userEuroCup]);

  const validation = useMemo(
    () =>
      evaluateUefaSquadRegistration(
        club,
        clubPlayers,
        selectedListA,
        league,
        windowMode,
        state.currentDate
      ),
    [club, clubPlayers, selectedListA, league, windowMode, state.currentDate]
  );

  const listASet = useMemo(() => new Set(validation.listAPlayerIds), [validation.listAPlayerIds]);
  const listBSet = useMemo(
    () => new Set(validation.listBEligibleIds),
    [validation.listBEligibleIds]
  );
  const prevListASet = useMemo(
    () => new Set(club.financialLedger?.previousUefaListAPlayerIds ?? []),
    [club.financialLedger?.previousUefaListAPlayerIds]
  );

  const filteredPlayers = useMemo(() => {
    return clubPlayers.filter((p) => {
      if (filterMode === 'LIST_A') return listASet.has(p.id);
      if (filterMode === 'LIST_B') return listBSet.has(p.id);
      if (filterMode === 'GK') return p.primaryPosition === 'GK';
      if (filterMode === 'HOMEGROWN') {
        return isPlayerClubTrained(p) || isPlayerAssocTrained(p, league?.country);
      }
      return true;
    });
  }, [clubPlayers, filterMode, listASet, listBSet, league?.country]);

  const togglePlayerListA = (player: Player) => {
    setFeedback(null);
    setSelectedListA((prev) =>
      prev.includes(player.id)
        ? prev.filter((id) => id !== player.id)
        : [...prev, player.id]
    );
  };

  const sa = club.settlementAgreement;
  const showTransferBalanceDashboard = Boolean(
    sa?.active && sa.listATransferBalanceRule !== 'NONE'
  );

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title={`UEFA Squad Registration — ${club.shortName}`}
      size="xl"
    >
      <div className="space-y-3 text-xs text-slate-100">
        {/* Header Controls: Window Selector + Auto-Pick */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-white/15 bg-slate-900/90 p-0.5">
            {(
              [
                { id: 'SEPTEMBER', label: 'September • League Phase' },
                { id: 'FEBRUARY', label: 'February • Winter (Max 3)' },
              ] as const
            ).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setWindowMode(w.id);
                  setFeedback(null);
                }}
                className={`rounded-md px-3 py-1 text-[11px] font-bold transition ${
                  windowMode === w.id
                    ? 'bg-teal-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {club.uefaSquadRegistration?.submittedAtISO && (
              <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 tabular-nums">
                Last saved: {club.uefaSquadRegistration.submittedAtISO}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedListA(buildDefaultUefaListA(clubPlayers, league));
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 py-1 text-[11px] font-bold text-slate-100 hover:border-teal-400 transition"
            >
              <Wand2 className="h-3.5 w-3.5 text-teal-300" />
              Auto-Pick Compliant List A
            </button>
          </div>
        </div>

        {/* Real-Time Quotas Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">List A Cap</div>
            <div
              className={`font-mono-num text-base font-extrabold ${
                validation.listACount <= validation.dynamicMaxListACap
                  ? 'text-white'
                  : 'text-rose-400'
              }`}
            >
              {validation.listACount} / {validation.dynamicMaxListACap}
            </div>
            {validation.dynamicMaxListACap < 25 && (
              <div className="text-[10px] text-amber-300">
                Reduced from 25 (-{25 - validation.dynamicMaxListACap} HG)
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Club-Trained</div>
            <div
              className={`font-mono-num text-base font-extrabold ${
                validation.clubTrainedCount >= 4 ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {validation.clubTrainedCount} / 4 min
            </div>
            <div className="text-[10px] text-slate-400">Art. 31.06</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Assoc-Trained</div>
            <div className="font-mono-num text-base font-extrabold text-sky-300">
              {validation.assocTrainedCounted} / 4 max
            </div>
            <div className="text-[10px] text-slate-400">
              HG Quota: {validation.homegrownTotalCounted}/8
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Goalkeepers</div>
            <div
              className={`font-mono-num text-base font-extrabold ${
                validation.gkValid ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              A: {validation.listAGkCount}/2 • A+B: {validation.totalGkCount}/{validation.requiredTotalGk}
            </div>
            <div className="text-[10px] text-slate-400">Min 2 in List A</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              {windowMode === 'FEBRUARY' ? 'Winter Changes' : 'List B (U21)'}
            </div>
            {windowMode === 'FEBRUARY' ? (
              <>
                <div
                  className={`font-mono-num text-base font-extrabold ${
                    validation.winterChangesValid ? 'text-teal-300' : 'text-rose-400'
                  }`}
                >
                  {validation.winterAddedIds.length} / 3
                </div>
                <div className="text-[10px] text-slate-400">New vs Sept List A</div>
              </>
            ) : (
              <>
                <div className="font-mono-num text-base font-extrabold text-teal-300">
                  {validation.listBEligibleIds.length} Unlimited
                </div>
                <div className="text-[10px] text-slate-400">U21 List B Exempt</div>
              </>
            )}
          </div>
        </div>

        {/* Live List A Transfer Balance Dashboard (CFCB Settlement Agreement) */}
        {showTransferBalanceDashboard && (
          <div
            className={`rounded-xl border p-3 space-y-2 ${
              validation.listABalanceValid
                ? 'border-amber-400/35 bg-amber-500/10'
                : 'border-rose-400/50 bg-rose-500/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-white">
                {validation.listABalanceValid ? (
                  <ShieldCheck className="h-4 w-4 text-amber-300" />
                ) : (
                  <Lock className="h-4 w-4 text-rose-300" />
                )}
                <span>
                  CFCB List A Transfer Balance ({sa?.listATransferBalanceRule})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {validation.listACostSavingsMultiplier < 1 && (
                  <span className="rounded-full bg-rose-500/25 border border-rose-400/45 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                    50% Cost Savings Cut (&gt;€10M Breach)
                  </span>
                )}
                {validation.listARestrictionLatent && (
                  <span className="rounded-full bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                    Latent (Outside Europe)
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-[11px]">
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Cost Savings (Exits)</div>
                <div className="font-bold text-emerald-300">
                  +{formatMoney(validation.costSavingsEur)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">New Costs (Incomings)</div>
                <div className="font-bold text-rose-300">
                  -{formatMoney(validation.newCostsEur)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Window Ledger Bal.</div>
                <div className="font-bold text-slate-200">
                  {validation.existingTransferBalanceEur >= 0 ? '+' : '-'}
                  {formatMoney(Math.abs(validation.existingTransferBalanceEur))}
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Net List A Balance</div>
                <div
                  className={`font-extrabold ${
                    validation.netListABalanceEur >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {validation.netListABalanceEur >= 0 ? '+' : '-'}
                  {formatMoney(Math.abs(validation.netListABalanceEur))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: `All (${clubPlayers.length})` },
                { id: 'LIST_A', label: `List A (${validation.listACount})` },
                { id: 'LIST_B', label: `List B U21 (${validation.listBEligibleIds.length})` },
                { id: 'GK', label: 'GK' },
                { id: 'HOMEGROWN', label: 'CT / AT' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  filterMode === f.id
                    ? 'bg-white text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="h-3.5 w-3.5" />
            U21 Club-Trained players left unchecked are auto-registered on List B
          </span>
        </div>

        {/* Bounded Scroll Squad Table */}
        <div className="max-h-[38vh] overflow-y-auto rounded-xl border border-white/10 bg-slate-950/75 divide-y divide-white/5">
          {filteredPlayers.map((p) => {
            const inA = listASet.has(p.id);
            const exemptB = isPlayerUefaListBExempt(p);
            const isCT = isPlayerClubTrained(p);
            const isAT = isPlayerAssocTrained(p, league?.country);
            const disc = disciplineMap[p.id];
            const annualCost = computePlayerAnnualUefaCost(p);
            const isNewVsPrev = inA && !prevListASet.has(p.id);
            const isRemovedFromPrev = !inA && prevListASet.has(p.id);

            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-white/[0.04] transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                      p.primaryPosition
                    )}`}
                  >
                    {p.primaryPosition}
                  </span>
                  <span className="font-mono-num w-6 text-center font-extrabold text-white">
                    {p.baselineOvr}
                  </span>
                  <span className="truncate font-semibold text-white">
                    {p.firstName} {p.lastName}
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400">({p.age})</span>

                  {isCT && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      CT
                    </span>
                  )}
                  {isAT && (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                      AT
                    </span>
                  )}
                  {exemptB && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-200">
                      <Sparkles className="h-2.5 w-2.5" />
                      U21 List B Exempt
                    </span>
                  )}
                  {p.injuredWeeks > 0 && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 font-mono-num">
                      INJ {p.injuredDays ?? p.injuredWeeks * 7}d
                    </span>
                  )}
                  {(p.suspendedMatches > 0 || (disc?.pendingSuspensionMatches ?? 0) > 0) && (
                    <span className="rounded bg-rose-600/30 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 font-mono-num">
                      SUS {(disc?.pendingSuspensionMatches ?? 0) || p.suspendedMatches}m
                    </span>
                  )}
                  {disc && disc.yellowCardsActive > 0 && disc.pendingSuspensionMatches === 0 && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 font-mono-num">
                      YC {disc.yellowCardsActive}/3
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline font-mono-num text-[11px] text-slate-400">
                    {formatMoney(annualCost)}/yr
                  </span>
                  {isNewVsPrev && (
                    <span className="text-[10px] font-bold text-amber-300">+New</span>
                  )}
                  {isRemovedFromPrev && (
                    <span className="text-[10px] font-bold text-emerald-300">Saved</span>
                  )}
                  <button
                    type="button"
                    onClick={() => togglePlayerListA(p)}
                    className={`min-w-[84px] rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                      inA
                        ? 'bg-teal-400 text-slate-950 hover:bg-teal-300'
                        : exemptB
                          ? 'bg-teal-500/20 text-teal-200 border border-teal-400/35 hover:bg-teal-500/30'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {inA ? 'List A' : exemptB ? 'List B' : 'Excluded'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Validation Errors & Warnings */}
        {validation.errors.length > 0 && (
          <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2 space-y-1 text-[11px] text-rose-200">
            {validation.errors.map((err, i) => (
              <div key={i} className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
        {validation.errors.length === 0 && validation.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 space-y-1 text-[11px] text-amber-200">
            {validation.warnings.map((w, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
        {feedback && (
          <div
            className={`rounded-xl px-3 py-2 text-[11px] font-bold flex items-center gap-1.5 ${
              feedback.ok
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/35'
                : 'bg-rose-500/15 text-rose-200 border border-rose-400/35'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:text-white transition"
          >
            Close
          </button>
          {onSubmitRegistration && (
            <button
              type="button"
              disabled={!validation.canSubmit}
              onClick={() => {
                const res = onSubmitRegistration(validation.listAPlayerIds, windowMode);
                setFeedback({ ok: res.ok, text: res.message });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-teal-300 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {!validation.canSubmit && <Lock className="h-3.5 w-3.5" />}
              Confirm UEFA List A / B
            </button>
          )}
        </div>
      </div>
    </NativeDialog>
  );
};
