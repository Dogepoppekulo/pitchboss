export type EuropeanCompetitionId = 'UCL' | 'UEL' | 'UECL';

export type CompetitionStage =
  | 'PRELIM'
  | 'Q1'
  | 'Q2_CH'
  | 'Q2_LP'
  | 'Q3_CH'
  | 'Q3_LP'
  | 'PO_CH'
  | 'PO_LP'
  | 'LEAGUE_PHASE'
  | 'KO_PLAYOFF'
  | 'R16'
  | 'QF'
  | 'SF'
  | 'FINAL';

export type TiebreakerCriterion =
  | 'GOAL_DIFF'
  | 'GOALS_FOR'
  | 'AWAY_GOALS_FOR'
  | 'WINS'
  | 'AWAY_WINS'
  | 'OPPONENTS_POINTS'
  | 'OPPONENTS_GOAL_DIFF'
  | 'OPPONENTS_GOALS_FOR'
  | 'DISCIPLINARY_POINTS_ASC'
  | 'CLUB_COEFFICIENT';

export interface CompetitionRuleSet {
  id: EuropeanCompetitionId;
  matchDaysOfWeek: ('TUE' | 'WED' | 'THU')[];
  leaguePhase: {
    teamCount: 36;
    potCount: 4 | 6;
    teamsPerPot: 9 | 6;
    matchesPerTeam: 8 | 6;
    potPairingMode: 'ALL_POTS_1H_1A' | 'PAIRED_POTS_1H_1A';
    maxOpponentsPerAssociation: number;
    forbidSameAssociation: boolean;
    directR16Range: [number, number];
    playoffSeededRange: [number, number];
    playoffUnseededRange: [number, number];
    tiebreakers: TiebreakerCriterion[];
  };
  discipline: {
    finesEnabled: false;
    yellowThresholdsForBan: number[];
    expireYellowsAfterStage: CompetitionStage[];
  };
  knockout: {
    awayGoalsRuleEnabled: boolean;
    secondLegHomeAdvantageFromLeaguePhase: boolean;
    inheritHigherSeedHomeAdvantage: boolean;
    bracketPairingMode: 'PAIRED_SEEDING' | 'DRAW_FROM_SEEDED_POTS';
  };
  registration: {
    listAMaxPlayers: number;
    minClubTrained: number;
    minAssociationTrained: number;
    listBU21Enabled: boolean;
    winterAdditionsMax: number;
  };
  financialModel: {
    startingFeeEur: number;
    winBonusEur: number;
    drawBonusEur: number;
    rankingShareBaseEur: number;
    top8BonusEur: number;
    knockoutRoundBonusesEur: Record<'KO_PLAYOFF' | 'R16' | 'QF' | 'SF' | 'FINAL' | 'WINNER', number>;
  };
  winnerQualifiesTo?: EuropeanCompetitionId;
}

export interface LeaguePhaseEntry {
  clubId: string;
  associationId: string;
  clubCoefficient: number;
  pot: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  awayGoalsFor: number;
  awayWins: number;
  disciplinaryPoints: number;
  points: number;
  opponentIds: string[];
  opponentsPoints?: number;
  opponentsGoalDiff?: number;
  opponentsGoalsFor?: number;
  qualificationStatus:
    | 'PENDING'
    | 'R16_DIRECT'
    | 'KO_PLAYOFF_SEEDED'
    | 'KO_PLAYOFF_UNSEEDED'
    | 'ELIMINATED';
}

export interface EuropeanMatchFixture {
  id: string;
  competitionId: EuropeanCompetitionId;
  season: string;
  stage: CompetitionStage;
  matchday?: number;
  leg?: 1 | 2;
  dateISO: string;
  kickoffCET: string;
  homeClubId: string;
  awayClubId: string;
  status: 'SCHEDULED' | 'DONE';
  homeGoals?: number;
  awayGoals?: number;
  wentToExtraTime?: boolean;
  penalties?: { home: number; away: number };
}

export interface KnockoutTieNode {
  tieId: string;
  competitionId: EuropeanCompetitionId;
  stage: Exclude<CompetitionStage, 'LEAGUE_PHASE'>;
  bracketSide: 'LEFT' | 'RIGHT' | 'FINAL';
  slotIndex: number;
  seededClubId: string | null;
  unseededClubId: string | null;
  seededRank?: number;
  unseededRank?: number;
  leg1MatchId: string | null;
  leg2MatchId: string | null;
  winnerClubId: string | null;
  nextTieId: string | null;
}

