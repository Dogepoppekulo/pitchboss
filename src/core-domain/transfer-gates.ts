import { diffDays } from './calendar';
import { canClubAffordTransferScr, ScrComplianceReport } from './scr';
import { Club, League, Player, getPositionGroup } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Football Manager style 1..10,000 Club Reputation anchored to Club Prestige & League Prestige.
 */
export function getClubReputation10k(club: Club, league?: League): number {
  const leagueP = league?.prestige ?? 75;
  const raw = club.prestige * 82 + leagueP * 18 + (club.isInEuropeanCompetition ? 350 : 0);
  return clamp(Math.round(raw), 2500, 9750);
}

export interface InterestEvaluation {
  score: number; // 0..100 (target >= 65 to agree personal terms)
  reasons: string[];
}

/**
 * Gate 4 Player Utility / Interest Score (0..100).
 * Fixes:
 * - Elite U29 step-down to lower-reputation clubs (e.g. Mbappe/Haaland to mid-table)
 * - Historic rival betrayal by loyal/homegrown/marquee icons (e.g. McTominay to Man City)
 * - Unrealistic over-30 luxury-wage lateral transfers ("Alaba to Juve")
 */
export function computePlayerInterestScore(params: {
  player: Player;
  sellerClub: Club;
  buyerClub: Club;
  sellerLeague?: League;
  buyerLeague?: League;
  proposedWageWeekly: number;
  isHistoricRival: boolean;
  isMarquee: boolean;
}): InterestEvaluation {
  const {
    player,
    sellerClub,
    buyerClub,
    sellerLeague,
    buyerLeague,
    proposedWageWeekly,
    isHistoricRival,
    isMarquee,
  } = params;

  const reasons: string[] = [];
  const sellerRep = getClubReputation10k(sellerClub, sellerLeague);
  const buyerRep = getClubReputation10k(buyerClub, buyerLeague);
  const repDelta = buyerRep - sellerRep;

  let score = 68;

  // Prestige & Competition factor
  if (repDelta >= 450) {
    score += 14;
    reasons.push('Attracted by step up in club stature');
  } else if (repDelta <= -700) {
    score -= 22;
    reasons.push('Reluctant to drop down in reputation');
  }

  if (buyerClub.isInEuropeanCompetition && !sellerClub.isInEuropeanCompetition) {
    score += 10;
    reasons.push('Motivated by Champions Cup football');
  } else if (!buyerClub.isInEuropeanCompetition && sellerClub.isInEuropeanCompetition && player.baselineOvr >= 82) {
    score -= 14;
    reasons.push('Wants European Champions Cup football');
  }

  // Elite U29 Step-Down Block (Gate 4 hard safeguard)
  if (player.baselineOvr >= 86 && player.age <= 29 && sellerRep >= 8600 && repDelta < -500) {
    score -= 48;
    reasons.push('World-class prime star rejects move to lower-reputation club');
  }

  // Historic Rival Betrayal Penalty (P_TradimentoRivale)
  const loyalty = player.loyaltyToClub ?? 55;
  if (isHistoricRival && (player.isHomegrown || loyalty >= 72 || isMarquee)) {
    score -= 55;
    reasons.push(`Refuses direct betrayal to historic rival ${buyerClub.name}`);
  } else if (isHistoricRival) {
    score -= 22;
  }

  // Veteran "Alaba rule": 30+ elite earner won't downgrade unless contract <= 1y or unhappy
  if (
    player.age >= 30 &&
    player.baselineOvr >= 81 &&
    repDelta < -350 &&
    player.contractYearsLeft > 1 &&
    player.morale >= 52
  ) {
    score -= 34;
    reasons.push('Established veteran prefers seeing out current deal');
  }

  // Return to homeland affinity
  if (buyerLeague && player.nationality === buyerLeague.country) {
    score += 6;
    reasons.push('Appeals to return to home country league');
  }

  // Wage incentive
  const wageRatio = proposedWageWeekly / Math.max(1500, player.wageWeekly);
  if (wageRatio >= 1.2) score += 8;
  else if (wageRatio < 0.85) score -= 12;

  // Low morale / low playing time helps willingness to move
  if (player.morale < 48) {
    score += 12;
    reasons.push('Open to a fresh challenge due to low morale');
  }

  return {
    score: clamp(Math.round(score), 0, 100),
    reasons,
  };
}

