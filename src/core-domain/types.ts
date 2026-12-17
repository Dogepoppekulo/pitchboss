import type {
  ClubFinancialLedger,
  GentlemanAgreement,
  SettlementAgreementState,
  UefaSquadRegistrationState,
} from './ffp-agreements';
import type {
  CompetitionRuleSet,
  CompetitionStage,
  EuropeanMatchFixture,
  KnockoutTieNode,
  LeaguePhaseEntry,
  PlayerDisciplinaryState,
  UefaCoefficientsState,
} from './uefa-ruleset';

import type { SeasonDatabaseId } from './season-database';
export { DEFAULT_SEASON_DATABASE_ID, type SeasonDatabaseId } from './season-database';

export type Position =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'ST';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export function getPositionGroup(pos: Position): PositionGroup {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'FWD';
}

export type PlayerRole =
  | 'Goalkeeper'
  | 'Sweeper Keeper'
  | 'Defender'
  | 'Ball-Playing Defender'
  | 'Stopper'
  | 'Fullback'
  | 'Falseback'
  | 'Wingback'
  | 'Attacking Wingback'
  | 'Holding'
  | 'Deep-Lying Playmaker'
  | 'Box-to-Box'
  | 'Box Crasher'
  | 'Playmaker'
  | 'Shadow Striker'
  | 'Half-Winger'
  | 'Winger'
  | 'Inside Forward'
  | 'Wide Playmaker'
  | 'Advanced Forward'
  | 'Poacher'
  | 'False 9'
  | 'Target Forward';

export type RoleFocus = 'Balanced' | 'Defend' | 'Support' | 'Attack' | 'Build-Up' | 'Roam';
export type RoleAffinity = 'Familiar' | 'Role+' | 'Role++';

export type PlayStyleCategory =
  | 'Scoring'
  | 'Passing'
  | 'Ball Control'
  | 'Defending'
  | 'Physical'
  | 'Goalkeeper';

export type PlayStyleId =
  // 8 Scoring
  | 'finesse-shot'
  | 'chip-shot'
  | 'power-shot'
  | 'dead-ball'
  | 'power-header'
  | 'acrobatic'
  | 'trivela'
  | 'low-driven'
  // 6 Passing
  | 'incisive-pass'
  | 'pinged-pass'
  | 'long-ball-pass'
  | 'tiki-taka'
  | 'whipped-pass'
  | 'inventive-pass'
  // 5 Ball Control
  | 'first-touch'
  | 'flair'
  | 'press-proven'
  | 'rapid'
  | 'technical'
  // 6 Defending
  | 'jockey'
  | 'block'
  | 'intercept'
  | 'anticipate'
  | 'slide-tackle'
  | 'aerial-fortress'
  // 5 Physical
  | 'quick-step'
  | 'relentless'
  | 'bruiser'
  | 'aerial-threat'
  | 'long-throw'
  // 6 Goalkeeper
  | 'far-throw'
  | 'footwork'
  | 'cross-claimer'
  | 'rush-out'
  | 'far-reach'
  | 'deflector';

export interface PlayerPlayStyle {
  id: PlayStyleId;
  level: 'Base' | 'Plus';
}

export type GrowthProfile =
  | 'Default'
  | 'Explosive Start'
  | 'Meteoric Peak'
  | 'Consistent Performer'
  | 'Complete Technician'
  | 'Late Bloomer';

export const FREE_AGENT_CLUB_ID = 'free-agents';

export type MatchFitnessTier = 'Peak' | 'Fit' | 'Tired' | 'Unfit';
export type PlayerSpawnType = 'REAL' | 'REGEN' | 'PREGEN' | 'NEWGEN_ACADEMY';
export type PotentialTag =
  | 'At Club Since'
  | 'Showing Great Potential'
  | 'Exciting Prospect'
  | 'Has Potential to be Special';

export type MatchZone = 'OwnBox' | 'OwnThird' | 'Midfield' | 'FinalThird' | 'OppBox';
export type MatchPlayState =
  | 'OpenPlay'
  | 'Transition'
  | 'WingCross'
  | 'SetPiece_Corner'
  | 'SetPiece_FreeKick'
  | 'Penalty';

