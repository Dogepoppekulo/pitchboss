import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  Check,
  Globe,
  Handshake,
  History,
  Inbox,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { evaluateOutgoingLoanFit } from '../../core-domain/academy-ecosystem';
import { getDatapackStarRating } from '../../core-domain/datapack-ui-bridge';
import {
  INDIVIDUAL_AWARD_LABELS,
  LOAN_CONDITION_LABELS,
  evaluateLoanClauseProgress,
  formatLoanCondition,
} from '../../core-domain/loan-clauses';
import { canClubAffordTransferScr, computeClubScrReport } from '../../core-domain/scr';
import { simulatePreDealCompliance } from '../../core-domain/ffp-agreements';
import { SCOUTABLE_COUNTRIES } from '../../core-domain/spawning';
import {
  CareerState,
  FREE_AGENT_CLUB_ID,
  LoanBuyClause,
  LoanBuyType,
  LoanCondition,
  LoanConditionType,
  Player,
  Position,
  TransferOffer,
  TransferTerms,
  YouthScout,
} from '../../core-domain/types';
import {
  NATION_YOUTH_RATINGS,
  getScoutMonthlyOperatingCost,
} from '../../core-domain/youth-scouting';
import { ClubCrest } from '../components/ClubCrest';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { NativeDialog } from '../components/NativeDialog';
import { PlayerAvatar } from '../components/PlayerAvatar';
import {
  AnimatedNumber,
  AuraButton,
  AuraCard,
  FcViewTransition,
  SlidingTabs,
} from '../components/motion';
import { formatMoney, getPositionBadgeClasses } from '../utils/format';
import {
  computeLeagueTransferStats,
  computeRecommendedTargets,
  computeScoutProgress,
  computeSquadPriorityPositions,
  formatAnnualWage,
  getTransferWindowSummary,
} from '../utils/transfer-hub-helpers';
import { parseNaturalScoutQuery } from '../utils/natural-scout-parser';

interface TransferHubScreenProps {
  state: CareerState;
  initialView?: HubSectionView;
  onInspectPlayer: (player: Player) => void;
  onToggleShortlist: (playerId: string) => void;
  onSubmitTransferBid: (
    playerId: string,
    fee: number,
    sellOnPct: number,
    terms?: Partial<TransferTerms>,
    targetSquad?: 'FIRST_TEAM' | 'RESERVE_TEAM'
  ) => {
    status: 'Accepted' | 'Counter' | 'Rejected' | 'Hijacked';
    counterFee?: number;
    hijackFee?: number;
    hijackedByClubName?: string;
    interestScore?: number;
    askingPrice?: number;
    message: string;
  };
  onSubmitLoanOffer: (
    playerId: string,
    minMinutesPct: number,
    wageSplitPct: number,
    loanClause?: LoanBuyClause,
    targetSquad?: 'FIRST_TEAM' | 'RESERVE_TEAM'
  ) => { accepted: boolean; message: string };
  onLoanOutPlayer?: (
    playerId: string,
    destinationClubId: string,
    minMinutesPct: number,
    loanClause?: LoanBuyClause
  ) => { ok: boolean; message: string };
  onRecallLoan: (playerId: string) => void;
  onExerciseLoanOption?: (playerId: string) => { ok: boolean; message: string };
  onRespondIncoming: (offerId: string, accept: boolean) => void;
  onNegotiateIncoming?: (
    offerId: string,
    counterFee: number,
    counterSellOnPct: number,
    counterLoanBack?: boolean
  ) => {
    status: 'Accepted' | 'Counter' | 'WalkedAway';
    message: string;
    offer?: TransferOffer;
  };
  onUpdateScout: (
    scoutId: string,
    patch: Partial<Pick<YouthScout, 'assignedCountry' | 'targetPositions' | 'targetRoles' | 'active'>>
  ) => void;
  onHireScout?: (candidateId: string) => { ok: boolean; message: string };
  onFireScout?: (scoutId: string) => void;
}

type HubSectionView = 'menu' | 'scout' | 'scout-hub' | 'search' | 'transfer-hub' | 'history';
type ActiveModal = 'favourites' | 'hub' | 'freeAgents' | null;
type HistoryFilter = 'all' | 'club' | 'league' | 'transfer' | 'loan' | 'free';

const ALL_POSITIONS: Position[] = [
  'GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST',
];

const CONDITION_TYPES: LoanConditionType[] = [
  'APPEARANCES',
  'LEAGUE_FINISH',
  'GOALS',
  'ASSISTS',
  'INDIVIDUAL_AWARD',
  'TEAM_CUP_WIN',
];

function defaultTargetForCondition(t: LoanConditionType): number {
  switch (t) {
    case 'APPEARANCES':
      return 18;
    case 'LEAGUE_FINISH':
      return 4;
    case 'GOALS':
      return 10;
    case 'ASSISTS':
      return 6;
    case 'INDIVIDUAL_AWARD':
      return 3;
    case 'TEAM_CUP_WIN':
      return 1;
  }
}

