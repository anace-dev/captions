// Packs dist/ into release/captions-anace-v<version>.zip (Windows, macOS, Linux).
// Entry names always use "/" — PowerShell 5's Compress-Archive writes "\", which breaks the
// package on macOS/Linux and is rejected by some stores.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('manifest.json', 'utf8'));
mkdirSync('release', { recursive: true });
const out = resolve(`release/captions-anace-v${version}.zip`);
const src = resolve('dist');
rmSync(out, { force: true });

if (process.platform === 'win32') {
  const ps = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $src = '${src.replace(/'/g, "''")}'
    $zip = [IO.Compression.ZipFile]::Open('${out.replace(/'/g, "''")}', 'Create')
    try {
      Get-ChildItem -LiteralPath $src -Recurse -File | ForEach-Object {
        $name = $_.FullName.Substring($src.Length + 1).Replace('\\', '/')
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $name, 'Optimal')
      }
    } finally { $zip.Dispose() }`;
  execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-qr', out, '.'], { cwd: 'dist', stdio: 'inherit' });
}
console.log(`Pacote criado: ${out}`);
