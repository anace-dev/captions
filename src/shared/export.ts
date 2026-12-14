import type { AppSettings, ExportFormat, Meeting } from './types';
import { PLATFORM_LABEL, TAG_LABEL, clock, duration, longDate, meetingDuration, safeFileName, speakerShares } from './format';
import { defineMessages } from './i18n';

const t = defineMessages(
  {
    platform: 'Platform',
    date: 'Date',
    duration: 'Duration',
    utterances: 'Utterances',
    account: 'Account',
    participants: 'Participants',
    speakerShare: '{pct}% of speaking time ({words} words)',
    summary: 'Summary',
    decisions: 'Decisions',
    actions: 'Action items',
    marks: 'Highlights',
    transcript: 'Transcript',
    footer: '_Transcribed with Captions by anace.dev — no bot in the call._',
    txtSummary: 'SUMMARY',
    txtDecisions: 'DECISIONS',
    txtActions: 'ACTION ITEMS',
    txtTranscript: 'TRANSCRIPT',
  },
  {
    platform: 'Plataforma',
    date: 'Data',
    duration: 'Duração',
    utterances: 'Falas',
    account: 'Conta',
    participants: 'Participantes',
    speakerShare: '{pct}% da fala ({words} palavras)',
    summary: 'Resumo',
    decisions: 'Decisões',
    actions: 'Ações',
    marks: 'Marcações',
    transcript: 'Transcrição',
    footer: '_Transcrito com Captions by anace.dev — sem bot na chamada._',
    txtSummary: 'RESUMO',
    txtDecisions: 'DECISÕES',
    txtActions: 'AÇÕES',
    txtTranscript: 'TRANSCRIÇÃO',
  },
);

export const EXT: Record<ExportFormat, string> = { markdown: 'md', txt: 'txt', json: 'json' };
export const MIME: Record<ExportFormat, string> = {
  markdown: 'text/markdown',
  txt: 'text/plain',
  json: 'application/json',
};

export function toMarkdown(m: Meeting, includeAi = true): string {
  const out: string[] = [];
  out.push(`# ${m.title}`, '');
  out.push(`- **${t('platform')}:** ${PLATFORM_LABEL[m.platform] ?? m.platform}`);
  out.push(`- **${t('date')}:** ${longDate(m.startedAt)}`);
  out.push(`- **${t('duration')}:** ${duration(meetingDuration(m))}`);
  out.push(`- **${t('utterances')}:** ${m.transcript.length}`);
  if (m.userEmail) out.push(`- **${t('account')}:** ${m.userEmail}`);
  out.push('');

  const shares = speakerShares(m.transcript);
  if (shares.length) {
    out.push(`## ${t('participants')}`, '');
    for (const s of shares) out.push(`- **${s.speaker}** — ${t('speakerShare', { pct: Math.round(s.share * 100), words: s.words })}`);
    out.push('');
  }

  if (includeAi) {
    if (m.summary) out.push(`## ${t('summary')}`, '', m.summary.trim(), '');
    if (m.decisions?.length) {
      out.push(`## ${t('decisions')}`, '');
      for (const d of m.decisions) out.push(`- ${d}`);
      out.push('');
    }
    if (m.actionItems?.length) {
      out.push(`## ${t('actions')}`, '');
      for (const a of m.actionItems) out.push(`- [ ] ${a}`);
      out.push('');
    }
  }

  const tagged = m.transcript.filter((u) => u.tags?.length);
  if (tagged.length) {
    out.push(`## ${t('marks')}`, '');
    for (const u of tagged) {
      const labels = (u.tags ?? []).map((g) => TAG_LABEL[g]).join(', ');
      out.push(`- **${labels}** · ${clock(u.timestamp)} · ${u.speaker}: ${u.text}`);
    }
    out.push('');
  }

  out.push(`## ${t('transcript')}`, '');
  let lastSpeaker = '';
  for (const u of m.transcript) {
    if (u.speaker !== lastSpeaker) {
      out.push(`**${u.speaker}** · ${clock(u.timestamp, true)}`);
      lastSpeaker = u.speaker;
    }
    const tags = u.tags?.length ? ` _(${u.tags.map((g) => TAG_LABEL[g]).join(', ')})_` : '';
    out.push(`${u.text}${tags}`, '');
  }
  out.push('---', t('footer'), '');
  return out.join('\n');
}

