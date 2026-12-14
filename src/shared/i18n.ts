/**
 * Tiny i18n layer. English is the default; Portuguese (Brazil) is the second language.
 *
 * Every module keeps its own messages next to it (e.g. `Settings.i18n.ts`) built with
 * `defineMessages(en, pt)`. The Portuguese object must have exactly the English keys — the
 * compiler enforces it — so a missing translation is a type error, not a blank label.
 *
 *   const t = defineMessages({ hello: 'Hello, {name}' }, { hello: 'Olá, {name}' });
 *   t('hello', { name: 'Ana' })
 *
 * The current language is per JS context (service worker, content script, popup, studio):
 * - service worker: `readSettings()` calls `setLang()` every time settings are read;
 * - UIs: call `applyLanguage(settings.language)` (ui/common) after `settings/get`.
 * Pure modules and tests use the default ('en') unless they call `setLang`.
 */

export type Lang = 'en' | 'pt-BR';

export const LANGUAGES: [Lang, string][] = [
  ['en', 'English'],
  ['pt-BR', 'Português (Brasil)'],
];

let current: Lang = 'en';

export function isLang(v: unknown): v is Lang {
  return v === 'en' || v === 'pt-BR';
}

export function setLang(lang: unknown): void {
  current = isLang(lang) ? lang : 'en';
}

export function getLang(): Lang {
  return current;
}

/** BCP-47 locale for Intl / toLocaleString. */
export function locale(): string {
  return current === 'pt-BR' ? 'pt-BR' : 'en-US';
}

type Vars = Record<string, string | number | undefined | null>;

function fill(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

/** Builds a translator for one module. `pt` must provide every key of `en`. */
export function defineMessages<K extends string>(en: Record<K, string>, pt: Record<K, string>) {
  const dicts: Record<Lang, Record<K, string>> = { en, 'pt-BR': pt };
  return (key: K, vars?: Vars): string => fill(dicts[current][key] ?? en[key] ?? key, vars);
}

/** Picks the string for the current language from an inline pair (for one-offs). */
export function tr(en: string, pt: string, vars?: Vars): string {
  return fill(current === 'pt-BR' ? pt : en, vars);
}
