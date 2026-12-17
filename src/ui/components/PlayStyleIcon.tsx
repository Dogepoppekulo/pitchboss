import React from 'react';
import {
  ArrowDownRight,
  ArrowUp,
  BatteryCharging,
  BicepsFlexed,
  Castle,
  Compass,
  CornerDownRight,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Footprints,
  Gauge,
  Gem,
  Hand,
  LucideIcon,
  Magnet,
  Maximize2,
  Move,
  MoveUpRight,
  Navigation,
  Orbit,
  Radar,
  Rocket,
  Scissors,
  Send,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Wand2,
  Wind,
  Zap,
} from 'lucide-react';
import { PlayStyleId } from '../../core-domain/types';

export const PLAYSTYLE_ICON_NAMES: Record<PlayStyleId, string> = {
  // 8 Scoring
  'finesse-shot': 'Crosshair',
  'chip-shot': 'TrendingUp',
  'power-shot': 'Flame',
  'dead-ball': 'Target',
  'power-header': 'Crown',
  acrobatic: 'Sparkles',
  trivela: 'Orbit',
  'low-driven': 'ArrowDownRight',

  // 6 Passing
  'incisive-pass': 'Scissors',
  'pinged-pass': 'Send',
  'long-ball-pass': 'Navigation',
  'tiki-taka': 'Share2',
  'whipped-pass': 'Wind',
  'inventive-pass': 'Wand2',

  // 5 Ball Control
  'first-touch': 'Magnet',
  flair: 'Gem',
  'press-proven': 'ShieldCheck',
  rapid: 'Zap',
  technical: 'Compass',

  // 6 Defending
  jockey: 'Footprints',
  block: 'Shield',
  intercept: 'Radar',
  anticipate: 'Eye',
  'slide-tackle': 'CornerDownRight',
  'aerial-fortress': 'Castle',

  // 5 Physical
  'quick-step': 'Gauge',
  relentless: 'BatteryCharging',
  bruiser: 'BicepsFlexed',
  'aerial-threat': 'ArrowUp',
  'long-throw': 'MoveUpRight',

  // 6 Goalkeeper
  'far-throw': 'Rocket',
  footwork: 'Move',
  'cross-claimer': 'Hand',
  'rush-out': 'Swords',
  'far-reach': 'Maximize2',
  deflector: 'ShieldAlert',
};

export const PLAYSTYLE_ICON_MAP: Record<PlayStyleId, LucideIcon> = {
  // 8 Scoring
  'finesse-shot': Crosshair,
  'chip-shot': TrendingUp,
  'power-shot': Flame,
  'dead-ball': Target,
  'power-header': Crown,
  acrobatic: Sparkles,
  trivela: Orbit,
  'low-driven': ArrowDownRight,

  // 6 Passing
  'incisive-pass': Scissors,
  'pinged-pass': Send,
  'long-ball-pass': Navigation,
  'tiki-taka': Share2,
  'whipped-pass': Wind,
  'inventive-pass': Wand2,

  // 5 Ball Control
  'first-touch': Magnet,
  flair: Gem,
  'press-proven': ShieldCheck,
  rapid: Zap,
  technical: Compass,

  // 6 Defending
  jockey: Footprints,
  block: Shield,
  intercept: Radar,
  anticipate: Eye,
  'slide-tackle': CornerDownRight,
  'aerial-fortress': Castle,

  // 5 Physical
  'quick-step': Gauge,
  relentless: BatteryCharging,
  bruiser: BicepsFlexed,
  'aerial-threat': ArrowUp,
  'long-throw': MoveUpRight,

  // 6 Goalkeeper
  'far-throw': Rocket,
  footwork: Move,
  'cross-claimer': Hand,
  'rush-out': Swords,
  'far-reach': Maximize2,
  deflector: ShieldAlert,
};

interface PlayStyleIconProps {
  playStyleId: PlayStyleId;
  className?: string;
  strokeWidth?: number;
}

export const PlayStyleIcon: React.FC<PlayStyleIconProps> = ({
  playStyleId,
  className = 'h-3.5 w-3.5',
  strokeWidth = 2.1,
}) => {
  const IconComponent = PLAYSTYLE_ICON_MAP[playStyleId] ?? Sparkles;
  return <IconComponent className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
};
