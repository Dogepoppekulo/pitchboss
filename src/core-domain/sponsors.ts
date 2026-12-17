import { createRng } from '../match-engine/prng';
import { getNationSponsorCap } from './finances';
import { Club, SponsorContract, SponsorOffer, SponsorSlot } from './types';

export const SPONSOR_BRANDS_BY_SLOT: Record<SponsorSlot, string[]> = {
  TECHNICAL_PARTNER: [
    'Nike',
    'Adidas',
    'Puma',
    'New Balance',
    'Macron',
    'Kappa',
    'Castore',
    'Umbro',
    'Joma',
    'Mizuno',
    'Erreà',
    'Hummel',
  ],
  MAIN_SHIRT: [
    'Emirates',
    'Etihad Airways',
    'Qatar Airways',
    'Spotify',
    'Allianz',
    'Telekom',
    'Pirelli',
    'Jeep',
    'Rakuten',
    'Betsson',
    'Standard Chartered',
    'MSC Cruises',
    'Three',
    'Santander',
    'Generali',
    'BPER',
    'Eni',
    'Sony',
  ],
  SLEEVE_STADIUM: [
    'Visit Rwanda',
    'OKX',
    'Bitget',
    'Audi',
    'Cupra',
    'HP',
    'Lenovo',
    'Expedia',
    'DHL',
    'Samsung',
    'EA Sports',
    'Heineken',
    'Mastercard',
  ],
};

export const SPONSOR_SLOT_LABELS: Record<SponsorSlot, string> = {
  MAIN_SHIRT: 'Main Shirt Sponsor',
  TECHNICAL_PARTNER: 'Technical Kit Partner',
  SLEEVE_STADIUM: 'Sleeve & Stadium Partner',
};

const SLOT_WEIGHT: Record<SponsorSlot, number> = {
  MAIN_SHIRT: 0.52,
  TECHNICAL_PARTNER: 0.30,
  SLEEVE_STADIUM: 0.18,
};

const PERFORMANCE_GOALS_BY_SLOT: Record<SponsorSlot, string[]> = {
  MAIN_SHIRT: ['Qualify for Continental Cup', 'Top-6 League Finish', 'Win Domestic Cup'],
  TECHNICAL_PARTNER: ['Reach Top Half', '15+ Home Wins / Unbeaten Streak', 'Continental Qualification'],
  SLEEVE_STADIUM: ['>80% Stadium Occupancy', 'Top-10 Finish', 'Clean Sheet Milestone'],
};

function round50k(v: number): number {
  return Math.max(100_000, Math.round(v / 50_000) * 50_000);
}

export function generateInitialSponsors(
  club: Club,
  leaguePrestige: number,
  rngFloat: () => number
): SponsorContract[] {
  const annualBaseline = Math.max(900_000, (club.finances.weeklySponsorIncome || 80_000) * 52);
  const slots: SponsorSlot[] = ['MAIN_SHIRT', 'TECHNICAL_PARTNER', 'SLEEVE_STADIUM'];

  return slots.map((slot, sIdx) => {
    const brands = SPONSOR_BRANDS_BY_SLOT[slot];
    const brandName = brands[Math.floor(rngFloat() * brands.length) % brands.length];
    const annualValue = round50k(annualBaseline * SLOT_WEIGHT[slot] * (0.96 + (leaguePrestige - 75) * 0.004));
    const durationSeasons = 2 + (sIdx % 2);
    const seasonsRemaining = 1 + ((club.id.length + sIdx) % durationSeasons);
    const goals = PERFORMANCE_GOALS_BY_SLOT[slot];

    return {
      id: `sp-${club.id}-${slot.toLowerCase()}`,
      slot,
      brandName,
      annualValue,
      signingBonus: round50k(annualValue * 0.12),
      durationSeasons,
      seasonsRemaining,
      performanceBonus: round50k(annualValue * 0.18),
      performanceGoal: goals[Math.floor(rngFloat() * goals.length) % goals.length],
      status: seasonsRemaining <= 1 ? 'Expiring' : 'Active',
    };
  });
}

export function computeWeeklySponsorIncomeFromContracts(
  contracts: SponsorContract[],
  country?: string
): number {
  const totalAnnual = contracts.reduce((sum, c) => sum + c.annualValue, 0);
  const weekly = Math.round(totalAnnual / 52);
  const capWeekly = Math.round(getNationSponsorCap(country) / 52);
  return Math.min(Math.max(25_000, weekly), capWeekly);
}