export type AcceleRATE = 'Controlled' | 'Explosive' | 'Lengthy';
export type Personality = 'Team Player' | 'Individual' | 'Ultimate Professional' | 'Normal';
export type Temper = 'Calm' | 'Normal' | 'Hot Temper' | 'Volcanic';
export type SquadRolePromised = 'Crucial' | 'Important' | 'Rotation' | 'Sporadic' | 'Prospect';

export type CollectiveScheduleMode =
  | 'AUTO'
  | 'ZERO_MATCH_WEEK'
  | 'ONE_MATCH_WEEK'
  | 'TWO_MATCH_WEEK';
export type AutoIntensityTier = 'NO_PITCH_GYM' | 'RECOVERY' | 'HALF' | 'NORMAL' | 'DOUBLE';
export type AcwrZone = 'UNDERTRAINING' | 'SWEET_SPOT' | 'CAUTION' | 'DANGER_ZONE';
export type AdditionalTrainingFocus =
  | 'NONE'
  | 'QUICKNESS'
  | 'STAMINA_STRENGTH'
  | 'FINISHING_SHOOTING'
  | 'PASSING_VISION'
  | 'BALL_CONTROL'
  | 'DEFENSIVE_POSITIONING'
  | 'GOALKEEPING';
export type InjuryCategory = 'Muscular' | 'Traumatic';

export type TacticalVision =
  | 'BALANCED'
  | 'POSSESSION'
  | 'HIGH_PRESSING'
  | 'WING_PLAY'
  | 'COUNTER_ATTACK'
  | 'PARK_THE_BUS'
  | 'KICK_AND_RUSH'
  | 'CUSTOM';
export type ConcreteTacticalVision = Exclude<TacticalVision, 'CUSTOM'>;
export type BuildUpStyle = 'SHORT_PASSING' | 'BALANCED' | 'COUNTER';
export type DefensiveApproach = 'DEEP' | 'BALANCED' | 'HIGH' | 'AGGRESSIVE';
export type SmartTacticShift = 'NEUTRAL' | 'ATTACKING' | 'DEFENDING';
export type QuickTacticId = 'OFFSIDE_TRAP' | 'TEAM_PRESS' | 'OVERLOAD_SET_PIECES' | 'GET_IN_BOX';

export type CoachDepartment = 'GK' | 'DEF' | 'MID' | 'ATT';
export type TacticalKnowledgeTier = 'BRONZE' | 'SILVER' | 'GOLD';
export type CoachWorkloadStatus = 'LIGHT' | 'MEDIUM' | 'HEAVY';
export type SquadRankLabel = 'Key Starter' | 'First Team' | 'Rotation' | 'Prospect' | 'Squad Depth';

export interface CoachAttributes {
  departmentCoaching: number; // 1-20
  determination: number; // 1-20
  discipline: number; // 1-20
  motivating: number; // 1-20
}

export interface CoachProfile {
  id: string;
  name: string;
  nationality: string;
  age: number;
  department: CoachDepartment;
  isHeadCoach: boolean;
  attributes: CoachAttributes;
  starRating: number; // 1.0 - 5.0 (0.5 step)
  tacticalKnowledge: Partial<Record<ConcreteTacticalVision, TacticalKnowledgeTier>>;
  tacticalXp: Partial<Record<ConcreteTacticalVision, number>>;
  weeklySalary: number;
  hireCost: number;
  workloadCapacityPlayers: number;
}

export interface ClubCoachingStaff {
  coaches: CoachProfile[];
  maxSlots: number;
  facilityTierExpanded: number;
}

export interface DevelopmentPlanConfig {
  id: string;
  label: string;
  role: PlayerRole | 'Balanced';
  positionGroup: PositionGroup | 'ALL';
  growthRateModifier: number;
  ageDeclineModifier: number;
  allowAutoWfSmUpgrade: false;
  positionRetrainDays: number;
  retrainXpMultiplier: number;
  attributeWeights: {
    universalCore: Record<string, number>;
    tacticalRole: Record<string, number>;
  };
}

