import { AdvanceMode } from '../core-domain/calendar-sim';
import { CareerState, DayAdvanceResult } from '../core-domain/types';
import {
  CareerCalendarAdvanceResult,
  advanceCareerCalendar,
} from './calendar-orchestrator';
import { advanceOneDay } from './career-service';

type CareerWorkerRequest =
  | {
      id: number;
      type: 'ADVANCE_ONE_DAY';
      state: CareerState;
    }
  | {
      id: number;
      type: 'ADVANCE_CALENDAR_STEP';
      state: CareerState;
      mode: AdvanceMode;
    };

interface CareerWorkerResponse {
  id: number;
  result?: DayAdvanceResult;
  calendarResult?: CareerCalendarAdvanceResult;
  error?: string;
}

self.addEventListener('message', (event: MessageEvent<CareerWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'ADVANCE_ONE_DAY') {
      const result = advanceOneDay(req.state);
      const payload: CareerWorkerResponse = { id: req.id, result };
      self.postMessage(payload);
    } else if (req.type === 'ADVANCE_CALENDAR_STEP') {
      const calendarResult = advanceCareerCalendar(req.state, req.mode);
      const payload: CareerWorkerResponse = { id: req.id, calendarResult };
      self.postMessage(payload);
    }
  } catch (err) {
    const payload: CareerWorkerResponse = {
      id: req.id,
      error: err instanceof Error ? err.message : 'Career worker simulation error',
    };
    self.postMessage(payload);
  }
});
