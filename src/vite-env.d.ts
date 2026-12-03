/// <reference types="vite/client" />

/** 由 vite.config.ts 从 package.json 注入，避免「关于」页版本号与构建版本不一致。 */
declare const __APP_VERSION__: string