export interface TechnicalStarTraining {
  target: 'WEAK_FOOT' | 'SKILL_MOVES';
  currentXp: number;
  requiredXp: number;
}

export interface AutoIntensityMatrix {
  below50: AutoIntensityTier;
  from50To64: AutoIntensityTier;
  from65To79: AutoIntensityTier;
  from80To91: AutoIntensityTier;
  from92Up: AutoIntensityTier;
}

export interface ClubTrainingConfig {
  scheduleMode: CollectiveScheduleMode;
  autoIntensityMatrix: AutoIntensityMatrix;
  doubleIntensityU21Auto: boolean;
}

export interface PlayerTrainingFocus {
  inPossessionRole: PlayerRole;
  outOfPossessionFocus: 'Press' | 'Compact' | 'Track Back' | 'Hold Shape';
  additionalFocus: AdditionalTrainingFocus;
  developmentPlanId?: string;
  technicalStarTraining?: TechnicalStarTraining | null;
  secondaryPosTraining?: {
    targetPosition: Position;
    daysCompleted: number;
    targetDays: number;
  } | null;
}

export interface PlayerWorkloadState {
  energy: number;
  sharpness: number;
  ewmaAcute7d: number;
  ewmaChronic28d: number;
  acwr: number;
  acwrZone: AcwrZone;
  lastDailySrpe: number;
  injuryProneness: number; // 0.12 - 0.42
  relapseWindowDays: number;
  autoIntensityTier: AutoIntensityTier;
}

export interface PlayerAttributes {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
}

export interface PlayerSeasonStats {
  appearances: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
  avgRating: number;
}

export interface Player {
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
  nativeWeakFoot?: 1 | 2 | 3 | 4 | 5;
  nativeSkillMoves?: 1 | 2 | 3 | 4 | 5;
  roleMasteryXp?: Partial<Record<PlayerRole, number>>;
  bodyType: 'Lean' | 'Average' | 'Stocky';
  accelerate: AcceleRATE;

  // Strictly separated Baseline OVR vs Dynamic OVR modifier
  baselineOvr: number;
  dynamicOvrMod: number;
  potential: number;
  growthProfile: GrowthProfile;
  growthProgress: number; // Fractional XP accumulator (-1..+1) toward next baseline OVR delta
  recentRatings: number[];
  recentMinutes: number[];

  // 1 primary + up to 6 secondary positions (0 penalty)
  primaryPosition: Position;
  secondaryPositions: Position[];
  preferredRoles: { role: PlayerRole; affinity: RoleAffinity }[];

  attributes: PlayerAttributes;
  igs: number;
  playStyles: PlayerPlayStyle[];

  personality: Personality;
  temper: Temper;
  morale: number;
  fitness: number;
  sharpness: number;
  injuredWeeks: number;
  injuredDays?: number;
  injuryType?: string;
  injuryCategory?: InjuryCategory;
  workload?: PlayerWorkloadState;
  trainingFocus?: PlayerTrainingFocus;
  u21Reserve?: boolean;
  u21SeasonMinutes?: number;
  yellowCardsSeason: number;
  suspendedMatches: number;

  clubId: string;
  wageWeekly: number;
  contractYearsLeft: number;
  releaseClause: number | null;
  squadRolePromised: SquadRolePromised;
  xtv: number;
  onLoanFromClubId?: string;
  loanToClubId?: string;
  loanMinMinutesPct?: number;
  loanMatchesSinceJoined?: number;
  loanMinutesPlayed?: number;
  loanAvailableMinutes?: number;
  loanClause?: LoanBuyClause;
  faceUrl?: string;
  fallbackFaceUrl?: string;
  birthDay?: number;
  birthMonth?: number;
  spawnType?: PlayerSpawnType;
  originPlayerId?: string | null;
  formEma?: number;
  bookValue?: number;
  annualAmortization?: number;
  joinedDate?: string;
  isHomegrown?: boolean;
  loyaltyToClub?: number;
  /** True when created strictly as a minimum-roster invariant filler (>=16 players / >=2 GKs), never a certified historical/real roster member. */
  isMinimumFallback?: boolean;
  /** Historical season identifier (e.g. '00') when this player is a certified real-world historical profile. */
  historicalCertifiedSeason?: string;
  /** ISO date of birth (YYYY-MM-DD) used for exact historical age calculation. */
  dob?: string;