export function generateSponsorOffers(
  club: Club,
  slot: SponsorSlot,
  leaguePrestige: number,
  seed: number
): SponsorOffer[] {
  const rng = createRng(seed + club.id.length * 101 + slot.length * 37);
  const brands = [...SPONSOR_BRANDS_BY_SLOT[slot]];
  const currentBrand = club.sponsors?.find((s) => s.slot === slot)?.brandName;

  const currentAnnual = Math.max(
    450_000,
    club.sponsors?.find((s) => s.slot === slot)?.annualValue ??
      Math.round(club.finances.weeklySponsorIncome * 52 * SLOT_WEIGHT[slot])
  );
  const prestigeScale = Math.max(0.85, Math.min(1.45, (club.prestige * 0.65 + leaguePrestige * 0.35) / 72));
  const goals = PERFORMANCE_GOALS_BY_SLOT[slot];

  const offers: SponsorOffer[] = [];
  const used = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const avail = brands.filter((b) => !used.has(b) && (i > 0 || b !== currentBrand));
    const pool = avail.length > 0 ? avail : brands;
    const brandName = pool[rng.nextInt(0, pool.length - 1)];
    used.add(brandName);

    const tierMult = 0.94 + i * 0.08 + rng.nextFloat() * 0.08;
    const annualValue = round50k(currentAnnual * tierMult * (0.92 + prestigeScale * 0.12));
    const maxAnnualValue = round50k(annualValue * (1.16 + rng.nextFloat() * 0.12));
    const performanceBonus = round50k(annualValue * (0.16 + rng.nextFloat() * 0.1));
    const durationSeasons = rng.nextInt(2, 4);

    offers.push({
      id: `spo-${slot.toLowerCase()}-${i}-${seed}`,
      slot,
      brandName,
      annualValue,
      signingBonus: round50k(annualValue * (0.1 + i * 0.02)),
      durationSeasons,
      performanceBonus,
      performanceGoal: goals[i % goals.length],
      maxAnnualValue,
      maxBonus: round50k(performanceBonus * 1.35),
      patience: 3,
    });
  }

  return offers.sort((a, b) => b.annualValue - a.annualValue);
}

export function evaluateSponsorNegotiation(
  offer: SponsorOffer,
  requestedAnnual: number,
  requestedYears: number,
  requestedBonus: number,
  round: number
): {
  status: 'Accepted' | 'Counter' | 'WalkedAway';
  counterAnnual?: number;
  counterYears?: number;
  counterBonus?: number;
  message: string;
  contract?: SponsorContract;
} {
  const years = Math.max(1, Math.min(5, Math.round(requestedYears)));
  // Brands pay up to maxAnnualValue; longer commitments slightly improve tolerance
  const durationBoost = years >= 4 ? 1.04 : years === 1 ? 0.94 : 1.0;
  const maxAllowedAnnual = Math.round(offer.maxAnnualValue * durationBoost);
  const maxAllowedBonus = offer.maxBonus;

  if (requestedAnnual > maxAllowedAnnual * 1.28 || requestedBonus > maxAllowedBonus * 1.45) {
    return {
      status: 'WalkedAway',
      message: `${offer.brandName} walked away from the table — demands were far beyond their commercial valuation.`,
    };
  }

  if (requestedAnnual <= maxAllowedAnnual && requestedBonus <= maxAllowedBonus) {
    const signingBonus = round50k(requestedAnnual * (0.1 + years * 0.02));
    return {
      status: 'Accepted',
      message: `${offer.brandName} signed a ${years}-year agreement worth €${(requestedAnnual / 1_000_000).toFixed(2)}M/yr (+€${(signingBonus / 1_000_000).toFixed(2)}M signing bonus).`,
      contract: {
        id: `sp-signed-${offer.slot.toLowerCase()}-${Date.now()}`,
        slot: offer.slot,
        brandName: offer.brandName,
        annualValue: round50k(requestedAnnual),
        signingBonus,
        durationSeasons: years,
        seasonsRemaining: years,
        performanceBonus: round50k(requestedBonus),
        performanceGoal: offer.performanceGoal,
        status: 'Active',
      },
    };
  }

  if (round >= offer.patience) {
    return {
      status: 'WalkedAway',
      message: `${offer.brandName} ended negotiations after repeated counter-proposals.`,
    };
  }

  const counterAnnual = round50k(Math.min(maxAllowedAnnual, (offer.annualValue + requestedAnnual) / 2));
  const counterBonus = round50k(Math.min(maxAllowedBonus, (offer.performanceBonus + requestedBonus) / 2));
  return {
    status: 'Counter',
    counterAnnual,
    counterYears: years,
    counterBonus,
    message: `${offer.brandName} countered at €${(counterAnnual / 1_000_000).toFixed(2)}M/yr (${years}y) with €${(counterBonus / 1_000_000).toFixed(2)}M bonus.`,
  };
}
