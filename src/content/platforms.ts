import type { Platform } from '../shared/types';
import { unknownSpeaker, type CaptionRow } from './caption-buffer';
import { tr } from '../shared/i18n';
import { isGenericMeetTitle, isGenericTeamsTitle, meetTitleFromDocTitle, teamsTitleFromDocTitle } from './titles';

/**
 * Platform adapters. Each one answers four questions cheaply:
 * are we in a call, where is the caption container, what rows does it show, and how is the
 * meeting called. Only the caption container is observed (v1 observed the whole <body>).
 */
export interface PlatformAdapter {
  id: Platform;
  inCall(): boolean;
  captionsRoot(): HTMLElement | null;
  readRows(root: HTMLElement): CaptionRow[];
  title(): string;
  /** True for placeholder titles that should be replaced as soon as a real name appears. */
  isGenericTitle(t: string): boolean;
  userEmail(): string | null;
  isLeaveControl(el: Element): boolean;
  /** Tries to switch captions on. Returns false if the user has to do it manually. */
  enableCaptions(): boolean;
  /** How to turn captions on (user-visible, in the current UI language). */
  readonly captionsHelp: string;
}

/* ---------- shared helpers ---------- */

const keys = new WeakMap<Element, string>();
let keySeq = 0;
function rowKey(el: Element): string {
  let k = keys.get(el);
  if (!k) {
    k = `k${++keySeq}`;
    keys.set(el, k);
  }
  return k;
}

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function first<T extends Element = HTMLElement>(root: ParentNode, selectors: string[]): T | null {
  for (const s of selectors) {
    const el = root.querySelector<T>(s);
    if (el) return el;
  }
  return null;
}

function visible(el: Element): boolean {
  const r = (el as HTMLElement).getBoundingClientRect?.();
  return !r || r.width > 0 || r.height > 0;
}

const LEAVE_RE = /(leave|end)\s*(call|meeting)|sair da (chamada|reuni)|encerrar (chamada|reuni)|salir de la (llamada|reuni)|hang\s*up|desligar/i;
const CAPTION_LABEL_RE = /caption|legenda|subt[ií]tulo|untertitel|sous-titre/i;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;

function labelOf(el: Element): string {
  return `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('data-tooltip') ?? ''} ${el.getAttribute('title') ?? ''}`;
}

