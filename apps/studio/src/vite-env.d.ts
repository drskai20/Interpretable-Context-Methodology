/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FOLD_API?: string;
  readonly VITE_FOLD_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
