import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '../ui/fonts';
import '../ui/base.css';
import './popup.css';
import { send } from '../shared/messages';
import { Icon } from '../ui/icons';
import { PlatformMark, Wordmark, applyLanguage, applyTheme, useBroadcast } from '../ui/common';
import { t } from './main.i18n';
import { dayLabel, clock, duration, elapsed, meetingDuration } from '../shared/format';
import type { AppSettings, MeetingMeta, TabCapture } from '../shared/types';

const MEETING_HOST = /^https:\/\/(meet\.google\.com|([a-z0-9-]+\.)*teams\.(microsoft\.com|cloud\.microsoft|live\.com))\//i;

const status = (): Record<string, { label: string; dot: string; hint: string }> => ({
  recording: { label: t('stRecording'), dot: 'rec', hint: t('stRecordingHint') },
  'waiting-captions': { label: t('stWaiting'), dot: 'warn', hint: t('stWaitingHint') },
  paused: { label: t('stPaused'), dot: '', hint: t('stPausedHint') },
  saving: { label: t('stSaving'), dot: 'ok', hint: t('stSavingHint') },
});

function aiReady(s: AppSettings) {
  const p = s.activeProvider;
  if (p === 'ollama') return true;
  if (p === 'openai-compatible') return !!s.providers[p].baseUrl;
  return !!s.providers[p].apiKey;
}

function Popup({ initial }: { initial: AppSettings | null }) {
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null);
  const [cap, setCap] = useState<TabCapture | null>(null);
  const [recent, setRecent] = useState<MeetingMeta[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(initial);
  const [now, setNow] = useState(Date.now());

  const load = async () => {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    setTab(t ?? null);
    setCap(t?.id !== undefined ? await send('capture/current', { tabId: t.id }) : null);
    setRecent((await send('meeting/list')).filter((m) => m.endedAt).slice(0, 4));
  };

  useEffect(() => {
    void load();
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  useBroadcast((e) => {
    if (e.event === 'settings-changed') {
      void send('settings/get').then((s) => {
        applyTheme(s.theme);
        applyLanguage(s.language);
        setSettings(s);
      });
      return;
    }
    void load();
  });

  const studio = (meetingId?: string, view?: 'settings') => {
    void send('ui/open-studio', { meetingId, view });
    window.close();
  };
  const showWidget = async () => {
    if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, { cmd: 'show-widget' }).catch(() => {});
    window.close();
  };

  const onMeetingSite = !!tab?.url && MEETING_HOST.test(tab.url);
  const st = cap ? status()[cap.status] : null;

  return (
    <div class="pop">
      <header class="pop-head">
        <Wordmark size="sm" />
        <span class="grow" />
        <button class="ib sm" title={t('settings')} onClick={() => studio(undefined, 'settings')}>
          <Icon name="settings" />
        </button>
      </header>

      {cap && st ? (
        <section class="live">
          <div class="live-top">
            <span class={`dot ${st.dot}`} />
            <span class="live-label">{st.label}</span>
            <span class="grow" />
            <span class="num live-time">{elapsed(now - cap.startedAt)}</span>
          </div>
          <div class="live-title">
            <PlatformMark platform={cap.platform} size={16} />
            <span>{cap.title}</span>
          </div>
          <div class="live-meta muted">
            {t('lines', { n: cap.utteranceCount })} · {st.hint}
          </div>
          <div class="live-actions">
            <button class="btn sm" onClick={showWidget}>
              <Icon name="list" size={14} /> {t('showPanel')}
            </button>
            <button class="btn sm primary" onClick={() => studio(cap.meetingId)}>
              <Icon name="external" size={14} /> {t('openInStudio')}
            </button>
          </div>
        </section>
      ) : (
        <section class="idle">
          <div class="idle-icon">
            <Icon name={onMeetingSite ? 'captions' : 'wave'} size={20} />
          </div>
          <div>
            <strong>{onMeetingSite ? t('readyTitle') : t('noMeetingTitle')}</strong>
            <p class="muted">
              {onMeetingSite
                ? t('readyBody')
                : t('noMeetingBody')}
            </p>
          </div>
        </section>
      )}

      {settings && !aiReady(settings) && (
        <button class="setup" onClick={() => studio(undefined, 'settings')}>
          <Icon name="sparkles" size={15} />
          <span>{t('connectAi')}</span>
          <Icon name="chevronRight" size={14} />
        </button>
      )}

      <section class="recent">
        <div class="recent-head">
          <h3>{t('recent')}</h3>
          <button class="link" onClick={() => studio()}>
            {t('seeAll')}
          </button>
        </div>
        {recent.length === 0 && <p class="faint empty">{t('emptyRecent')}</p>}
        {recent.map((m) => (
          <button class="row" key={m.id} onClick={() => studio(m.id)}>
            <PlatformMark platform={m.platform} size={18} />
            <span class="row-main">
              <span class="row-title">{m.title}</span>
              <span class="row-meta faint num">
                {dayLabel(m.startedAt)} · {clock(m.startedAt)} · {duration(meetingDuration(m))}
              </span>
            </span>
            {m.summary && <Icon name="sparkles" size={13} class="row-ai" />}
          </button>
        ))}
      </section>

      <footer class="pop-foot">
        <button class="btn block" onClick={() => studio()}>
          <Icon name="grid" size={15} /> {t('openStudio')}
        </button>
      </footer>
    </div>
  );
}

async function boot() {
  let s: AppSettings | null = null;
  try {
    s = await send('settings/get');
    applyTheme(s.theme);
    applyLanguage(s.language);
  } catch {
    applyLanguage(undefined);
  }
  render(<Popup initial={s} />, document.getElementById('app')!);
}

void boot();
