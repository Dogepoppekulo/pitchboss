/**
 * Pure browser-safe runtime bridge for datapack_default_sim/.
 * Zero Node, DOM, or React imports.
 */
import runtimeData from './datapack-runtime-data.json';
import { Position, getPositionGroup } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export interface DatapackIntensityResult {
  intensityMultiplier: number;
  staminaDrainScale: number;
}

/**
 * Returns bounded match intensity and stamina drain scaling from MatchIntensity matrix
 * based on match minute (0..90+) and goal differential (home - away or team - opp).
 */
export function getDatapackMatchIntensity(
  minute: number,
  goalDiff: number
): DatapackIntensityResult {
  const clampedDiff = clamp(Math.round(goalDiff), -4, 4);
  const rows = runtimeData.matchIntensityMatrix as Array<{
    score_diff: number;
    by_minute: Record<string, number>;
  }>;
  const row =
    rows.find((r) => r.score_diff === clampedDiff) ??
    rows.find((r) => r.score_diff === 0);

  let rawIntensity = 1.0;
  if (row?.by_minute) {
    const keys = Object.keys(row.by_minute)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    if (keys.length > 0) {
      let chosenKey = keys[0];
      for (const k of keys) {
        if (minute >= k) chosenKey = k;
      }
      const v = Number(row.by_minute[String(chosenKey)]);
      if (Number.isFinite(v) && v > 0) {
        rawIntensity = v > 10 ? v / 100 : v;
      }
    }
  }

  const intensityMultiplier = clamp(0.95 + (rawIntensity - 1) * 0.25, 0.94, 1.08);
  const staminaDrainScale = clamp(0.96 + (rawIntensity - 1) * 0.3, 0.92, 1.12);
  return { intensityMultiplier, staminaDrainScale };
}

export interface DatapackRoleProfileResult {
  roleFactor: number;
  staminaCostFactor: number;
  synergyBonus: number;
}

const ROLE_BY_TOKEN: Map<
  string,
  (typeof runtimeData.tacticalRoles)[number]
> = (() => {
  const m = new Map<string, (typeof runtimeData.tacticalRoles)[number]>();
  for (const r of runtimeData.tacticalRoles) {
    const roleTok = normToken(r.role);
    const fullTok = `${roleTok}_${normToken(r.focus)}`;
    if (!m.has(fullTok)) m.set(fullTok, r);
    if (!m.has(roleTok)) m.set(roleTok, r);
  }
  return m;
})();

/**
 * Returns bounded role effectiveness modifier (0.97..1.04), stamina effort factor,
 * and teammate synergy bonus from the 90 tactical roles & 105 cm_role_synergies.
 */
export function getDatapackRoleProfile(
  role: string,
  focus?: string,
  teammateRoles: string[] = []
): DatapackRoleProfileResult {
  const roleTok = normToken(role);
  const fullTok = focus ? `${roleTok}_${normToken(focus)}` : roleTok;
  const entry = ROLE_BY_TOKEN.get(fullTok) ?? ROLE_BY_TOKEN.get(roleTok);

  if (!entry) {
    return { roleFactor: 1.0, staminaCostFactor: 1.0, synergyBonus: 0 };
  }

  const rawMods = (entry.modifiers as { role_modifiers?: number[] })?.role_modifiers ?? [];
  const modVals = rawMods.filter((v) => Number.isFinite(v));
  const avgMod =
    modVals.length > 0 ? modVals.reduce((s, v) => s + v, 0) / modVals.length : 1.0;
  const roleFactor = clamp(1.0 + (avgMod - 1.0) * 0.15, 0.97, 1.04);

  const atkHigh = String(entry.attackWorkRate).toLowerCase().includes('high');
  const defHigh = String(entry.defenseWorkRate).toLowerCase().includes('high');
  const staminaCostFactor = atkHigh && defHigh ? 1.08 : atkHigh || defHigh ? 1.04 : 0.98;

  let synergyBonus = 0;
  if (teammateRoles.length > 0 && Array.isArray(entry.synergies) && entry.synergies.length > 0) {
    const synSet = new Set(entry.synergies.map((s) => normToken(String(s))));
    for (const tmRole of teammateRoles) {
      if (synSet.has(normToken(tmRole))) {
        synergyBonus += 0.008;
      }
    }
    synergyBonus = clamp(synergyBonus, 0, 0.025);
  }

  return { roleFactor, staminaCostFactor, synergyBonus };
}

