import { useEffect, useRef, useState } from 'preact/hooks';
import { send, type DeepPartial } from '../shared/messages';
import { PROVIDERS, deepMerge, defaultPrompts, matchRule, newRule } from '../shared/settings';
import type { AnalysisType, AppSettings, LLMProvider, MeetingRule, RuleMode } from '../shared/types';
import { downloadPath, driveFolderPath } from '../shared/export';
import { ENV, cleanFolderName } from '../shared/env';
import { LANGUAGES, getLang, type Lang } from '../shared/i18n';
import { Icon, type IconName } from '../ui/icons';
import { applyLanguage } from '../ui/common';
import { Field, Seg, Toggle, ask, toast } from './kit';
import { t } from './Settings.i18n';

const sections = (): [string, string, IconName][] => [
  ['ai', t('secAi'), 'sparkles'],
  ['export', t('secExport'), 'download'],
  ['drive', t('secDrive'), 'cloud'],
  ['privacy', t('secPrivacy'), 'shield'],
  ['look', t('secLook'), 'settings'],
];

/** AI answer languages. Native names stay as-is; only 'auto' is translated. */
const aiLangs = (): [string, string][] => [
  ['auto', t('langAuto')],
  ['en-US', 'English'],
  ['pt-BR', 'Português (Brasil)'],
  ['pt-PT', 'Português (Portugal)'],
  ['es-ES', 'Español'],
  ['fr-FR', 'Français'],
  ['de-DE', 'Deutsch'],
  ['it-IT', 'Italiano'],
];

function samePrompts(a: AppSettings['prompts'], b: AppSettings['prompts']): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof AppSettings['prompts']>;
  for (const k of keys) if ((a[k] ?? '') !== (b[k] ?? '')) return false;
  return true;
}

function endpointOrigin(s: AppSettings): string | null {
  const p = s.activeProvider;
  try {
    if (p === 'anthropic') return 'https://api.anthropic.com/*';
    if (p === 'gemini') return 'https://generativelanguage.googleapis.com/*';
    const base = p === 'ollama' ? s.providers.ollama.baseUrl : s.providers[p].baseUrl || 'https://api.openai.com/v1';
    const u = new URL(base);
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}

/** Ask Chrome for access to the AI endpoint (must run inside a click handler). */
async function grantEndpoint(s: AppSettings): Promise<boolean> {
  const origin = endpointOrigin(s);
  if (!origin) return true;
  try {
    if (await chrome.permissions.contains({ origins: [origin] })) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return true; // origin not declarable (e.g. already covered); let the request try
  }
}

/** Editable list of Drive project folders with a default (radio). */
function ProjectFolders({ folders, def, onChange }: { folders: string[]; def: string; onChange: (folders: string[], def: string) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const name = cleanFolderName(draft);
    if (!name) return;
    if (folders.some((f) => f.toLowerCase() === name.toLowerCase())) return toast(t('folderExists'), 'info');
    onChange([...folders, name], def);
    setDraft('');
  };
  const remove = (f: string) => {
    const next = folders.filter((x) => x !== f);
    onChange(next, f === def ? next[0] : def);
  };
  return (
    <Field label={t('projectFolders')} hint={t('projectFoldersHint')} wide>
      <div class="folder-list" role="radiogroup" aria-label={t('defaultFolder')}>
        {folders.map((f) => (
          <div class="folder-row" key={f}>
            <label>
              <input type="radio" name="drive-default-folder" checked={f === def} onChange={() => onChange(folders, f)} />
              <span>{f}</span>
              {f === def && <span class="faint"> {t('defaultTag')}</span>}
            </label>
            <button type="button" class="btn sm danger" disabled={folders.length <= 1} onClick={() => remove(f)} aria-label={t('removeNamed', { name: f })}>
              {t('remove')}
            </button>
          </div>
        ))}
      </div>
      <div class="folder-add">
        <input
          class="input"
          value={draft}
          placeholder={t('newFolderPlaceholder')}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())}
        />
        <button type="button" class="btn" onClick={add} disabled={!cleanFolderName(draft)}>
          {t('add')}
        </button>
      </div>
    </Field>
  );
}

