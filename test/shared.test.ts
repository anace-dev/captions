import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, deepMerge, DEFAULT_SETTINGS, resolveProjectFolder, ruleMatches, matchRule, ruleSays, newRule } from '../src/shared/settings.ts';
import { cleanFolderList } from '../src/shared/env.ts';
import { downloadPath, driveFolderPath, toMarkdown } from '../src/shared/export.ts';
import { languageLine, parseAnalysisJson, transcriptForLLM } from '../src/background/llm.ts';
import { TAG_LABEL, dayLabel } from '../src/shared/format.ts';
import { defineMessages, getLang, locale, setLang, tr } from '../src/shared/i18n.ts';
import type { Meeting } from '../src/shared/types.ts';

const meeting: Meeting = {
  id: 'm1',
  platform: 'teams',
  title: 'Revisão: Q3 / metas?',
  startedAt: new Date(2026, 10, 17, 9, 5).getTime(),
  endedAt: new Date(2026, 10, 17, 9, 50).getTime(),
  utteranceCount: 2,
  summary: 'Resumo curto.',
  actionItems: ['Ana — enviar ata — sexta'],
  transcript: [
    { id: 'a', speaker: 'Ana', text: 'Vamos começar.', timestamp: new Date(2026, 10, 17, 9, 6).getTime(), isFinal: true },
    { id: 'b', speaker: 'Bruno', text: 'Fechado o prazo.', timestamp: new Date(2026, 10, 17, 9, 7).getTime(), isFinal: true, tags: ['decision'] },
  ],
};

test('v1 settings are upgraded without losing user values', () => {
  const s = normalizeSettings({
    activeProvider: 'gemini',
    providers: { gemini: { apiKey: 'AIza1', model: 'gemini-1.5-flash' } },
    floatingWidgetPosition: { x: 1, y: 2 },
    recognitionLanguage: 'pt-BR',
  });
  assert.equal(s.activeProvider, 'gemini');
  assert.equal(s.providers.gemini.apiKey, 'AIza1');
  assert.equal(s.providers.gemini.model, 'gemini-2.5-flash');
  assert.equal(s.providers.openai.model, DEFAULT_SETTINGS.providers.openai.model);
  assert.equal('floatingWidgetPosition' in s, false);
  assert.equal(s.minMeetingSeconds, 60);
});

test('deepMerge replaces arrays and keeps siblings', () => {
  const out = deepMerge({ a: { b: 1, c: 2 }, l: [1, 2] }, { a: { b: 5 }, l: [9] });
  assert.deepEqual(out, { a: { b: 5, c: 2 }, l: [9] });
});

test('download path follows folder, date and pattern settings and strips unsafe characters', () => {
  const p = downloadPath(meeting, { exportFolderPrefix: 'Captions', exportDateFormat: 'YYYY-MM-DD', exportFileNamePattern: '{time}_{title}' }, 'markdown');
  assert.equal(p, 'Captions/2026-11-17/09-05_Revisão_Q3_metas.md');
  const q = downloadPath(meeting, { exportFolderPrefix: 'X', exportDateFormat: 'YYYY/MM/DD', exportFileNamePattern: '{title}' }, 'json');
  assert.equal(q, 'X/2026/11/17/Revisão_Q3_metas.json');
});

