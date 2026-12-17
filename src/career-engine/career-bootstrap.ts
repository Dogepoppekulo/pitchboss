import {
  createInitialCoachingStaff,
  generateWeeklyCoachMarket,
  syncDerivedCoachVision,
} from '../core-domain/coaching-staff';
import { getSeasonStartDate } from '../core-domain/calendar';
import {
  buildSeasonalCups,
  createInitialUefaCoefficients,
  syncUserCupFixtures,
} from '../core-domain/european-cups';
import { createInitial2027FfpAndAgreements } from '../core-domain/ffp-agreements';
import { generatePreSeasonState } from '../core-domain/preseason';
import { ensureClubSchemes } from '../core-domain/schemes';
import { generateInitialSponsors } from '../core-domain/sponsors';
import { createInitialYouthAcademy } from '../core-domain/spawning';
import {
  createDefaultClubTrainingConfig,
  createInitialPlayerTrainingFocus,
  createInitialPlayerWorkload,
} from '../core-domain/training-workload';
import {
  DEFAULT_SEASON_DATABASE_ID,
  SeasonDatabaseId,
  getSeasonStartYear,
  normalizeSeasonDatabaseId,
} from '../core-domain/season-database';
import { CareerState, DataPack } from '../core-domain/types';
import { applyDataPackToCareerState } from '../data-loader/datapack-loader';
import { ProceduralWorld } from '../data-loader/procedural-generator';
import { buildRealWorld } from '../data-loader/real-world-loader';
import { createRng } from '../match-engine/prng';

