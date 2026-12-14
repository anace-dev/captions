import type { AppSettings, DriveSettings, Meeting } from '../shared/types';
import { MIME, driveFolderPath, fileName, render } from '../shared/export';
import { googleClientId } from '../shared/settings';
import { defineMessages } from '../shared/i18n';

const t = defineMessages(
  {
    badToken: 'Invalid Google token ({status}).',
    noChromeToken: 'Chrome did not return a token.',
    noRedirect: 'Google did not return the redirect.',
    missingToken: 'Token missing from the Google response.',
    nativeUnavailable:
      'Chrome native sign-in unavailable ({detail}). Set VITE_GOOGLE_CLIENT_ID in .env or enter an OAuth Client ID in Settings → Google Drive.',
    sessionExpired: 'Your Google Drive session expired. Click “Reconnect” in Settings → Google Drive.',
  },
  {
    badToken: 'Token do Google inválido ({status}).',
    noChromeToken: 'O Chrome não retornou um token.',
    noRedirect: 'O Google não devolveu o redirecionamento.',
    missingToken: 'Token ausente na resposta do Google.',
    nativeUnavailable:
      'Login nativo do Chrome indisponível ({detail}). Defina VITE_GOOGLE_CLIENT_ID no .env ou informe um OAuth Client ID em Configurações → Google Drive.',
    sessionExpired: 'A sessão do Google Drive expirou. Clique em “Reconectar” em Configurações → Google Drive.',
  },
);

const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

interface Token {
  accessToken: string;
  expiresAt: number;
}

async function userInfo(token: string) {
  const r = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(t('badToken', { status: r.status }));
  return (await r.json()) as { email: string; name?: string; picture?: string };
}

/** chrome.identity.getAuthToken — works when the manifest has an oauth2 client (Chrome Web Store build). */
async function nativeToken(interactive: boolean): Promise<Token> {
  const res = await chrome.identity.getAuthToken({ interactive, scopes: SCOPES });
  const token = typeof res === 'string' ? res : res?.token;
  if (!token) throw new Error(t('noChromeToken'));
  return { accessToken: token, expiresAt: Date.now() + 50 * 60_000 };
}

/**
 * launchWebAuthFlow with the user's own OAuth Client ID (works in Edge/Brave and unpacked builds).
 *
 * The implicit flow only returns ~1 h access tokens, so renewals happen silently with
 * prompt=none. Google's page finishes that redirect with JavaScript, and Chrome's default
 * aborts a non-interactive flow as soon as the page loads — which made every renewal fail
 * and forced a manual reconnect. abortOnLoadForNonInteractive:false gives it time to redirect.
 */
async function webFlowToken(clientId: string, mode: 'consent' | 'silent' | 'visible', loginHint?: string): Promise<Token> {
  const redirect = chrome.identity.getRedirectURL();
  const params: Record<string, string> = {
    client_id: clientId,
    response_type: 'token',
    redirect_uri: redirect,
    scope: SCOPES.join(' '),
    include_granted_scopes: 'true',
  };
  if (mode === 'consent') params.prompt = 'select_account';
  if (mode === 'silent') params.prompt = 'none';
  if (loginHint && mode !== 'consent') params.login_hint = loginHint;
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(params);
  const responseUrl = await chrome.identity.launchWebAuthFlow({
    url,
    interactive: mode !== 'silent',
    abortOnLoadForNonInteractive: false,
    timeoutMsForNonInteractive: 20_000,
  });
  if (!responseUrl) throw new Error(t('noRedirect'));
  const res = new URLSearchParams(new URL(responseUrl).hash.slice(1));
  const err = res.get('error');
  if (err) throw new Error(`Google OAuth: ${err}`);
  const accessToken = res.get('access_token');
  if (!accessToken) throw new Error(t('missingToken'));
  return { accessToken, expiresAt: Date.now() + (Number(res.get('expires_in')) || 3600) * 1000 };
}

export async function connect(drive: DriveSettings, clientId?: string): Promise<Partial<DriveSettings>> {
  // Only the ID typed by the user is stored; the .env one is read at use time.
  const typed = (clientId ?? drive.clientId ?? '').trim();
  const id = googleClientId({ clientId: typed });
  let tok: Token;
  if (id) tok = await webFlowToken(id, 'consent');
  else {
    try {
      tok = await nativeToken(true);
    } catch (e) {
      throw new Error(t('nativeUnavailable', { detail: (e as Error).message }));
    }
  }
  const u = await userInfo(tok.accessToken);
  return {
    enabled: true,
    clientId: typed,
    accessToken: tok.accessToken,
    tokenExpiresAt: tok.expiresAt,
    userEmail: u.email,
    userName: u.name,
    userPicture: u.picture,
    needsReconnect: false,
  };
}

export async function disconnect(drive: DriveSettings): Promise<void> {
  const t = drive.accessToken;
  if (!t) return;
  try {
    await chrome.identity.removeCachedAuthToken({ token: t });
  } catch {
    /* not a native token */
  }
  fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: 'POST' }).catch(() => {});
}

