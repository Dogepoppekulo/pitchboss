export type CurveType = 'linear' | 'spline';

export interface CurvePoint {
  readonly x: number;
  readonly y: number;
  readonly inTangentX: number;
  readonly inTangentY: number;
  readonly outTangentX: number;
  readonly outTangentY: number;
  readonly curveType: CurveType;
}

export interface SimCurve {
  readonly minX: number;
  readonly maxX: number;
  readonly points: readonly CurvePoint[];
}

export type PossessionPhase = 'in_possession' | 'out_of_possession';

export type RoleFamiliarity = 'unfamiliar' | 'base' | 'plus' | 'plus_plus';

export type PitchLine = 'gk' | 'df' | 'dmf' | 'mf' | 'amf' | 'fw';

export type WidthBand = 'centre' | 'fixed' | 'narrow' | 'semi_wide' | 'wide';

export type SupportAreaKind = 'default' | 'wide' | 'half_space' | 'central' | 'box' | string;

export interface SupportZoneSpec {
  readonly areaKind: SupportAreaKind;
  readonly lowerLineStepDownCount: number;
  readonly lowerLineStepDownRate: number;
  readonly upperLineStepUpCount: number;
  readonly upperLineStepUpRate: number;
  readonly lateralOffsetThisSide: number;
  readonly lateralOffsetOtherSide: number;
  readonly useInPossessionColumn: boolean;
}

export interface OffsetShiftSpec {
  readonly normalizedPosition: number;
  readonly widthBand: WidthBand;
  readonly withCentreAndWidePositions: boolean;
}

export interface RoleModifiersSpec {
  readonly attackBias: number;
  readonly defenseBias: number;
  readonly progressionBias: number;
  readonly supportBias: number;
  readonly widthBias: number;
  readonly mobilityBias: number;
  readonly rawSix: readonly [number, number, number, number, number, number];
  readonly evalPresetKey: string;
  readonly evalCategory: string;
  readonly evalStatsWeights: readonly number[];
  readonly evalRatingScale: readonly number[];
  readonly evalRatingOffset: readonly number[];
}

export interface NormalizedTacticalRole {
  readonly id: string;
  readonly roleIndex: number;
  readonly position: string;
  readonly roleName: string;
  readonly focus: string;
  readonly inPossession: {
    readonly line: PitchLine;
    readonly lineMoveRate: number;
    readonly widthBand: WidthBand;
    readonly columnMoveRate: number;
    readonly effectiveRoleId: string;
    readonly attackingWorkRateRange: readonly [number, number];
    readonly offsetShifting: readonly OffsetShiftSpec[];
  };
  readonly outOfPossession: {
    readonly effectiveRoleId: string;
    readonly defensiveWorkRateRange: readonly [number, number];
  };
  readonly supportZones: {
    readonly primary: SupportZoneSpec;
    readonly secondary: SupportZoneSpec;
  };
  readonly instructions: readonly string[];
  readonly modifiers: RoleModifiersSpec;
  readonly curves: {
    readonly longitudinalPositionX: SimCurve;
    readonly lateralOffsetRateZ: SimCurve;
  };
}

export interface NormalizedFormationSlot {
  readonly slotIndex: number;
  readonly positionId: number;
  /** Longitudinal normalized coordinate [0..1] (aligned from raw offset_y). */
  readonly baseX: number;
  /** Lateral normalized coordinate [0..1] (aligned from raw offset_x). */
  readonly baseZ: number;
  readonly tacticalRoleId: string;
}

export interface NormalizedFormation {
  readonly formationId: number;
  readonly name: string;
  readonly defenders: number;
  readonly midfielders: number;
  readonly attackers: number;
  readonly offensiveRating: number;
  readonly slots: readonly NormalizedFormationSlot[];
}

export interface NormalizedPlayStyle {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly category: 'scoring' | 'passing' | 'ball_control' | 'defending' | 'physical' | 'goalkeeper';
  readonly situationalTrigger: string;
  readonly baseBonusPct: number;
  readonly plusBonusPct: number;
  readonly attributeRequirements: ReadonlyArray<{
    readonly attributeId: number;
    readonly minValue: number;
  }>;
}

export interface MatchIntensityRow {
  readonly scoreDiff: number;
  readonly byMinute: Readonly<Record<15 | 30 | 45 | 60 | 75 | 90 | 120, number>>;
}

