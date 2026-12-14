export type Platform = 'meet' | 'teams';
export type UtteranceTag = 'action-item' | 'decision' | 'question';

export interface Utterance {
  id: string;
  speaker: string;
  text: string;
  /** Unix ms of the first word */
  timestamp: number;
  isFinal: boolean;
  tags?: UtteranceTag[];
}

/** Meeting record as stored (without the transcript array). Field names kept compatible with v1. */
export interface MeetingMeta {
  id: string;
  platform: Platform | 'zoom';
  title: string;
  /** Set when the user renamed the meeting: the platform title no longer overrides it. */
  titleEdited?: boolean;
  startedAt: number;
  endedAt?: number;
  lastActivityAt?: number;
  url?: string;
  utteranceCount: number;
  summary?: string;
  actionItems?: string[];
  decisions?: string[];
  googleDriveUrl?: string;
  googleDriveFileId?: string;
  /** Drive folder path the file was last uploaded to (e.g. "Captions/Clients/2026-12-04"). */
  googleDriveFolderPath?: string;
  /** Project folder (one of googleDrive.projectFolders) the meeting was last uploaded to. */
  googleDriveFolder?: string;
  userEmail?: string;
  downloadedAt?: number;
  uploadedToCloudAt?: number;
}

export interface Meeting extends MeetingMeta {
  transcript: Utterance[];
}

export interface Analysis {
  summary?: string;
  actionItems?: string[];
  decisions?: string[];
}

export type AnalysisType = 'executive' | 'actionItems' | 'decisions' | 'all';

export type LLMProvider = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'openai-compatible';

export interface ProviderSettings {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export type ExportFormat = 'markdown' | 'txt' | 'json';

/** 'inherit' follows the global setting; 'auto'/'manual' override it for matching meetings. */
export type RuleMode = 'inherit' | 'auto' | 'manual';

/** Pre-set for recurring meetings, matched against the meeting title. */
export interface MeetingRule {
  id: string;
  /** Text the title must contain (case/accent-insensitive). "*" is a wildcard: "[Acme]*Daily". */
  pattern: string;
  /** Project folder (one of googleDrive.projectFolders). Empty → default folder. */
  folder: string;
  /** Upload to Drive when the meeting ends. */
  upload: RuleMode;
  /** Download a local copy when the meeting ends. */
  export: RuleMode;
  enabled: boolean;
}

export interface DriveSettings {
  enabled: boolean;
  autoUpload: boolean;
  /** Root folder in Drive; "/" makes nested folders. */
  folderName: string;
  /** Project folders the user can pick when uploading: <root>/<project>/<date>/<file>. */
  projectFolders: string[];
  /** Used by automatic uploads and preselected in the upload dialog. */
  defaultProjectFolder: string;
  /** Recurring-meeting rules, checked in order; the first match wins. */
  rules: MeetingRule[];
  organizeByDate: boolean;
  uploadFormat: ExportFormat;
  clientId?: string;
  accessToken?: string;
  tokenExpiresAt?: number;
  userEmail?: string;
  userName?: string;
  userPicture?: string;
  /** Silent renewal failed: uploads are pending until the user reconnects. */
  needsReconnect?: boolean;
}

export interface AppSettings {
  activeProvider: LLMProvider;
  providers: Record<Exclude<LLMProvider, 'ollama'>, ProviderSettings> & {
    ollama: { baseUrl: string; model: string };
  };
  prompts: {
    executive: string;
    actionItems: string;
    decisions: string;
    customChatPrompt: string;
  };
  autoSummarize: boolean;
  autoSummarizeType: AnalysisType;
  includeAiSummaryInExport: boolean;

  autoExport: boolean;
  autoExportFormat: ExportFormat;
  exportFolderPrefix: string;
  exportDateFormat: 'YYYY-MM-DD' | 'YYYY/MM/DD' | 'YYYY-MM' | 'none';
  exportFileNamePattern: string;
  exportPromptLocation: boolean;

  googleDrive: DriveSettings;

  localRetentionDays: number;
  retentionOnlyIfExported: boolean;
  /** Meetings shorter than this (seconds) are treated as tests and discarded. 0 keeps everything. */
  minMeetingSeconds: number;

  userEmail?: string;
  aiLanguage: string;
  widgetPosition: { x: number; y: number } | null;
  widgetCollapsed: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Interface + export language. Default: English. */
  language: 'en' | 'pt-BR';
}

/** Live state of a capture in a tab, mirrored to popup and widget. */
export type CaptureStatus = 'idle' | 'waiting-captions' | 'recording' | 'paused' | 'saving';

export interface TabCapture {
  meetingId: string;
  tabId: number;
  status: CaptureStatus;
  platform: Platform;
  title: string;
  startedAt: number;
  utteranceCount: number;
  url: string;
}
