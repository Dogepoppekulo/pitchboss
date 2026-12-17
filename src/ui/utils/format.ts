import { Position, getPositionGroup } from '../../core-domain/types';

export function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}€${Math.round(abs / 1_000)}K`;
  }
  return `${sign}€${abs}`;
}

export function getPositionBadgeClasses(pos: Position): string {
  const group = getPositionGroup(pos);
  if (group === 'GK') {
    return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
  }
  if (group === 'DEF') {
    return 'bg-blue-500/20 text-blue-300 border border-blue-500/40';
  }
  if (group === 'MID') {
    return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  }
  return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
}

export function getPositionDotColor(pos: Position): string {
  const group = getPositionGroup(pos);
  if (group === 'GK') return '#f59e0b';
  if (group === 'DEF') return '#3b82f6';
  if (group === 'MID') return '#10b981';
  return '#f43f5e';
}
