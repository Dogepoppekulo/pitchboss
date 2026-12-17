import { evaluateTransferGates } from './transfer-gates';
import { Club, League, LoanBuyClause, Player, TransferOffer } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Expected Transfer Value (xTV) anchored to baselineOvr, potential headroom,
 * age curve shaped by growthProfile, remaining contract years, and league prestige.
 */
export function calculateXTV(player: Player, leaguePrestige: number): number {
  const ovr = player.baselineOvr;
  // Exponential market curve matching modern 2026/27 football valuation (€150k -> €150M)
  const baseCurve =
    ovr <= 50
      ? 150_000
      : Math.pow((ovr - 50) / 10, 4.75) * 140_000;

  const potentialBonus =
    player.age <= 24 ? 1 + Math.max(0, player.potential - ovr) * 0.042 : 1;

  let ageFactor = 1.0;
  if (player.age <= 20) ageFactor = 1.18;
  else if (player.age <= 25) ageFactor = 1.24;
  else if (player.age <= 28) ageFactor = 1.08;
  else if (player.age <= 31) {
    ageFactor = player.growthProfile === 'Late Bloomer' || player.growthProfile === 'Consistent Performer' ? 0.85 : 0.72;
  } else {
    ageFactor = Math.max(0.24, 0.68 - (player.age - 31) * 0.1);
  }

  const contractFactor =
    player.contractYearsLeft <= 1
      ? 0.68
      : player.contractYearsLeft === 2
        ? 0.9
        : player.contractYearsLeft >= 4
          ? 1.1
          : 1.0;

  const prestigeFactor = 0.75 + (leaguePrestige / 100) * 0.45;
  const formFactor = 1 + player.dynamicOvrMod * 0.025;

  const raw = baseCurve * potentialBonus * ageFactor * contractFactor * prestigeFactor * formFactor;
  // Round cleanly to nearest €50k
  return Math.max(150_000, Math.round(raw / 50_000) * 50_000);
}

export interface TransferEvaluationResult {
  decision: 'Accepted' | 'Counter' | 'Rejected' | 'Hijacked';
  counterFee?: number;
  hijackedByClubId?: string;
  hijackFee?: number;
  interestScore?: number;
  askingPrice?: number;
  isMarquee?: boolean;
  gateBlocked?: 1 | 2 | 3 | 4;
  message: string;
}

export interface TransferEvaluationContext {
  currentDate?: string;
  currentSeason?: number;
  sellerLeague?: League;
  buyerLeague?: League;
  upfrontCash?: number;
  deferredAmount?: number;
  isAiBuyer?: boolean;
}

/**
 * Evaluates a transfer bid anchored to xTV and all 4 Anti-Unrealistic Transfer Gates.
 * Fixes FC27's 90% hijack spam by filtering hijack candidates strictly by
 * genuine rivalry/title-race relevance, positional need, SCR compliance, and interest score.
 */
export function evaluateTransferOffer(
  player: Player,
  sellerClub: Club,
  buyerClub: Club,
  offerFee: number,
  sellOnPct: number,
  allClubs: Club[],
  allPlayers: Record<string, Player>,
  rngFloat: () => number,
  context?: TransferEvaluationContext
): TransferEvaluationResult {
  const res = evaluateTransferGates({
    player,
    sellerClub,
    buyerClub,
    sellerLeague: context?.sellerLeague,
    buyerLeague: context?.buyerLeague,
    allClubs,
    allPlayers,
    totalFee: offerFee,
    upfrontCash: context?.upfrontCash ?? offerFee,
    deferredAmount: context?.deferredAmount ?? 0,
    sellOnPct,
    currentDate: context?.currentDate ?? '2026-08-20',
    currentSeason: context?.currentSeason ?? 1,
    isAiBuyer: context?.isAiBuyer ?? false,
    rngFloat,
  });

  return {
    decision: res.decision,
    counterFee: res.counterFee,
    hijackedByClubId: res.hijackedByClubId,
    hijackFee: res.hijackFee,
    interestScore: res.interestScore,
    askingPrice: res.askingPrice,
    isMarquee: res.isMarquee,
    gateBlocked: res.gateBlocked,
    message: res.message,
  };
}

/**
 * Evaluates a loan deal with negotiable minimum minutes percentage (30%-85%),
 * directly addressing the FC27 community complaint on loan promises.
 */
