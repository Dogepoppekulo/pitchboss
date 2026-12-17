import {
  AcceleRATE,
  Club,
  HeadOfYouthDev,
  HeadOfYouthPersonality,
  Player,
  PlayerAttributes,
  Position,
  YouthScout,
  YouthScoutCandidate,
  getPositionGroup,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rngInt(rngFloat: () => number, min: number, max: number): number {
  return Math.floor(rngFloat() * (max - min + 1)) + min;
}

function rngPick<T>(rngFloat: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rngFloat() * arr.length)];
}

function truncatedNormal(
  rngFloat: () => number,
  mean: number,
  sd: number,
  min: number,
  max: number
): number {
  const u1 = Math.max(1e-6, rngFloat());
  const u2 = rngFloat();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return clamp(Math.round(mean + z * sd), min, max);
}

export interface ScoutEconomyTier {
  stars: 1 | 2 | 3 | 4 | 5;
  slotsMin: number;
  slotsMax: number;
  potBandHalf: number;
  hireCostMin: number;
  hireCostMax: number;
  weeklyWage: number;
  localMonthlyCost: number;
  foreignMonthlyCost: number;
  minClubRep10k: number;
}

export const SCOUT_ECONOMY_TABLE: Record<1 | 2 | 3 | 4 | 5, ScoutEconomyTier> = {
  1: {
    stars: 1,
    slotsMin: 2,
    slotsMax: 3,
    potBandHalf: 18,
    hireCostMin: 75_000,
    hireCostMax: 150_000,
    weeklyWage: 2_500,
    localMonthlyCost: 5_000,
    foreignMonthlyCost: 20_000,
    minClubRep10k: 0,
  },
  2: {
    stars: 2,
    slotsMin: 3,
    slotsMax: 4,
    potBandHalf: 14,
    hireCostMin: 250_000,
    hireCostMax: 500_000,
    weeklyWage: 5_500,
    localMonthlyCost: 12_000,
    foreignMonthlyCost: 40_000,
    minClubRep10k: 0,
  },
  3: {
    stars: 3,
    slotsMin: 5,
    slotsMax: 6,
    potBandHalf: 10,
    hireCostMin: 1_000_000,
    hireCostMax: 2_000_000,
    weeklyWage: 11_000,
    localMonthlyCost: 25_000,
    foreignMonthlyCost: 80_000,
    minClubRep10k: 0,
  },
  4: {
    stars: 4,
    slotsMin: 7,
    slotsMax: 8,
    potBandHalf: 6,
    hireCostMin: 3_500_000,
    hireCostMax: 5_500_000,
    weeklyWage: 19_000,
    localMonthlyCost: 45_000,
    foreignMonthlyCost: 140_000,
    minClubRep10k: 5200,
  },
  5: {
    stars: 5,
    slotsMin: 9,
    slotsMax: 10,
    potBandHalf: 3,
    hireCostMin: 8_500_000,
    hireCostMax: 12_000_000,
    weeklyWage: 32_000,
    localMonthlyCost: 75_000,
    foreignMonthlyCost: 220_000,
    minClubRep10k: 6500,
  },
};

export const NATION_YOUTH_RATINGS: Record<string, number> = {
  Brazil: 0.98,
  France: 0.97,
  Spain: 0.95,
  Argentina: 0.95,
  England: 0.92,
  Germany: 0.90,
  Italy: 0.88,
  Portugal: 0.86,
  Netherlands: 0.85,
  Belgium: 0.78,
  Croatia: 0.76,
  Colombia: 0.75,
  Uruguay: 0.74,
  Serbia: 0.72,
  Nigeria: 0.72,
  Morocco: 0.71,
  Japan: 0.68,
  Turkey: 0.66,
  Mexico: 0.66,
  USA: 0.66,
  Switzerland: 0.65,
  Norway: 0.64,
  Denmark: 0.64,
  'South Korea': 0.64,
  Sweden: 0.63,
  Poland: 0.62,
  Austria: 0.61,
  Scotland: 0.55,
  Greece: 0.52,
  Ireland: 0.48,
  Australia: 0.48,
  Canada: 0.45,
  Iceland: 0.38,
  Finland: 0.36,
  'New Zealand': 0.32,
};