export const TransferHubScreen: React.FC<TransferHubScreenProps> = ({
  state,
  initialView = 'menu',
  onInspectPlayer,
  onToggleShortlist,
  onSubmitTransferBid,
  onSubmitLoanOffer,
  onLoanOutPlayer,
  onRecallLoan,
  onExerciseLoanOption,
  onRespondIncoming,
  onNegotiateIncoming,
  onUpdateScout,
  onHireScout,
  onFireScout,
}) => {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
  const reserveClub = userClub.reserveClubId ? state.clubs[userClub.reserveClubId] : undefined;
  const userClubPlayers = useMemo(
    () => Object.values(state.players).filter((p) => p.clubId === userClub.id),
    [state.players, userClub.id]
  );
  const clubStars = useMemo(() => {
    const avg =
      userClubPlayers.length > 0
        ? Math.round(userClubPlayers.reduce((sum, p) => sum + p.baselineOvr, 0) / userClubPlayers.length)
        : 70;
    return getDatapackStarRating(avg);
  }, [userClubPlayers]);
  const windowSummary = useMemo(
    () => getTransferWindowSummary(state.currentDate, state.season),
    [state.currentDate, state.season]
  );

  // Top sub-navigation view + secondary popups
  const [activeView, setActiveView] = useState<HubSectionView>(initialView);
  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [returnModal, setReturnModal] = useState<ActiveModal>(null);
  const [hubTab, setHubTab] = useState<'received' | 'sent' | 'loans'>('received');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [quickFeedback, setQuickFeedback] = useState<string>('');
  const [academyFeedback, setAcademyFeedback] = useState<string>('');
  const [smartQuery, setSmartQuery] = useState('');
  const [smartTags, setSmartTags] = useState<string[]>([]);

  // Complete Scout Filter State (First Name, Last Name, Age Range, Pos, Nationality, Country, League, Club, Min OVR)
  const [firstNameQuery, setFirstNameQuery] = useState('');
  const [lastNameQuery, setLastNameQuery] = useState('');
  const [minAge, setMinAge] = useState(16);
  const [maxAge, setMaxAge] = useState(40);
  const [minOvr, setMinOvr] = useState(55);
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [nationalityFilter, setNationalityFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [clubFilter, setClubFilter] = useState<string>('ALL');
  const [freeAgentSearch, setFreeAgentSearch] = useState('');

  // Outgoing Buy / Loan Negotiation Dialog State
  const [negotiatingPlayer, setNegotiatingPlayer] = useState<Player | null>(null);
  const [negoMode, setNegoMode] = useState<'Transfer' | 'Loan'>('Transfer');
  const [targetSquad, setTargetSquad] = useState<'FIRST_TEAM' | 'RESERVE_TEAM'>('FIRST_TEAM');
  const [offerFee, setOfferFee] = useState<number>(0);
  const [deferredPct, setDeferredPct] = useState<number>(20);
  const [installmentYears, setInstallmentYears] = useState<1 | 2 | 3>(2);
  const [sellOnPct, setSellOnPct] = useState<number>(0);
  const [loanBack, setLoanBack] = useState<boolean>(false);
  const [loanMinMins, setLoanMinMins] = useState<number>(60);
  const [loanWagePct, setLoanWagePct] = useState<number>(75);

  // Loan Option / Obligation & Stackable Conditions State
  const [loanBuyType, setLoanBuyType] = useState<LoanBuyType>('DRY_LOAN');
  const [loanBuyoutFee, setLoanBuyoutFee] = useState<number>(0);
  const [loanCondLogic, setLoanCondLogic] = useState<'ALL' | 'ANY'>('ALL');
  const [loanConditions, setLoanConditions] = useState<LoanCondition[]>([]);
  const [newCondType, setNewCondType] = useState<LoanConditionType>('APPEARANCES');
  const [newCondVal, setNewCondVal] = useState<number>(18);

  const [negoFeedback, setNegoFeedback] = useState<string>('');
  const [lastInterestScore, setLastInterestScore] = useState<number | null>(null);

  // Incoming Selling Bid Counter-Negotiation Dialog State
  const [counterOfferTarget, setCounterOfferTarget] = useState<TransferOffer | null>(null);
  const [sellCounterFee, setSellCounterFee] = useState<number>(0);
  const [sellCounterPct, setSellCounterPct] = useState<number>(0);
  const [sellCounterLoanBack, setSellCounterLoanBack] = useState<boolean>(false);
  const [sellCounterMsg, setSellCounterMsg] = useState<string>('');

  // Outgoing Loan-Out Form State
  const [loanOutPlayerId, setLoanOutPlayerId] = useState<string>('');
  const [loanOutDestId, setLoanOutDestId] = useState<string>('');
  const [loanOutMinPct, setLoanOutMinPct] = useState<number>(60);
  const [loanOutType, setLoanOutType] = useState<LoanBuyType>('DRY_LOAN');
  const [loanOutFee, setLoanOutFee] = useState<number>(5_000_000);
  const [loanOutLogic, setLoanOutLogic] = useState<'ALL' | 'ANY'>('ALL');
  const [loanOutConds, setLoanOutConds] = useState<LoanCondition[]>([]);
  const [loanOutFeedback, setLoanOutFeedback] = useState<string>('');

  const userSquadPlayers = useMemo(
    () => Object.values(state.players).filter((p) => p.clubId === userClub.id),
    [state.players, userClub.id]
  );

  const scrReport = useMemo(
    () => computeClubScrReport(userClub, userSquadPlayers, userLeague),
    [userClub, userSquadPlayers, userLeague]
  );

  const allCountries = useMemo(
    () => Array.from(new Set(state.leagues.map((l) => l.country))).sort(),
    [state.leagues]
  );

  const allNationalities = useMemo(() => {
    const s = new Set<string>();
    for (const p of Object.values(state.players)) {
      if (p.nationality) s.add(p.nationality);
    }
    return [...s].sort();
  }, [state.players]);

  const filteredLeagues = useMemo(() => {
    return state.leagues.filter((l) => countryFilter === 'ALL' || l.country === countryFilter);
  }, [state.leagues, countryFilter]);

  const filteredClubs = useMemo(() => {
    return Object.values(state.clubs)
      .filter((c) => {
        if (c.id === userClub.id || c.id === reserveClub?.id) return false;
        const cl = state.leagues.find((l) => l.id === c.leagueId);
        if (countryFilter !== 'ALL' && cl?.country !== countryFilter) return false;
        if (leagueFilter !== 'ALL' && c.leagueId !== leagueFilter) return false;
        return true;
      })
      .sort((a, b) => b.prestige - a.prestige);
  }, [state.clubs, state.leagues, countryFilter, leagueFilter, userClub.id, reserveClub?.id]);

  const scoutResults = useMemo(() => {
    const fn = firstNameQuery.trim().toLowerCase();
    const ln = lastNameQuery.trim().toLowerCase();
    return Object.values(state.players)
      .filter((p) => {
        if (p.clubId === userClub.id || p.clubId === reserveClub?.id) return false;
        if (p.age < minAge || p.age > maxAge || p.baselineOvr < minOvr) return false;
        if (
          posFilter !== 'ALL' &&
          p.primaryPosition !== posFilter &&
          !p.secondaryPositions.includes(posFilter)
        ) {
          return false;
        }
        if (nationalityFilter !== 'ALL' && p.nationality !== nationalityFilter) return false;

        if (countryFilter === FREE_AGENT_CLUB_ID) {
          if (p.clubId !== FREE_AGENT_CLUB_ID) return false;
        } else if (countryFilter !== 'ALL') {
          const plClub = state.clubs[p.clubId];
          const plLeague = plClub ? state.leagues.find((l) => l.id === plClub.leagueId) : undefined;
          if (!plLeague || plLeague.country !== countryFilter) return false;
        }

        if (leagueFilter !== 'ALL') {
          const plClub = state.clubs[p.clubId];
          if (!plClub || plClub.leagueId !== leagueFilter) return false;
        }

        if (clubFilter !== 'ALL' && p.clubId !== clubFilter) return false;

        if (fn && !p.firstName.toLowerCase().includes(fn)) return false;
        if (ln && !p.lastName.toLowerCase().includes(ln)) return false;
        return true;
      })
      .sort((a, b) => b.baselineOvr - a.baselineOvr || b.xtv - a.xtv)
      .slice(0, 80);
  }, [
    state.players,
    state.clubs,
    state.leagues,
    userClub.id,
    reserveClub?.id,
    firstNameQuery,
    lastNameQuery,
    minAge,
    maxAge,
    minOvr,
    posFilter,
    nationalityFilter,
    countryFilter,
    leagueFilter,
    clubFilter,
  ]);

  const favouritePlayers = useMemo(() => {
    return state.shortlistPlayerIds
      .map((id) => state.players[id])
      .filter((p): p is Player => Boolean(p && p.clubId !== userClub.id));
  }, [state.shortlistPlayerIds, state.players, userClub.id]);

  const freeAgents = useMemo(() => {
    const q = freeAgentSearch.trim().toLowerCase();
    return Object.values(state.players)
      .filter((p) => {
        if (p.clubId !== FREE_AGENT_CLUB_ID) return false;
        if (!q) return true;
        return `${p.firstName} ${p.lastName} ${p.primaryPosition} ${p.nationality}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.baselineOvr - a.baselineOvr);
  }, [state.players, freeAgentSearch]);

  const topFreeAgents = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === FREE_AGENT_CLUB_ID)
        .sort((a, b) => b.baselineOvr - a.baselineOvr)
        .slice(0, 3),
    [state.players]
  );

  const activeLoans = useMemo(
    () =>
      Object.values(state.players).filter(
        (p) =>
          (p.clubId === userClub.id && p.onLoanFromClubId) ||
          (reserveClub && p.clubId === reserveClub.id && p.onLoanFromClubId) ||
          p.onLoanFromClubId === userClub.id
      ),
    [state.players, userClub.id, reserveClub]
  );

  const pendingIncoming = state.incomingOffers.filter((o) => o.status === 'Pending');
  const sentOffers = state.sentOffers ?? [];
  const totalPlayersDb = Object.keys(state.players).length;
  const priorityPositions = useMemo(
    () => computeSquadPriorityPositions(userSquadPlayers),
    [userSquadPlayers]
  );

  const acad = state.youthAcademy;
  const prospects = acad?.prospects ?? [];

  const recommendedTargets = useMemo(
    () =>
      computeRecommendedTargets(
        state,
        userClub,
        reserveClub,
        priorityPositions,
        new Set<string>(),
        24
      ),
    [state, userClub, reserveClub, priorityPositions]
  );

  const leagueTransferStats = useMemo(
    () => computeLeagueTransferStats(state, userLeague),
    [state, userLeague]
  );

  // Fallback market movers when transferHistory is empty on Day 1
  const leagueSpotlightMovers = useMemo(() => {
    const clubIds = new Set(userLeague?.standings.map((r) => r.clubId) ?? []);
    return Object.values(state.players)
      .filter((p) => clubIds.has(p.clubId) && p.clubId !== userClub.id)
      .sort((a, b) => b.xtv - a.xtv)
      .slice(0, 4);
  }, [state.players, userLeague, userClub.id]);

  // Unified 4-row feed for Module 01 (Incoming, Sent, Loans, Favourites, and smart recommendations)
  const boardFeedItems = useMemo(() => {
    const items: {
      key: string;
      kind: 'incoming' | 'sent' | 'loan' | 'favourite' | 'recommended';
      player: Player;
      fromClubId?: string;
      toClubId?: string;
      badgeText: string;
      badgeTone: 'blue' | 'amber' | 'emerald' | 'teal' | 'slate';
      subDetail: string;
      offer?: TransferOffer;
    }[] = [];
    const seenPlayerIds = new Set<string>();

    for (const offer of pendingIncoming) {
      const player = state.players[offer.playerId];
      if (!player || seenPlayerIds.has(player.id)) continue;
      seenPlayerIds.add(player.id);
      const fromClub = state.clubs[offer.fromClubId];
      const clauseLabel =
        offer.loanClause && offer.loanClause.type !== 'DRY_LOAN'
          ? offer.loanClause.type === 'OBLIGATION_TO_BUY'
            ? 'PRESTITO + OBBLIGO'
            : 'PRESTITO + DIRITTO'
          : offer.type === 'Loan'
            ? 'PRESTITO'
            : formatMoney(offer.fee);
      items.push({
        key: `inc-${offer.id}`,
        kind: 'incoming',
        player,
        fromClubId: player.clubId,
        toClubId: offer.fromClubId,
        badgeText: `OFFERTA RICEVUTA: ${clauseLabel}`,
        badgeTone: 'blue',
        subDetail: `Da ${fromClub?.shortName ?? 'Club'} • Round ${offer.negotiationRound ?? 1}`,
        offer,
      });
    }

    for (const so of sentOffers) {
      const player = state.players[so.playerId];
      if (!player || seenPlayerIds.has(player.id)) continue;
      seenPlayerIds.add(player.id);
      const valText =
        so.fee > 0 ? formatMoney(so.fee) : so.type === 'Loan' ? 'OFFERTA PRESTITO' : 'SVINCOLATO €0';
      items.push({
        key: `sent-${so.id}`,
        kind: 'sent',
        player,
        fromClubId: player.clubId,
        badgeText:
          so.status === 'Countered'
            ? `CONTROPROPOSTA: ${valText}`
            : `OFFERTA ${so.status.toUpperCase()}: ${valText}`,
        badgeTone: so.status === 'Accepted' ? 'emerald' : 'amber',
        subDetail: so.responseMessage || `Trattativa ${so.type} in corso`,
        offer: so,
      });
    }

    for (const lp of activeLoans) {
      if (seenPlayerIds.has(lp.id)) continue;
      seenPlayerIds.add(lp.id);
      const minPct = Math.round(
        ((lp.loanMinutesPlayed ?? 0) / Math.max(1, lp.loanAvailableMinutes ?? 1)) * 100
      );
      items.push({
        key: `loan-${lp.id}`,
        kind: 'loan',
        player: lp,
        fromClubId: lp.onLoanFromClubId ?? userClub.id,
        toClubId: lp.clubId,
        badgeText: `PRESTITO ATTIVO • MIN: ${minPct}%`,
        badgeTone: 'emerald',
        subDetail: lp.loanClause?.buyoutFee
          ? `Riscatto: ${formatMoney(lp.loanClause.buyoutFee)}`
          : 'Prestito secco',
      });
    }

    for (const fav of favouritePlayers) {
      if (seenPlayerIds.has(fav.id)) continue;
      seenPlayerIds.add(fav.id);
      items.push({
        key: `fav-${fav.id}`,
        kind: 'favourite',
        player: fav,
        fromClubId: fav.clubId,
        badgeText: 'OSSERVATO • SHORTLIST',
        badgeTone: 'teal',
        subDetail: `Contratto ${fav.contractYearsLeft}a • ${formatAnnualWage(fav.wageWeekly)}`,
      });
    }

    if (items.length < 4) {
      const recs = computeRecommendedTargets(
        state,
        userClub,
        reserveClub,
        priorityPositions,
        seenPlayerIds,
        4 - items.length
      );
      for (const rec of recs) {
        seenPlayerIds.add(rec.id);
        items.push({
          key: `rec-${rec.id}`,
          kind: 'recommended',
          player: rec,
          fromClubId: rec.clubId,
          badgeText: `SUGGERITO SCOUT • ${rec.primaryPosition}`,
          badgeTone: 'slate',
          subDetail: `POT ${rec.potential} • ${formatAnnualWage(rec.wageWeekly)}`,
        });
      }
    }

    return items.slice(0, 4);
  }, [
    pendingIncoming,
    sentOffers,
    activeLoans,
    favouritePlayers,
    state,
    userClub,
    reserveClub,
    priorityPositions,
  ]);

  const monitoredTotalCount =
    favouritePlayers.length + pendingIncoming.length + sentOffers.length + activeLoans.length;
  const hubActivityCount = pendingIncoming.length + sentOffers.length + activeLoans.length;

  const filteredHistory = useMemo(() => {
    const userLeagueClubIds = new Set(userLeague?.standings.map((r) => r.clubId) ?? []);
    return state.transferHistory.filter((tr) => {
      if (historyFilter === 'club') {
        return tr.fromClubId === userClub.id || tr.toClubId === userClub.id;
      }
      if (historyFilter === 'league') {
        return userLeagueClubIds.has(tr.fromClubId) || userLeagueClubIds.has(tr.toClubId);
      }
      if (historyFilter === 'transfer') return tr.type === 'Transfer' && tr.fee > 0;
      if (historyFilter === 'loan') return tr.type === 'Loan';
      if (historyFilter === 'free') return tr.fee === 0 && tr.type === 'Transfer';
      return true;
    });
  }, [state.transferHistory, historyFilter, userLeague, userClub.id]);

  const openNegotiation = (
    player: Player,
    mode: 'Transfer' | 'Loan',
    fromModal: ActiveModal
  ) => {
    setReturnModal(fromModal);
    setActiveModal(null);
    setNegotiatingPlayer(player);
    setNegoMode(mode);
    setTargetSquad('FIRST_TEAM');
    setOfferFee(player.xtv);
    setDeferredPct(20);
    setInstallmentYears(2);
    setSellOnPct(0);
    setLoanBack(false);
    setLoanMinMins(player.age <= 21 ? 65 : 50);
    setLoanWagePct(75);
    setLoanBuyType('DRY_LOAN');
    setLoanBuyoutFee(Math.max(250_000, Math.round((player.xtv * 1.05) / 50_000) * 50_000));
    setLoanCondLogic('ALL');
    setLoanConditions([]);
    setNegoFeedback('');
    setLastInterestScore(null);
  };

  const closeNegotiation = () => {
    setNegotiatingPlayer(null);
    if (returnModal) {
      setActiveModal(returnModal);
      setReturnModal(null);
    }
  };

  const handleAddLoanCondition = () => {
    setLoanConditions((prev) => [
      ...prev,
      {
        id: `lc-${Date.now()}-${prev.length}`,
        type: newCondType,
        targetValue: newCondVal,
      },
    ]);
  };

  const handleBidSubmit = () => {
    if (!negotiatingPlayer) return;
    if (negoMode === 'Transfer') {
      const installmentTotal = Math.round(((offerFee * deferredPct) / 100) / 50_000) * 50_000;
      const upfrontFee = Math.max(0, offerFee - installmentTotal);
      const res = onSubmitTransferBid(
        negotiatingPlayer.id,
        offerFee,
        sellOnPct,
        {
          upfrontFee,
          installmentTotal,
          installmentYears,
          sellOnPct,
          loanBack,
        },
        targetSquad
      );
      setNegoFeedback(res.message);
      if (typeof res.interestScore === 'number') setLastInterestScore(res.interestScore);
      if (res.status === 'Counter' && res.counterFee) {
        setOfferFee(res.counterFee);
      } else if (res.status === 'Hijacked' && res.hijackFee) {
        setOfferFee(res.hijackFee + 250_000);
      } else if (res.status === 'Accepted') {
        setQuickFeedback(res.message);
        setTimeout(() => closeNegotiation(), 650);
      }
    } else {
      const clause: LoanBuyClause | undefined =
        loanBuyType === 'DRY_LOAN'
          ? undefined
          : {
              type: loanBuyType,
              buyoutFee: loanBuyoutFee,
              conditionLogic: loanCondLogic,
              conditions: loanConditions,
            };
      const res = onSubmitLoanOffer(
        negotiatingPlayer.id,
        loanMinMins,
        loanWagePct,
        clause,
        targetSquad
      );
      setNegoFeedback(res.message);
      if (res.accepted) {
        setQuickFeedback(res.message);
        setTimeout(() => closeNegotiation(), 650);
      }
    }
  };

  const openSellingCounterModal = (offer: TransferOffer) => {
    setReturnModal('hub');
    setActiveModal(null);
    setCounterOfferTarget(offer);
    setSellCounterFee(Math.round((offer.fee * 1.12) / 50_000) * 50_000);
    setSellCounterPct(offer.sellOnPct ?? 0);
    setSellCounterLoanBack(Boolean(offer.loanBack));
    setSellCounterMsg('');
  };

  const closeSellingCounterModal = () => {
    setCounterOfferTarget(null);
    setActiveModal('hub');
    setReturnModal(null);
  };

  const resetScoutFilters = () => {
    setFirstNameQuery('');
    setLastNameQuery('');
    setMinAge(16);
    setMaxAge(40);
    setMinOvr(55);
    setPosFilter('ALL');
    setNationalityFilter('ALL');
    setCountryFilter('ALL');
    setLeagueFilter('ALL');
    setClubFilter('ALL');
  };

  const openSearchForPosition = (pos: Position) => {
    setPosFilter(pos);
    setActiveView('search');
  };

  const toggleScoutTargetPosition = (scout: YouthScout, pos: Position) => {
    const exists = scout.targetPositions.includes(pos);
    const next = exists
      ? scout.targetPositions.filter((p) => p !== pos)
      : scout.targetPositions.length >= 4
        ? [...scout.targetPositions.slice(1), pos]
        : [...scout.targetPositions, pos];
    onUpdateScout(scout.id, { targetPositions: next });
  };

  const clubAura = 'rgba(45, 212, 191, 0.22)';

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      <FcViewTransition viewKey={activeView === 'menu' ? 'menu' : activeView}>
      {activeView === 'menu' ? (() => {
        const activeScouts = acad?.scouts.filter((s) => s.active).length ?? 0;
        const menuItems: FcHubCardItem[] = [
          {
            id: 'scout',
            title: 'Scout',
            subtitle: `${activeScouts}/${acad?.scouts.length ?? 0} Active Scouts`,
            ctaLabel: 'Enter Scout',
            preview: (
              <div className="flex items-center justify-center">
                <Globe className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'scout-hub',
            title: 'Scout Hub',
            subtitle: `${recommendedTargets.length} Targets • ${freeAgents.length} Free Agents`,
            ctaLabel: 'Enter Scout Hub',
            preview: (
              <div className="w-full space-y-2 text-left">
                {recommendedTargets.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {p.firstName.charAt(0)}. {p.lastName}
                      </div>
                      <div className="text-[10.5px] text-teal-300 font-mono-num">
                        {p.primaryPosition} • Age {p.age} • {formatMoney(p.xtv)}
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-black text-amber-300">
                      {p.baselineOvr}
                    </span>
                  </div>
                ))}
              </div>
            ),
          },
          {
            id: 'search',
            title: 'Search',
            subtitle: `${totalPlayersDb.toLocaleString()} Players`,
            ctaLabel: 'Enter Search',
            preview: (
              <div className="flex items-center justify-center">
                <Search className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'transfer-hub',
            title: 'Transfer Hub',
            subtitle: `${monitoredTotalCount} Active • ${pendingIncoming.length} Incoming`,
            ctaLabel: 'Enter Transfer Hub',
            preview: (
              <div className="space-y-3 text-center">
                <ArrowLeftRight className="h-[72px] w-[72px] text-white mx-auto" strokeWidth={1.5} />
                <div className="font-mono-num text-xs text-teal-300 font-bold">
                  Budget {formatMoney(userClub.finances.transferBudget)} • {clubStars.label}
                </div>
              </div>
            ),
          },
        ];
        return (
          <FcHubMenuCarousel
            items={menuItems}
            initialSelectedId="transfer-hub"
            onEnter={(id) => setActiveView(id as HubSectionView)}
          />
        );
      })() : (
      <>
      {/* Clean Borderless Transfers Sub-Navigation Strip */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveView('menu')}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Transfers
          </button>
          <span className="font-display text-lg font-bold text-white">
            {activeView === 'scout'
              ? 'Scout'
              : activeView === 'scout-hub'
                ? 'Scout Hub'
                : activeView === 'search'
                  ? 'Search Players'
                  : activeView === 'history'
                    ? 'Transfer History'
                    : 'Transfer Hub'}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono-num text-[10px] font-bold ${
              windowSummary.isOpen
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-slate-900/80 text-slate-400'
            }`}
          >
            {windowSummary.badgeLabel}
          </span>
          {quickFeedback && (
            <span className="rounded-full bg-teal-400/20 px-2.5 py-0.5 text-[11px] font-bold text-teal-200">
              {quickFeedback}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num text-xs font-bold text-teal-300">
            <AnimatedNumber value={formatMoney(userClub.finances.transferBudget)} mode="subtle" />
          </span>
          <span className="text-white/20">•</span>
          <span className="font-mono-num text-[11px] font-bold text-slate-300">
            SCR {scrReport.scrPct}%/{scrReport.thresholdPct}%
          </span>
          <button
            type="button"
            onClick={() => setActiveModal('favourites')}
            className="inline-flex items-center gap-1 rounded-full bg-slate-950/65 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-slate-900 transition"
          >
            <Bookmark className="h-3 w-3" />
            <span>{favouritePlayers.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('hub')}
            className="inline-flex items-center gap-1 rounded-full bg-slate-950/65 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-slate-900 transition"
          >
            <Handshake className="h-3 w-3" />
            <span>Offers</span>
            {pendingIncoming.length > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 text-[9.5px] font-black text-white">
                {pendingIncoming.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('freeAgents')}
            className="inline-flex items-center gap-1 rounded-full bg-slate-950/65 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-slate-900 transition"
          >
            <UserPlus className="h-3 w-3" />
            <span>Free ({freeAgents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('history')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
              activeView === 'history'
                ? 'bg-teal-400 text-slate-950'
                : 'bg-slate-950/65 text-slate-300 hover:text-white'
            }`}
          >
            <History className="h-3 w-3" />
            <span>History</span>
          </button>
        </div>
      </header>

      {/* ============================================================ */}
      {/* VIEW 1: TRANSFER HUB OVERVIEW (NO ACADEMY ELEMENTS)          */}
      {/* ============================================================ */}
      {activeView === 'transfer-hub' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-2 gap-2.5">
          {/* MODULE 01 (Wide Left spanning 2 rows): SHORTLIST & TRATTATIVE */}
          <AuraCard
            delayIndex={0}
            breathing
            auraColor="rgba(245, 176, 22, 0.22)"
            borderColor="#f5b016"
            className="lg:col-span-5 lg:row-span-2 pb-panel-hero p-3.5 flex flex-col justify-between min-h-0"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="min-w-0">
                <div className="font-mono-num text-[10.5px] font-black uppercase tracking-wider text-[#f5b016]">
                  01 // Lista Obiettivi &amp; Trattative
                </div>
                <div className="text-[11px] text-slate-300 font-semibold">
                  {monitoredTotalCount > 0
                    ? `${monitoredTotalCount} Operazioni / Obiettivi Monitorati`
                    : `Target consigliati per ${userClub.shortName}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('favourites')}
                title="Apri Lista Osservati"
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-amber-500/25 transition"
              >
                <Bookmark className="h-3.5 w-3.5 fill-white text-white" />
                <span className="font-mono-num">{favouritePlayers.length}</span>
              </button>
            </div>

            {/* 4 Graphic-Driven Rows (NO photographs — ClubCrests + Position + OVR + Tabular Data) */}
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 py-2">
              {boardFeedItems.map((item) => {
                const fromClub = item.fromClubId ? state.clubs[item.fromClubId] : undefined;
                const toClub = item.toClubId ? state.clubs[item.toClubId] : undefined;
                const pillCls =
                  item.badgeTone === 'blue'
                    ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                    : item.badgeTone === 'amber'
                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                      : item.badgeTone === 'emerald'
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : item.badgeTone === 'teal'
                          ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                          : 'bg-white/10 border-white/15 text-slate-200';
                const isFav = state.shortlistPlayerIds.includes(item.player.id);

                return (
                  <div
                    key={item.key}
                    className="pb-row-spotlight flex-1 min-h-0 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2 flex flex-col justify-between gap-1 hover:border-[#f5b016]/45"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex items-center gap-1 shrink-0">
                          <ClubCrest club={fromClub} size="sm" />
                          {toClub && (
                            <>
                              <ArrowRight className="h-3 w-3 text-slate-500" />
                              <ClubCrest club={toClub} size="sm" />
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(item.player)}
                          className="font-display text-sm xl:text-base font-black uppercase tracking-wide text-white hover:text-white truncate text-left"
                        >
                          {item.player.firstName.charAt(0)}. {item.player.lastName}
                        </button>
                        <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                          ({item.player.age})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-black ${getPositionBadgeClasses(
                            item.player.primaryPosition
                          )}`}
                        >
                          {item.player.primaryPosition}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[11px] font-black text-white">
                          {item.player.baselineOvr}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-slate-300 hidden xl:inline">
                          {item.player.clubId === FREE_AGENT_CLUB_ID
                            ? '€0'
                            : formatMoney(item.player.xtv)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span
                        className={`truncate rounded border px-2 py-0.5 font-mono-num text-[9.5px] font-extrabold uppercase ${pillCls}`}
                      >
                        {item.badgeText}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10.5px] text-slate-400 truncate max-w-[155px] hidden sm:inline">
                          {item.subDetail}
                        </span>
                        {item.kind === 'incoming' && item.offer ? (
                          <button
                            type="button"
                            onClick={() => {
                              setHubTab('received');
                              setActiveModal('hub');
                            }}
                            className="rounded-md bg-sky-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 hover:bg-sky-300"
                          >
                            Gestisci
                          </button>
                        ) : item.kind === 'sent' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setHubTab('sent');
                              setActiveModal('hub');
                            }}
                            className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 hover:bg-amber-300"
                          >
                            Dettagli
                          </button>
                        ) : item.kind === 'loan' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setHubTab('loans');
                              setActiveModal('hub');
                            }}
                            className="rounded-md bg-emerald-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 hover:bg-emerald-300"
                          >
                            Clausole
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleShortlist(item.player.id)}
                              title={isFav ? 'Rimuovi da Shortlist' : 'Salva in Shortlist'}
                              className={`rounded-md p-1 border ${
                                isFav
                                  ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                                  : 'border-white/10 bg-slate-950 text-slate-400 hover:text-amber-300'
                              }`}
                            >
                              <Star className={`h-3 w-3 ${isFav ? 'fill-amber-300' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openNegotiation(item.player, 'Transfer', null)}
                              className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 hover:bg-[#d8ff66]"
                            >
                              Offerta
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Module 01 Bottom Actions */}
            <div className="shrink-0 flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              <AuraButton
                onClick={() => setActiveModal('hub')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#f5b016] px-3 py-2 text-[11px] font-black uppercase tracking-wide text-slate-950 hover:bg-amber-300"
              >
                <span>Apri Hub Trattative ({hubActivityCount})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </AuraButton>
              <button
                type="button"
                onClick={() => setActiveView('search')}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-slate-900/90 px-3 py-2 text-[11px] font-extrabold uppercase text-white hover:border-white transition"
              >
                <Plus className="h-3.5 w-3.5 text-white" />
                <span>Target</span>
              </button>
            </div>
          </AuraCard>

          {/* MODULE 02 (Top Center): RETE SCOUTING */}
          <AuraCard
            delayIndex={1}
            auraColor="rgba(56, 189, 248, 0.2)"
            borderColor="#38bdf8"
            className="lg:col-span-4 lg:row-span-1 pb-panel p-3.5 flex flex-col justify-between min-h-0"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="font-mono-num text-[10.5px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5" />
                <span>02 // Rete Scouting</span>
              </div>
              <span className="font-mono-num text-[10.5px] font-bold text-slate-300">
                {totalPlayersDb.toLocaleString()} DB • {acad?.scouts.filter((s) => s.active).length ?? 0}/3 Scout
              </span>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5 py-1.5">
              {(acad?.scouts ?? []).slice(0, 3).map((scout, sIdx) => {
                const { progressPct, reportedCount } = computeScoutProgress(
                  scout,
                  state.currentDate,
                  prospects.length
                );
                const roleLabel =
                  scout.targetPositions.length > 0
                    ? scout.targetPositions.join('/')
                    : 'Tutte le pos.';
                return (
                  <button
                    key={scout.id}
                    type="button"
                    onClick={() => setActiveView('scout')}
                    className="pb-row-spotlight rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5 text-left space-y-1 hover:border-cyan-400/45"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-white truncate">
                        {scout.assignedCountry}{' '}
                        <span className="text-slate-400 font-semibold">({roleLabel})</span>
                      </span>
                      <span className="font-mono-num text-[10px] font-extrabold text-cyan-300 shrink-0">
                        {progressPct}% • {reportedCount} prospetti
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-slate-200"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.65, delay: 0.1 + sIdx * 0.08 }}
                        style={{ width: `${progressPct}%`, transformOrigin: 'left center' }}
                      />
                    </div>
                  </button>
                );
              })}
              {(acad?.scouts.length ?? 0) === 0 && (
                <div className="text-xs text-slate-400 py-2">
                  Nessun osservatore attivo. Apri la Rete Scouting per assumere fino a 3 scout.
                </div>
              )}
            </div>

            <div className="shrink-0 space-y-1.5 pt-1.5 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-1 text-[10px]">
                <span className="font-extrabold uppercase text-slate-400 mr-0.5">Priorità:</span>
                {priorityPositions.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => openSearchForPosition(pos)}
                    className="rounded border border-white/35 bg-white/10 px-1.5 py-0.5 font-mono-num font-bold text-white hover:bg-white hover:text-slate-950 transition"
                  >
                    {pos}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveView('search')}
                className="w-full inline-flex items-center justify-between rounded-lg border border-white/15 bg-slate-900/90 px-3 py-1.5 text-[11px] font-extrabold uppercase text-white hover:border-cyan-400/60 transition"
              >
                <span>Cerca nel Database Globale</span>
                <ArrowRight className="h-3.5 w-3.5 text-white" />
              </button>
            </div>
          </AuraCard>

          {/* MODULE 03 (Top Right): ULTIMI COLPI & TRANSFER ROOM */}
          <AuraCard
            delayIndex={2}
            auraColor={clubAura}
            className="lg:col-span-3 lg:row-span-1 pb-panel p-3.5 flex flex-col justify-between min-h-0"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="font-mono-num text-[10.5px] font-black uppercase tracking-wider text-white flex items-center gap-1.5 truncate">
                <Globe className="h-3.5 w-3.5 text-[#f5b016] shrink-0" />
                <span>03 // Ultimi Colpi</span>
              </div>
              <span className="font-mono-num text-[10px] font-bold text-slate-400 shrink-0">
                {userLeague?.shortName}
              </span>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center gap-1 py-1.5">
              {state.transferHistory.length > 0
                ? state.transferHistory.slice(0, 4).map((tr, i) => (
                    <div
                      key={`${tr.playerId}-${i}`}
                      className="pb-row-spotlight flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-slate-900/70 px-2.5 py-1 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <ClubCrest club={state.clubs[tr.toClubId]} size="xs" />
                        <span className="font-bold text-white truncate">{tr.playerName}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          → {state.clubs[tr.toClubId]?.shortName ?? tr.toClubId}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono-num text-[10.5px] font-black text-white">
                        {tr.type === 'Loan'
                          ? 'PRESTITO'
                          : tr.fee === 0
                            ? '€0'
                            : formatMoney(tr.fee)}
                      </span>
                    </div>
                  ))
                : leagueSpotlightMovers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openNegotiation(p, 'Transfer', null)}
                      className="pb-row-spotlight flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-slate-900/70 px-2.5 py-1 text-[11px] text-left hover:border-white/45"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <ClubCrest club={state.clubs[p.clubId]} size="xs" />
                        <span className="font-bold text-white truncate">
                          {p.firstName.charAt(0)}. {p.lastName}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {p.primaryPosition} • {p.baselineOvr}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono-num text-[10.5px] font-black text-cyan-300">
                        {formatMoney(p.xtv)}
                      </span>
                    </button>
                  ))}
            </div>

            <div className="shrink-0 space-y-1.5 pt-1.5 border-t border-white/10">
              <div className="font-mono-num text-[10px] font-semibold text-slate-400 truncate">
                {userLeague?.shortName}: {leagueTransferStats.leagueDealsCount} Operazioni •{' '}
                {formatMoney(leagueTransferStats.leagueSpendTotal)} spesi
              </div>
              <button
                type="button"
                onClick={() => setActiveView('history')}
                className="w-full inline-flex items-center justify-between rounded-lg border border-white/15 bg-slate-900/90 px-3 py-1.5 text-[11px] font-extrabold uppercase text-white hover:border-[#f5b016]/60 transition"
              >
                <span>Storico Trasferimenti</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#f5b016]" />
              </button>
            </div>
          </AuraCard>

          {/* MODULE 04 (Bottom Right Wide): SVINCOLATI / FREE AGENTS */}
          <AuraCard
            delayIndex={3}
            auraColor="rgba(34, 211, 238, 0.2)"
            borderColor="#22d3ee"
            className="lg:col-span-7 lg:row-span-1 pb-panel p-3.5 flex flex-col justify-between min-h-0"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="font-mono-num text-[10.5px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5 truncate">
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                <span>04 // Svincolati</span>
              </div>
              <span className="font-mono-num text-[10.5px] font-bold text-slate-300 shrink-0">
                {freeAgents.length} Disp.
              </span>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5 py-1.5">
              {topFreeAgents.map((fa) => (
                <button
                  key={fa.id}
                  type="button"
                  onClick={() => openNegotiation(fa, 'Transfer', null)}
                  className="pb-row-spotlight flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5 text-left text-[11px] hover:border-emerald-400/50"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-black shrink-0 ${getPositionBadgeClasses(
                        fa.primaryPosition
                      )}`}
                    >
                      {fa.primaryPosition}
                    </span>
                    <span className="font-bold text-white truncate">
                      {fa.lastName} <span className="text-slate-400 font-normal">({fa.age})</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num">
                    <span className="font-black text-white">{fa.baselineOvr}</span>
                    <span className="text-[9.5px] font-bold text-amber-300">
                      {getDatapackStarRating(fa.baselineOvr).label}
                    </span>
                    <span className="text-[10px] text-slate-300">
                      {formatAnnualWage(fa.wageWeekly)}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="shrink-0 pt-1.5 border-t border-white/10">
              <button
                type="button"
                onClick={() => setActiveModal('freeAgents')}
                className="w-full inline-flex items-center justify-between rounded-lg border border-white/15 bg-slate-900/90 px-3 py-1.5 text-[11px] font-extrabold uppercase text-white hover:border-emerald-400/60 transition"
              >
                <span>Vedi Tutti gli Svincolati</span>
                <ArrowRight className="h-3.5 w-3.5 text-white" />
              </button>
            </div>
          </AuraCard>
        </div>
      )}

      {/* ============================================================ */}
      {/* VIEW 2: CERCA GIOCATORI (COMPLETE 10-FILTER GLOBAL SCOUT)    */}
      {/* ============================================================ */}
      {activeView === 'search' && (
        <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col gap-2.5 text-xs">
          {/* Smart Natural-Language Scout Query */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseNaturalScoutQuery(smartQuery, allNationalities);
              setPosFilter(parsed.patch.posFilter ?? 'ALL');
              setMinAge(parsed.patch.minAge ?? 16);
              setMaxAge(parsed.patch.maxAge ?? 40);
              setMinOvr(parsed.patch.minOvr ?? 55);
              setNationalityFilter(parsed.patch.nationalityFilter ?? 'ALL');
              setCountryFilter(parsed.patch.countryFilter ?? 'ALL');
              setLeagueFilter('ALL');
              setClubFilter('ALL');
              setLastNameQuery(parsed.patch.lastNameQuery ?? '');
              setSmartTags(parsed.summaryTags);
            }}
            className="shrink-0 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2"
          >
            <Sparkles className="h-3.5 w-3.5 text-white shrink-0" />
            <input
              type="text"
              value={smartQuery}
              onChange={(e) => setSmartQuery(e.target.value)}
              placeholder='Ricerca intelligente (es. "mediano U23 italiano 75+" o "attaccante svincolato")...'
              className="flex-1 min-w-[220px] bg-transparent text-xs text-white placeholder:text-slate-400 outline-none"
            />
            {smartTags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/35 bg-white/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-white"
              >
                {tag}
              </span>
            ))}
            <button
              type="submit"
              className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
            >
              Applica
            </button>
          </form>

          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Nome</span>
              <input
                type="text"
                value={firstNameQuery}
                onChange={(e) => setFirstNameQuery(e.target.value)}
                placeholder="Nome..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white outline-none focus:border-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Cognome</span>
              <input
                type="text"
                value={lastNameQuery}
                onChange={(e) => setLastNameQuery(e.target.value)}
                placeholder="Cognome..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white outline-none focus:border-white"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Età ({minAge}–{maxAge})
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={15}
                  max={maxAge}
                  value={minAge}
                  onChange={(e) =>
                    setMinAge(Math.max(15, Math.min(maxAge, Number(e.target.value) || 15)))
                  }
                  aria-label="Min Age"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono-num"
                />
                <span className="text-slate-500">–</span>
                <input
                  type="number"
                  min={minAge}
                  max={45}
                  value={maxAge}
                  onChange={(e) =>
                    setMaxAge(Math.max(minAge, Math.min(45, Number(e.target.value) || 40)))
                  }
                  aria-label="Max Age"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono-num"
                />
              </div>
            </div>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Posizione</span>
              <select
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
              >
                <option value="ALL">Tutte le posizioni</option>
                {ALL_POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Nazionalità</span>
              <select
                value={nationalityFilter}
                onChange={(e) => setNationalityFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
              >
                <option value="ALL">Tutte le nazionalità</option>
                {allNationalities.map((nat) => (
                  <option key={nat} value={nat}>
                    {nat}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Paese Torneo</span>
              <select
                value={countryFilter}
                onChange={(e) => {
                  setCountryFilter(e.target.value);
                  setLeagueFilter('ALL');
                  setClubFilter('ALL');
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
              >
                <option value="ALL">Tutti i paesi</option>
                <option value={FREE_AGENT_CLUB_ID}>Solo Svincolati</option>
                {allCountries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Campionato</span>
              <select
                value={leagueFilter}
                onChange={(e) => {
                  setLeagueFilter(e.target.value);
                  setClubFilter('ALL');
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
              >
                <option value="ALL">Tutti i campionati</option>
                {filteredLeagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Squadra</span>
              <select
                value={clubFilter}
                onChange={(e) => setClubFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
              >
                <option value="ALL">Tutte le squadre</option>
                {filteredClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">
                OVR Min ({minOvr})
              </span>
              <input
                type="number"
                min={45}
                max={95}
                value={minOvr}
                onChange={(e) => setMinOvr(Number(e.target.value) || 55)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono-num"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={resetScoutFilters}
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 font-bold text-slate-200 hover:border-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Risultati: <strong className="text-white">{scoutResults.length}</strong> /{' '}
              {totalPlayersDb.toLocaleString()} giocatori
            </span>
            <span>Ordinati per Baseline OVR</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-white/10">
            <table className="data-table text-xs">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-800">
                  <th className="py-2 px-2.5">Giocatore</th>
                  <th className="py-2 px-2">Pos</th>
                  <th className="py-2 px-2">Naz</th>
                  <th className="py-2 px-2 text-right">Età</th>
                  <th className="py-2 px-2 text-right">OVR / POT</th>
                  <th className="py-2 px-2 text-right">xTV</th>
                  <th className="py-2 px-2.5 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody>
                {scoutResults.map((p) => {
                  const pClub = state.clubs[p.clubId];
                  const isFav = state.shortlistPlayerIds.includes(p.id);
                  return (
                    <tr key={p.id} className="border-b border-slate-800/60 hover:bg-slate-900/55">
                      <th className="py-1.5 px-2.5 text-left bg-inherit">
                        <div className="flex items-center gap-2">
                          <ClubCrest club={pClub} size="xs" />
                          <div>
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(p)}
                              className="font-bold text-white hover:text-white text-left"
                            >
                              {p.firstName} {p.lastName}
                            </button>
                            <div className="text-[10px] text-slate-400">
                              {p.clubId === FREE_AGENT_CLUB_ID ? 'Svincolato' : pClub?.name}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td className="py-1.5 px-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                            p.primaryPosition
                          )}`}
                        >
                          {p.primaryPosition}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-slate-300 text-[11px]">{p.nationality}</td>
                      <td className="py-1.5 px-2 text-right font-mono-num">{p.age}</td>
                      <td className="py-1.5 px-2 text-right font-mono-num font-bold text-white">
                        {p.baselineOvr} / {p.potential}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num">
                        {p.clubId === FREE_AGENT_CLUB_ID ? 'Free' : formatMoney(p.xtv)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleShortlist(p.id)}
                            title={isFav ? 'Rimuovi dai Preferiti' : 'Aggiungi ai Preferiti'}
                            className={`rounded-md p-1.5 border ${
                              isFav
                                ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                                : 'border-white/10 bg-slate-900 text-slate-400 hover:text-amber-200'
                            }`}
                          >
                            <Star className={`h-3 w-3 ${isFav ? 'fill-amber-300' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openNegotiation(p, 'Transfer', null)}
                            className="rounded-md bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
                          >
                            {p.clubId === FREE_AGENT_CLUB_ID ? 'Ingaggia' : 'Acquista'}
                          </button>
                          {p.clubId !== FREE_AGENT_CLUB_ID && (
                            <button
                              type="button"
                              onClick={() => openNegotiation(p, 'Loan', null)}
                              className="rounded-md bg-cyan-500/20 border border-cyan-500/40 px-2.5 py-1 text-[11px] font-bold text-cyan-200"
                            >
                              Prestito
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* VIEW 3: SCOUT (GLOBAL SCOUTING NETWORK)                      */}
      {/* ============================================================ */}
      {activeView === 'scout' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 text-xs overflow-y-auto pr-1">
          <div className="shrink-0 pb-panel p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono-num text-[11px] font-black uppercase text-cyan-300">
                Rete Osservatori Globale • {acad?.scouts.filter((s) => s.active).length ?? 0}/3 Slot
                Attivi
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Assegna nazione, posizioni target (max 4) e stato attività degli osservatori del
                club.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-slate-400">Priorità Rosa:</span>
              {priorityPositions.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => openSearchForPosition(pos)}
                  className="rounded-lg border border-white/40 bg-white/15 px-2.5 py-1 font-mono-num text-[11px] font-extrabold text-white hover:bg-white hover:text-slate-950 transition"
                >
                  Cerca {pos} →
                </button>
              ))}
            </div>
          </div>

          {academyFeedback && (
            <div className="shrink-0 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-cyan-200 font-semibold">
              {academyFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(acad?.scouts ?? []).map((scout) => {
              const monthlyCost =
                scout.monthlyOperatingCost ??
                getScoutMonthlyOperatingCost(
                  scout.experience,
                  scout.assignedCountry,
                  userLeague?.country
                );
              const { progressPct, reportedCount } = computeScoutProgress(
                scout,
                state.currentDate,
                prospects.length
              );
              return (
                <AuraCard
                  key={scout.id}
                  auraColor="rgba(56, 189, 248, 0.2)"
                  className="pb-panel p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-black uppercase text-white truncate">
                        {scout.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateScout(scout.id, { active: !scout.active })}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            scout.active
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400 border border-white/10'
                          }`}
                        >
                          {scout.active ? 'Attivo' : 'In Pausa'}
                        </button>
                        {onFireScout && (
                          <button
                            type="button"
                            title="Licenzia osservatore"
                            onClick={() => onFireScout(scout.id)}
                            className="rounded border border-rose-500/35 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="font-mono-num text-[11px] text-slate-300 flex justify-between">
                      <span>
                        Exp ★{scout.experience} / Giudizio ★{scout.judgement}
                      </span>
                      <span className="text-white">{formatMoney(monthlyCost)}/mese</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold text-cyan-300">
                        <span>Avanzamento report</span>
                        <span>
                          {progressPct}% • {reportedCount} segnalati
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-slate-200"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Area Geografica
                      </span>
                      <select
                        value={scout.assignedCountry}
                        onChange={(e) =>
                          onUpdateScout(scout.id, { assignedCountry: e.target.value })
                        }
                        className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-white"
                      >
                        {SCOUTABLE_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c} ({Math.round((NATION_YOUTH_RATINGS[c] ?? 0.5) * 100)})
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Ruoli Target (max 4)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {ALL_POSITIONS.map((pos) => {
                          const selected = scout.targetPositions.includes(pos);
                          return (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => toggleScoutTargetPosition(scout, pos)}
                              className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold border transition ${
                                selected
                                  ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                                  : 'border-white/10 bg-slate-950 text-slate-400 hover:text-white'
                              }`}
                            >
                              {pos}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </AuraCard>
              );
            })}
          </div>

          {(acad?.scoutMarket?.length ?? 0) > 0 && (acad?.scouts.length ?? 0) < 3 && onHireScout && (
            <div className="pb-panel p-3.5 space-y-2">
              <div className="font-display text-sm font-black uppercase text-white">
                Osservatori Disponibili sul Mercato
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
                      onClick={() => setAcademyFeedback(onHireScout(cand.id).message)}
                      className="rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 font-bold text-white hover:border-white disabled:opacity-40 transition"
                    >
                      Assumi {cand.name} (★{cand.experience}/★{cand.judgement}) •{' '}
                      {formatMoney(cand.hireCost)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* VIEW 4: SCOUT HUB (RECOMMENDED TARGETS & FREE AGENTS)        */}
      {/* ============================================================ */}
      {activeView === 'scout-hub' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 pb-panel p-4 flex flex-col min-h-0">
            <div className="shrink-0 flex items-center justify-between pb-2 mb-2 border-b border-white/10">
              <h3 className="font-display text-lg font-bold text-white">
                Scouted Targets ({recommendedTargets.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveView('search')}
                className="text-xs font-bold text-teal-300 hover:text-teal-200"
              >
                Advanced Search →
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
              {recommendedTargets.map((p) => {
                const pClub = state.clubs[p.clubId];
                const isFav = state.shortlistPlayerIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 py-2 px-2 rounded-lg hover:bg-white/[0.04] text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(p)}
                      className="flex items-center gap-2.5 min-w-0 text-left"
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${getPositionBadgeClasses(
                          p.primaryPosition
                        )}`}
                      >
                        {p.primaryPosition}
                      </span>
                      <ClubCrest club={pClub} size="xs" />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {p.firstName} {p.lastName}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {pClub?.shortName ?? 'Free'} • Age {p.age} • OVR {p.baselineOvr} ({getDatapackStarRating(p.baselineOvr).label})
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-bold text-teal-300">
                        {formatMoney(p.xtv)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleShortlist(p.id)}
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                          isFav
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-slate-900/70 text-slate-300 hover:text-white'
                        }`}
                      >
                        {isFav ? '★' : '☆'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openNegotiation(p, 'Transfer', null)}
                        className="rounded-lg bg-teal-400 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-teal-300"
                      >
                        Bid
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 pb-panel p-4 flex flex-col min-h-0">
            <div className="shrink-0 flex items-center justify-between pb-2 mb-2 border-b border-white/10">
              <h3 className="font-display text-lg font-bold text-white">
                Top Free Agents ({freeAgents.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal('freeAgents')}
                className="text-xs font-bold text-teal-300 hover:text-teal-200"
              >
                View All →
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
              {freeAgents.slice(0, 14).map((fa) => (
                <div
                  key={fa.id}
                  className="flex items-center justify-between gap-2 py-2 px-2 rounded-lg hover:bg-white/[0.04] text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(fa)}
                    className="flex items-center gap-2 min-w-0 text-left"
                  >
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${getPositionBadgeClasses(
                        fa.primaryPosition
                      )}`}
                    >
                      {fa.primaryPosition}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {fa.firstName} {fa.lastName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Age {fa.age} • {formatAnnualWage(fa.wageWeekly)}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num font-bold text-amber-300">
                      {fa.baselineOvr}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNegotiation(fa, 'Transfer', null)}
                      className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-emerald-300"
                    >
                      Sign €0
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* VIEW 5: STORICO TRASFERIMENTI (FULL TRANSFER ROOM LOG)      */}
      {/* ============================================================ */}
      {activeView === 'history' && (
        <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col gap-3 text-xs">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'Tutti'],
                  ['club', userClub.shortName],
                  ['league', userLeague?.shortName ?? 'Campionato'],
                  ['transfer', 'Definitivi'],
                  ['loan', 'Prestiti'],
                  ['free', 'Svincolati €0'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHistoryFilter(id)}
                  className={`rounded-lg px-3 py-1 text-[11px] font-extrabold border transition ${
                    historyFilter === id
                      ? 'border-[#f5b016] bg-[#f5b016] text-slate-950'
                      : 'border-white/10 bg-slate-900/75 text-slate-300 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="font-mono-num text-[11px] text-slate-300">
              Totale Globale: <strong className="text-white">{leagueTransferStats.globalDealsCount}</strong> affari •{' '}
              <strong className="text-white">
                {formatMoney(leagueTransferStats.globalSpendTotal)}
              </strong>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
            {filteredHistory.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                Nessun trasferimento registrato per questo filtro. Avanza i giorni o completa una
                trattativa per popolare lo storico.
              </div>
            ) : (
              filteredHistory.map((tr, i) => {
                const fromClub = state.clubs[tr.fromClubId];
                const toClub = state.clubs[tr.toClubId];
                const playerObj = state.players[tr.playerId];
                return (
                  <div
                    key={`${tr.playerId}-${i}`}
                    className="rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-[10px] font-bold text-slate-400 shrink-0">
                        S{tr.season} • MW{tr.matchweek}
                      </span>
                      <button
                        type="button"
                        disabled={!playerObj}
                        onClick={() => playerObj && onInspectPlayer(playerObj)}
                        className="font-bold text-white hover:text-white truncate text-left disabled:cursor-default"
                      >
                        {tr.playerName}
                      </button>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                        <ClubCrest club={fromClub} size="xs" />
                        <span>
                          {tr.fromClubId === FREE_AGENT_CLUB_ID
                            ? 'Svincolato'
                            : fromClub?.shortName ?? tr.fromClubId}
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-500" />
                        <ClubCrest club={toClub} size="xs" />
                        <span className="text-white font-bold">
                          {toClub?.shortName ?? tr.toClubId}
                        </span>
                      </div>

                      <span
                        className={`rounded-md px-2.5 py-0.5 font-mono-num text-[11px] font-black ${
                          tr.type === 'Loan'
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                            : tr.fee === 0
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-white/20 text-white border border-white/40'
                        }`}
                      >
                        {tr.type === 'Loan'
                          ? 'PRESTITO'
                          : tr.fee === 0
                            ? '€0 (SVINCOLATO)'
                            : formatMoney(tr.fee)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
      </>
      )}
      </FcViewTransition>

      {/* ============================================================ */}
      {/* POPUP 1: FAVOURITES / SHORTLIST MODAL                        */}
      {/* ============================================================ */}
      <NativeDialog
        open={activeModal === 'favourites'}
        onClose={() => setActiveModal(null)}
        size="lg"
        title="Favourites Watchlist"
        subtitle={`${favouritePlayers.length} giocatori monitorati sul mercato`}
      >
        {favouritePlayers.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 space-y-2">
            <p>
              La tua shortlist è vuota. Usa &quot;Cerca Giocatori&quot; o i target consigliati per
              aggiungere obiettivi.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveModal(null);
                setActiveView('search');
              }}
              className="rounded-xl bg-white px-4 py-2 font-extrabold text-slate-950"
            >
              Cerca Giocatori
            </button>
          </div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1 text-xs">
            {favouritePlayers.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar player={p} size="sm" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(p)}
                      className="font-bold text-white hover:text-white truncate block"
                    >
                      {p.firstName} {p.lastName}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {p.clubId === FREE_AGENT_CLUB_ID ? 'Free Agent' : state.clubs[p.clubId]?.name}{' '}
                      • {p.age}y • {p.primaryPosition} • xTV {formatMoney(p.xtv)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-white mr-1">
                    {p.baselineOvr} / {p.potential}
                  </span>
                  <button
                    type="button"
                    onClick={() => openNegotiation(p, 'Transfer', 'favourites')}
                    className="rounded-lg bg-white px-3 py-1.5 font-extrabold text-slate-950 hover:bg-[#d8ff66]"
                  >
                    Buy
                  </button>
                  {p.clubId !== FREE_AGENT_CLUB_ID && (
                    <button
                      type="button"
                      onClick={() => openNegotiation(p, 'Loan', 'favourites')}
                      className="rounded-lg bg-cyan-500/20 border border-cyan-500/40 px-3 py-1.5 font-bold text-cyan-200"
                    >
                      Loan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleShortlist(p.id)}
                    title="Rimuovi dai Preferiti"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-1.5 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </NativeDialog>

      {/* ============================================================ */}
      {/* POPUP 2: TRANSFER HUB (RECEIVED, SENT & LOAN CLAUSES)        */}
      {/* ============================================================ */}
      <NativeDialog
        open={activeModal === 'hub'}
        onClose={() => setActiveModal(null)}
        size="xl"
        title="Negotiation Hub"
        subtitle="Gestisci offerte ricevute, offerte inviate, prestiti e clausole di riscatto"
      >
        <div className="space-y-4 text-xs">
          <SlidingTabs
            ariaLabel="Hub tabs"
            size="sm"
            value={hubTab}
            onChange={setHubTab}
            items={[
              {
                id: 'received',
                label: 'Received Offers',
                icon: <Inbox className="h-3.5 w-3.5" />,
                badge: pendingIncoming.length,
              },
              {
                id: 'sent',
                label: 'Sent Offers',
                icon: <Send className="h-3.5 w-3.5" />,
                badge: sentOffers.length,
              },
              {
                id: 'loans',
                label: 'Loans & Clauses',
                icon: <ArrowLeftRight className="h-3.5 w-3.5" />,
                badge: activeLoans.length,
              },
            ]}
          />

          {hubTab === 'received' && (
            <div className="space-y-2.5 max-h-[54vh] overflow-y-auto pr-1">
              {state.incomingOffers.length === 0 ? (
                <p className="text-slate-400 py-8 text-center">
                  Nessuna offerta in entrata ricevuta al momento.
                </p>
              ) : (
                state.incomingOffers.map((offer) => {
                  const player = state.players[offer.playerId];
                  const fromClub = state.clubs[offer.fromClubId];
                  return (
                    <div
                      key={offer.id}
                      className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest club={fromClub} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-2 flex-wrap">
                            <span>
                              {player?.firstName} {player?.lastName}
                            </span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                              {offer.type}
                            </span>
                            {offer.loanClause && offer.loanClause.type !== 'DRY_LOAN' && (
                              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                {offer.loanClause.type === 'OBLIGATION_TO_BUY'
                                  ? 'Obligation'
                                  : 'Option'}{' '}
                                {formatMoney(offer.loanClause.buyoutFee)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            Da <strong>{fromClub?.name}</strong> • Offerta:{' '}
                            <strong className="text-white font-mono-num">
                              {formatMoney(offer.fee)}
                            </strong>
                            {offer.sellOnPct > 0 && ` • ${offer.sellOnPct}% rivendita`}
                            {offer.negotiationRound && ` • Round ${offer.negotiationRound}`}
                          </div>
                          <div className="text-[10.5px] text-slate-400 mt-0.5">
                            {offer.responseMessage}
                          </div>
                        </div>
                      </div>

                      {offer.status === 'Pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRespondIncoming(offer.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/30"
                          >
                            <Check className="h-3.5 w-3.5" /> Accept
                          </button>
                          {onNegotiateIncoming && (
                            <button
                              type="button"
                              onClick={() => openSellingCounterModal(offer)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 font-extrabold text-slate-950 hover:bg-[#d8ff66]"
                            >
                              <Handshake className="h-3.5 w-3.5" /> Negotiate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRespondIncoming(offer.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-500/40 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/30"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                            offer.status === 'Accepted'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {offer.status}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {hubTab === 'sent' && (
            <div className="space-y-2.5 max-h-[54vh] overflow-y-auto pr-1">
              {sentOffers.length === 0 ? (
                <p className="text-slate-400 py-8 text-center">
                  Nessuna offerta inviata al momento. Usa Cerca Giocatori o Shortlist per inviare
                  un&apos;offerta.
                </p>
              ) : (
                sentOffers.map((so) => {
                  const player = state.players[so.playerId];
                  const destClub = state.clubs[so.toClubId];
                  return (
                    <div
                      key={so.id}
                      className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white flex items-center gap-2 flex-wrap">
                          <span>
                            {player ? `${player.firstName} ${player.lastName}` : so.playerId}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                            {so.type}
                          </span>
                          {so.targetSquad === 'RESERVE_TEAM' && (
                            <span className="rounded bg-purple-500/20 border border-purple-400/40 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                              Per B / U23
                            </span>
                          )}
                          {so.loanClause && so.loanClause.type !== 'DRY_LOAN' && (
                            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              {so.loanClause.type === 'OBLIGATION_TO_BUY'
                                ? 'Obligation'
                                : 'Option'}{' '}
                              {formatMoney(so.loanClause.buyoutFee)}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          A{' '}
                          {so.toClubId === FREE_AGENT_CLUB_ID
                            ? 'Free Agent'
                            : destClub?.name ?? so.toClubId}{' '}
                          •{' '}
                          {so.fee > 0
                            ? formatMoney(so.fee)
                            : so.type === 'Loan'
                              ? `${so.loanMinMinutesPct ?? 60}% min / ${so.wageSplitPct}% ingaggio`
                              : '€0'}
                        </div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5">
                          {so.responseMessage}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            so.status === 'Accepted'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : so.status === 'Countered'
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {so.status}
                        </span>
                        {so.status !== 'Accepted' && player && player.clubId !== userClub.id && (
                          <button
                            type="button"
                            onClick={() => openNegotiation(player, so.type, 'hub')}
                            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
                          >
                            Re-Bid
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {hubTab === 'loans' && (
            <div className="space-y-4 max-h-[56vh] overflow-y-auto pr-1">
              {onLoanOutPlayer && (
                <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 space-y-3">
                  <div className="font-bold text-white flex items-center justify-between">
                    <span>Cedi in Prestito (con Diritto / Obbligo di Riscatto)</span>
                    {loanOutFeedback && <span className="text-white">{loanOutFeedback}</span>}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      aria-label="Loan out player"
                      value={loanOutPlayerId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setLoanOutPlayerId(pid);
                        const pl = state.players[pid];
                        if (pl) {
                          setLoanOutFee(
                            Math.max(250_000, Math.round((pl.xtv * 1.1) / 50_000) * 50_000)
                          );
                        }
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    >
                      <option value="">Seleziona giocatore...</option>
                      {Object.values(state.players)
                        .filter(
                          (p) =>
                            (p.clubId === userClub.id || p.clubId === reserveClub?.id) &&
                            !p.onLoanFromClubId
                        )
                        .sort((a, b) => a.age - b.age)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.firstName} {p.lastName} ({p.age}y, {p.baselineOvr} OVR)
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Destination club"
                      value={loanOutDestId}
                      onChange={(e) => setLoanOutDestId(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    >
                      <option value="">Club destinazione...</option>
                      {Object.values(state.clubs)
                        .filter((c) => c.id !== userClub.id && c.id !== reserveClub?.id)
                        .sort((a, b) => Math.abs(b.prestige - 69) - Math.abs(a.prestige - 69))
                        .slice(0, 45)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (PR {c.prestige})
                          </option>
                        ))}
                    </select>
                    <select
                      value={loanOutType}
                      onChange={(e) => setLoanOutType(e.target.value as LoanBuyType)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    >
                      <option value="DRY_LOAN">Prestito Secco</option>
                      <option value="OPTION_TO_BUY">Diritto di Riscatto</option>
                      <option value="OBLIGATION_TO_BUY">Obbligo di Riscatto</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={40}
                        max={85}
                        step={5}
                        value={loanOutMinPct}
                        onChange={(e) => setLoanOutMinPct(Number(e.target.value))}
                        title="Minutaggio minimo garantito %"
                        className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={!loanOutPlayerId || !loanOutDestId}
                        onClick={() => {
                          const clause: LoanBuyClause | undefined =
                            loanOutType === 'DRY_LOAN'
                              ? undefined
                              : {
                                  type: loanOutType,
                                  buyoutFee: loanOutFee,
                                  conditionLogic: loanOutLogic,
                                  conditions: loanOutConds,
                                };
                          const res = onLoanOutPlayer(
                            loanOutPlayerId,
                            loanOutDestId,
                            loanOutMinPct,
                            clause
                          );
                          setLoanOutFeedback(res.message);
                          if (res.ok) {
                            setLoanOutPlayerId('');
                            setLoanOutConds([]);
                          }
                        }}
                        className="flex-1 rounded-lg bg-white px-3 py-1.5 font-extrabold text-slate-950 disabled:opacity-40"
                      >
                        Invia
                      </button>
                    </div>
                  </div>

                  {loanOutType !== 'DRY_LOAN' && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-[11px]">
                      <label className="inline-flex items-center gap-1.5">
                        <span className="text-slate-400">Riscatto (€):</span>
                        <input
                          type="number"
                          step={250_000}
                          min={100_000}
                          value={loanOutFee}
                          onChange={(e) => setLoanOutFee(Number(e.target.value))}
                          className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono-num text-white"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setLoanOutLogic((l) => (l === 'ALL' ? 'ANY' : 'ALL'))}
                        className="rounded border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 font-bold text-cyan-200"
                      >
                        Trigger: {loanOutLogic === 'ALL' ? 'Cumulativa (ALL)' : 'Singola (ANY)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLoanOutConds((prev) => [
                            ...prev,
                            {
                              id: `lo-${Date.now()}-${prev.length}`,
                              type: 'APPEARANCES',
                              targetValue: 18,
                            },
                          ])
                        }
                        className="rounded border border-white/15 bg-slate-800 px-2 py-1 font-bold text-white"
                      >
                        + Condizione ({loanOutConds.length})
                      </button>
                      {loanOutConds.map((c, idx) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px]"
                        >
                          <select
                            value={c.type}
                            onChange={(e) => {
                              const nextType = e.target.value as LoanConditionType;
                              setLoanOutConds((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        type: nextType,
                                        targetValue: defaultTargetForCondition(nextType),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="bg-transparent text-white outline-none"
                          >
                            {CONDITION_TYPES.map((ct) => (
                              <option key={ct} value={ct} className="bg-slate-900">
                                {LOAN_CONDITION_LABELS[ct]}
                              </option>
                            ))}
                          </select>
                          {c.type !== 'TEAM_CUP_WIN' && c.type !== 'INDIVIDUAL_AWARD' && (
                            <input
                              type="number"
                              value={c.targetValue}
                              onChange={(e) =>
                                setLoanOutConds((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, targetValue: Number(e.target.value) } : x
                                  )
                                )
                              }
                              className="w-10 bg-slate-950 px-1 text-center font-mono-num text-white"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setLoanOutConds((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-300"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {loanOutPlayerId &&
                    loanOutDestId &&
                    state.players[loanOutPlayerId] &&
                    state.clubs[loanOutDestId] &&
                    (() => {
                      const destClub = state.clubs[loanOutDestId];
                      const destLeague = state.leagues.find((l) => l.id === destClub.leagueId);
                      const fit = evaluateOutgoingLoanFit(
                        state.players[loanOutPlayerId],
                        destClub,
                        destLeague
                      );
                      return <div className="text-[11px] text-cyan-200">{fit.summary}</div>;
                    })()}
                </div>
              )}

              {activeLoans.length === 0 ? (
                <p className="text-slate-400 text-center py-4">
                  Nessun prestito attivo in entrata o uscita.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeLoans.map((p) => {
                    const loanedIn = p.clubId === userClub.id || p.clubId === reserveClub?.id;
                    const progress = p.loanClause
                      ? evaluateLoanClauseProgress({
                          player: p,
                          clause: p.loanClause,
                          borrowerClubId: p.clubId,
                          leagues: state.leagues,
                          cups: state.cups,
                          players: state.players,
                        })
                      : null;
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-white">
                              {p.firstName} {p.lastName} ({p.baselineOvr} OVR)
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {loanedIn
                                ? `In prestito da ${state.clubs[p.onLoanFromClubId!]?.name}`
                                : `In prestito a ${state.clubs[p.clubId]?.name}`}
                              {p.loanMatchesSinceJoined !== undefined &&
                                ` • ${p.loanMatchesSinceJoined} gare (${Math.round(
                                  ((p.loanMinutesPlayed ?? 0) /
                                    Math.max(1, p.loanAvailableMinutes ?? 1)) *
                                    100
                                )}% min)`}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {progress && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                                  progress.triggered
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                }`}
                              >
                                {progress.summaryText}
                              </span>
                            )}
                            {loanedIn &&
                              p.loanClause?.type === 'OPTION_TO_BUY' &&
                              progress?.triggered &&
                              onExerciseLoanOption && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const r = onExerciseLoanOption(p.id);
                                    setQuickFeedback(r.message);
                                  }}
                                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
                                >
                                  Riscatta ({formatMoney(p.loanClause.buyoutFee)})
                                </button>
                              )}
                            {!loanedIn && (
                              <button
                                type="button"
                                onClick={() => onRecallLoan(p.id)}
                                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                              >
                                Richiama
                              </button>
                            )}
                          </div>
                        </div>

                        {progress && progress.items.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {progress.items.map((item) => (
                              <span
                                key={item.condition.id}
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                                  item.met
                                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/35'
                                    : 'bg-slate-800 text-slate-300 border border-white/10'
                                }`}
                              >
                                {formatLoanCondition(item.condition)}: {item.currentLabel} /{' '}
                                {item.targetLabel}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </NativeDialog>

      {/* ============================================================ */}
      {/* POPUP 3: FREE AGENTS MODAL                                   */}
      {/* ============================================================ */}
      <NativeDialog
        open={activeModal === 'freeAgents'}
        onClose={() => setActiveModal(null)}
        size="lg"
        title="Svincolati // Free Agents"
        subtitle="Ingaggia giocatori svincolati tutto l'anno a €0"
      >
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={freeAgentSearch}
            onChange={(e) => setFreeAgentSearch(e.target.value)}
            placeholder="Filtra svincolati per nome, posizione o nazionalità..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none focus:border-white"
          />
          <div className="max-h-[54vh] overflow-y-auto space-y-2 pr-1">
            {freeAgents.slice(0, 60).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <PlayerAvatar player={p} size="xs" />
                  <div>
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(p)}
                      className="font-bold text-white hover:text-white"
                    >
                      {p.firstName} {p.lastName}
                    </button>
                    <div className="text-[10.5px] text-slate-400">
                      {p.primaryPosition} • {p.age}y • {p.nationality} •{' '}
                      {formatAnnualWage(p.wageWeekly)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-white">{p.baselineOvr}</span>
                  <button
                    type="button"
                    onClick={() => openNegotiation(p, 'Transfer', 'freeAgents')}
                    className="rounded-lg bg-white px-3 py-1 font-extrabold text-slate-950"
                  >
                    Ingaggia Gratis
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </NativeDialog>

      {/* ============================================================ */}
      {/* OUTGOING BUY / LOAN + OPTION/OBLIGATION NEGOTIATION MODAL    */}
      {/* ============================================================ */}
      <NativeDialog
        open={Boolean(negotiatingPlayer)}
        onClose={closeNegotiation}
        size="lg"
        title={
          negotiatingPlayer
            ? `Trattativa ${negoMode}: ${negotiatingPlayer.firstName} ${negotiatingPlayer.lastName}`
            : 'Trattativa'
        }
        subtitle={
          negotiatingPlayer
            ? `${
                negotiatingPlayer.clubId === FREE_AGENT_CLUB_ID
                  ? 'Free Agent'
                  : state.clubs[negotiatingPlayer.clubId]?.name
              } • OVR ${negotiatingPlayer.baselineOvr} • xTV ${formatMoney(negotiatingPlayer.xtv)}`
            : ''
        }
      >
        {negotiatingPlayer && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNegoMode('Transfer');
                    setNegoFeedback('');
                  }}
                  className={`rounded-lg px-4 py-2 font-bold ${
                    negoMode === 'Transfer'
                      ? 'bg-white text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {negotiatingPlayer.clubId === FREE_AGENT_CLUB_ID
                    ? 'Ingaggio a Zero'
                    : 'Trasferimento Definitivo'}
                </button>
                {negotiatingPlayer.clubId !== FREE_AGENT_CLUB_ID && (
                  <button
                    type="button"
                    onClick={() => {
                      setNegoMode('Loan');
                      setNegoFeedback('');
                    }}
                    className={`rounded-lg px-4 py-2 font-bold ${
                      negoMode === 'Loan'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Prestito (Diritto / Obbligo)
                  </button>
                )}
              </div>

              {reserveClub && (
                <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => setTargetSquad('FIRST_TEAM')}
                    className={`rounded px-2.5 py-1 text-[11px] font-bold ${
                      targetSquad === 'FIRST_TEAM'
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300'
                    }`}
                  >
                    Prima Squadra
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetSquad('RESERVE_TEAM')}
                    className={`rounded px-2.5 py-1 text-[11px] font-bold ${
                      targetSquad === 'RESERVE_TEAM'
                        ? 'bg-purple-400 text-slate-950'
                        : 'text-slate-300'
                    }`}
                  >
                    {reserveClub.shortName} (B/U23)
                  </button>
                </div>
              )}
            </div>

            {negoMode === 'Transfer' && negotiatingPlayer.clubId !== FREE_AGENT_CLUB_ID ? (
              (() => {
                const installmentTotal =
                  Math.round(((offerFee * deferredPct) / 100) / 50_000) * 50_000;
                const upfrontCash = Math.max(0, offerFee - installmentTotal);
                const scrPreview = canClubAffordTransferScr(
                  userClub,
                  userSquadPlayers,
                  userLeague,
                  upfrontCash,
                  offerFee,
                  negotiatingPlayer.wageWeekly * 52,
                  4,
                  installmentTotal
                );
                const preDealSim = simulatePreDealCompliance(
                  userClub,
                  userSquadPlayers,
                  userLeague,
                  {
                    totalFeeEur: offerFee,
                    annualWageEur: negotiatingPlayer.wageWeekly * 52,
                    contractYears: 4,
                  },
                  state.currentDate
                );
                const hasNonAggressionPact = (state.gentlemanAgreements ?? []).some(
                  (ag) =>
                    ag.type === 'CLUB_NON_AGGRESSION_PACT' &&
                    ag.status === 'ACTIVE' &&
                    ((ag.clubId === userClub.id && ag.counterpartyClubId === negotiatingPlayer.clubId) ||
                      (ag.clubId === negotiatingPlayer.clubId && ag.counterpartyClubId === userClub.id))
                );
                const tensionPct = Math.max(
                  10,
                  Math.min(
                    100,
                    Math.round((offerFee / Math.max(1, negotiatingPlayer.xtv * 1.15)) * 85)
                  )
                );

                return (
                  <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-white/10 pb-2">
                      <span>
                        Gradimento Club:{' '}
                        <strong
                          className={
                            tensionPct >= 75
                              ? 'text-emerald-300'
                              : tensionPct >= 50
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }
                        >
                          {tensionPct}%
                        </strong>
                      </span>
                      <span>
                        SCR:{' '}
                        <strong
                          className={
                            scrPreview.allowed && preDealSim.riskLevel !== 'CRITICAL'
                              ? 'text-cyan-300 font-mono-num'
                              : 'text-rose-400 font-mono-num'
                          }
                        >
                          {preDealSim.projectedScrPct}% / {preDealSim.uefaCapPct}%
                        </strong>
                      </span>
                      <span className="font-mono-num text-slate-300">
                        Amort 5Y: <strong className="text-white">{formatMoney(preDealSim.annualAmortizationEur)}/y</strong>
                      </span>
                      {lastInterestScore !== null && (
                        <span>
                          Interesse Giocatore:{' '}
                          <strong className="text-white font-mono-num">
                            {lastInterestScore}/100
                          </strong>
                        </span>
                      )}
                    </div>

                    {(preDealSim.warnings.length > 0 || hasNonAggressionPact) && (
                      <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200 space-y-0.5">
                        {hasNonAggressionPact && (
                          <div>Non-Aggression Pact active with selling club: direct signing will break pact.</div>
                        )}
                        {preDealSim.warnings.map((w, wi) => (
                          <div key={wi}>{w}</div>
                        ))}
                      </div>
                    )}

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-slate-300">Offerta Totale Cartellino</span>
                        <span className="font-mono-num font-bold text-white">
                          {formatMoney(offerFee)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={Math.max(100_000, Math.round(negotiatingPlayer.xtv * 0.5))}
                        max={Math.round(negotiatingPlayer.xtv * 2.2)}
                        step={50_000}
                        value={offerFee}
                        onChange={(e) => setOfferFee(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">Rate Differite</span>
                          <span className="font-mono-num font-bold text-cyan-300">
                            {deferredPct}% ({formatMoney(installmentTotal)})
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={60}
                          step={10}
                          value={deferredPct}
                          onChange={(e) => setDeferredPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">% Futura Rivendita</span>
                          <span className="font-mono-num font-bold text-white">{sellOnPct}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={25}
                          step={5}
                          value={sellOnPct}
                          onChange={(e) => setSellOnPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-400">Durata Rate:</span>
                        {([1, 2, 3] as const).map((y) => (
                          <button
                            key={y}
                            type="button"
                            onClick={() => setInstallmentYears(y)}
                            className={`rounded px-2 py-0.5 font-bold ${
                              installmentYears === y
                                ? 'bg-cyan-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {y}a
                          </button>
                        ))}
                      </div>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
                        <input
                          type="checkbox"
                          checked={loanBack}
                          onChange={(e) => setLoanBack(e.target.checked)}
                        />
                        <span>Prestito di ritorno fino a fine stagione</span>
                      </label>
                    </div>
                  </div>
                );
              })()
            ) : negotiatingPlayer.clubId === FREE_AGENT_CLUB_ID ? (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-emerald-100">
                Ingaggia {negotiatingPlayer.firstName} {negotiatingPlayer.lastName} come svincolato
                (€0 cartellino) per{' '}
                <strong>
                  {targetSquad === 'RESERVE_TEAM' && reserveClub ? reserveClub.name : userClub.name}
                </strong>
                .
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-300">Minutaggio Minimo</span>
                      <span className="font-mono-num font-bold text-cyan-300">{loanMinMins}%</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={85}
                      step={5}
                      value={loanMinMins}
                      onChange={(e) => setLoanMinMins(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-300">Quota Ingaggio Coperta</span>
                      <span className="font-mono-num font-bold text-white">{loanWagePct}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={5}
                      value={loanWagePct}
                      onChange={(e) => setLoanWagePct(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="border-t border-white/10 pt-3 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['DRY_LOAN', 'Prestito Secco'],
                        ['OPTION_TO_BUY', 'Diritto di Riscatto'],
                        ['OBLIGATION_TO_BUY', 'Obbligo di Riscatto'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLoanBuyType(id)}
                        className={`rounded-lg border px-2.5 py-1.5 font-bold ${
                          loanBuyType === id
                            ? 'border-white bg-white/20 text-white'
                            : 'border-white/10 bg-slate-950 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {loanBuyType !== 'DRY_LOAN' && (
                    <div className="space-y-2.5 rounded-xl border border-white/10 bg-slate-950/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2">
                          <span className="text-slate-400">Riscatto (€):</span>
                          <input
                            type="number"
                            step={100_000}
                            min={100_000}
                            value={loanBuyoutFee}
                            onChange={(e) => setLoanBuyoutFee(Number(e.target.value))}
                            className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-num font-bold text-white"
                          />
                        </label>

                        <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 p-0.5">
                          <button
                            type="button"
                            onClick={() => setLoanCondLogic('ALL')}
                            className={`rounded px-2.5 py-1 text-[10.5px] font-bold ${
                              loanCondLogic === 'ALL'
                                ? 'bg-cyan-400 text-slate-950'
                                : 'text-slate-300'
                            }`}
                          >
                            Cumulativa (ALL)
                          </button>
                          <button
                            type="button"
                            onClick={() => setLoanCondLogic('ANY')}
                            className={`rounded px-2.5 py-1 text-[10.5px] font-bold ${
                              loanCondLogic === 'ANY'
                                ? 'bg-cyan-400 text-slate-950'
                                : 'text-slate-300'
                            }`}
                          >
                            Singola (ANY)
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={newCondType}
                          onChange={(e) => {
                            const t = e.target.value as LoanConditionType;
                            setNewCondType(t);
                            setNewCondVal(defaultTargetForCondition(t));
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                        >
                          {CONDITION_TYPES.map((ct) => (
                            <option key={ct} value={ct}>
                              {LOAN_CONDITION_LABELS[ct]}
                            </option>
                          ))}
                        </select>

                        {newCondType === 'INDIVIDUAL_AWARD' ? (
                          <select
                            value={newCondVal}
                            onChange={(e) => setNewCondVal(Number(e.target.value))}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                          >
                            {Object.entries(INDIVIDUAL_AWARD_LABELS).map(([k, lbl]) => (
                              <option key={k} value={Number(k)}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        ) : newCondType === 'TEAM_CUP_WIN' ? (
                          <span className="rounded bg-white/10 px-2 py-1 text-slate-300">
                            Qualsiasi Trofeo Coppa
                          </span>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={newCondVal}
                            onChange={(e) => setNewCondVal(Number(e.target.value) || 1)}
                            className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white"
                          />
                        )}

                        <button
                          type="button"
                          onClick={handleAddLoanCondition}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 font-bold text-white hover:bg-white hover:text-slate-950"
                        >
                          <Plus className="h-3.5 w-3.5" /> Aggiungi Condizione
                        </button>
                      </div>

                      {loanConditions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {loanConditions.map((cond) => (
                            <span
                              key={cond.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-cyan-200"
                            >
                              {formatLoanCondition(cond)}
                              <button
                                type="button"
                                onClick={() =>
                                  setLoanConditions((prev) =>
                                    prev.filter((x) => x.id !== cond.id)
                                  )
                                }
                                className="text-rose-300 hover:text-white"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {negoFeedback && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
                {negoFeedback}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeNegotiation}
                className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
              >
                Annulla
              </button>
              <AuraButton
                onClick={handleBidSubmit}
                className="rounded-xl bg-white px-5 py-2 font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
              >
                Invia Offerta {negoMode}
              </AuraButton>
            </div>
          </div>
        )}
      </NativeDialog>

      {/* ============================================================ */}
      {/* INCOMING SELLING COUNTER-OFFER NEGOTIATION MODAL             */}
      {/* ============================================================ */}
      <NativeDialog
        open={Boolean(counterOfferTarget)}
        onClose={closeSellingCounterModal}
        title="Contro-Negozia Offerta Ricevuta"
        subtitle={
          counterOfferTarget
            ? `${state.clubs[counterOfferTarget.fromClubId]?.name} offre per ${
                state.players[counterOfferTarget.playerId]?.firstName
              } ${state.players[counterOfferTarget.playerId]?.lastName}`
            : ''
        }
      >
        {counterOfferTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 flex items-center justify-between">
              <div>
                <div className="text-slate-400">
                  Offerta Attuale Acquirente (Round {counterOfferTarget.negotiationRound ?? 1})
                </div>
                <div className="font-mono-num text-xl font-extrabold text-white">
                  {formatMoney(counterOfferTarget.fee)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-400">xTV Giocatore</div>
                <div className="font-mono-num text-base font-bold text-white">
                  {formatMoney(state.players[counterOfferTarget.playerId]?.xtv ?? 0)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-400 block">Richiesta Cartellino (€)</span>
                <input
                  type="number"
                  step={50_000}
                  min={50_000}
                  value={sellCounterFee}
                  onChange={(e) => setSellCounterFee(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num font-bold text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">
                  Clausola Rivendita ({sellCounterPct}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={5}
                  value={sellCounterPct}
                  onChange={(e) => setSellCounterPct(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </label>
            </div>

            {counterOfferTarget.type === 'Transfer' && (
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sellCounterLoanBack}
                  onChange={(e) => setSellCounterLoanBack(e.target.checked)}
                />
                <span>Includi prestito di ritorno fino a fine stagione</span>
              </label>
            )}

            {sellCounterMsg && (
              <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3 text-cyan-200">
                {sellCounterMsg}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeSellingCounterModal}
                className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
              >
                Torna all&apos;Hub
              </button>
              <AuraButton
                disabled={!onNegotiateIncoming}
                onClick={() => {
                  if (!onNegotiateIncoming) return;
                  const res = onNegotiateIncoming(
                    counterOfferTarget.id,
                    sellCounterFee,
                    sellCounterPct,
                    sellCounterLoanBack
                  );
                  setSellCounterMsg(res.message);
                  if (res.offer) setCounterOfferTarget(res.offer);
                  if (res.status === 'Accepted' || res.status === 'WalkedAway') {
                    setQuickFeedback(res.message);
                    setTimeout(() => closeSellingCounterModal(), 700);
                  }
                }}
                className="rounded-xl bg-white px-5 py-2 font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
              >
                Invia Controproposta
              </AuraButton>
            </div>
          </div>
        )}
      </NativeDialog>
    </div>
  );
};