test('markdown export contains summary, actions, marks and transcript', () => {
  const md = toMarkdown(meeting);
  assert.match(md, /^# Revisão: Q3 \/ metas\?/);
  assert.match(md, /## Summary\n\nResumo curto\./);
  assert.match(md, /- \[ \] Ana — enviar ata — sexta/);
  assert.match(md, /\*\*Decision\*\* · 09:07 · Bruno: Fechado o prazo\./);
  assert.match(md, /\*\*Ana\*\* · 09:06:00\nVamos começar\./);
  assert.match(md, /## Participants/);
  assert.match(md, /_Transcribed with Captions by anace\.dev — no bot in the call\._/);
  assert.doesNotMatch(toMarkdown(meeting, false), /## Summary/);
});

test('markdown export follows the interface language (pt-BR)', () => {
  setLang('pt-BR');
  try {
    const md = toMarkdown(meeting);
    assert.match(md, /## Resumo\n\nResumo curto\./);
    assert.match(md, /## Participantes/);
    assert.match(md, /\*\*Decisão\*\* · 09:07/);
    assert.match(md, /_Transcrito com Captions by anace\.dev — sem bot na chamada\._/);
    assert.equal(TAG_LABEL['action-item'], 'Ação');
  } finally {
    setLang('en');
  }
  assert.equal(TAG_LABEL['action-item'], 'Action');
  assert.equal(dayLabel(Date.now()), 'Today');
});

test('i18n: placeholders, language switch and fallback', () => {
  const t = defineMessages({ hi: 'Hello, {name} ({n})' }, { hi: 'Olá, {name} ({n})' });
  assert.equal(getLang(), 'en');
  assert.equal(t('hi', { name: 'Ana', n: 2 }), 'Hello, Ana (2)');
  assert.equal(t('hi', { name: 'Ana' }), 'Hello, Ana ({n})'); // missing vars stay visible
  assert.equal(locale(), 'en-US');
  setLang('pt-BR');
  assert.equal(t('hi', { name: 'Ana', n: 2 }), 'Olá, Ana (2)');
  assert.equal(tr('Yes', 'Sim'), 'Sim');
  assert.equal(locale(), 'pt-BR');
  setLang('fr'); // unknown → English
  assert.equal(getLang(), 'en');
  assert.equal(tr('Yes', 'Sim'), 'Yes');
  const partial = defineMessages({ a: 'A' }, {} as { a: string });
  setLang('pt-BR');
  assert.equal(partial('a'), 'A'); // missing Portuguese entry falls back to English
  setLang('en');
});

test('settings language: new installs English, pre-bilingual installs keep Portuguese', () => {
  assert.equal(normalizeSettings(undefined).language, 'en');
  assert.equal(normalizeSettings({ theme: 'dark' }).language, 'pt-BR');
  assert.equal(normalizeSettings({ language: 'en' }).language, 'en');
  assert.equal(normalizeSettings({ language: 'pt-BR' }).language, 'pt-BR');
  setLang('en'); // normalizeSettings must not leak a language change into later tests
});

test('LLM instructions are English and unknown answer languages fall back to auto', () => {
  assert.equal(languageLine('xx-YY'), languageLine('auto'));
  assert.match(transcriptForLLM(meeting), /\[tagged: decision\]/);
  assert.equal(transcriptForLLM({ ...meeting, transcript: [] }), '(no utterances recorded)');
});

test('analysis JSON is parsed even when wrapped in fences or prose', () => {
  const a = parseAnalysisJson('Claro! ```json\n{"summary":"S","decisions":["d1"],"actionItems":[{"owner":"Ana","task":"x"}]}\n```');
  assert.deepEqual(a, { summary: 'S', decisions: ['d1'], actionItems: ['Ana — x'] });
  assert.equal(parseAnalysisJson('sem json aqui'), null);
});

test('drive folder path: "/" in the root makes nested folders, date last', () => {
  assert.deepEqual(driveFolderPath(meeting, { folderName: 'Transcricao/Northwind', organizeByDate: true }), ['Transcricao', 'Northwind', '2026-11-17']);
  assert.deepEqual(driveFolderPath(meeting, { folderName: ' Atas \\ Cliente  X/ ', organizeByDate: false }), ['Atas', 'Cliente X']);
  assert.deepEqual(driveFolderPath(meeting, { folderName: '', organizeByDate: false }), ['Captions']);
});
test('drive folder path with a project: <root>/<project>/<date>', () => {
  assert.deepEqual(driveFolderPath(meeting, { folderName: 'Transcricao', organizeByDate: true }, 'Northwind'), ['Transcricao', 'Northwind', '2026-11-17']);
  assert.deepEqual(driveFolderPath(meeting, { folderName: 'Transcricao/Clientes', organizeByDate: false }, 'Northwind'), ['Transcricao', 'Clientes', 'Northwind']);
});

test('drive project folders: defaults, cleanup and default always in the list', () => {
  assert.deepEqual(DEFAULT_SETTINGS.googleDrive.projectFolders, ['Geral']);
  assert.equal(DEFAULT_SETTINGS.googleDrive.defaultProjectFolder, 'Geral');
  const old = normalizeSettings({ googleDrive: { folderName: 'Atas' } });
  assert.deepEqual(old.googleDrive.projectFolders, ['Geral']);
  const s = normalizeSettings({ googleDrive: { projectFolders: ['Cliente/A', ' ', 'cliente-a', 'Interno'], defaultProjectFolder: 'Comercial' } });
  assert.deepEqual(s.googleDrive.projectFolders, ['Comercial', 'Cliente-A', 'Interno']);
  assert.equal(s.googleDrive.defaultProjectFolder, 'Comercial');
  assert.deepEqual(cleanFolderList(['a', 'A', ' b ']), ['a', 'b']);
});

test('drive upload folder: requested, then current, then default', () => {
  const d = { projectFolders: ['Geral', 'Cliente ACME'], defaultProjectFolder: 'Geral' };
  assert.equal(resolveProjectFolder(d, 'cliente acme'), 'Cliente ACME');
  assert.equal(resolveProjectFolder(d, 'Inexistente', 'Cliente ACME'), 'Cliente ACME');
  assert.equal(resolveProjectFolder(d, undefined, 'Removida'), 'Geral');
  assert.equal(resolveProjectFolder(d), 'Geral');
});
test('meeting rules: title contains the pattern, case/accent-insensitive, * wildcard', () => {
  assert.equal(ruleMatches('[Acme] Daily Sync', '[ACME] daily sync'), true);
  assert.equal(ruleMatches('[Acme]', 'Reunião [Acme] Daily Sync | Microsoft Teams'), true);
  assert.equal(ruleMatches('reuniao comite', 'Reunião  Comitê de Crédito'), true);
  assert.equal(ruleMatches('comite de credito', 'Reunião Comitê'), false);
  assert.equal(ruleMatches('[Acme]*Daily', '[Acme] Ops Daily'), true);
  assert.equal(ruleMatches('[Acme]*Daily', 'Daily [Acme]'), false);
  assert.equal(ruleMatches('', 'qualquer'), false);
});

test('meeting rules: first enabled match wins and drives folder and automation', () => {
  const rules = [
    newRule({ pattern: 'Daily', folder: 'Geral', enabled: false }),
    newRule({ pattern: '[Acme]', folder: 'Acme', upload: 'auto', export: 'manual' }),
    newRule({ pattern: 'Daily', folder: 'Interno' }),
  ];
  assert.equal(matchRule(rules, '[Acme] Daily Sync')?.folder, 'Acme');
  assert.equal(matchRule(rules, 'Daily time')?.folder, 'Interno');
  assert.equal(matchRule(rules, 'Outra'), undefined);
  assert.equal(ruleSays('auto', false), true);
  assert.equal(ruleSays('manual', true), false);
  assert.equal(ruleSays('inherit', true), true);
  assert.equal(ruleSays(undefined, false), false);

  const d = { projectFolders: ['Geral', 'Acme'], defaultProjectFolder: 'Geral', rules };
  assert.equal(resolveProjectFolder(d, undefined, undefined, '[Acme] Daily Sync'), 'Acme');
  assert.equal(resolveProjectFolder(d, 'Geral', undefined, '[Acme] Daily Sync'), 'Geral'); // explicit choice wins
  assert.equal(resolveProjectFolder(d, undefined, 'Geral', '[Acme] Daily Sync'), 'Geral'); // already uploaded there
  assert.equal(resolveProjectFolder(d, undefined, undefined, 'Daily time'), 'Geral'); // "Interno" is not configured
});

test('meeting rules are normalised from stored settings', () => {
  const s = normalizeSettings({ googleDrive: { rules: [{ pattern: ' [Acme] ', folder: 'Acme/X', upload: 'bogus' }, null] } });
  assert.equal(s.googleDrive.rules.length, 1);
  const r = s.googleDrive.rules[0];
  assert.equal(r.pattern, '[Acme]');
  assert.equal(r.folder, 'Acme-X');
  assert.equal(r.upload, 'inherit');
  assert.equal(r.export, 'inherit');
  assert.equal(r.enabled, true);
  assert.ok(r.id);
  assert.deepEqual(DEFAULT_SETTINGS.googleDrive.rules, []);
});