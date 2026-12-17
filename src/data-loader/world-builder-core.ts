import { linkExistingReserveClubs } from '../core-domain/b-teams';
import { assignFixtureDates } from '../core-domain/calendar';
import { buildSeasonalCups, createInitialUefaCoefficients } from '../core-domain/european-cups';
import { createDefaultSavedSchemes } from '../core-domain/schemes';
import {
  DEFAULT_SEASON_DATABASE_ID,
  SeasonDatabaseId,
  getSeasonStartYear,
  normalizeSeasonDatabaseId,
} from '../core-domain/season-database';
import {
  computeWeeklySponsorIncomeFromContracts,
  generateInitialSponsors,
} from '../core-domain/sponsors';
import { ROLE_OPTIONS_BY_GROUP, autoPickBestLineup, findFormationPreset } from '../core-domain/tactics';
import {
  AcceleRATE,
  Club,
  ClubManager,
  Fixture,
  GrowthProfile,
  League,
  Personality,
  Player,
  PlayerPlayStyle,
  Position,
  Referee,
  SquadRolePromised,
  Temper,
  FREE_AGENT_CLUB_ID,
  getPositionGroup,
} from '../core-domain/types';
import { calculateXTV } from '../core-domain/xtv';
import { createRng } from '../match-engine/prng';
import {
  ProceduralWorld,
  generateAuthenticLeagueFixtures,
} from './procedural-generator';
import realWorldDbRaw from './real-world-db.json';
import legacyUefaHydration from './legacy-uefa-hydration.json';
import { buildUefaExpansionEntities } from './uefa-expansion';
import {
  SeasonOverlayAdapter,
  finalizeAndValidateWorld,
} from './world-integrity-pipeline';

