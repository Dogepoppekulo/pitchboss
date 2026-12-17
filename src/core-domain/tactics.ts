import {
  Club,
  Player,
  PlayerEffort,
  PlayerRole,
  Position,
  PositionGroup,
  TacticalSlot,
  TeamTactics,
  getPositionGroup,
} from './types';

export const ROLE_OPTIONS_BY_GROUP: Record<PositionGroup, PlayerRole[]> = {
  GK: ['Goalkeeper', 'Sweeper Keeper'],
  DEF: [
    'Defender',
    'Ball-Playing Defender',
    'Stopper',
    'Fullback',
    'Falseback',
    'Wingback',
    'Attacking Wingback',
  ],
  MID: [
    'Holding',
    'Deep-Lying Playmaker',
    'Box-to-Box',
    'Box Crasher',
    'Playmaker',
    'Shadow Striker',
    'Half-Winger',
  ],
  FWD: ['Winger', 'Inside Forward', 'Wide Playmaker', 'Advanced Forward', 'Poacher', 'False 9', 'Target Forward'],
};

export type FormationBackGroup = '4-Back' | '3-Back' | '5-Back';

export interface FormationPreset {
  name: string;
  group: FormationBackGroup;
  slots: Omit<TacticalSlot, 'playerId'>[];
}

