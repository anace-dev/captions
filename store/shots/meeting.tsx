import { h, render } from 'preact';
import css from '../../src/content/widget/widget.css?inline';
import { Widget, type WidgetState } from '../../src/content/widget/Widget';
import { setLang } from '../../src/shared/i18n';
import { LANG } from './chrome-stub';
import { demoMeetings, liveLines } from './demo-data';

setLang(LANG);
const lines = liveLines(LANG);
const last = lines[lines.length - 1];
document.getElementById('cap')!.innerHTML = `<b>${last.speaker}</b>${last.text}`;

const params = new URLSearchParams(location.search);
const m = demoMeetings(LANG)[0];
const state: WidgetState = {
  meetingId: 'live',
  platform: 'meet',
  title: m.title,
  startedAt: Date.now() - 9 * 60_000 - 12_000, // timer shows ~9:12
  status: 'recording',
  transcript: lines.slice(0, -1),
  live: [{ ...last, isFinal: false }],
  captionsHelp: '',
  collapsed: false,
  position: null,
  analysis: params.get('ai') ? { summary: m.summary, decisions: m.decisions, actionItems: m.actionItems } : undefined,
  analyzing: false,
  chat: [],
  chatBusy: false,
};
const noop = () => {};
const host = document.createElement('transcoder-widget');
host.style.cssText = 'all:initial;position:fixed;inset:auto;z-index:2147483646;';
const shadow = host.attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = css;
const mount = document.createElement('div');
shadow.append(style, mount);
document.documentElement.appendChild(host);
render(
  h(Widget, {
    s: state,
    a: { togglePause: noop, tag: noop, setCollapsed: noop, move: noop, close: noop, enableCaptions: noop, openStudio: noop, analyze: noop, ask: noop },
  }),
  mount,
);