const normKey = (s: string): string =>
  (s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

interface RawPlayer {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  nationality: string;
  heightCm: number;
  weightKg: number;
  preferredFoot: 'Right' | 'Left';
  weakFoot: 1 | 2 | 3 | 4 | 5;
  skillMoves: 1 | 2 | 3 | 4 | 5;
  bodyType: 'Lean' | 'Average' | 'Stocky';
  baselineOvr: number;
  potential: number;
  primaryPosition: Position;
  secondaryPositions: Position[];
  attributes: {
    pace: number;
    shooting: number;
    passing: number;
    dribbling: number;
    defending: number;
    physical: number;
  };
  playStyles: PlayerPlayStyle[];
  valueEur: number;
  wageWeekly: number;
  contractYearsLeft: number;
  releaseClause: number | null;
  faceUrl?: string;
  fallbackFaceUrl?: string;
}

interface RawClub {
  id: string;
  name: string;
  shortName: string;
  leagueId: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  prestige: number;
  rivalNames: string[];
  manager: ClubManager;
  players: RawPlayer[];
}

interface RawLeague {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2 | 3;
  prestige: number;
  logoUrl?: string;
  promotionSpots: number;
  relegationSpots: number;
  continentalSpots: number;
  promotesToLeagueId?: string;
  relegatesToLeagueId?: string;
}

interface RawRealWorldDb {
  leagues: RawLeague[];
  referees: Referee[];
  clubs: RawClub[];
  freeAgents?: RawPlayer[];
}

const realWorldDb = realWorldDbRaw as RawRealWorldDb;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function buildRealWorldWithOverlay(
  seed: number,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID,
  overlay?: SeasonOverlayAdapter
): ProceduralWorld {
  const activeSeason = normalizeSeasonDatabaseId(databaseSeason);
  const rng = createRng(seed);

  const referees: Record<string, Referee> = {};
  for (const r of realWorldDb.referees) {
    referees[r.id] = { ...r };
  }
  const refereeIds = Object.keys(referees);

  const clubIdByName = new Map(realWorldDb.clubs.map((c) => [c.name, c.id]));
  const leagueById = new Map(realWorldDb.leagues.map((l) => [l.id, l]));

  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const clubsByLeague = new Map<string, string[]>();
  const seenPlayerIds = new Set<string>();
  const coreLegacyIds = new Set<number>();
  const coreNamePosKeys = new Set<string>();

  for (const l of realWorldDb.leagues) {
    clubsByLeague.set(l.id, []);
  }

  let clubsSorted = [...realWorldDb.clubs].sort((a, b) => b.prestige - a.prestige);
  for (let cIdx = 0; cIdx < clubsSorted.length; cIdx++) {
    const rc = clubsSorted[cIdx];
    const leagueMeta = leagueById.get(rc.leagueId);
    const leaguePrestige = leagueMeta?.prestige ?? 75;
    const tier = leagueMeta?.tier ?? 1;

    const clubPlayers: Player[] = [];
    for (const rp of rc.players) {
      if (seenPlayerIds.has(rp.id)) continue;
      seenPlayerIds.add(rp.id);
      const eaNumMatch = /^real-p-(\d+)$/.exec(rp.id);
      if (eaNumMatch) coreLegacyIds.add(Number(eaNumMatch[1]));
      coreNamePosKeys.add(`${normKey(rp.firstName)}::${normKey(rp.lastName)}::${rp.primaryPosition}`);
      const posGroup = getPositionGroup(rp.primaryPosition);
      const groupRoles = ROLE_OPTIONS_BY_GROUP[posGroup];
      const preferredRoles = groupRoles.slice(0, Math.min(3, groupRoles.length)).map((role, rIdx) => ({
        role,
        affinity: (rIdx === 0 && rp.baselineOvr >= 79 ? 'Role++' : rIdx <= 1 ? 'Role+' : 'Familiar') as
          | 'Familiar'
          | 'Role+'
          | 'Role++',
      }));

      const accelerate: AcceleRATE =
        rp.attributes.pace >= 83 && rp.heightCm <= 178
          ? 'Explosive'
          : rp.heightCm >= 186 && rp.attributes.physical >= 76
            ? 'Lengthy'
            : 'Controlled';

      const growthProfile = rng.pick<GrowthProfile>([
        'Default',
        'Default',
        'Explosive Start',
        'Meteoric Peak',
        'Consistent Performer',
        'Complete Technician',
        'Late Bloomer',
      ]);

      const personality = rng.pick<Personality>([
        'Team Player',
        'Individual',
        'Ultimate Professional',
        'Normal',
      ]);
      const temper = rng.pick<Temper>(['Calm', 'Normal', 'Normal', 'Hot Temper', 'Volcanic']);

      const squadRolePromised: SquadRolePromised =
        rp.baselineOvr >= rc.prestige - 4
          ? 'Crucial'
          : rp.baselineOvr >= rc.prestige - 9
            ? 'Important'
            : rp.age <= 20
              ? 'Prospect'
              : 'Rotation';

      const igs = Math.round(
        (rp.attributes.pace +
          rp.attributes.shooting +
          rp.attributes.passing +
          rp.attributes.dribbling +
          rp.attributes.defending +
          rp.attributes.physical) *
          4.7
      );

      const isHomegrown =
        rp.nationality === (leagueMeta?.country ?? 'Italy') && (rp.age <= 22 || rng.chance(0.25));
      const joinedDate =
        rp.contractYearsLeft >= 4 && rng.chance(0.22)
          ? '2026-01-15'
          : `${2021 + rng.nextInt(0, 3)}-07-01`;

      const player: Player = {
        id: rp.id,
        firstName: rp.firstName,
        lastName: rp.lastName,
        age: rp.age,
        nationality: rp.nationality,
        heightCm: rp.heightCm,
        weightKg: rp.weightKg,
        preferredFoot: rp.preferredFoot,
        weakFoot: rp.weakFoot,
        skillMoves: rp.skillMoves,
        bodyType: rp.bodyType,
        accelerate,
        baselineOvr: rp.baselineOvr,
        dynamicOvrMod: 0,
        potential: rp.potential,
        growthProfile,
        growthProgress: 0,
        recentRatings: [],
        recentMinutes: [],
        primaryPosition: rp.primaryPosition,
        secondaryPositions: rp.secondaryPositions,
        preferredRoles,
        attributes: { ...rp.attributes },
        igs,
        playStyles: rp.playStyles,
        personality,
        temper,
        morale: rng.nextInt(65, 80),
        fitness: 100,
        sharpness: rng.nextInt(74, 88),
        injuredWeeks: 0,
        injuredDays: 0,
        yellowCardsSeason: 0,
        suspendedMatches: 0,
        clubId: rc.id,
        wageWeekly: rp.wageWeekly,
        contractYearsLeft: rp.contractYearsLeft,
        releaseClause: rp.releaseClause,
        squadRolePromised,
        xtv: rp.valueEur > 0 ? rp.valueEur : 0,
        faceUrl: rp.faceUrl,
        fallbackFaceUrl: rp.fallbackFaceUrl,
        birthDay: rng.nextInt(1, 28),
        birthMonth: rng.nextInt(1, 12),
        spawnType: 'REAL',
        originPlayerId: null,
        formEma: 6.6,
        bookValue: 0,
        annualAmortization: 0,
        joinedDate,
        isHomegrown,
        loyaltyToClub: isHomegrown ? rng.nextInt(72, 92) : rng.nextInt(40, 74),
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

      const calcXtv = calculateXTV(player, leaguePrestige);
      if (rp.valueEur > 0) {
        const minBound = Math.max(150_000, Math.round((calcXtv * 0.72) / 50_000) * 50_000);
        const maxBound = Math.max(minBound, Math.round((calcXtv * 1.38) / 50_000) * 50_000);
        const clampedRaw = clamp(rp.valueEur, minBound, maxBound);
        player.xtv = Math.max(150_000, Math.round(((clampedRaw + calcXtv) * 0.5) / 50_000) * 50_000);
      } else {
        player.xtv = calcXtv;
      }
      if (!player.isHomegrown && player.contractYearsLeft >= 3) {
        const estBook = Math.round(player.xtv * (player.contractYearsLeft / 6));
        player.bookValue = estBook;
        player.annualAmortization = Math.round(estBook / Math.min(5, Math.max(1, player.contractYearsLeft)));
      }
      players[player.id] = player;
      clubPlayers.push(player);
    }

    const preset = findFormationPreset(rc.manager.preferredFormation);
    const baseTactics = {
      formationName: preset.name,
      mentality: 'Balanced' as const,
      defensiveLine: 'Balanced' as const,
      pressing: 'Balanced' as const,
      tempo: 'Balanced' as const,
      width: 'Balanced' as const,
      competitionPriority: 'Balanced' as const,
      slots: preset.slots.map((s) => ({ ...s, playerId: null })),
      benchPlayerIds: [],
    };
    const pickedTactics = autoPickBestLineup(clubPlayers, baseTactics);

    const squadTotalXtv = clubPlayers.reduce((sum, p) => sum + p.xtv, 0);
    const transferBudget = Math.max(
      tier === 3 ? 400_000 : 1_500_000,
      Math.round((squadTotalXtv * (tier === 1 ? 0.16 : tier === 2 ? 0.12 : 0.09)) / 100_000) * 100_000
    );
    const weeklyWages = clubPlayers.reduce((sum, p) => sum + p.wageWeekly, 0);
    const stadiumLevel = clamp(Math.round(rc.stadiumCapacity / 9000), 1, 10);

    const rivalClubIds = rc.rivalNames
      .map((name) => clubIdByName.get(name))
      .filter((id): id is string => Boolean(id));

    const boardObjective =
      tier === 3
        ? rc.prestige >= 62
          ? 'Promotion Push'
          : 'Top Half'
        : tier === 2
          ? rc.prestige >= 68
            ? 'Promotion Push'
            : 'Top Half'
          : rc.prestige >= 84
            ? 'Win Title'
            : rc.prestige >= 77
              ? 'Continental Qualification'
              : rc.prestige >= 71
                ? 'Top Half'
                : 'Avoid Relegation';

    const recruitmentPolicy =
      rc.id === 'real-club-448' || rc.id === 'tm-club-6688'
        ? ('BASQUE_CANTERA' as const)
        : ('STANDARD' as const);

    const countrySponsorAnnualCap =
      leagueMeta?.country === 'England'
        ? 260_000_000
        : leagueMeta?.country === 'Spain'
          ? 220_000_000
          : leagueMeta?.country === 'Germany'
            ? 200_000_000
            : leagueMeta?.country === 'Italy'
              ? 160_000_000
              : 150_000_000;

    const rawWeeklySponsor = Math.max(
      Math.round(rc.prestige * (tier === 1 ? 11_000 : tier === 2 ? 3_200 : 1_400)),
      Math.round(weeklyWages * (tier === 1 ? 0.92 : 0.72))
    );
    const weeklySponsorIncome = Math.min(rawWeeklySponsor, Math.round(countrySponsorAnnualCap / 52));
    const weeklyTvIncome =
      tier === 1
        ? Math.round((420_000 + rc.prestige * 13_500) * (leaguePrestige / 84))
        : tier === 2
          ? Math.round(130_000 + rc.prestige * 2_400)
          : Math.round(35_000 + rc.prestige * 750);

    const clubObj: Club = {
      id: rc.id,
      name: rc.name,
      shortName: rc.shortName,
      leagueId: rc.leagueId,
      logoUrl: rc.logoUrl,
      primaryColor: rc.primaryColor,
      secondaryColor: rc.secondaryColor,
      stadiumName: rc.stadiumName,
      prestige: rc.prestige,
      manager: { ...rc.manager, preferredFormation: preset.name },
      boardObjective,
      rivalClubIds,
      recruitmentPolicy,
      isInEuropeanCompetition: false,
      marqueeSoldThisWindow: 0,
      tactics: pickedTactics,
      savedSchemes: [],
      activeSchemeId: 'scheme-starters',
      infrastructure: {
        trainingLevel: clamp(Math.round((rc.prestige - 48) / 5), 1, 10),
        youthLevel: clamp(Math.round((rc.prestige - 50) / 5), 1, 10),
        scoutingLevel: clamp(Math.round((rc.prestige - 50) / 5), 1, 10),
        stadiumLevel,
        stadiumCapacity: rc.stadiumCapacity,
      },
      finances: {
        balance: Math.round(transferBudget * 1.4),
        transferBudget,
        wageBudgetWeekly: Math.round(weeklyWages * 1.25),
        ticketPrice: tier === 1 ? 40 : tier === 2 ? 24 : 15,
        weeklySponsorIncome,
        weeklyTvIncome,
        seasonGateTotal: 0,
        seasonSponsorTotal: 0,
        seasonTvTotal: 0,
        seasonWagesTotal: 0,
        seasonTransferNet: 0,
        installmentsDue: [],
        seasonAmortizationTotal: 0,
        seasonAgentFeesTotal: 0,
        seasonNetDisposalProfit: 0,
        seasonLuxuryTaxPaid: 0,
        catchmentCap: Math.round(rc.stadiumCapacity * 1.18),
        ledger: [],
      },
      trust: {
        fans: 70,
        dressingRoom: 74,
        board: 72,
      },
    };
    const clubSponsors = generateInitialSponsors(clubObj, leaguePrestige, rng.nextFloat);
    clubObj.sponsors = clubSponsors;
    clubObj.savedSchemes = createDefaultSavedSchemes(clubObj, clubPlayers);
    clubObj.finances.weeklySponsorIncome = computeWeeklySponsorIncomeFromContracts(
      clubSponsors,
      leagueMeta?.country
    );
    clubs[rc.id] = clubObj;

    clubsByLeague.get(rc.leagueId)?.push(rc.id);
  }

  for (const rfa of realWorldDb.freeAgents ?? []) {
    const posGroup = getPositionGroup(rfa.primaryPosition);
    const faGrowth: GrowthProfile =
      rfa.age <= 22 && rfa.potential - rfa.baselineOvr >= 9
        ? 'Explosive Start'
        : rfa.age <= 23
          ? 'Complete Technician'
          : 'Default';
    const faPlayer: Player = {
      id: rfa.id,
      firstName: rfa.firstName,
      lastName: rfa.lastName,
      age: rfa.age,
      nationality: rfa.nationality,
      heightCm: rfa.heightCm,
      weightKg: rfa.weightKg,
      preferredFoot: rfa.preferredFoot,
      weakFoot: rfa.weakFoot,
      skillMoves: rfa.skillMoves,
      bodyType: rfa.bodyType,
      accelerate:
        rfa.heightCm >= 186
          ? 'Lengthy'
          : rfa.attributes.pace >= 78 && rfa.heightCm <= 178
            ? 'Explosive'
            : 'Controlled',
      baselineOvr: rfa.baselineOvr,
      dynamicOvrMod: 0,
      potential: Math.max(rfa.baselineOvr, rfa.potential),
      growthProfile: faGrowth,
      growthProgress: 0,
      recentRatings: [],
      recentMinutes: [],
      primaryPosition: rfa.primaryPosition,
      secondaryPositions: rfa.secondaryPositions.slice(0, 6),
      preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 3).map((role, idx) => ({
        role,
        affinity: idx === 0 ? 'Role+' : 'Familiar',
      })),
      attributes: rfa.attributes,
      igs: Math.round(
        (rfa.attributes.pace +
          rfa.attributes.shooting +
          rfa.attributes.passing +
          rfa.attributes.dribbling +
          rfa.attributes.defending +
          rfa.attributes.physical) *
          4.7
      ),
      playStyles: rfa.playStyles,
      personality: 'Normal',
      temper: 'Normal',
      morale: 68,
      fitness: 86,
      sharpness: 68,
      injuredWeeks: 0,
      yellowCardsSeason: 0,
      suspendedMatches: 0,
      clubId: FREE_AGENT_CLUB_ID,
      wageWeekly: rfa.wageWeekly,
      contractYearsLeft: 0,
      releaseClause: null,
      squadRolePromised: 'Rotation',
      xtv: 0,
      faceUrl: rfa.faceUrl,
      fallbackFaceUrl: rfa.fallbackFaceUrl,
      birthDay: rng.nextInt(1, 28),
      birthMonth: rng.nextInt(1, 12),
      spawnType: 'REAL',
      originPlayerId: null,
      formEma: 6.6,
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
    faPlayer.xtv = calculateXTV(faPlayer, 75);
    players[faPlayer.id] = faPlayer;
  }

  const coreLeagues: League[] = realWorldDb.leagues.map((rl) => {
    const clubIds = clubsByLeague.get(rl.id) ?? [];
    return {
      ...rl,
      simulationTier: 'PLAYABLE',
      calendarType: rl.country === 'Sweden' ? 'SOLAR' : 'AUTUMN_SPRING',
      uefaBlock: 'CORE',
      standings: clubIds.map((clubId) => ({
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
        form: [],
      })),
    };
  });

  // Merge all 40 missing UEFA federations (15 Playable X divisions + Cyprus + 31 CPU Background)
  const expansion = buildUefaExpansionEntities(seed, coreLegacyIds, coreNamePosKeys);
  for (const [cid, c] of Object.entries(expansion.clubs)) {
    if (!clubs[cid]) clubs[cid] = c;
  }
  for (const [pid, p] of Object.entries(expansion.players)) {
    if (!players[pid]) players[pid] = p;
  }
  for (const [lid, cids] of expansion.clubsByLeague.entries()) {
    clubsByLeague.set(lid, cids);
  }
  const leagues: League[] = [...coreLeagues, ...expansion.leagues];

  const linkedClubs = linkExistingReserveClubs(clubs);

  // Attach real active loans from legacy_db playerloans where both parent & loan club exist
  const clubByNormName = new Map<string, string>();
  for (const c of Object.values(linkedClubs)) {
    clubByNormName.set(normKey(c.name), c.id);
  }
  const LOAN_ALIASES: Record<string, string> = {
    lombardiafc: 'inter',
    milanofc: 'acmilan',
    bergamocalcio: 'atalanta',
    latium: 'lazio',
    atleticodemadrid: 'atleticomadrid',
    psv: 'psveindhoven',
    rbsalzburg: 'fcredbullsalzburg',
    slaviapraha: 'skslaviaprague',
    spartapraha: 'acspartaprague',
  };
  const resolveClubByKey = (k: string): string | undefined => {
    const direct = clubByNormName.get(k);
    if (direct) return direct;
    const alias = LOAN_ALIASES[k];
    if (alias) return clubByNormName.get(alias);
    return undefined;
  };

  const playersByClubLast = new Map<string, Player[]>();
  for (const p of Object.values(players)) {
    const key = `${p.clubId}::${normKey(p.lastName)}`;
    const arr = playersByClubLast.get(key);
    if (arr) arr.push(p);
    else playersByClubLast.set(key, [p]);
  }

  for (const loan of legacyUefaHydration.loans) {
    const loanClubId = resolveClubByKey(loan.loanClubKey);
    const parentClubId = resolveClubByKey(loan.parentClubKey);
    if (!loanClubId || !parentClubId || loanClubId === parentClubId) continue;
    const candidates = playersByClubLast.get(`${loanClubId}::${normKey(loan.lastName)}`) ?? [];
    const target =
      candidates.find((c) => normKey(c.firstName) === normKey(loan.firstName)) ??
      (candidates.length === 1 ? candidates[0] : undefined);
    if (
      target &&
      !target.onLoanFromClubId &&
      !(overlay?.reconciledPlayerIds.has(target.id) ?? false)
    ) {
      target.onLoanFromClubId = parentClubId;
      target.loanMinMinutesPct = 40;
      target.loanMatchesSinceJoined = 0;
      target.loanMinutesPlayed = 0;
      target.loanAvailableMinutes = 0;
    }
  }

  // Apply season-specific database overlay (e.g. 26-27 transfers vs 25-26 baseline)
  if (overlay) {
    overlay.apply(linkedClubs, players, leagues, rng);
  }

  // Shared canonical integrity pipeline: mononyms, nationalities, >=2 GK, >=16 squad, tactics & schemes
  finalizeAndValidateWorld(linkedClubs, players, leagues, rng);

  const fixtures: Fixture[] = [];
  for (const l of leagues) {
    const standingClubIds = l.standings
      .map((r) => r.clubId)
      .filter((cid) => Boolean(linkedClubs[cid]));
    const clubIds =
      standingClubIds.length >= 2 ? standingClubIds : (clubsByLeague.get(l.id) ?? []);
    if (clubIds.length >= 2) {
      fixtures.push(...generateAuthenticLeagueFixtures(l.id, clubIds, refereeIds, rng));
    }
  }

  const baseStartYear = getSeasonStartYear(activeSeason);
  const { cups, qualification } = buildSeasonalCups(
    leagues,
    linkedClubs,
    1,
    {},
    rng,
    undefined,
    createInitialUefaCoefficients(),
    baseStartYear,
    activeSeason
  );
  for (const cid of qualification.allEuropeanClubIds) {
    if (linkedClubs[cid]) {
      linkedClubs[cid] = { ...linkedClubs[cid], isInEuropeanCompetition: true };
    }
  }

  const maxMatchweek = fixtures.reduce((m, f) => Math.max(m, f.matchweek), 38);

  const datedFixtures = assignFixtureDates(fixtures, 1, baseStartYear);

  return {
    leagues,
    cups,
    clubs: linkedClubs,
    players,
    referees,
    fixtures: datedFixtures,
    totalMatchweeks: maxMatchweek,
  };
}