export interface FamiliarityParameters {
  readonly ratioAttackingWorkRateForNovice: number;
  readonly ratioDefensiveWorkRateForNovice: number;
  readonly ratioAttackingWorkRateForIntermediate: number;
  readonly ratioDefensiveWorkRateForIntermediate: number;
  readonly supportSpeedModifierForUnfamiliar: number;
  readonly supportSpeedModifierForNovice: number;
  readonly supportSpeedModifierForIntermediate: number;
  readonly supportSpeedModifierForAdvanced: number;
  readonly markSpeedModifierForUnfamiliar: number;
  readonly markSpeedModifierForNovice: number;
  readonly markSpeedModifierForIntermediate: number;
  readonly markSpeedModifierForAdvanced: number;
}

export interface PositionBonusRow {
  readonly tier: number;
  readonly gk: number;
  readonly def: number;
  readonly mid: number;
  readonly att: number;
}

export interface MatchSettingsConfig {
  readonly gameSpeed: number;
  readonly halfLength: number;
  readonly buildupSpeedFactor: number;
  readonly runFrequencyFactor: number;
  readonly tackleAggressionFactor: number;
  readonly sprintSpeedFactor: number;
  readonly injuryFrequencyFactor: number;
  readonly quickSubsEnabled: boolean;
}

export interface RelentlessTraitConfig {
  readonly baseRecoveryBonus: number;
  readonly plusRecoveryBonus: number;
}

export interface LevelCurveStep {
  readonly level: number;
  readonly xpRequired: number;
  readonly apEarned: number;
  readonly signaturePerkUnlockOrder: number;
}

export interface AttributeUpgradeCostStep {
  readonly attributeValue: number;
  readonly cost: number;
}

export interface LevelCapEntry {
  readonly archetypeId: number;
  readonly capTypeId: number;
  readonly maxValue: number;
}

export interface YouthArchetypeTemplate {
  readonly posGroupId: number;
  readonly ageCode: number;
  readonly ageYears: number;
  readonly potential: number;
  readonly attributes: Readonly<Record<string, number>>;
}

export interface RegenArchetypeTemplate {
  readonly posGroupId: number;
  readonly age: number;
  readonly overall: number;
  readonly attributes: Readonly<Record<string, number>>;
}

export interface StarRatingBoundary {
  readonly stars: number;
  readonly ovrMin: number;
  readonly ovrMax: number;
}

export interface CareerProgressionData {
  readonly archetypeToCurveId: ReadonlyMap<number, number>;
  readonly levelProgressByCurve: ReadonlyMap<number, readonly LevelCurveStep[]>;
  readonly upgradeCostsByCurve: ReadonlyMap<number, readonly AttributeUpgradeCostStep[]>;
  readonly archetypeAttrCurveMap: ReadonlyMap<string, number>;
  readonly levelCaps: readonly LevelCapEntry[];
  readonly youthArchetypes: readonly YouthArchetypeTemplate[];
  readonly regenArchetypes: readonly RegenArchetypeTemplate[];
  readonly starRatingBoundaries: readonly StarRatingBoundary[];
}

export type FatigueBand = 'peak' | 'fit' | 'tired' | 'exhausted';

export interface FatigueConfig {
  readonly enabled?: boolean;
  readonly kneeThreshold?: number;
  readonly minEfficiency?: number;
  readonly positioningWeight?: number;
  readonly eventWeight?: number;
}

export interface FatigueFactorResult {
  readonly efficiency: number;
  readonly positioningEfficiency: number;
  readonly eventEfficiency: number;
  readonly fatigueRatio: number;
  readonly band: FatigueBand;
}

export type MatchBreakKind = 'none' | 'halftime' | 'extra_time_start' | 'extra_time_half';

export interface StaminaStepInput {
  readonly currentStamina: number;
  readonly staminaAttr: number;
  readonly roleId: string;
  readonly phase: PossessionPhase;
  readonly minute: number;
  readonly scoreDiff: number;
  readonly tickDurationSeconds?: number;
  readonly pressingIntensity?: number;
  readonly instructionsOverride?: readonly string[];
  readonly playstylesBase?: readonly string[];
  readonly playstylesPlus?: readonly string[];
  readonly isGoalkeeper?: boolean;
  readonly isHalftimeBreak?: boolean;
  readonly breakKind?: MatchBreakKind;
}

