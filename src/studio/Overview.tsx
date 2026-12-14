import { useMemo } from 'preact/hooks';
import type { AppSettings, MeetingMeta, TabCapture } from '../shared/types';
import { PLATFORM_LABEL, clock, dayLabel, duration, elapsed, meetingDuration } from '../shared/format';
import { Icon, type IconName } from '../ui/icons';
import { PlatformMark } from '../ui/common';
import { locale, tr } from '../shared/i18n';

function aiReady(s: AppSettings | null) {
  if (!s) return true;
  const p = s.activeProvider;
  if (p === 'ollama') return true;
  if (p === 'openai-compatible') return !!s.providers[p].baseUrl;
  return !!s.providers[p].apiKey;
}

function Stat({ icon, label, value, sub }: { icon: IconName; label: string; value: string; sub?: string }) {
  return (
    <div class="stat">
      <div class="stat-icon">
        <Icon name={icon} size={16} />
      </div>
      <div class="stat-label">{label}</div>
      <div class="stat-value num">{value}</div>
      {sub && <div class="stat-sub faint">{sub}</div>}
    </div>
  );
}

export function Overview({ meetings, captures, settings }: { meetings: MeetingMeta[]; captures: TabCapture[]; settings: AppSettings | null }) {
  const stats = useMemo(() => {
    const done = meetings.filter((m) => m.endedAt);
    const totalMs = done.reduce((a, m) => a + meetingDuration(m), 0);
    const weekAgo = Date.now() - 7 * 86_400_000;
    const week = done.filter((m) => m.startedAt >= weekAgo);
    const actions = done.reduce((a, m) => a + (m.actionItems?.length ?? 0), 0);
    const utts = done.reduce((a, m) => a + (m.utteranceCount ?? 0), 0);
    return { count: done.length, totalMs, week: week.length, weekMs: week.reduce((a, m) => a + meetingDuration(m), 0), actions, utts };
  }, [meetings]);

  const recent = meetings.filter((m) => m.endedAt).slice(0, 6);
  const hours = stats.totalMs / 3_600_000;
  const needsAi = !aiReady(settings);
  const needsDrive = settings && !settings.googleDrive.enabled;

  return (
    <div class="page">
      <header class="page-head">
        <div>
          <h1>{tr('Overview', 'Visão geral')}</h1>
          <p class="muted">{tr('Everything transcribed is saved in this browser.', 'Tudo o que foi transcrito fica salvo neste navegador.')}</p>
        </div>
      </header>

      {captures.map((c) => (
        <a class="live-card" key={c.meetingId} href={`#/m/${encodeURIComponent(c.meetingId)}`}>
          <span class={`dot ${c.status === 'recording' ? 'rec' : c.status === 'waiting-captions' ? 'warn' : 'ok'}`} />
          <div class="live-card-main">
            <div class="live-card-kicker">
              {c.status === 'recording'
                ? tr('Transcribing now', 'Transcrevendo agora')
                : c.status === 'waiting-captions'
                  ? tr('In the call — captions off', 'Na chamada — legendas desligadas')
                  : tr('Saving', 'Salvando')}
            </div>
            <div class="live-card-title">{c.title}</div>
          </div>
          <div class="live-card-meta num">
            <span>{elapsed(Date.now() - c.startedAt)}</span>
            <span class="faint">{tr('{n} lines', '{n} falas', { n: c.utteranceCount })}</span>
          </div>
          <Icon name="chevronRight" />
        </a>
      ))}

      <div class="stats">
        <Stat icon="list" label={tr('Meetings', 'Reuniões')} value={String(stats.count)} sub={tr('{n} lines', '{n} falas', { n: stats.utts.toLocaleString(locale()) })} />
        <Stat
          icon="clock"
          label={tr('Time transcribed', 'Tempo transcrito')}
          value={hours >= 1 ? `${hours.toLocaleString(locale(), { maximumFractionDigits: 1 })} h` : stats.totalMs ? duration(stats.totalMs) : '0 min'}
        />
        <Stat icon="refresh" label={tr('Last 7 days', 'Últimos 7 dias')} value={String(stats.week)} sub={stats.week ? duration(stats.weekMs) : undefined} />
        <Stat icon="flag" label={tr('Action items extracted', 'Ações extraídas')} value={String(stats.actions)} sub={tr('by AI', 'pela IA')} />
      </div>

      {settings?.googleDrive.enabled && settings.googleDrive.needsReconnect && (
        <a class="setup-card warn" href="#/settings/drive" style={{ marginTop: 16 }}>
          <div class="setup-icon">
            <Icon name="cloud" />
          </div>
          <div>
            <strong>{tr('Reconnect Google Drive', 'Reconecte o Google Drive')}</strong>
            <p class="muted">
              {tr('Google asked you to sign in again.', 'O Google pediu um novo login.')}{' '}
              {(() => {
                const n = meetings.filter((m) => m.endedAt && !m.googleDriveUrl && m.utteranceCount > 0).length;
                return n
                  ? n === 1
                    ? tr('1 meeting is waiting to be uploaded.', '1 reunião aguarda envio.')
                    : tr('{n} meetings are waiting to be uploaded.', '{n} reuniões aguardam envio.', { n })
                  : '';
              })()}
            </p>
          </div>
          <Icon name="chevronRight" />
        </a>
      )}

      {(needsAi || needsDrive) && (
        <section class="setup-grid">
          {needsAi && (
            <a class="setup-card" href="#/settings/ai">
              <div class="setup-icon accent">
                <Icon name="sparkles" />
              </div>
              <div>
                <strong>{tr('Connect an AI', 'Conecte uma IA')}</strong>
                <p class="muted">
                  {tr(
                    'Use your OpenAI, Anthropic or Gemini key — or a local model in Ollama — for summaries, decisions and action items.',
                    'Use sua chave da OpenAI, Anthropic, Gemini — ou um modelo local no Ollama — para resumos, decisões e ações.',
                  )}
                </p>
              </div>
              <Icon name="chevronRight" />
            </a>
          )}
          {needsDrive && (
            <a class="setup-card" href="#/settings/drive">
              <div class="setup-icon">
                <Icon name="cloud" />
              </div>
              <div>
                <strong>{tr('Back up to Google Drive', 'Backup no Google Drive')}</strong>
                <p class="muted">{tr('Send each meeting to a folder of yours, organized by date. Optional.', 'Envie cada reunião para uma pasta sua, organizada por data. Opcional.')}</p>
              </div>
              <Icon name="chevronRight" />
            </a>
          )}
        </section>
      )}

      <section>
        <h2 class="section-title">{tr('Recent', 'Recentes')}</h2>
        {recent.length === 0 ? (
          <div class="empty-state">
            <div class="empty-art">
              <Icon name="captions" size={28} />
            </div>
            <h3>{tr('Your first transcript starts on its own', 'Sua primeira transcrição começa sozinha')}</h3>
            <ol class="steps">
              <li>{tr('Join a call in Google Meet or Microsoft Teams (in the browser).', 'Entre numa chamada no Google Meet ou no Microsoft Teams (navegador).')}</li>
              <li>
                {tr('Turn on captions —', 'Ative as legendas —')} <span class="kbd">Shift</span> + <span class="kbd">C</span>{' '}
                {tr('in Meet, or More → Language and speech → Captions in Teams.', 'no Meet, ou Mais → Idioma e fala → Legendas no Teams.')}
              </li>
              <li>{tr('The Captions panel shows up in the corner and saves every line. Nobody else sees it.', 'O painel do Captions aparece no canto e salva cada fala. Ninguém mais vê.')}</li>
            </ol>
          </div>
        ) : (
          <div class="cards">
            {recent.map((m) => (
              <a class="mcard" key={m.id} href={`#/m/${encodeURIComponent(m.id)}`}>
                <div class="mcard-top">
                  <PlatformMark platform={m.platform} size={16} />
                  <span class="faint">{PLATFORM_LABEL[m.platform]}</span>
                  <span class="grow" />
                  <span class="faint num">
                    {dayLabel(m.startedAt)}, {clock(m.startedAt)}
                  </span>
                </div>
                <h3 class="mcard-title">{m.title}</h3>
                <p class="mcard-summary">{m.summary ? m.summary.replace(/[#*_`>-]/g, '').slice(0, 180) : tr('No summary yet.', 'Sem resumo ainda.')}</p>
                <div class="mcard-foot faint num">
                  <span>
                    <Icon name="clock" size={13} /> {duration(meetingDuration(m))}
                  </span>
                  <span>
                    <Icon name="message" size={13} /> {tr('{n} lines', '{n} falas', { n: m.utteranceCount })}
                  </span>
                  {!!m.actionItems?.length && (
                    <span>
                      <Icon name="flag" size={13} /> {tr('{n} actions', '{n} ações', { n: m.actionItems.length })}
                    </span>
                  )}
                  {m.googleDriveUrl && (
                    <span>
                      <Icon name="cloud" size={13} /> Drive
                    </span>
                  )}
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
