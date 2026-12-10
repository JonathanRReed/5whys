/**
 * What this site keeps on the device and how large it is, for the Storage
 * panel. Each figure is measured from what is stored.
 *
 * The bulk deletes the panel offers are `deleteAllRecordings` (records.ts)
 * and `deleteModels` (models.ts).
 */

import { STUDIO_STORAGE_KEYS } from '../studio-backup';
import {
  DB_STORES,
  type DbStoreName,
  inTransaction,
  jsonBytes,
  probeLocalDb,
  requestResult,
  SINGLE_RECORD_KEY,
} from './db';
import { type ModelCachesReport, modelCacheSizes } from './models';
import { readRecordingMetadata } from './records';

export interface LocalStorageEntry {
  key: string;
  /** UTF-16 size of key and value, which is how browsers hold localStorage. */
  bytes: number;
  /** The key is carried in the backup file. */
  inBackup: boolean;
}

export interface StoreSize {
  available: boolean;
  /** Records in the store. */
  count: number;
  bytes: number;
}

export interface StorageReport {
  localStorage: {
    available: boolean;
    bytes: number;
    /** Largest first. */
    entries: LocalStorageEntry[];
  };
  indexedDb: {
    available: boolean;
    bytes: number;
    stores: {
      /** Audio plus metadata. */
      recordings: StoreSize;
      resumeFile: StoreSize;
      resumeDocument: StoreSize;
    };
  };
  models: ModelCachesReport;
  /** localStorage, IndexedDB, and model caches added together. */
  totalBytes: number;
}

export type StorageMeasurements = Pick<StorageReport, 'localStorage' | 'models'> &
  StorageReport['indexedDb']['stores'];

function readLocalStorage(): StorageReport['localStorage'] {
  const backupKeys = new Set<string>(STUDIO_STORAGE_KEYS);
  try {
    if (typeof localStorage === 'undefined') return { available: false, bytes: 0, entries: [] };
    const entries: LocalStorageEntry[] = [];
    // Everything in this origin's localStorage belongs to this site.
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === null) continue;
      const value = localStorage.getItem(key) ?? '';
      entries.push({ key, bytes: (key.length + value.length) * 2, inBackup: backupKeys.has(key) });
    }
    entries.sort((a, b) => b.bytes - a.bytes || a.key.localeCompare(b.key));
    return {
      available: true,
      bytes: entries.reduce((sum, entry) => sum + entry.bytes, 0),
      entries,
    };
  } catch {
    return { available: false, bytes: 0, entries: [] };
  }
}

const EMPTY: StoreSize = { available: true, count: 0, bytes: 0 };
const UNAVAILABLE: StoreSize = { available: false, count: 0, bytes: 0 };
const MEASUREMENT_TIMEOUT_MS = 5000;

async function measure<T>(work: Promise<T>, unavailable: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(unavailable), MEASUREMENT_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
}

async function measureStore(
  exists: Promise<boolean | null>,
  store: DbStoreName,
  read: (tx: IDBTransaction) => Promise<StoreSize>
): Promise<StoreSize> {
  const found = await exists;
  if (found === null) return UNAVAILABLE;
  if (!found) return EMPTY;
  return inTransaction(store, 'readonly', read);
}

/** Everything the site stores on this device, measured. Never writes. */
export async function storageReport(
  onMeasure?: (part: Partial<StorageMeasurements>) => void
): Promise<StorageReport> {
  const localStorage = readLocalStorage();
  onMeasure?.({ localStorage });
  const exists = probeLocalDb();
  const [recordings, resumeFile, resumeDocument, models] = await Promise.all([
    measure(
      measureStore(exists, DB_STORES.recordings, async (tx) => {
        const recordings = await readRecordingMetadata(tx);
        return {
          available: true,
          count: recordings.length,
          bytes: recordings.reduce((sum, meta) => sum + meta.size + jsonBytes(meta), 0),
        };
      }),
      UNAVAILABLE
    ).then((recordings) => {
      onMeasure?.({ recordings });
      return recordings;
    }),
    measure(
      measureStore(exists, DB_STORES.resumeFile, async (tx) => {
        const raw = (await requestResult(
          tx.objectStore(DB_STORES.resumeFile).get(SINGLE_RECORD_KEY)
        )) as { bytes?: ArrayBuffer; name?: unknown } | undefined;
        if (!raw) return EMPTY;
        const size = raw.bytes?.byteLength ?? 0;
        return { available: true, count: 1, bytes: size + jsonBytes({ ...raw, bytes: undefined }) };
      }),
      UNAVAILABLE
    ).then((resumeFile) => {
      onMeasure?.({ resumeFile });
      return resumeFile;
    }),
    measure(
      measureStore(exists, DB_STORES.resumeDocument, async (tx) => {
        const raw = await requestResult(
          tx.objectStore(DB_STORES.resumeDocument).get(SINGLE_RECORD_KEY)
        );
        return raw === undefined ? EMPTY : { available: true, count: 1, bytes: jsonBytes(raw) };
      }),
      UNAVAILABLE
    ).then((resumeDocument) => {
      onMeasure?.({ resumeDocument });
      return resumeDocument;
    }),
    measure<ModelCachesReport>(modelCacheSizes(), { available: false, bytes: 0, caches: [] }).then(
      (models) => {
        onMeasure?.({ models });
        return models;
      }
    ),
  ]);
  const indexedDb = {
    available: recordings.available && resumeFile.available && resumeDocument.available,
    bytes: recordings.bytes + resumeFile.bytes + resumeDocument.bytes,
    stores: { recordings, resumeFile, resumeDocument },
  };
  return {
    localStorage,
    indexedDb,
    models,
    totalBytes: localStorage.bytes + indexedDb.bytes + models.bytes,
  };
}
