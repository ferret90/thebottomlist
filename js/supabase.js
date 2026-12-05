// Paste your Supabase project URL and publishable key here.
// These are public browser credentials. NEVER put a service_role/secret key here.
const SUPABASE_URL = "https://jpevkkctsbycosnhhzst.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_PgdSQOU-cvOI8S_rp5Rnlw_ppo4CVg_";

const hasCredentials =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_SUPABASE") &&
  SUPABASE_PUBLISHABLE_KEY.length > 20 &&
  !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE");

export const supabaseConfigured = Boolean(
  hasCredentials && window.supabase?.createClient
);

export const supabase = supabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