export interface AnthropometricRange {
  heightMean: number;
  heightSd: number;
  heightMin: number;
  heightMax: number;
  weightMean: number;
  weightSd: number;
  weightMin: number;
  weightMax: number;
}

export const POSITION_ANTHROPOMETRICS: Record<Position, AnthropometricRange> = {
  GK: { heightMean: 192, heightSd: 4, heightMin: 185, heightMax: 201, weightMean: 85, weightSd: 5, weightMin: 75, weightMax: 96 },
  CB: { heightMean: 189, heightSd: 4, heightMin: 182, heightMax: 198, weightMean: 82, weightSd: 4, weightMin: 73, weightMax: 92 },
  LB: { heightMean: 178, heightSd: 4, heightMin: 171, heightMax: 186, weightMean: 73, weightSd: 4, weightMin: 65, weightMax: 82 },
  RB: { heightMean: 178, heightSd: 4, heightMin: 171, heightMax: 186, weightMean: 73, weightSd: 4, weightMin: 65, weightMax: 82 },
  LWB: { heightMean: 178, heightSd: 4, heightMin: 171, heightMax: 186, weightMean: 73, weightSd: 4, weightMin: 64, weightMax: 81 },
  RWB: { heightMean: 178, heightSd: 4, heightMin: 171, heightMax: 186, weightMean: 73, weightSd: 4, weightMin: 64, weightMax: 81 },
  CDM: { heightMean: 182, heightSd: 4, heightMin: 174, heightMax: 190, weightMean: 77, weightSd: 4, weightMin: 68, weightMax: 86 },
  CM: { heightMean: 180, heightSd: 4, heightMin: 172, heightMax: 189, weightMean: 74, weightSd: 4, weightMin: 65, weightMax: 84 },
  CAM: { heightMean: 176, heightSd: 4, heightMin: 168, heightMax: 184, weightMean: 70, weightSd: 4, weightMin: 62, weightMax: 79 },
  LM: { heightMean: 176, heightSd: 4, heightMin: 167, heightMax: 184, weightMean: 70, weightSd: 4, weightMin: 61, weightMax: 79 },
  RM: { heightMean: 176, heightSd: 4, heightMin: 167, heightMax: 184, weightMean: 70, weightSd: 4, weightMin: 61, weightMax: 79 },
  LW: { heightMean: 175, heightSd: 4, heightMin: 166, heightMax: 183, weightMean: 69, weightSd: 4, weightMin: 60, weightMax: 78 },
  RW: { heightMean: 175, heightSd: 4, heightMin: 166, heightMax: 183, weightMean: 69, weightSd: 4, weightMin: 60, weightMax: 78 },
  ST: { heightMean: 184, heightSd: 5, heightMin: 174, heightMax: 195, weightMean: 78, weightSd: 5, weightMin: 68, weightMax: 90 },
};

export interface BioTacticalSample {
  heightCm: number;
  weightKg: number;
  bodyType: 'Lean' | 'Average' | 'Stocky';
  accelerate: AcceleRATE;
  attrMods: Partial<PlayerAttributes>;
}

export function sampleBioTacticalProfile(
  position: Position,
  rngFloat: () => number
): BioTacticalSample {
  const spec = POSITION_ANTHROPOMETRICS[position];
  const heightCm = truncatedNormal(
    rngFloat,
    spec.heightMean,
    spec.heightSd,
    spec.heightMin,
    spec.heightMax
  );
  const bmiOffset = ((heightCm - spec.heightMean) / 10) * 4.5;
  const weightKg = truncatedNormal(
    rngFloat,
    spec.weightMean + bmiOffset,
    spec.weightSd,
    spec.weightMin,
    spec.weightMax
  );

  const bmi = weightKg / Math.pow(heightCm / 100, 2);
  const bodyType: 'Lean' | 'Average' | 'Stocky' =
    bmi < 21.8 ? 'Lean' : bmi > 23.9 ? 'Stocky' : 'Average';

  const accelerate: AcceleRATE =
    heightCm >= 187 && weightKg >= 78
      ? rngFloat() < 0.78
        ? 'Lengthy'
        : 'Controlled'
      : heightCm <= 177 && bodyType !== 'Stocky'
        ? rngFloat() < 0.75
          ? 'Explosive'
          : 'Controlled'
        : rngFloat() < 0.65
          ? 'Controlled'
          : heightCm >= 183
            ? 'Lengthy'
            : 'Explosive';

  const attrMods: Partial<PlayerAttributes> = {};
  if (heightCm >= 188) {
    attrMods.physical = 3;
    if (getPositionGroup(position) === 'DEF') attrMods.defending = 2;
    attrMods.dribbling = -1;
  } else if (heightCm <= 176) {
    attrMods.pace = 2;
    attrMods.dribbling = 3;
  }

  return { heightCm, weightKg, bodyType, accelerate, attrMods };
}