export class Drive {
  private folderCache = new Map<string, string>();
  private settings: AppSettings;
  private onToken: (patch: Partial<DriveSettings>) => Promise<void>;
  /** User-initiated actions may open a Google window if the silent renewal fails. */
  private interactive: boolean;

  constructor(settings: AppSettings, onToken: (patch: Partial<DriveSettings>) => Promise<void>, interactive = false) {
    this.settings = settings;
    this.onToken = onToken;
    this.interactive = interactive;
  }

  private async token(): Promise<string> {
    const d = this.settings.googleDrive;
    if (d.accessToken && (d.tokenExpiresAt ?? 0) - 60_000 > Date.now()) return d.accessToken;
    let tok: Token | null = null;
    const clientId = googleClientId(d);
    try {
      tok = clientId ? await webFlowToken(clientId, 'silent', d.userEmail) : await nativeToken(false);
    } catch {
      if (this.interactive) {
        try {
          tok = clientId ? await webFlowToken(clientId, 'visible', d.userEmail) : await nativeToken(true);
        } catch {
          /* fall through */
        }
      }
    }
    if (!tok) {
      await this.onToken({ needsReconnect: true });
      throw new Error(t('sessionExpired'));
    }
    d.accessToken = tok.accessToken;
    d.tokenExpiresAt = tok.expiresAt;
    await this.onToken({ accessToken: tok.accessToken, tokenExpiresAt: tok.expiresAt, needsReconnect: false });
    return tok.accessToken;
  }

  private async api(path: string, init: RequestInit = {}): Promise<Response> {
    const t = await this.token();
    const r = await fetch(`https://www.googleapis.com${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${t}` },
    });
    if (!r.ok) throw new Error(`Google Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r;
  }

  private async folder(name: string, parent?: string): Promise<string> {
    const key = `${parent ?? 'root'}/${name}`;
    const cached = this.folderCache.get(key);
    if (cached) return cached;
    const q = [
      `mimeType='application/vnd.google-apps.folder'`,
      `name='${name.replace(/'/g, "\\'")}'`,
      'trashed=false',
      parent ? `'${parent}' in parents` : '',
    ]
      .filter(Boolean)
      .join(' and ');
    const found = await (await this.api(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`)).json();
    let id: string | undefined = found.files?.[0]?.id;
    if (!id) {
      const created = await (
        await this.api('/drive/v3/files?fields=id', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined }),
        })
      ).json();
      id = created.id as string;
    }
    this.folderCache.set(key, id);
    return id;
  }

  /**
   * Uploads to <root>/<project>/<date>. `project` must already be resolved (resolveProjectFolder).
   * A meeting already on Drive keeps the same file: its content is updated and, if the folder
   * changed since, the file is moved.
   */
  async upload(m: Meeting, project: string): Promise<{ fileId: string; webViewLink?: string; path: string; folderPath: string; folder: string }> {
    const s = this.settings;
    const fmt = s.googleDrive.uploadFormat;
    const segs = driveFolderPath(m, s.googleDrive, project);
    let parent: string | undefined;
    for (const seg of segs) parent = await this.folder(seg, parent);
    const folderPath = segs.join('/');
    const name = fileName(m, s, fmt);
    const content = render(m, fmt, s.includeAiSummaryInExport);
    const meta = { name, mimeType: MIME[fmt], parents: [parent!] };

    const existing = m.googleDriveFileId;
    let move = '';
    if (existing) {
      let info: { parents?: string[]; trashed?: boolean };
      try {
        info = await (await this.api(`/drive/v3/files/${existing}?fields=parents,trashed`)).json();
      } catch {
        info = { trashed: true };
      }
      // File was deleted (or sent to the trash) on Drive: create a new one.
      if (info.trashed) return this.upload({ ...m, googleDriveFileId: undefined }, project);
      const parents = info.parents ?? [];
      const old = parents.filter((p) => p !== parent);
      if (old.length || !parents.includes(parent!)) {
        move = `&addParents=${encodeURIComponent(parent!)}`;
        if (old.length) move += `&removeParents=${encodeURIComponent(old.join(','))}`;
      }
    }

    const boundary = `tc${Date.now()}`;
    const body =
      `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify(existing ? { name } : meta) +
      `\r\n--${boundary}\r\ncontent-type: ${MIME[fmt]}; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
    const url = existing
      ? `/upload/drive/v3/files/${existing}?uploadType=multipart&fields=id,webViewLink${move}`
      : '/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink';
    let res: { id: string; webViewLink?: string };
    try {
      res = await (
        await this.api(url, { method: existing ? 'PATCH' : 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body })
      ).json();
    } catch (e) {
      if (!existing) throw e;
      return this.upload({ ...m, googleDriveFileId: undefined }, project);
    }
    return { fileId: res.id, webViewLink: res.webViewLink, path: `${folderPath}/${name}`, folderPath, folder: project };
  }
}
