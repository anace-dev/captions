import type { Meeting, MeetingMeta, Utterance } from './types';
import { locale, tr } from './i18n';

export const PLATFORM_LABEL: Record<string, string> = {
  meet: 'Google Meet',
  teams: 'Microsoft Teams',
  zoom: 'Zoom',
};

type TagKey = 'action-item' | 'decision' | 'question';

/** Tag labels in the current language (getters, so `TAG_LABEL[t]` follows setLang). */
export const TAG_LABEL: { readonly [K in TagKey]: string } = Object.defineProperties({} as { [K in TagKey]: string }, {
  'action-item': { enumerable: true, get: () => tr('Action', 'Ação') },
  decision: { enumerable: true, get: () => tr('Decision', 'Decisão') },
  question: { enumerable: true, get: () => tr('Question', 'Pergunta') },
});

const pad = (n: number) => String(n).padStart(2, '0');

export function clock(ms: number, withSeconds = false): string {
  const d = new Date(ms);
  return withSeconds
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 0:42 / 12:05 / 1:02:09 */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** "45 min", "1 h 05", "< 1 min" */
export function duration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return '< 1 min';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${pad(min % 60)}`;
}

export function meetingDuration(m: Pick<MeetingMeta, 'startedAt' | 'endedAt' | 'lastActivityAt'>): number {
  const end = m.endedAt ?? m.lastActivityAt ?? Date.now();
  return Math.max(0, end - m.startedAt);
}

export function dayLabel(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return tr('Today', 'Hoje');
  if (same(d, y)) return tr('Yesterday', 'Ontem');
  return d.toLocaleDateString(locale(), {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

export function longDate(ms: number): string {
  return new Date(ms).toLocaleString(locale(), {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

export interface SpeakerShare {
  speaker: string;
  words: number;
  turns: number;
  share: number;
}

export function speakerShares(transcript: Utterance[]): SpeakerShare[] {
  const map = new Map<string, { words: number; turns: number }>();
  let total = 0;
  for (const u of transcript) {
    const w = wordCount(u.text);
    total += w;
    const cur = map.get(u.speaker) ?? { words: 0, turns: 0 };
    cur.words += w;
    cur.turns += 1;
    map.set(u.speaker, cur);
  }
  return [...map.entries()]
    .map(([speaker, v]) => ({ speaker, ...v, share: total ? v.words / total : 0 }))
    .sort((a, b) => b.words - a.words);
}

export function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Stable hue per speaker so colours match across widget, popup and studio. */
const HUES = [168, 212, 262, 330, 24, 45, 140, 290, 190, 0];
function hashSlot(name: string): number {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % HUES.length;
}

let palette = new Map<string, number>();

/**
 * Gives the speakers of one meeting distinct colours (hash slot, then the next free one),
 * in order of first appearance, so every view of the same meeting agrees.
 */
export function applyPalette(transcript: Pick<Utterance, 'speaker'>[]): void {
  const next = new Map<string, number>();
  const used = new Set<number>();
  for (const u of transcript) {
    if (next.has(u.speaker)) continue;
    let slot = hashSlot(u.speaker);
    for (let i = 0; i < HUES.length && used.has(slot); i++) slot = (slot + 1) % HUES.length;
    used.add(slot);
    next.set(u.speaker, HUES[slot]);
  }
  palette = next;
}

export function speakerHue(name: string): number {
  return palette.get(name) ?? HUES[hashSlot(name)];
}

export function safeFileName(s: string, max = 70): string {
  return (
    s
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, max) || tr('Meeting', 'Reuniao')
  );
}

export function transcriptToPlain(m: Pick<Meeting, 'transcript'>): string {
  return m.transcript.map((u) => `[${clock(u.timestamp, true)}] ${u.speaker}: ${u.text}`).join('\n');
}
