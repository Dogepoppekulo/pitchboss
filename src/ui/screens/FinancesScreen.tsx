import React, { useState } from 'react';
import { Scale } from 'lucide-react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  Building2,
  Coins,
  GraduationCap,
  Handshake,
  Landmark,
  PieChart,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { getDatapackStarRating } from '../../core-domain/datapack-ui-bridge';
import {
  FacilityKey,
  getClubFacilityLevel,
  getFacilityUpgradeCost,
  predictAttendance,
} from '../../core-domain/finances';
import { GentlemanAgreementType } from '../../core-domain/ffp-agreements';
import { computeClubScrReport } from '../../core-domain/scr';
import { FfpCompliancePanel } from '../components/FfpCompliancePanel';
import {
  SPONSOR_SLOT_LABELS,
  evaluateSponsorNegotiation,
  generateInitialSponsors,
  generateSponsorOffers,
} from '../../core-domain/sponsors';
import { CareerState, SponsorContract, SponsorOffer, SponsorSlot } from '../../core-domain/types';
import { AnimatedNumber, AuraButton, AuraCard, MorphDonutChart, SlidingTabs } from '../components/motion';
import { NativeDialog } from '../components/NativeDialog';
import { formatMoney } from '../utils/format';

interface FinancesScreenProps {
  state: CareerState;
  onSetTicketPrice: (price: number) => void;
  onUpgradeFacility: (key: FacilityKey) => { ok: boolean; message: string };
  onSignSponsor?: (contract: SponsorContract) => { ok: boolean; message: string };
  onCreateAgreement?: (input: {
    type: GentlemanAgreementType;
    targetPlayerId?: string;
    agreedPriceEur?: number;
    minMinutesShareRatio?: number;
  }) => { ok: boolean; message: string };
  onInjectEquity?: (amountEur: number) => { ok: boolean; message: string };
}

