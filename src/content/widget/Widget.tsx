import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Analysis, CaptureStatus, Platform, Utterance, UtteranceTag } from '../../shared/types';
import { PLATFORM_LABEL, clock, elapsed, initials, speakerShares } from '../../shared/format';
import { Icon, type IconName } from '../../ui/icons';
import { statusText, t, tagLabel } from './Widget.i18n';

export type EndState = 'saving' | 'saved' | 'discarded';

export interface WidgetState {
  meetingId: string;
  platform: Platform;
  title: string;
  startedAt: number;
  status: CaptureStatus;
  ended?: EndState;
  transcript: Utterance[];
  live: Utterance[];
  captionsHelp: string;
  collapsed: boolean;
  position: { x: number; y: number } | null;
  analysis?: Analysis;
  analyzing: boolean;
  aiError?: string;
  chat: { role: 'user' | 'assistant'; content: string }[];
  chatBusy: boolean;
  toast?: string;
}

export interface WidgetActions {
  togglePause(): void;
  tag(id: string, tag: UtteranceTag): void;
  setCollapsed(v: boolean): void;
  move(pos: { x: number; y: number }): void;
  close(): void;
  enableCaptions(): void;
  openStudio(): void;
  analyze(): void;
  ask(q: string): void;
}

const TAGS: { tag: UtteranceTag; icon: IconName }[] = [
  { tag: 'action-item', icon: 'flag' },
  { tag: 'decision', icon: 'decision' },
  { tag: 'question', icon: 'question' },
];

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/* ---------- dragging ---------- */

function useDrag(hostSize: () => { w: number; h: number }, onEnd: (p: { x: number; y: number }) => void) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const start = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, input, textarea, a')) return;
    const host = (e.currentTarget as HTMLElement).closest('.tc-root') as HTMLElement;
    const r = host.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    let last = { x: r.left, y: r.top };
    const move = (ev: PointerEvent) => {
      const { w, h } = hostSize();
      last = {
        x: Math.min(Math.max(8, ev.clientX - dx), window.innerWidth - w - 8),
        y: Math.min(Math.max(8, ev.clientY - dy), window.innerHeight - Math.min(h, 120)),
      };
      setPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      onEnd(last);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  return { dragPos: pos, start };
}

/* ---------- pieces ---------- */

function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  return (
    <span class="av" style={{ width: size, height: size }}>
      {initials(name)}
    </span>
  );
}

function StatusDot({ status, ended }: { status: CaptureStatus; ended?: EndState }) {
  const cls = ended ? 'done' : status === 'recording' ? 'rec' : status === 'waiting-captions' ? 'warn' : status === 'saving' ? 'done' : 'idle';
  return <span class={`dot ${cls}`} />;
}

interface Group {
  speaker: string;
  items: Utterance[];
}

function groupBySpeaker(list: Utterance[]): Group[] {
  const out: Group[] = [];
  for (const u of list) {
    const g = out[out.length - 1];
    if (g && g.speaker === u.speaker && u.timestamp - g.items[g.items.length - 1].timestamp < 120_000) g.items.push(u);
    else out.push({ speaker: u.speaker, items: [u] });
  }
  return out;
}

