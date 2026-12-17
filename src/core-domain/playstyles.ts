import { PlayStyleCategory, PlayStyleId, PlayerPlayStyle } from './types';

export interface PlayStyleDefinition {
  id: PlayStyleId;
  name: string;
  category: PlayStyleCategory;
  description: string;
  baseBonusPct: number;
  plusBonusPct: number;
}

/**
 * Full 36 PlayStyles catalog modeled after EA FC 27's 6 categories:
 * 8 Scoring, 6 Passing, 5 Ball Control, 6 Defending, 5 Physical, 6 Goalkeeper.
 * Calibrated so Base gives +6% and Plus gives +10% on relevant simulation checks,
 * preserving raw attributes as the primary determinant.
 */
export const PLAYSTYLES_CATALOG: Record<PlayStyleId, PlayStyleDefinition> = {
  // 8 Scoring
  'finesse-shot': {
    id: 'finesse-shot',
    name: 'Finesse Shot',
    category: 'Scoring',
    description: 'Improves curled shot placement accuracy from inside and edge of the box.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'chip-shot': {
    id: 'chip-shot',
    name: 'Chip Shot',
    category: 'Scoring',
    description: 'Boosts lobbed finishes when the goalkeeper rushes off the line.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'power-shot': {
    id: 'power-shot',
    name: 'Power Shot',
    category: 'Scoring',
    description: 'Increases long-range shot velocity and conversion against set defenses.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'dead-ball': {
    id: 'dead-ball',
    name: 'Dead Ball',
    category: 'Scoring',
    description: 'Enhances free-kick and corner delivery accuracy.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'power-header': {
    id: 'power-header',
    name: 'Power Header',
    category: 'Scoring',
    description: 'Improves headed goal threat from crosses and set pieces.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  acrobatic: {
    id: 'acrobatic',
    name: 'Acrobatic',
    category: 'Scoring',
    description: 'Increases conversion on volleys and improvised finishes.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  trivela: {
    id: 'trivela',
    name: 'Trivela',
    category: 'Scoring',
    description: 'Enables accurate outside-of-the-boot shots and passes from tight angles.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'low-driven': {
    id: 'low-driven',
    name: 'Low Driven',
    category: 'Scoring',
    description: 'Boosts clinical low-corner finishes in 1v1 box situations.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },

  // 6 Passing
  'incisive-pass': {
    id: 'incisive-pass',
    name: 'Incisive Pass',
    category: 'Passing',
    description: 'Increases through-ball line-breaking probability and assist quality.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'pinged-pass': {
    id: 'pinged-pass',
    name: 'Pinged Pass',
    category: 'Passing',
    description: 'Speeds up vertical ground progression into forwards.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'long-ball-pass': {
    id: 'long-ball-pass',
    name: 'Long Ball Pass',
    category: 'Passing',
    description: 'Improves diagonal switches and direct balls over a high line.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'tiki-taka': {
    id: 'tiki-taka',
    name: 'Tiki-Taka',
    category: 'Passing',
    description: 'Boosts first-time short passing retention under midfield pressure.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'whipped-pass': {
    id: 'whipped-pass',
    name: 'Whipped Pass',
    category: 'Passing',
    description: 'Raises dangerous cross accuracy into the penalty area.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'inventive-pass': {
    id: 'inventive-pass',
    name: 'Inventive Pass',
    category: 'Passing',
    description: 'Unlocks disguised final-third passes against compact low blocks.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },

  // 5 Ball Control
  'first-touch': {
    id: 'first-touch',
    name: 'First Touch',
    category: 'Ball Control',
    description: 'Reduces heavy touches on long receptions and wet pitches.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  flair: {
    id: 'flair',
    name: 'Flair',
    category: 'Ball Control',
    description: 'Increases unpredictable 1v1 unlocks in congested zones.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'press-proven': {
    id: 'press-proven',
    name: 'Press Proven',
    category: 'Ball Control',
    description: 'Maintains possession and passing accuracy against Gegenpress.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  rapid: {
    id: 'rapid',
    name: 'Rapid',
    category: 'Ball Control',
    description: 'Boosts ball-carrying speed on counter-attacks.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  technical: {
    id: 'technical',
    name: 'Technical',
    category: 'Ball Control',
    description: 'Improves tight-space dribbling and half-turn separation.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },

  // 6 Defending
  jockey: {
    id: 'jockey',
    name: 'Jockey',
    category: 'Defending',
    description: 'Improves 1v1 containment against wingers and inside forwards.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  block: {
    id: 'block',
    name: 'Block',
    category: 'Defending',
    description: 'Increases shot-blocking reach inside the penalty area.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  intercept: {
    id: 'intercept',
    name: 'Intercept',
    category: 'Defending',
    description: 'Raises passing-lane interception rate against through balls.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  anticipate: {
    id: 'anticipate',
    name: 'Anticipate',
    category: 'Defending',
    description: 'Boosts clean standing-tackle win rate with fewer fouls.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'slide-tackle': {
    id: 'slide-tackle',
    name: 'Slide Tackle',
    category: 'Defending',
    description: 'Improves last-ditch recovery tackles in transition.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'aerial-fortress': {
    id: 'aerial-fortress',
    name: 'Aerial Fortress',
    category: 'Defending',
    description: 'Strengthens defensive clearances on crosses and corners.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },

  // 5 Physical
  'quick-step': {
    id: 'quick-step',
    name: 'Quick Step',
    category: 'Physical',
    description: 'Accelerates burst separation in the first 10 yards.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    category: 'Physical',
    description: 'Reduces match stamina decay and helps pressing late in games.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  bruiser: {
    id: 'bruiser',
    name: 'Bruiser',
    category: 'Physical',
    description: 'Increases physical shoulder-duel win rate.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'aerial-threat': {
    id: 'aerial-threat',
    name: 'Aerial Threat',
    category: 'Physical',
    description: 'Boosts offensive leap and knockdowns in aerial duels.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'long-throw': {
    id: 'long-throw',
    name: 'Long Throw',
    category: 'Physical',
    description: 'Turns attacking third throw-ins into mini set-piece threats.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },

  // 6 Goalkeeper
  'far-throw': {
    id: 'far-throw',
    name: 'Far Throw',
    category: 'Goalkeeper',
    description: 'Launches rapid counter-attacking goalkeeper distribution.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  footwork: {
    id: 'footwork',
    name: 'Footwork',
    category: 'Goalkeeper',
    description: 'Boosts close-range low-shot saves with the feet.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'cross-claimer': {
    id: 'cross-claimer',
    name: 'Cross Claimer',
    category: 'Goalkeeper',
    description: 'Improves high-ball claims from corners and whipped crosses.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'rush-out': {
    id: 'rush-out',
    name: 'Rush Out',
    category: 'Goalkeeper',
    description: 'Strengthens 1v1 sweeping and breakaway denial.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  'far-reach': {
    id: 'far-reach',
    name: 'Far Reach',
    category: 'Goalkeeper',
    description: 'Boosts diving saves against finesse and long-range shots.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
  deflector: {
    id: 'deflector',
    name: 'Deflector',
    category: 'Goalkeeper',
    description: 'Pushes parried shots safely away from rebound zones.',
    baseBonusPct: 6,
    plusBonusPct: 10,
  },
};

export const ALL_PLAYSTYLE_IDS = Object.keys(PLAYSTYLES_CATALOG) as PlayStyleId[];

export function getPlayStyleMultiplier(
  playStyles: { id: PlayStyleId; level: 'Base' | 'Plus' }[],
  matchingIds: PlayStyleId[]
): { multiplier: number; triggeredId?: PlayStyleId } {
  let bestBonus = 0;
  let triggeredId: PlayStyleId | undefined;
  for (const ps of playStyles) {
    if (matchingIds.includes(ps.id)) {
      const def = PLAYSTYLES_CATALOG[ps.id];
      const bonus = ps.level === 'Plus' ? def.plusBonusPct / 100 : def.baseBonusPct / 100;
      if (bonus > bestBonus) {
        bestBonus = bonus;
        triggeredId = ps.id;
      }
    }
  }
  return { multiplier: 1 + bestBonus, triggeredId };
}

/**
 * Unlocks PlayStyle+ upgrades dynamically on existing Base PlayStyles:
 * - 1st PlayStyle+ allowed when baselineOvr >= 80
 * - 2nd PlayStyle+ allowed when baselineOvr >= 85
 */
export function maybeUnlockPlayStylePlus(
  playStyles: PlayerPlayStyle[],
  baselineOvr: number
): PlayerPlayStyle[] {
  if (baselineOvr < 80 || playStyles.length === 0) return playStyles;
  const allowedPlusCount = baselineOvr >= 85 ? 2 : 1;
  let currentPlusCount = playStyles.filter((ps) => ps.level === 'Plus').length;
  if (currentPlusCount >= allowedPlusCount) return playStyles;
  return playStyles.map((ps) => {
    if (ps.level === 'Base' && currentPlusCount < allowedPlusCount) {
      currentPlusCount += 1;
      return { ...ps, level: 'Plus' as const };
    }
    return ps;
  });
}