export interface TransferGateParams {
  player: Player;
  sellerClub: Club;
  buyerClub: Club;
  sellerLeague?: League;
  buyerLeague?: League;
  allClubs: Club[];
  allPlayers: Record<string, Player>;
  totalFee: number;
  upfrontCash: number;
  deferredAmount: number;
  sellOnPct: number;
  currentDate: string;
  currentSeason: number;
  isAiBuyer: boolean;
  rngFloat: () => number;
}

export interface TransferGateDecision {
  decision: 'Accepted' | 'Counter' | 'Rejected' | 'Hijacked';
  gateBlocked?: 1 | 2 | 3 | 4;
  askingPrice: number;
  counterFee?: number;
  hijackedByClubId?: string;
  hijackFee?: number;
  interestScore: number;
  isMarquee: boolean;
  scrReport?: ScrComplianceReport;
  message: string;
}

/**
 * 4 Sequential Transfer Decision Gates:
 * Gate 1: Club Policy (e.g. Athletic Bilbao BASQUE_CANTERA), Transfer Embargo, 400-Day Lock
 * Gate 2: Seller Willingness, Marquee 1/Window Protection, Rival & Contract AskPrice
 * Gate 3: Buyer Tactical/Age-Value Fit (for AI) + Live SCR / SSR Solvency Pre-Check (All)
 * Gate 4: Player Interest Score (>= 65) + Selective Rival Hijacking (<= 15%)
 */
