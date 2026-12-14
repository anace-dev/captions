import * as db from './db';
import * as llm from './llm';
import { Drive, connect as driveConnect, disconnect as driveDisconnect } from './drive';
import { SETTINGS_KEY, deepMerge, matchRule, readSettings, resolveProjectFolder, ruleSays } from '../shared/settings';
import { downloadPath, driveFolderPath, render } from '../shared/export';
import type { BroadcastEvent, Envelope, MessageMap, MessageType, Reply, Req, Res } from '../shared/messages';
import type { AppSettings, CaptureStatus, DriveSettings, Meeting, MeetingMeta, TabCapture } from '../shared/types';
import { defineMessages, setLang } from '../shared/i18n';

const t = defineMessages(
  {
    badgeWaiting: 'Meeting detected — turn on captions',
    badgeRecording: 'Transcribing',
    badgePaused: 'Transcription paused',
    badgeSaving: 'Saving and summarizing',
    connectDrive: 'Connect Google Drive in Settings.',
    notFound: 'Meeting not found.',
    untitled: 'Untitled meeting',
  },
  {
    badgeWaiting: 'Reunião detectada — ative as legendas',
    badgeRecording: 'Transcrevendo',
    badgePaused: 'Transcrição pausada',
    badgeSaving: 'Salvando e resumindo',
    connectDrive: 'Conecte o Google Drive em Configurações.',
    notFound: 'Reunião não encontrada.',
    untitled: 'Reunião sem título',
  },
);

/*
 * The UI language lives in settings; readSettings() applies it (setLang). Paths that produce text
 * without reading settings first (badge titles, router errors) wait for this promise, which is
 * refreshed whenever the stored settings change.
 */
let langReady: Promise<void> = readSettings().then(
  () => {},
  () => {},
);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    langReady = readSettings().then(
      () => {},
      () => {},
    );
  }
});

/* ------------------------------------------------------------------ */
/* Capture registry — lives in storage.session so it survives the     */
/* service worker being suspended (v1 kept it in memory and lost it). */
/* ------------------------------------------------------------------ */

const CAPTURES = 'captures';

async function getCaptures(): Promise<Record<string, TabCapture>> {
  return ((await chrome.storage.session.get(CAPTURES))[CAPTURES] as Record<string, TabCapture>) ?? {};
}

async function setCapture(tabId: number, c: TabCapture | null) {
  const all = await getCaptures();
  if (c) all[tabId] = c;
  else delete all[tabId];
  await chrome.storage.session.set({ [CAPTURES]: all });
  paintBadge(tabId, c?.status ?? 'idle');
  broadcast({ event: 'captures-changed' });
}

const BADGE: Record<CaptureStatus, { text: string; color: string; title: () => string }> = {
  idle: { text: '', color: '#000000', title: () => 'Captions by anace.dev' },
  'waiting-captions': { text: 'CC', color: '#D97706', title: () => t('badgeWaiting') },
  recording: { text: 'REC', color: '#DC2626', title: () => t('badgeRecording') },
  paused: { text: 'II', color: '#64748B', title: () => t('badgePaused') },
  saving: { text: '…', color: '#0D9488', title: () => t('badgeSaving') },
};

async function paintBadge(tabId: number, status: CaptureStatus) {
  await langReady;
  const b = BADGE[status];
  chrome.action.setBadgeText({ tabId, text: b.text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: b.color }).catch(() => {});
  chrome.action.setBadgeTextColor?.({ tabId, color: '#FFFFFF' }).catch(() => {});
  chrome.action.setTitle({ tabId, title: `Captions — ${b.title()}` }).catch(() => {});
}

