/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_SUPABASE_URL: string; readonly VITE_SUPABASE_KEY: string }
interface ImportMeta { readonly env: ImportMetaEnv }
declare module '*.csv?raw' { const content: string; export default content }