export const FORMATION_PRESETS: FormationPreset[] = [
  // ── 4-Back (15) ─────────────────────────────────────────────
  {
    name: '4-3-3 Holding',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Falseback', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 43, y: 50, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 6, x: 54, y: 31, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 54, y: 69, positionLabel: 'CM', role: 'Box Crasher', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 8, x: 76, y: 18, positionLabel: 'LW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 76, y: 82, positionLabel: 'RW', role: 'Winger', focus: 'Support', effort: 'Offensive' },
    ],
  },
  {
    name: '4-3-3 Attack',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 5, x: 48, y: 35, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 6, x: 48, y: 65, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 64, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 76, y: 18, positionLabel: 'LW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 84, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 76, y: 82, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-3-3 Defend',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 23, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 23, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 41, y: 35, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 41, y: 65, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 7, x: 56, y: 50, positionLabel: 'CM', role: 'Playmaker', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 8, x: 74, y: 18, positionLabel: 'LW', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 9, x: 83, y: 50, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 74, y: 82, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-3-3 Flat',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 50, y: 29, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 6, x: 48, y: 50, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 7, x: 50, y: 71, positionLabel: 'CM', role: 'Half-Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 8, x: 75, y: 18, positionLabel: 'LW', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 75, y: 82, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-3-3 False 9',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 15, positionLabel: 'LB', role: 'Falseback', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 85, positionLabel: 'RB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 5, x: 42, y: 50, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 6, x: 55, y: 31, positionLabel: 'CM', role: 'Playmaker', focus: 'Roam', effort: 'Balanced' },
      { slotIndex: 7, x: 55, y: 69, positionLabel: 'CM', role: 'Box Crasher', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 8, x: 76, y: 20, positionLabel: 'LW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 73, y: 50, positionLabel: 'CAM', role: 'Shadow Striker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 10, x: 76, y: 80, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-2-3-1 Wide',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 23, y: 15, positionLabel: 'LB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 23, y: 85, positionLabel: 'RB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 5, x: 41, y: 36, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 41, y: 64, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 7, x: 63, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 68, y: 17, positionLabel: 'LM', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 68, y: 83, positionLabel: 'RM', role: 'Wide Playmaker', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 10, x: 84, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-2-3-1 Narrow',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 14, positionLabel: 'LB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 86, positionLabel: 'RB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 5, x: 41, y: 37, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 6, x: 41, y: 63, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 7, x: 63, y: 28, positionLabel: 'CAM', role: 'Half-Winger', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 64, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 63, y: 72, positionLabel: 'CAM', role: 'Shadow Striker', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 84, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-4-2 Flat',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 52, y: 16, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 6, x: 48, y: 39, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 48, y: 61, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 8, x: 52, y: 84, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 9, x: 81, y: 38, positionLabel: 'ST', role: 'Target Forward', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 10, x: 83, y: 62, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-4-2 Holding',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 23, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 23, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 54, y: 16, positionLabel: 'LM', role: 'Wide Playmaker', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 6, x: 41, y: 38, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 7, x: 41, y: 62, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 8, x: 54, y: 84, positionLabel: 'RM', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 81, y: 38, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 79, y: 62, positionLabel: 'ST', role: 'False 9', focus: 'Support', effort: 'Balanced' },
    ],
  },
  {
    name: '4-4-1-1 Midfield',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 52, y: 16, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 6, x: 47, y: 39, positionLabel: 'CM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 7, x: 47, y: 61, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 8, x: 52, y: 84, positionLabel: 'RM', role: 'Wide Playmaker', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 9, x: 69, y: 50, positionLabel: 'CAM', role: 'Shadow Striker', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 84, y: 50, positionLabel: 'ST', role: 'Target Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-1-2-1-2 Narrow',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 15, positionLabel: 'LB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 85, positionLabel: 'RB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 5, x: 39, y: 50, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 53, y: 30, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 53, y: 70, positionLabel: 'CM', role: 'Half-Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 8, x: 67, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 37, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 82, y: 63, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-1-2-1-2 Wide',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 23, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 23, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 39, y: 50, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 6, x: 55, y: 16, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 7, x: 55, y: 84, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 8, x: 67, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 37, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 82, y: 63, positionLabel: 'ST', role: 'Target Forward', focus: 'Support', effort: 'Offensive' },
    ],
  },
  {
    name: '4-2-2-2',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 15, positionLabel: 'LB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 85, positionLabel: 'RB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 42, y: 37, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 42, y: 63, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 7, x: 64, y: 25, positionLabel: 'CAM', role: 'Half-Winger', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 64, y: 75, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 37, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 83, y: 63, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-1-4-1',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 24, y: 16, positionLabel: 'LB', role: 'Falseback', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 2, x: 22, y: 38, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 62, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 24, y: 84, positionLabel: 'RB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 39, y: 50, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 59, y: 16, positionLabel: 'LM', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 7, x: 55, y: 38, positionLabel: 'CM', role: 'Playmaker', focus: 'Roam', effort: 'Balanced' },
      { slotIndex: 8, x: 55, y: 62, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 9, x: 59, y: 84, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 10, x: 84, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '4-2-4',
    group: '4-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 23, y: 16, positionLabel: 'LB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 21, y: 38, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 21, y: 62, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 23, y: 84, positionLabel: 'RB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 47, y: 37, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 6, x: 47, y: 63, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 75, y: 16, positionLabel: 'LW', role: 'Winger', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 8, x: 83, y: 38, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 62, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 75, y: 84, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },

  // ── 3-Back (5) ──────────────────────────────────────────────
  {
    name: '3-5-2',
    group: '3-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 22, y: 27, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 73, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 4, x: 47, y: 12, positionLabel: 'LM', role: 'Wingback', focus: 'Balanced', effort: 'Offensive' },
      { slotIndex: 5, x: 41, y: 50, positionLabel: 'CDM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 6, x: 55, y: 35, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 55, y: 65, positionLabel: 'CM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 47, y: 88, positionLabel: 'RM', role: 'Wingback', focus: 'Balanced', effort: 'Offensive' },
      { slotIndex: 9, x: 81, y: 38, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 80, y: 62, positionLabel: 'ST', role: 'False 9', focus: 'Support', effort: 'Balanced' },
    ],
  },
  {
    name: '3-4-2-1',
    group: '3-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 22, y: 26, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 50, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 74, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 46, y: 13, positionLabel: 'LM', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 44, y: 39, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 6, x: 44, y: 61, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 46, y: 87, positionLabel: 'RM', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 8, x: 67, y: 34, positionLabel: 'CAM', role: 'Shadow Striker', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 67, y: 66, positionLabel: 'CAM', role: 'Half-Winger', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 10, x: 84, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '3-4-1-2',
    group: '3-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 22, y: 26, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 74, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 48, y: 13, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 5, x: 44, y: 38, positionLabel: 'CM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 44, y: 62, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 48, y: 87, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 8, x: 66, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 37, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 82, y: 63, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '3-4-3 Flat',
    group: '3-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 22, y: 26, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 74, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 48, y: 13, positionLabel: 'LM', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 5, x: 46, y: 39, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Balanced' },
      { slotIndex: 6, x: 46, y: 61, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 48, y: 87, positionLabel: 'RM', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 8, x: 74, y: 18, positionLabel: 'LW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 74, y: 82, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '3-1-4-2',
    group: '3-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Sweeper Keeper', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 1, x: 22, y: 27, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 50, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 3, x: 22, y: 73, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 38, y: 50, positionLabel: 'CDM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 52, y: 13, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 6, x: 54, y: 36, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 54, y: 64, positionLabel: 'CM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 8, x: 52, y: 87, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 9, x: 82, y: 37, positionLabel: 'ST', role: 'Target Forward', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 10, x: 83, y: 63, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },

  // ── 5-Back (4) ──────────────────────────────────────────────
  {
    name: '5-3-2',
    group: '5-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 28, y: 13, positionLabel: 'LWB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 20, y: 32, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 18, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 20, y: 68, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 28, y: 87, positionLabel: 'RWB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 6, x: 46, y: 33, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 7, x: 45, y: 50, positionLabel: 'CM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 8, x: 46, y: 67, positionLabel: 'CM', role: 'Box Crasher', focus: 'Attack', effort: 'Balanced' },
      { slotIndex: 9, x: 80, y: 37, positionLabel: 'ST', role: 'Target Forward', focus: 'Support', effort: 'Offensive' },
      { slotIndex: 10, x: 82, y: 63, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '5-2-3',
    group: '5-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 28, y: 13, positionLabel: 'LWB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 2, x: 20, y: 32, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 18, y: 50, positionLabel: 'CB', role: 'Ball-Playing Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 20, y: 68, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 28, y: 87, positionLabel: 'RWB', role: 'Attacking Wingback', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 6, x: 46, y: 38, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 7, x: 46, y: 62, positionLabel: 'CM', role: 'Deep-Lying Playmaker', focus: 'Build-Up', effort: 'Defensive' },
      { slotIndex: 8, x: 74, y: 18, positionLabel: 'LW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 9, x: 83, y: 50, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 74, y: 82, positionLabel: 'RW', role: 'Inside Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '5-2-1-2',
    group: '5-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 28, y: 13, positionLabel: 'LWB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 2, x: 20, y: 32, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 18, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 20, y: 68, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 28, y: 87, positionLabel: 'RWB', role: 'Wingback', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 6, x: 45, y: 38, positionLabel: 'CM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 7, x: 45, y: 62, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 8, x: 64, y: 50, positionLabel: 'CAM', role: 'Playmaker', focus: 'Roam', effort: 'Offensive' },
      { slotIndex: 9, x: 82, y: 37, positionLabel: 'ST', role: 'Advanced Forward', focus: 'Attack', effort: 'Offensive' },
      { slotIndex: 10, x: 82, y: 63, positionLabel: 'ST', role: 'Poacher', focus: 'Attack', effort: 'Offensive' },
    ],
  },
  {
    name: '5-4-1',
    group: '5-Back',
    slots: [
      { slotIndex: 0, x: 7, y: 50, positionLabel: 'GK', role: 'Goalkeeper', focus: 'Defend', effort: 'Balanced' },
      { slotIndex: 1, x: 27, y: 13, positionLabel: 'LWB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 2, x: 20, y: 32, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 3, x: 18, y: 50, positionLabel: 'CB', role: 'Stopper', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 4, x: 20, y: 68, positionLabel: 'CB', role: 'Defender', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 5, x: 27, y: 87, positionLabel: 'RWB', role: 'Fullback', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 6, x: 52, y: 16, positionLabel: 'LM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 7, x: 47, y: 39, positionLabel: 'CM', role: 'Holding', focus: 'Defend', effort: 'Defensive' },
      { slotIndex: 8, x: 47, y: 61, positionLabel: 'CM', role: 'Box-to-Box', focus: 'Balanced', effort: 'Balanced' },
      { slotIndex: 9, x: 52, y: 84, positionLabel: 'RM', role: 'Winger', focus: 'Support', effort: 'Balanced' },
      { slotIndex: 10, x: 82, y: 50, positionLabel: 'ST', role: 'Target Forward', focus: 'Attack', effort: 'Offensive' },
    ],
  },
];