function cleanName(s: string): string {
  return s.replace(/[:：]\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function emailFrom(selectors: string): string | null {
  for (const el of document.querySelectorAll(selectors)) {
    const m = labelOf(el).match(EMAIL_RE);
    if (m) return m[0].toLowerCase();
  }
  return null;
}

let cachedRoot: HTMLElement | null = null;
function cached(find: () => HTMLElement | null): HTMLElement | null {
  if (cachedRoot?.isConnected && visible(cachedRoot)) return cachedRoot;
  cachedRoot = find();
  return cachedRoot;
}

/* ---------- Google Meet ---------- */

const meet: PlatformAdapter = {
  id: 'meet',
  get captionsHelp() {
    return tr('Click “CC” in the call toolbar or press Shift + C.', 'Clique em “CC” na barra da chamada ou use Shift + C.');
  },

  inCall() {
    if (document.querySelector('button[jsname="CQylAd"]')) return true;
    for (const b of document.querySelectorAll('button[aria-label]')) if (LEAVE_RE.test(labelOf(b))) return true;
    return false;
  },

  captionsRoot() {
    return cached(() => {
      for (const el of document.querySelectorAll<HTMLElement>('div[role="region"][aria-label]')) {
        if (CAPTION_LABEL_RE.test(el.getAttribute('aria-label') ?? '') && visible(el)) return el;
      }
      return first(document, ['div[jsname="dsyhDe"]', 'div[jsname="YSxPC"]', 'div.a4cQT', 'div[jscontroller="KPn5nb"]']);
    });
  },

  readRows(root) {
    // Each caption block holds an avatar, the speaker name and the text.
    let rows = Array.from(root.querySelectorAll<HTMLElement>('div.nMcdL, div[class*="nMcdL"]'));
    if (!rows.length) {
      const set = new Set<HTMLElement>();
      for (const img of root.querySelectorAll('img')) {
        let el: HTMLElement | null = img.parentElement;
        // climb until the element also contains caption text
        while (el && el !== root && (el.textContent ?? '').trim().length < 2) el = el.parentElement;
        while (el && el.parentElement && el.parentElement !== root && el.parentElement.querySelectorAll('img').length === 1) el = el.parentElement;
        if (el && el !== root) set.add(el);
      }
      rows = [...set];
    }
    if (!rows.length && text(root)) rows = [root];

    const out: CaptionRow[] = [];
    for (const row of rows) {
      const nameEl = first(row, ['.NWkf3b', '.KcIKyf', '.zs7LEd', '[class*="NWkf3b"]', '[class*="KcIKyf"]']);
      let speaker = cleanName(text(nameEl)) || cleanName(row.querySelector('img')?.getAttribute('alt') ?? '');
      const textEl = first(row, ['.ygicle', '.bh44bd', '.VbkSUe', '[class*="ygicle"]', '[class*="bh44bd"]']);
      let body = text(textEl);
      if (!body) {
        const lines = (row.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length >= 2) {
          speaker ||= cleanName(lines[0]);
          body = lines.slice(1).join(' ');
        } else body = lines[0] ?? '';
      }
      if (body) out.push({ key: rowKey(row), speaker: speaker || unknownSpeaker(), text: body });
    }
    return out;
  },

  title() {
    const t = text(document.querySelector('[data-meeting-title]'));
    if (t) return t;
    const fromTitle = meetTitleFromDocTitle(document.title);
    if (fromTitle) return fromTitle;
    const code = location.pathname.match(/[a-z]{3}-[a-z]{4}-[a-z]{3}/i)?.[0];
    return code ? `Meet ${code}` : 'Google Meet';
  },

  isGenericTitle: isGenericMeetTitle,

  userEmail: () => emailFrom('a[aria-label*="@"], [data-tooltip*="@"], [title*="@"]'),

  isLeaveControl(el) {
    const b = el.closest('button, [role="button"]');
    return !!b && (b.getAttribute('jsname') === 'CQylAd' || LEAVE_RE.test(labelOf(b)));
  },

  enableCaptions() {
    const btn =
      document.querySelector<HTMLElement>('button[jsname="r8qRAd"][aria-pressed="false"]') ??
      [...document.querySelectorAll<HTMLElement>('button[aria-pressed="false"][aria-label]')].find((b) => CAPTION_LABEL_RE.test(labelOf(b)));
    if (!btn) return false;
    btn.click();
    return true;
  },
};

/* ---------- Microsoft Teams ---------- */

const TEAMS_ROOTS = [
  '[data-tid="closed-caption-v2-virtual-list-content"]',
  '[data-tid="closed-caption-renderer-wrapper"]',
  '[data-tid="closed-captions-renderer"]',
  '[data-tid="closed-caption-v2-window-wrapper"]',
];
const TEAMS_ROWS = '[data-tid="closed-caption-chat-message"], .fui-ChatMessageCompact, [data-tid*="caption-chat-message"]';
const TEAMS_AUTHOR = ['[data-tid="author"]', '.ui-chat__message__author', '[data-tid*="author" i]', '[class*="author" i]'];
const TEAMS_TEXT = ['[data-tid="closed-caption-text"]', '.ui-chat__message__content', '[data-tid*="caption-text" i]'];

const teams: PlatformAdapter = {
  id: 'teams',
  get captionsHelp() {
    return tr(
      'In Teams: “More” (…) → Language and speech → Turn on live captions.',
      'No Teams: “Mais” (…) → Idioma e fala → Ativar legendas ao vivo.',
    );
  },

  inCall() {
    return !!document.querySelector(
      '#hangup-button, button[data-tid="hangup-main-btn"], button[data-tid*="hangup" i], button[id*="hangup" i], [data-tid="call-status-container-test-id"], [data-tid="calling-monitor"]',
    );
  },

  captionsRoot() {
    return cached(() => {
      const root = first(document, TEAMS_ROOTS);
      if (root) return root;
      for (const el of document.querySelectorAll<HTMLElement>('[role="region"][aria-label], [role="log"][aria-label]')) {
        if (CAPTION_LABEL_RE.test(el.getAttribute('aria-label') ?? '')) return el;
      }
      return null;
    });
  },

  readRows(root) {
    let rows = Array.from(root.querySelectorAll<HTMLElement>(TEAMS_ROWS));
    if (!rows.length) {
      rows = Array.from(root.querySelectorAll<HTMLElement>(TEAMS_TEXT.join(','))).map(
        (t) => (t.closest('[role="listitem"], .ui-chat__item') as HTMLElement | null) ?? t.parentElement?.parentElement ?? t,
      );
    }
    const out: CaptionRow[] = [];
    let lastSpeaker = '';
    for (const row of rows) {
      const body = text(first(row, TEAMS_TEXT));
      if (!body) continue;
      let speaker = cleanName(text(first(row, TEAMS_AUTHOR)));
      if (!speaker) {
        const av = row.querySelector('[role="img"][aria-label], img[alt], .fui-Avatar[aria-label]');
        speaker = cleanName(av?.getAttribute('aria-label') ?? av?.getAttribute('alt') ?? '');
      }
      // Teams groups consecutive lines of the same person under one author header.
      speaker ||= lastSpeaker || unknownSpeaker();
      lastSpeaker = speaker;
      out.push({ key: rowKey(row), speaker, text: body });
    }
    return out;
  },

  title() {
    const t = text(first(document, ['[data-tid="call-title"]', '[data-tid="meeting-title"]', '[data-tid="calling-header-title"]']));
    if (t && !isGenericTeamsTitle(t)) return t;
    return teamsTitleFromDocTitle(document.title) || tr('Teams meeting', 'Reunião no Teams');
  },

  isGenericTitle: isGenericTeamsTitle,

  userEmail: () => emailFrom('button[data-tid="me-control-avatar-trigger"], [data-tid*="me-control" i], [aria-label*="@"], img[alt*="@"]'),

  isLeaveControl(el) {
    const b = el.closest('button, [role="button"]');
    if (!b) return false;
    const id = `${b.id} ${b.getAttribute('data-tid') ?? ''}`;
    return /hangup/i.test(id) || LEAVE_RE.test(labelOf(b));
  },

  enableCaptions() {
    const btn = document.querySelector<HTMLElement>('#closed-captions-button, button[data-tid="closed-captions-button"]');
    if (!btn || btn.getAttribute('aria-checked') === 'true') return false;
    btn.click();
    return true;
  },
};

export function detectPlatform(): PlatformAdapter | null {
  const h = location.hostname;
  if (h === 'meet.google.com') return meet;
  if (/(^|\.)teams\.(microsoft\.com|cloud\.microsoft|live\.com)$/.test(h)) return teams;
  return null;
}
