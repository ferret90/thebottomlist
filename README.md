# The Bottom List

A community website foundation built with Vue 3, Vue Router, native JavaScript modules, and plain CSS.

## Supabase account setup

The site now includes email/password sign-up, log-in, session persistence, email confirmation messaging, and sign-out through Supabase Auth.

1. Create a Supabase project.
2. In the project dashboard, open **Project Settings → API** (or the API Keys page) and copy the **Project URL** and **publishable key**.
3. Paste those values into `js/supabase.js`:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
4. In Supabase **Authentication → URL Configuration**, set the Site URL to your deployed site URL and add that URL to the allowed redirect URLs.
5. In **Authentication → Providers**, make sure Email is enabled. Email confirmation can remain enabled; users will be asked to confirm their address before logging in.

**Security:** only the public publishable key belongs in the browser. Never put a `service_role` or secret key in this repository. Supabase Auth handles password storage; the site does not store passwords itself.

## Current features

- Responsive shared navigation
- Main List and Challenge List routes
- Leaderboard, Map Packs, and Submit a Record routes
- Sign-up and log-in pages backed by Supabase Auth (requires the project credentials above)
- Persistent login session and sign-out
- Profile, Clans, and Shop remain placeholders for future work

## Still planned

Profile data, clan membership, currency, shop transactions, record submissions, and live list data need their own database design and carefully configured Row Level Security policies. They are not implemented by the authentication work.
