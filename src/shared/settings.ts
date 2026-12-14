import type { AppSettings, DriveSettings, LLMProvider, MeetingRule, RuleMode } from './types';
import { ENV, cleanFolderList, cleanFolderName } from './env';
import { getLang, isLang, setLang, type Lang } from './i18n';

export const SETTINGS_KEY = 'transcoder_settings';

export const PROVIDERS: { id: LLMProvider; label: string; models: string[]; needsKey: boolean; keyHint?: string }[] = [
  { id: 'openai', label: 'OpenAI', models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o'], needsKey: true, keyHint: 'sk-…' },
  { id: 'anthropic', label: 'Anthropic', models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], needsKey: true, keyHint: 'sk-ant-…' },
  { id: 'gemini', label: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'], needsKey: true, keyHint: 'AIza…' },
  { id: 'ollama', label: 'Ollama (local)', models: ['llama3.1', 'qwen2.5', 'mistral'], needsKey: false },
  { id: 'openai-compatible', label: 'OpenAI-compatible', models: [], needsKey: false },
];

export const DEFAULT_PROMPTS_EN: AppSettings['prompts'] = {
  executive: `Write an executive summary of the meeting in three parts:
1. Context and goals — why the group met and the main topics.
2. Discussion and conclusions — the points debated and what was agreed.
3. Next steps — the agreed plan and deadlines.
Be direct; use short sentences and mention names when it helps.`,
  actionItems: `List the agreed actions (explicit and implicit), one per line, in the format:
[Owner] — Action — Deadline (or "no deadline")`,
  decisions: `List the decisions made, one per line, with a short rationale when it comes up in the conversation.`,
  customChatPrompt: `You are an assistant who knows the full transcript of this meeting.
Answer objectively, based only on what was said. Mention who said it when relevant. If the information is not in the transcript, say so.`,
};

export const DEFAULT_PROMPTS_PT: AppSettings['prompts'] = {
  executive: `Escreva um resumo executivo da reunião em três partes:
1. Contexto e objetivos — por que o grupo se reuniu e os temas centrais.
2. Discussão e conclusões — os pontos debatidos e os consensos.
3. Próximos passos — plano e prazos acordados.
Seja direto; use frases curtas e cite nomes quando ajudar.`,
  actionItems: `Liste as ações acordadas (explícitas e implícitas), uma por linha, no formato:
[Responsável] — Ação — Prazo (ou "sem prazo")`,
  decisions: `Liste as decisões tomadas, uma por linha, com uma breve justificativa quando ela aparecer na conversa.`,
  customChatPrompt: `Você é um assistente que conhece a transcrição completa desta reunião.
Responda com objetividade, baseando-se apenas no que foi dito. Cite quem disse quando for relevante. Se a informação não estiver na transcrição, diga isso.`,
};

/** Built-in prompts in the given interface language (used for "restore defaults"). */
export function defaultPrompts(lang: Lang = getLang()): AppSettings['prompts'] {
  return lang === 'pt-BR' ? DEFAULT_PROMPTS_PT : DEFAULT_PROMPTS_EN;
}

/** @deprecated kept for older imports: the English defaults. */
export const DEFAULT_PROMPTS = DEFAULT_PROMPTS_EN;

export const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: 'openai',
  providers: {
    openai: { apiKey: '', model: 'gpt-4.1-mini', baseUrl: 'https://api.openai.com/v1' },
    anthropic: { apiKey: '', model: 'claude-haiku-5-5' },
    gemini: { apiKey: '', model: 'gemini-2.5-flash' },
    ollama: { baseUrl: 'http://localhost:11434', model: 'llama3.1' },
    'openai-compatible': { apiKey: '', model: '', baseUrl: 'http://localhost:8000/v1' },
  },
  prompts: DEFAULT_PROMPTS_EN,
  autoSummarize: true,
  autoSummarizeType: 'all',
  includeAiSummaryInExport: true,
  autoExport: false,
  autoExportFormat: 'markdown',
  exportFolderPrefix: 'Captions',
  exportDateFormat: 'YYYY-MM-DD',
  exportFileNamePattern: '{time}_{title}',
  exportPromptLocation: false,
  googleDrive: {
    enabled: false,
    autoUpload: true,
    folderName: ENV.driveRootFolder,
    projectFolders: ENV.driveProjectFolders,
    defaultProjectFolder: ENV.driveDefaultProject,
    rules: [],
    organizeByDate: true,
    uploadFormat: 'markdown',
    clientId: '',
  },
  localRetentionDays: 0,
  retentionOnlyIfExported: true,
  minMeetingSeconds: 60,
  userEmail: '',
  aiLanguage: 'auto',
  widgetPosition: null,
  widgetCollapsed: false,
  theme: 'system',
  language: 'en',
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Deep merge used for defaults + stored values and for partial saves. Arrays and primitives replace. */
export function deepMerge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(patch)) return (patch === undefined ? base : (patch as T));
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(out[k]) && isPlainObject(v) ? deepMerge(out[k], v) : v;
  }
  return out as T;
}