export interface PlayerDisciplinaryState {
  playerId: string;
  competitionId: EuropeanCompetitionId;
  yellowCardsActive: number;
  pendingSuspensionMatches: number;
  yellowBanPendingMatches?: number;
  redCardsSeason: number;
}

export interface AssociationCoefficientState {
  country: string;
  rolling5YearScore: number;
  seasonHistory: [number, number, number, number, number];
  currentSeasonPoints: number;
}

export interface UefaCoefficientsState {
  associations: Record<string, AssociationCoefficientState>;
  epsCountries: [string, string];
  titleHolders: Partial<Record<EuropeanCompetitionId, string>>;
}

export const STANDARD_UEFA_TIEBREAKERS: TiebreakerCriterion[] = [
  'GOAL_DIFF',
  'GOALS_FOR',
  'AWAY_GOALS_FOR',
  'WINS',
  'AWAY_WINS',
  'OPPONENTS_POINTS',
  'OPPONENTS_GOAL_DIFF',
  'OPPONENTS_GOALS_FOR',
  'DISCIPLINARY_POINTS_ASC',
  'CLUB_COEFFICIENT',
];

export const DEFAULT_UEFA_RULESETS: Record<EuropeanCompetitionId, CompetitionRuleSet> = {
  UCL: {
    id: 'UCL',
    matchDaysOfWeek: ['TUE', 'WED'],
    leaguePhase: {
      teamCount: 36,
      potCount: 4,
      teamsPerPot: 9,
      matchesPerTeam: 8,
      potPairingMode: 'ALL_POTS_1H_1A',
      maxOpponentsPerAssociation: 2,
      forbidSameAssociation: true,
      directR16Range: [1, 8],
      playoffSeededRange: [9, 16],
      playoffUnseededRange: [17, 24],
      tiebreakers: STANDARD_UEFA_TIEBREAKERS,
    },
    discipline: {
      finesEnabled: false,
      yellowThresholdsForBan: [3, 5, 7],
      expireYellowsAfterStage: ['PO_CH', 'PO_LP', 'QF'],
    },
    knockout: {
      awayGoalsRuleEnabled: false,
      secondLegHomeAdvantageFromLeaguePhase: true,
      inheritHigherSeedHomeAdvantage: true,
      bracketPairingMode: 'PAIRED_SEEDING',
    },
    registration: {
      listAMaxPlayers: 25,
      minClubTrained: 4,
      minAssociationTrained: 4,
      listBU21Enabled: true,
      winterAdditionsMax: 3,
    },
    financialModel: {
      startingFeeEur: 18_620_000,
      winBonusEur: 2_100_000,
      drawBonusEur: 700_000,
      rankingShareBaseEur: 275_000,
      top8BonusEur: 2_000_000,
      knockoutRoundBonusesEur: {
        KO_PLAYOFF: 1_000_000,
        R16: 11_000_000,
        QF: 12_500_000,
        SF: 15_000_000,
        FINAL: 18_500_000,
        WINNER: 6_500_000,
      },
    },
    winnerQualifiesTo: 'UCL',
  },
  UEL: {
    id: 'UEL',
    matchDaysOfWeek: ['THU'],
    leaguePhase: {
      teamCount: 36,
      potCount: 4,
      teamsPerPot: 9,
      matchesPerTeam: 8,
      potPairingMode: 'ALL_POTS_1H_1A',
      maxOpponentsPerAssociation: 2,
      forbidSameAssociation: true,
      directR16Range: [1, 8],
      playoffSeededRange: [9, 16],
      playoffUnseededRange: [17, 24],
      tiebreakers: STANDARD_UEFA_TIEBREAKERS,
    },
    discipline: {
      finesEnabled: false,
      yellowThresholdsForBan: [3, 5, 7],
      expireYellowsAfterStage: ['PO_CH', 'PO_LP', 'QF'],
    },
    knockout: {
      awayGoalsRuleEnabled: false,
      secondLegHomeAdvantageFromLeaguePhase: true,
      inheritHigherSeedHomeAdvantage: true,
      bracketPairingMode: 'PAIRED_SEEDING',
    },
    registration: {
      listAMaxPlayers: 25,
      minClubTrained: 4,
      minAssociationTrained: 4,
      listBU21Enabled: true,
      winterAdditionsMax: 3,
    },
    financialModel: {
      startingFeeEur: 4_310_000,
      winBonusEur: 450_000,
      drawBonusEur: 150_000,
      rankingShareBaseEur: 75_000,
      top8BonusEur: 600_000,
      knockoutRoundBonusesEur: {
        KO_PLAYOFF: 300_000,
        R16: 1_750_000,
        QF: 2_500_000,
        SF: 4_200_000,
        FINAL: 7_000_000,
        WINNER: 6_000_000,
      },
    },
    winnerQualifiesTo: 'UCL',
  },
  UECL: {
    id: 'UECL',
    matchDaysOfWeek: ['THU'],
    leaguePhase: {
      teamCount: 36,
      potCount: 6,
      teamsPerPot: 6,
      matchesPerTeam: 6,
      potPairingMode: 'PAIRED_POTS_1H_1A',
      maxOpponentsPerAssociation: 2,
      forbidSameAssociation: true,
      directR16Range: [1, 8],
      playoffSeededRange: [9, 16],
      playoffUnseededRange: [17, 24],
      tiebreakers: STANDARD_UEFA_TIEBREAKERS,
    },
    discipline: {
      finesEnabled: false,
      yellowThresholdsForBan: [3, 5, 7],
      expireYellowsAfterStage: ['PO_CH', 'PO_LP', 'QF'],
    },
    knockout: {
      awayGoalsRuleEnabled: false,
      secondLegHomeAdvantageFromLeaguePhase: true,
      inheritHigherSeedHomeAdvantage: true,
      bracketPairingMode: 'PAIRED_SEEDING',
    },
    registration: {
      listAMaxPlayers: 25,
      minClubTrained: 4,
      minAssociationTrained: 4,
      listBU21Enabled: true,
      winterAdditionsMax: 3,
    },
    financialModel: {
      startingFeeEur: 3_170_000,
      winBonusEur: 400_000,
      drawBonusEur: 133_000,
      rankingShareBaseEur: 28_000,
      top8BonusEur: 400_000,
      knockoutRoundBonusesEur: {
        KO_PLAYOFF: 200_000,
        R16: 800_000,
        QF: 1_300_000,
        SF: 2_500_000,
        FINAL: 4_000_000,
        WINNER: 3_000_000,
      },
    },
    winnerQualifiesTo: 'UEL',
  },
};