function TranscriptTab({ s, a }: { s: WidgetState; a: WidgetActions }) {
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(true);
  const groups = useMemo(() => groupBySpeaker(s.transcript), [s.transcript]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stuck) el.scrollTop = el.scrollHeight;
  }, [s.transcript.length, s.live, stuck]);

  const onScroll = () => {
    const el = ref.current!;
    setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
  };

  const empty = !s.transcript.length && !s.live.length;

  return (
    <div class="feed-wrap">
      <div class="feed" ref={ref} onScroll={onScroll}>
        {empty && (
          <div class="empty">
            <Icon name="wave" size={28} />
            <p>{s.status === 'waiting-captions' ? t('emptyWaiting') : t('emptyFirst')}</p>
          </div>
        )}
        {groups.map((g) => (
          <div class="grp" key={g.items[0].id}>
            <Avatar name={g.speaker} />
            <div class="grp-body">
              <div class="grp-head">
                <span class="who">{g.speaker}</span>
                <span class="when">{clock(g.items[0].timestamp)}</span>
              </div>
              {g.items.map((u) => (
                <div class={`utt ${u.tags?.length ? 'tagged' : ''}`} key={u.id}>
                  <p>{u.text}</p>
                  {!!u.tags?.length && (
                    <div class="chips">
                      {u.tags.map((tg) => (
                        <span class={`chip ${tg}`} key={tg}>
                          {tagLabel(tg)}
                        </span>
                      ))}
                    </div>
                  )}
                  <div class="utt-tools">
                    {TAGS.map(({ tag, icon }) => (
                      <button
                        key={tag}
                        class={`ib xs ${u.tags?.includes(tag) ? 'on' : ''}`}
                        title={t('markAs', { tag: tagLabel(tag).toLowerCase() })}
                        onClick={() => a.tag(u.id, tag)}
                      >
                        <Icon name={icon} size={13} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {s.live.map((u) => (
          <div class="grp live" key={u.id}>
            <Avatar name={u.speaker} />
            <div class="grp-body">
              <div class="grp-head">
                <span class="who">{u.speaker}</span>
                <span class="typing">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <p>{u.text}</p>
            </div>
          </div>
        ))}
      </div>
      {!stuck && (
        <button
          class="jump"
          onClick={() => {
            setStuck(true);
            ref.current!.scrollTop = ref.current!.scrollHeight;
          }}
        >
          <Icon name="arrowDown" size={13} /> {t('newLines')}
        </button>
      )}
    </div>
  );
}

function PeopleTab({ s }: { s: WidgetState }) {
  const shares = useMemo(() => speakerShares(s.transcript), [s.transcript]);
  if (!shares.length) return <div class="empty pad">{t('nobodySpoke')}</div>;
  return (
    <div class="people">
      {shares.map((p) => (
        <div class="person" key={p.speaker}>
          <Avatar name={p.speaker} size={30} />
          <div class="person-body">
            <div class="person-head">
              <span class="who">{p.speaker}</span>
              <span class="pct">{Math.round(p.share * 100)}%</span>
            </div>
            <div class="bar">
              <span style={{ width: `${Math.max(2, p.share * 100)}%` }} />
            </div>
            <span class="meta">
              {p.turns === 1 ? t('turnOne') : t('turnMany', { n: p.turns })} · {t('words', { n: p.words })}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function AiTab({ s, a }: { s: WidgetState; a: WidgetActions }) {
  const [q, setQ] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => endRef.current?.scrollIntoView({ block: 'end' }), [s.chat.length, s.analysis]);
  const an = s.analysis;
  const submit = (e: Event) => {
    e.preventDefault();
    const v = q.trim();
    if (!v || s.chatBusy) return;
    a.ask(v);
    setQ('');
  };
  return (
    <div class="ai">
      <div class="ai-scroll">
        <button class="btn primary block" disabled={s.analyzing || !s.transcript.length} onClick={a.analyze}>
          <Icon name="sparkles" />
          {s.analyzing ? t('analyzing') : an ? t('updateSummary') : t('summarizeSoFar')}
        </button>
        {s.aiError && <div class="err">{s.aiError}</div>}
        {an?.summary && (
          <section class="card">
            <h4>{t('summary')}</h4>
            <div class="prose">{an.summary}</div>
          </section>
        )}
        {!!an?.decisions?.length && (
          <section class="card">
            <h4>{t('decisions')}</h4>
            <ul>
              {an.decisions.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </section>
        )}
        {!!an?.actionItems?.length && (
          <section class="card">
            <h4>{t('actions')}</h4>
            <ul class="todo">
              {an.actionItems.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </section>
        )}
        {s.chat.map((m, i) => (
          <div class={`bubble ${m.role}`} key={i}>
            {m.content}
          </div>
        ))}
        {s.chatBusy && (
          <div class="bubble assistant">
            <span class="typing">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form class="ask" onSubmit={submit}>
        <input
          value={q}
          onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          placeholder={t('askPlaceholder')}
          disabled={!s.transcript.length}
        />
        <button class="ib accent" disabled={!q.trim() || s.chatBusy} title={t('send')}>
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

/* ---------- root ---------- */

export function Widget({ s, a }: { s: WidgetState; a: WidgetActions }) {
  const [tab, setTab] = useState<'feed' | 'people' | 'ai'>('feed');
  const rootRef = useRef<HTMLDivElement>(null);
  const now = useNow(!s.ended);
  const { dragPos, start } = useDrag(
    () => ({ w: rootRef.current?.offsetWidth ?? 360, h: rootRef.current?.offsetHeight ?? 400 }),
    a.move,
  );
  const pos = dragPos ?? s.position;
  const style = pos ? { left: `${pos.x}px`, top: `${pos.y}px` } : { right: '16px', top: '72px' };
  const time = elapsed(now - s.startedAt);

  if (s.collapsed) {
    return (
      <div class="tc-root pill" ref={rootRef} style={style} onPointerDown={start}>
        <StatusDot status={s.status} ended={s.ended} />
        <span class="pill-label">{s.ended ? t('saved') : s.status === 'recording' ? 'REC' : statusText(s.status)}</span>
        <span class="pill-time">{time}</span>
        <span class="pill-count">{s.transcript.length}</span>
        <button class="ib" title={t('expand')} onClick={() => a.setCollapsed(false)}>
          <Icon name="chevronDown" />
        </button>
      </div>
    );
  }

  return (
    <div class="tc-root panel" ref={rootRef} style={style} role="complementary" aria-label="Captions by anace.dev">
      <header class="head" onPointerDown={start}>
        <StatusDot status={s.status} ended={s.ended} />
        <div class="head-text">
          <div class="title" title={s.title}>
            {s.title}
          </div>
          <div class="sub">
            {s.ended ? t('ended') : statusText(s.status)} · {time} · {t('turnMany', { n: s.transcript.length })}
          </div>
        </div>
        {!s.ended && (
          <button class="ib" title={s.status === 'paused' ? t('resume') : t('pause')} onClick={a.togglePause}>
            <Icon name={s.status === 'paused' ? 'play' : 'pause'} />
          </button>
        )}
        <button class="ib" title={t('minimize')} onClick={() => a.setCollapsed(true)}>
          <Icon name="minus" />
        </button>
        <button class="ib" title={t('hide')} onClick={a.close}>
          <Icon name="x" />
        </button>
      </header>

      {s.ended ? (
        <div class={`banner ${s.ended === 'discarded' ? 'muted' : 'ok'}`}>
          <Icon name={s.ended === 'saving' ? 'refresh' : s.ended === 'saved' ? 'check' : 'alert'} class={s.ended === 'saving' ? 'spin' : ''} />
          <div>
            <strong>
              {s.ended === 'saving' ? t('savingSummarizing') : s.ended === 'saved' ? t('meetingSaved') : t('meetingDiscarded')}
            </strong>
            <span>
              {s.ended === 'discarded'
                ? t('discardedHint')
                : `${PLATFORM_LABEL[s.platform]} · ${t('turnMany', { n: s.transcript.length })}`}
            </span>
          </div>
          {s.ended === 'saved' && (
            <button class="btn sm" onClick={a.openStudio}>
              {t('open')}
            </button>
          )}
        </div>
      ) : (
        s.status === 'waiting-captions' && (
          <div class="banner warn">
            <Icon name="captions" />
            <div>
              <strong>{t('enableCaptionsTitle')}</strong>
              <span>{s.captionsHelp}</span>
            </div>
            <button class="btn sm" onClick={a.enableCaptions}>
              {t('enable')}
            </button>
          </div>
        )
      )}

      <nav class="tabs" role="tablist">
        {(
          [
            ['feed', t('tabTranscript'), 'list'],
            ['people', t('tabPeople'), 'users'],
            ['ai', t('tabAi'), 'sparkles'],
          ] as const
        ).map(([id, label, icon]) => (
          <button key={id} role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            <Icon name={icon} size={14} />
            {label}
          </button>
        ))}
      </nav>

      <div class="body">
        {tab === 'feed' && <TranscriptTab s={s} a={a} />}
        {tab === 'people' && <PeopleTab s={s} />}
        {tab === 'ai' && <AiTab s={s} a={a} />}
      </div>

      <footer class="foot">
        <button class="link" onClick={a.openStudio}>
          <Icon name="external" size={13} /> {t('openInStudio')}
        </button>
        {s.toast && <span class="toast">{s.toast}</span>}
      </footer>
    </div>
  );
}