/** Reads settings stored by v1 or v2 and normalises them. */
export function normalizeSettings(stored: unknown): AppSettings {
  const merged = deepMerge(DEFAULT_SETTINGS, stored ?? {});
  const legacy = (stored ?? {}) as Record<string, unknown>;
  // v1 → v2 renames
  if (legacy.floatingWidgetPosition && !legacy.widgetPosition) {
    merged.widgetPosition = null; // v1 coordinates used a different anchor; start fresh
  }
  // v1 default models that no longer exist
  const retired: Record<string, string> = {
    'gemini-1.5-flash': 'gemini-2.5-flash',
    'gemini-1.5-pro': 'gemini-2.5-pro',
    'claude-3-5-sonnet-20241022': 'claude-sonnet-5-5',
    'claude-3-5-haiku-20241022': 'claude-haiku-5-5',
  };
  for (const p of ['gemini', 'anthropic'] as const) {
    const m = merged.providers[p].model;
    if (retired[m]) merged.providers[p].model = retired[m];
  }
  // Project folders: always a clean, non-empty list that contains the default.
  const d = merged.googleDrive;
  const def = cleanFolderName(d.defaultProjectFolder ?? '') || ENV.driveDefaultProject;
  d.projectFolders = cleanFolderList([def, ...(Array.isArray(d.projectFolders) ? d.projectFolders : [])]);
  d.defaultProjectFolder = d.projectFolders.find((f) => f.toLowerCase() === def.toLowerCase()) ?? def;
  d.rules = (Array.isArray(d.rules) ? d.rules : []).filter((r) => r && typeof r === 'object').map(normalizeRule);
  // Interface language. Installs from before the bilingual release (no `language` stored, but other
  // settings saved) were Portuguese-only: keep them in Portuguese. New installs start in English.
  if (!isLang(legacy.language)) {
    merged.language = Object.keys(legacy).length ? 'pt-BR' : 'en';
  }
  delete (merged as unknown as Record<string, unknown>).floatingWidgetPosition;
  delete (merged as unknown as Record<string, unknown>).floatingWidgetCollapsed;
  delete (merged as unknown as Record<string, unknown>).recognitionLanguage;
  return merged;
}

/* ---------- recurring-meeting rules ---------- */

const MODES: RuleMode[] = ['inherit', 'auto', 'manual'];

export function newRule(patch: Partial<MeetingRule> = {}): MeetingRule {
  return normalizeRule({ id: `rule_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...patch });
}

function normalizeRule(r: Partial<MeetingRule>): MeetingRule {
  return {
    id: r.id || `rule_${Math.random().toString(36).slice(2, 10)}`,
    pattern: String(r.pattern ?? '').trim(),
    folder: cleanFolderName(String(r.folder ?? '')),
    upload: MODES.includes(r.upload as RuleMode) ? (r.upload as RuleMode) : 'inherit',
    export: MODES.includes(r.export as RuleMode) ? (r.export as RuleMode) : 'inherit',
    enabled: r.enabled !== false,
  };
}

/** Lower-case, accents stripped, spaces collapsed: "Reunião  Acme" → "reuniao acme". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** True when the title contains the pattern; "*" in the pattern matches anything. */
export function ruleMatches(pattern: string, title: string): boolean {
  const p = fold(pattern);
  if (!p) return false;
  const t = fold(title);
  if (!p.includes('*')) return t.includes(p);
  const re = p
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(re).test(t);
}

/** First enabled rule whose pattern matches the title. */
export function matchRule(rules: MeetingRule[] | undefined, title: string | undefined): MeetingRule | undefined {
  if (!title) return undefined;
  return (rules ?? []).find((r) => r.enabled && ruleMatches(r.pattern, title));
}

/** Applies a rule mode to a global on/off setting. */
export function ruleSays(mode: RuleMode | undefined, global: boolean): boolean {
  return mode === 'auto' ? true : mode === 'manual' ? false : global;
}

/**
 * Project folder to use for an upload, in order: the requested one, the folder the meeting
 * already lives in, the folder of the first rule matching its title, the default.
 * Names that are not in the configured list are skipped.
 */
export function resolveProjectFolder(
  drive: Pick<DriveSettings, 'projectFolders' | 'defaultProjectFolder'> & Partial<Pick<DriveSettings, 'rules'>>,
  requested?: string,
  current?: string,
  title?: string,
): string {
  const find = (name?: string) => {
    const n = cleanFolderName(name ?? '').toLowerCase();
    return n ? drive.projectFolders.find((f) => f.toLowerCase() === n) : undefined;
  };
  return find(requested) ?? find(current) ?? find(matchRule(drive.rules, title)?.folder) ?? drive.defaultProjectFolder;
}

/** OAuth Client ID typed in the Studio, falling back to the one from .env. */
export function googleClientId(drive: Pick<DriveSettings, 'clientId'>): string {
  return (drive.clientId ?? '').trim() || ENV.googleClientId;
}

export async function readSettings(): Promise<AppSettings> {
  const got = await chrome.storage.local.get(SETTINGS_KEY);
  const s = normalizeSettings(got[SETTINGS_KEY]);
  setLang(s.language);
  return s;
}
