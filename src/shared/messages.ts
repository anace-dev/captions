import { tr } from './i18n';
import type {
  Analysis,
  AnalysisType,
  AppSettings,
  CaptureStatus,
  ExportFormat,
  Meeting,
  MeetingMeta,
  Platform,
  TabCapture,
  Utterance,
  UtteranceTag,
} from './types';

/**
 * Typed request/response map. Every message goes content|popup|studio -> service worker.
 * The service worker is the only place that touches IndexedDB.
 */
export interface MessageMap {
  'session/start': {
    req: { platform: Platform; title: string; url: string; userEmail?: string };
    res: { meeting: Meeting; resumed: boolean };
  };
  'session/status': { req: { meetingId: string; status: CaptureStatus; title?: string }; res: void };
  'session/utterance': { req: { meetingId: string; utterance: Utterance }; res: void };
  'session/end': { req: { meetingId: string }; res: { discarded: boolean; meeting?: Meeting } };

  'capture/current': { req: { tabId?: number }; res: TabCapture | null };
  'capture/all': { req: void; res: TabCapture[] };

  'meeting/list': { req: void; res: MeetingMeta[] };
  'meeting/get': { req: { id: string }; res: Meeting | null };
  'meeting/rename': { req: { id: string; title: string }; res: void };
  'meeting/delete': { req: { id: string }; res: void };
  'meeting/tag': { req: { meetingId: string; utteranceId: string; tag: UtteranceTag }; res: UtteranceTag[] };
  'meeting/merge': { req: { targetId: string; sourceId: string }; res: Meeting };
  'meeting/export': { req: { id: string; format: ExportFormat }; res: { path: string } };
  /** `folder`: project folder name (one of googleDrive.projectFolders); omitted → meeting's current folder or the default. */
  'meeting/drive-upload': { req: { id: string; folder?: string }; res: { webViewLink?: string; path: string; folder: string } };

  'ai/analyze': { req: { id: string; type: AnalysisType }; res: Analysis };
  'ai/chat': {
    req: { id: string; question: string; history: { role: 'user' | 'assistant'; content: string }[] };
    res: { reply: string };
  };
  'ai/test': { req: void; res: { reply: string } };

  'settings/get': { req: void; res: AppSettings };
  'settings/save': { req: DeepPartial<AppSettings>; res: AppSettings };

  'drive/connect': { req: { clientId?: string }; res: AppSettings };
  'drive/disconnect': { req: void; res: AppSettings };
  'drive/sync-all': { req: void; res: { total: number; uploaded: number; failed: number; errors: string[] } };

  'data/purge': { req: { days?: number }; res: { purged: number; preserved: number } };
  'data/import-legacy': { req: { meetings: Meeting[] }; res: { imported: number } };

  'ui/open-studio': { req: { meetingId?: string; view?: 'settings' }; res: void };
}

export type MessageType = keyof MessageMap;
export type Req<T extends MessageType> = MessageMap[T]['req'];
export type Res<T extends MessageType> = MessageMap[T]['res'];

export interface Envelope<T extends MessageType = MessageType> {
  type: T;
  payload: Req<T>;
}

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** Push events: service worker -> UIs (popup, studio) via chrome.runtime broadcast. */
export type BroadcastEvent =
  | { event: 'captures-changed' }
  | { event: 'meetings-changed'; id?: string }
  | { event: 'settings-changed' };

export async function send<T extends MessageType>(type: T, payload?: Req<T>): Promise<Res<T>> {
  const reply = (await chrome.runtime.sendMessage({ type, payload })) as Reply<Res<T>> | undefined;
  if (!reply) throw new Error(tr('No response from the extension service.', 'Sem resposta do serviço da extensão.'));
  if (!reply.ok) throw new Error(reply.error);
  return reply.data;
}

/** Fire-and-forget variant that never throws (used from content scripts on hot paths). */
export function post<T extends MessageType>(type: T, payload: Req<T>): void {
  try {
    chrome.runtime.sendMessage({ type, payload }).catch(() => {});
  } catch {
    /* extension context invalidated (reloaded) */
  }
}
