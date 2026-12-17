import {
  Club,
  Player,
  SavedTacticalScheme,
  TeamTactics,
  getPositionGroup,
} from './types';

function doesPlayerFitPosition(player: Player, pos: Player['primaryPosition']): boolean {
  return player.primaryPosition === pos || player.secondaryPositions.includes(pos);
}

function cloneTactics(t: TeamTactics): TeamTactics {
  return {
    ...t,
    slots: t.slots.map((s) => ({ ...s })),
    benchPlayerIds: [...t.benchPlayerIds],
  };
}

function buildTurnoverTactics(base: TeamTactics, squad: Player[]): TeamTactics {
  if (squad.length === 0) return cloneTactics(base);
  const starterIds = new Set(
    base.slots.map((s) => s.playerId).filter((id): id is string => Boolean(id))
  );

  // Prioritize fit non-starters (bench/reserves) first, then freshest starters for gaps
  const rotatedPool = [...squad].sort((a, b) => {
    const aIsStarter = starterIds.has(a.id) ? 1 : 0;
    const bIsStarter = starterIds.has(b.id) ? 1 : 0;
    if (aIsStarter !== bIsStarter) return aIsStarter - bIsStarter;
    const scoreA = a.baselineOvr * 0.75 + a.fitness * 0.25;
    const scoreB = b.baselineOvr * 0.75 + b.fitness * 0.25;
    return scoreB - scoreA;
  });

  const used = new Set<string>();
  const slots = base.slots.map((slot) => {
    const exactFit = rotatedPool.find(
      (p) => !used.has(p.id) && p.injuredWeeks === 0 && p.suspendedMatches === 0 && doesPlayerFitPosition(p, slot.positionLabel)
    );
    const groupFit =
      exactFit ??
      rotatedPool.find(
        (p) =>
          !used.has(p.id) &&
          p.injuredWeeks === 0 &&
          p.suspendedMatches === 0 &&
          getPositionGroup(p.primaryPosition) === getPositionGroup(slot.positionLabel)
      );
    const chosen =
      groupFit ??
      rotatedPool.find((p) => !used.has(p.id) && p.injuredWeeks === 0) ??
      rotatedPool.find((p) => !used.has(p.id)) ??
      null;
    if (chosen) used.add(chosen.id);
    return { ...slot, playerId: chosen ? chosen.id : null };
  });

  const benchPlayerIds = squad.filter((p) => !used.has(p.id)).map((p) => p.id);
  return {
    ...cloneTactics(base),
    slots,
    benchPlayerIds,
  };
}

export function sanitizeTacticsForSquad(tactics: TeamTactics, squad: Player[]): TeamTactics {
  const validIds = new Set(squad.map((p) => p.id));
  const seen = new Set<string>();
  const slots = tactics.slots.map((s) => {
    if (s.playerId && validIds.has(s.playerId) && !seen.has(s.playerId)) {
      seen.add(s.playerId);
      return { ...s };
    }
    return { ...s, playerId: null };
  });

  const bench: string[] = [];
  for (const id of tactics.benchPlayerIds) {
    if (validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      bench.push(id);
    }
  }
  for (const p of squad) {
    if (!seen.has(p.id)) {
      seen.add(p.id);
      bench.push(p.id);
    }
  }
  return {
    ...tactics,
    slots,
    benchPlayerIds: bench,
  };
}

export function createDefaultSavedSchemes(
  club: Club,
  squad: Player[]
): SavedTacticalScheme[] {
  const startersTactics = sanitizeTacticsForSquad(club.tactics, squad);
  const turnoverTactics = sanitizeTacticsForSquad(
    buildTurnoverTactics(startersTactics, squad),
    squad
  );
  return [
    {
      id: 'scheme-starters',
      name: 'Starters',
      isFixed: true,
      tactics: cloneTactics(startersTactics),
    },
    {
      id: 'scheme-turnover',
      name: 'Turnover',
      isFixed: true,
      tactics: turnoverTactics,
    },
    {
      id: 'scheme-3',
      name: 'Scheme 3',
      isFixed: false,
      tactics: cloneTactics(startersTactics),
    },
    {
      id: 'scheme-4',
      name: 'Scheme 4',
      isFixed: false,
      tactics: cloneTactics(startersTactics),
    },
    {
      id: 'scheme-5',
      name: 'Scheme 5',
      isFixed: false,
      tactics: cloneTactics(startersTactics),
    },
  ];
}

export function ensureClubSchemes(
  club: Club,
  squad: Player[]
): { schemes: SavedTacticalScheme[]; activeSchemeId: string } {
  const existing = club.savedSchemes;
  if (!existing || existing.length !== 5) {
    return {
      schemes: createDefaultSavedSchemes(club, squad),
      activeSchemeId: club.activeSchemeId ?? 'scheme-starters',
    };
  }
  const sanitized = existing.map((sc) => ({
    ...sc,
    tactics: sanitizeTacticsForSquad(sc.tactics, squad),
  }));
  const activeSchemeId = sanitized.some((s) => s.id === club.activeSchemeId)
    ? (club.activeSchemeId as string)
    : sanitized[0].id;
  return { schemes: sanitized, activeSchemeId };
}
