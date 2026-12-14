/**
 * Meeting-title helpers (pure, unit-tested).
 *
 * New Teams sets the tab title to "<app section> | <meeting name> | Microsoft Teams",
 * e.g. "Chat | Sprint review | Microsoft Teams" or "Calendário | Daily | Microsoft Teams".
 * Outside a meeting it is just "<section> | Microsoft Teams".
 */

/** Teams app sections that show up in the tab title but are never a meeting name. */
const TEAMS_SECTIONS = new Set(
  [
    'chat', 'calendar', 'calendário', 'calendario', 'calendrier', 'kalender',
    'activity', 'atividade', 'actividad', 'activité',
    'teams', 'equipes', 'equipos', 'équipes',
    'calls', 'chamadas', 'llamadas', 'appels',
    'meet', 'reunião', 'reuniões', 'meetings', 'meeting', 'reuniones',
    'onedrive', 'files', 'arquivos', 'archivos', 'apps', 'aplicativos',
    'communities', 'comunidades', 'assignments', 'tarefas', 'planner', 'copilot',
    'people', 'pessoas', 'search', 'pesquisar', 'notifications', 'notificações',
    'microsoft teams', 'teams (work or school)', 'teams (trabalho ou escola)',
  ].map((s) => s.toLowerCase()),
);

const PREFIX = /^(reunião|reuniao|meeting|chamada|call|llamada|réunion)\s+(em|in|en|com|with|con)\s+/i;

export function isGenericTeamsTitle(s: string): boolean {
  const t = s.trim().toLowerCase();
  // 'teams meeting' / 'reunião no teams' are our own fallback titles (platforms.ts), in either UI language.
  return !t || TEAMS_SECTIONS.has(t) || t === 'reunião no teams' || t === 'teams meeting' || /^microsoft teams/.test(t);
}

/** Meeting name from a Teams document.title, or '' when the title holds none. */
export function teamsTitleFromDocTitle(docTitle: string): string {
  const parts = docTitle
    .replace(/^\(\d+\)\s*/, '') // unread counter "(3) "
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => !/^microsoft teams/i.test(p));
  const name = parts.find((p) => !isGenericTeamsTitle(p)) ?? '';
  return name.replace(PREFIX, '').trim();
}

const MEET_GENERIC = /^(google meet|meet)$/i;

export function isGenericMeetTitle(s: string): boolean {
  return !s.trim() || MEET_GENERIC.test(s.trim()) || /^meet [a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(s.trim());
}

/** Meeting name from a Meet document.title ("Meet – Nome da reunião"), or '' when it only has the code. */
export function meetTitleFromDocTitle(docTitle: string): string {
  const raw = docTitle.replace(/^\(\d+\)\s*/, '').replace(/^(google\s+)?meet\s*[-–—:|]\s*/i, '').trim();
  if (!raw || MEET_GENERIC.test(raw) || /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(raw)) return '';
  return raw;
}