  seasonStats: PlayerSeasonStats;
}

export type ClubRecruitmentPolicy = 'STANDARD' | 'BASQUE_CANTERA';

export interface TransferInstallment {
  season: number;
  amount: number;
  toClubId: string;
  playerName: string;
}

export interface TransferTerms {
  upfrontFee: number;
  installmentTotal?: number;
  installmentYears?: 1 | 2 | 3;
  sellOnPct: number;
  buybackClause?: number | null;
  loanBack?: boolean;
}

export type HeadOfYouthPersonality =
  | 'Model Citizen'
  | 'Perfectionist'
  | 'Professional'
  | 'Team Player';

export interface HeadOfYouthDev {
  name: string;
  preferredFormation: string;
  personality: HeadOfYouthPersonality;
  coachingRating: number; // 1-10
}

export interface YouthScoutAssignment {
  nation: string;
  durationMonths: number;
  targetPositions: Position[];
  targetRoles: PlayerRole[];
  monthlyOperatingCost: number;
}

export interface YouthScout {
  id: string;
  name: string;
  experience: 1 | 2 | 3 | 4 | 5;
  judgement: 1 | 2 | 3 | 4 | 5;
  assignedCountry: string;
  targetPositions: Position[];
  targetRoles: PlayerRole[];
  active: boolean;
  hireCost?: number;
  weeklyWage?: number;
  durationMonths?: number;
  monthlyOperatingCost?: number;
  eliteFindsWindow?: { season: number; count: number };
}

export interface YouthScoutCandidate {
  id: string;
  name: string;
  experience: 1 | 2 | 3 | 4 | 5;
  judgement: 1 | 2 | 3 | 4 | 5;
  hireCost: number;
  weeklyWage: number;
  minClubRep10k: number;
  nationality: string;
}

export interface YouthLeagueStats {
  competition: 'U18_PRIMAVERA' | 'U21_RESERVES';
  appearances: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  ratingSum: number;
  avgRating: number;
}

export interface YouthRushResult {
  id: string;
  date: string;
  stageReached: 'Quarter-Final' | 'Semi-Final' | 'Runner-Up' | 'Champion';
  matchesPlayed: number;
  mvpProspectName: string;
  moraleBoost: number;
  potPrecisionGain: number;
}

export interface YouthProspect {
  id: string;
  player: Player;
  scoutId: string;
  estimatedOvrMin: number;
  estimatedOvrMax: number;
  estimatedPotMin: number;
  estimatedPotMax: number;
  monthsInAcademy: number;
  foundDate: string;
  contractType?: 'YOUTH_SCHOLAR' | 'PRO_CONTRACT';
  youthLeagueStats?: YouthLeagueStats;
  unhappiness?: number;
  windowsWaiting?: number;
  poachRisk?: boolean;
}

export interface YouthAcademyState {
  scouts: YouthScout[];
  prospects: YouthProspect[];
  hoyd?: HeadOfYouthDev;
  scoutMarket?: YouthScoutCandidate[];
  scoutMarketMonth?: string;
  rushLastPlayedMonth?: string;
  rushHistory?: YouthRushResult[];
  youthLeagueMatchweek?: number;
  nationYouthRatings?: Record<string, number>;
}

export type PlayerEffort = 'Defensive' | 'Balanced' | 'Offensive';
export type DefensiveLineHeight = 'Deep' | 'Balanced' | 'High' | 'Very High';

export interface TacticalSlot {
  slotIndex: number;
  x: number; // 0 (own goal) to 100 (opponent goal) or pitch vertical %
  y: number; // 0 (left touchline) to 100 (right touchline)
  positionLabel: Position;
  playerId: string | null;
  role: PlayerRole;
  focus: RoleFocus;
  effort: PlayerEffort;
}