export function validateAnatomicalCoherence(player: Player): {
  valid: boolean;
  reason?: string;
} {
  const spec = POSITION_ANTHROPOMETRICS[player.primaryPosition];
  if (!spec) return { valid: true };

  if (player.heightCm < spec.heightMin - 4 || player.heightCm > spec.heightMax + 4) {
    return {
      valid: false,
      reason: `${player.primaryPosition} height ${player.heightCm}cm outside [${spec.heightMin - 4}..${spec.heightMax + 4}]`,
    };
  }
  if (player.weightKg < spec.weightMin - 5 || player.weightKg > spec.weightMax + 5) {
    return {
      valid: false,
      reason: `${player.primaryPosition} weight ${player.weightKg}kg outside [${spec.weightMin - 5}..${spec.weightMax + 5}]`,
    };
  }
  if (player.heightCm <= 174 && player.accelerate === 'Lengthy') {
    return {
      valid: false,
      reason: `Short player (${player.heightCm}cm) cannot carry Lengthy AcceleRATE`,
    };
  }
  if (player.heightCm >= 191 && player.accelerate === 'Explosive') {
    return {
      valid: false,
      reason: `Tall player (${player.heightCm}cm) cannot carry Explosive AcceleRATE`,
    };
  }
  return { valid: true };
}

export function getScoutMonthlyOperatingCost(
  experience: 1 | 2 | 3 | 4 | 5,
  assignedCountry: string,
  clubCountry?: string
): number {
  const tier = SCOUT_ECONOMY_TABLE[experience];
  const isLocal = clubCountry ? assignedCountry === clubCountry : false;
  return isLocal ? tier.localMonthlyCost : tier.foreignMonthlyCost;
}

const SCOUT_POOL_NAMES = [
  'Matteo Bellini',
  'Oliver Bennett',
  'Carlos Serrano',
  'Lukas Weber',
  'Theo Laurent',
  'Diogo Mendes',
  'Bram Lindeman',
  'Mateja Kovac',
  'Koji Takahashi',
  'Jonas Sorensen',
  'Rafael Vargas',
  'Nicolas Girard',
];

export function generateMonthlyScoutMarket(
  monthKey: string,
  rngFloat: () => number
): YouthScoutCandidate[] {
  const starPresets: { exp: 1 | 2 | 3 | 4 | 5; jud: 1 | 2 | 3 | 4 | 5 }[] = [
    { exp: 1, jud: 1 },
    { exp: 2, jud: 2 },
    { exp: 2, jud: 3 },
    { exp: 3, jud: 3 },
    { exp: 3, jud: 4 },
    { exp: 4, jud: 4 },
    { exp: 4, jud: 3 },
    { exp: 5, jud: 5 },
  ];
  const countries = Object.keys(NATION_YOUTH_RATINGS);

  return starPresets.map((preset, idx) => {
    const econ = SCOUT_ECONOMY_TABLE[preset.exp];
    const hireCost =
      Math.round(rngInt(rngFloat, econ.hireCostMin, econ.hireCostMax) / 25_000) * 25_000;
    return {
      id: `scout-mkt-${monthKey}-${idx + 1}`,
      name: SCOUT_POOL_NAMES[(idx + Math.floor(rngFloat() * SCOUT_POOL_NAMES.length)) % SCOUT_POOL_NAMES.length],
      experience: preset.exp,
      judgement: preset.jud,
      hireCost,
      weeklyWage: econ.weeklyWage,
      minClubRep10k: econ.minClubRep10k,
      nationality: rngPick(rngFloat, countries.slice(0, 12)),
    };
  });
}