export interface UefaSeasonCalendar {
  leaguePhaseDates: string[];
  koPlayoffDates: [string, string];
  r16Dates: [string, string];
  qfDates: [string, string];
  sfDates: [string, string];
  finalDate: string;
  finalVenue: string;
  allRoundDates: string[];
  allRoundNames: string[];
}

function shiftIsoYear(dateStr: string, deltaYears: number): string {
  const year = Number(dateStr.slice(0, 4)) + deltaYears;
  return `${year}${dateStr.slice(4)}`;
}

/**
 * Returns official 2026/27 (Season 1) and 2027/28+ (Season 2+) UEFA dates
 * matching the official calendar tables for UCL, UEL, and UECL.
 */
export function getUefaSeasonCalendar(
  competitionId: EuropeanCompetitionId,
  season: number,
  baseStartYear = 2026
): UefaSeasonCalendar {
  const eraYearOffset = baseStartYear - 2026;
  const extraShift = Math.max(0, season - 2) + eraYearOffset;

  if (competitionId === 'UCL') {
    const base =
      baseStartYear === 2000 && season === 1
        ? {
            leaguePhaseDates: [
              '2000-09-12',
              '2000-09-19',
              '2000-09-26',
              '2000-10-17',
              '2000-10-24',
              '2000-11-07',
              '2000-11-21',
              '2001-03-13',
            ],
            koPlayoffDates: ['2001-03-20', '2001-03-27'] as [string, string],
            r16Dates: ['2001-03-21', '2001-03-28'] as [string, string],
            qfDates: ['2001-04-03', '2001-04-17'] as [string, string],
            sfDates: ['2001-05-01', '2001-05-08'] as [string, string],
            finalDate: '2001-05-23',
            finalVenue: 'San Siro, Milan',
          }
        : baseStartYear === 2005 && season === 1
          ? {
              leaguePhaseDates: [
                '2005-09-13',
                '2005-09-27',
                '2005-10-18',
                '2005-11-01',
                '2005-11-22',
                '2005-12-06',
                '2006-02-21',
                '2006-03-07',
              ],
              koPlayoffDates: ['2006-02-21', '2006-03-07'] as [string, string],
              r16Dates: ['2006-02-22', '2006-03-08'] as [string, string],
              qfDates: ['2006-03-28', '2006-04-04'] as [string, string],
              sfDates: ['2006-04-18', '2006-04-25'] as [string, string],
              finalDate: '2006-05-17',
              finalVenue: 'Stade de France, Saint-Denis (Paris)',
            }
          : season === 1
          ? {
              leaguePhaseDates: [
                '2026-09-09',
                '2026-10-14',
                '2026-10-21',
                '2026-11-04',
                '2026-11-25',
                '2026-12-09',
                '2027-01-20',
                '2027-01-27',
              ].map((d) => shiftIsoYear(d, eraYearOffset)),
              koPlayoffDates: [
                shiftIsoYear('2027-02-17', eraYearOffset),
                shiftIsoYear('2027-02-24', eraYearOffset),
              ] as [string, string],
              r16Dates: [
                shiftIsoYear('2027-03-10', eraYearOffset),
                shiftIsoYear('2027-03-17', eraYearOffset),
              ] as [string, string],
              qfDates: [
                shiftIsoYear('2027-04-07', eraYearOffset),
                shiftIsoYear('2027-04-14', eraYearOffset),
              ] as [string, string],
              sfDates: [
                shiftIsoYear('2027-04-28', eraYearOffset),
                shiftIsoYear('2027-05-05', eraYearOffset),
              ] as [string, string],
              finalDate: shiftIsoYear('2027-06-05', eraYearOffset),
              finalVenue: 'Madrid (Metropolitano)',
            }
        : {
            leaguePhaseDates: [
              '2027-09-08',
              '2027-10-13',
              '2027-10-27',
              '2027-11-03',
              '2027-11-24',
              '2027-12-08',
              '2028-01-19',
              '2028-01-26',
            ].map((d) => shiftIsoYear(d, extraShift)),
            koPlayoffDates: [
              shiftIsoYear('2028-02-16', extraShift),
              shiftIsoYear('2028-02-23', extraShift),
            ] as [string, string],
            r16Dates: [
              shiftIsoYear('2028-03-08', extraShift),
              shiftIsoYear('2028-03-15', extraShift),
            ] as [string, string],
            qfDates: [
              shiftIsoYear('2028-04-05', extraShift),
              shiftIsoYear('2028-04-12', extraShift),
            ] as [string, string],
            sfDates: [
              shiftIsoYear('2028-04-26', extraShift),
              shiftIsoYear('2028-05-03', extraShift),
            ] as [string, string],
            finalDate: shiftIsoYear('2028-05-27', extraShift),
            finalVenue: 'Munich (Allianz Arena)',
          };

    const allRoundDates = [
      ...base.leaguePhaseDates,
      ...base.koPlayoffDates,
      ...base.r16Dates,
      ...base.qfDates,
      ...base.sfDates,
      base.finalDate,
    ];
    const allRoundNames = [
      ...base.leaguePhaseDates.map((_, idx) => `League Phase MD ${idx + 1}`),
      'KO Play-Offs Leg 1',
      'KO Play-Offs Leg 2',
      'Round of 16 Leg 1',
      'Round of 16 Leg 2',
      'Quarter-Finals Leg 1',
      'Quarter-Finals Leg 2',
      'Semi-Finals Leg 1',
      'Semi-Finals Leg 2',
      'Final',
    ];
    return { ...base, allRoundDates, allRoundNames };
  }

  if (competitionId === 'UEL') {
    const base =
      baseStartYear === 2000 && season === 1
        ? {
            leaguePhaseDates: [
              '2000-09-14',
              '2000-09-28',
              '2000-10-26',
              '2000-11-09',
              '2000-11-23',
              '2000-12-07',
              '2001-02-15',
              '2001-02-22',
            ],
            koPlayoffDates: ['2001-03-01', '2001-03-08'] as [string, string],
            r16Dates: ['2001-03-15', '2001-03-22'] as [string, string],
            qfDates: ['2001-04-05', '2001-04-12'] as [string, string],
            sfDates: ['2001-04-26', '2001-05-03'] as [string, string],
            finalDate: '2001-05-16',
            finalVenue: 'Westfalenstadion, Dortmund',
          }
        : baseStartYear === 2005 && season === 1
          ? {
              leaguePhaseDates: [
                '2005-09-15',
                '2005-09-29',
                '2005-10-20',
                '2005-11-03',
                '2005-11-24',
                '2005-12-01',
                '2005-12-14',
                '2006-02-15',
              ],
              koPlayoffDates: ['2006-02-15', '2006-02-23'] as [string, string],
              r16Dates: ['2006-03-09', '2006-03-16'] as [string, string],
              qfDates: ['2006-03-30', '2006-04-06'] as [string, string],
              sfDates: ['2006-04-20', '2006-04-27'] as [string, string],
              finalDate: '2006-05-10',
              finalVenue: 'Philips Stadion, Eindhoven',
            }
          : season === 1
          ? {
              leaguePhaseDates: [
                '2026-09-17',
                '2026-10-15',
                '2026-10-22',
                '2026-11-05',
                '2026-11-26',
                '2026-12-10',
                '2027-01-21',
                '2027-01-28',
              ].map((d) => shiftIsoYear(d, eraYearOffset)),
              koPlayoffDates: [
                shiftIsoYear('2027-02-18', eraYearOffset),
                shiftIsoYear('2027-02-25', eraYearOffset),
              ] as [string, string],
              r16Dates: [
                shiftIsoYear('2027-03-11', eraYearOffset),
                shiftIsoYear('2027-03-18', eraYearOffset),
              ] as [string, string],
              qfDates: [
                shiftIsoYear('2027-04-08', eraYearOffset),
                shiftIsoYear('2027-04-15', eraYearOffset),
              ] as [string, string],
              sfDates: [
                shiftIsoYear('2027-04-29', eraYearOffset),
                shiftIsoYear('2027-05-06', eraYearOffset),
              ] as [string, string],
              finalDate: shiftIsoYear('2027-05-26', eraYearOffset),
              finalVenue: 'Frankfurt (Waldstadion)',
            }
        : {
            // UEL Thursdays aligned to UCL 2027/28 matchweeks, Final before UCL May 27
            leaguePhaseDates: [
              '2027-09-16',
              '2027-10-14',
              '2027-10-28',
              '2027-11-04',
              '2027-11-25',
              '2027-12-09',
              '2028-01-20',
              '2028-01-27',
            ].map((d) => shiftIsoYear(d, extraShift)),
            koPlayoffDates: [
              shiftIsoYear('2028-02-17', extraShift),
              shiftIsoYear('2028-02-24', extraShift),
            ] as [string, string],
            r16Dates: [
              shiftIsoYear('2028-03-09', extraShift),
              shiftIsoYear('2028-03-16', extraShift),
            ] as [string, string],
            qfDates: [
              shiftIsoYear('2028-04-06', extraShift),
              shiftIsoYear('2028-04-13', extraShift),
            ] as [string, string],
            sfDates: [
              shiftIsoYear('2028-04-27', extraShift),
              shiftIsoYear('2028-05-04', extraShift),
            ] as [string, string],
            finalDate: shiftIsoYear('2028-05-17', extraShift),
            finalVenue: 'Lyon (Parc Olympique Lyonnais)',
          };

    const allRoundDates = [
      ...base.leaguePhaseDates,
      ...base.koPlayoffDates,
      ...base.r16Dates,
      ...base.qfDates,
      ...base.sfDates,
      base.finalDate,
    ];
    const allRoundNames = [
      ...base.leaguePhaseDates.map((_, idx) => `League Phase MD ${idx + 1}`),
      'KO Play-Offs Leg 1',
      'KO Play-Offs Leg 2',
      'Round of 16 Leg 1',
      'Round of 16 Leg 2',
      'Quarter-Finals Leg 1',
      'Quarter-Finals Leg 2',
      'Semi-Finals Leg 1',
      'Semi-Finals Leg 2',
      'Final',
    ];
    return { ...base, allRoundDates, allRoundNames };
  }

  // UECL (6 League Phase matchdays on Thursdays, ending mid-December)
  const base =
    season === 1
      ? {
          leaguePhaseDates: [
            '2026-10-15',
            '2026-10-22',
            '2026-11-05',
            '2026-11-26',
            '2026-12-10',
            '2026-12-17',
          ],
          koPlayoffDates: ['2027-02-18', '2027-02-25'] as [string, string],
          r16Dates: ['2027-03-11', '2027-03-18'] as [string, string],
          qfDates: ['2027-04-08', '2027-04-15'] as [string, string],
          sfDates: ['2027-04-29', '2027-05-06'] as [string, string],
          finalDate: '2027-06-02',
          finalVenue: 'Istanbul (Beşiktaş Park)',
        }
      : {
          leaguePhaseDates: [
            '2027-10-14',
            '2027-10-28',
            '2027-11-04',
            '2027-11-25',
            '2027-12-09',
            '2027-12-16',
          ].map((d) => shiftIsoYear(d, extraShift)),
          koPlayoffDates: [
            shiftIsoYear('2028-02-17', extraShift),
            shiftIsoYear('2028-02-24', extraShift),
          ] as [string, string],
          r16Dates: [
            shiftIsoYear('2028-03-09', extraShift),
            shiftIsoYear('2028-03-16', extraShift),
          ] as [string, string],
          qfDates: [
            shiftIsoYear('2028-04-06', extraShift),
            shiftIsoYear('2028-04-13', extraShift),
          ] as [string, string],
          sfDates: [
            shiftIsoYear('2028-04-27', extraShift),
            shiftIsoYear('2028-05-04', extraShift),
          ] as [string, string],
          finalDate: shiftIsoYear('2028-05-24', extraShift),
          finalVenue: 'Warsaw (PGE Narodowy)',
        };

  const allRoundDates = [
    ...base.leaguePhaseDates,
    ...base.koPlayoffDates,
    ...base.r16Dates,
    ...base.qfDates,
    ...base.sfDates,
    base.finalDate,
  ];
  const allRoundNames = [
    ...base.leaguePhaseDates.map((_, idx) => `League Phase MD ${idx + 1}`),
    'KO Play-Offs Leg 1',
    'KO Play-Offs Leg 2',
    'Round of 16 Leg 1',
    'Round of 16 Leg 2',
    'Quarter-Finals Leg 1',
    'Quarter-Finals Leg 2',
    'Semi-Finals Leg 1',
    'Semi-Finals Leg 2',
    'Final',
  ];
  return { ...base, allRoundDates, allRoundNames };
}