const LEGACY_FORMATION_ALIASES: Record<string, string> = {
  '4-4-2 Classic': '4-4-2 Flat',
  '3-5-2 Wingbacks': '3-5-2',
  '3-4-2-1 Press': '3-4-2-1',
  '4-1-2-1-2 Diamond': '4-1-2-1-2 Narrow',
  '5-3-2 Counter': '5-3-2',
  '4-3-3': '4-3-3 Holding',
  '4-2-3-1': '4-2-3-1 Wide',
  '4-4-2': '4-4-2 Flat',
};

export function findFormationPreset(formationName?: string): FormationPreset {
  if (!formationName) return FORMATION_PRESETS[0];
  const resolved = LEGACY_FORMATION_ALIASES[formationName] ?? formationName;
  return (
    FORMATION_PRESETS.find((p) => p.name.toLowerCase() === resolved.toLowerCase()) ??
    FORMATION_PRESETS[0]
  );
}

export function getRecommendedEffortForSlot(slot: Pick<TacticalSlot, 'positionLabel' | 'role'>): PlayerEffort {
  if (slot.positionLabel === 'GK') return 'Balanced';
  if (slot.positionLabel === 'CB' || slot.role === 'Holding' || slot.role === 'Stopper' || slot.role === 'Defender') {
    return 'Defensive';
  }
  if (
    getPositionGroup(slot.positionLabel) === 'FWD' ||
    slot.role === 'Box Crasher' ||
    slot.role === 'Shadow Striker' ||
    slot.role === 'Attacking Wingback' ||
    slot.role === 'Playmaker'
  ) {
    return 'Offensive';
  }
  return 'Balanced';
}