export type Mentality =
  | 'Ultra Defensive'
  | 'Defensive'
  | 'Balanced'
  | 'Attacking'
  | 'All-Out Attack';
export type PressingStyle = 'Low Block' | 'Balanced' | 'High Press' | 'Gegenpress';
export type TempoStyle = 'Slow' | 'Balanced' | 'Fast';
export type WidthStyle = 'Narrow' | 'Balanced' | 'Wide';
export type CompetitionPriority = 'League' | 'Balanced' | 'Cup';

export interface TeamTactics {
  formationName: string;
  mentality: Mentality;
  defensiveLine: DefensiveLineHeight;
  pressing: PressingStyle;
  tempo: TempoStyle;
  width: WidthStyle;
  competitionPriority: CompetitionPriority;
  tacticalVision?: TacticalVision;
  derivedCoachMatchVision?: ConcreteTacticalVision;
  buildUpStyle?: BuildUpStyle;
  defensiveApproach?: DefensiveApproach;
  lineHeight?: number; // 1-100
  smartTacticShift?: SmartTacticShift;
  activeQuickTactics?: QuickTacticId[];
  slots: TacticalSlot[];
  benchPlayerIds: string[];
}

export interface SavedTacticalScheme {
  id: string;
  name: string;
  isFixed: boolean;
  tactics: TeamTactics;
}

export type SponsorSlot = 'MAIN_SHIRT' | 'TECHNICAL_PARTNER' | 'SLEEVE_STADIUM';

export interface SponsorContract {
  id: string;
  slot: SponsorSlot;
  brandName: string;
  annualValue: number;
  signingBonus: number;
  durationSeasons: number;
  seasonsRemaining: number;
  performanceBonus: number;
  performanceGoal: string;
  status: 'Active' | 'Expiring';
}

export interface SponsorOffer {
  id: string;
  slot: SponsorSlot;
  brandName: string;
  annualValue: number;
  signingBonus: number;
  durationSeasons: number;
  performanceBonus: number;
  performanceGoal: string;
  maxAnnualValue: number;
  maxBonus: number;
  patience: number;
}

export type LoanBuyType = 'DRY_LOAN' | 'OPTION_TO_BUY' | 'OBLIGATION_TO_BUY';

export type LoanConditionType =
  | 'APPEARANCES'
  | 'LEAGUE_FINISH'
  | 'GOALS'
  | 'ASSISTS'
  | 'INDIVIDUAL_AWARD'
  | 'TEAM_CUP_WIN';

export interface LoanCondition {
  id: string;
  type: LoanConditionType;
  targetValue: number;
}

export interface LoanBuyClause {
  type: LoanBuyType;
  buyoutFee: number;
  conditionLogic: 'ALL' | 'ANY';
  conditions: LoanCondition[];
  triggered?: boolean;
  exercised?: boolean;
}

export type FriendlySquadType = 'FIRST_TEAM' | 'RESERVE_TEAM' | 'YOUTH_TEAM';

export interface ClubInfrastructure {
  trainingLevel: number; // 1-10
  youthLevel: number; // 1-10
  scoutingLevel: number; // 1-10
  stadiumLevel: number; // 1-10
  stadiumCapacity: number;
  juniorCoachingLevel?: number; // 1-10
  youthRecruitmentLevel?: number; // 1-10
}

export interface FinancialLedgerEntry {
  matchweek: number;
  gateRevenue: number;
  sponsorRevenue: number;
  tvRevenue: number;
  transferNet: number;
  wagesPaid: number;
  maintenanceCost: number;
  netCashflow: number;
}

export interface ClubFinances {
  balance: number;
  transferBudget: number;
  wageBudgetWeekly: number;
  ticketPrice: number;
  weeklySponsorIncome: number;
  weeklyTvIncome: number;
  seasonGateTotal: number;
  seasonSponsorTotal: number;
  seasonTvTotal: number;
  seasonWagesTotal: number;
  seasonTransferNet: number;
  ledger: FinancialLedgerEntry[];
  installmentsDue?: TransferInstallment[];
  seasonAmortizationTotal?: number;
  seasonAgentFeesTotal?: number;
  seasonNetDisposalProfit?: number;
  seasonLuxuryTaxPaid?: number;
  catchmentCap?: number;
}

