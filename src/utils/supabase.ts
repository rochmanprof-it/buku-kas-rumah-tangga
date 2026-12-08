import { createClient, SupabaseClient } from '@supabase/supabase-js';

declare const __APP_SUPABASE_URL__: string | undefined;
declare const __APP_SUPABASE_ANON_KEY__: string | undefined;

const PLACEHOLDER_URL = 'https://placeholder-project.supabase.co';
const PLACEHOLDER_KEY = 'placeholder-anon-key';

function isValidCreds(url: string, key: string): boolean {
  return Boolean(
    url &&
      key &&
      /^https?:\/\//i.test(url) &&
      !url.includes('placeholder') &&
      key !== PLACEHOLDER_KEY
  );
}

const buildTimeUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  (typeof __APP_SUPABASE_URL__ !== 'undefined' ? __APP_SUPABASE_URL__ : '') ||
  ''
).trim();

const buildTimeKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  (typeof __APP_SUPABASE_ANON_KEY__ !== 'undefined' ? __APP_SUPABASE_ANON_KEY__ : '') ||
  ''
).trim();

let configured = isValidCreds(buildTimeUrl, buildTimeKey);
let activeUrl = configured ? buildTimeUrl : PLACEHOLDER_URL;
let activeKey = configured ? buildTimeKey : PLACEHOLDER_KEY;

export let supabase: SupabaseClient = createClient(activeUrl, activeKey);

let initPromise: Promise<boolean> | null = null;

export function isSupabaseConfigured(): boolean {
  return configured;
}

export function getSupabase(): SupabaseClient {
  return supabase;
}

export async function ensureSupabaseReady(): Promise<boolean> {
  if (configured) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/supabase-config', { cache: 'no-store' });
      if (!res.ok) return false;
      const data = (await res.json()) as {
        configured?: boolean;
        url?: string;
        anonKey?: string;
      };
      const runtimeUrl = (data?.url || '').trim();
      const runtimeKey = (data?.anonKey || '').trim();
      if (isValidCreds(runtimeUrl, runtimeKey)) {
        activeUrl = runtimeUrl;
        activeKey = runtimeKey;
        configured = true;
        supabase = createClient(activeUrl, activeKey);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      // Izinkan retry jika belum terkonfigurasi
      if (!configured) {
        initPromise = null;
      }
    }
  })();

  return initPromise;
}