export interface StaminaStepResult {
  readonly stamina: number;
  readonly delta: number;
  readonly drain: number;
  readonly recovery: number;
  readonly intensityLevel: number;
  readonly intensityMultiplier: number;
  readonly workRateEffort: number;
  readonly instructionEffortDelta: number;
  readonly roleMobilityFactor: number;
  readonly relentlessBonus: number;
}

export interface SimDatapack {
  readonly datapackId: string;
  readonly version: string;
  readonly checksums: Readonly<Record<string, string>>;
  readonly roles: readonly NormalizedTacticalRole[];
  readonly rolesById: ReadonlyMap<string, NormalizedTacticalRole>;
  readonly formations: readonly NormalizedFormation[];
  readonly formationsByName: ReadonlyMap<string, NormalizedFormation>;
  readonly linePositionsByLine: Readonly<Record<PitchLine, number>>;
  readonly normPosOffsetCurves: {
    readonly attacking: Readonly<Record<string, Readonly<Record<string, SimCurve>>>>;
    readonly defensive: Readonly<Record<string, Readonly<Record<string, SimCurve>>>>;
  };
  readonly familiarityParams: FamiliarityParameters;
  readonly positionBonuses: readonly PositionBonusRow[];
  readonly playstylesBySlug: ReadonlyMap<string, NormalizedPlayStyle>;
  readonly gkPlaystyleCurves: Readonly<Record<string, {
    readonly base: Readonly<Record<string, SimCurve>>;
    readonly plus: Readonly<Record<string, SimCurve>>;
  }>>;
  readonly evalMultiplier11v11: {
    readonly statsGroupWeight: readonly number[];
    readonly statsGroupRatingScale: readonly number[];
    readonly statsGroupRatingOffset: readonly number[];
  };
  readonly matchIntensityMatrix: readonly MatchIntensityRow[];
  readonly matchSettings: MatchSettingsConfig;
  readonly relentlessTrait: RelentlessTraitConfig;
  readonly careerProgression: CareerProgressionData;
}

export type BuildUpStyle = 'short_passing' | 'balanced' | 'counter';

export interface TeamMentality {
  readonly buildUpStyle: BuildUpStyle;
  /** 0..100 defensive line height (50 = balanced). */
  readonly lineHeight: number;
  /** 0..100 offensive width (50 = balanced). */
  readonly offensiveWidth: number;
  /** 0..100 pressing intensity (50 = balanced). */
  readonly pressingIntensity: number;
  /** Current score differential (teamGoals - oppGoals) for late-game urgency. */
  readonly scoreDiff: number;
  readonly minute: number;
}

export interface PositioningInput {
  readonly slot: NormalizedFormationSlot;
  readonly roleId: string;
  readonly phase: PossessionPhase;
  readonly familiarity: RoleFamiliarity;
  readonly ball: { readonly x: number; readonly z: number };
  readonly mentality: TeamMentality;
  readonly instructionsOverride?: readonly string[];
  readonly useSecondarySupport?: boolean;
  readonly stamina?: number;
  readonly fatigueConfig?: FatigueConfig;
}

export interface TargetPositionResult {
  readonly x: number;
  readonly z: number;
  readonly effectiveRoleId: string;
  readonly familiarityExecution: number;
  readonly fatigueFactor: number;
  readonly curveX: number;
  readonly curveOffsetZ: number;
  readonly supportDeltaX: number;
  readonly supportDeltaZ: number;
  readonly instructionDeltaX: number;
  readonly instructionDeltaZ: number;
  readonly mentalityDeltaX: number;
  readonly urgencyFactor: number;
}

export type BonusCombinationMode = 'multiplicative' | 'additive_normalized';

export type SimEventType = 'pass' | 'duel' | 'shot';