export function createNewCareerFromWorld(
  worldInput: ProceduralWorld,
  userClubId: string,
  managerName: string,
  seed: number = Date.now(),
  optionalDataPack?: DataPack | null,
  managerNationality?: string,
  managerAge?: number,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): CareerState {
  const normalizedSeason = normalizeSeasonDatabaseId(databaseSeason);
  const baseStartYear = getSeasonStartYear(normalizedSeason);
  const world: ProceduralWorld = {
    ...worldInput,
    clubs: { ...worldInput.clubs },
  };
  const chosenClub = world.clubs[userClubId] ?? Object.values(world.clubs)[0];
  const finalManagerName = managerName.trim() || chosenClub.manager.name || 'Alex Mercer';
  world.clubs[chosenClub.id] = {
    ...chosenClub,
    manager: {
      ...chosenClub.manager,
      name: finalManagerName,
      nationality: managerNationality || chosenClub.manager.nationality,
      age: managerAge || chosenClub.manager.age,
    },
  };

  const startDate = getSeasonStartDate(1, baseStartYear);
  const refIds = Object.keys(world.referees);
  const initialUefaCoefficients = createInitialUefaCoefficients();
  const { cups: seededCups, qualification } = buildSeasonalCups(
    world.leagues,
    world.clubs,
    1,
    {},
    createRng(seed + 101),
    chosenClub.id,
    initialUefaCoefficients,
    baseStartYear,
    normalizedSeason
  );
  for (const cid of Object.keys(world.clubs)) {
    world.clubs[cid] = {
      ...world.clubs[cid],
      isInEuropeanCompetition: qualification.allEuropeanClubIds.has(cid),
    };
  }
  const initialFixtures = syncUserCupFixtures(
    seededCups,
    world.fixtures,
    chosenClub.id,
    refIds,
    1,
    seed,
    baseStartYear
  );
  const userLeagueMaxMw = initialFixtures
    .filter((f) => f.competitionType === 'League' && f.competitionId === chosenClub.leagueId)
    .reduce((m, f) => Math.max(m, f.matchweek), 34);

  const preSeason = generatePreSeasonState(
    1,
    startDate,
    world.clubs[chosenClub.id],
    world.clubs,
    world.leagues,
    initialFixtures,
    seededCups,
    seed,
    baseStartYear
  );

  const euroBadge = qualification.clubCupTier[chosenClub.id];
  const euroNote = euroBadge
    ? ` Qualified for ${euroBadge === 'UCL_Q' ? 'UCL Qualifying Play-Off' : euroBadge === 'UECL_Q' ? 'UECL Qualifying Play-Off' : euroBadge}.`
    : '';

  const userLeague = world.leagues.find((l) => l.id === chosenClub.leagueId);
  const userClubPlayers = Object.values(world.players).filter((p) => p.clubId === chosenClub.id);
  const ensuredSchemes = ensureClubSchemes(world.clubs[chosenClub.id], userClubPlayers);
  const initialCoachingStaff = createInitialCoachingStaff(
    world.clubs[chosenClub.id],
    createRng(seed + 707).nextFloat
  );
  const initialCoachMarket = generateWeeklyCoachMarket(
    chosenClub.prestige,
    userLeague?.prestige ?? 75,
    startDate,
    createRng(seed + 808).nextFloat
  );
  const initialSponsors =
    world.clubs[chosenClub.id].sponsors ??
    generateInitialSponsors(
      world.clubs[chosenClub.id],
      userLeague?.prestige ?? 75,
      createRng(seed + 505).nextFloat
    );
  const academyRng = createRng(seed + 404);
  const ffpSeed = createInitial2027FfpAndAgreements(
    world.clubs,
    world.players,
    world.leagues,
    startDate
  );
  world.clubs = ffpSeed.clubs;
  let state: CareerState = {
    version: 1,
    seed,
    season: 1,
    databaseSeason: normalizedSeason,
    matchweek: 1,
    totalMatchweeks: userLeagueMaxMw,
    currentDate: startDate,
    lastDevelopmentMonth: startDate.slice(0, 7),
    lastCalendarAlert: null,
    userClubId: chosenClub.id,
    managerName: finalManagerName,
    managerReputation: Math.max(45, Math.round(chosenClub.prestige * 0.72)),
    activeDataPackName: null,
    leagues: world.leagues,
    cups: seededCups,
    uefaCoefficients: initialUefaCoefficients,
    clubs: {
      ...world.clubs,
      [chosenClub.id]: {
        ...world.clubs[chosenClub.id],
        tactics: syncDerivedCoachVision(world.clubs[chosenClub.id].tactics),
        savedSchemes: ensuredSchemes.schemes,
        activeSchemeId: ensuredSchemes.activeSchemeId,
        sponsors: initialSponsors,
        coachingStaff: initialCoachingStaff,
        trainingConfig:
          world.clubs[chosenClub.id].trainingConfig ?? createDefaultClubTrainingConfig(),
      },
    },
    coachMarket: initialCoachMarket,
    coachMarketWeek: startDate,
    gentlemanAgreements: ffpSeed.gentlemanAgreements,
    players: Object.fromEntries(
      Object.entries(world.players).map(([pid, p]) =>
        p.clubId === chosenClub.id
          ? [
              pid,
              {
                ...p,
                nativeWeakFoot: p.nativeWeakFoot ?? p.weakFoot,
                nativeSkillMoves: p.nativeSkillMoves ?? p.skillMoves,
                workload: p.workload ?? createInitialPlayerWorkload(p),
                trainingFocus: p.trainingFocus ?? createInitialPlayerTrainingFocus(p),
              },
            ]
          : [pid, p]
      )
    ),
    referees: world.referees,
    fixtures: initialFixtures,
    shortlistPlayerIds: [],
    incomingOffers: [],
    sentOffers: [],
    transferHistory: [],
    youthAcademy: createInitialYouthAcademy(
      chosenClub,
      startDate,
      academyRng.nextFloat,
      userLeague?.country ?? 'Italy'
    ),
    preSeason,
    inbox: [
      {
        id: 'welcome-1',
        matchweek: 1,
        date: startDate,
        category: 'Board',
        title: `Welcome to ${chosenClub.name}`,
        body: `Season 1 begins 1 July.${euroNote} Board expectation: "${chosenClub.boardObjective}". Summer transfer window runs 1 Jul – 1 Sep; pre-season friendlies & tournaments may be scheduled up to 14 days before league kickoff.`,
        read: false,
      },
    ],
    jobOffers: [],
  };

  if (optionalDataPack) {
    state = applyDataPackToCareerState(state, optionalDataPack).state;
    const updatedClub = state.clubs[state.userClubId];
    state = {
      ...state,
      inbox: [
        {
          id: 'welcome-1',
          matchweek: 1,
          date: startDate,
          category: 'Board',
          title: `Welcome to ${updatedClub.name}`,
          body: `The Board expects "${updatedClub.boardObjective}" this season. Summer transfer window runs through 1 Sep.`,
          read: false,
        },
      ],
    };
  }

  return state;
}

export function createNewCareer(
  userClubId: string,
  managerName: string,
  seed: number = Date.now(),
  optionalDataPack?: DataPack | null,
  managerNationality?: string,
  managerAge?: number,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): CareerState {
  const normalizedSeason = normalizeSeasonDatabaseId(databaseSeason);
  const world = buildRealWorld(seed, normalizedSeason);
  return createNewCareerFromWorld(
    world,
    userClubId,
    managerName,
    seed,
    optionalDataPack,
    managerNationality,
    managerAge,
    normalizedSeason
  );
}
