import type { Entry } from "../types";

const DB_NAME = "mood-color-calendar";
const STORE = "entries";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "date" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("indexedDB"));
    });
  }
  return databasePromise;
}

export function resetDatabaseForTests(): void {
  databasePromise = null;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("request"));
  });
}

export async function readEntries(): Promise<Entry[]> {
  const db = await openDatabase();
  const rows = await requestToPromise(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
  return (rows as Entry[]).sort((a, b) => a.date.localeCompare(b.date));
}

export async function writeEntry(entry: Entry): Promise<void> {
  const db = await openDatabase();
  await requestToPromise(db.transaction(STORE, "readwrite").objectStore(STORE).put(entry));
}

export async function writeEntries(entries: Entry[]): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const entry of entries) store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("write"));
  });
}

export async function deleteEntry(date: string): Promise<void> {
  const db = await openDatabase();
  await requestToPromise(db.transaction(STORE, "readwrite").objectStore(STORE).delete(date));
}

export async function deleteWhere(predicate: (entry: Entry) => boolean): Promise<void> {
  const entries = await readEntries();
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const entry of entries) {
      if (predicate(entry)) store.delete(entry.date);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("delete"));
  });
}

export async function clearEntries(): Promise<void> {
  const db = await openDatabase();
  await requestToPromise(db.transaction(STORE, "readwrite").objectStore(STORE).clear());
}
