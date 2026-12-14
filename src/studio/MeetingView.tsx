import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { send } from '../shared/messages';
import type { AppSettings, ExportFormat, Meeting, MeetingMeta, Utterance, UtteranceTag } from '../shared/types';
import { PLATFORM_LABEL, clock, dayLabel, duration, longDate, meetingDuration, speakerShares } from '../shared/format';
import { driveFolderPath, toMarkdown } from '../shared/export';
import { matchRule, newRule, resolveProjectFolder } from '../shared/settings';
import { Icon, type IconName } from '../ui/icons';
import { Avatar, Markdown, PlatformMark } from '../ui/common';
import { Menu, ask, toast } from './kit';
import { locale } from '../shared/i18n';
import { t, tagLabel } from './MeetingView.i18n';

type Tab = 'summary' | 'transcript' | 'chat';

type DrivePick = { folder: string; rule?: string };

/** Project folder chooser used by the "Enviar ao Drive" dialog, with a live path preview. */
function DriveFolderPicker({
  drive,
  meeting,
  initial,
  onPick,
}: {
  drive: AppSettings['googleDrive'];
  meeting: Meeting;
  initial: string;
  onPick: (v: unknown) => void;
}) {
  const rule = matchRule(drive.rules, meeting.title);
  const [folder, setFolder] = useState(initial);
  const [remember, setRemember] = useState(false);
  const [pattern, setPattern] = useState(meeting.title);
  const emit = (f: string, r: boolean, p: string) => onPick({ folder: f, rule: r && p.trim() ? p.trim() : undefined } satisfies DrivePick);
  useEffect(() => emit(initial, false, pattern), []);
  const choose = (v: string) => {
    setFolder(v);
    emit(v, remember, pattern);
  };
  return (
    <div class="drive-pick">
      <select class="select" value={folder} aria-label={t('projectFolder')} onChange={(e) => choose((e.target as HTMLSelectElement).value)}>
        {drive.projectFolders.map((f) => (
          <option value={f} key={f}>
            {f}
            {f === drive.defaultProjectFolder ? t('defaultSuffix') : ''}
          </option>
        ))}
      </select>
      <div class="field-hint mono">{t('myDrive')} / {driveFolderPath(meeting, drive, folder).join(' / ')} /</div>
      {rule && <div class="field-hint">{t('ruleSuggested', { pattern: rule.pattern })}</div>}
      {!rule && (
        <>
          <label class="drive-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                const v = (e.target as HTMLInputElement).checked;
                setRemember(v);
                emit(folder, v, pattern);
              }}
            />
            <span>{t('createRule')}</span>
          </label>
          {remember && (
            <input
              class="input"
              value={pattern}
              aria-label={t('titleContains')}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setPattern(v);
                emit(folder, true, v);
              }}
            />
          )}
        </>
      )}
      <div class="field-hint">{t('foldersHint')}</div>
    </div>
  );
}

const TAGS: { tag: UtteranceTag; icon: IconName }[] = [
  { tag: 'action-item', icon: 'flag' },
  { tag: 'decision', icon: 'decision' },
  { tag: 'question', icon: 'question' },
];

function aiReady(s: AppSettings | null) {
  if (!s) return false;
  const p = s.activeProvider;
  if (p === 'ollama') return true;
  if (p === 'openai-compatible') return !!s.providers[p].baseUrl;
  return !!s.providers[p].apiKey;
}

function highlight(text: string, q: string): ComponentChildren {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {highlight(text.slice(i + q.length), q)}
    </>
  );
}

/* ---------- summary ---------- */

