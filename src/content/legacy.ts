import { send } from '../shared/messages';
import type { Meeting, MeetingMeta, Utterance } from '../shared/types';

/**
 * v1 wrote meetings to IndexedDB from the content script, so they ended up in the
 * meeting site's origin (meet.google.com, teams…) instead of the extension.
 * This one-off recovers them into the extension's database. Nothing is deleted.
 */
export async function importLegacyData(): Promise<void> {
  const flag = `legacy_imported:${location.host}`;
  if ((await chrome.storage.local.get(flag))[flag]) return;
  try {
    const dbs = (await indexedDB.databases?.()) ?? [];
    if (!dbs.some((d) => d.name === 'TransCoderDB')) {
      await chrome.storage.local.set({ [flag]: Date.now() });
      return;
    }
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('TransCoderDB');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onupgradeneeded = () => r.transaction?.abort();
    });
    const all = <T,>(store: string) =>
      new Promise<T[]>((res, rej) => {
        if (!db.objectStoreNames.contains(store)) return res([]);
        const q = db.transaction(store).objectStore(store).getAll();
        q.onsuccess = () => res(q.result as T[]);
        q.onerror = () => rej(q.error);
      });
    const metas = await all<MeetingMeta>('meetings');
    const utts = await all<Utterance & { meetingId: string }>('utterances');
    db.close();
    const byMeeting = new Map<string, Utterance[]>();
    for (const { meetingId, ...u } of utts) {
      if (!byMeeting.has(meetingId)) byMeeting.set(meetingId, []);
      byMeeting.get(meetingId)!.push(u);
    }
    const meetings: Meeting[] = metas
      .map((m) => ({ ...m, endedAt: m.endedAt ?? m.startedAt, transcript: (byMeeting.get(m.id) ?? []).sort((a, b) => a.timestamp - b.timestamp) }))
      .filter((m) => m.transcript.length > 0);
    for (let i = 0; i < meetings.length; i += 10) {
      await send('data/import-legacy', { meetings: meetings.slice(i, i + 10) });
    }
    await chrome.storage.local.set({ [flag]: Date.now() });
    if (meetings.length) console.info(`[Captions] ${meetings.length} old meetings recovered into the Studio.`);
  } catch (e) {
    console.warn('[Captions] could not recover old data:', e);
  }
}