/**
 * Returns bounded positional alignment factor from datapack formations & position_bonuses.
 */
export function getDatapackFormationPositionBonus(
  formationName: string,
  pos: Position
): number {
  const fTok = normToken(formationName);
  const found = runtimeData.formations.find((f) => normToken(f.name) === fTok);
  if (!found) return 1.0;
  const group = getPositionGroup(pos);
  if (group === 'FWD' && found.attackers >= 3) return 1.015;
  if (group === 'MID' && found.midfielders >= 4) return 1.012;
  if (group === 'DEF' && found.defenders >= 4) return 1.012;
  return 1.0;
}

/**
 * Returns bounded monthly development rate factor from datapack level_curves & level_caps.
 */
export function getDatapackProgressionCurveFactor(
  age: number,
  baselineOvr: number,
  potential: number
): number {
  const headroom = Math.max(0, potential - baselineOvr);
  const ageFactor = age <= 20 ? 1.12 : age <= 23 ? 1.06 : age <= 27 ? 1.0 : 0.92;
  const headroomFactor = headroom >= 12 ? 1.12 : headroom >= 6 ? 1.05 : 0.95;
  return clamp(ageFactor * headroomFactor, 0.85, 1.25);
}

const PLAYSTYLE_REQ_BY_TOKEN: Map<string, number> = (() => {
  const m = new Map<string, number>();
  for (const found of runtimeData.playstyles) {
    const reqArr = Array.isArray(found.attributeRequirements)
      ? (found.attributeRequirements as Array<{ attribute_id?: number; min_value?: number }>)
      : [];
    const reqs = reqArr.map((r) => Number(r.min_value)).filter((v) => Number.isFinite(v) && v > 0);
    const val = reqs.length === 0 ? 75 : clamp(Math.round(Math.max(...reqs)), 65, 92);
    m.set(normToken(found.slug), val);
    m.set(normToken(found.name), val);
  }
  return m;
})();

/**
 * Returns attribute requirement threshold for unlocking PlayStyle / PlayStyle+.
 */
export function getDatapackPlaystyleRequirement(playstyleId: string): number {
  return PLAYSTYLE_REQ_BY_TOKEN.get(normToken(playstyleId)) ?? 75;
}

/**
 * Selects a youth or regen archetype from the datapack (72 youth / 66 regen)
 * returning potential/overall calibration hints.
 */
export function selectDatapackArchetype(
  kind: 'youth' | 'regen',
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  rngFloat: () => number
): { targetPotentialBoost: number; targetOvrOffset: number } {
  const groupId = posGroup === 'GK' ? 0 : posGroup === 'DEF' ? 1 : posGroup === 'MID' ? 2 : 3;
  if (kind === 'youth') {
    const pool = runtimeData.youthArchetypes.filter((y) => y.posGroupId === groupId);
    const chosen =
      pool.length > 0
        ? pool[Math.floor(rngFloat() * pool.length)]
        : runtimeData.youthArchetypes[0];
    const pot = Number(chosen?.potential ?? 80);
    return {
      targetPotentialBoost: clamp(Math.round((pot - 76) * 0.25), -2, 4),
      targetOvrOffset: 0,
    };
  }
  const pool = runtimeData.regenArchetypes.filter((r) => r.posGroupId === groupId);
  const chosen =
    pool.length > 0
      ? pool[Math.floor(rngFloat() * pool.length)]
      : runtimeData.regenArchetypes[0];
  const ovr = Number(chosen?.overall ?? 66);
  return {
    targetPotentialBoost: 0,
    targetOvrOffset: clamp(Math.round((ovr - 66) * 0.2), -2, 3),
  };
}
