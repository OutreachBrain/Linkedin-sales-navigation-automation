import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { normalizeSession } from './normalize-session';
import type { Prospect, Session } from './types';

interface PQDB extends DBSchema {
  prospects: {
    key: string;
    value: Prospect;
    indexes: { 'by-session': string; 'by-profile-url': string };
  };
}

const DB_NAME = 'personal-qualifier';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PQDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<PQDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore('prospects', { keyPath: 'id' });
        store.createIndex('by-session', 'sessionId');
        store.createIndex('by-profile-url', 'profileUrl', { unique: true });
      },
    });
  }
  return dbPromise;
}

const SESSION_KEY = 'activeSession';

export async function loadSession(): Promise<Session | null> {
  const { activeSession } = await chrome.storage.local.get(SESSION_KEY);
  return normalizeSession((activeSession as Session) ?? null);
}

export async function saveSession(session: Session): Promise<void> {
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}

export async function clearSessionStorage(): Promise<void> {
  await chrome.storage.local.remove(SESSION_KEY);
}

export async function prospectExists(profileUrl: string): Promise<boolean> {
  const db = await getDb();
  const hit = await db.getFromIndex('prospects', 'by-profile-url', profileUrl);
  return Boolean(hit);
}

export async function prospectExistsInSession(
  sessionId: string,
  profileUrl: string,
): Promise<boolean> {
  const db = await getDb();
  const hit = await db.getFromIndex('prospects', 'by-profile-url', profileUrl);
  return hit?.sessionId === sessionId;
}

export async function saveProspect(prospect: Prospect): Promise<void> {
  const db = await getDb();
  await db.put('prospects', prospect);
}

export async function getProspectByUrl(
  profileUrl: string,
): Promise<Prospect | undefined> {
  const db = await getDb();
  return db.getFromIndex('prospects', 'by-profile-url', profileUrl);
}

export async function getProspectsBySession(
  sessionId: string,
): Promise<Prospect[]> {
  const db = await getDb();
  return db.getAllFromIndex('prospects', 'by-session', sessionId);
}

export async function clearProspectsForSession(sessionId: string): Promise<void> {
  const db = await getDb();
  const all = await getProspectsBySession(sessionId);
  const tx = db.transaction('prospects', 'readwrite');
  await Promise.all([
    ...all.map((p) => tx.store.delete(p.id)),
    tx.done,
  ]);
}

export async function clearAllProspects(): Promise<void> {
  const db = await getDb();
  await db.clear('prospects');
}