export interface ClubTrust {
  fans: number; // 0-100
  dressingRoom: number; // 0-100
  board: number; // 0-100
}

export interface ClubManager {
  name: string;
  nationality: string;
  tacticalStyle: 'Gegenpress' | 'Possession' | 'Counter-Attack' | 'Balanced' | 'Catenaccio';
  preferredFormation: string;
  age?: number;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  leagueId: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  prestige: number; // 40-99
  manager: ClubManager;
  rivalClubIds: string[];
  multiClubGroupId?: string;
  recruitmentPolicy?: ClubRecruitmentPolicy;
  isInEuropeanCompetition?: boolean;
  marqueeSoldThisWindow?: number;
  transferEmbargoUntilSeason?: number;
  scrPointsDeduction?: number;
  boardObjective: 'Win Title' | 'Continental Qualification' | 'Top Half' | 'Avoid Relegation' | 'Promotion Push';
  tactics: TeamTactics;
  savedSchemes?: SavedTacticalScheme[];
  activeSchemeId?: string;
  parentClubId?: string;
  reserveClubId?: string;
  nonPromotable?: boolean;
  sponsors?: SponsorContract[];
  trainingConfig?: ClubTrainingConfig;
  coachingStaff?: ClubCoachingStaff;
  infrastructure: ClubInfrastructure;
  finances: ClubFinances;
  trust: ClubTrust;
  financialLedger?: ClubFinancialLedger;
  settlementAgreement?: SettlementAgreementState;
  uefaExclusionPendingSeasons?: number;
  uefaExclusionWindowSeasonsRemaining?: number;
  listATransferBalanceEur?: number;
  uefaSquadRegistration?: UefaSquadRegistrationState;
}

export interface LeagueStandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  pointsDeduction?: number;
  form: ('W' | 'D' | 'L')[];
}

export interface League {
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
  simulationTier?: 'PLAYABLE' | 'CPU_BACKGROUND';
  calendarType?: 'AUTUMN_SPRING' | 'SOLAR';
  uefaBlock?: 'CORE' | 'BLOCK_1_A' | 'BLOCK_2_B' | 'BLOCK_3_C';
  formatSummary?: string;
  postSeasonPhase?: 'REGULAR' | 'SPLIT_ACTIVE' | 'COMPLETED';
  dataStatus?: 'VERIFIED' | 'PARTIAL_VERIFIED' | 'PENDING_VERIFICATION';
  historicalNote?: string;
  standings: LeagueStandingRow[];
}

export interface CupRoundMatch {
  id: string;
  roundName: string;
  roundIndex: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  winnerClubId?: string;
  stage?: CompetitionStage;
  matchday?: number;
  leg?: 1 | 2;
  tieId?: string;
  dateISO?: string;
  kickoffCET?: string;
  wentToExtraTime?: boolean;
  penalties?: { home: number; away: number };
}

export interface UefaQualifyingTieSummary {
  round: 'Q1' | 'Q2' | 'Q3' | 'PO';
  path: 'CHAMPIONS' | 'LEAGUE' | 'MAIN';
  homeClubId: string;
  awayClubId: string;
  leg1HomeGoals: number;
  leg1AwayGoals: number;
  leg2HomeGoals: number;
  leg2AwayGoals: number;
  winnerClubId: string;
  loserClubId?: string;
  loserDropTo?: 'UEL' | 'UECL' | null;
  droppedFrom?: 'UCL' | 'UEL' | null;
}