export const FinancesScreen: React.FC<FinancesScreenProps> = ({
  state,
  onSetTicketPrice,
  onUpgradeFacility,
  onSignSponsor,
  onCreateAgreement,
  onInjectEquity,
}) => {
  const club = state.clubs[state.userClubId];
  const [finTab, setFinTab] = useState<'overview' | 'facilities' | 'sponsors' | 'ffp'>('overview');
  const [feedback, setFeedback] = useState('');
  const [negoSlot, setNegoSlot] = useState<SponsorSlot | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<SponsorOffer | null>(null);
  const [reqAnnual, setReqAnnual] = useState<number>(0);
  const [reqYears, setReqYears] = useState<number>(3);
  const [reqBonus, setReqBonus] = useState<number>(0);
  const [negoRound, setNegoRound] = useState<number>(1);
  const [negoStatusMsg, setNegoStatusMsg] = useState<string>('');
  const [walkedAwayIds, setWalkedAwayIds] = useState<string[]>([]);
  const attendanceForecast = predictAttendance(club, false, false);
  const clubPlayers = Object.values(state.players).filter((p) => p.clubId === club.id);
  const weeklyWages = clubPlayers.reduce((sum, p) => sum + p.wageWeekly, 0);
  const userLeague = state.leagues.find((l) => l.id === club.leagueId);
  const scrReport = computeClubScrReport(club, clubPlayers, userLeague);
  const clubAvgOvr =
    clubPlayers.length > 0
      ? Math.round(clubPlayers.reduce((sum, p) => sum + p.baselineOvr, 0) / clubPlayers.length)
      : 70;
  const clubStars = getDatapackStarRating(clubAvgOvr);

  const activeSponsors: SponsorContract[] =
    club.sponsors && club.sponsors.length > 0
      ? club.sponsors
      : generateInitialSponsors(club, userLeague?.prestige ?? 75, () => 0.42);

  const slotOffers: SponsorOffer[] = negoSlot
    ? generateSponsorOffers(
        club,
        negoSlot,
        userLeague?.prestige ?? 75,
        state.seed + state.season * 19 + state.matchweek * 7
      )
    : [];

  const openSponsorDialog = (slot: SponsorSlot) => {
    setNegoSlot(slot);
    setSelectedOffer(null);
    setNegoStatusMsg('');
    setNegoRound(1);
  };

  const pickOfferToNegotiate = (off: SponsorOffer) => {
    setSelectedOffer(off);
    setReqAnnual(off.annualValue);
    setReqYears(off.durationSeasons);
    setReqBonus(off.performanceBonus);
    setNegoRound(1);
    setNegoStatusMsg('');
  };

  const facilities: {
    key: FacilityKey;
    label: string;
    shortTag: string;
    effect: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'trainingLevel',
      label: 'Training',
      shortTag: '+Growth',
      effect: 'Accelerates monthly player development across all Growth Profiles.',
      icon: <Activity className="h-4 w-4 text-white" />,
    },
    {
      key: 'youthLevel',
      label: 'Youth Academy',
      shortTag: '+Youth OVR',
      effect: 'Raises baseline OVR & starting readiness of academy graduates.',
      icon: <GraduationCap className="h-4 w-4 text-white" />,
    },
    {
      key: 'juniorCoachingLevel',
      label: 'Junior Coaching',
      shortTag: '+Potential',
      effect: 'Primary driver of academy Potential ceiling & scout estimate precision.',
      icon: <Target className="h-4 w-4 text-white" />,
    },
    {
      key: 'youthRecruitmentLevel',
      label: 'Recruitment',
      shortTag: '+Intake',
      effect: 'Increases local & national talent capture against rival academies.',
      icon: <Sparkles className="h-4 w-4 text-white" />,
    },
    {
      key: 'scoutingLevel',
      label: 'Scouting',
      shortTag: '+Scouting',
      effect: 'Improves recruitment pipeline and transfer negotiation leverage.',
      icon: <Search className="h-4 w-4 text-white" />,
    },
    {
      key: 'stadiumLevel',
      label: 'Stadium',
      shortTag: '+4.5k Seats',
      effect: 'Adds +4,500 seats per level, boosting Matchday Gate Revenue.',
      icon: <Building2 className="h-4 w-4 text-white" />,
    },
  ];

  const totalRevenue =
    club.finances.seasonGateTotal +
    club.finances.seasonSponsorTotal +
    club.finances.seasonTvTotal;
  const netProfit =
    totalRevenue - club.finances.seasonWagesTotal + club.finances.seasonTransferNet;
  const clubWorth =
    club.finances.balance + clubPlayers.reduce((sum, p) => sum + p.xtv, 0);

  const projectedMonthlyRevenue =
    club.finances.weeklySponsorIncome * 4 +
    club.finances.weeklyTvIncome * 4 +
    attendanceForecast.attendance * club.finances.ticketPrice * 2;

  const donutSegments =
    totalRevenue > 0
      ? [
          {
            id: 'gate',
            label: 'Gate',
            value: Math.max(1, club.finances.seasonGateTotal),
            displayValue: formatMoney(club.finances.seasonGateTotal),
            color: '#ffffff',
          },
          {
            id: 'sponsor',
            label: 'Sponsors',
            value: Math.max(1, club.finances.seasonSponsorTotal),
            displayValue: formatMoney(club.finances.seasonSponsorTotal),
            color: '#38bdf8',
          },
          {
            id: 'tv',
            label: 'TV Rights',
            value: Math.max(1, club.finances.seasonTvTotal),
            displayValue: formatMoney(club.finances.seasonTvTotal),
            color: '#10b981',
          },
          {
            id: 'wages',
            label: 'Wages',
            value: Math.max(1, club.finances.seasonWagesTotal),
            displayValue: formatMoney(club.finances.seasonWagesTotal),
            color: '#f59e0b',
          },
        ]
      : [
          {
            id: 'gate-proj',
            label: 'Gate',
            value: Math.max(1, attendanceForecast.attendance * club.finances.ticketPrice * 2),
            displayValue: formatMoney(attendanceForecast.attendance * club.finances.ticketPrice * 2),
            color: '#ffffff',
          },
          {
            id: 'sponsor-proj',
            label: 'Sponsors',
            value: Math.max(1, club.finances.weeklySponsorIncome * 4),
            displayValue: formatMoney(club.finances.weeklySponsorIncome * 4),
            color: '#38bdf8',
          },
          {
            id: 'tv-proj',
            label: 'TV Rights',
            value: Math.max(1, club.finances.weeklyTvIncome * 4),
            displayValue: formatMoney(club.finances.weeklyTvIncome * 4),
            color: '#10b981',
          },
          {
            id: 'wages-proj',
            label: 'Payroll',
            value: Math.max(1, weeklyWages * 4),
            displayValue: formatMoney(weeklyWages * 4),
            color: '#f59e0b',
          },
        ];

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      {/* Sub-view Bar */}
      <div className="shrink-0 pb-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <SlidingTabs
          ariaLabel="Finances view"
          size="sm"
          value={finTab}
          onChange={setFinTab}
          items={[
            { id: 'overview', label: 'Overview', icon: <Landmark className="h-3.5 w-3.5" /> },
            { id: 'facilities', label: 'SCR & Facilities', icon: <Building2 className="h-3.5 w-3.5" /> },
            { id: 'sponsors', label: 'Sponsors & Kit Partners', icon: <Handshake className="h-3.5 w-3.5" /> },
            { id: 'ffp', label: 'FFP & Agreements', icon: <Scale className="h-3.5 w-3.5" /> },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono-num">
          <span className="rounded-md bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 text-[10.5px] font-black text-amber-300">
            Club {clubStars.label}
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${
              netProfit >= 0
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
            }`}
            title="Season Net Profit (Revenue - Wages + Net Transfers)"
          >
            Profit: {netProfit >= 0 ? `+${formatMoney(netProfit)}` : `-${formatMoney(Math.abs(netProfit))}`}
          </span>
          <span
            className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] font-bold text-cyan-200"
            title="Balance + Squad xTV Valuation"
          >
            Worth: {formatMoney(clubWorth)}
          </span>
          <span>
            Sponsor Income: <strong className="text-white">{formatMoney(club.finances.weeklySponsorIncome)}/wk</strong>
          </span>
        </div>
      </div>

      {finTab === 'ffp' ? (
        <FfpCompliancePanel
          state={state}
          onCreateAgreement={onCreateAgreement}
          onInjectEquity={onInjectEquity}
        />
      ) : finTab === 'overview' ? (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left 3 Stacked FC 26 Cards: Profit, Earnings, Expenses */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
            <div className="flex-1 pb-panel fc-selected-card p-5 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">Profit</div>
                <div
                  className={`font-mono-num text-2xl xl:text-3xl font-black ${
                    netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {netProfit >= 0 ? `▲ ${formatMoney(netProfit)}` : `▼ -${formatMoney(Math.abs(netProfit))}`}
                </div>
                <div className="text-[11px] text-slate-400">
                  Transfer Budget: <strong className="text-white font-mono-num">{formatMoney(club.finances.transferBudget)}</strong>
                </div>
              </div>
              <Wallet className="h-9 w-9 text-slate-200/80 shrink-0" />
            </div>

            <div className="flex-1 pb-panel p-5 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">Earnings</div>
                <div className="font-mono-num text-2xl xl:text-3xl font-black text-emerald-400">
                  + {formatMoney(totalRevenue > 0 ? totalRevenue : projectedMonthlyRevenue)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-num">
                  Gate {formatMoney(club.finances.seasonGateTotal)} • TV {formatMoney(club.finances.seasonTvTotal)}
                </div>
              </div>
              <TrendingUp className="h-9 w-9 text-emerald-400/70 shrink-0" />
            </div>

            <div className="flex-1 pb-panel p-5 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-300">Expenses</div>
                <div className="font-mono-num text-2xl xl:text-3xl font-black text-rose-400">
                  - {formatMoney(club.finances.seasonWagesTotal > 0 ? club.finances.seasonWagesTotal : weeklyWages * 4)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-num">
                  Payroll: {formatMoney(weeklyWages)}/wk
                </div>
              </div>
              <Coins className="h-9 w-9 text-rose-400/70 shrink-0" />
            </div>
          </div>

          {/* Right FC 26 Profit Donut & Valuation Panel */}
          <div className="lg:col-span-8 pb-panel p-6 flex flex-col justify-between min-h-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-extrabold text-white">Profit</h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                  scrReport.status === 'Compliant'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : scrReport.status === 'LuxuryTax'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                      : 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                }`}
              >
                SCR {scrReport.scrPct}% / {scrReport.thresholdPct}% ({scrReport.status})
              </span>
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center py-2">
              <MorphDonutChart
                segments={donutSegments}
                centerValue={formatMoney(netProfit)}
                centerLabel="Net Profit"
                size={210}
                thickness={28}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/55 px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <Landmark className="h-4 w-4 text-white" />
                  Club Worth
                </span>
                <span className="font-mono-num text-lg font-extrabold text-white">
                  {formatMoney(clubWorth)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/55 px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <PieChart className="h-4 w-4 text-white" />
                  Season Projection
                </span>
                <span className="font-mono-num text-lg font-extrabold text-emerald-300">
                  {formatMoney(club.finances.balance + projectedMonthlyRevenue * 6)}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : finTab === 'sponsors' ? (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
          {activeSponsors.map((sp, idx) => (
            <AuraCard
              key={sp.id}
              delayIndex={idx}
              breathing
              auraColor="rgba(45, 212, 191, 0.2)"
              className="pb-panel-hero p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-white/15 border border-white/35 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase text-white">
                    {SPONSOR_SLOT_LABELS[sp.slot]}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      sp.status === 'Expiring'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {sp.status} ({sp.seasonsRemaining}y left)
                  </span>
                </div>

                <div>
                  <div className="font-display text-2xl font-extrabold uppercase text-white">
                    {sp.brandName}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Target Bonus: {sp.performanceGoal}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2.5">
                    <div className="text-slate-400">Annual Fee</div>
                    <div className="font-mono-num text-base font-extrabold text-white">
                      {formatMoney(sp.annualValue)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2.5">
                    <div className="text-slate-400">Perf. Bonus</div>
                    <div className="font-mono-num text-base font-extrabold text-cyan-300">
                      {formatMoney(sp.performanceBonus)}
                    </div>
                  </div>
                </div>
              </div>

              <AuraButton
                onClick={() => openSponsorDialog(sp.slot)}
                className="w-full rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
              >
                Negotiate New Partner
              </AuraButton>
            </AuraCard>
          ))}
        </div>
      ) : (
      <>
      {/* Top P&L Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <AuraCard delayIndex={0} auraColor="rgba(45, 212, 191, 0.2)" className="pb-panel p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Landmark className="h-3.5 w-3.5 text-white" />
            <span>Balance</span>
          </div>
          <div className="font-mono-num text-xl font-bold text-white mt-0.5">
            <AnimatedNumber value={formatMoney(club.finances.balance)} mode="subtle" />
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] text-white mt-0.5 font-mono-num" title="Transfer Budget">
            <Wallet className="h-3 w-3" />
            {formatMoney(club.finances.transferBudget)}
          </div>
        </AuraCard>
        <AuraCard delayIndex={1} auraColor="rgba(16, 185, 129, 0.2)" className="pb-panel p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
            <span>Revenue</span>
          </div>
          <div className="font-mono-num text-xl font-bold text-emerald-300 mt-0.5">
            <AnimatedNumber value={formatMoney(totalRevenue)} mode="subtle" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
            {formatMoney(club.finances.seasonGateTotal)} • {formatMoney(club.finances.seasonTvTotal)}
          </div>
        </AuraCard>
        <AuraCard delayIndex={2} auraColor="rgba(245, 158, 11, 0.2)" className="pb-panel p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Users className="h-3.5 w-3.5 text-amber-300" />
            <span>Payroll</span>
          </div>
          <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
            <AnimatedNumber value={formatMoney(weeklyWages)} mode="subtle" />/wk
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num" title="Weekly Sponsorship Income">
            +{formatMoney(club.finances.weeklySponsorIncome)}/wk
          </div>
        </AuraCard>
        <AuraCard delayIndex={3} auraColor="rgba(56, 189, 248, 0.2)" className="pb-panel p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <ArrowLeftRight className="h-3.5 w-3.5 text-cyan-300" />
            <span>Transfers</span>
          </div>
          <div className="font-mono-num text-xl font-bold text-cyan-300 mt-0.5">
            <AnimatedNumber value={formatMoney(club.finances.seasonTransferNet)} mode="subtle" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num" title="Season Wages Paid">
            {formatMoney(club.finances.seasonWagesTotal)}
          </div>
        </AuraCard>
      </div>

      {/* Live SCR & Financial Sustainability Engine */}
      <div className="shrink-0 pb-panel p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-white" />
            <h3 className="font-display text-base font-bold uppercase text-white leading-none">
              SCR ({scrReport.thresholdPct}%)
            </h3>
          </div>

          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
              scrReport.status === 'Compliant'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : scrReport.status === 'LuxuryTax'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
            }`}
          >
            {scrReport.status} • {scrReport.scrPct}% / {scrReport.thresholdPct}%
          </span>
        </div>

        <div className="space-y-1">
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-900 border border-white/10">
            <div
              className={`h-full transition-all duration-300 ${
                scrReport.status === 'Compliant'
                  ? 'bg-emerald-400'
                  : scrReport.status === 'LuxuryTax'
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, scrReport.scrPct)}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white/80"
              style={{ left: `${scrReport.thresholdPct}%` }}
              title={`SCR Threshold (${scrReport.thresholdPct}%)`}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-rose-400"
              style={{ left: `${Math.min(98, scrReport.redZonePct)}%` }}
              title={`Red Zone Embargo (${scrReport.redZonePct}%)`}
            />
          </div>
          <div className="flex flex-wrap justify-between text-[11px] text-slate-400">
            <span>Squad Cost: <strong className="text-white font-mono-num">{formatMoney(scrReport.squadCost)}</strong></span>
            <span>Relevant Revenue: <strong className="text-white font-mono-num">{formatMoney(scrReport.relevantRevenue)}</strong></span>
            <span>Installments: <strong className="text-cyan-300 font-mono-num">{formatMoney(scrReport.pendingInstallmentsTotal)}</strong></span>
          </div>
        </div>

        {(club.finances.installmentsDue?.length ?? 0) > 0 && (
          <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-xs flex flex-wrap items-center gap-1.5">
            {club.finances.installmentsDue!.map((inst, idx) => (
              <span key={idx} className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-slate-300 font-mono-num">
                S{inst.season}: {formatMoney(inst.amount)} ({inst.playerName})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Horizontal Split: Left (Tickets + Cashflow Donut) | Right (Facilities 3x2 + Ledger) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-4 flex flex-col gap-2.5 min-h-0">
          <div className="shrink-0 pb-panel p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Ticket className="h-4 w-4 text-white" />
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Tickets
                </h3>
              </div>
              <span className="font-mono-num text-xs font-bold text-white">€{club.finances.ticketPrice}</span>
            </div>
            <input
              type="range"
              aria-label="Ticket Price"
              min={12}
              max={85}
              value={club.finances.ticketPrice}
              onChange={(e) => onSetTicketPrice(Number(e.target.value))}
              className="w-full"
            />
            <div className="grid grid-cols-2 gap-2 text-[11px] rounded-lg bg-slate-900/70 p-2 border border-white/[0.06]">
              <div>
                <div className="text-slate-400">Crowd</div>
                <div className="font-mono-num font-bold text-white">
                  {attendanceForecast.attendance.toLocaleString()} ({attendanceForecast.occupancyPct}%)
                </div>
              </div>
              <div>
                <div className="text-slate-400">Gate</div>
                <div className="font-mono-num font-bold text-emerald-300">
                  <AnimatedNumber
                    value={formatMoney(attendanceForecast.attendance * club.finances.ticketPrice)}
                    mode="subtle"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 pb-panel p-3 flex flex-col justify-between">
            <div className="shrink-0 flex items-center gap-1.5">
              <PieChart className="h-4 w-4 text-white" />
              <h3 className="font-display text-base font-bold uppercase text-white">
                Cashflow
              </h3>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <MorphDonutChart
                segments={donutSegments}
                centerValue={formatMoney(totalRevenue > 0 ? totalRevenue : projectedMonthlyRevenue)}
                centerLabel={totalRevenue > 0 ? 'Season Rev' : 'Monthly Proj'}
                size={124}
                thickness={13}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col gap-2.5 min-h-0">
          {/* Infrastructure Upgrades (Compact 3x2 Grid) */}
          <div className="shrink-0 pb-panel p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-white" />
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Facilities
                </h3>
              </div>
              {feedback && <span className="text-xs font-semibold text-cyan-300">{feedback}</span>}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {facilities.map((fac) => {
                const level = getClubFacilityLevel(club, fac.key);
                const cost = getFacilityUpgradeCost(level, fac.key);
                return (
                  <div
                    key={fac.key}
                    title={fac.effect}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 flex flex-col justify-between space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white truncate">
                        {fac.icon}
                        <span className="truncate">{fac.label}</span>
                      </span>
                      <span className="font-mono-num rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
                        {level}/10
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-400 truncate">
                        {fac.shortTag}
                      </span>
                      <button
                        type="button"
                        disabled={level >= 10 || club.finances.balance < cost}
                        onClick={() => {
                          const res = onUpgradeFacility(fac.key);
                          setFeedback(res.message);
                        }}
                        className="shrink-0 rounded-md bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-bold text-white hover:border-white disabled:opacity-40"
                      >
                        {level >= 10 ? 'Max' : formatMoney(cost)}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 pb-panel p-3 flex flex-col">
            <div className="shrink-0 flex items-center gap-1.5 mb-1.5">
              <Coins className="h-4 w-4 text-cyan-400" />
              <h3 className="font-display text-base font-bold uppercase text-white">
                Ledger
              </h3>
            </div>
            {club.finances.ledger.length === 0 ? (
              <p className="text-xs text-slate-400">Play your first matchweek to record cashflow entries.</p>
            ) : (
              <div className="table-wrapper flex-1 min-h-0 overflow-y-auto">
                <table className="data-table text-xs">
                  <thead>
                    <tr className="text-left text-slate-400 border-b border-slate-800">
                      <th className="py-1.5 px-2">MW</th>
                      <th className="py-1.5 px-2 text-right">Gate</th>
                      <th className="py-1.5 px-2 text-right">Sponsor+TV</th>
                      <th className="py-1.5 px-2 text-right">Wages+Maint</th>
                      <th className="py-1.5 px-2 text-right">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...club.finances.ledger].reverse().map((row) => (
                      <tr key={row.matchweek} className="border-b border-slate-800/50">
                        <td className="py-1.5 px-2 font-mono-num">MW {row.matchweek}</td>
                        <td className="py-1.5 px-2 text-right font-mono-num">{formatMoney(row.gateRevenue)}</td>
                        <td className="py-1.5 px-2 text-right font-mono-num">
                          {formatMoney(row.sponsorRevenue + row.tvRevenue)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-num text-rose-300">
                          -{formatMoney(row.wagesPaid + row.maintenanceCost)}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono-num font-bold ${
                            row.netCashflow >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {formatMoney(row.netCashflow)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
      </>
      )}

      {/* Sponsor & Technical Partner Negotiation Dialog */}
      <NativeDialog
        open={Boolean(negoSlot)}
        onClose={() => {
          setNegoSlot(null);
          setSelectedOffer(null);
        }}
        size="lg"
        title={negoSlot ? `Negotiate ${SPONSOR_SLOT_LABELS[negoSlot]}` : 'Sponsor Talks'}
        subtitle="Compare commercial proposals or negotiate annual fee, contract length & bonus."
      >
        <div className="space-y-4">
          {!selectedOffer ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {slotOffers.map((off) => {
                const walked = walkedAwayIds.includes(off.id);
                return (
                  <div
                    key={off.id}
                    className="rounded-xl border border-white/10 bg-slate-900/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-extrabold uppercase text-white">
                          {off.brandName}
                        </span>
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                          {off.durationSeasons} Seasons
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Goal: {off.performanceGoal}
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <div className="text-slate-400">Annual</div>
                          <div className="font-mono-num font-bold text-white">
                            {formatMoney(off.annualValue)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Signing</div>
                          <div className="font-mono-num font-bold text-emerald-300">
                            {formatMoney(off.signingBonus)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Bonus</div>
                          <div className="font-mono-num font-bold text-white">
                            {formatMoney(off.performanceBonus)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={walked}
                      onClick={() => pickOfferToNegotiate(off)}
                      className="rounded-xl bg-white px-3 py-2 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66] disabled:opacity-40"
                    >
                      {walked ? 'Walked Away' : 'Open Negotiation'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-display text-2xl font-extrabold uppercase text-white">
                    {selectedOffer.brandName}
                  </div>
                  <div className="text-xs text-slate-400">
                    Initial Proposal: {formatMoney(selectedOffer.annualValue)}/yr • Round {negoRound}/{selectedOffer.patience}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOffer(null)}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  Change Brand
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 block">Requested Annual Fee (€)</span>
                  <input
                    type="number"
                    step={50000}
                    min={100000}
                    value={reqAnnual}
                    onChange={(e) => setReqAnnual(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num font-bold text-white outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Duration (Seasons)</span>
                  <select
                    value={reqYears}
                    onChange={(e) => setReqYears(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white outline-none focus:border-white"
                  >
                    {[1, 2, 3, 4, 5].map((y) => (
                      <option key={y} value={y}>
                        {y} {y === 1 ? 'Season' : 'Seasons'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Performance Bonus (€)</span>
                  <input
                    type="number"
                    step={50000}
                    min={0}
                    value={reqBonus}
                    onChange={(e) => setReqBonus(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num font-bold text-white outline-none focus:border-white"
                  />
                </label>
              </div>

              {negoStatusMsg && (
                <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
                  {negoStatusMsg}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const evalRes = evaluateSponsorNegotiation(
                      selectedOffer,
                      reqAnnual,
                      reqYears,
                      reqBonus,
                      negoRound
                    );
                    setNegoStatusMsg(evalRes.message);
                    if (evalRes.status === 'Accepted' && evalRes.contract) {
                      onSignSponsor?.(evalRes.contract);
                      setTimeout(() => {
                        setNegoSlot(null);
                        setSelectedOffer(null);
                      }, 700);
                    } else if (evalRes.status === 'Counter') {
                      if (evalRes.counterAnnual) setReqAnnual(evalRes.counterAnnual);
                      if (evalRes.counterBonus !== undefined) setReqBonus(evalRes.counterBonus);
                      setNegoRound((r) => r + 1);
                    } else if (evalRes.status === 'WalkedAway') {
                      setWalkedAwayIds((prev) => [...prev, selectedOffer.id]);
                      setSelectedOffer(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
                >
                  <Award className="h-4 w-4" />
                  Submit Proposal &amp; Sign
                </button>
              </div>
            </div>
          )}
        </div>
      </NativeDialog>
    </div>
  );
};
