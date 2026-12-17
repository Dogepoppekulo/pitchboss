import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AttributeUpgradeCostStep,
  CareerProgressionData,
  CurvePoint,
  CurveType,
  FamiliarityParameters,
  LevelCapEntry,
  LevelCurveStep,
  MatchIntensityRow,
  MatchSettingsConfig,
  NormalizedFormation,
  NormalizedFormationSlot,
  NormalizedPlayStyle,
  NormalizedTacticalRole,
  PitchLine,
  PositionBonusRow,
  RegenArchetypeTemplate,
  RelentlessTraitConfig,
  SimCurve,
  SimDatapack,
  StarRatingBoundary,
  SupportZoneSpec,
  WidthBand,
  YouthArchetypeTemplate,
} from './types';

export const DEFAULT_SIM_DATAPACK_DIR =
  'E:\\fc26_estrazioni\\_normalized_json\\datapack_default_sim';

export interface LoadSimDatapackOptions {
  readonly verifyChecksums?: boolean;
}

interface RawCurve {
  min_x: number;
  max_x: number;
  points: Array<{
    x: number;
    y: number;
    in_tangent_offset_x: number;
    in_tangent_offset_y: number;
    out_tangent_offset_x: number;
    out_tangent_offset_y: number;
    curve_type: string;
  }>;
}

function assertFiniteTree(val: unknown, path: string): void {
  if (val === null || val === undefined) {
    throw new Error(`Datapack integrity error: null/undefined at ${path}`);
  }
  if (typeof val === 'number' && !Number.isFinite(val)) {
    throw new Error(`Datapack integrity error: non-finite number at ${path}`);
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      assertFiniteTree(val[i], `${path}[${i}]`);
    }
    return;
  }
  if (typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      if (!k) throw new Error(`Datapack integrity error: empty key at ${path}`);
      assertFiniteTree(v, `${path}.${k}`);
    }
  }
}

function mapCurveType(rawType: string): CurveType {
  if (rawType === 'FloatCurveType_Linear') return 'linear';
  if (rawType === 'FloatCurveType_Spline') return 'spline';
  throw new Error(`Unsupported curve type: ${rawType}`);
}

function mapCurve(raw: RawCurve): SimCurve {
  const points: CurvePoint[] = raw.points.map((p) => ({
    x: p.x,
    y: p.y,
    inTangentX: p.in_tangent_offset_x,
    inTangentY: p.in_tangent_offset_y,
    outTangentX: p.out_tangent_offset_x,
    outTangentY: p.out_tangent_offset_y,
    curveType: mapCurveType(p.curve_type),
  }));
  return {
    minX: raw.min_x,
    maxX: raw.max_x,
    points,
  };
}

function mapPitchLine(raw: string): PitchLine {
  const map: Record<string, PitchLine> = {
    TRL_GK: 'gk',
    TRL_DF: 'df',
    TRL_DMF: 'dmf',
    TRL_MF: 'mf',
    TRL_AMF: 'amf',
    TRL_FW: 'fw',
  };
  const mapped = map[raw];
  if (!mapped) throw new Error(`Unknown pitch line token: ${raw}`);
  return mapped;
}

function mapWidthBand(raw: string): WidthBand {
  const map: Record<string, WidthBand> = {
    TRFWL_Centre: 'centre',
    TRFWL_Fixed: 'fixed',
    TRFWL_Narrow: 'narrow',
    TRFWL_SemiWide: 'semi_wide',
    TRFWL_Wide: 'wide',
  };
  const mapped = map[raw];
  if (!mapped) throw new Error(`Unknown width band token: ${raw}`);
  return mapped;
}

function mapSupportZone(raw: Record<string, unknown>): SupportZoneSpec {
  const areaRaw = String(raw.area_type);
  const areaKind = areaRaw.startsWith('SupportAreaType_')
    ? areaRaw.slice('SupportAreaType_'.length).toLowerCase()
    : areaRaw.toLowerCase();
  return {
    areaKind,
    lowerLineStepDownCount: Number(raw.norm_pos_x_lower_line_step_down_num),
    lowerLineStepDownRate: Number(raw.norm_pos_x_lower_line_step_down_rate),
    upperLineStepUpCount: Number(raw.norm_pos_x_upper_line_step_up_num),
    upperLineStepUpRate: Number(raw.norm_pos_x_upper_line_step_up_rate),
    lateralOffsetThisSide: Number(raw.norm_pos_z_offset_this_side),
    lateralOffsetOtherSide: Number(raw.norm_pos_z_offset_other_side),
    useInPossessionColumn: Boolean(raw.norm_pos_z_use_in_possession_column),
  };
}

