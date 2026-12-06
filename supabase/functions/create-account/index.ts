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
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return json({ error: "You must be logged in as an admin." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (!supabaseUrl || !serviceRoleKey) {
      console.error("create-account is missing required Supabase secrets");
      return json({ error: "Account creation is temporarily unavailable." }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your session is invalid. Please log in again." }, 401);

    const { data: adminRole, error: roleError } = await admin
      .from("admin_roles")
      .select("user_id")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (roleError) {
      console.error("create-account admin check failed:", roleError.message);
      return json({ error: "Could not verify administrator access." }, 500);
    }
    if (!adminRole) return json({ error: "Admin access required." }, 403);

    const body = await req.json();
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return json({ error: "Usernames must be 3–20 characters and use only letters, numbers, or underscores." }, 400);
    }
    if (displayName.length > 32) return json({ error: "Display names must be 32 characters or fewer." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return json({ error: "Enter a valid email address." }, 400);
    }

    const { data: existingProfile, error: lookupError } = await admin
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (lookupError) {
      console.error("create-account username lookup failed:", lookupError.message);
      return json({ error: "Could not check username availability." }, 500);
    }
    if (existingProfile) return json({ error: "That username is already taken." }, 409);

    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { username, display_name: displayName },
      redirectTo: new URL("/?invite=1", req.headers.get("origin") || supabaseUrl).toString(),
    });
    if (error) {
      const message = error.message || "Could not send the account invitation.";
      return json({ error: message }, 400);
    }

    return json({ success: true, user_id: data.user?.id ?? null });
  } catch (error) {
    console.error("create-account failed:", error);
    return json({ error: "Account creation failed. Please try again." }, 500);
  }
});