const modeLabels = (): [RuleMode, string][] => [
  ['inherit', t('modeInherit')],
  ['auto', t('modeAuto')],
  ['manual', t('modeManual')],
];

/** Recurring-meeting rules: title pattern → project folder + automatic upload/export. */
function MeetingRules({
  rules,
  folders,
  def,
  autoUpload,
  autoExport,
  onChange,
}: {
  rules: MeetingRule[];
  folders: string[];
  def: string;
  autoUpload: boolean;
  autoExport: boolean;
  onChange: (rules: MeetingRule[]) => void;
}) {
  const [probe, setProbe] = useState('');
  const set = (id: string, p: Partial<MeetingRule>) => onChange(rules.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rules.length) return;
    const next = rules.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const hit = probe.trim() ? matchRule(rules, probe) : undefined;
  const autoWord = (on: boolean) => (on ? t('hintAuto') : t('hintManual'));
  const modeHint = (m: RuleMode, global: boolean) => (m === 'inherit' ? autoWord(global) : autoWord(m === 'auto'));
  const MODE_LABEL = modeLabels();

  return (
    <Field label={t('rulesLabel')} hint={t('rulesHint')} wide>
      {rules.length > 0 && (
        <div class="rule-list">
          {rules.map((r, i) => (
            <div class={`rule-row ${r.enabled ? '' : 'off'}`} key={r.id}>
              <div class="rule-main">
                <label class="rule-on" title={r.enabled ? t('ruleOn') : t('ruleOff')}>
                  <input type="checkbox" checked={r.enabled} onChange={(e) => set(r.id, { enabled: (e.target as HTMLInputElement).checked })} aria-label={t('ruleOn')} />
                </label>
                <input
                  class="input"
                  value={r.pattern}
                  placeholder={t('rulePatternPlaceholder')}
                  aria-label={t('rulePatternLabel')}
                  onInput={(e) => set(r.id, { pattern: (e.target as HTMLInputElement).value })}
                />
                <div class="rule-order">
                  <button type="button" class="btn sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('ruleUp')}>
                    ↑
                  </button>
                  <button type="button" class="btn sm" disabled={i === rules.length - 1} onClick={() => move(i, 1)} aria-label={t('ruleDown')}>
                    ↓
                  </button>
                  <button type="button" class="btn sm danger" onClick={() => onChange(rules.filter((x) => x.id !== r.id))} aria-label={t('ruleRemove')}>
                    {t('remove')}
                  </button>
                </div>
              </div>
              <div class="rule-opts">
                <label>
                  <span class="faint">{t('folder')}</span>
                  <select class="select" value={folders.includes(r.folder) ? r.folder : ''} onChange={(e) => set(r.id, { folder: (e.target as HTMLSelectElement).value })}>
                    <option value="">{t('defaultFolderNamed', { name: def })}</option>
                    {folders.map((f) => (
                      <option value={f} key={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span class="faint">{t('uploadToDrive')}</span>
                  <select class="select" value={r.upload} onChange={(e) => set(r.id, { upload: (e.target as HTMLSelectElement).value as RuleMode })}>
                    {MODE_LABEL.map(([v, l]) => (
                      <option value={v} key={v}>
                        {v === 'inherit' ? `${l} (${modeHint(v, autoUpload)})` : l}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span class="faint">{t('downloadLocal')}</span>
                  <select class="select" value={r.export} onChange={(e) => set(r.id, { export: (e.target as HTMLSelectElement).value as RuleMode })}>
                    {MODE_LABEL.map(([v, l]) => (
                      <option value={v} key={v}>
                        {v === 'inherit' ? `${l} (${modeHint(v, autoExport)})` : l}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {r.folder && !folders.includes(r.folder) && <div class="field-hint">{t('ruleFolderGone', { name: r.folder })}</div>}
            </div>
          ))}
        </div>
      )}
      <div class="folder-add">
        <button type="button" class="btn" onClick={() => onChange([...rules, newRule({ folder: def })])}>
          <Icon name="plus" size={14} /> {t('newRule')}
        </button>
        <input class="input" value={probe} placeholder={t('testTitle')} aria-label={t('testTitleLabel')} onInput={(e) => setProbe((e.target as HTMLInputElement).value)} />
      </div>
      {probe.trim() && (
        <div class="field-hint">
          {hit
            ? t('probeHit', {
                pattern: hit.pattern,
                folder: folders.includes(hit.folder) ? hit.folder : def,
                drive: modeHint(hit.upload, autoUpload),
                download: modeHint(hit.export, autoExport),
              })
            : t('probeMiss', { folder: def, drive: autoWord(autoUpload), download: autoWord(autoExport) })}
        </div>
      )}
    </Field>
  );
}

export function SettingsView({ settings, onChange, section }: { settings: AppSettings; onChange: (s: AppSettings) => void; section?: string }) {
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [busy, setBusy] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showPrompts, setShowPrompts] = useState(false);
  const pending = useRef<DeepPartial<AppSettings>>({});
  const timer = useRef(0);

  useEffect(() => {
    if (section) document.getElementById(`sec-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [section]);

  useEffect(() => setS(settings), [settings.googleDrive.accessToken, settings.googleDrive.enabled, settings.googleDrive.needsReconnect]);

  const patch = (p: DeepPartial<AppSettings>) => {
    setS((cur) => deepMerge(cur, p));
    pending.current = deepMerge(pending.current, p);
    setSaved('saving');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const next = await send('settings/save', pending.current);
      pending.current = {};
      onChange(next);
      setSaved('saved');
      setTimeout(() => setSaved('idle'), 1500);
    }, 450);
  };

  const flush = async () => {
    clearTimeout(timer.current);
    if (Object.keys(pending.current).length) {
      const next = await send('settings/save', pending.current);
      pending.current = {};
      onChange(next);
    }
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await flush();
      await fn();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const setLanguage = (next: Lang) => {
    const prev = (s.language ?? getLang()) as Lang;
    if (next === prev) return;
    const p: DeepPartial<AppSettings> = { language: next };
    // Untouched prompts follow the interface language; customized ones are kept.
    if (samePrompts(s.prompts, defaultPrompts(prev))) p.prompts = defaultPrompts(next);
    applyLanguage(next);
    patch(p);
  };

  const prov = PROVIDERS.find((p) => p.id === s.activeProvider)!;
  const p = s.activeProvider;
  const cfg = p === 'ollama' ? { apiKey: '', ...s.providers.ollama } : s.providers[p];
  const setProv = (v: Partial<{ apiKey: string; model: string; baseUrl: string }>) => patch({ providers: { [p]: v } });

  const sample = downloadPath(
    { id: 'x', platform: 'meet', title: t('sampleTitle'), startedAt: new Date(2026, 10, 17, 14, 30).getTime(), utteranceCount: 0, transcript: [] },
    s,
    s.autoExportFormat,
  );

  const d = s.googleDrive;
  const LANGS = aiLangs();

  const clientIdField = (
    <Field
      label={t('clientIdLabel')}
      hint={
        <>
          {ENV.googleClientId ? t('clientIdEnv') : t('clientIdNeeded')}
          {t('clientIdCreate')} <span class="mono">{chrome.identity?.getRedirectURL?.() ?? ''}</span>
        </>
      }
      wide
    >
      <input
        class="input mono"
        value={d.clientId ?? ''}
        placeholder={ENV.googleClientId || '0000-xxxx.apps.googleusercontent.com'}
        onInput={(e) => patch({ googleDrive: { clientId: (e.target as HTMLInputElement).value.trim() } })}
      />
    </Field>
  );

  return (
    <div class="page settings">
      <header class="page-head sticky">
        <div>
          <h1>{t('title')}</h1>
          <p class="muted">{t('subtitle')}</p>
        </div>
        <span class={`save-state ${saved}`}>
          {saved === 'saving' ? (
            t('saving')
          ) : saved === 'saved' ? (
            <>
              <Icon name="check" size={14} /> {t('saved')}
            </>
          ) : (
            ''
          )}
        </span>
      </header>

      <nav class="sec-nav">
        {sections().map(([id, label, icon]) => (
          <a key={id} href={`#/settings/${id}`} class={section === id ? 'on' : ''}>
            <Icon name={icon} size={14} /> {label}
          </a>
        ))}
      </nav>

      {/* ---------- AI ---------- */}
      <section class="sec" id="sec-ai">
        <div class="sec-head">
          <h2>{t('secAi')}</h2>
          <p class="muted">{t('aiIntro')}</p>
        </div>
        <div class="sec-body">
          <Field label={t('provider')} wide>
            <div class="providers">
              {PROVIDERS.map((x) => (
                <button key={x.id} type="button" class={`prov ${p === x.id ? 'on' : ''}`} onClick={() => patch({ activeProvider: x.id as LLMProvider })}>
                  <span class="prov-name">{x.label}</span>
                  <span class="prov-sub faint">{x.needsKey ? t('apiKey') : x.id === 'ollama' ? t('localPc') : t('ownUrl')}</span>
                </button>
              ))}
            </div>
          </Field>

          <div class="grid2">
            {prov.needsKey || p === 'openai-compatible' ? (
              <Field label={p === 'openai-compatible' ? t('keyOptional') : t('apiKey')} hint={t('keyHint')}>
                <div class="with-btn">
                  <input
                    class="input mono"
                    type={showKey ? 'text' : 'password'}
                    placeholder={prov.keyHint ?? ''}
                    value={cfg.apiKey}
                    autocomplete="off"
                    spellcheck={false}
                    onInput={(e) => setProv({ apiKey: (e.target as HTMLInputElement).value.trim() })}
                  />
                  <button type="button" class="btn sm ghost" onClick={() => setShowKey(!showKey)}>
                    {showKey ? t('hide') : t('show')}
                  </button>
                </div>
              </Field>
            ) : null}
            <Field label={t('model')}>
              <input
                class="input mono"
                list="models"
                value={cfg.model}
                placeholder={prov.models[0] ?? t('modelPlaceholder')}
                onInput={(e) => setProv({ model: (e.target as HTMLInputElement).value.trim() })}
              />
              <datalist id="models">
                {prov.models.map((m) => (
                  <option value={m} key={m} />
                ))}
              </datalist>
            </Field>
            {(p === 'ollama' || p === 'openai-compatible' || p === 'openai') && (
              <Field label={t('baseUrl')} hint={p === 'ollama' ? t('baseUrlOllama') : p === 'openai' ? t('baseUrlOpenai') : t('baseUrlCompat')}>
                <input class="input mono" value={cfg.baseUrl ?? ''} onInput={(e) => setProv({ baseUrl: (e.target as HTMLInputElement).value.trim() })} />
              </Field>
            )}
            <Field label={t('answerLang')}>
              <select class="select" value={s.aiLanguage || 'auto'} onChange={(e) => patch({ aiLanguage: (e.target as HTMLSelectElement).value })}>
                {LANGS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div class="row-actions">
            <button
              class="btn"
              disabled={busy === 'test'}
              onClick={async () => {
                const granted = await grantEndpoint(s);
                if (!granted) return toast(t('permDenied'), 'err');
                await run('test', async () => {
                  const r = await send('ai/test');
                  toast(t('connectedReply', { reply: r.reply.slice(0, 60) }));
                });
              }}
            >
              <Icon name={busy === 'test' ? 'refresh' : 'check'} size={15} class={busy === 'test' ? 'spin' : ''} />
              {busy === 'test' ? t('testing') : t('testConn')}
            </button>
          </div>

          <div class="divider" />

          <Toggle label={t('autoSummarize')} hint={t('autoSummarizeHint')} checked={s.autoSummarize} onChange={(v) => patch({ autoSummarize: v })} />
          {s.autoSummarize && (
            <Field label={t('whatToGenerate')}>
              <Seg<AnalysisType>
                value={s.autoSummarizeType}
                onChange={(v) => patch({ autoSummarizeType: v })}
                options={[
                  ['all', t('genAll')],
                  ['executive', t('genExecutive')],
                  ['actionItems', t('genActions')],
                  ['decisions', t('genDecisions')],
                ]}
              />
            </Field>
          )}

          <button type="button" class="disclosure" aria-expanded={showPrompts} onClick={() => setShowPrompts(!showPrompts)}>
            <Icon name={showPrompts ? 'chevronDown' : 'chevronRight'} size={14} /> {t('customizePrompts')}
          </button>
          {showPrompts && (
            <div class="prompts">
              {(
                [
                  ['executive', t('promptExecutive')],
                  ['decisions', t('promptDecisions')],
                  ['actionItems', t('promptActions')],
                  ['customChatPrompt', t('promptChat')],
                ] as const
              ).map(([k, l]) => (
                <Field key={k} label={l} wide>
                  <textarea class="textarea" rows={4} value={s.prompts[k]} onInput={(e) => patch({ prompts: { [k]: (e.target as HTMLTextAreaElement).value } })} />
                </Field>
              ))}
              <button type="button" class="btn sm ghost" onClick={() => patch({ prompts: defaultPrompts() })}>
                <Icon name="refresh" size={13} /> {t('restoreDefault')}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ---------- Export ---------- */}
      <section class="sec" id="sec-export">
        <div class="sec-head">
          <h2>{t('secExport')}</h2>
          <p class="muted">{t('exportIntro')}</p>
        </div>
        <div class="sec-body">
          <Toggle label={t('autoExport')} checked={s.autoExport} onChange={(v) => patch({ autoExport: v })} />
          <div class="grid2">
            <Field label={t('format')}>
              <Seg
                value={s.autoExportFormat}
                onChange={(v) => patch({ autoExportFormat: v })}
                options={[
                  ['markdown', 'Markdown'],
                  ['txt', t('formatText')],
                  ['json', 'JSON'],
                ]}
              />
            </Field>
            <Field label={t('exportFolder')}>
              <input class="input" value={s.exportFolderPrefix} onInput={(e) => patch({ exportFolderPrefix: (e.target as HTMLInputElement).value })} />
            </Field>
            <Field label={t('dateSubfolders')}>
              <select class="select" value={s.exportDateFormat} onChange={(e) => patch({ exportDateFormat: (e.target as HTMLSelectElement).value as AppSettings['exportDateFormat'] })}>
                <option value="YYYY-MM-DD">2026-11-17</option>
                <option value="YYYY/MM/DD">2026 / 11 / 17</option>
                <option value="YYYY-MM">2026-11</option>
                <option value="none">{t('noSubfolder')}</option>
              </select>
            </Field>
            <Field
              label={t('fileName')}
              hint={
                <>
                  {t('fileNameHint')} {'{title}'}, {'{date}'}, {'{time}'}, {'{platform}'}
                </>
              }
            >
              <input class="input mono" value={s.exportFileNamePattern} onInput={(e) => patch({ exportFileNamePattern: (e.target as HTMLInputElement).value })} />
            </Field>
          </div>
          <div class="preview">
            <Icon name="folder" size={14} /> Downloads/<span class="mono">{sample}</span>
          </div>
          <Toggle label={t('includeAi')} checked={s.includeAiSummaryInExport} onChange={(v) => patch({ includeAiSummaryInExport: v })} />
          <Toggle label={t('askWhere')} hint={t('askWhereHint')} checked={s.exportPromptLocation} onChange={(v) => patch({ exportPromptLocation: v })} />
        </div>
      </section>

      {/* ---------- Drive ---------- */}
      <section class="sec" id="sec-drive">
        <div class="sec-head">
          <h2>{t('secDrive')}</h2>
          <p class="muted">{t('driveIntro')}</p>
        </div>
        <div class="sec-body">
          {d.enabled && d.userEmail && d.needsReconnect && (
            <div class="reconnect">
              <Icon name="alert" size={16} />
              <div>
                <strong>{t('reloginTitle')}</strong>
                <span>{t('reloginBody')}</span>
              </div>
              <button
                class="btn sm primary"
                disabled={busy === 'drive'}
                onClick={() =>
                  run('drive', async () => {
                    const next = await send('drive/connect', { clientId: s.googleDrive.clientId || undefined });
                    onChange(next);
                    setS(next);
                    const r = await send('drive/sync-all');
                    toast(r.uploaded ? t('reconnectedSent', { n: r.uploaded }) : t('reconnected'));
                  })
                }
              >
                {t('reconnect')}
              </button>
            </div>
          )}
          {d.enabled && d.userEmail ? (
            <div class="account">
              {d.userPicture ? (
                <img src={d.userPicture} width="36" height="36" alt="" referrerpolicy="no-referrer" />
              ) : (
                <span class="account-ph">
                  <Icon name="cloud" />
                </span>
              )}
              <div>
                <strong>{d.userName || d.userEmail}</strong>
                <div class="faint">{d.userEmail}</div>
              </div>
              <span class="grow" />
              <button
                class="btn sm"
                disabled={busy === 'sync'}
                onClick={() =>
                  run('sync', async () => {
                    const r = await send('drive/sync-all');
                    toast(
                      r.total ? t('syncResult', { uploaded: r.uploaded, total: r.total }) + (r.failed ? t('syncFailed', { n: r.failed }) : '') : t('syncNothing'),
                      r.failed ? 'err' : 'ok',
                    );
                  })
                }
              >
                <Icon name="refresh" size={14} class={busy === 'sync' ? 'spin' : ''} /> {t('uploadPending')}
              </button>
              <button
                class="btn sm danger"
                onClick={() =>
                  run('disc', async () => {
                    const next = await send('drive/disconnect');
                    onChange(next);
                    setS(next);
                  })
                }
              >
                {t('disconnect')}
              </button>
            </div>
          ) : (
            <div class="connect">
              <button
                class="btn primary"
                disabled={busy === 'drive'}
                onClick={() =>
                  run('drive', async () => {
                    const next = await send('drive/connect', { clientId: s.googleDrive.clientId || undefined });
                    onChange(next);
                    setS(next);
                    toast(t('connectedAs', { email: next.googleDrive.userEmail }));
                  })
                }
              >
                <Icon name="cloud" size={15} /> {busy === 'drive' ? t('connecting') : t('connectDrive')}
              </button>
              {ENV.googleClientId ? (
                <details class="advanced" style={{ display: 'grid', gap: 10 }}>
                  <summary class="faint" style={{ cursor: 'pointer' }}>
                    {t('advancedOAuth')}
                  </summary>
                  {clientIdField}
                </details>
              ) : (
                clientIdField
              )}
            </div>
          )}
          <div class="grid2">
            <Field label={t('driveRoot')} hint={t('driveRootHint')}>
              <input class="input" value={d.folderName} onInput={(e) => patch({ googleDrive: { folderName: (e.target as HTMLInputElement).value } })} />
            </Field>
            <Field label={t('format')}>
              <Seg
                value={d.uploadFormat}
                onChange={(v) => patch({ googleDrive: { uploadFormat: v } })}
                options={[
                  ['markdown', 'Markdown'],
                  ['txt', t('formatText')],
                  ['json', 'JSON'],
                ]}
              />
            </Field>
          </div>
          <ProjectFolders
            folders={d.projectFolders}
            def={d.defaultProjectFolder}
            onChange={(projectFolders, defaultProjectFolder) => patch({ googleDrive: { projectFolders, defaultProjectFolder } })}
          />
          <p class="field-hint">
            {t('defaultDest')}{' '}
            <span class="mono">
              {t('myDrive')} / {driveFolderPath({ startedAt: Date.now() }, d, d.defaultProjectFolder).join(' / ')} /
            </span>
            . {t('defaultDestAfter')}
          </p>
          <MeetingRules
            rules={d.rules}
            folders={d.projectFolders}
            def={d.defaultProjectFolder}
            autoUpload={d.autoUpload}
            autoExport={s.autoExport}
            onChange={(rules) => patch({ googleDrive: { rules } })}
          />
          <Toggle label={t('autoUpload')} hint={t('autoUploadHint')} checked={d.autoUpload} onChange={(v) => patch({ googleDrive: { autoUpload: v } })} />
          <Toggle label={t('organizeByDate')} checked={d.organizeByDate} onChange={(v) => patch({ googleDrive: { organizeByDate: v } })} />
        </div>
      </section>

      {/* ---------- Privacy ---------- */}
      <section class="sec" id="sec-privacy">
        <div class="sec-head">
          <h2>{t('secPrivacy')}</h2>
          <p class="muted">{t('privacyIntro')}</p>
        </div>
        <div class="sec-body">
          <div class="grid2">
            <Field label={t('minLen')} hint={t('minLenHint')}>
              <select class="select" value={String(s.minMeetingSeconds)} onChange={(e) => patch({ minMeetingSeconds: Number((e.target as HTMLSelectElement).value) })}>
                <option value="0">{t('neverDiscard')}</option>
                <option value="30">{t('sec30')}</option>
                <option value="60">{t('min1')}</option>
                <option value="180">{t('min3')}</option>
                <option value="300">{t('min5')}</option>
              </select>
            </Field>
            <Field label={t('retention')}>
              <select class="select" value={String(s.localRetentionDays)} onChange={(e) => patch({ localRetentionDays: Number((e.target as HTMLSelectElement).value) })}>
                <option value="0">{t('never')}</option>
                {[7, 14, 30, 60, 90, 180, 365].map((n) => (
                  <option value={String(n)} key={n}>
                    {t('days', { n })}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('yourEmail')} hint={t('yourEmailHint')}>
              <input class="input" type="email" value={s.userEmail ?? ''} onInput={(e) => patch({ userEmail: (e.target as HTMLInputElement).value.trim() })} />
            </Field>
          </div>
          <Toggle label={t('onlyExported')} checked={s.retentionOnlyIfExported} onChange={(v) => patch({ retentionOnlyIfExported: v })} />
          {s.localRetentionDays > 0 && (
            <div class="row-actions">
              <button
                class="btn danger"
                onClick={async () => {
                  const ok = await ask({
                    title: t('purgeTitle', { n: s.localRetentionDays }),
                    body: s.retentionOnlyIfExported ? t('purgeKeep') : t('purgeIrreversible'),
                    confirm: t('purgeNow'),
                    danger: true,
                  });
                  if (ok)
                    await run('purge', async () => {
                      const r = await send('data/purge', { days: s.localRetentionDays });
                      toast(t('purged', { n: r.purged }) + (r.preserved ? t('purgedKept', { n: r.preserved }) : ''));
                    });
                }}
              >
                <Icon name="trash" size={14} /> {t('purgeNow')}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ---------- Look ---------- */}
      <section class="sec" id="sec-look">
        <div class="sec-head">
          <h2>{t('secLook')}</h2>
          <p class="muted">{t('lookIntro')}</p>
        </div>
        <div class="sec-body">
          <Field label="Language / Idioma" hint={t('languageHint')}>
            <select class="select" value={s.language ?? getLang()} onChange={(e) => setLanguage((e.target as HTMLSelectElement).value as Lang)}>
              {LANGUAGES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('theme')}>
            <Seg
              value={s.theme}
              onChange={(v) => patch({ theme: v })}
              options={[
                ['system', t('themeSystem')],
                ['light', t('themeLight')],
                ['dark', t('themeDark')],
              ]}
            />
          </Field>
          <Toggle label={t('startCollapsed')} hint={t('startCollapsedHint')} checked={s.widgetCollapsed} onChange={(v) => patch({ widgetCollapsed: v })} />
          <div class="row-actions">
            <button class="btn sm ghost" onClick={() => patch({ widgetPosition: null })}>
              <Icon name="refresh" size={13} /> {t('resetPanel')}
            </button>
          </div>
        </div>
      </section>

      <footer class="about faint">
        Captions by anace.dev {chrome.runtime.getManifest?.().version} · {t('footer')}
      </footer>
    </div>
  );
}