/**
 * UEFA Art. 52.04 disciplinary processor:
 * - Zero monetary fines for yellow/red cards (`finesEnabled: false`).
 * - Triggers 1-match ban when cumulative yellow cards hit configured thresholds.
 * - Clears accumulated yellow cards and yellow-accumulation bans after PO_CH, PO_LP, and QF.
 * - Preserves direct red-card suspensions across resets.
 */
export function applyCardAndCheckReset(
  state: PlayerDisciplinaryState,
  yellowDelta: number,
  redDelta: number,
  completedStage: CompetitionStage | null,
  ruleSet: CompetitionRuleSet
): { nextState: PlayerDisciplinaryState; fineEur: 0; triggeredYellowBan: boolean } {
  let yellowCardsActive = state.yellowCardsActive;
  let pendingSuspensionMatches = state.pendingSuspensionMatches;
  let yellowBanPendingMatches = state.yellowBanPendingMatches ?? 0;
  let redCardsSeason = state.redCardsSeason;
  let triggeredYellowBan = false;

  if (yellowDelta > 0) {
    const prev = yellowCardsActive;
    yellowCardsActive += yellowDelta;
    for (const threshold of ruleSet.discipline.yellowThresholdsForBan) {
      if (prev < threshold && yellowCardsActive >= threshold) {
        pendingSuspensionMatches += 1;
        yellowBanPendingMatches += 1;
        triggeredYellowBan = true;
      }
    }
  }

  if (redDelta > 0) {
    redCardsSeason += redDelta;
    pendingSuspensionMatches += redDelta;
  }

  if (completedStage && ruleSet.discipline.expireYellowsAfterStage.includes(completedStage)) {
    yellowCardsActive = 0;
    if (yellowBanPendingMatches > 0) {
      pendingSuspensionMatches = Math.max(0, pendingSuspensionMatches - yellowBanPendingMatches);
      yellowBanPendingMatches = 0;
    }
  }

  return {
    nextState: {
      ...state,
      yellowCardsActive,
      pendingSuspensionMatches,
      yellowBanPendingMatches,
      redCardsSeason,
    },
    fineEur: 0,
    triggeredYellowBan,
  };
}