function broadcast(e: BroadcastEvent) {
  chrome.runtime.sendMessage(e).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

async function saveSettings(patch: unknown): Promise<AppSettings> {
  const next = deepMerge(await readSettings(), patch);
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  setLang(next.language);
  broadcast({ event: 'settings-changed' });
  return next;
}

const driveFor = (s: AppSettings, interactive = false) =>
  new Drive(
    s,
    async (patch: Partial<DriveSettings>) => {
      await saveSettings({ googleDrive: patch });
    },
    interactive,
  );

function aiConfigured(s: AppSettings): boolean {
  const p = s.activeProvider;
  if (p === 'ollama') return Boolean(s.providers.ollama.model);
  if (p === 'openai-compatible') return Boolean(s.providers[p].baseUrl && s.providers[p].model);
  return Boolean(s.providers[p].apiKey);
}

/* ------------------------------------------------------------------ */
/* Meeting lifecycle                                                  */
/* ------------------------------------------------------------------ */

const newId = () => `mtg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function sameRoom(a: string, b: string): boolean {
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return ua.host === ub.host && ua.pathname === ub.pathname;
  } catch {
    return false;
  }
}

async function startSession(tabId: number, p: Req<'session/start'>): Promise<Res<'session/start'>> {
  const captures = await getCaptures();
  const prev = captures[tabId];

  // Resume after a page reload / Teams soft-navigation instead of splitting the meeting in two.
  if (prev) {
    const meta = await db.getMeta(prev.meetingId);
    const fresh = meta && !meta.endedAt && Date.now() - (meta.lastActivityAt ?? meta.startedAt) < 10 * 60_000;
    if (fresh && (p.platform === 'teams' || sameRoom(prev.url, p.url))) {
      const meeting = (await db.getMeeting(prev.meetingId))!;
      await setCapture(tabId, { ...prev, status: 'waiting-captions', url: p.url });
      return { meeting, resumed: true };
    }
    if (meta && !meta.endedAt) await endSession(tabId, prev.meetingId);
  }

  const settings = await readSettings();
  const meta: MeetingMeta = {
    id: newId(),
    platform: p.platform,
    title: p.title,
    url: p.url,
    startedAt: Date.now(),
    lastActivityAt: Date.now(),
    utteranceCount: 0,
    userEmail: p.userEmail || settings.userEmail || settings.googleDrive.userEmail || undefined,
  };
  await db.putMeta(meta);
  await setCapture(tabId, {
    meetingId: meta.id,
    tabId,
    status: 'waiting-captions',
    platform: p.platform,
    title: p.title,
    startedAt: meta.startedAt,
    utteranceCount: 0,
    url: p.url,
  });
  broadcast({ event: 'meetings-changed', id: meta.id });
  return { meeting: { ...meta, transcript: [] }, resumed: false };
}

async function endSession(tabId: number | undefined, meetingId: string): Promise<Res<'session/end'>> {
  const meeting = await db.getMeeting(meetingId);
  if (tabId !== undefined) {
    const c = (await getCaptures())[tabId];
    if (c?.meetingId === meetingId) await setCapture(tabId, { ...c, status: 'saving' });
  }
  const done = async () => {
    if (tabId !== undefined) {
      const c = (await getCaptures())[tabId];
      if (c?.meetingId === meetingId) await setCapture(tabId, null);
    }
    broadcast({ event: 'meetings-changed', id: meetingId });
  };

  if (!meeting) {
    await done();
    return { discarded: true };
  }

  const settings = await readSettings();
  const endedAt = meeting.lastActivityAt && meeting.transcript.length ? Math.max(meeting.lastActivityAt, Date.now() - 15_000) : Date.now();
  const tooShort = (endedAt - meeting.startedAt) / 1000 < settings.minMeetingSeconds;
  if (!meeting.transcript.length || tooShort) {
    await db.deleteMeeting(meetingId);
    await done();
    return { discarded: true };
  }

  meeting.endedAt = endedAt;
  await db.patchMeta(meetingId, { endedAt });

  if (settings.autoSummarize && aiConfigured(settings) && !meeting.summary) {
    try {
      const a = await llm.analyze(settings, meeting, settings.autoSummarizeType);
      Object.assign(meeting, a);
      await db.patchMeta(meetingId, a);
    } catch (e) {
      console.warn('[Captions] auto-summary failed:', e);
    }
  }

  // A recurring-meeting rule matching the final title can force or skip export/upload.
  const rule = matchRule(settings.googleDrive.rules, meeting.title);

  if (ruleSays(rule?.export, settings.autoExport)) {
    try {
      await download(meeting, settings, settings.autoExportFormat);
    } catch (e) {
      console.warn('[Captions] auto-export failed:', e);
    }
  }

  if (settings.googleDrive.enabled && ruleSays(rule?.upload, settings.googleDrive.autoUpload)) {
    try {
      await uploadToDrive(meeting, settings);
    } catch (e) {
      console.warn('[Captions] Drive upload failed:', e);
    }
  }

  if (settings.localRetentionDays > 0) db.purge(settings.localRetentionDays, settings.retentionOnlyIfExported).catch(() => {});

  await done();
  return { discarded: false, meeting };
}

async function download(m: Meeting, s: AppSettings, format: AppSettings['autoExportFormat']): Promise<string> {
  const path = downloadPath(m, s, format);
  const content = render(m, format, s.includeAiSummaryInExport);
  // Service workers have no URL.createObjectURL; a data: URL is fine for text.
  const url = `data:text/plain;charset=utf-8,${encodeURIComponent(content)}`;
  await chrome.downloads.download({ url, filename: path, saveAs: s.exportPromptLocation, conflictAction: 'uniquify' });
  await db.patchMeta(m.id, { downloadedAt: Date.now() });
  return path;
}

async function uploadToDrive(m: Meeting, s: AppSettings, interactive = false, folder?: string) {
  if (!s.googleDrive.enabled) throw new Error(t('connectDrive'));
  const res = await driveFor(s, interactive).upload(m, resolveProjectFolder(s.googleDrive, folder, m.googleDriveFolder, m.title));
  await savedToDrive(m.id, res);
  broadcast({ event: 'meetings-changed', id: m.id });
  return res;
}

function savedToDrive(id: string, r: { fileId: string; webViewLink?: string; folderPath: string; folder: string }) {
  return db.patchMeta(id, {
    googleDriveUrl: r.webViewLink,
    googleDriveFileId: r.fileId,
    googleDriveFolderPath: r.folderPath,
    googleDriveFolder: r.folder,
    uploadedToCloudAt: Date.now(),
  });
}

/* ------------------------------------------------------------------ */
/* Router                                                             */
/* ------------------------------------------------------------------ */

type Handler<T extends MessageType> = (p: Req<T>, sender: chrome.runtime.MessageSender) => Promise<Res<T>>;
type Handlers = { [T in MessageType]: Handler<T> };

const must = async (id: string) => {
  const m = await db.getMeeting(id);
  if (!m) throw new Error(t('notFound'));
  return m;
};

const handlers: Handlers = {
  'session/start': async (p, s) => startSession(s.tab!.id!, p),

  'session/status': async (p, s) => {
    const tabId = s.tab?.id;
    if (tabId === undefined) return;
    const c = (await getCaptures())[tabId];
    if (!c || c.meetingId !== p.meetingId) return;
    if (p.title && p.title !== c.title) {
      const meta = await db.getMeta(p.meetingId);
      if (meta && !meta.titleEdited) await db.patchMeta(p.meetingId, { title: p.title });
    }
    if (c.status !== p.status || (p.title && p.title !== c.title)) {
      await setCapture(tabId, { ...c, status: p.status, title: p.title ?? c.title });
    }
  },

  'session/utterance': async (p, s) => {
    await db.addUtterance(p.meetingId, p.utterance);
    const tabId = s.tab?.id;
    if (tabId === undefined) return;
    const all = await getCaptures();
    const c = all[tabId];
    if (c?.meetingId === p.meetingId) {
      all[tabId] = { ...c, utteranceCount: c.utteranceCount + 1 };
      await chrome.storage.session.set({ [CAPTURES]: all });
    }
  },

  'session/end': async (p, s) => endSession(s.tab?.id, p.meetingId),

  'capture/current': async (p) => {
    const tabId = p?.tabId ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
    return tabId === undefined ? null : ((await getCaptures())[tabId] ?? null);
  },
  'capture/all': async () => Object.values(await getCaptures()),

  'meeting/list': async () => db.listMeetings(),
  'meeting/get': async (p) => db.getMeeting(p.id),
  'meeting/rename': async (p) => {
    await db.patchMeta(p.id, { title: p.title.trim() || t('untitled'), titleEdited: true });
    broadcast({ event: 'meetings-changed', id: p.id });
  },
  'meeting/delete': async (p) => {
    await db.deleteMeeting(p.id);
    broadcast({ event: 'meetings-changed' });
  },
  'meeting/tag': async (p) => db.toggleTag(p.meetingId, p.utteranceId, p.tag),
  'meeting/merge': async (p) => {
    const m = await db.mergeMeetings(p.targetId, p.sourceId);
    broadcast({ event: 'meetings-changed' });
    return m;
  },
  'meeting/export': async (p) => {
    const m = await must(p.id);
    const path = await download(m, await readSettings(), p.format);
    broadcast({ event: 'meetings-changed', id: p.id });
    return { path };
  },
  'meeting/drive-upload': async (p) => {
    const res = await uploadToDrive(await must(p.id), await readSettings(), true, p.folder);
    return { webViewLink: res.webViewLink, path: res.path, folder: res.folder };
  },

  'ai/analyze': async (p) => {
    const a = await llm.analyze(await readSettings(), await must(p.id), p.type);
    await db.patchMeta(p.id, a);
    broadcast({ event: 'meetings-changed', id: p.id });
    return a;
  },
  'ai/chat': async (p) => ({ reply: await llm.chat(await readSettings(), await must(p.id), p.question, p.history) }),
  'ai/test': async () => ({ reply: await llm.ping(await readSettings()) }),

  'settings/get': async () => readSettings(),
  'settings/save': async (p) => saveSettings(p),

  'drive/connect': async (p) => {
    const s = await readSettings();
    return saveSettings({ googleDrive: await driveConnect(s.googleDrive, p?.clientId) });
  },
  'drive/disconnect': async () => {
    const s = await readSettings();
    await driveDisconnect(s.googleDrive);
    return saveSettings({
      googleDrive: { enabled: false, accessToken: '', tokenExpiresAt: 0, userEmail: '', userName: '', userPicture: '' },
    });
  },
  'drive/sync-all': async () => {
    const s = await readSettings();
    const drive = driveFor(s, true);
    // Not on Drive yet, or on Drive in a folder other than the one the settings point to now
    // (root renamed, project folder removed…): those files are moved, not duplicated.
    const target = (m: MeetingMeta) => resolveProjectFolder(s.googleDrive, undefined, m.googleDriveFolder, m.title);
    const pending = (await db.listMeetings()).filter(
      (m) =>
        m.utteranceCount > 0 &&
        m.endedAt &&
        (!m.googleDriveUrl || m.googleDriveFolderPath !== driveFolderPath(m, s.googleDrive, target(m)).join('/')),
    );
    let uploaded = 0;
    const errors: string[] = [];
    for (const meta of pending) {
      try {
        const m = await must(meta.id);
        await savedToDrive(m.id, await drive.upload(m, target(m)));
        uploaded++;
      } catch (e) {
        errors.push(`${meta.title}: ${(e as Error).message}`);
      }
    }
    broadcast({ event: 'meetings-changed' });
    return { total: pending.length, uploaded, failed: errors.length, errors: errors.slice(0, 5) };
  },

  'data/purge': async (p) => {
    const s = await readSettings();
    const r = await db.purge(p?.days ?? s.localRetentionDays, s.retentionOnlyIfExported);
    broadcast({ event: 'meetings-changed' });
    return r;
  },
  'data/import-legacy': async (p) => {
    let imported = 0;
    for (const m of p.meetings) if (await db.importMeeting(m)) imported++;
    if (imported) broadcast({ event: 'meetings-changed' });
    return { imported };
  },

  'ui/open-studio': async (p) => {
    const hash = p?.view === 'settings' ? '#/settings' : p?.meetingId ? `#/m/${p.meetingId}` : '';
    const base = chrome.runtime.getURL('src/studio/index.html');
    try {
      const ctxs = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.TAB] });
      const ctx = ctxs.find((c) => c.documentUrl?.startsWith(base));
      if (ctx && ctx.tabId >= 0) {
        await chrome.tabs.update(ctx.tabId, { active: true, url: base + hash });
        if (ctx.windowId >= 0) await chrome.windows.update(ctx.windowId, { focused: true });
        return;
      }
    } catch {
      /* fall through */
    }
    await chrome.tabs.create({ url: base + hash });
  },
};

