/**
 * Takes Chrome Web Store screenshots from the demo pages in store/shots.
 *   npm run store:shots            (English, the store language)
 *   npm run store:shots -- pt-BR   (Portuguese)
 * Needs Chrome or Edge installed. Starts its own Vite server (vite.store.config.ts).
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const lang = process.argv[2] === 'pt-BR' ? 'pt-BR' : 'en';
const out = resolve('store', 'images', lang);
mkdirSync(out, { recursive: true });

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean);
const chrome = browsers.find((p) => existsSync(p));
if (!chrome) throw new Error('Chrome not found: set CHROME_PATH');

const server = await createServer({ configFile: 'vite.store.config.ts', logLevel: 'error' });
await server.listen();
const base = 'http://localhost:5199';
// Separate profile: otherwise Chrome hands the call to an already-open window and never exits.
const profile = mkdtempSync(join(tmpdir(), 'captions-shots-'));

const shots = [
  // [file, path, width, height]
  ['1-live-widget.png', `/store/shots/meeting.html?lang=${lang}`, 1280, 800],
  ['2-summary.png', `/store/shots/studio.html?lang=${lang}#/m/demo-roadmap`, 1280, 800],
  ['3-transcript.png', `/store/shots/studio.html?lang=${lang}&click=${lang === 'pt-BR' ? 'Transcri' : 'Transcript'}#/m/demo-roadmap`, 1280, 800],
  ['4-overview.png', `/store/shots/studio.html?lang=${lang}#/`, 1280, 800],
  ['5-drive-rules.png', `/store/shots/studio.html?lang=${lang}&scroll=%23sec-drive#/settings/drive`, 1280, 800],
  ['promo-small-440x280.png', `/store/shots/promo.html?size=small&lang=${lang}`, 440, 280],
  ['promo-marquee-1400x560.png', `/store/shots/promo.html?size=marquee&lang=${lang}`, 1400, 560],
];

try {
  for (const [file, path, w, h] of shots) {
    const target = resolve(out, file);
    // async on purpose: a sync call would block the Vite server running in this same process
    await promisify(execFile)(chrome, [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${w},${h}`,
      '--virtual-time-budget=6000',
      `--screenshot=${target}`,
      base + path,
    ], { timeout: 60_000 });
    console.log('✓', target);
  }
} finally {
  await server.close();
  rmSync(profile, { recursive: true, force: true });
}