export function evaluateLoanOffer(
  player: Player,
  ownerClub: Club,
  borrowerClub: Club,
  minMinutesPct: number,
  wageSplitPct: number,
  loanClause?: LoanBuyClause
): { accepted: boolean; message: string } {
  if (player.onLoanFromClubId) {
    return { accepted: false, message: `${player.lastName} is already out on loan.` };
  }
  if (ownerClub.id === borrowerClub.id || ownerClub.id === borrowerClub.reserveClubId) {
    return { accepted: false, message: 'Cannot loan a player from your own club structure.' };
  }
  const hasBuyClause = loanClause && loanClause.type !== 'DRY_LOAN';
  const maxAgeForLoan = hasBuyClause ? 29 : 24;
  if (player.age > maxAgeForLoan && player.baselineOvr >= 77 && player.squadRolePromised === 'Crucial') {
    return {
      accepted: false,
      message: `${ownerClub.name} refuses to loan a Crucial first-team starter.`,
    };
  }

  if (loanClause && loanClause.type !== 'DRY_LOAN') {
    const minBuyoutRatio = loanClause.type === 'OBLIGATION_TO_BUY' ? 0.8 : 0.85;
    const minAllowedFee = Math.round((player.xtv * minBuyoutRatio) / 50_000) * 50_000;
    if (loanClause.buyoutFee < minAllowedFee) {
      return {
        accepted: false,
        message: `${ownerClub.name} demands at least €${(minAllowedFee / 1_000_000).toFixed(2)}M for a ${loanClause.type === 'OBLIGATION_TO_BUY' ? 'buy obligation' : 'buy option'} clause.`,
      };
    }
  }

  const buyFeeRelaxation =
    loanClause && loanClause.type !== 'DRY_LOAN' && loanClause.buyoutFee >= player.xtv * 0.95 ? 10 : 0;
  const requiredMinMinutes = Math.max(30, (player.age <= 21 ? 55 : 40) - buyFeeRelaxation);
  if (minMinutesPct < requiredMinMinutes) {
    return {
      accepted: false,
      message: `${ownerClub.name} insists on at least ${requiredMinMinutes}% minimum minutes guarantee for ${player.lastName}'s development.`,
    };
  }

  if (wageSplitPct < 50 && borrowerClub.prestige > ownerClub.prestige - 8) {
    return {
      accepted: false,
      message: `${ownerClub.name} requires at least 50% wage coverage from clubs of your stature.`,
    };
  }

  const clauseSummary =
    loanClause && loanClause.type !== 'DRY_LOAN'
      ? ` with ${loanClause.type === 'OBLIGATION_TO_BUY' ? 'Obligation' : 'Option'} to Buy (€${(loanClause.buyoutFee / 1_000_000).toFixed(2)}M)`
      : '';

  return {
    accepted: true,
    message: `Loan agreed${clauseSummary}! ${borrowerClub.name} guarantees ${clamp(minMinutesPct, 30, 85)}% minutes & ${wageSplitPct}% wages.`,
  };
}

/**
 * Multi-round counter-negotiation when the user negotiates an incoming purchase or loan-buyout offer.
 */
export function evaluateIncomingCounterOffer(params: {
  offer: TransferOffer;
  player: Player;
  sellerClub: Club;
  buyerClub: Club;
  counterFee: number;
  counterSellOnPct: number;
  counterLoanBack?: boolean;
  rngFloat: () => number;
}): {
  status: 'Accepted' | 'Counter' | 'WalkedAway';
  nextFee?: number;
  nextSellOnPct?: number;
  message: string;
} {
  const { offer, player, buyerClub, counterFee, counterSellOnPct, counterLoanBack, rngFloat } = params;
  const round = offer.negotiationRound ?? 1;
  const maxBuyerBudget = Math.min(
    buyerClub.finances.transferBudget > 0 ? buyerClub.finances.transferBudget * 1.15 : player.xtv * 1.4,
    offer.maxBuyerValuation ?? Math.round((Math.max(offer.fee * 1.2, player.xtv * 1.18)) / 50_000) * 50_000
  );

  // Sell-on and loan-back add effective friction to the buyer's valuation
  const clausePenaltyPct =
    clamp(counterSellOnPct, 0, 35) * 0.008 + (counterLoanBack ? 0.07 : 0);
  const effectiveAsk = Math.round(counterFee * (1 + clausePenaltyPct));

  if (effectiveAsk > maxBuyerBudget * 1.28) {
    return {
      status: 'WalkedAway',
      message: `${buyerClub.name} walked away — €${(counterFee / 1_000_000).toFixed(2)}M${counterSellOnPct > 0 ? ` + ${counterSellOnPct}% sell-on` : ''} exceeds their €${(maxBuyerBudget / 1_000_000).toFixed(2)}M valuation.`,
    };
  }

  if (effectiveAsk <= maxBuyerBudget) {
    return {
      status: 'Accepted',
      nextFee: Math.round(counterFee / 50_000) * 50_000,
      nextSellOnPct: clamp(counterSellOnPct, 0, 35),
      message: `${buyerClub.name} accepted your €${(counterFee / 1_000_000).toFixed(2)}M demand${counterSellOnPct > 0 ? ` (${counterSellOnPct}% sell-on)` : ''}${counterLoanBack ? ' with loan-back' : ''}!`,
    };
  }

  if (round >= 3) {
    return {
      status: 'WalkedAway',
      message: `${buyerClub.name} walked away after Round ${round} talks reached an impasse.`,
    };
  }

  const headroom = Math.max(50_000, maxBuyerBudget - offer.fee);
  const stepRatio = 0.45 + rngFloat() * 0.25;
  const nextFee = Math.min(
    Math.round(maxBuyerBudget / 50_000) * 50_000,
    Math.round((offer.fee + headroom * stepRatio) / 50_000) * 50_000
  );
  const nextSellOnPct = Math.max(0, Math.min(counterSellOnPct, round === 1 ? 15 : 10));

  return {
    status: 'Counter',
    nextFee: Math.max(offer.fee, nextFee),
    nextSellOnPct,
    message: `${buyerClub.name} countered at €${(Math.max(offer.fee, nextFee) / 1_000_000).toFixed(2)}M${nextSellOnPct > 0 ? ` (${nextSellOnPct}% sell-on)` : ''}.`,
  };
}

