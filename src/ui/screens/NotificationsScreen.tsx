import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Check,
  CheckCheck,
  Mail,
  Sparkles,
} from 'lucide-react';
import { CareerState, InboxMessage } from '../../core-domain/types';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { FcViewTransition } from '../components/motion';
import { formatMoney } from '../utils/format';
import {
  enhanceInboxMessageWithLlm,
  getNarratorConfig,
} from '../utils/hybrid-narrator';

type NotificationsSection = 'menu' | 'inbox' | 'offers';

interface NotificationsScreenProps {
  state: CareerState;
  initialSection?: NotificationsSection;
  onAcceptJobOffer: (jobId: string) => void;
  onMarkRead: (msgId: string) => void;
  onNavigateAction?: (target: NonNullable<InboxMessage['targetScreen']>) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  state,
  initialSection = 'menu',
  onAcceptJobOffer,
  onMarkRead,
  onNavigateAction,
}) => {
  const [section, setSection] = useState<NotificationsSection>(initialSection);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(
    () => state.inbox[0]?.id ?? null
  );
  const [enhancedBodies, setEnhancedBodies] = useState<Record<string, string>>({});
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const narratorCfg = getNarratorConfig();

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const unreadMsgs = state.inbox.filter((m) => !m.read);
  const visibleInbox = inboxFilter === 'unread' ? unreadMsgs : state.inbox;
  const activeMsg =
    visibleInbox.find((m) => m.id === selectedMsgId) ?? visibleInbox[0] ?? null;
  const activeBody = activeMsg
    ? enhancedBodies[activeMsg.id] ?? activeMsg.body
    : '';

  const handleEnhanceMessage = async (msgId: string) => {
    const msg = state.inbox.find((m) => m.id === msgId);
    if (!msg) return;
    setEnhancingId(msgId);
    const clubName = state.clubs[state.userClubId]?.name ?? 'Club';
    const res = await enhanceInboxMessageWithLlm(msg, clubName, state.managerName);
    setEnhancedBodies((prev) => ({ ...prev, [msgId]: res.text }));
    setEnhancingId(null);
  };

  const cards: FcHubCardItem[] | null =
    section === 'menu'
      ? [
          {
            id: 'inbox',
            title: 'Inbox',
            subtitle: unreadMsgs.length > 0 ? `${unreadMsgs.length} Unread` : 'No Unread Emails',
            ctaLabel: 'Enter Inbox',
            preview: (
              <div className="w-full space-y-2.5 text-left">
                {state.inbox.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className={`text-xs font-bold truncate ${m.read ? 'text-slate-200' : 'text-teal-300'}`}>
                        {m.category}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{m.title}</div>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                      MW {m.matchweek}
                    </span>
                  </div>
                ))}
                {state.inbox.length === 0 && (
                  <div className="text-xs text-slate-400 text-center py-6">No Emails</div>
                )}
              </div>
            ),
          },
          {
            id: 'offers',
            title: 'Club & Job Feed',
            subtitle:
              state.jobOffers.length > 0
                ? `${state.jobOffers.length} Offer(s) Available`
                : 'No Active Offers',
            ctaLabel: 'Enter Job Feed',
            preview: (
              <div className="w-full space-y-3 text-center">
                <Briefcase className="h-[72px] w-[72px] text-white mx-auto" strokeWidth={1.5} />
                {state.jobOffers.length > 0 && (
                  <div className="space-y-1 text-xs text-slate-300">
                    {state.jobOffers.slice(0, 2).map((o) => {
                      const c = state.clubs[o.clubId];
                      return (
                        <div key={o.id} className="truncate font-semibold text-white">
                          {c?.name} • {formatMoney(o.offeredWage)}/wk
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : null;

  return (
    <FcViewTransition viewKey={section === 'menu' ? 'menu' : section}>
      {cards ? (
        <FcHubMenuCarousel
          items={cards}
          onEnter={(id) => setSection(id as NotificationsSection)}
        />
      ) : (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Clean Borderless Sub-Navigation Strip */}
      <div className="shrink-0 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSection('menu')}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Notifications
          </button>
          <span className="font-display text-lg font-bold text-white">
            {section === 'inbox' ? 'Inbox' : 'Club & Job Feed'}
          </span>
        </div>

        {section === 'inbox' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInboxFilter('all')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                inboxFilter === 'all'
                  ? 'bg-teal-400 text-slate-950'
                  : 'bg-slate-950/60 text-slate-300 hover:text-white'
              }`}
            >
              All ({state.inbox.length})
            </button>
            <button
              type="button"
              onClick={() => setInboxFilter('unread')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                inboxFilter === 'unread'
                  ? 'bg-teal-400 text-slate-950'
                  : 'bg-slate-950/60 text-slate-300 hover:text-white'
              }`}
            >
              Unread ({unreadMsgs.length})
            </button>
            {unreadMsgs.length > 0 && (
              <button
                type="button"
                onClick={() => unreadMsgs.forEach((m) => onMarkRead(m.id))}
                className="inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-bold text-teal-300 hover:text-white transition"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
        )}
      </div>

      {section === 'inbox' ? (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Email List (FC 26 Borderless Style) */}
          <div className="lg:col-span-5 min-h-0 overflow-y-auto pr-1 space-y-1.5">
            {visibleInbox.map((msg) => {
              const isSelected = activeMsg?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => {
                    setSelectedMsgId(msg.id);
                    if (!msg.read) onMarkRead(msg.id);
                  }}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 transition flex items-center justify-between gap-2.5 ${
                    isSelected
                      ? 'fc-selected-card'
                      : 'bg-slate-950/45 hover:bg-slate-900/65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`shrink-0 inline-flex h-5 w-5 items-center justify-center rounded-full ${
                        msg.read
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'bg-teal-400/20 text-teal-300'
                      }`}
                    >
                      {msg.read ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                        <span>{msg.category}</span>
                        {(msg.priority === 'CRITICAL' || msg.priority === 'HIGH') && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0 text-[9px] font-extrabold uppercase text-amber-200">
                            Urgent
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          msg.read ? 'text-slate-400' : 'text-teal-300 font-semibold'
                        }`}
                      >
                        {msg.title}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[10.5px] font-bold text-teal-300 shrink-0">
                    MW {msg.matchweek}
                  </span>
                </button>
              );
            })}
            {visibleInbox.length === 0 && (
              <div className="pb-panel p-6 text-center text-xs text-slate-400">
                Nessun messaggio in questa vista.
              </div>
            )}
          </div>

          {/* Right Reading Pane */}
          <div className="lg:col-span-7 min-h-0 flex flex-col">
            {activeMsg ? (
              <div className="pb-panel p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <Mail className="h-5 w-5 text-white" />
                    <h3 className="font-display text-xl font-bold text-white">
                      {activeMsg.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-teal-300">
                      {activeMsg.category} • MW {activeMsg.matchweek}
                    </span>
                    {narratorCfg.enabled && !enhancedBodies[activeMsg.id] && (
                      <button
                        type="button"
                        disabled={enhancingId === activeMsg.id}
                        onClick={() => void handleEnhanceMessage(activeMsg.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-3 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
                      >
                        <Sparkles className="h-3 w-3" />
                        {enhancingId === activeMsg.id ? 'Elaborazione...' : 'AI Enhance'}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-200 whitespace-pre-line">
                  {activeBody}
                </p>
                {(activeMsg.expiresOnDate || (activeMsg.targetScreen && activeMsg.actionLabel && onNavigateAction)) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                    {activeMsg.expiresOnDate ? (
                      <span className="font-mono-num text-[11px] font-semibold text-slate-400">
                        Scadenza: {activeMsg.expiresOnDate}
                        {activeMsg.expiresAtHour !== undefined ? ` • ${activeMsg.expiresAtHour}:00` : ''}
                      </span>
                    ) : (
                      <span />
                    )}
                    {activeMsg.targetScreen && activeMsg.actionLabel && onNavigateAction && (
                      <button
                        type="button"
                        onClick={() => onNavigateAction(activeMsg.targetScreen!)}
                        className="fc-cta-pill px-5 py-2 text-xs font-bold"
                      >
                        {activeMsg.actionLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="pb-panel p-8 text-center text-xs text-slate-400">
                Select an email to read.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 max-w-3xl w-full mx-auto">
          {state.jobOffers.length === 0 ? (
            <div className="pb-panel p-8 text-center text-sm text-slate-300">
              No managerial job offers available right now.
            </div>
          ) : (
            state.jobOffers.map((offer) => {
              const c = state.clubs[offer.clubId];
              return (
                <div
                  key={offer.id}
                  className="pb-panel p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-display text-lg font-bold text-white">{c?.name}</div>
                    <div className="text-xs text-slate-300">{offer.message}</div>
                    <div className="font-mono-num text-xs text-teal-300 mt-1">
                      Salary: {formatMoney(offer.offeredWage)}/wk
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={offer.accepted || c?.id === state.userClubId}
                    onClick={() => onAcceptJobOffer(offer.id)}
                    className="fc-cta-pill px-5 py-2 text-xs font-bold disabled:opacity-40"
                  >
                    {offer.accepted ? 'Accepted' : 'Switch Club'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
      )}
    </FcViewTransition>
  );
};
