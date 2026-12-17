import { createRng } from '../match-engine/prng';
import { ROLE_OPTIONS_BY_GROUP, autoPickBestLineup, findFormationPreset } from './tactics';
import {
  Club,
  GrowthProfile,
  League,
  Player,
  PlayerAttributes,
  Position,
  TeamTactics,
  getPositionGroup,
} from './types';
import { calculateXTV } from './xtv';

export const TOP_5_COUNTRIES = new Set(['Italy', 'England', 'Spain', 'Germany', 'France']);
export const RESERVE_TEAM_CREATION_COST = 22_000_000;

export const EXISTING_RESERVE_LINKS: Array<{
  reserveClubId: string;
  parentClubName: string;
}> = [
  { reserveClubId: 'tm-club-41119', parentClubName: 'Inter' },
  { reserveClubId: 'tm-club-41101', parentClubName: 'Juventus' },
  { reserveClubId: 'tm-club-41110', parentClubName: 'Atalanta' },
  { reserveClubId: 'real-club-110711', parentClubName: 'Real Sociedad' },
  { reserveClubId: 'tm-club-6767', parentClubName: 'Real Madrid' },
  { reserveClubId: 'tm-club-8516', parentClubName: 'CA Osasuna' },
  { reserveClubId: 'tm-club-8733', parentClubName: 'RC Celta' },
  { reserveClubId: 'tm-club-11972', parentClubName: 'Villarreal CF' },
  { reserveClubId: 'tm-club-2865', parentClubName: 'Real Betis' },
  { reserveClubId: 'tm-club-3679', parentClubName: 'Atlético de Madrid' },
  { reserveClubId: 'tm-club-8519', parentClubName: 'Sevilla FC' },
  { reserveClubId: 'real-club-110697', parentClubName: 'VfB Stuttgart' },
  { reserveClubId: 'real-club-110685', parentClubName: 'TSG Hoffenheim' },
];

/**
 * Bidirectionally links genuine existing U23 / B / II / Next Gen clubs to their parent First Teams.
 * Uses explicit curated mapping so independent clubs are never mislinked.
 */
export function linkExistingReserveClubs(
  clubs: Record<string, Club>
): Record<string, Club> {
  const nextClubs: Record<string, Club> = { ...clubs };
  const parentByName = new Map<string, Club>();
  for (const club of Object.values(nextClubs)) {
    if (!club.parentClubId) {
      parentByName.set(club.name, club);
    }
  }

  for (const link of EXISTING_RESERVE_LINKS) {
    const reserve = nextClubs[link.reserveClubId];
    const parent = parentByName.get(link.parentClubName);
    if (!reserve || !parent || reserve.id === parent.id) continue;

    nextClubs[reserve.id] = {
      ...reserve,
      parentClubId: parent.id,
      multiClubGroupId: reserve.multiClubGroupId ?? parent.id,
    };
    nextClubs[parent.id] = {
      ...nextClubs[parent.id],
      reserveClubId: reserve.id,
      multiClubGroupId: nextClubs[parent.id].multiClubGroupId ?? parent.id,
    };
  }

  return nextClubs;
}

export function canCreateReserveTeam(
  club: Club,
  leagues: League[]
): { eligible: boolean; reason?: string; targetLeague?: League; country?: string } {
  if (club.parentClubId) {
    return { eligible: false, reason: 'Reserve / U23 teams cannot create another second team.' };
  }
  if (club.reserveClubId) {
    return { eligible: false, reason: 'Club already has a linked B / U23 second team.' };
  }

  const clubLeague = leagues.find((l) => l.id === club.leagueId);
  const country = clubLeague?.country;
  if (!country || !TOP_5_COUNTRIES.has(country)) {
    return {
      eligible: false,
      country,
      reason: 'Creating a B / U23 Second Team is only available in Top 5 European countries (Italy, England, Spain, Germany, France).',
    };
  }

  const countryLeagues = leagues.filter((l) => l.country === country);
  const maxTier = countryLeagues.reduce((m, l) => Math.max(m, l.tier), 1);
  const lowestTierLeagues = countryLeagues
    .filter((l) => l.tier === maxTier)
    .sort((a, b) => a.standings.length - b.standings.length);

  const targetLeague = lowestTierLeagues[0];
  if (!targetLeague) {
    return { eligible: false, country, reason: 'No lowest-tier division found in this country.' };
  }
  if (targetLeague.id === club.leagueId) {
    return {
      eligible: false,
      country,
      targetLeague,
      reason: 'First Team is already in the lowest division; second teams cannot play in the same league.',
    };
  }
  if (club.finances.balance < RESERVE_TEAM_CREATION_COST) {
    return {
      eligible: false,
      country,
      targetLeague,
      reason: `Insufficient club balance: €22.00M required (available: €${(club.finances.balance / 1_000_000).toFixed(2)}M).`,
    };
  }

  return { eligible: true, country, targetLeague };
}

