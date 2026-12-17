import { Club, League, Player } from './types';

export interface NationalSquadRuleSet {
  country: string;
  leagueId: string;
  maxSquadSize: number;
  minHomegrownPlayers: number;
  minDomesticNationals: number;
  u21ExemptFromCap: boolean;
  hasSecondTierRelegation: boolean;
  summary: string;
}

export interface NationalSquadValidationResult {
  compliant: boolean;
  seniorCount: number;
  u21ExemptCount: number;
  homegrownCount: number;
  domesticCount: number;
  violations: string[];
  rules: NationalSquadRuleSet;
}

const COUNTRY_RULE_PRESETS: Record<
  string,
  {
    maxSquadSize: number;
    minHomegrownPlayers: number;
    minDomesticNationals: number;
  }
> = {
  England: { maxSquadSize: 25, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Italy: { maxSquadSize: 25, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Spain: { maxSquadSize: 25, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Germany: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 8 },
  France: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Netherlands: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Portugal: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Belgium: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Czechia: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Poland: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Denmark: { maxSquadSize: 26, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Norway: { maxSquadSize: 26, minHomegrownPlayers: 8, minDomesticNationals: 7 },
  Austria: { maxSquadSize: 28, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  Ireland: { maxSquadSize: 26, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  'Northern Ireland': { maxSquadSize: 26, minHomegrownPlayers: 8, minDomesticNationals: 6 },
  'San Marino': { maxSquadSize: 26, minHomegrownPlayers: 6, minDomesticNationals: 4 },
};

/**
 * Returns deterministic national squad registration & homegrown rules for a league.
 * Pure browser-safe helper; intended for on-demand UI/validation checks, never in O(1) CPU loops.
 */
export function getNationalSquadRules(
  league: Pick<League, 'id' | 'country' | 'tier' | 'relegationSpots' | 'relegatesToLeagueId'>
): NationalSquadRuleSet {
  const preset = COUNTRY_RULE_PRESETS[league.country] ?? {
    maxSquadSize: 28,
    minHomegrownPlayers: 6,
    minDomesticNationals: 5,
  };
  const hasSecondTierRelegation = Boolean(
    league.relegatesToLeagueId || (league.relegationSpots ?? 0) > 0
  );
  const tierNote = hasSecondTierRelegation ? 'Standard promotion/relegation' : 'Single-tier (no relegation)';

  return {
    country: league.country,
    leagueId: league.id,
    maxSquadSize: preset.maxSquadSize,
    minHomegrownPlayers: preset.minHomegrownPlayers,
    minDomesticNationals: preset.minDomesticNationals,
    u21ExemptFromCap: true,
    hasSecondTierRelegation,
    summary: `Max ${preset.maxSquadSize} senior (U21 exempt) • Min ${preset.minHomegrownPlayers} HG • Min ${preset.minDomesticNationals} ${league.country} • ${tierNote}`,
  };
}

const NATIONALITY_ALIASES: Record<string, string> = {
  'Republic of Ireland': 'Ireland',
  'Czech Republic': 'Czechia',
  Türkiye: 'Turkey',
};

function isSameDomesticNation(playerNationality: string, leagueCountry: string): boolean {
  const normPlayer = NATIONALITY_ALIASES[playerNationality] ?? playerNationality;
  const normLeague = NATIONALITY_ALIASES[leagueCountry] ?? leagueCountry;
  return normPlayer === normLeague;
}

/**
 * Validates a club's squad against its league's national registration & homegrown quotas.
 */
export function validateClubSquadRegistration(
  league: Pick<League, 'id' | 'country' | 'tier' | 'relegationSpots' | 'relegatesToLeagueId'>,
  _club: Pick<Club, 'id' | 'name'>,
  clubPlayers: ReadonlyArray<Pick<Player, 'age' | 'nationality' | 'isHomegrown'>>
): NationalSquadValidationResult {
  const rules = getNationalSquadRules(league);
  let seniorCount = 0;
  let u21ExemptCount = 0;
  let homegrownCount = 0;
  let domesticCount = 0;

  for (const p of clubPlayers) {
    if (rules.u21ExemptFromCap && p.age <= 21) {
      u21ExemptCount++;
    } else {
      seniorCount++;
    }
    const domestic = isSameDomesticNation(p.nationality, league.country);
    if (p.isHomegrown || domestic) {
      homegrownCount++;
    }
    if (domestic) {
      domesticCount++;
    }
  }

  const violations: string[] = [];
  if (seniorCount > rules.maxSquadSize) {
    violations.push(
      `Senior squad (${seniorCount}) exceeds max ${rules.maxSquadSize} registered players.`
    );
  }
  if (homegrownCount < rules.minHomegrownPlayers) {
    violations.push(
      `Homegrown count (${homegrownCount}) below minimum ${rules.minHomegrownPlayers}.`
    );
  }
  if (domesticCount < rules.minDomesticNationals) {
    violations.push(
      `Domestic ${league.country} nationals (${domesticCount}) below minimum ${rules.minDomesticNationals}.`
    );
  }

  return {
    compliant: violations.length === 0,
    seniorCount,
    u21ExemptCount,
    homegrownCount,
    domesticCount,
    violations,
    rules,
  };
}
