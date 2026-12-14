import type { Utterance } from '../shared/types';
import { tr } from '../shared/i18n';

/**
 * Turns the ever-changing caption DOM into clean, final utterances.
 *
 * The platform adapter calls `ingest()` with every caption row currently on screen, each
 * identified by a stable `key` (one per DOM row). This lets several speakers stream at once
 * (v1 kept a single "current" utterance, so overlapping speakers overwrote each other).
 *
 * Rules
 * - A row's text is merged progressively (handles growth, punctuation fixes, and Meet's
 *   habit of trimming the start of long blocks).
 * - A row that stays unchanged for `silenceMs` is finalized.
 * - If a finalized row keeps growing (speaker paused, then continued), only the new words
 *   become a new utterance.
 * - If a finalized row is revised (platform corrected words), the same utterance is re-emitted
 *   with the corrected text — same id, so storage replaces it.
 * - A new row whose text was already finalized recently (Teams' virtual list re-mounting old
 *   rows) is ignored.
 */

export interface CaptionRow {
  key: string;
  speaker: string;
  text: string;
}

export interface BufferCallbacks {
  onFinal: (u: Utterance) => void;
  onLive?: (open: Utterance[]) => void;
}

interface Open {
  id: string;
  speaker: string;
  raw: string; // full row text as merged so far
  base: string; // row text already emitted by earlier utterances of this row
  firstAt: number;
  changedAt: number;
}

interface Closed {
  id: string;
  speaker: string;
  raw: string; // row text when finalized
  base: string;
  text: string; // emitted text
  firstAt: number;
  at: number;
}

interface KeyState {
  open?: Open;
  closed?: Closed;
  seenAt: number;
}

/* ---------- text helpers (exported for tests) ---------- */

export function clean(s: string): string {
  return s.replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();
}

const normWord = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function words(s: string): string[] {
  return clean(s).split(' ').filter(Boolean);
}

function normWords(s: string): string[] {
  return words(s).map(normWord).filter(Boolean);
}

const norm = (s: string) => normWords(s).join(' ');

/** Merge an incoming snapshot of a row into what we already have for it. */
export function mergeText(existing: string, incoming: string): string {
  const a = clean(existing);
  const b = clean(incoming);
  if (!a) return b;
  if (!b || a === b) return a;
  const na = norm(a);
  const nb = norm(b);
  if (na === nb) return b; // punctuation / casing refinement
  if (nb.startsWith(na)) return b; // grew
  if (na.startsWith(nb)) return a; // transient partial read
  // suffix(a) == prefix(b): the platform trimmed the start of the block
  const wa = normWords(a);
  const wbRaw = words(b);
  const wb = wbRaw.map(normWord);
  for (let k = Math.min(wa.length, wb.length); k >= 2; k--) {
    if (wa.slice(wa.length - k).join(' ') === wb.slice(0, k).join(' ')) {
      const rest = wbRaw.slice(k).join(' ');
      return rest ? `${a} ${rest}` : a;
    }
  }
  if (na.includes(nb)) return a;
  // Revision in the middle: trust the platform's latest version when they mostly agree.
  if (similarity(na, nb) >= 0.5) return b.length >= a.length * 0.6 ? b : a;
  return `${a} ${b}`;
}

/** Share of words of `b` that appear in `a` (order-insensitive), 0..1 */
export function similarity(a: string, b: string): number {
  const wa = a.split(' ').filter(Boolean);
  const wb = b.split(' ').filter(Boolean);
  if (!wb.length) return 1;
  const bag = new Map<string, number>();
  for (const w of wa) bag.set(w, (bag.get(w) ?? 0) + 1);
  let hit = 0;
  for (const w of wb) {
    const n = bag.get(w) ?? 0;
    if (n > 0) {
      hit++;
      bag.set(w, n - 1);
    }
  }
  return hit / wb.length;
}

/** Words of `raw` that come after what `base` already covered. '' when nothing new. */
export function delta(base: string, raw: string): string {
  if (!base) return clean(raw);
  const wb = normWords(base);
  const rawWords = words(raw);
  const wr = rawWords.map(normWord);
  // raw starts with base
  if (wr.length >= wb.length && wb.every((w, i) => wr[i] === w)) return rawWords.slice(wb.length).join(' ');
  // suffix(base) == prefix(raw)
  for (let k = Math.min(wb.length, wr.length); k >= 2; k--) {
    if (wb.slice(wb.length - k).join(' ') === wr.slice(0, k).join(' ')) return rawWords.slice(k).join(' ');
  }
  // tail of base found inside raw
  const tail = wb.slice(-Math.min(5, wb.length));
  for (let i = wr.length - tail.length; i >= 0; i--) {
    if (tail.every((w, j) => wr[i + j] === w)) return rawWords.slice(i + tail.length).join(' ');
  }
  if (norm(base).includes(wr.join(' '))) return '';
  return clean(raw);
}

/* ---------- unknown speaker ---------- */

/** Placeholder name for a caption row whose speaker could not be read (shown to the user). */
export function unknownSpeaker(): string {
  return tr('Participant', 'Participante');
}

/** True for the placeholder in any UI language (it may have been produced before a language switch). */
export function isUnknownSpeaker(s: string): boolean {
  return s === 'Participante' || s === 'Participant';
}

/* ---------- buffer ---------- */

