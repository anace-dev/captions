/**
 * Renders src/assets/icons/icon.svg (and icon-16.svg) to the PNGs used by the manifest,
 * with transparent background, using headless Chrome/Edge.   npm run icons
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome not found: set CHROME_PATH');

const dir = resolve('src/assets/icons');
const tmp = mkdtempSync(join(tmpdir(), 'captions-icons-'));
try {
  for (const size of [16, 32, 48, 128]) {
    const svg = readFileSync(join(dir, size === 16 ? 'icon-16.svg' : 'icon.svg'), 'utf8');
    const html = join(tmp, `i${size}.html`);
    writeFileSync(
      html,
      `<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style>` +
        `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`,
    );
    await promisify(execFile)(chrome, [
      '--headless=new',
      `--user-data-dir=${join(tmp, 'profile')}`,
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${join(dir, `icon-${size}.png`)}`,
      pathToFileURL(html).href,
    ], { timeout: 60_000 });
    console.log('✓', `icon-${size}.png`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