export function getRecommendedRoleForPlayer(player: Player | null, positionLabel: Position): PlayerRole {
  const options = ROLE_OPTIONS_BY_GROUP[getPositionGroup(positionLabel)];
  if (!player) return options[0];
  const best = player.preferredRoles.find((r) => options.includes(r.role));
  return best?.role ?? options[0];
}

export function isNaturalPosition(player: Player, pos: Position): boolean {
  return player.primaryPosition === pos || player.secondaryPositions.includes(pos);
}

/**
 * Computes effective OVR in a tactical slot.
 * Invariant: Primary + up to 6 natural secondary positions suffer ZERO OVR penalty.
 * Custom (x, y) coordinates on the tactical board suffer ZERO OVR penalty.
 */
export function getEffectivePlayerOvrInSlot(
  player: Player,
  slot: Pick<TacticalSlot, 'positionLabel' | 'role'>
): {
  effectiveOvr: number;
  positionPenalty: number;
  roleBonus: number;
  isNatural: boolean;
} {
  const baseWithDynamic = player.baselineOvr + player.dynamicOvrMod;
  const natural = isNaturalPosition(player, slot.positionLabel);

  let positionPenalty = 0;
  if (!natural) {
    const playerGroup = getPositionGroup(player.primaryPosition);
    const slotGroup = getPositionGroup(slot.positionLabel);
    if (playerGroup === 'GK' || slotGroup === 'GK') {
      positionPenalty = 14;
    } else if (playerGroup === slotGroup) {
      positionPenalty = 1;
    } else if (
      (playerGroup === 'DEF' && slotGroup === 'FWD') ||
      (playerGroup === 'FWD' && slotGroup === 'DEF')
    ) {
      positionPenalty = 6;
    } else {
      positionPenalty = 3;
    }
  }

  const roleEntry = player.preferredRoles.find((r) => r.role === slot.role);
  const roleBonus = roleEntry?.affinity === 'Role++' ? 2 : roleEntry?.affinity === 'Role+' ? 1 : 0;

  return {
    effectiveOvr: Math.max(40, Math.min(99, baseWithDynamic - positionPenalty + roleBonus)),
    positionPenalty,
    roleBonus,
    isNatural: natural,
  };
}