let seq = 0;
const makeId = (t: number) => `utt_${t}_${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export class CaptionBuffer {
  private keys = new Map<string, KeyState>();
  private recent: Closed[] = [];
  private liveSig = '';

  private cb: BufferCallbacks;
  private silenceMs: number;
  private now: () => number;
  /** A finalized row that keeps growing within this window is extended instead of split. */
  private reopenMs = 8000;

  constructor(cb: BufferCallbacks, silenceMs = 1800, now: () => number = Date.now) {
    this.cb = cb;
    this.silenceMs = silenceMs;
    this.now = now;
  }

  ingest(rows: CaptionRow[]): void {
    const t = this.now();
    for (const r of rows) {
      const text = clean(r.text);
      const speaker = clean(r.speaker) || unknownSpeaker();
      if (!text) continue;
      let st = this.keys.get(r.key);
      if (!st) {
        st = { seenAt: t };
        this.keys.set(r.key, st);
        const dup = this.findRecent(speaker, text);
        if (dup) {
          // Re-mounted old row: adopt the existing utterance instead of duplicating it.
          st.closed = { ...dup, raw: text, base: '' };
          continue;
        }
      }
      st.seenAt = t;
      this.update(st, speaker, text, t);
    }
    this.emitLive();
  }

  private update(st: KeyState, speaker: string, text: string, t: number) {
    if (st.open) {
      const merged = mergeText(st.open.raw, text);
      if (merged !== st.open.raw) {
        st.open.raw = merged;
        st.open.changedAt = t;
      }
      if (!isUnknownSpeaker(speaker)) st.open.speaker = speaker;
      return;
    }
    const c = st.closed;
    if (!c) {
      st.open = { id: makeId(t), speaker, raw: text, base: '', firstAt: t, changedAt: t };
      return;
    }
    const nc = norm(c.raw);
    const nt = norm(text);
    if (nt === nc || nc.includes(nt)) {
      // Same content (maybe re-punctuated). Re-emit only if the visible wording changed.
      if (nt === nc && text !== c.raw && !c.base) this.reemit(c, text);
      return;
    }
    const merged = mergeText(c.raw, text);
    const d = delta(c.raw, merged);
    const isGrowth = Boolean(d) && d !== clean(merged); // new words after an overlap with what we saved
    if (isGrowth) {
      if (t - c.at < this.reopenMs) {
        // Short pause: keep it as one utterance (same id, storage replaces it).
        this.recent = this.recent.filter((r) => r !== c);
        st.open = { id: c.id, speaker: c.speaker, raw: merged, base: c.base, firstAt: c.firstAt, changedAt: t };
      } else {
        st.open = { id: makeId(t), speaker, raw: merged, base: c.raw, firstAt: t, changedAt: t };
      }
      return;
    }
    if (similarity(nc, nt) >= 0.6) {
      // Platform revised the words of an utterance we already saved.
      this.reemit(c, c.base ? delta(c.base, text) || c.text : text);
      c.raw = text;
      return;
    }
    // Unrelated content reusing the same DOM node.
    st.open = { id: makeId(t), speaker, raw: text, base: '', firstAt: t, changedAt: t };
  }

  private reemit(c: Closed, text: string) {
    const tx = clean(text);
    if (!tx || tx === c.text) return;
    c.text = tx;
    this.cb.onFinal({ id: c.id, speaker: c.speaker, text: tx, timestamp: c.firstAt, isFinal: true });
  }

  private findRecent(speaker: string, text: string): Closed | undefined {
    const nt = norm(text);
    if (nt.split(' ').length < 3) return undefined; // too short to be sure
    for (let i = this.recent.length - 1; i >= 0; i--) {
      const c = this.recent[i];
      if (c.speaker !== speaker && !isUnknownSpeaker(speaker)) continue;
      const nr = norm(c.base ? `${c.base} ${c.text}` : c.raw);
      if (nr === nt || nr.includes(nt) || (nt.length > 20 && similarity(nr, nt) >= 0.9)) return c;
    }
    return undefined;
  }

  /** Finalize rows that went quiet. Call every ~500 ms. */
  tick(): void {
    const t = this.now();
    let changed = false;
    for (const [key, st] of this.keys) {
      if (st.open && t - st.open.changedAt >= this.silenceMs) {
        this.close(st);
        changed = true;
      }
      if (!st.open && t - st.seenAt > 5 * 60_000) this.keys.delete(key);
    }
    if (changed) this.emitLive();
  }

  private close(st: KeyState) {
    const o = st.open!;
    st.open = undefined;
    const text = o.base ? delta(o.base, o.raw) : clean(o.raw);
    if (!text) {
      st.closed = st.closed ? { ...st.closed, raw: o.raw } : undefined;
      return;
    }
    const c: Closed = { id: o.id, speaker: o.speaker, raw: o.raw, base: o.base, text, firstAt: o.firstAt, at: this.now() };
    st.closed = c;
    this.recent.push(c);
    if (this.recent.length > 60) this.recent.shift();
    this.cb.onFinal({ id: c.id, speaker: c.speaker, text, timestamp: c.firstAt, isFinal: true });
  }

  /** Finalize everything (pause, end of call). */
  flush(): void {
    for (const st of this.keys.values()) if (st.open) this.close(st);
    this.emitLive();
  }

  reset(): void {
    this.keys.clear();
    this.recent = [];
    this.emitLive();
  }

  private emitLive() {
    if (!this.cb.onLive) return;
    const open: Utterance[] = [];
    for (const st of this.keys.values()) {
      const o = st.open;
      if (!o) continue;
      const text = o.base ? delta(o.base, o.raw) : o.raw;
      if (text) open.push({ id: o.id, speaker: o.speaker, text, timestamp: o.firstAt, isFinal: false });
    }
    open.sort((a, b) => a.timestamp - b.timestamp);
    const sig = open.map((u) => `${u.id}:${u.text.length}`).join('|');
    if (sig === this.liveSig) return;
    this.liveSig = sig;
    this.cb.onLive(open);
  }
}
