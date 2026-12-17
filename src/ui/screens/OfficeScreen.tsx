import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar as CalendarIcon, Landmark, Trophy } from 'lucide-react';
import { sortStandings } from '../../career-engine/career-service';
import { formatShortCalendarDate } from '../../core-domain/calendar';
import {
  CareerState,
  FriendlySquadType,
  Player,
  SponsorContract,
} from '../../core-domain/types';
import { FacilityKey } from '../../core-domain/finances';
import type {
  GentlemanAgreementType,
  UefaRegistrationWindow,
} from '../../core-domain/ffp-agreements';
import { ClubCrest } from '../components/ClubCrest';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { FcViewTransition } from '../components/motion';
import { CalendarScreen } from './CalendarScreen';
import { CompetitionsScreen } from './CompetitionsScreen';
import { FinancesScreen } from './FinancesScreen';

export type OfficeSection = 'menu' | 'standings' | 'calendar' | 'finances';

interface OfficeScreenProps {
  state: CareerState;
  initialSection?: OfficeSection;
  onInspectPlayer: (player: Player) => void;
  onScheduleFriendly: (
    opponentClubId: string,
    targetDate: string,
    squadType: FriendlySquadType
  ) => { ok: boolean; message: string };
  onGoMatchday: () => void;
  onSetTicketPrice: (price: number) => void;
  onUpgradeFacility: (key: FacilityKey) => { ok: boolean; message: string };
  onSignSponsor?: (contract: SponsorContract) => { ok: boolean; message: string };
  onCreateAgreement?: (input: {
    type: GentlemanAgreementType;
    targetPlayerId?: string;
    agreedPriceEur?: number;
    minMinutesShareRatio?: number;
  }) => { ok: boolean; message: string };
  onInjectEquity?: (amountEur: number) => { ok: boolean; message: string };
  onSubmitUefaRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
}

export const OfficeScreen: React.FC<OfficeScreenProps> = ({
  state,
  initialSection = 'menu',
  onInspectPlayer,
  onScheduleFriendly,
  onGoMatchday,
  onSetTicketPrice,
  onUpgradeFacility,
  onSignSponsor,
  onCreateAgreement,
  onInjectEquity,
  onSubmitUefaRegistration,
}) => {
  const [section, setSection] = useState<OfficeSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const userClub = state.clubs[state.userClubId];
  const league = state.leagues.find((l) => l.id === userClub.leagueId) ?? state.leagues[0];
  const sortedStandings = sortStandings(league.standings);

  if (section === 'menu') {
    const cards: FcHubCardItem[] = [
      {
        id: 'standings',
        title: 'Standings',
        subtitle: league.name,
        ctaLabel: 'Enter Standings',
        preview: (
          <div className="w-full space-y-1.5 text-left">
            {sortedStandings.slice(0, 4).map((row, idx) => {
              const c = state.clubs[row.clubId];
              const isUser = row.clubId === userClub.id;
              return (
                <div
                  key={row.clubId}
                  className={`flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg text-xs ${
                    isUser ? 'bg-teal-400/15 text-teal-200 font-bold' : 'text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num w-4 text-slate-400">{idx + 1}</span>
                    <ClubCrest club={c} size="xs" />
                    <span className="truncate">{c?.shortName ?? row.clubId}</span>
                  </span>
                  <span className="font-mono-num font-bold">{row.points}</span>
                </div>
              );
            })}
          </div>
        ),
      },
      {
        id: 'calendar',
        title: 'Calendar',
        subtitle: formatShortCalendarDate(state.currentDate),
        ctaLabel: 'Enter Calendar',
        preview: (
          <div className="flex items-center justify-center">
            <CalendarIcon className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
          </div>
        ),
      },
      {
        id: 'finances',
        title: 'Finances',
        subtitle: userClub.boardObjective,
        ctaLabel: 'Enter Finances',
        preview: (
          <div className="flex items-center justify-center">
            <Landmark className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
          </div>
        ),
      },
    ];

    return (
      <FcViewTransition viewKey="menu">
        <FcHubMenuCarousel
          items={cards}
          onEnter={(id) => setSection(id as OfficeSection)}
        />
      </FcViewTransition>
    );
  }

  return (
    <FcViewTransition viewKey={section}>
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      <div className="shrink-0 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setSection('menu')}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Office
        </button>
        <span className="font-display text-lg font-bold text-white flex items-center gap-2">
          {section === 'standings' ? (
            <>
              <Trophy className="h-4 w-4 text-white" />
              Standings &amp; Leaders
            </>
          ) : section === 'calendar' ? (
            <>
              <CalendarIcon className="h-4 w-4 text-white" />
              Calendar
            </>
          ) : (
            <>
              <Landmark className="h-4 w-4 text-white" />
              Finances
            </>
          )}
        </span>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {section === 'standings' && (
          <CompetitionsScreen
            state={state}
            onInspectPlayer={onInspectPlayer}
            onSubmitUefaRegistration={onSubmitUefaRegistration}
          />
        )}
        {section === 'calendar' && (
          <CalendarScreen
            state={state}
            onScheduleFriendly={onScheduleFriendly}
            onGoMatchday={onGoMatchday}
          />
        )}
        {section === 'finances' && (
          <FinancesScreen
            state={state}
            onSetTicketPrice={onSetTicketPrice}
            onUpgradeFacility={onUpgradeFacility}
            onSignSponsor={onSignSponsor}
            onCreateAgreement={onCreateAgreement}
            onInjectEquity={onInjectEquity}
          />
        )}
      </div>
    </div>
    </FcViewTransition>
  );
};
