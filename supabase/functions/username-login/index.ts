import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const { identifier, password } = await req.json();
    if (typeof identifier !== "string" || typeof password !== "string" ||
        !identifier.trim() || !password) {
      return json({ error: "Enter your username or email and password." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ??
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      console.error("username-login is missing required Supabase secrets");
      return json({ error: "Login is temporarily unavailable." }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const value = identifier.trim();
    let email = value;

    // Email login goes straight to Supabase Auth. Username lookup stays server-side.
    if (!value.includes("@")) {
      const username = value.toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return json({ error: "Invalid username or password." }, 401);
      }

      const { data: profile, error: lookupError } = await admin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();

      if (lookupError) {
        console.error("username-login profile lookup failed:", {
          code: lookupError.code,
          message: lookupError.message,
        });
        return json({ error: "Username lookup failed. Check function logs." }, 500);
      }
      if (!profile) {
        console.warn("username-login: no profile matched the submitted username");
        return json({ error: "Invalid username or password." }, 401);
      }

      const { data: account, error: accountError } = await admin.auth.admin.getUserById(profile.id);
      email = account?.user?.email ?? "";
      if (accountError) {
        console.error("username-login account lookup failed:", {
          code: accountError.code,
          message: accountError.message,
        });
        return json({ error: "Account lookup failed. Check function logs." }, 500);
      }
      if (!email) {
        console.warn("username-login: matched profile has no email on its auth account");
        return json({ error: "Invalid username or password." }, 401);
      }
    }

    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      return json({ error: "Invalid username/email or password." }, 401);
    }

    return json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch (error) {
    console.error("username-login failed:", error);
    return json({ error: "Login is temporarily unavailable." }, 500);
  }
});
