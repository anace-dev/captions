/**
 * Build-time configuration from .env (Vite injects VITE_* into import.meta.env).
 * Guarded so the module also loads under node:test, where import.meta.env is undefined.
 * Everything here ends up readable inside the packaged extension: never put secrets in .env.
 */
const raw: Partial<ImportMetaEnv> = (import.meta as { env?: ImportMetaEnv }).env ?? {};

const str = (v: string | undefined) => (v ?? '').trim();

/** Folder names: trimmed, no slashes, no duplicates (case-insensitive), no empties. */
export function cleanFolderList(list: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const name = cleanFolderName(item);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

export function cleanFolderName(s: string): string {
  return s.replace(/[\\/]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
}

const projects = cleanFolderList(str(raw.VITE_DRIVE_PROJECT_FOLDERS).split(','));
const defaultProject = cleanFolderName(str(raw.VITE_DRIVE_DEFAULT_PROJECT)) || projects[0] || 'Geral';

export const ENV = {
  googleClientId: str(raw.VITE_GOOGLE_CLIENT_ID),
  /** May contain "/" for nested folders (e.g. "Transcricao/Clientes"). */
  driveRootFolder: str(raw.VITE_DRIVE_ROOT_FOLDER) || 'Captions',
  driveProjectFolders: cleanFolderList([defaultProject, ...projects]),
  driveDefaultProject: defaultProject,
};