const HOYD_NAMES = [
  'Roberto Samaden',
  'Neil Bath',
  'Jordi Roura',
  'Norbert Elgert',
  'Jean-Claude Giuntini',
  'Vincenzo Vergine',
  'Miquel Puig',
  'Darren Fletcher',
];

export function createDefaultHoyd(
  club: Club,
  rngFloat: () => number
): HeadOfYouthDev {
  const personalities: HeadOfYouthPersonality[] = [
    'Model Citizen',
    'Perfectionist',
    'Professional',
    'Team Player',
  ];
  return {
    name: rngPick(rngFloat, HOYD_NAMES),
    preferredFormation: club.tactics.formationName || '4-3-3 Holding',
    personality: rngPick(rngFloat, personalities),
    coachingRating: clamp(Math.round(club.infrastructure.youthLevel), 1, 10),
  };
}

export function getDivisionFirstTeamReadinessOvr(leagueTier: 1 | 2 | 3): number {
  if (leagueTier === 1) return 71;
  if (leagueTier === 2) return 65;
  return 60;
}

export function computeHierarchicalProspectPotential(params: {
  nation: string;
  nationRatingsOverride?: Record<string, number>;
  juniorCoachingLevel: number;
  youthRecruitmentLevel: number;
  youthFacilitiesLevel: number;
  scout: YouthScout;
  clubPrestige: number;
  season: number;
  rngFloat: () => number;
}): {
  baseOvr: number;
  potential: number;
  elite1StarTriggered: boolean;
} {
  const nationRating =
    params.nationRatingsOverride?.[params.nation] ??
    NATION_YOUTH_RATINGS[params.nation] ??
    0.52;
  const jcNorm = clamp(params.juniorCoachingLevel / 10, 0.1, 1.0);
  const yfNorm = clamp(params.youthFacilitiesLevel / 10, 0.1, 1.0);
  const yrNorm = clamp(params.youthRecruitmentLevel / 10, 0.1, 1.0);
  const repNorm = clamp((params.clubPrestige - 40) / 55, 0.05, 1.0);
  const judNorm = clamp((params.scout.judgement - 1) / 4, 0, 1);

  // Weighted hierarchical score inspired by FM Youth Intake formulas
  const compositeScore =
    nationRating * 0.30 +
    jcNorm * 0.28 +
    judNorm * 0.18 +
    yrNorm * 0.14 +
    yfNorm * 0.06 +
    repNorm * 0.04;

  // Calibration (target 10-18% division first-team readiness by age 21):
  // ~82-86% of intake scholars cap below first-team division readiness; ~10-18% reach/exceed it,
  // plus a 1.5% anti-monopoly long-tail for generational gems in minor nations.
  const longTailGem = params.rngFloat() < 0.015;
  const talentRoll = Math.pow(params.rngFloat(), 5.3);
  const tierAnchor = 38 + Math.round((params.clubPrestige - 45) * 0.14);
  const rawOvr =
    tierAnchor +
    Math.round(compositeScore * 6 + yfNorm * 3 + params.rngFloat() * 5);
  const baseOvr = clamp(rawOvr + (longTailGem ? 6 : 0), 38, 60);

  let rawPot =
    tierAnchor +
    5 +
    Math.round(
      compositeScore * 5 +
        talentRoll * (24 + jcNorm * 12 + judNorm * 6)
    );
  if (longTailGem) {
    rawPot = Math.max(rawPot, rngInt(params.rngFloat, 84, 92));
  }

  let elite1StarTriggered = false;
  if (params.scout.judgement <= 1) {
    const usedInWindow =
      params.scout.eliteFindsWindow &&
      params.season - params.scout.eliteFindsWindow.season < 3
        ? params.scout.eliteFindsWindow.count
        : 0;
    if (rawPot > 85) {
      if (usedInWindow >= 1) {
        rawPot = rngInt(params.rngFloat, 66, 76);
      } else {
        elite1StarTriggered = true;
      }
    }
  }

  const potential = clamp(rawPot, baseOvr + 6, 93);
  return { baseOvr, potential, elite1StarTriggered };
}
