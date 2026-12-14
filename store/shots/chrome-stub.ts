/**
 * Fake `chrome.*` for rendering the real Studio/popup/widget outside the extension,
 * with demo data. Used only to take Chrome Web Store screenshots (npm run store:shots).
 */
import { normalizeSettings } from '../../src/shared/settings';
import type { AppSettings, TabCapture } from '../../src/shared/types';
import { demoMeetings } from './demo-data';

const params = new URLSearchParams(location.search);
export const LANG = params.get('lang') === 'pt-BR' ? 'pt-BR' : 'en';
const pt = LANG === 'pt-BR';

const meetings = demoMeetings(LANG);
let settings: AppSettings = normalizeSettings({
  language: LANG,
  theme: params.get('theme') ?? 'light',
  activeProvider: 'anthropic',
  providers: { anthropic: { apiKey: 'demo-key', model: 'claude-sonnet-5-5' } },
  googleDrive: {
    enabled: true,
    accessToken: 'demo',
    tokenExpiresAt: Date.now() + 3600_000,
    userEmail: 'you@example.com',
    userName: pt ? 'Você' : 'You',
    folderName: 'Captions',
    projectFolders: [pt ? 'Geral' : 'General', 'Product', 'Acme'],
    defaultProjectFolder: pt ? 'Geral' : 'General',
    rules: [
      { id: 'r1', pattern: '[Acme]', folder: 'Acme', upload: 'auto', export: 'manual', enabled: true },
      { id: 'r2', pattern: 'Roadmap', folder: 'Product', upload: 'inherit', export: 'inherit', enabled: true },
    ],
  },
});

const capture: TabCapture = {
  meetingId: 'live',
  tabId: 1,
  status: 'recording',
  platform: 'meet',
  title: meetings[0].title,
  startedAt: Date.now() - 9 * 60_000,
  utteranceCount: 7,
  url: 'https://meet.google.com/abc-defg-hij',
};

const meta = (m: (typeof meetings)[number]) => {
  const { transcript: _t, ...rest } = m;
  return rest;
};

const handlers: Record<string, (p: any) => unknown> = {
  'settings/get': () => settings,
  'settings/save': (p) => (settings = normalizeSettings({ ...settings, ...p })),
  'meeting/list': () => meetings.map(meta),
  'meeting/get': (p) => meetings.find((m) => m.id === p.id) ?? null,
  'capture/all': () => (params.get('live') ? [capture] : []),
  'capture/current': () => capture,
};

const g = globalThis as any;
g.chrome = {
  runtime: {
    id: 'demo',
    sendMessage: async (msg: { type: string; payload: unknown }) => {
      const h = handlers[msg.type];
      return h ? { ok: true, data: h(msg.payload) } : { ok: true, data: null };
    },
    onMessage: { addListener() {}, removeListener() {} },
    getManifest: () => ({ version: '2.0.0' }),
    getURL: (p: string) => p,
  },
  storage: {
    local: { get: async () => ({ transcoder_settings: settings }), set: async () => {} },
    session: { get: async () => ({}), set: async () => {} },
    onChanged: { addListener() {}, removeListener() {} },
  },
  tabs: {
    query: async () => [{ id: 1, url: capture.url, title: capture.title }],
    sendMessage: async () => {},
    create: async () => {},
  },
  permissions: { contains: async () => true, request: async () => true },
  identity: { getRedirectURL: () => 'https://<extension-id>.chromiumapp.org/' },
};

/** `?click=Text` clicks the first button/tab with that text once the app rendered; `?scroll=selector` scrolls to it. */
const click = params.get('click');
const scroll = params.get('scroll');
if (click || scroll) {
  let tries = 0;
  const t = setInterval(() => {
    tries++;
    if (click) {
      const el = [...document.querySelectorAll<HTMLElement>('button, a, [role=tab]')].find(
        (b) => b.textContent?.trim().toLowerCase().startsWith(click.toLowerCase()),
      );
      if (el) {
        el.click();
        clearInterval(t);
      }
    } else if (scroll) {
      const el = document.querySelector(scroll);
      if (el) {
        el.scrollIntoView({ block: 'start' });
        clearInterval(t);
      }
    }
    if (tries > 50) clearInterval(t);
  }, 100);
}
