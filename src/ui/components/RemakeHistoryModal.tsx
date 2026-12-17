import React from 'react';
import { Check, History } from 'lucide-react';
import {
  DEFAULT_SEASON_DATABASE_ID,
  REMAKE_HISTORY_DATABASES,
  SeasonDatabaseId,
} from '../../core-domain/season-database';
import { NativeDialog } from './NativeDialog';

interface RemakeHistoryModalProps {
  open: boolean;
  selectedSeason: SeasonDatabaseId;
  onSelect: (seasonId: SeasonDatabaseId) => void;
  onClose: () => void;
}

export const RemakeHistoryModal: React.FC<RemakeHistoryModalProps> = ({
  open,
  selectedSeason,
  onSelect,
  onClose,
}) => {
  const isDefaultActive = selectedSeason === DEFAULT_SEASON_DATABASE_ID;

  return (
    <NativeDialog open={open} onClose={onClose} title="Remake History" size="lg">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-white shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Select Historical Era
            </span>
            <div className="group relative flex items-center">
              <button
                type="button"
                aria-label="Remake History info"
                title="Historical databases load era-specific managers, legends, ages, and calendar years on demand without modifying 26/27."
                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/35 bg-white/10 text-[10px] font-extrabold text-white hover:bg-white hover:text-slate-950 transition"
              >
                !
              </button>
              <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-full mt-2 z-50 w-72 rounded-xl border border-white/20 bg-slate-950/95 p-2.5 text-left text-[11px] leading-snug text-slate-200 shadow-2xl">
                Each era loads its own squads, iconic legends, managers, player ages, and start year on demand while keeping 26/27 isolated.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelect(DEFAULT_SEASON_DATABASE_ID)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-mono-num transition ${
              isDefaultActive
                ? 'bg-white text-slate-950 font-extrabold'
                : 'border border-white/25 bg-white/10 text-white font-bold hover:bg-white/20'
            }`}
          >
            {isDefaultActive && <Check className="h-3.5 w-3.5" />}
            26/27 Default
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {REMAKE_HISTORY_DATABASES.map((db) => {
            const active = db.id === selectedSeason;
            return (
              <div
                key={db.id}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                onClick={() => onSelect(db.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(db.id);
                  }
                }}
                className={`group relative rounded-xl border p-3 text-left transition cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  active
                    ? 'border-white bg-white text-slate-950 shadow-lg'
                    : 'border-white/15 bg-slate-900/90 text-white hover:border-white/50 hover:bg-slate-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="font-display text-2xl font-black leading-none tracking-tight font-mono-num">
                      {db.label}
                    </div>
                    <div
                      className={`text-[11px] font-mono-num font-bold mt-0.5 ${
                        active ? 'text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {db.startYear}/{String(db.endYear).slice(-2)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {active && <Check className="h-4 w-4 text-slate-950 shrink-0" />}
                    <span
                      title={
                        db.reigningChampions
                          ? `${db.fullLabel}: ${db.description} | Champions: ${db.reigningChampions.map((c) => `${c.competition} (${c.club})`).join(', ')}`
                          : `${db.fullLabel}: ${db.description}`
                      }
                      aria-label={`${db.fullLabel} info`}
                      onClick={(e) => e.stopPropagation()}
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-extrabold transition ${
                        active
                          ? 'border-slate-950/30 bg-slate-950/10 text-slate-950'
                          : 'border-white/30 bg-white/10 text-white'
                      }`}
                    >
                      !
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {db.highlights.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-slate-950/10 text-slate-900'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </NativeDialog>
  );
};