function SummaryTab({ m, settings, busy, onAnalyze, onJump }: { m: Meeting; settings: AppSettings | null; busy: boolean; onAnalyze: () => void; onJump: (id: string) => void }) {
  const tagged = m.transcript.filter((u) => u.tags?.length);
  const has = m.summary || m.decisions?.length || m.actionItems?.length;
  const ready = aiReady(settings);

  if (!has)
    return (
      <div class="ai-empty">
        <div class="empty-art">
          <Icon name="sparkles" size={26} />
        </div>
        <h3>{t('emptyTitle')}</h3>
        <p class="muted">
          {ready
            ? t('emptyReady')
            : t('emptyNotReady')}
        </p>
        {ready ? (
          <button class="btn primary" disabled={busy || !m.transcript.length} onClick={onAnalyze}>
            <Icon name={busy ? 'refresh' : 'sparkles'} class={busy ? 'spin' : ''} /> {busy ? t('analyzing') : t('generateAi')}
          </button>
        ) : (
          <a class="btn primary" href="#/settings/ai">
            <Icon name="settings" /> {t('setupAi')}
          </a>
        )}
        {tagged.length > 0 && <Highlights items={tagged} onJump={onJump} />}
      </div>
    );

  return (
    <div class="summary">
      {m.summary && (
        <section class="panel">
          <div class="panel-head">
            <h3>{t('summary')}</h3>
            <button class="btn sm ghost" disabled={busy} onClick={onAnalyze} title={t('regenerateTitle')}>
              <Icon name="refresh" size={14} class={busy ? 'spin' : ''} /> {busy ? t('analyzing') : t('regenerate')}
            </button>
          </div>
          <Markdown text={m.summary} />
        </section>
      )}
      <div class="summary-cols">
        <section class="panel">
          <div class="panel-head">
            <h3>
              <span class="h-ico decision">
                <Icon name="decision" size={13} />
              </span>
              {t('decisions')}
            </h3>
            <span class="count">{m.decisions?.length ?? 0}</span>
          </div>
          {m.decisions?.length ? (
            <ul class="list">
              {m.decisions.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ) : (
            <p class="faint">{t('noDecisions')}</p>
          )}
        </section>
        <section class="panel">
          <div class="panel-head">
            <h3>
              <span class="h-ico action">
                <Icon name="flag" size={13} />
              </span>
              {t('actions')}
            </h3>
            <span class="count">{m.actionItems?.length ?? 0}</span>
          </div>
          {m.actionItems?.length ? (
            <ul class="list todo">
              {m.actionItems.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ) : (
            <p class="faint">{t('noActions')}</p>
          )}
        </section>
      </div>
      {!m.summary && (
        <button class="btn" disabled={busy} onClick={onAnalyze}>
          <Icon name="sparkles" /> {t('fullSummary')}
        </button>
      )}
      {tagged.length > 0 && <Highlights items={tagged} onJump={onJump} />}
    </div>
  );
}

function Highlights({ items, onJump }: { items: Utterance[]; onJump: (id: string) => void }) {
  return (
    <section class="panel">
      <div class="panel-head">
        <h3>{t('yourMarks')}</h3>
        <span class="count">{items.length}</span>
      </div>
      <div class="marks">
        {items.map((u) => (
          <button class="mark" key={u.id} onClick={() => onJump(u.id)}>
            <div class="mark-head">
              {u.tags!.map((tg) => (
                <span class={`chip ${tg}`} key={tg}>
                  {tagLabel(tg)}
                </span>
              ))}
              <span class="faint num">
                {clock(u.timestamp)} · {u.speaker}
              </span>
            </div>
            <p>{u.text}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------- transcript ---------- */

function TranscriptTab({ m, focus, onTag }: { m: Meeting; focus: string | null; onTag: (id: string, t: UtteranceTag) => void }) {
  const [q, setQ] = useState('');
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [tag, setTag] = useState<UtteranceTag | null>(null);
  const speakers = useMemo(() => speakerShares(m.transcript).map((s) => s.speaker), [m.transcript]);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return m.transcript.filter(
      (u) => (!speaker || u.speaker === speaker) && (!tag || u.tags?.includes(tag)) && (!n || u.text.toLowerCase().includes(n) || u.speaker.toLowerCase().includes(n)),
    );
  }, [m.transcript, q, speaker, tag]);

  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`u-${focus}`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.classList.add('flash');
    setTimeout(() => el?.classList.remove('flash'), 1600);
  }, [focus]);

  const filtering = q || speaker || tag;

  return (
    <div class="tx">
      <div class="tx-tools">
        <div class="search">
          <Icon name="search" size={15} />
          <input class="input" placeholder={t('searchTranscript')} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        </div>
        <div class="filters">
          {speakers.slice(0, 8).map((s) => (
            <button key={s} class={`fchip ${speaker === s ? 'on' : ''}`} onClick={() => setSpeaker(speaker === s ? null : s)}>
              <span class="fdot" />
              {s.split(' ')[0]}
            </button>
          ))}
          <span class="fsep" />
          {TAGS.map(({ tag: tg, icon }) => (
            <button key={tg} class={`fchip ${tag === tg ? 'on' : ''}`} onClick={() => setTag(tag === tg ? null : tg)}>
              <Icon name={icon} size={12} /> {tagLabel(tg)}
            </button>
          ))}
        </div>
        {filtering && (
          <div class="faint tx-count">
            {t('countOf', { n: list.length, total: m.transcript.length })}
          </div>
        )}
      </div>

      {list.length === 0 && <div class="faint tx-empty">{m.transcript.length ? t('noMatch') : t('noLines')}</div>}

      <div class="tx-list">
        {list.map((u, i) => {
          const prev = list[i - 1];
          const head = !prev || prev.speaker !== u.speaker || u.timestamp - prev.timestamp > 120_000;
          return (
            <div class={`tx-row ${head ? 'head' : ''} ${u.tags?.length ? 'tagged' : ''}`} id={`u-${u.id}`} key={u.id}>
              <div class="tx-gutter">{head ? <Avatar name={u.speaker} size={30} /> : <span class="tx-time num">{clock(u.timestamp)}</span>}</div>
              <div class="tx-body">
                {head && (
                  <div class="tx-head">
                    <span class="tx-who">{u.speaker}</span>
                    <span class="faint num">{clock(u.timestamp, true)}</span>
                  </div>
                )}
                <p>{highlight(u.text, q.trim())}</p>
                {!!u.tags?.length && (
                  <div class="tx-chips">
                    {u.tags.map((tg) => (
                      <span class={`chip ${tg}`} key={tg}>
                        {tagLabel(tg)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div class="tx-actions">
                {TAGS.map(({ tag: tg, icon }) => (
                  <button key={tg} class={`ib sm ${u.tags?.includes(tg) ? 'on' : ''}`} title={t('markAs', { tag: tagLabel(tg).toLowerCase() })} onClick={() => onTag(u.id, tg)}>
                    <Icon name={icon} size={14} />
                  </button>
                ))}
                <button
                  class="ib sm"
                  title={t('copy')}
                  onClick={() => navigator.clipboard.writeText(`${u.speaker}: ${u.text}`).then(() => toast(t('lineCopied')))}
                >
                  <Icon name="copy" size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- chat ---------- */

const suggestions = () => [t('sug1'), t('sug2'), t('sug3'), t('sug4')];

function ChatTab({ m, settings }: { m: Meeting; settings: AppSettings | null }) {
  const [msgs, setMsgs] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }), [msgs.length, busy]);

  if (!aiReady(settings))
    return (
      <div class="ai-empty">
        <div class="empty-art">
          <Icon name="message" size={26} />
        </div>
        <h3>{t('chatTitle')}</h3>
        <p class="muted">{t('chatNotReady')}</p>
        <a class="btn primary" href="#/settings/ai">
          {t('setupAi')}
        </a>
      </div>
    );

  const submit = async (text: string) => {
    const v = text.trim();
    if (!v || busy) return;
    const history = msgs;
    setMsgs([...history, { role: 'user', content: v }]);
    setQ('');
    setBusy(true);
    try {
      const { reply } = await send('ai/chat', { id: m.id, question: v, history });
      setMsgs((x) => [...x, { role: 'assistant', content: reply }]);
    } catch (e) {
      toast((e as Error).message, 'err');
      setMsgs(history);
      setQ(v);
    }
    setBusy(false);
  };

  return (
    <div class="chat">
      <div class="chat-list">
        {msgs.length === 0 && (
          <div class="chat-intro">
            <p class="muted">{t('chatIntro')}</p>
            <div class="sugs">
              {suggestions().map((s) => (
                <button key={s} class="sug" onClick={() => submit(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((x, i) => (
          <div class={`msg ${x.role}`} key={i}>
            {x.role === 'assistant' ? <Markdown text={x.content} /> : x.content}
            {x.role === 'assistant' && (
              <button class="ib sm msg-copy" title={t('copy')} onClick={() => navigator.clipboard.writeText(x.content).then(() => toast(t('answerCopied')))}>
                <Icon name="copy" size={13} />
              </button>
            )}
          </div>
        ))}
        {busy && (
          <div class="msg assistant">
            <span class="typing">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        class="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(q);
        }}
      >
        <input class="input" value={q} placeholder={t('askPlaceholder')} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        <button class="btn primary" disabled={!q.trim() || busy}>
          <Icon name="send" size={15} /> {t('send')}
        </button>
      </form>
    </div>
  );
}

/* ---------- view ---------- */

export function MeetingView({ id, rev, live, others, settings }: { id: string; rev: number; live: boolean; others: MeetingMeta[]; settings: AppSettings | null }) {
  const [m, setM] = useState<Meeting | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('summary');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    send('meeting/get', { id }).then((x) => {
      setM(x);
      if (x && rev === 0) setTab(live || !(x.summary || x.actionItems?.length) ? 'transcript' : 'summary');
    });
  }, [id]);
  useEffect(() => {
    if (rev) send('meeting/get', { id }).then((x) => x && setM(x));
  }, [rev]);

  const shares = useMemo(() => (m ? speakerShares(m.transcript) : []), [m?.transcript]);

  if (m === undefined) return <div class="page faint">{t('loading')}</div>;
  if (m === null)
    return (
      <div class="page">
        <div class="empty-state">
          <h3>{t('notFound')}</h3>
          <p class="muted">{t('notFoundBody')}</p>
          <a class="btn" href="#/">
            {t('back')}
          </a>
        </div>
      </div>
    );

  const run = async <T,>(key: string, fn: () => Promise<T>, ok?: (r: T) => string) => {
    setBusy(key);
    try {
      const r = await fn();
      if (ok) toast(ok(r));
      return r;
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const rename = async (title: string) => {
    setEditing(false);
    const t = title.trim();
    if (!t || t === m.title) return;
    setM({ ...m, title: t });
    await run('rename', () => send('meeting/rename', { id, title: t }));
  };

  const onTag = (uid: string, tag: UtteranceTag) => {
    setM({
      ...m,
      transcript: m.transcript.map((u) =>
        u.id !== uid ? u : { ...u, tags: u.tags?.includes(tag) ? u.tags.filter((x) => x !== tag) : [...(u.tags ?? []), tag] },
      ),
    });
    void send('meeting/tag', { meetingId: id, utteranceId: uid, tag });
  };

  const analyze = () =>
    run(
      'ai',
      async () => {
        const a = await send('ai/analyze', { id, type: 'all' });
        setM((cur) => (cur ? { ...cur, ...a } : cur));
        setTab('summary');
      },
      () => t('analysisReady'),
    );

  const exportAs = (format: ExportFormat) => run('export', () => send('meeting/export', { id, format }), (r) => t('savedTo', { path: r.path }));

  const drive = async () => {
    const d = settings?.googleDrive;
    if (!d) return;
    const current = resolveProjectFolder(d, undefined, m.googleDriveFolder, m.title);
    const pick = await ask<DrivePick>({
      title: m.googleDriveUrl ? t('driveUpdateTitle') : t('driveSendTitle'),
      body: m.googleDriveUrl
        ? t('driveUpdateBody')
        : t('driveSendBody'),
      confirm: m.googleDriveUrl ? t('update') : t('send'),
      render: (set) => <DriveFolderPicker drive={d} meeting={m} initial={current} onPick={set} />,
    });
    if (!pick) return;
    const { folder } = pick;
    if (pick.rule) {
      await send('settings/save', { googleDrive: { rules: [...d.rules, newRule({ pattern: pick.rule, folder })] } });
      toast(t('ruleCreated', { pattern: pick.rule, folder }), 'info');
    }
    const r = await run(
      'drive',
      () => send('meeting/drive-upload', { id, folder }),
      (r) => t('sentTo', { path: r.path }),
    );
    if (r) setM((cur) => (cur ? { ...cur, googleDriveUrl: r.webViewLink ?? cur.googleDriveUrl, googleDriveFolder: r.folder } : cur));
  };

  const merge = async () => {
    const candidates = others.filter((o) => o.id !== id);
    if (!candidates.length) return toast(t('noOtherMeeting'), 'info');
    const source = await ask<string>({
      title: t('mergeTitle'),
      body: t('mergeBody'),
      confirm: t('merge'),
      render: (set) => (
        <select class="select" onChange={(e) => set((e.target as HTMLSelectElement).value || undefined)}>
          <option value="">{t('chooseMeeting')}</option>
          {candidates.slice(0, 50).map((o) => (
            <option value={o.id} key={o.id}>
              {dayLabel(o.startedAt)} {clock(o.startedAt)} — {o.title}
            </option>
          ))}
        </select>
      ),
    });
    if (!source) return;
    await run(
      'merge',
      async () => setM(await send('meeting/merge', { targetId: id, sourceId: source })),
      () => t('merged'),
    );
  };

  const remove = async () => {
    const ok = await ask({
      title: t('deleteTitle'),
      body: t('deleteBody', { title: m.title, n: m.transcript.length }),
      confirm: t('delete'),
      danger: true,
    });
    if (!ok) return;
    await run('delete', () => send('meeting/delete', { id }));
    location.hash = '#/';
  };

  const totalWords = shares.reduce((a, s) => a + s.words, 0);

  return (
    <div class="page meeting">
      <header class="m-head">
        <div class="m-kicker">
          <PlatformMark platform={m.platform} size={16} />
          <span>{PLATFORM_LABEL[m.platform]}</span>
          {live && (
            <span class="live-pill">
              <span class="dot rec" /> {t('live')}
            </span>
          )}
        </div>
        {editing ? (
          <input
            class="m-title-input"
            ref={(el) => el?.focus()}
            defaultValue={m.title}
            onBlur={(e) => rename((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void rename((e.target as HTMLInputElement).value);
              if (e.key === 'Escape') setEditing(false);
            }}
          />
        ) : (
          <h1 class="m-title" onClick={() => setEditing(true)} title={t('clickToRename')}>
            {m.title}
            <Icon name="edit" size={16} class="m-edit" />
          </h1>
        )}
        <div class="m-meta muted num">
          <span>{longDate(m.startedAt)}</span>
          <span>·</span>
          <span>{duration(meetingDuration(m))}</span>
          <span>·</span>
          <span>{t('participants', { n: shares.length })}</span>
          <span>·</span>
          <span>{t('lines', { n: m.transcript.length })}</span>
        </div>
        <div class="m-actions">
          <button class="btn primary" disabled={!!busy || !m.transcript.length} onClick={analyze}>
            <Icon name={busy === 'ai' ? 'refresh' : 'sparkles'} size={15} class={busy === 'ai' ? 'spin' : ''} />
            {busy === 'ai' ? t('analyzing') : m.summary ? t('reanalyze') : t('summarizeAi')}
          </button>
          <Menu
            label={t('export')}
            icon="download"
            items={[
              { label: 'Markdown', hint: '.md', onClick: () => exportAs('markdown') },
              { label: t('plainText'), hint: '.txt', onClick: () => exportAs('txt') },
              { label: t('fullJson'), hint: '.json', onClick: () => exportAs('json') },
              {
                label: t('copyMarkdown'),
                onClick: () => navigator.clipboard.writeText(toMarkdown(m, true)).then(() => toast(t('copied'))),
              },
            ]}
          />
          {settings?.googleDrive.enabled ? (
            <button class="btn" disabled={!!busy} onClick={drive}>
              <Icon name="cloud" size={15} class={busy === 'drive' ? 'spin' : ''} /> {m.googleDriveUrl ? t('updateDrive') : t('sendDrive')}
            </button>
          ) : null}
          <span class="grow" />
          <button class="ib" title={t('mergeTitle')} onClick={merge}>
            <Icon name="merge" />
          </button>
          <button class="ib danger" title={t('delete')} onClick={remove}>
            <Icon name="trash" />
          </button>
        </div>
      </header>

      <div class="m-grid">
        <div class="m-main">
          <nav class="tabs" role="tablist">
            {(
              [
                ['summary', t('tabSummary'), 'sparkles'],
                ['transcript', t('tabTranscript'), 'list'],
                ['chat', t('tabAsk'), 'message'],
              ] as const
            ).map(([k, l, ic]) => (
              <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                <Icon name={ic} size={15} /> {l}
              </button>
            ))}
          </nav>
          {tab === 'summary' && (
            <SummaryTab
              m={m}
              settings={settings}
              busy={busy === 'ai'}
              onAnalyze={analyze}
              onJump={(uid) => {
                setTab('transcript');
                setFocus(null);
                setTimeout(() => setFocus(uid), 30);
              }}
            />
          )}
          {tab === 'transcript' && <TranscriptTab m={m} focus={focus} onTag={onTag} />}
          {tab === 'chat' && <ChatTab m={m} settings={settings} />}
        </div>

        <aside class="m-side">
          <section class="panel">
            <div class="panel-head">
              <h3>{t('participation')}</h3>
              <span class="count num">{t('words', { n: totalWords.toLocaleString(locale()) })}</span>
            </div>
            {shares.length === 0 && <p class="faint">{t('noSpeech')}</p>}
            <div class="share-list">
              {shares.map((s) => (
                <div class="share" key={s.speaker}>
                  <Avatar name={s.speaker} size={26} />
                  <div class="share-main">
                    <div class="share-head">
                      <span class="share-name">{s.speaker}</span>
                      <span class="num">{Math.round(s.share * 100)}%</span>
                    </div>
                    <div class="share-bar">
                      <span style={{ width: `${Math.max(2, s.share * 100)}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section class="panel info">
            <h3>{t('details')}</h3>
            <dl>
              <dt>{t('start')}</dt>
              <dd class="num">{clock(m.startedAt)}</dd>
              {m.endedAt && (
                <>
                  <dt>{t('end')}</dt>
                  <dd class="num">{clock(m.endedAt)}</dd>
                </>
              )}
              {m.userEmail && (
                <>
                  <dt>{t('account')}</dt>
                  <dd>{m.userEmail}</dd>
                </>
              )}
              <dt>{t('exported')}</dt>
              <dd>{m.downloadedAt ? `${dayLabel(m.downloadedAt)}, ${clock(m.downloadedAt)}` : '—'}</dd>
              <dt>Drive</dt>
              <dd>
                {m.googleDriveUrl ? (
                  <>
                    {m.googleDriveFolder && <span class="faint">{m.googleDriveFolder} · </span>}
                    <a href={m.googleDriveUrl} target="_blank" rel="noreferrer">
                      {t('openFile')} <Icon name="external" size={12} />
                    </a>
                  </>
                ) : (
                  '—'
                )}
              </dd>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