export interface CupCompetition {
  id: string;
  name: string;
  shortName: string;
  scope?: 'European' | 'Domestic';
  tier?: 'UCL' | 'UEL' | 'UECL' | 'Domestic';
  country?: string;
  format?: 'KNOCKOUT' | 'UEFA_SWISS_36';
  ruleSet?: CompetitionRuleSet;
  stage?: CompetitionStage;
  participatingClubIds: string[];
  byeClubIdsByRound?: Record<number, string[]>;
  qualifyingClubIds?: string[];
  qualifyingSummary?: UefaQualifyingTieSummary[];
  roundDates?: string[];
  currentRoundIndex: number;
  rounds: string[];
  matches: CupRoundMatch[];
  championClubId?: string;
  leaguePhaseTable?: LeaguePhaseEntry[];
  europeanFixtures?: EuropeanMatchFixture[];
  knockoutTies?: KnockoutTieNode[];
  disciplineByPlayer?: Record<string, PlayerDisciplinaryState>;
  titleHolderClubId?: string;
  finalVenue?: string;
  historicalFormatNote?: string;
  defendingChampionName?: string;
}

export type WeatherCondition = 'Clear' | 'Rain' | 'Heavy Rain' | 'Snow';

export interface Referee {
  id: string;
  name: string;
  nationality: string;
  strictness: number; // 0.65 (lenient) to 1.35 (strict)
  cardThreshold: number; // 0.7 (cards easily) to 1.3 (forgiving)
  foulTolerance: number; // 0.7 to 1.3
}

export interface Fixture {
  id: string;
  competitionType: 'League' | 'Cup' | 'Friendly' | 'PreSeasonTournament';
  competitionId: string;
  matchweek: number;
  scheduledDate: string;
  roundName?: string;
  friendlySquad?: FriendlySquadType;
  appearanceFee?: number;
  prizeMoney?: number;
  preSeasonTournamentId?: string;
  homeClubId: string;
  awayClubId: string;
  weather: WeatherCondition;
  refereeId: string;
  played: boolean;
  result?: MatchSummary;
}

export type MatchEventType =
  | 'kickoff'
  | 'halftime'
  | 'goal'
  | 'shot_saved'
  | 'shot_missed'
  | 'big_chance_missed'
  | 'tackle'
  | 'yellow_card'
  | 'red_card'
  | 'injury'
  | 'substitution'
  | 'tactical_urgency'
  | 'fulltime';

export interface MatchEvent {
  minute: number;
  type: MatchEventType;
  clubId: string;
  playerId?: string;
  assistPlayerId?: string;
  xG?: number;
  x: number; // 0-100
  y: number; // 0-100
  text: string;
  playStyleTriggered?: PlayStyleId;
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeXG: number;
  awayXG: number;
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeFouls: number;
  awayFouls: number;
  homeCorners: number;
  awayCorners: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeRedCards: number;
  awayRedCards: number;
}

export interface MatchPlayerPerformance {
  playerId: string;
  clubId: string;
  started: boolean;
  minutesPlayed: number;
  goals: number;
  assists: number;
  saves: number;
  yellowCards: number;
  redCards: number;
  rating: number;
  fitnessEnd: number;
  injuredWeeks: number;
  injuryType?: string;
  injuryCategory?: InjuryCategory;
}

export interface MatchSummary {
  fixtureId: string;
  seed: number;
  stats: MatchStats;
  events: MatchEvent[];
  performances: MatchPlayerPerformance[];
}

export interface TransferOffer {
  id: string;
  type: 'Transfer' | 'Loan';
  direction?: 'INCOMING' | 'OUTGOING';
  playerId: string;
  fromClubId: string;
  toClubId: string;
  fee: number;
  sellOnPct: number;
  wageSplitPct: number;
  loanMinMinutesPct?: number;
  loanClause?: LoanBuyClause;
  loanBack?: boolean;
  targetSquad?: 'FIRST_TEAM' | 'RESERVE_TEAM';
  negotiationRound?: number;
  maxBuyerValuation?: number;
  counterFee?: number;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Countered' | 'Hijacked' | 'WalkedAway';
  hijackedByClubId?: string;
  hijackFee?: number;
  createdMatchweek: number;
  createdDate?: string;
  responseMessage: string;
}

export interface InboxMessage {
  id: string;
  matchweek: number;
  date?: string;
  category: 'Match' | 'Transfer' | 'Board' | 'PlayerTalk' | 'JobOffer' | 'System';
  title: string;
  body: string;
  read: boolean;
  playerId?: string;
  actionRequired?: boolean;
  priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  expiresOnDate?: string;
  expiresAtHour?: number;
  eventType?: string;
  targetScreen?:
    | 'matchday'
    | 'transfers'
    | 'squad'
    | 'academy'
    | 'notifications'
    | 'office'
    | 'dashboard';
  actionLabel?: string;
  actionEntityId?: string;
}