export function derivePositionLabelFromCoords(x: number, y: number, current: Position): Position {
  if (current === 'GK' && x < 16) return 'GK';
  if (x < 15) return 'GK';
  if (x < 34) {
    if (y < 24) return 'LB';
    if (y > 76) return 'RB';
    return 'CB';
  }
  if (x < 48) {
    if (y < 22) return 'LWB';
    if (y > 78) return 'RWB';
    return 'CDM';
  }
  if (x < 63) {
    if (y < 22) return 'LM';
    if (y > 78) return 'RM';
    return 'CM';
  }
  if (x < 76) {
    if (y < 24) return 'LW';
    if (y > 76) return 'RW';
    return 'CAM';
  }
  if (y < 24) return 'LW';
  if (y > 76) return 'RW';
  return 'ST';
}

export function evaluateTeamStrengths(
  club: Club,
  playersMap: Record<string, Player>
): {
  attack: number;
  midfield: number;
  defense: number;
  goalkeeper: number;
  overall: number;
} {
  const slots = club.tactics.slots;
  const groups: Record<PositionGroup, number[]> = { GK: [], DEF: [], MID: [], FWD: [] };

  for (const slot of slots) {
    if (!slot.playerId) continue;
    const player = playersMap[slot.playerId];
    if (!player) continue;
    const { effectiveOvr } = getEffectivePlayerOvrInSlot(player, slot);
    const fitnessScale = 0.78 + (player.fitness / 100) * 0.22;
    const adjusted = effectiveOvr * fitnessScale;
    groups[getPositionGroup(slot.positionLabel)].push(adjusted);
  }

  const avg = (arr: number[], fallback: number) =>
    arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : fallback;

  const goalkeeper = avg(groups.GK, 65);
  const defense = avg(groups.DEF, 65);
  const midfield = avg(groups.MID, 65);
  const attack = avg(groups.FWD, 65);
  const overall = Math.round(goalkeeper * 0.14 + defense * 0.28 + midfield * 0.3 + attack * 0.28);

  return { attack, midfield, defense, goalkeeper, overall };
}