export function evaluateTransferGates(params: TransferGateParams): TransferGateDecision {
  const {
    player,
    sellerClub,
    buyerClub,
    sellerLeague,
    buyerLeague,
    allClubs,
    allPlayers,
    totalFee,
    upfrontCash,
    deferredAmount,
    sellOnPct,
    currentDate,
    currentSeason,
    isAiBuyer,
    rngFloat,
  } = params;

  const isReleaseClauseMet = Boolean(player.releaseClause && totalFee >= player.releaseClause);
  const sellerSquad = Object.values(allPlayers).filter((p) => p.clubId === sellerClub.id);
  const buyerSquad = Object.values(allPlayers).filter((p) => p.clubId === buyerClub.id);
  const isMarquee =
    player.baselineOvr >= 82 &&
    sellerSquad.filter((p) => p.baselineOvr > player.baselineOvr).length <= 2;
  const isHistoricRival =
    sellerClub.rivalClubIds.includes(buyerClub.id) ||
    buyerClub.rivalClubIds.includes(sellerClub.id);

  // ── GATE 1: Club Policy, Embargo & 400-Day Stay Lock ─────────────────────────
  if (buyerClub.transferEmbargoUntilSeason && buyerClub.transferEmbargoUntilSeason >= currentSeason) {
    return {
      decision: 'Rejected',
      gateBlocked: 1,
      askingPrice: player.xtv,
      interestScore: 0,
      isMarquee,
      message: `Gate 1 Blocked: ${buyerClub.name} is serving an SCR/SSR transfer embargo until Season ${buyerClub.transferEmbargoUntilSeason + 1}.`,
    };
  }

  if (buyerClub.recruitmentPolicy === 'BASQUE_CANTERA' && player.nationality !== 'Spain') {
    return {
      decision: 'Rejected',
      gateBlocked: 1,
      askingPrice: player.xtv,
      interestScore: 0,
      isMarquee,
      message: `Gate 1 Policy Blocked: ${buyerClub.name}'s Cantera recruitment policy restricts signings to Basque/Spanish-developed players.`,
    };
  }

  if (player.joinedDate && currentDate && !isReleaseClauseMet) {
    const daysAtClub = diffDays(player.joinedDate, currentDate);
    if (daysAtClub < 400) {
      return {
        decision: 'Rejected',
        gateBlocked: 1,
        askingPrice: player.releaseClause ?? player.xtv * 2,
        interestScore: 30,
        isMarquee,
        message: `Gate 1 Stay Lock: ${player.lastName} joined recently (${daysAtClub}/400 days minimum stay). Pay release clause or wait.`,
      };
    }
  }

  // ── GATE 2: Seller Positional Depth, Marquee Protection & Reserve AskPrice ───
  const posGroup = getPositionGroup(player.primaryPosition);
  const minDepth = posGroup === 'GK' ? 2 : posGroup === 'DEF' ? 5 : posGroup === 'MID' ? 4 : 3;
  const sameGroupCount = sellerSquad.filter((p) => getPositionGroup(p.primaryPosition) === posGroup).length;
  if (sameGroupCount <= minDepth && !isReleaseClauseMet) {
    return {
      decision: 'Rejected',
      gateBlocked: 2,
      askingPrice: Math.round(player.xtv * 1.6),
      interestScore: 55,
      isMarquee,
      message: `Gate 2 Seller Protection: ${sellerClub.name} lacks cover at ${posGroup} (${sameGroupCount} left) and refuses to sell.`,
    };
  }

  if (isMarquee && (sellerClub.marqueeSoldThisWindow ?? 0) >= 1 && !isReleaseClauseMet) {
    return {
      decision: 'Rejected',
      gateBlocked: 2,
      askingPrice: player.releaseClause ?? Math.round(player.xtv * 2.2),
      interestScore: 50,
      isMarquee,
      message: `Gate 2 Marquee Lock: ${sellerClub.name} already sold a franchise player this window and declares ${player.lastName} untouchable.`,
    };
  }

  const sameMultiClubGroup =
    Boolean(sellerClub.multiClubGroupId) &&
    sellerClub.multiClubGroupId === buyerClub.multiClubGroupId;

  let askMult = 1.06;
  if (isMarquee) askMult *= 1.55; // [~1.65..2.0+] marquee resistance
  if (isHistoricRival) askMult += 0.95; // >= 2.0 rival blockade
  if (player.contractYearsLeft <= 1) askMult *= 0.72;
  if (sameMultiClubGroup) askMult *= 0.88;

  const askingPrice = Math.max(
    150_000,
    Math.round((player.xtv * askMult) / 50_000) * 50_000
  );

  // ── GATE 3: Buyer Tactical/Age-Decay Fit + SCR/SSR Compliance Check ──────────
  if (isAiBuyer) {
    const buyerAvgOvr =
      buyerSquad.reduce((s, p) => s + p.baselineOvr, 0) / Math.max(1, buyerSquad.length);
    if (player.baselineOvr < buyerAvgOvr * 0.82 || player.baselineOvr > buyerAvgOvr * 1.24) {
      return {
        decision: 'Rejected',
        gateBlocked: 3,
        askingPrice,
        interestScore: 50,
        isMarquee,
        message: `Gate 3 AI Fit: ${player.lastName} (${player.baselineOvr} OVR) falls outside ${buyerClub.shortName}'s squad tier.`,
      };
    }
    // Age-Value Decay: AI refuses high cash fees for 30+ high-wage veterans
    if (player.age >= 30 && totalFee > player.xtv * 1.05 && player.wageWeekly >= 90_000) {
      return {
        decision: 'Rejected',
        gateBlocked: 3,
        askingPrice,
        interestScore: 45,
        isMarquee,
        message: `Gate 3 Veteran Decay: ${buyerClub.name} declines heavy outlay for ${player.age}-year-old earner.`,
      };
    }
  }

  const proposedWageWeekly = Math.max(
    player.wageWeekly,
    Math.round((player.wageWeekly * 1.08) / 500) * 500
  );
  const scrCheck = canClubAffordTransferScr(
    buyerClub,
    buyerSquad,
    buyerLeague,
    upfrontCash,
    totalFee,
    proposedWageWeekly * 52,
    4,
    deferredAmount
  );

  if (!scrCheck.allowed) {
    return {
      decision: 'Rejected',
      gateBlocked: 3,
      askingPrice,
      interestScore: 50,
      isMarquee,
      scrReport: scrCheck.report,
      message: scrCheck.reason ?? 'Blocked by SCR/SSR financial compliance rules.',
    };
  }

  // ── GATE 4: Player Utility / Interest Score (>= 65) ──────────────────────────
  const interest = computePlayerInterestScore({
    player,
    sellerClub,
    buyerClub,
    sellerLeague,
    buyerLeague,
    proposedWageWeekly,
    isHistoricRival,
    isMarquee,
  });

  if (interest.score < 65) {
    return {
      decision: 'Rejected',
      gateBlocked: 4,
      askingPrice,
      interestScore: interest.score,
      isMarquee,
      scrReport: scrCheck.report,
      message: `Gate 4 Player Refusal (Interest ${interest.score}/100): ${interest.reasons[0] ?? `${player.lastName} turned down ${buyerClub.name}`}.`,
    };
  }

  // Release clause overrides asking price resistance (once Gates 1, 3, 4 pass)
  if (isReleaseClauseMet) {
    return {
      decision: 'Accepted',
      askingPrice: player.releaseClause!,
      interestScore: interest.score,
      isMarquee,
      scrReport: scrCheck.report,
      message: `Release clause (€${(player.releaseClause! / 1_000_000).toFixed(2)}M) triggered; ${player.lastName} agreed terms (Interest ${interest.score}/100).`,
    };
  }

  if (isHistoricRival && player.morale >= 55 && !isReleaseClauseMet) {
    return {
      decision: 'Rejected',
      gateBlocked: 2,
      askingPrice,
      interestScore: interest.score,
      isMarquee,
      scrReport: scrCheck.report,
      message: `Gate 2 Rival Barrier: ${sellerClub.name} refuses direct sale of ${player.lastName} to rival ${buyerClub.name}.`,
    };
  }

  const effectiveOffer = totalFee * (1 + clamp(sellOnPct, 0, 40) * 0.004);
  if (effectiveOffer < askingPrice * 0.72) {
    return {
      decision: 'Rejected',
      gateBlocked: 2,
      askingPrice,
      interestScore: interest.score,
      isMarquee,
      scrReport: scrCheck.report,
      message: `${sellerClub.name} rejected the bid—well below €${(askingPrice / 1_000_000).toFixed(2)}M reserve price.`,
    };
  }

  // Selective, SCR- & Policy-Compliant Rival Hijacking (capped <= 14%)
  if (totalFee >= askingPrice * 0.94 && player.baselineOvr >= 76) {
    const hijackCandidates = allClubs.filter((c) => {
      if (c.id === buyerClub.id || c.id === sellerClub.id) return false;
      if (c.recruitmentPolicy === 'BASQUE_CANTERA' && player.nationality !== 'Spain') return false;
      if (c.finances.transferBudget < totalFee * 1.07) return false;
      const relevant =
        buyerClub.rivalClubIds.includes(c.id) ||
        (c.leagueId === buyerClub.leagueId && Math.abs(c.prestige - buyerClub.prestige) <= 6);
      if (!relevant) return false;

      const cSquad = Object.values(allPlayers).filter((p) => p.clubId === c.id);
      const samePosCount = cSquad.filter(
        (p) => p.primaryPosition === player.primaryPosition && p.baselineOvr >= player.baselineOvr - 2
      ).length;
      if (samePosCount >= 2) return false;

      const cInterest = computePlayerInterestScore({
        player,
        sellerClub,
        buyerClub: c,
        sellerLeague,
        buyerLeague,
        proposedWageWeekly,
        isHistoricRival: sellerClub.rivalClubIds.includes(c.id),
        isMarquee,
      });
      return cInterest.score >= 65;
    });

    if (hijackCandidates.length > 0 && rngFloat() < 0.12) {
      const hijacker = hijackCandidates[Math.floor(rngFloat() * hijackCandidates.length)];
      const hijackFee = Math.round((totalFee * 1.07) / 50_000) * 50_000;
      return {
        decision: 'Hijacked',
        askingPrice,
        hijackedByClubId: hijacker.id,
        hijackFee,
        interestScore: interest.score,
        isMarquee,
        scrReport: scrCheck.report,
        message: `Rival alert! ${hijacker.name} matched your target with a €${(hijackFee / 1_000_000).toFixed(2)}M hijack bid.`,
      };
    }
  }

  if (effectiveOffer >= askingPrice) {
    return {
      decision: 'Accepted',
      askingPrice,
      interestScore: interest.score,
      isMarquee,
      scrReport: scrCheck.report,
      message: `${sellerClub.name} accepted your €${(totalFee / 1_000_000).toFixed(2)}M deal for ${player.firstName} ${player.lastName} (Interest ${interest.score}/100).`,
    };
  }

  const counterFee = Math.round(((askingPrice + totalFee) * 0.52) / 50_000) * 50_000;
  return {
    decision: 'Counter',
    askingPrice,
    counterFee,
    interestScore: interest.score,
    isMarquee,
    scrReport: scrCheck.report,
    message: `${sellerClub.name} countered at €${(counterFee / 1_000_000).toFixed(2)}M (Player Interest ${interest.score}/100).`,
  };
}