export type DayStopReason =
  | 'manual'
  | 'matchday'
  | 'transfer_offer'
  | 'injury'
  | 'board_mail'
  | 'season_complete';

export interface DayAdvanceResult {
  state: CareerState;
  stopReason: DayStopReason | null;
  stopTitle?: string;
  stopDetail?: string;
}

export interface JobOffer {
  id: string;
  clubId: string;
  matchweek: number;
  offeredWage: number;
  transferBudgetBoost: number;
  message: string;
  accepted?: boolean;
}

export interface DataPackLeagueOverride {
  id: string;
  name?: string;
  shortName?: string;
  country?: string;
}

export interface DataPackClubOverride {
  id: string;
  name?: string;
  shortName?: string;
  stadiumName?: string;
  managerName?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export interface DataPackPlayerOverride {
  id: string;
  firstName?: string;
  lastName?: string;
  nationality?: string;
}

export interface DataPackRefereeOverride {
  id: string;
  name?: string;
}

export interface DataPack {
  packId: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  leagues?: DataPackLeagueOverride[];
  clubs?: DataPackClubOverride[];
  players?: DataPackPlayerOverride[];
  referees?: DataPackRefereeOverride[];
}

export interface PreSeasonTournamentOffer {
  id: string;
  name: string;
  location: string;
  tier: 'Elite' | 'Continental' | 'Regional';
  opponentClubIds: string[]; // 3 invited clubs joining the user club (4-team knockout)
  matchDates: [string, string]; // [Semi-Final date, Final/3rd-place date]
  appearanceFee: number;
  winnerBonus: number;
  runnerUpBonus: number;
  joined: boolean;
  completed?: boolean;
  semiFinalPairings?: {
    userMatchId: string;
    otherHomeClubId: string;
    otherAwayClubId: string;
    otherWinnerClubId?: string;
    otherLoserClubId?: string;
    userWonSemi?: boolean;
  };
  resultSummary?: string;
}

export interface PreSeasonState {
  season: number;
  firstLeagueDate: string;
  cutoffDate: string; // firstLeagueDate - 14 days (scheduling unavailable after this date)
  tournaments: PreSeasonTournamentOffer[];
  joinedTournamentId: string | null;
  friendliesScheduled: number;
  totalPreSeasonRevenue: number;
}

export interface CareerState {
  version: number;
  seed: number;
  season: number;
  databaseSeason?: SeasonDatabaseId;
  matchweek: number;
  totalMatchweeks: number;
  currentDate: string;
  lastDevelopmentMonth: string;
  calendarClock?: {
    currentHour: number;
    isDeadlineDayActive: boolean;
    deadlineHoursRemaining: number;
    stepCounter: number;
  };
  lastCalendarAlert?: {
    reason: DayStopReason;
    title: string;
    detail: string;
    date: string;
  } | null;
  userClubId: string;
  managerName: string;
  managerReputation: number; // 0-100
  activeDataPackName: string | null;

  leagues: League[];
  cups: CupCompetition[];
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  referees: Record<string, Referee>;
  fixtures: Fixture[];

  shortlistPlayerIds: string[];
  incomingOffers: TransferOffer[];
  sentOffers?: TransferOffer[];
  transferHistory: {
    season: number;
    matchweek: number;
    playerId: string;
    playerName: string;
    fromClubId: string;
    toClubId: string;
    fee: number;
    type: 'Transfer' | 'Loan';
  }[];

  inbox: InboxMessage[];
  jobOffers: JobOffer[];
  youthAcademy?: YouthAcademyState;
  preSeason?: PreSeasonState;
  coachMarket?: CoachProfile[];
  coachMarketWeek?: string;
  uefaCoefficients?: UefaCoefficientsState;
  gentlemanAgreements?: GentlemanAgreement[];
}
