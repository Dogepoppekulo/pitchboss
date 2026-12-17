import {
  SeasonDatabaseId,
  normalizeSeasonDatabaseId,
} from '../core-domain/season-database';
import { CareerState } from '../core-domain/types';

const DB_NAME = 'pitchboss27_db';
const STORE_NAME = 'saves';
const SAVE_KEY = 'career_v8';

function openSavesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCareerToStorage(state: CareerState): Promise<void> {
  try {
    const db = await openSavesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback gracefully in non-browser environments
  }
}

export async function loadCareerFromStorage(): Promise<CareerState | null> {
  try {
    const db = await openSavesDb();
    const result = await new Promise<CareerState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve((req.result as CareerState) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!result || typeof result !== 'object' || !result.userClubId || !result.clubs) {
      return null;
    }
    return {
      ...result,
      databaseSeason: normalizeSeasonDatabaseId(result.databaseSeason),
    };
  } catch {
    return null;
  }
}

export async function clearSavedCareer(): Promise<void> {
  try {
    const db = await openSavesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export type SaveSlotId = 'slot-1' | 'slot-2' | 'slot-3';
export const SAVE_SLOT_IDS: SaveSlotId[] = ['slot-1', 'slot-2', 'slot-3'];

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  clubName: string;
  managerName: string;
  season: number;
  databaseSeason?: SeasonDatabaseId;
  matchweek: number;
  currentDate: string;
  savedAt: string;
}

interface StoredSlotPayload {
  summary: SaveSlotSummary;
  state: CareerState;
}

export async function saveCareerToSlot(slotId: SaveSlotId, state: CareerState): Promise<SaveSlotSummary | null> {
  try {
    const club = state.clubs[state.userClubId];
    const summary: SaveSlotSummary = {
      slotId,
      clubName: club?.name ?? state.userClubId,
      managerName: state.managerName,
      season: state.season,
      databaseSeason: normalizeSeasonDatabaseId(state.databaseSeason),
      matchweek: state.matchweek,
      currentDate: state.currentDate,
      savedAt: new Date().toISOString(),
    };
    const payload: StoredSlotPayload = { summary, state };
    const db = await openSavesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, `manual_${slotId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return summary;
  } catch {
    return null;
  }
}

export async function loadCareerFromSlot(slotId: SaveSlotId): Promise<CareerState | null> {
  try {
    const db = await openSavesDb();
    const raw = await new Promise<StoredSlotPayload | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(`manual_${slotId}`);
      req.onsuccess = () => resolve((req.result as StoredSlotPayload) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!raw || !raw.state || !raw.state.userClubId || !raw.state.clubs) return null;
    return {
      ...raw.state,
      databaseSeason: normalizeSeasonDatabaseId(raw.state.databaseSeason),
    };
  } catch {
    return null;
  }
}

export async function deleteSaveSlot(slotId: SaveSlotId): Promise<void> {
  try {
    const db = await openSavesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(`manual_${slotId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function listSaveSlots(): Promise<Record<SaveSlotId, SaveSlotSummary | null>> {
  const empty: Record<SaveSlotId, SaveSlotSummary | null> = {
    'slot-1': null,
    'slot-2': null,
    'slot-3': null,
  };
  try {
    const db = await openSavesDb();
    await Promise.all(
      SAVE_SLOT_IDS.map(
        (slotId) =>
          new Promise<void>((resolve) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).get(`manual_${slotId}`);
            req.onsuccess = () => {
              const payload = req.result as StoredSlotPayload | undefined;
              empty[slotId] = payload?.summary ?? null;
              resolve();
            };
            req.onerror = () => resolve();
          })
      )
    );
    db.close();
  } catch {
    // Graceful fallback in non-browser environments
  }
  return empty;
}

export function parseImportedCareerJson(rawJson: string): {
  ok: boolean;
  state?: CareerState;
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File JSON non valido: oggetto carriera mancante.' };
    }
    const obj = parsed as Partial<CareerState>;
    if (
      typeof obj.userClubId !== 'string' ||
      !obj.clubs ||
      typeof obj.clubs !== 'object' ||
      !obj.clubs[obj.userClubId] ||
      !Array.isArray(obj.leagues) ||
      !obj.players ||
      typeof obj.players !== 'object' ||
      !Array.isArray(obj.fixtures) ||
      typeof obj.currentDate !== 'string'
    ) {
      return {
        ok: false,
        error: 'Incomplete or incompatible save file for PITCHBOSS.',
      };
    }
    return {
      ok: true,
      state: {
        ...(obj as CareerState),
        databaseSeason: normalizeSeasonDatabaseId(obj.databaseSeason),
      },
    };
  } catch {
    return { ok: false, error: 'Impossibile leggere il JSON del salvataggio.' };
  }
}