export function generateIncomingAiOffer(
  player: Player,
  userClub: Club,
  aiBuyer: Club,
  matchweek: number,
  rngFloat: () => number
): TransferOffer {
  // 25% chance for younger players to attract a Loan + Option/Obligation bid
  if (player.age <= 24 && rngFloat() < 0.25) {
    const isOblig = rngFloat() < 0.45;
    const buyoutFee = Math.max(250_000, Math.round((player.xtv * (1.02 + rngFloat() * 0.16)) / 50_000) * 50_000);
    const clause: LoanBuyClause = {
      type: isOblig ? 'OBLIGATION_TO_BUY' : 'OPTION_TO_BUY',
      buyoutFee,
      conditionLogic: 'ALL',
      conditions: [
        {
          id: `cond-${matchweek}-${player.id}`,
          type: 'APPEARANCES',
          targetValue: 18,
        },
      ],
    };
    return {
      id: `offer-loan-${matchweek}-${player.id}-${aiBuyer.id}`,
      type: 'Loan',
      direction: 'INCOMING',
      playerId: player.id,
      fromClubId: aiBuyer.id,
      toClubId: userClub.id,
      fee: buyoutFee,
      sellOnPct: 0,
      wageSplitPct: 80,
      loanMinMinutesPct: 60,
      loanClause: clause,
      negotiationRound: 1,
      maxBuyerValuation: Math.round((buyoutFee * 1.18) / 50_000) * 50_000,
      status: 'Pending',
      createdMatchweek: matchweek,
      responseMessage: `${aiBuyer.name} proposed a loan with ${isOblig ? 'Obligation' : 'Option'} to Buy (€${(buyoutFee / 1_000_000).toFixed(2)}M after ≥18 apps) for ${player.firstName} ${player.lastName}.`,
    };
  }

  const bidRatio = 0.88 + rngFloat() * 0.22;
  const fee = Math.max(150_000, Math.round((player.xtv * bidRatio) / 50_000) * 50_000);
  const maxVal = Math.max(
    fee + 150_000,
    Math.round((Math.max(fee * 1.16, player.xtv * (1.1 + rngFloat() * 0.18))) / 50_000) * 50_000
  );
  return {
    id: `offer-${matchweek}-${player.id}-${aiBuyer.id}`,
    type: 'Transfer',
    direction: 'INCOMING',
    playerId: player.id,
    fromClubId: aiBuyer.id,
    toClubId: userClub.id,
    fee,
    sellOnPct: rngFloat() < 0.35 ? 10 : 0,
    wageSplitPct: 100,
    negotiationRound: 1,
    maxBuyerValuation: maxVal,
    status: 'Pending',
    createdMatchweek: matchweek,
    responseMessage: `${aiBuyer.name} submitted a €${(fee / 1_000_000).toFixed(2)}M bid for ${player.firstName} ${player.lastName} (xTV €${(player.xtv / 1_000_000).toFixed(2)}M).`,
  };
}
