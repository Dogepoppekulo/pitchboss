import fs from 'node:fs';
import path from 'node:path';

const DP_DIR = 'E:\\fc26_estrazioni\\_normalized_json\\datapack_default_sim';
const OUT_FILE = path.resolve('src/core-domain/datapack-runtime-data.json');

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DP_DIR, `${name}.json`), 'utf8'));
}

function main() {
  const tacticalRolesRaw = readJson('tactical_roles');
  const formationsRaw = readJson('formations');
  const playstylesRaw = readJson('playstyles');
  const matchConstantsRaw = readJson('match_constants');
  const careerProgRaw = readJson('career_progression');

  // 1. 90 Tactical Roles + Synergies
  const tacticalRoles = (tacticalRolesRaw.roles ?? []).map((r) => ({
    id: r.id,
    position: r.position,
    role: r.role,
    focus: r.focus,
    attackWorkRate: r.in_possession?.attacking_work_rate_range ?? 'Medium',
    defenseWorkRate: r.out_of_possession?.defensive_work_rate_range ?? 'Medium',
    modifiers: r.modifiers ?? {},
    instructions: Array.isArray(r.instructions) ? r.instructions : [],
    synergies: Array.isArray(r.synergies)
      ? r.synergies.map((s) => s.partner_role_id ?? s.target_role ?? s).filter(Boolean).slice(0, 6)
      : [],
  }));

  // 2. 29 Formations + Position Bonuses
  const formations = (formationsRaw.default_formations ?? []).map((f) => ({
    id: f.formation_id,
    name: f.name,
    defenders: f.defenders,
    midfielders: f.midfielders,
    attackers: f.attackers,
    offensiveRating: f.offensive_rating,
  }));
  const positionBonuses = formationsRaw.position_bonuses ?? [];

  // 3. 36 PlayStyles + Attribute Requirements + 13 Archetypes
  const playstyles = (playstylesRaw.catalog ?? []).map((p) => ({
    id: p.playstyle_id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    attributeRequirements: p.attribute_requirements ?? {},
  }));
  const archetypes = (playstylesRaw.archetypes ?? []).map((a) => ({
    id: a.archetype_id,
    slug: a.slug,
    roleGroup: a.role_group,
    signaturePlaystyles: a.signature_playstyles ?? [],
  }));

  // 4. Match Constants: 9 MatchIntensity rows + key simulation settings
  const matchIntensityMatrix = matchConstantsRaw.match_intensity_matrix ?? [];
  const keySimSettings = matchConstantsRaw.game_settings?.key_simulation_settings ?? {};

  // 5. Career Progression: Star Rating Boundaries, Level Caps, Level Curve summary, 72 Youth & 66 Regen Archetypes
  const starRatingBoundaries = careerProgRaw.star_rating_boundaries ?? [];
  const levelCaps = careerProgRaw.attribute_upgrade_costs?.level_caps ?? [];
  const progressByCurve = careerProgRaw.level_curves?.progress_by_curve ?? {};
  const youthArchetypes = (careerProgRaw.youth_archetypes ?? []).map((y) => ({
    posGroupId: y.pos_group_id,
    ageCode: y.age_code,
    potential: y.potential,
    curveId: y.curve_id,
  }));
  const regenArchetypes = (careerProgRaw.regen_archetypes ?? []).map((r) => ({
    posGroupId: r.pos_group_id,
    age: r.age,
    overall: r.overall,
  }));

  const bundle = {
    schema: 'pitchboss_browser_datapack_v1',
    tacticalRoles,
    formations,
    positionBonuses,
    playstyles,
    archetypes,
    matchIntensityMatrix,
    keySimSettings,
    starRatingBoundaries,
    levelCaps,
    progressByCurve,
    youthArchetypes,
    regenArchetypes,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(bundle), 'utf8');
  const sizeKb = (fs.statSync(OUT_FILE).size / 1024).toFixed(1);
  console.log(
    `Wrote ${OUT_FILE} (${sizeKb} KB): ${tacticalRoles.length} roles, ${formations.length} formations, ${playstyles.length} playstyles, ${matchIntensityMatrix.length} intensity rows, ${youthArchetypes.length} youth + ${regenArchetypes.length} regen archetypes.`
  );
}

main();
