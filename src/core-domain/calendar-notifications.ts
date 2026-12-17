import { addDays } from './calendar';
import { CalendarEvent, CalendarEventType } from './calendar-sim';
import { InboxMessage } from './types';

function mapEventCategory(type: CalendarEventType): InboxMessage['category'] {
  switch (type) {
    case 'MATCH_DAY':
      return 'Match';
    case 'TRANSFER_OFFER_RECEIVED':
    case 'TRANSFER_NEGOTIATION_STAGE':
    case 'RIVAL_CLUB_HIJACK':
    case 'SCOUT_REPORT_STAGE':
    case 'DEADLINE_DAY_START':
    case 'DEADLINE_DAY_END':
      return 'Transfer';
    case 'BOARD_OBJECTIVE_ALERT':
    case 'UNEXPECTED_CLUB_EVENT':
      return 'Board';
    case 'INJURY_OCCURRED':
    case 'INJURY_RECOVERED':
    case 'RELAPSE_RISK':
    case 'SEASON_COMPLETE':
    default:
      return 'System';
  }
}

function defaultTargetScreen(
  type: CalendarEventType
): NonNullable<InboxMessage['targetScreen']> {
  switch (type) {
    case 'MATCH_DAY':
      return 'matchday';
    case 'TRANSFER_OFFER_RECEIVED':
    case 'TRANSFER_NEGOTIATION_STAGE':
    case 'RIVAL_CLUB_HIJACK':
    case 'SCOUT_REPORT_STAGE':
    case 'DEADLINE_DAY_START':
    case 'DEADLINE_DAY_END':
      return 'transfers';
    case 'INJURY_OCCURRED':
    case 'INJURY_RECOVERED':
    case 'RELAPSE_RISK':
      return 'squad';
    case 'BOARD_OBJECTIVE_ALERT':
    case 'UNEXPECTED_CLUB_EVENT':
      return 'notifications';
    case 'SEASON_COMPLETE':
    default:
      return 'dashboard';
  }
}

function defaultActionLabel(type: CalendarEventType): string {
  switch (type) {
    case 'MATCH_DAY':
      return 'Play Match';
    case 'TRANSFER_OFFER_RECEIVED':
      return 'Review Offer';
    case 'TRANSFER_NEGOTIATION_STAGE':
      return 'Respond Negotiation';
    case 'RIVAL_CLUB_HIJACK':
      return 'Counter Hijack';
    case 'SCOUT_REPORT_STAGE':
      return 'View Scout Report';
    case 'INJURY_OCCURRED':
    case 'RELAPSE_RISK':
      return 'Manage Squad';
    case 'INJURY_RECOVERED':
      return 'View Squad';
    case 'BOARD_OBJECTIVE_ALERT':
      return 'Review Board Alert';
    case 'UNEXPECTED_CLUB_EVENT':
      return 'Handle Club Event';
    case 'DEADLINE_DAY_START':
      return 'Enter Deadline Day';
    case 'DEADLINE_DAY_END':
      return 'Transfer Hub';
    case 'SEASON_COMPLETE':
      return 'Start Next Season';
  }
}

function computeExpiration(event: CalendarEvent): {
  expiresOnDate: string;
  expiresAtHour?: number;
} {
  const isDeadlineWindowEvent =
    event.hour >= 13 &&
    (event.type === 'TRANSFER_OFFER_RECEIVED' ||
      event.type === 'TRANSFER_NEGOTIATION_STAGE' ||
      event.type === 'RIVAL_CLUB_HIJACK' ||
      event.type === 'DEADLINE_DAY_START');

  if (isDeadlineWindowEvent) {
    return {
      expiresOnDate: event.date,
      expiresAtHour: event.type === 'RIVAL_CLUB_HIJACK' ? Math.min(23, event.hour + 2) : 23,
    };
  }

  switch (event.type) {
    case 'MATCH_DAY':
    case 'DEADLINE_DAY_END':
    case 'SEASON_COMPLETE':
      return { expiresOnDate: event.date };
    case 'RIVAL_CLUB_HIJACK':
      return { expiresOnDate: addDays(event.date, 1) };
    case 'TRANSFER_OFFER_RECEIVED':
    case 'INJURY_OCCURRED':
    case 'RELAPSE_RISK':
      return { expiresOnDate: addDays(event.date, 3) };
    case 'BOARD_OBJECTIVE_ALERT':
    case 'UNEXPECTED_CLUB_EVENT':
      return { expiresOnDate: addDays(event.date, 7) };
    case 'SCOUT_REPORT_STAGE':
    case 'INJURY_RECOVERED':
    case 'TRANSFER_NEGOTIATION_STAGE':
    default:
      return { expiresOnDate: addDays(event.date, 5) };
  }
}

export function mapCalendarEventToInboxMessage(
  event: CalendarEvent,
  matchweek: number
): InboxMessage {
  const { expiresOnDate, expiresAtHour } = computeExpiration(event);
  const playerId =
    event.metadata && typeof event.metadata.playerId === 'string'
      ? event.metadata.playerId
      : undefined;

  return {
    id: `cal-msg-${event.id}`,
    matchweek,
    date: event.date,
    category: mapEventCategory(event.type),
    title: event.title,
    body: event.summary,
    read: false,
    playerId,
    actionRequired: event.requiresStop,
    priority: event.priority,
    expiresOnDate,
    expiresAtHour,
    eventType: event.type,
    targetScreen: event.quickAction?.targetScreen ?? defaultTargetScreen(event.type),
    actionLabel: event.quickAction?.label ?? defaultActionLabel(event.type),
    actionEntityId: event.quickAction?.entityId ?? event.entityId,
  };
}

export function buildCpuMarketHeadlineNotification(params: {
  id: string;
  date: string;
  matchweek: number;
  playerName: string;
  playerId: string;
  fromClubName: string;
  toClubName: string;
  fee: number;
  isDeadlineHour?: boolean;
}): InboxMessage {
  const feeM = (params.fee / 1_000_000).toFixed(1);
  return {
    id: params.id,
    matchweek: params.matchweek,
    date: params.date,
    category: 'Transfer',
    title: params.isDeadlineHour
      ? `Deadline Deal: ${params.playerName} → ${params.toClubName}`
      : `Market Move: ${params.playerName} → ${params.toClubName}`,
    body: `${params.toClubName} completed the signing of ${params.playerName} from ${params.fromClubName} for €${feeM}M.`,
    read: false,
    playerId: params.playerId,
    actionRequired: false,
    priority: params.fee >= 25_000_000 ? 'MEDIUM' : 'LOW',
    expiresOnDate: addDays(params.date, 3),
    eventType: 'CPU_MARKET_MOVE',
    targetScreen: 'transfers',
    actionLabel: 'Transfer History',
    actionEntityId: params.playerId,
  };
}

export function mergeActionableInbox(
  existing: readonly InboxMessage[],
  incoming: readonly InboxMessage[],
  maxItems = 60
): InboxMessage[] {
  const seen = new Set<string>();
  const merged: InboxMessage[] = [];

  for (const item of [...incoming, ...existing]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= maxItems) break;
  }

  return merged;
}