chrome.runtime.onMessage.addListener((msg: Envelope | BroadcastEvent, sender, sendResponse) => {
  if (!msg || !('type' in msg)) return false; // broadcasts are not for us
  const h = handlers[msg.type] as Handler<MessageType> | undefined;
  if (!h) return false;
  langReady
    .then(() => h(msg.payload as Req<MessageType>, sender))
    .then((data) => sendResponse({ ok: true, data } satisfies Reply<unknown>))
    .catch((e: Error) => {
      console.error(`[Captions] ${msg.type}:`, e);
      sendResponse({ ok: false, error: e?.message || String(e) } satisfies Reply<unknown>);
    });
  return true;
});

/* ------------------------------------------------------------------ */
/* Tab + lifecycle hooks                                              */
/* ------------------------------------------------------------------ */

// Closing the tab mid-call used to lose the ending (and the summary). Now the worker finishes it.
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const c = (await getCaptures())[tabId];
  if (c) await endSession(tabId, c.meetingId);
});

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const c = (await getCaptures())[tabId];
  paintBadge(tabId, c?.status ?? 'idle');
});

async function housekeeping() {
  // Close meetings left open by a crash or browser shutdown.
  for (const m of await db.listMeetings()) {
    if (!m.endedAt && Date.now() - (m.lastActivityAt ?? m.startedAt) > 30 * 60_000) {
      await db.patchMeta(m.id, { endedAt: m.lastActivityAt ?? m.startedAt });
    }
  }
  const s = await readSettings();
  if (s.localRetentionDays > 0) await db.purge(s.localRetentionDays, s.retentionOnlyIfExported);
}

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.session.remove(CAPTURES).catch(() => {});
  housekeeping().catch(console.warn);
});

chrome.runtime.onInstalled.addListener((d) => {
  housekeeping().catch(console.warn);
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

// Make storage.session readable only by extension pages (default), and keep typings honest.
export type { MessageMap };