export function toTxt(m: Meeting, includeAi = true): string {
  const out: string[] = [];
  out.push(m.title.toUpperCase());
  out.push(`${PLATFORM_LABEL[m.platform] ?? m.platform} · ${longDate(m.startedAt)} · ${duration(meetingDuration(m))}`);
  out.push('');
  if (includeAi && m.summary) out.push(t('txtSummary'), m.summary.trim(), '');
  if (includeAi && m.decisions?.length) out.push(t('txtDecisions'), ...m.decisions.map((d) => `• ${d}`), '');
  if (includeAi && m.actionItems?.length) out.push(t('txtActions'), ...m.actionItems.map((a) => `• ${a}`), '');
  out.push(t('txtTranscript'));
  for (const u of m.transcript) out.push(`[${clock(u.timestamp, true)}] ${u.speaker}: ${u.text}`);
  return out.join('\n') + '\n';
}

export function toJson(m: Meeting): string {
  return JSON.stringify(
    {
      schema: 'transcoder.meeting/v2',
      exportedAt: new Date().toISOString(),
      ...m,
      durationMs: meetingDuration(m),
      speakers: speakerShares(m.transcript),
    },
    null,
    2,
  );
}

export function render(m: Meeting, format: ExportFormat, includeAi = true): string {
  if (format === 'json') return toJson(m);
  if (format === 'txt') return toTxt(m, includeAi);
  return toMarkdown(m, includeAi);
}

function dateParts(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return { y: String(d.getFullYear()), mo: p(d.getMonth() + 1), d: p(d.getDate()), h: p(d.getHours()), mi: p(d.getMinutes()) };
}

/** File name (no folders) following the user's pattern: {date} {time} {title} {platform}. */
export function fileName(m: Meeting, settings: Pick<AppSettings, 'exportFileNamePattern'>, format: ExportFormat): string {
  const { y, mo, d, h, mi } = dateParts(m.startedAt);
  const name = (settings.exportFileNamePattern || '{title}')
    .replace('{title}', safeFileName(m.title))
    .replace('{date}', `${y}-${mo}-${d}`)
    .replace('{time}', `${h}-${mi}`)
    .replace('{platform}', m.platform);
  return `${safeFileName(name, 120)}.${EXT[format]}`;
}

/**
 * Drive folder segments for a meeting: <root>/<project>/<YYYY-MM-DD>. The root setting may hold
 * sub-folders separated by "/" or "\" ("Transcricao/Clientes" → two nested folders); the date
 * folder is added only when organizeByDate is on.
 */
export function driveFolderPath(
  m: Pick<Meeting, 'startedAt'>,
  drive: { folderName: string; organizeByDate: boolean },
  project = '',
): string[] {
  const segs = drive.folderName
    .split(/[\\/]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!segs.length) segs.push('Captions');
  if (project.trim()) segs.push(project.trim());
  if (drive.organizeByDate) {
    const { y, mo, d } = dateParts(m.startedAt);
    segs.push(`${y}-${mo}-${d}`);
  }
  return segs;
}

/** Relative download path inside the browser's Downloads folder. */
export function downloadPath(
  m: Meeting,
  settings: Pick<AppSettings, 'exportFolderPrefix' | 'exportDateFormat' | 'exportFileNamePattern'>,
  format: ExportFormat,
): string {
  const { y, mo, d } = dateParts(m.startedAt);
  const folders: string[] = [];
  const prefix = safeFileName(settings.exportFolderPrefix || 'Captions');
  if (prefix) folders.push(prefix);
  if (settings.exportDateFormat === 'YYYY-MM-DD') folders.push(`${y}-${mo}-${d}`);
  else if (settings.exportDateFormat === 'YYYY/MM/DD') folders.push(y, mo, d);
  else if (settings.exportDateFormat === 'YYYY-MM') folders.push(`${y}-${mo}`);
  return [...folders, fileName(m, settings, format)].join('/');
}