export interface PlayerAttributes {
  readonly acceleration: number;
  readonly sprintSpeed: number;
  readonly agility: number;
  readonly balance: number;
  readonly strength: number;
  readonly stamina: number;
  readonly reactions: number;
  readonly composure: number;
  readonly vision: number;
  readonly positioning: number;
  readonly ballControl: number;
  readonly dribbling: number;
  readonly shortPassing: number;
  readonly longPassing: number;
  readonly finishing: number;
  readonly shotPower: number;
  readonly longShots: number;
  readonly interceptions: number;
  readonly defensiveAwareness: number;
  readonly standingTackle: number;
  readonly aggression: number;
  readonly gkDiving?: number;
  readonly gkHandling?: number;
  readonly gkPositioning?: number;
  readonly gkReflexes?: number;
}

export interface PlayerEventProfile {
  readonly playerId: string;
  readonly slotIndex: number;
  readonly roleId: string;
  readonly familiarity: RoleFamiliarity;
  readonly attributes: PlayerAttributes;
  readonly playstylesBase: readonly string[];
  readonly playstylesPlus: readonly string[];
  readonly instructionsOverride?: readonly string[];
  readonly isGoalkeeper?: boolean;
  readonly stamina?: number;
}

export interface EventResolutionInput {
  readonly eventType: SimEventType;
  readonly phase: PossessionPhase;
  readonly attacker: PlayerEventProfile;
  readonly defender: PlayerEventProfile;
  readonly matchId: string;
  readonly minute: number;
  readonly tickIndex: number;
  readonly eventSalt?: string;
  readonly bonusMode?: BonusCombinationMode;
  readonly positionBonusTier?: number;
  readonly shotDistanceNorm?: number;
  readonly fatigueConfig?: FatigueConfig;
}

export interface EventParticipantBreakdown {
  readonly playerId: string;
  readonly roleId: string;
  readonly baseAttrScore: number;
  readonly roleMultiplier: number;
  readonly instructionMultiplier: number;
  readonly positionBonusPct: number;
  readonly playstyleBonusPct: number;
  readonly fatigueFactor: number;
  readonly effectiveScore: number;
  readonly appliedPlaystyles: readonly string[];
}

export interface EventResolutionResult {
  readonly eventType: SimEventType;
  readonly bonusMode: BonusCombinationMode;
  readonly seed: number;
  readonly roll: number;
  readonly successProbability: number;
  readonly success: boolean;
  readonly attacker: EventParticipantBreakdown;
  readonly defender: EventParticipantBreakdown;
}

export type PositionFitTier = 'primary' | 'secondary' | 'department' | 'out_of_position';

export interface OnPitchPlayerState {
  readonly playerId: string;
  readonly slotIndex: number;
  readonly position: string;
  readonly roleId: string;
  readonly familiarity: RoleFamiliarity;
  readonly stamina: number;
  readonly staminaAttr: number;
  readonly ovr: number;
  readonly hasYellowCard?: boolean;
  readonly isGoalkeeper?: boolean;
  readonly instructionsOverride?: readonly string[];
  readonly matchRating?: number;
}

export interface BenchPlayerState {
  readonly playerId: string;
  readonly primaryPosition: string;
  readonly secondaryPositions: readonly string[];
  readonly preferredRoleIds?: readonly string[];
  readonly stamina: number;
  readonly ovr: number;
  readonly isGoalkeeper?: boolean;
}

export interface SubstitutionContext {
  readonly minute: number;
  readonly scoreDiff: number;
  readonly isExtraTime?: boolean;
  readonly substitutionsRemaining: number;
  readonly maxSuggestions?: number;
  readonly pressingIntensity?: number;
  readonly fatigueConfig?: FatigueConfig;
}

export interface SubstitutionCandidateScore {
  readonly playerId: string;
  readonly slotIndex: number;
  readonly roleId: string;
  readonly stamina: number;
  readonly fatigueFactor: number;
  readonly fatigueBand: FatigueBand;
  readonly urgencyScore: number;
  readonly shouldSub: boolean;
  readonly reasons: readonly string[];
  readonly breakdown: {
    readonly fatiguePressure: number;
    readonly roleLoadPressure: number;
    readonly minuteUrgencyPressure: number;
    readonly tacticalNeedPressure: number;
    readonly bookingRiskPressure: number;
  };
}

export interface SubstitutionSuggestion {
  readonly outPlayerId: string;
  readonly inPlayerId: string;
  readonly slotIndex: number;
  readonly targetRoleId: string;
  readonly priorityScore: number;
  readonly expectedEfficiencyGain: number;
  readonly positionFit: PositionFitTier;
  readonly reasons: readonly string[];
}
