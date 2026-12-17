import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, Handshake, Scale, ShieldCheck } from 'lucide-react';
import {
  GentlemanAgreementType,
  evaluateClfsrCompliance,
  getAgreementLabel,
} from '../../core-domain/ffp-agreements';
import { CareerState } from '../../core-domain/types';
import { formatMoney } from '../utils/format';

interface FfpCompliancePanelProps {
  state: CareerState;
  onCreateAgreement?: (input: {
    type: GentlemanAgreementType;
    targetPlayerId?: string;
    agreedPriceEur?: number;
    minMinutesShareRatio?: number;
  }) => { ok: boolean; message: string };
  onInjectEquity?: (amountEur: number) => { ok: boolean; message: string };
}

export const FfpCompliancePanel: React.FC<FfpCompliancePanelProps> = ({
  state,
  onCreateAgreement,
  onInjectEquity,
}) => {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
  const userSquad = useMemo(
    () => Object.values(state.players).filter((p) => p.clubId === userClub.id),
    [state.players, userClub.id]
  );

  const snapshot = useMemo(
    () => evaluateClfsrCompliance(userClub, userSquad, userLeague, state.currentDate),
    [userClub, userSquad, userLeague, state.currentDate]
  );

  const [agType, setAgType] = useState<GentlemanAgreementType>('VERBAL_EXIT_PRICE');
  const [agPlayerId, setAgPlayerId] = useState<string>(userSquad[0]?.id ?? '');
  const [agPriceM, setAgPriceM] = useState<number>(45);
  const [agMinsPct, setAgMinsPct] = useState<number>(60);
  const [panelMsg, setPanelMsg] = useState<string>('');

  const cfcbClubs = useMemo(() => {
    return Object.values(state.clubs)
      .filter((c) => Boolean(c.settlementAgreement?.active || (c.uefaExclusionPendingSeasons ?? 0) > 0))
      .sort((a, b) => (b.prestige ?? 0) - (a.prestige ?? 0));
  }, [state.clubs]);

  const clubAgreements = useMemo(() => {
    return (state.gentlemanAgreements ?? []).filter(
      (ag) => ag.clubId === userClub.id || ag.counterpartyClubId === userClub.id
    );
  }, [state.gentlemanAgreements, userClub.id]);

  const sa = userClub.settlementAgreement;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
      {panelMsg && (
        <div className="rounded-xl border border-teal-400/35 bg-teal-500/10 px-3 py-2 text-xs font-semibold text-teal-200">
          {panelMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* 1. Stability & Settlement Agreement Panel */}
        <div className="lg:col-span-6 pb-panel p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-sky-300" />
              CLFSR Stability &amp; Settlement
            </h3>
            <span className="font-mono-num text-[11px] font-bold text-amber-300">
              30 Jun Close: {snapshot.daysToJune30Close}d
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-950/60 p-2.5">
              <div className="text-[11px] text-slate-400">3Y Football Earnings</div>
              <div
                className={`font-mono-num text-lg font-bold ${
                  snapshot.stabilityCompliant ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {snapshot.footballEarnings3yEur >= 0 ? '+' : '-'}
                {formatMoney(Math.abs(snapshot.footballEarnings3yEur))}
              </div>
              <div className="text-[11px] text-slate-400">
                Max Deficit: -{formatMoney(snapshot.stabilityAllowedDeficitEur)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5">
              <div className="text-[11px] text-slate-400">3Y Owner Equity</div>
              <div className="font-mono-num text-lg font-bold text-cyan-300">
                {formatMoney(snapshot.equityInjections3yEur)}
              </div>
              {onInjectEquity && (
                <button
                  type="button"
                  onClick={() => {
                    const res = onInjectEquity(10_000_000);
                    setPanelMsg(res.message);
                  }}
                  className="mt-1 rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                >
                  +€10M Equity (Stability only)
                </button>
              )}
            </div>
          </div>

          {sa?.active ? (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between font-bold text-amber-200">
                <span className="flex items-center gap-1.5">
                  <FileWarning className="h-4 w-4" />
                  Active CFCB Settlement Agreement ({sa.durationYears}Y)
                </span>
                <span className="font-mono-num">Year {sa.currentSeasonIndex + 1}/{sa.durationYears}</span>
              </div>
              <div className="text-[11px] text-slate-200">{sa.summaryNote}</div>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono-num text-[11px]">
                <div>
                  <span className="text-slate-400 block">Cond. Fine</span>
                  <strong className="text-white">{formatMoney(sa.conditionalFineRemainingEur)}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">List A Rule</span>
                  <strong className="text-amber-300">
                    {sa.listATransferBalanceRule}
                    {snapshot.listARestrictionLatent ? ' (Latent)' : ''}
                    {snapshot.listACostSavingsMultiplier < 1 ? ' • 50% Cut' : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">List A Bal.</span>
                  <strong className={snapshot.listABalanceEur >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {formatMoney(snapshot.listABalanceEur)}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3 py-2 flex items-center gap-2 text-emerald-200 text-xs font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              No active CFCB Settlement Agreement on this club.
            </div>
          )}
        </div>

        {/* 2. SCR Edition 2026 & Solvency Monitor */}
        <div className="lg:col-span-6 pb-panel p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-300" />
              {state.databaseSeason === '00' || state.databaseSeason === '05'
                ? 'Pre-FFP Financial Monitor'
                : 'SCR Edition 2026 & Solvency'}
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                snapshot.isExemptUnder30mStaff
                  ? 'bg-slate-800 text-slate-300'
                  : snapshot.significantScrBreach
                    ? 'bg-rose-500/25 text-rose-200'
                    : snapshot.scrMitigatedByFootballEarningsSurplus
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : snapshot.scrPct <= 70
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {snapshot.isExemptUnder30mStaff
                ? `Exempt (<€30M Staff) • ${snapshot.scrPct}%`
                : snapshot.scrMitigatedByFootballEarningsSurplus
                  ? `SCR ${snapshot.scrPct}% • Mitigated (FE Surplus)`
                  : `SCR ${snapshot.scrPct}% / 70%`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-slate-950/60 p-2.5 space-y-1">
              <div className="font-bold text-slate-300">12m Numerator ({formatMoney(snapshot.numeratorEur)})</div>
              <div className="flex justify-between text-slate-400">
                <span>Player Wages</span>
                <span className="font-mono-num text-white">{formatMoney(snapshot.playerWages12mEur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Head Coach</span>
                <span className="font-mono-num text-white">{formatMoney(snapshot.headCoachWage12mEur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>5Y Amortization</span>
                <span className="font-mono-num text-white">{formatMoney(snapshot.amortization12mEur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Agent + Net Loans</span>
                <span className="font-mono-num text-white">
                  {formatMoney(snapshot.agentFees12mEur + snapshot.netLoanBalance12mEur)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/60 p-2.5 space-y-1">
              <div className="font-bold text-slate-300">Denominator ({formatMoney(snapshot.denominatorEur)})</div>
              <div className="flex justify-between text-slate-400">
                <span>12m Operating Rev</span>
                <span className="font-mono-num text-white">{formatMoney(snapshot.operatingRevenue12mEur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>36m Trading / 3</span>
                <span className="font-mono-num text-emerald-300">{formatMoney(snapshot.tradingComponent36mDiv3Eur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>36m Impairment / 3</span>
                <span className="font-mono-num text-rose-300">-{formatMoney(snapshot.impairment36mDiv3Eur)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Solvency (15 Jul/Oct/Jan)</span>
                <span className={snapshot.solvencyOk ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>
                  {snapshot.solvencyOk ? 'No Overdue' : formatMoney(snapshot.overduePayablesEur)}
                </span>
              </div>
            </div>
          </div>

          {snapshot.domesticPlScrPct !== null && (
            <div
              className={`text-[11px] rounded-lg px-2.5 py-1.5 flex items-center justify-between ${
                snapshot.domesticPlStatus === 'CRITICAL_BREACH'
                  ? 'text-rose-200 bg-rose-500/15'
                  : snapshot.domesticPlStatus === 'LUXURY_WARNING'
                    ? 'text-amber-200 bg-amber-500/15'
                    : 'text-sky-200 bg-sky-500/10'
              }`}
            >
              <span>
                Premier League Dual SCR: <strong className="font-mono-num">{snapshot.domesticPlScrPct}%</strong> (85% / 115%)
              </span>
              <span className="font-extrabold uppercase">{snapshot.domesticPlStatus?.replace('_', ' ')}</span>
            </div>
          )}
        </div>
      </div>

      {/* 3. Gentleman's Agreements + 2027 CFCB Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-6 pb-panel p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <Handshake className="h-4 w-4 text-emerald-300" />
              Gentleman&apos;s Agreements ({clubAgreements.length})
            </h3>
          </div>

          {onCreateAgreement && userSquad.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-950/55 p-2">
              <select
                value={agType}
                onChange={(e) => setAgType(e.target.value as GentlemanAgreementType)}
                className="rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-[11px] text-white"
              >
                <option value="VERBAL_EXIT_PRICE">Verbal Exit Price</option>
                <option value="PLAYING_TIME_FLOOR">Playing Time Floor</option>
                <option value="RENEWAL_COMMITMENT">Renewal Commitment</option>
              </select>
              <select
                value={agPlayerId}
                onChange={(e) => setAgPlayerId(e.target.value)}
                className="rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-[11px] text-white max-w-[140px]"
              >
                {userSquad.slice(0, 22).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.lastName} ({p.primaryPosition})
                  </option>
                ))}
              </select>
              {agType === 'VERBAL_EXIT_PRICE' && (
                <input
                  type="number"
                  min={1}
                  max={250}
                  value={agPriceM}
                  onChange={(e) => setAgPriceM(Number(e.target.value))}
                  className="w-16 rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-[11px] text-white font-mono-num"
                  title="Agreed exit price (€M)"
                />
              )}
              {agType === 'PLAYING_TIME_FLOOR' && (
                <input
                  type="number"
                  min={20}
                  max={90}
                  value={agMinsPct}
                  onChange={(e) => setAgMinsPct(Number(e.target.value))}
                  className="w-16 rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-[11px] text-white font-mono-num"
                  title="Min minutes %"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  const res = onCreateAgreement({
                    type: agType,
                    targetPlayerId: agPlayerId,
                    agreedPriceEur: agType === 'VERBAL_EXIT_PRICE' ? agPriceM * 1_000_000 : undefined,
                    minMinutesShareRatio: agType === 'PLAYING_TIME_FLOOR' ? agMinsPct / 100 : undefined,
                  });
                  setPanelMsg(res.message);
                }}
                className="rounded-lg bg-teal-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-teal-300"
              >
                Add Promise
              </button>
            </div>
          )}

          <div className="space-y-1.5 max-h-[170px] overflow-y-auto pr-1">
            {clubAgreements.length === 0 ? (
              <div className="text-[11px] text-slate-400 py-3">
                No active verbal agreements or club pacts.
              </div>
            ) : (
              clubAgreements.map((ag) => {
                const pl = ag.targetPlayerId ? state.players[ag.targetPlayerId] : undefined;
                const opp = ag.counterpartyClubId ? state.clubs[ag.counterpartyClubId] : undefined;
                return (
                  <div
                    key={ag.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {getAgreementLabel(ag.type)}
                        {pl ? ` • ${pl.lastName}` : opp ? ` • ${opp.shortName}` : ''}
                      </div>
                      <div className="text-slate-400 font-mono-num">
                        Exp {ag.expiresAtISO}
                        {ag.agreedPriceEur ? ` • €${(ag.agreedPriceEur / 1_000_000).toFixed(1)}M` : ''}
                        {ag.minMinutesShareRatio ? ` • >=${Math.round(ag.minMinutesShareRatio * 100)}% mins` : ''}
                      </div>
                    </div>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-teal-200 shrink-0">
                      {ag.status}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 4. 2027 CFCB European Watchlist */}
        <div className="lg:col-span-6 pb-panel p-4 space-y-2.5 text-xs">
          <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            {state.databaseSeason === '00' || state.databaseSeason === '05'
              ? `Historical Club Finance Watchlist (${cfcbClubs.length} Clubs)`
              : `2027 CFCB Watchlist (${cfcbClubs.length} Clubs)`}
          </h3>
          <div
            tabIndex={0}
            role="region"
            aria-label="CFCB Settlement Watchlist"
            className="table-wrapper max-h-[210px] overflow-y-auto overflow-x-auto rounded-xl bg-slate-950/45"
          >
            <table className="w-full text-[11px] border-collapse">
              <thead className="sticky top-0 bg-slate-950/95 text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-1.5 px-2 text-left">Club</th>
                  <th className="py-1.5 px-2 text-left">List A</th>
                  <th className="py-1.5 px-2 text-right">Cond. Fine</th>
                </tr>
              </thead>
              <tbody>
                {cfcbClubs.map((c) => (
                  <tr key={c.id} className="border-b border-white/5 text-slate-200">
                    <th scope="row" className="py-1.5 px-2 text-left font-semibold">
                      {c.name}
                    </th>
                    <td className="py-1.5 px-2 text-amber-300 font-bold">
                      {c.settlementAgreement?.listATransferBalanceRule ?? 'NONE'}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono-num">
                      {formatMoney(c.settlementAgreement?.conditionalFineRemainingEur ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
