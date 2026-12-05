# The Bottom List

A community website foundation built with Vue 3, Vue Router, native JavaScript modules, and plain CSS.

## Supabase account setup

The site uses Supabase Auth for email/password authentication, session persistence, email confirmation, and sign-out. Signup now collects a unique username; login accepts either email or username.

### Configure the Supabase project

1. Set the Project URL and public publishable key in `js/supabase.js`.
2. In **Authentication → URL Configuration**, set the Site URL to your deployed Cloudflare Pages URL and add it to the allowed redirect URLs.
3. Make sure the Email provider is enabled.

### Enable usernames (required one-time setup)

1. Open your Supabase project → **SQL Editor**.
2. Create a new query, paste the complete contents of `supabase/migrations/20261205000000_usernames.sql`, and run it. This creates the public usernames table, a unique username constraint, and a trigger that adds a profile row when a new auth user signs up. Existing users receive a profile row with no username and can continue logging in with email.
3. Deploy the Edge Function in `supabase/functions/username-login/index.ts` named **username-login**. With the Supabase CLI installed and linked to your project, run:
   ```sh
   supabase functions deploy username-login
   ```
4. The function uses the project's server-side `SUPABASE_URL`, `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`), and `SUPABASE_SERVICE_ROLE_KEY` environment secrets. Supabase supplies these in its hosted Edge Functions environment. Never copy the service-role key into website code or GitHub.
5. After the migration and function are deployed, test creating a new account with a unique username, confirm the email if required, then test login using both the username and email.

Usernames are normalized to lowercase and must be 3–20 characters containing only letters, numbers, or underscores. The database enforces uniqueness. Username lookup and email resolution happen in the Edge Function, so account email addresses are not exposed by the browser lookup.

**Important:** only the public publishable key belongs in browser code. Never put a `service_role` or secret key in this repository. Supabase Auth handles password storage; the site does not store passwords itself.

## Current features

- Responsive shared navigation
- Main List and Challenge List routes
- Leaderboard, Map Packs, and Submit a Record routes
- Signup with username, email, and password
- Login with username or email and password
- Persistent login session and sign-out
- Profile, Clans, and Shop remain placeholders for future work

## Still planned

Profile data beyond usernames, clan membership, currency, shop transactions, record submissions, and live list data need their own database design and carefully configured Row Level Security policies.
