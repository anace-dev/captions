import { Fragment, type ComponentChildren, type VNode } from 'preact';
import { useEffect } from 'preact/hooks';
import type { BroadcastEvent } from '../shared/messages';
import { initials } from '../shared/format';
import type { AppSettings } from '../shared/types';
import { getLang, setLang } from '../shared/i18n';

/** Brand wordmark: "captions_" in mono with the accent cursor, "by anace.dev" below. */
export function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span class={`wordmark ${size}`} aria-label="Captions by anace.dev">
      <span class="wm-name" aria-hidden="true">
        captions<span class="wm-cursor">_</span>
      </span>
      <span class="wm-by" aria-hidden="true">
        by anace.dev
      </span>
    </span>
  );
}

/** Neutral square avatar with mono initials (anace system: no per-speaker colours). */
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span class="av" style={{ width: size, height: size, fontSize: size < 26 ? 9.5 : 10.5 }} title={name}>
      {initials(name)}
    </span>
  );
}

export function PlatformMark({ platform, size = 16 }: { platform: string; size?: number }) {
  if (platform === 'teams')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Teams">
        <rect x="2" y="5" width="13" height="14" rx="3" fill="#5B5FC7" />
        <path d="M5.5 9h6M8.5 9v7" stroke="#fff" stroke-width="1.8" stroke-linecap="round" />
        <circle cx="18.5" cy="7.5" r="2.5" fill="#7B83EB" />
        <path d="M16 11h5a1 1 0 0 1 1 1v3.5a3.5 3.5 0 0 1-6 2.4z" fill="#7B83EB" />
      </svg>
    );
  if (platform === 'meet')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Meet">
        <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H14v14H5.5A2.5 2.5 0 0 1 3 16.5z" fill="#00AC47" />
        <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H8v14H5.5A2.5 2.5 0 0 1 3 16.5z" fill="#0066DA" opacity=".9" />
        <path d="M14 9.5l5.5-3.8c.7-.5 1.5 0 1.5.8v11c0 .8-.8 1.3-1.5.8L14 14.5z" fill="#00832D" />
        <path d="M8 5h6v4.5H8z" fill="#FFBA00" />
      </svg>
    );
  return <span class="dot" />;
}

/** Subscribe to service-worker broadcasts. */
export function useBroadcast(fn: (e: BroadcastEvent) => void, deps: unknown[] = []) {
  useEffect(() => {
    const l = (msg: unknown) => {
      if (msg && typeof msg === 'object' && 'event' in msg) fn(msg as BroadcastEvent);
    };
    chrome.runtime.onMessage.addListener(l);
    return () => chrome.runtime.onMessage.removeListener(l);
  }, deps);
}

export function applyTheme(theme: AppSettings['theme']) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

/** Sets the UI language for this page. Call before rendering with new settings. */
export function applyLanguage(lang: AppSettings['language'] | undefined) {
  setLang(lang);
  document.documentElement.lang = getLang();
}

/* ---------- minimal, safe markdown (headings, lists, bold, italics, code) ---------- */

function inline(text: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks: VNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  let k = 0;
  const flushPara = () => {
    if (para.length) blocks.push(<p key={k++}>{inline(para.join(' '))}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(list.ordered ? <ol key={k++}>{items}</ol> : <ul key={k++}>{items}</ul>);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      blocks.push(<h4 key={k++}>{inline(h[2])}</h4>);
    } else if (ul || ol) {
      flushPara();
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((ul ?? ol)![1]);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return <div class="md">{blocks.length ? blocks : <Fragment />}</div>;
}
