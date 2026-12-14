import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Meeting, MeetingMeta, Utterance, UtteranceTag } from '../shared/types';
import { tr } from '../shared/i18n';

/**
 * Same database name and stores as v1 so existing history keeps working.
 * Only the service worker opens it (extension origin).
 */
interface Schema extends DBSchema {
  meetings: {
    key: string;
    value: MeetingMeta;
    indexes: { 'by-startedAt': number; 'by-platform': string };
  };
  utterances: {
    key: string;
    value: Utterance & { meetingId: string };
    indexes: { 'by-meeting': string; 'by-timestamp': number };
  };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  dbp ??= openDB<Schema>('TransCoderDB', 1, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('meetings')) {
        const s = d.createObjectStore('meetings', { keyPath: 'id' });
        s.createIndex('by-startedAt', 'startedAt');
        s.createIndex('by-platform', 'platform');
      }
      if (!d.objectStoreNames.contains('utterances')) {
        const s = d.createObjectStore('utterances', { keyPath: 'id' });
        s.createIndex('by-meeting', 'meetingId');
        s.createIndex('by-timestamp', 'timestamp');
      }
    },
  });
  return dbp;
}

const strip = ({ meetingId: _m, ...u }: Utterance & { meetingId: string }): Utterance => u;

export async function listMeetings(): Promise<MeetingMeta[]> {
  const all = await (await db()).getAllFromIndex('meetings', 'by-startedAt');
  return all.reverse();
}

export async function getMeta(id: string): Promise<MeetingMeta | undefined> {
  return (await db()).get('meetings', id);
}

export async function getMeeting(id: string): Promise<Meeting | null> {
  const d = await db();
  const meta = await d.get('meetings', id);
  if (!meta) return null;
  const utts = await d.getAllFromIndex('utterances', 'by-meeting', id);
  utts.sort((a, b) => a.timestamp - b.timestamp);
  return { ...meta, utteranceCount: utts.length, transcript: utts.map(strip) };
}

export async function putMeta(meta: MeetingMeta): Promise<void> {
  await (await db()).put('meetings', meta);
}

export async function patchMeta(id: string, patch: Partial<MeetingMeta>): Promise<MeetingMeta | undefined> {
  const d = await db();
  const tx = d.transaction('meetings', 'readwrite');
  const cur = await tx.store.get(id);
  if (!cur) return undefined;
  const next = { ...cur, ...patch, id };
  await tx.store.put(next);
  await tx.done;
  return next;
}

/** Adds (or replaces, if the id already exists) one utterance and bumps the meeting counters. */
export async function addUtterance(meetingId: string, u: Utterance): Promise<void> {
  const d = await db();
  const tx = d.transaction(['meetings', 'utterances'], 'readwrite');
  const utts = tx.objectStore('utterances');
  const existed = await utts.getKey(u.id);
  await utts.put({ ...u, meetingId });
  const meta = await tx.objectStore('meetings').get(meetingId);
  if (meta) {
    if (!existed) meta.utteranceCount = (meta.utteranceCount || 0) + 1;
    meta.lastActivityAt = Date.now();
    await tx.objectStore('meetings').put(meta);
  }
  await tx.done;
}

export async function toggleTag(meetingId: string, utteranceId: string, tag: UtteranceTag): Promise<UtteranceTag[]> {
  const d = await db();
  const u = await d.get('utterances', utteranceId);
  if (!u || u.meetingId !== meetingId) return [];
  const tags = u.tags ?? [];
  u.tags = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
  await d.put('utterances', u);
  return u.tags;
}

export async function deleteMeeting(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['meetings', 'utterances'], 'readwrite');
  const keys = await tx.objectStore('utterances').index('by-meeting').getAllKeys(id);
  await Promise.all(keys.map((k) => tx.objectStore('utterances').delete(k)));
  await tx.objectStore('meetings').delete(id);
  await tx.done;
}

/** Appends source utterances after the target, shifting timestamps if they overlap, then deletes the source. */
export async function mergeMeetings(targetId: string, sourceId: string): Promise<Meeting> {
  if (targetId === sourceId) throw new Error(tr('Choose a different meeting to merge.', 'Escolha uma reunião diferente para mesclar.'));
  const target = await getMeeting(targetId);
  const source = await getMeeting(sourceId);
  if (!target || !source) throw new Error(tr('Meeting not found.', 'Reunião não encontrada.'));

  const lastT = target.transcript.at(-1)?.timestamp ?? target.startedAt;
  const firstS = source.transcript[0]?.timestamp ?? source.startedAt;
  const shift = firstS <= lastT ? lastT - firstS + 1000 : 0;

  const d = await db();
  const tx = d.transaction(['meetings', 'utterances'], 'readwrite');
  const utts = tx.objectStore('utterances');
  for (const u of source.transcript) {
    await utts.put({ ...u, timestamp: u.timestamp + shift, meetingId: targetId });
  }
  const meta = await tx.objectStore('meetings').get(targetId);
  if (meta) {
    meta.utteranceCount = target.transcript.length + source.transcript.length;
    meta.endedAt = Math.max(meta.endedAt ?? 0, (source.endedAt ?? source.lastActivityAt ?? Date.now()) + shift);
    await tx.objectStore('meetings').put(meta);
  }
  await tx.objectStore('meetings').delete(sourceId);
  await tx.done;
  return (await getMeeting(targetId))!;
}

/** Idempotent import used to recover v1 data saved under the meeting sites' origins. */
export async function importMeeting(m: Meeting): Promise<boolean> {
  const d = await db();
  const exists = await d.getKey('meetings', m.id);
  const tx = d.transaction(['meetings', 'utterances'], 'readwrite');
  for (const u of m.transcript ?? []) await tx.objectStore('utterances').put({ ...u, meetingId: m.id });
  const { transcript, ...meta } = m;
  const cur = exists ? await tx.objectStore('meetings').get(m.id) : undefined;
  await tx.objectStore('meetings').put({ ...meta, ...cur, utteranceCount: Math.max(cur?.utteranceCount ?? 0, transcript?.length ?? 0) });
  await tx.done;
  return !exists;
}

export async function purge(days: number, onlyIfExported: boolean): Promise<{ purged: number; preserved: number }> {
  if (days <= 0) return { purged: 0, preserved: 0 };
  const cutoff = Date.now() - days * 86_400_000;
  let purged = 0;
  let preserved = 0;
  for (const m of await listMeetings()) {
    if (m.startedAt >= cutoff) continue;
    const saved = Boolean(m.downloadedAt || m.googleDriveUrl || m.uploadedToCloudAt);
    if (onlyIfExported && !saved) {
      preserved++;
      continue;
    }
    await deleteMeeting(m.id);
    purged++;
  }
  return { purged, preserved };
}
