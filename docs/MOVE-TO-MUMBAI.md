# Moving the live project from Tokyo to Mumbai

The live Supabase project (`paisa-planner`) was created in **Tokyo**. A project's region can't be changed, so moving means a new project in **South Asia (Mumbai)** and switching the app to it. Do it before real families join: today there are 2 accounts and about 25 records.

About 45 minutes. Steps marked **(you)** need your Supabase, Google or GitHub login. Claude can do the rest once the new project exists.

## 1. Create the new project (you)
1. Supabase → New project → name `paisa-planner`, **Region: South Asia (Mumbai)**, a strong database password (keep it in your password manager).
2. Tell Claude the new project's name. Claude then runs, in order: `supabase/schema.sql`, `push.sql`, `v2.sql` … `v7.sql`, and the SQL tests' checks against it.

## 2. Google sign-in (you)
1. Google Cloud Console → your OAuth client → **Authorised redirect URIs** → add `https://<new-ref>.supabase.co/auth/v1/callback`.
2. New Supabase project → Authentication → Providers → Google: paste the same client ID and secret.
3. Authentication → URL configuration: Site URL `https://arpitdasai-rgb.github.io/paisa-planner/`, and add it under Redirect URLs.

## 3. Reminders
1. Claude deploys `send-reminders` to the new project.
2. **(you)** Edge Functions → Secrets: add `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (same values as the old project) and a new `CRON_SECRET`. Use the in-app *Reminder setup* SQL (Settings → Reminders) to store the same secret in the Vault and create the hourly schedule.

## 4. Move the data
The two existing families are test data. Recommended: start clean (each person signs in again and sets up). If you want to keep them, Claude copies the `docs` rows family by family after each person has signed in once on the new project (people are matched by Gmail address).

## 5. Switch the app
1. Claude updates `config.js` (new URL and anon key, both public), bumps `VERSION` in `sw.js`, pushes, and checks the sign-in, invite, sync and reminder paths.
2. **(you)** After a week with no problems, pause the Tokyo project (Supabase → Project settings → Pause).

Push subscriptions don't move: each phone re-subscribes the next time Paisa opens with reminders on.
