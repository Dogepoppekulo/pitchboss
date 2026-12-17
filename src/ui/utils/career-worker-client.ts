import {
  CareerCalendarAdvanceResult,
  advanceCareerCalendar,
} from '../../career-engine/calendar-orchestrator';
import { advanceOneDay } from '../../career-engine/career-service';
import { AdvanceMode } from '../../core-domain/calendar-sim';
import { CareerState, DayAdvanceResult } from '../../core-domain/types';

interface PendingJob {
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let nextJobId = 1;
const pendingJobs = new Map<number, PendingJob>();

function getCareerWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (workerInstance) return workerInstance;
  try {
    const w = new Worker(new URL('../../career-engine/career-worker.ts', import.meta.url), {
      type: 'module',
    });
    w.addEventListener(
      'message',
      (
        event: MessageEvent<{
          id: number;
          result?: DayAdvanceResult;
          calendarResult?: CareerCalendarAdvanceResult;
          error?: string;
        }>
      ) => {
        const { id, result, calendarResult, error } = event.data;
        const pending = pendingJobs.get(id);
        if (!pending) return;
        pendingJobs.delete(id);
        if (error) {
          pending.reject(new Error(error));
        } else if (calendarResult) {
          pending.resolve(calendarResult);
        } else if (result) {
          pending.resolve(result);
        } else {
          pending.reject(new Error('Empty worker result'));
        }
      }
    );
    w.addEventListener('error', () => {
      for (const [id, job] of pendingJobs.entries()) {
        pendingJobs.delete(id);
        job.reject(new Error('Career worker crashed'));
      }
      workerInstance = null;
    });
    workerInstance = w;
    return w;
  } catch {
    return null;
  }
}

/**
 * Advances one career day off the main UI thread when Web Workers are available,
 * falling back seamlessly to synchronous execution in headless or restricted runtimes.
 */
export async function advanceOneDayAsync(state: CareerState): Promise<DayAdvanceResult> {
  const worker = getCareerWorker();
  if (!worker) {
    return advanceOneDay(state);
  }
  const id = nextJobId++;
  return new Promise<DayAdvanceResult>((resolve) => {
    pendingJobs.set(id, {
      resolve: (res) => resolve(res as DayAdvanceResult),
      reject: () => {
        resolve(advanceOneDay(state));
      },
    });
    worker.postMessage({ id, type: 'ADVANCE_ONE_DAY', state });
  });
}

/**
 * Advances the FC 27 career calendar (1_DAY, TO_NEXT_MATCH, DEADLINE_HOUR, DEADLINE_2H)
 * off the main UI thread via Web Worker with synchronous fallback.
 */
export async function advanceCareerCalendarAsync(
  state: CareerState,
  mode: AdvanceMode
): Promise<CareerCalendarAdvanceResult> {
  const worker = getCareerWorker();
  if (!worker) {
    return advanceCareerCalendar(state, mode);
  }
  const id = nextJobId++;
  return new Promise<CareerCalendarAdvanceResult>((resolve) => {
    pendingJobs.set(id, {
      resolve: (res) => resolve(res as CareerCalendarAdvanceResult),
      reject: () => {
        resolve(advanceCareerCalendar(state, mode));
      },
    });
    worker.postMessage({ id, type: 'ADVANCE_CALENDAR_STEP', state, mode });
  });
}

export function disposeCareerWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  pendingJobs.clear();
}
