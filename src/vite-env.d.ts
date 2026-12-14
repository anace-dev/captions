/// <reference types="vite/client" />

declare module '*.css?inline' {
  const css: string;
  export default css;
}

/** Build-time values from .env (see .env.example and src/shared/env.ts). */
interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_DRIVE_ROOT_FOLDER?: string;
  readonly VITE_DRIVE_PROJECT_FOLDERS?: string;
  readonly VITE_DRIVE_DEFAULT_PROJECT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