export function buildReserveClubName(parentName: string, country: string): string {
  if (country === 'Italy') return `${parentName} U23`;
  if (country === 'England') return `${parentName} U21`;
  if (country === 'Germany') return `${parentName} II`;
  return `${parentName} B`;
}

const FIRST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  Italy: ['Matteo', 'Lorenzo', 'Gabriele', 'Federico', 'Andrea', 'Tommaso', 'Niccolò', 'Riccardo', 'Edoardo', 'Davide'],
  England: ['Callum', 'Charlie', 'Oliver', 'Alfie', 'George', 'Harry', 'Ben', 'Jack', 'Sam', 'Josh'],
  Spain: ['Pablo', 'Hugo', 'Martín', 'Mateo', 'Álvaro', 'Diego', 'Adrián', 'Lucas', 'Sergio', 'Iker'],
  Germany: ['Lukas', 'Jonas', 'Maximilian', 'Felix', 'Leon', 'Tim', 'Julian', 'Noah', 'Paul', 'Moritz'],
  France: ['Lucas', 'Hugo', 'Théo', 'Nathan', 'Enzo', 'Clément', 'Baptiste', 'Romain', 'Louis', 'Raphaël'],
};

const LAST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  Italy: ['Moretti', 'Conti', 'Rinaldi', 'Galli', 'De Luca', 'Mancini', 'Costa', 'Lombardi', 'Fontana', 'Serra'],
  England: ['Clarke', 'Bennett', 'Hughes', 'Edwards', 'Wright', 'Walker', 'Green', 'Hall', 'Turner', 'Ward'],
  Spain: ['Navarro', 'Serrano', 'Torres', 'Vázquez', 'Domínguez', 'Molina', 'Castro', 'Ortega', 'Delgado', 'Ruiz'],
  Germany: ['Weber', 'Wagner', 'Becker', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf'],
  France: ['Laurent', 'Lefèvre', 'Mercier', 'Dupont', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Lambert', 'Rousseau'],
};

const POSITIONS_TEMPLATE: Position[] = [
  'GK', 'GK',
  'CB', 'CB', 'CB', 'CB', 'LB', 'RB',
  'CDM', 'CM', 'CM', 'CAM', 'RM',
  'LW', 'RW', 'ST', 'ST', 'ST',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function generateReserveClubAndSquad(
  parentClub: Club,
  targetLeague: League,
  season: number,
  seed: number
): { reserveClub: Club; players: Player[] } {
  const rng = createRng(seed + season * 919 + parentClub.id.length * 43);
  const country = targetLeague.country;
  const reserveId = `res-${parentClub.id}-s${season}`;
  const reserveName = buildReserveClubName(parentClub.name, country);
  const reserveShort = `${parentClub.shortName.slice(0, 2)}2`;

  const firstNames = FIRST_NAMES_BY_COUNTRY[country] ?? FIRST_NAMES_BY_COUNTRY.Italy;
  const lastNames = LAST_NAMES_BY_COUNTRY[country] ?? LAST_NAMES_BY_COUNTRY.Italy;

  const players: Player[] = POSITIONS_TEMPLATE.map((pos, idx) => {
    const first = firstNames[rng.nextInt(0, firstNames.length - 1)];
    const last = lastNames[rng.nextInt(0, lastNames.length - 1)];
    const age = rng.nextInt(18, 22);
    const baselineOvr = clamp(rng.nextInt(58, 66) + Math.round((parentClub.prestige - 75) * 0.12), 56, 68);
    const potential = clamp(baselineOvr + rng.nextInt(8, 16), baselineOvr + 4, 82);
    const posGroup = getPositionGroup(pos);

    const makeAttr = (boost: boolean, weak: boolean) =>
      clamp(baselineOvr + (boost ? rng.nextInt(3, 8) : weak ? -rng.nextInt(6, 14) : rng.nextInt(-3, 4)), 38, 82);

    const attributes: PlayerAttributes = {
      pace: makeAttr(posGroup === 'FWD', false),
      shooting: makeAttr(posGroup === 'FWD', posGroup === 'DEF' || posGroup === 'GK'),
      passing: makeAttr(posGroup === 'MID', posGroup === 'GK'),
      dribbling: makeAttr(posGroup === 'MID' || posGroup === 'FWD', posGroup === 'GK'),
      defending: makeAttr(posGroup === 'DEF' || posGroup === 'GK', posGroup === 'FWD'),
      physical: makeAttr(posGroup === 'DEF' || posGroup === 'GK', false),
    };

    const igs = Math.round(
      (attributes.pace +
        attributes.shooting +
        attributes.passing +
        attributes.dribbling +
        attributes.defending +
        attributes.physical) *
        4.7
    );

    const p: Player = {
      id: `${reserveId}-p${idx + 1}`,
      firstName: first,
      lastName: last,
      age,
      nationality: country,
      heightCm: pos === 'GK' ? rng.nextInt(185, 195) : rng.nextInt(172, 189),
      weightKg: rng.nextInt(66, 84),
      preferredFoot: rng.chance(0.25) ? 'Left' : 'Right',
      weakFoot: (rng.nextInt(2, 4) as 2 | 3 | 4),
      skillMoves: pos === 'GK' ? 1 : (rng.nextInt(2, 3) as 2 | 3),
      bodyType: rng.pick(['Lean', 'Average', 'Stocky']),
      accelerate: attributes.pace >= 72 ? 'Explosive' : 'Controlled',
      baselineOvr,
      dynamicOvrMod: 0,
      potential,
      growthProfile: rng.pick<GrowthProfile>([
        'Default',
        'Explosive Start',
        'Consistent Performer',
        'Complete Technician',
        'Late Bloomer',
      ]),
      growthProgress: 0,
      recentRatings: [],
      recentMinutes: [],
      primaryPosition: pos,
      secondaryPositions: pos === 'GK' ? [] : POSITIONS_TEMPLATE.filter((x) => x !== 'GK' && x !== pos).slice(0, 2),
      preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 3).map((role, rIdx) => ({
        role,
        affinity: rIdx === 0 ? 'Role+' : 'Familiar',
      })),
      attributes,
      igs,
      playStyles: [],
      personality: 'Team Player',
      temper: 'Normal',
      morale: 72,
      fitness: 96,
      sharpness: 76,
      injuredWeeks: 0,
      injuredDays: 0,
      yellowCardsSeason: 0,
      suspendedMatches: 0,
      clubId: reserveId,
      wageWeekly: rng.nextInt(1_500, 4_200),
      contractYearsLeft: 3,
      releaseClause: null,
      squadRolePromised: 'Prospect',
      xtv: 0,
      u21Reserve: true,
      birthDay: rng.nextInt(1, 28),
      birthMonth: rng.nextInt(1, 12),
      spawnType: 'NEWGEN_ACADEMY',
      originPlayerId: null,
      formEma: 6.5,
      isHomegrown: true,
      loyaltyToClub: 80,
      seasonStats: {
        appearances: 0,
        starts: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        yellowCards: 0,
        redCards: 0,
        ratingSum: 0,
        avgRating: 0,
      },
    };
    p.xtv = calculateXTV(p, targetLeague.prestige);
    return p;
  });

  const preset = findFormationPreset(parentClub.manager.preferredFormation || '4-3-3');
  const baseTactics: TeamTactics = {
    formationName: preset.name,
    mentality: 'Balanced',
    defensiveLine: 'Balanced',
    pressing: 'Balanced',
    tempo: 'Balanced',
    width: 'Balanced',
    competitionPriority: 'League',
    slots: preset.slots.map((s) => ({ ...s, playerId: null })),
    benchPlayerIds: [],
  };

  const reserveClub: Club = {
    id: reserveId,
    name: reserveName,
    shortName: reserveShort,
    leagueId: targetLeague.id,
    logoUrl: parentClub.logoUrl,
    primaryColor: parentClub.primaryColor,
    secondaryColor: parentClub.secondaryColor,
    stadiumName: `${parentClub.stadiumName} Annex`,
    prestige: clamp(Math.round(targetLeague.prestige - 2), 52, 66),
    manager: {
      name: `${firstNames[0]} ${lastNames[lastNames.length - 1]}`,
      nationality: country,
      tacticalStyle: parentClub.manager.tacticalStyle,
      preferredFormation: preset.name,
      age: 42,
    },
    rivalClubIds: [],
    parentClubId: parentClub.id,
    multiClubGroupId: parentClub.id,
    boardObjective: 'Top Half',
    tactics: autoPickBestLineup(players, baseTactics),
    infrastructure: {
      trainingLevel: parentClub.infrastructure.trainingLevel,
      youthLevel: parentClub.infrastructure.youthLevel,
      scoutingLevel: parentClub.infrastructure.scoutingLevel,
      stadiumLevel: 2,
      stadiumCapacity: 4_500,
    },
    finances: {
      balance: 2_500_000,
      transferBudget: 500_000,
      wageBudgetWeekly: 90_000,
      ticketPrice: 12,
      weeklySponsorIncome: 30_000,
      weeklyTvIncome: 25_000,
      seasonGateTotal: 0,
      seasonSponsorTotal: 0,
      seasonTvTotal: 0,
      seasonWagesTotal: 0,
      seasonTransferNet: 0,
      ledger: [],
    },
    trust: {
      fans: 70,
      dressingRoom: 75,
      board: 75,
    },
  };

  return { reserveClub, players };
}
