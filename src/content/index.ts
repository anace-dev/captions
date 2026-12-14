import { h, render } from 'preact';
import { CaptionBuffer } from './caption-buffer';
import { detectPlatform, type PlatformAdapter } from './platforms';
import { importLegacyData } from './legacy';
import { Widget, type WidgetActions, type WidgetState } from './widget/Widget';
import css from './widget/widget.css?inline';
import { t } from './widget/Widget.i18n';
import { post, send } from '../shared/messages';
import { setLang } from '../shared/i18n';
import { SETTINGS_KEY, normalizeSettings } from '../shared/settings';
import type { CaptureStatus, Utterance, UtteranceTag } from '../shared/types';

const adapter = detectPlatform();
if (adapter && window === window.top && !(window as unknown as { __tc?: boolean }).__tc) {
  (window as unknown as { __tc?: boolean }).__tc = true;
  run(adapter);
}

function run(ad: PlatformAdapter) {
  let session: { meetingId: string } | null = null;
  let starting = false;
  let state: WidgetState | null = null;
  let widgetHidden = false;
  let notInCall = 0;
  let root: HTMLElement | null = null;
  let mo: MutationObserver | null = null;
  let readTimer = 0;
  let unmountTimer = 0;
  let dead = false;

  /* ---------- UI language ---------- */

  // The language is per JS context: read it from storage here (no service-worker round trip)
  // and follow changes, re-rendering the widget.
  chrome.storage.local
    .get(SETTINGS_KEY)
    .then((got) => {
      setLang(normalizeSettings(got[SETTINGS_KEY]).language);
      schedule();
    })
    .catch(() => {});
  const onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local' || !(SETTINGS_KEY in changes)) return;
    setLang(normalizeSettings(changes[SETTINGS_KEY].newValue).language);
    schedule();
  };
  chrome.storage.onChanged.addListener(onStorage);

  const alive = () => {
    if (dead) return false;
    if (!chrome.runtime?.id) {
      // Extension was reloaded/updated: this script is orphaned.
      teardown();
      return false;
    }
    return true;
  };

  /* ---------- caption pipeline ---------- */

  const buffer = new CaptionBuffer({
    onFinal(u) {
      if (!session || !state) return;
      const list = state.transcript;
      const i = list.findIndex((x) => x.id === u.id);
      const utt: Utterance = i >= 0 ? { ...u, tags: list[i].tags } : u;
      state.transcript = i >= 0 ? list.map((x, j) => (j === i ? utt : x)) : [...list, utt];
      post('session/utterance', { meetingId: session.meetingId, utterance: utt });
      schedule();
    },
    onLive(open) {
      if (!state) return;
      state.live = open;
      schedule();
    },
  });

  const read = () => {
    readTimer = 0;
    if (!root?.isConnected || state?.status === 'paused') return;
    buffer.ingest(ad.readRows(root));
  };

  const observe = (el: HTMLElement | null) => {
    if (el === root) return;
    mo?.disconnect();
    root = el;
    if (!el) return;
    mo = new MutationObserver(() => {
      if (!readTimer) readTimer = window.setTimeout(read, 150);
    });
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    read();
  };

  /* ---------- lifecycle ---------- */

  async function start() {
    starting = true;
    try {
      const { meeting, resumed } = await send('session/start', {
        platform: ad.id,
        title: ad.title(),
        url: location.href,
        userEmail: ad.userEmail() ?? undefined,
      });
      const settings = await send('settings/get');
      setLang(settings.language);
      session = { meetingId: meeting.id };
      buffer.reset();
      window.clearTimeout(unmountTimer);
      state = {
        meetingId: meeting.id,
        platform: ad.id,
        title: meeting.title,
        startedAt: meeting.startedAt,
        status: 'waiting-captions',
        transcript: meeting.transcript,
        live: [],
        captionsHelp: ad.captionsHelp,
        collapsed: settings.widgetCollapsed,
        position: settings.widgetPosition,
        analysis: meeting.summary ? { summary: meeting.summary, decisions: meeting.decisions, actionItems: meeting.actionItems } : undefined,
        analyzing: false,
        chat: [],
        chatBusy: false,
        toast: undefined,
      };
      if (resumed) flashToast(t('sessionResumed'));
      widgetHidden = false;
      check();
      mount();
    } catch (e) {
      console.warn('[Captions] could not start the session:', e);
    } finally {
      starting = false;
    }
  }

  async function end() {
    if (!session || !state) return;
    const id = session.meetingId;
    buffer.flush();
    observe(null);
    session = null;
    state.ended = 'saving';
    state.live = [];
    schedule();
    try {
      const r = await send('session/end', { meetingId: id });
      if (state) state.ended = r.discarded ? 'discarded' : 'saved';
      if (r.meeting?.summary && state)
        state.analysis = { summary: r.meeting.summary, decisions: r.meeting.decisions, actionItems: r.meeting.actionItems };
    } catch {
      if (state) state.ended = 'saved';
    }
    schedule();
    unmountTimer = window.setTimeout(() => {
      if (!session) unmount();
    }, 60_000);
  }

  function setStatus(next: CaptureStatus) {
    if (!state || !session) return;
    const title = ad.title();
    const titleChanged = !!title && title !== state.title && !ad.isGenericTitle(title);
    if (state.status !== next || titleChanged) {
      state.status = next;
      if (titleChanged) state.title = title;
      post('session/status', { meetingId: session.meetingId, status: next, title: titleChanged ? title : undefined });
      schedule();
    }
  }

  function check() {
    if (!alive()) return;
    const inCall = ad.inCall();
    if (inCall) {
      notInCall = 0;
      if (!session && !starting) {
        void start();
        return;
      }
      if (!session) return;
      const el = ad.captionsRoot();
      if (state?.status !== 'paused') observe(el);
      setStatus(state?.status === 'paused' ? 'paused' : el ? 'recording' : 'waiting-captions');
    } else if (session && ++notInCall >= 3) {
      void end();
    }
  }

  const loop = window.setInterval(check, 2000);
  const ticker = window.setInterval(() => session && buffer.tick(), 500);

  const onClick = (e: Event) => {
    // Don't end on the click itself (the user may cancel a "leave?" prompt): re-check soon instead.
    if (session && e.target instanceof Element && ad.isLeaveControl(e.target)) {
      notInCall = 2;
      window.setTimeout(check, 1200);
    }
  };
  document.addEventListener('click', onClick, true);
  const onHide = () => buffer.flush();
  window.addEventListener('pagehide', onHide);

  const onMsg = (msg: { cmd?: string }, _s: chrome.runtime.MessageSender, reply: (r: unknown) => void) => {
    if ((msg as { event?: string })?.event === 'settings-changed') {
      void send('settings/get')
        .then((s) => {
          setLang(s.language);
          schedule();
        })
        .catch(() => {});
      return false;
    }
    if (msg?.cmd === 'show-widget') {
      widgetHidden = false;
      if (state) {
        state.collapsed = false;
        mount();
      } else check();
      reply({ ok: true });
    }
    return false;
  };
  chrome.runtime.onMessage.addListener(onMsg);

  function teardown() {
    dead = true;
    window.clearInterval(loop);
    window.clearInterval(ticker);
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('pagehide', onHide);
    chrome.storage.onChanged.removeListener(onStorage);
    mo?.disconnect();
    unmount();
  }

  /* ---------- widget ---------- */

  let host: HTMLElement | null = null;
  let mountPoint: HTMLElement | null = null;
  let frame = 0;

  function mount() {
    if (widgetHidden || !state) return;
    if (!host?.isConnected) {
      host = document.createElement('transcoder-widget');
      host.style.cssText = 'all:initial;position:fixed;inset:auto;z-index:2147483646;';
      const shadow = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = css;
      mountPoint = document.createElement('div');
      shadow.append(style, mountPoint);
      document.documentElement.appendChild(host);
    }
    paint();
  }

  function unmount() {
    if (mountPoint) render(null, mountPoint);
    host?.remove();
    host = mountPoint = null;
    if (!session) state = null;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paint() {
    frame = 0;
    if (!state || !mountPoint || widgetHidden) return;
    render(h(Widget, { s: { ...state, captionsHelp: ad.captionsHelp }, a: actions }), mountPoint);
  }

  function flashToast(msg: string) {
    if (!state) return;
    state.toast = msg;
    schedule();
    window.setTimeout(() => {
      if (state?.toast === msg) {
        state.toast = undefined;
        schedule();
      }
    }, 3500);
  }

  const saveUi = (patch: { widgetCollapsed?: boolean; widgetPosition?: { x: number; y: number } }) =>
    send('settings/save', patch).catch(() => {});

  const actions: WidgetActions = {
    togglePause() {
      if (!state || !session) return;
      if (state.status === 'paused') {
        state.status = 'waiting-captions';
        check();
      } else {
        buffer.flush();
        setStatus('paused');
      }
      schedule();
    },
    tag(id: string, tag: UtteranceTag) {
      if (!state) return;
      const meetingId = state.meetingId;
      state.transcript = state.transcript.map((u) => {
        if (u.id !== id) return u;
        const tags = u.tags ?? [];
        return { ...u, tags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] };
      });
      schedule();
      send('meeting/tag', { meetingId, utteranceId: id, tag }).catch(() => {});
    },
    setCollapsed(v) {
      if (!state) return;
      state.collapsed = v;
      schedule();
      void saveUi({ widgetCollapsed: v });
    },
    move(pos) {
      if (!state) return;
      state.position = pos;
      schedule();
      void saveUi({ widgetPosition: pos });
    },
    close() {
      widgetHidden = true;
      unmount();
    },
    enableCaptions() {
      if (ad.enableCaptions()) {
        flashToast(t('enablingCaptions'));
        window.setTimeout(check, 800);
      } else flashToast(t('captionsButtonNotFound'));
    },
    openStudio() {
      post('ui/open-studio', { meetingId: state?.meetingId });
    },
    async analyze() {
      if (!state) return;
      state.analyzing = true;
      state.aiError = undefined;
      schedule();
      try {
        state.analysis = await send('ai/analyze', { id: state.meetingId, type: 'all' });
      } catch (e) {
        if (state) state.aiError = (e as Error).message;
      }
      if (state) state.analyzing = false;
      schedule();
    },
    async ask(q) {
      if (!state) return;
      const history = state.chat.slice();
      state.chat = [...history, { role: 'user', content: q }];
      state.chatBusy = true;
      state.aiError = undefined;
      schedule();
      try {
        const { reply } = await send('ai/chat', { id: state.meetingId, question: q, history });
        if (state) state.chat = [...state.chat, { role: 'assistant', content: reply }];
      } catch (e) {
        if (state) state.aiError = (e as Error).message;
      }
      if (state) state.chatBusy = false;
      schedule();
    },
  };

  check();
  void importLegacyData();
}
