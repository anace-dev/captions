import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../ui/fonts';
import '../ui/base.css';
import './studio.css';
import { send } from '../shared/messages';
import type { AppSettings, MeetingMeta, TabCapture } from '../shared/types';
import { clock, dayLabel, duration, meetingDuration } from '../shared/format';
import { Icon } from '../ui/icons';
import { PlatformMark, Wordmark, applyLanguage, applyTheme, useBroadcast } from '../ui/common';
import { tr } from '../shared/i18n';
import { DialogHost, Toasts } from './kit';
import { Overview } from './Overview';
import { MeetingView } from './MeetingView';
import { SettingsView } from './Settings';

type Route = { name: 'home' } | { name: 'meeting'; id: string } | { name: 'settings'; section?: string };

function parse(hash: string): Route {
  const m = hash.match(/^#\/m\/(.+)$/);
  if (m) return { name: 'meeting', id: decodeURIComponent(m[1]) };
  const s = hash.match(/^#\/settings(?:\/(\w+))?/);
  if (s) return { name: 'settings', section: s[1] };
  return { name: 'home' };
}

export const go = (hash: string) => {
  location.hash = hash;
};

function App() {
  const [route, setRoute] = useState<Route>(parse(location.hash));
  const [meetings, setMeetings] = useState<MeetingMeta[] | null>(null);
  const [captures, setCaptures] = useState<TabCapture[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [q, setQ] = useState('');
  const [rev, setRev] = useState(0);

  const loadList = async () => setMeetings(await send('meeting/list'));
  const loadCaptures = async () => setCaptures(await send('capture/all'));

  useEffect(() => {
    const on = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', on);
    void loadList();
    void loadCaptures();
    send('settings/get').then((s) => {
      applyLanguage(s.language);
      applyTheme(s.theme);
      setSettings(s);
    });
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useBroadcast((e) => {
    if (e.event === 'captures-changed') void loadCaptures();
    // e.g. a rule created from the upload dialog: keep every view on the stored settings.
    if (e.event === 'settings-changed')
      void send('settings/get').then((s) => {
        applyLanguage(s.language);
        applyTheme(s.theme);
        setSettings(s);
      });
    if (e.event === 'meetings-changed') {
      void loadList();
      setRev((r) => r + 1);
    }
  });

  // Refresh the live meeting view periodically while a capture is running.
  useEffect(() => {
    if (!captures.length) return;
    const t = setInterval(() => setRev((r) => r + 1), 4000);
    return () => clearInterval(t);
  }, [captures.length]);

  const onSettings = (s: AppSettings) => {
    applyLanguage(s.language);
    applyTheme(s.theme);
    setSettings(s);
  };

  const liveIds = useMemo(() => new Set(captures.map((c) => c.meetingId)), [captures]);

  const filtered = useMemo(() => {
    if (!meetings) return [];
    const n = q.trim().toLowerCase();
    return n ? meetings.filter((m) => `${m.title} ${m.summary ?? ''}`.toLowerCase().includes(n)) : meetings;
  }, [meetings, q]);

  const groups = useMemo(() => {
    const out: { label: string; items: MeetingMeta[] }[] = [];
    for (const m of filtered) {
      const label = dayLabel(m.startedAt);
      const g = out[out.length - 1];
      if (g?.label === label) g.items.push(m);
      else out.push({ label, items: [m] });
    }
    return out;
    // Day labels ("Today", weekdays) depend on the interface language.
  }, [filtered, settings?.language]);

  return (
    <div class="shell">
      <aside class="side">
        <div class="side-brand">
          <Wordmark />
        </div>

        <nav class="side-nav">
          <a href="#/" class={route.name === 'home' ? 'on' : ''}>
            <Icon name="grid" /> {tr('Overview', 'Visão geral')}
          </a>
          <a href="#/settings" class={route.name === 'settings' ? 'on' : ''}>
            <Icon name="settings" /> {tr('Settings', 'Configurações')}
          </a>
        </nav>

        <div class="side-search">
          <Icon name="search" size={15} />
          <input
            class="input"
            placeholder={tr('Search meetings', 'Buscar reuniões')}
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
            aria-label={tr('Search meetings', 'Buscar reuniões')}
          />
        </div>

        <div class="side-list scroll">
          {meetings === null && <div class="side-empty faint">{tr('Loading…', 'Carregando…')}</div>}
          {meetings?.length === 0 && (
            <div class="side-empty faint">
              {tr('No meetings yet. Join a Meet or Teams call with captions turned on.', 'Nenhuma reunião ainda. Entre numa chamada no Meet ou Teams com as legendas ativas.')}
            </div>
          )}
          {meetings && meetings.length > 0 && filtered.length === 0 && <div class="side-empty faint">{tr('Nothing found for “{q}”.', 'Nada encontrado para “{q}”.', { q })}</div>}
          {groups.map((g) => (
            <div key={g.label}>
              <div class="side-day">{g.label}</div>
              {g.items.map((m) => (
                <a
                  key={m.id}
                  href={`#/m/${encodeURIComponent(m.id)}`}
                  class={`side-item ${route.name === 'meeting' && route.id === m.id ? 'on' : ''}`}
                >
                  <PlatformMark platform={m.platform} size={16} />
                  <span class="side-item-main">
                    <span class="side-item-title">{m.title}</span>
                    <span class="side-item-meta num">
                      {clock(m.startedAt)} · {liveIds.has(m.id) ? tr('live', 'ao vivo') : duration(meetingDuration(m))}
                    </span>
                  </span>
                  {liveIds.has(m.id) ? (
                    <span class="dot rec" />
                  ) : (
                    <span class="side-badges">
                      {m.summary && <Icon name="sparkles" size={13} class="side-ai" aria-label={tr('Has an AI summary', 'Tem resumo de IA')} />}
                      {m.googleDriveUrl ? (
                        <span class="side-drive done" title={tr('In Google Drive', 'No Google Drive') + (m.googleDriveFolderPath ? `: ${m.googleDriveFolderPath}` : '')}>
                          <Icon name="cloudDone" size={14} aria-label={tr('Uploaded to Google Drive', 'Enviada ao Google Drive')} />
                        </span>
                      ) : settings?.googleDrive.enabled ? (
                        <span class="side-drive" title={tr('Not in Google Drive yet', 'Ainda não está no Google Drive')}>
                          <Icon name="cloudOff" size={14} aria-label={tr('Not uploaded to Google Drive yet', 'Ainda não enviada ao Google Drive')} />
                        </span>
                      ) : null}
                    </span>
                  )}
                </a>
              ))}
            </div>
          ))}
        </div>
      </aside>

      <main class="main scroll">
        {route.name === 'home' && <Overview meetings={meetings ?? []} captures={captures} settings={settings} />}
        {route.name === 'meeting' && (
          <MeetingView
            key={route.id}
            id={route.id}
            rev={rev}
            live={liveIds.has(route.id)}
            others={meetings ?? []}
            settings={settings}
          />
        )}
        {route.name === 'settings' && settings && <SettingsView settings={settings} onChange={onSettings} section={route.section} />}
      </main>

      <DialogHost />
      <Toasts />
    </div>
  );
}

render(<App />, document.getElementById('app')!);