function readJsonChecked<T>(
  dir: string,
  filename: string,
  expectedSha256?: string
): T {
  const fullPath = join(dir, filename);
  const buf = readFileSync(fullPath);
  if (expectedSha256) {
    const actual = createHash('sha256').update(buf).digest('hex');
    if (actual !== expectedSha256) {
      throw new Error(
        `Checksum mismatch for ${filename}: expected ${expectedSha256}, got ${actual}`
      );
    }
  }
  const parsed = JSON.parse(buf.toString('utf8')) as T;
  assertFiniteTree(parsed, filename);
  return parsed;
}

export function normalizeRoleKey(roleId: string): string {
  return roleId.trim().toUpperCase();
}

export function resolveRole(
  pack: SimDatapack,
  roleId: string
): NormalizedTacticalRole {
  const found = pack.rolesById.get(normalizeRoleKey(roleId));
  if (!found) {
    throw new Error(`Unknown tactical role id: "${roleId}"`);
  }
  return found;
}

export function loadSimDatapack(
  datapackDir = DEFAULT_SIM_DATAPACK_DIR,
  options: LoadSimDatapackOptions = {}
): SimDatapack {
  const verifyChecksums = options.verifyChecksums ?? true;
  const manifest = readJsonChecked<{
    datapack_id: string;
    version: string;
    files: Array<{ file: string; sha256: string }>;
  }>(datapackDir, 'manifest.json');

  const checksumMap: Record<string, string> = {};
  for (const f of manifest.files) {
    checksumMap[f.file] = f.sha256;
  }

  const getSha = (fname: string): string | undefined =>
    verifyChecksums ? checksumMap[fname] : undefined;

  const rawRoles = readJsonChecked<{
    roles: Array<Record<string, any>>;
  }>(datapackDir, 'tactical_roles.json', getSha('tactical_roles.json'));

  const rawFormations = readJsonChecked<Record<string, any>>(
    datapackDir,
    'formations.json',
    getSha('formations.json')
  );

  const rawPlaystyles = readJsonChecked<{
    catalog: Array<Record<string, any>>;
    goalkeeper_playstyle_curves: Record<
      string,
      { base: Record<string, RawCurve>; plus: Record<string, RawCurve> }
    >;
    attribute_traits: {
      relentless: {
        base: { short_term_fatigue_recovery_bonus: number };
        plus: { short_term_fatigue_recovery_bonus: number };
      };
    };
  }>(datapackDir, 'playstyles.json', getSha('playstyles.json'));

  const rawConstants = readJsonChecked<Record<string, any>>(
    datapackDir,
    'match_constants.json',
    getSha('match_constants.json')
  );

  const rawCareerProgression = readJsonChecked<Record<string, any>>(
    datapackDir,
    'career_progression.json',
    getSha('career_progression.json')
  );

  const roles: NormalizedTacticalRole[] = rawRoles.roles.map((r) => {
    const rawSix = r.modifiers.role_modifiers as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const presetRaw = String(r.modifiers.evaluation_preset_id);
    const evalPresetKey = presetRaw.startsWith('RoleWeightPreset_')
      ? presetRaw.slice('RoleWeightPreset_'.length).toLowerCase()
      : presetRaw.toLowerCase();

    return {
      id: r.id,
      roleIndex: r.role_index,
      position: r.position,
      roleName: r.role,
      focus: r.focus,
      inPossession: {
        line: mapPitchLine(r.in_possession.line),
        lineMoveRate: r.in_possession.line_move_rate,
        widthBand: mapWidthBand(r.in_possession.width_level),
        columnMoveRate: r.in_possession.column_move_rate,
        effectiveRoleId: r.in_possession.offensive_role_id,
        attackingWorkRateRange: r.in_possession.attacking_work_rate_range,
        offsetShifting: (r.in_possession.offset_shifting as Array<Record<string, any>>).map(
          (o) => ({
            normalizedPosition: o.normalized_position,
            widthBand: mapWidthBand(o.width_level),
            withCentreAndWidePositions: Boolean(o.with_centre_and_wide_positions),
          })
        ),
      },
      outOfPossession: {
        effectiveRoleId: r.out_of_possession.defensive_role_id,
        defensiveWorkRateRange: r.out_of_possession.defensive_work_rate_range,
      },
      supportZones: {
        primary: mapSupportZone(r.support_zones.primary),
        secondary: mapSupportZone(r.support_zones.secondary),
      },
      instructions: r.instructions,
      modifiers: {
        attackBias: rawSix[0],
        defenseBias: rawSix[1],
        progressionBias: rawSix[2],
        supportBias: rawSix[3],
        widthBias: rawSix[4],
        mobilityBias: rawSix[5],
        rawSix,
        evalPresetKey,
        evalCategory: r.modifiers.evaluation_preset_category,
        evalStatsWeights: r.modifiers.evaluation_stats_group_weight,
        evalRatingScale: r.modifiers.evaluation_stats_group_rating_scale,
        evalRatingOffset: r.modifiers.evaluation_stats_group_rating_offset,
      },
      curves: {
        longitudinalPositionX: mapCurve(r.curves.formation_normalized_position_x),
        lateralOffsetRateZ: mapCurve(r.curves.formation_offset_rate_z),
      },
    };
  });

  const rolesById = new Map<string, NormalizedTacticalRole>();
  for (const r of roles) {
    rolesById.set(normalizeRoleKey(r.id), r);
  }

  // Align formation slot axes: raw offset_y is longitudinal (X), raw offset_x is lateral (Z)
  const formations: NormalizedFormation[] = (
    rawFormations.default_formations as Array<Record<string, any>>
  ).map((f) => ({
    formationId: f.formation_id,
    name: f.name,
    defenders: f.defenders,
    midfielders: f.midfielders,
    attackers: f.attackers,
    offensiveRating: f.offensive_rating,
    slots: (f.slots as Array<Record<string, any>>).map(
      (s): NormalizedFormationSlot => ({
        slotIndex: s.slot_index,
        positionId: s.position_id,
        baseX: s.offset_y,
        baseZ: s.offset_x,
        tacticalRoleId: s.decoded_role.tactical_role_id,
      })
    ),
  }));

  const formationsByName = new Map<string, NormalizedFormation>();
  for (const f of formations) {
    if (!formationsByName.has(f.name)) {
      formationsByName.set(f.name, f);
    }
  }

  const mapModeCurves = (
    rawMode: Record<string, Record<string, RawCurve>>
  ): Record<string, Record<string, SimCurve>> => {
    const out: Record<string, Record<string, SimCurve>> = {};
    for (const [styleKey, lineMap] of Object.entries(rawMode)) {
      out[styleKey] = {};
      for (const [lineKey, curve] of Object.entries(lineMap)) {
        out[styleKey][lineKey.toLowerCase()] = mapCurve(curve);
      }
    }
    return out;
  };

  const trFam = rawFormations.positioning_model.tactical_role_familiarity;
  const familiarityParams: FamiliarityParameters = {
    ratioAttackingWorkRateForNovice: trFam.ratio_attacking_work_rate_for_novice,
    ratioDefensiveWorkRateForNovice: trFam.ratio_defensive_work_rate_for_novice,
    ratioAttackingWorkRateForIntermediate:
      trFam.ratio_attacking_work_rate_for_intermediate,
    ratioDefensiveWorkRateForIntermediate:
      trFam.ratio_defensive_work_rate_for_intermediate,
    supportSpeedModifierForUnfamiliar: trFam.support_speed_modifier_for_unfamiliar,
    supportSpeedModifierForNovice: trFam.support_speed_modifier_for_novice,
    supportSpeedModifierForIntermediate:
      trFam.support_speed_modifier_for_intermediate,
    supportSpeedModifierForAdvanced: trFam.support_speed_modifier_for_advanced,
    markSpeedModifierForUnfamiliar: trFam.mark_speed_modifier_for_unfamiliar,
    markSpeedModifierForNovice: trFam.mark_speed_modifier_for_novice,
    markSpeedModifierForIntermediate: trFam.mark_speed_modifier_for_intermediate,
    markSpeedModifierForAdvanced: trFam.mark_speed_modifier_for_advanced,
  };

  const positionBonuses: PositionBonusRow[] = (
    rawFormations.position_bonuses as Array<Record<string, number>>
  ).map((row) => ({
    tier: row.artificialkey,
    gk: row.gk,
    def: row.def,
    mid: row.mid,
    att: row.att,
  }));

  const playstylesBySlug = new Map<string, NormalizedPlayStyle>();
  for (const ps of rawPlaystyles.catalog) {
    playstylesBySlug.set(ps.slug, {
      id: ps.playstyle_id,
      slug: ps.slug,
      name: ps.name,
      category: ps.category,
      situationalTrigger: ps.situational_trigger,
      baseBonusPct: ps.modifiers.base_bonus_pct,
      plusBonusPct: ps.modifiers.plus_bonus_pct,
      attributeRequirements: ps.attribute_requirements,
    });
  }

  const gkPlaystyleCurves: Record<
    string,
    { base: Record<string, SimCurve>; plus: Record<string, SimCurve> }
  > = {};
  for (const [slug, tiers] of Object.entries(
    rawPlaystyles.goalkeeper_playstyle_curves
  )) {
    gkPlaystyleCurves[slug] = {
      base: Object.fromEntries(
        Object.entries(tiers.base).map(([k, v]) => [k, mapCurve(v)])
      ),
      plus: Object.fromEntries(
        Object.entries(tiers.plus).map(([k, v]) => [k, mapCurve(v)])
      ),
    };
  }

  const m11 = rawConstants.evaluation_multipliers.club_11v11_normal;
  const matchIntensityMatrix: MatchIntensityRow[] = (
    rawConstants.match_intensity_matrix as Array<Record<string, any>>
  ).map((row) => ({
    scoreDiff: row.score_diff,
    byMinute: {
      15: row.by_minute['15'],
      30: row.by_minute['30'],
      45: row.by_minute['45'],
      60: row.by_minute['60'],
      75: row.by_minute['75'],
      90: row.by_minute['90'],
      120: row.by_minute['120'],
    },
  }));

  const settingsByName = new Map<string, number>();
  for (const s of rawConstants.game_settings.all_settings as Array<Record<string, any>>) {
    settingsByName.set(String(s.setting_name), Number(s.current ?? s.normal));
  }
  const sliderFactor = (name: string): number => {
    const val = settingsByName.get(name) ?? 50;
    return 0.7 + (val / 50) * 0.3;
  };
  const matchSettings: MatchSettingsConfig = {
    gameSpeed: settingsByName.get('GameSpeed') ?? 1,
    halfLength: settingsByName.get('HalfLength') ?? 6,
    buildupSpeedFactor: sliderFactor('GcBuildupSpeedCpu'),
    runFrequencyFactor: sliderFactor('GcPosRunFrequencyCpu'),
    tackleAggressionFactor: sliderFactor('GcTackleAggressionCpu'),
    sprintSpeedFactor: sliderFactor('GcSprintSpeedCpu'),
    injuryFrequencyFactor: sliderFactor('GcInjuryFrequencyCpu'),
    quickSubsEnabled: (settingsByName.get('QuickSubs') ?? 1) > 0,
  };

  const relentlessTrait: RelentlessTraitConfig = {
    baseRecoveryBonus:
      rawPlaystyles.attribute_traits.relentless.base
        .short_term_fatigue_recovery_bonus,
    plusRecoveryBonus:
      rawPlaystyles.attribute_traits.relentless.plus
        .short_term_fatigue_recovery_bonus,
  };

  const archetypeToCurveId = new Map<number, number>();
  for (const row of rawCareerProgression.level_curves
    .archetype_to_curve as Array<Record<string, number>>) {
    archetypeToCurveId.set(row.archetype_id, row.curve_id);
  }

  const levelProgressByCurve = new Map<number, readonly LevelCurveStep[]>();
  for (const [cid, rows] of Object.entries(
    rawCareerProgression.level_curves.progress_by_curve as Record<
      string,
      Array<Record<string, number>>
    >
  )) {
    levelProgressByCurve.set(
      Number(cid),
      rows.map((r) => ({
        level: r.level,
        xpRequired: r.xp_required,
        apEarned: r.ap_earned,
        signaturePerkUnlockOrder: r.signature_perk_unlock_order,
      }))
    );
  }

  const upgradeCostsByCurve = new Map<
    number,
    readonly AttributeUpgradeCostStep[]
  >();
  for (const [cid, rows] of Object.entries(
    rawCareerProgression.attribute_upgrade_costs.costs_by_curve as Record<
      string,
      Array<Record<string, number>>
    >
  )) {
    upgradeCostsByCurve.set(
      Number(cid),
      rows.map((r) => ({
        attributeValue: r.attribute_value,
        cost: r.cost,
      }))
    );
  }

  const archetypeAttrCurveMap = new Map<string, number>();
  for (const row of rawCareerProgression.attribute_upgrade_costs
    .archetype_attribute_curve_map as Array<Record<string, number>>) {
    archetypeAttrCurveMap.set(
      `${row.archetype_id}:${row.attribute_id}`,
      row.curve_id
    );
  }

  const levelCaps: LevelCapEntry[] = (
    rawCareerProgression.attribute_upgrade_costs.level_caps as Array<
      Record<string, number>
    >
  ).map((r) => ({
    archetypeId: r.archetype_id,
    capTypeId: r.type_id,
    maxValue: r.max_value,
  }));

  const youthArchetypes: YouthArchetypeTemplate[] = (
    rawCareerProgression.youth_archetypes as Array<Record<string, any>>
  ).map((r) => {
    const ageCode = Number(r.age_code);
    const ageYears = Math.floor(ageCode / 10) + (ageCode % 10 >= 5 ? 0.5 : 0);
    return {
      posGroupId: Number(r.pos_group_id),
      ageCode,
      ageYears,
      potential: Number(r.potential),
      attributes: {
        ...(r.attributes as Record<string, number>),
        curve: Number(r.curve_id),
      },
    };
  });

  const regenArchetypes: RegenArchetypeTemplate[] = (
    rawCareerProgression.regen_archetypes as Array<Record<string, any>>
  ).map((r) => ({
    posGroupId: Number(r.pos_group_id),
    age: Number(r.age),
    overall: Number(r.overall),
    attributes: { ...(r.attributes as Record<string, number>) },
  }));

  const starRatingBoundaries: StarRatingBoundary[] = (
    rawCareerProgression.star_rating_boundaries as Array<Record<string, number>>
  ).map((r) => ({
    stars: r.stars,
    ovrMin: r.ovr_min,
    ovrMax: r.ovr_max,
  }));

  const careerProgression: CareerProgressionData = {
    archetypeToCurveId,
    levelProgressByCurve,
    upgradeCostsByCurve,
    archetypeAttrCurveMap,
    levelCaps,
    youthArchetypes,
    regenArchetypes,
    starRatingBoundaries,
  };

  return {
    datapackId: manifest.datapack_id,
    version: manifest.version,
    checksums: checksumMap,
    roles,
    rolesById,
    formations,
    formationsByName,
    linePositionsByLine: rawFormations.grid_norm_pos.line_pos_by_line,
    normPosOffsetCurves: {
      attacking: mapModeCurves(
        rawFormations.positioning_model.norm_pos_offset_curves.attacking
      ),
      defensive: mapModeCurves(
        rawFormations.positioning_model.norm_pos_offset_curves.defensive
      ),
    },
    familiarityParams,
    positionBonuses,
    playstylesBySlug,
    gkPlaystyleCurves,
    evalMultiplier11v11: {
      statsGroupWeight: m11.stats_group_weight,
      statsGroupRatingScale: m11.stats_group_rating_scale,
      statsGroupRatingOffset: m11.stats_group_rating_offset,
    },
    matchIntensityMatrix,
    matchSettings,
    relentlessTrait,
    careerProgression,
  };
}