/** Score a candidate player for a tactical slot, strongly favoring natural positional fits. */
function computeLineupSlotWeight(candidate: Player, slot: TacticalSlot): number {
  const evalSlot = getEffectivePlayerOvrInSlot(candidate, slot);
  const loanRatio =
    candidate.loanAvailableMinutes && candidate.loanAvailableMinutes > 0
      ? ((candidate.loanMinutesPlayed ?? 0) / candidate.loanAvailableMinutes) * 100
      : 100;
  const loanDutyBonus =
    candidate.onLoanFromClubId &&
    candidate.loanMinMinutesPct &&
    loanRatio < candidate.loanMinMinutesPct + 8
      ? 2.8
      : 0;
  const acwrPenalty =
    candidate.workload?.acwrZone === 'DANGER_ZONE' && candidate.fitness < 82 ? -2.2 : 0;

  let posAffinityScore: number;
  if (slot.positionLabel === 'GK') {
    posAffinityScore = candidate.primaryPosition === 'GK' ? 45 : -80;
  } else if (candidate.primaryPosition === 'GK') {
    posAffinityScore = -80;
  } else if (candidate.primaryPosition === slot.positionLabel) {
    posAffinityScore = 28;
  } else if (candidate.secondaryPositions.includes(slot.positionLabel)) {
    posAffinityScore = 22;
  } else {
    const playerGroup = getPositionGroup(candidate.primaryPosition);
    const slotGroup = getPositionGroup(slot.positionLabel);
    if (playerGroup === slotGroup) {
      posAffinityScore = 8;
    } else if (
      (playerGroup === 'DEF' && slotGroup === 'FWD') ||
      (playerGroup === 'FWD' && slotGroup === 'DEF')
    ) {
      posAffinityScore = -28;
    } else {
      posAffinityScore = -14;
    }
  }

  return (
    evalSlot.effectiveOvr +
    (candidate.fitness - 80) * 0.15 +
    loanDutyBonus +
    acwrPenalty +
    posAffinityScore
  );
}

/** Global maximum-weight bipartite matching (Hungarian / Kuhn-Munkres) for rows <= cols. */
function solveMaxWeightAssignment(weights: number[][]): number[] {
  const n = weights.length;
  const m = n > 0 ? weights[0].length : 0;
  if (n === 0 || m === 0) return new Array<number>(n).fill(-1);

  let maxW = -Infinity;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (weights[i][j] > maxW) maxW = weights[i][j];
    }
  }

  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(Infinity);
    const usedCol = new Array<boolean>(m + 1).fill(false);
    do {
      usedCol[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (!usedCol[j]) {
          const cur = maxW - weights[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }
      for (let j = 0; j <= m; j++) {
        if (usedCol[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const rowToCol = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) {
    if (p[j] !== 0) {
      rowToCol[p[j] - 1] = j - 1;
    }
  }
  return rowToCol;
}

export function autoPickBestLineup(
  clubPlayers: Player[],
  currentTactics: TeamTactics
): TeamTactics {
  const available = clubPlayers
    .filter((p) => p.injuredWeeks === 0 && p.suspendedMatches === 0)
    .sort((a, b) => b.baselineOvr + b.dynamicOvrMod - (a.baselineOvr + a.dynamicOvrMod));

  const used = new Set<string>();
  let nextSlots: TacticalSlot[];

  if (available.length === 0) {
    nextSlots = currentTactics.slots.map((slot) => ({ ...slot, playerId: null }));
  } else {
    const colCount = Math.max(currentTactics.slots.length, available.length);
    const weights = currentTactics.slots.map((slot) => {
      const row = new Array<number>(colCount).fill(-500);
      for (let j = 0; j < available.length; j++) {
        row[j] = computeLineupSlotWeight(available[j], slot);
      }
      return row;
    });

    const assignedCols = solveMaxWeightAssignment(weights);
    nextSlots = currentTactics.slots.map((slot, idx) => {
      const col = assignedCols[idx];
      if (col >= 0 && col < available.length) {
        const chosen = available[col];
        used.add(chosen.id);
        return { ...slot, playerId: chosen.id };
      }
      return { ...slot, playerId: null };
    });
  }

  // Preserve manual bench ordering if valid, then append remaining fit/unassigned players
  const remaining = clubPlayers.filter((p) => !used.has(p.id));
  const existingOrdered = currentTactics.benchPlayerIds.filter((id) =>
    remaining.some((p) => p.id === id)
  );
  const newlyAdded = remaining
    .filter((p) => !existingOrdered.includes(p.id))
    .sort((a, b) => b.baselineOvr - a.baselineOvr)
    .map((p) => p.id);

  return {
    ...currentTactics,
    slots: nextSlots,
    benchPlayerIds: [...existingOrdered, ...newlyAdded],
  };
}
