# MUHub Database (Supabase)

**Project:** MUHub  
**Components:** Backend  
**Status:** All stores save to Supabase.

---

## Contents

1. [Overview](#1-overview)
2. [Setting it up on your machine](#2-setting-it-up-on-your-machine)
3. [Tables](#3-tables)
4. [Security](#4-security)
5. [Files Affected](#5-files-affected)
6. [What's Next](#6-whats-next)

---

## 1. Overview

The backend stores its data in a Supabase (Postgres) database, so accounts,
logins, societies, events and sign-ups are still there after a restart.

Each file in `backend/src/stores/` has two versions of the same functions: one
for Supabase and one in memory. Supabase is used when `backend/.env` has the
keys. Without them, and always in the tests, the in-memory version is used. The
routes call the same functions either way.

Only the backend talks to Supabase. The frontend keeps calling our own API
(`/api/...`), and never connects to the database directly.

## 2. Setting it up on your machine

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Find them in the Supabase
   dashboard under **Project Settings → API Keys**. Ask the team for them,
   and never commit `.env`.
3. Install packages: `cd backend && npm install`
4. Check the connection: `npm run db:check`. Every table should say `ok`.

**Creating the tables (only once per Supabase project):** open the Supabase
dashboard, go to **SQL Editor → New query**, paste all of
`backend/supabase/schema.sql`, and click **Run**. You can safely run it again,
because it only creates things that don't exist yet.

**Tests don't use the database.** Jest sets `NODE_ENV=test`, and then
`src/db/supabase.js` exports `null` even if `.env` has the keys. So `npm test`
never touches real data, but it also doesn't test the Supabase versions. Try
those by running the app.

**The first admin:** everyone signs up as a `student`, so change `role` to
`admin` for one account in the Supabase Table Editor. That admin can then
approve organisers and change roles on the site.

## 3. Tables

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid, primary key | Made automatically. Every other table links to a user by this, so an email can change without breaking anything |
| `email` | text, unique | The backend always saves it trimmed and lowercase |
| `password_hash` | text | bcrypt hash, never the real password |
| `role` | text | `student` (default), `organiser` or `admin` |
| `email_verified` | boolean | Replaces the separate verified-emails list in `verificationStore` |
| `full_name` | text, nullable | The API calls this `name` |
| `society_id` | bigint → `societies.id`, nullable | The society an organiser runs, set when an admin approves them |
| `created_at` | timestamptz | |

Register always creates a `student`. **It must never take `role` from the
request body**, or anyone could sign up as an admin.

### `sessions`
| Column | Type | Notes |
|---|---|---|
| `token_hash` | text, primary key | sha256 of the cookie token, so a leaked table can't be used to log in |
| `user_id` | uuid → `users.id` | Sessions are deleted when the account is deleted |
| `expires_at` | timestamptz | 7 days after login |

### `verification_codes` and `password_reset_codes`
Both tables have the same columns, with one pending code per user.

| Column | Type | Notes |
|---|---|---|
| `user_id` | uuid, primary key → `users.id` | Codes are deleted when the account is deleted |
| `code_hash` | text | sha256 of the 6-digit code |
| `expires_at` | timestamptz | |
| `attempts` | integer | Wrong guesses so far |

`use_verification_attempt(user_id, max)` and `use_reset_attempt(user_id, max)` add
one attempt in a single SQL statement, and only if the limit hasn't been
reached. This does the same job as `useAttempt` in the stores: two requests at
the same moment can't both get an extra guess.

There's no column for when a code was sent. The stores work it out from
`expires_at` minus `CODE_LIFETIME_MS`, for the "wait before asking again" check.

### `opportunities`
**Not used by the app.** The jobs feature is being removed, so this table will go
with it.

| Column | Type | Notes |
|---|---|---|
| `id` | bigint, auto-generated | |
| `title` | text | |
| `category` | text | |
| `closing_date` | date, nullable | The API calls this `closingDate` |
| `created_by` | uuid → `users.id`, nullable | The organiser who posted it. `null` for the 3 built-in ones. If the account is deleted, the post stays and this becomes `null` |
| `created_at` | timestamptz | |

`created_by` lets us check that an organiser can only edit or delete
**their own** opportunities (admins could edit any). `requireRole` alone only
checks the role, not who owns the post.

The schema adds the 3 built-in opportunities, but only if the table is empty.

### Societies and events
| Table | Store | Notes |
|---|---|---|
| `societies` | `societyStore` | `name` is unique |
| `society_follows` | `societyStore` | One row per person per society |
| `events` | `eventStore` | `created_by` → `users.id`. `capacity` is `null` for no limit. Cancelled events stay, with `status = 'cancelled'` |
| `event_registrations` | `eventStore` | One row per person per event: `registered`, `waitlisted` or `cancelled` |
| `event_feedback` | `eventStore` | One review per person per event, rating 1 to 5 |
| `organiser_applications` | `applicationStore` | `user_id` applied, `reviewed_by` is the admin who decided |
| `notifications` | `notificationStore` | The bell on the site |

`register_for_event(event_id, user_id)` counts the spots and adds the sign-up in
one statement. Two people at the exact same moment could still both get the last
spot, which is fine for this project.

The first database design (`profiles`, `tickets`, `announcements` and its own
`societies`, `events` and `event_registrations`) was dropped before these tables
were made.

### How the schema was tested
Before anyone ran it on the real project, the first 5 tables were run on a local
Postgres 17 (PGlite) set up like a Supabase project, with the same
`anon`/`authenticated`/`service_role` roles and the 6 tables from the first design. It was
run twice. All 32 checks passed:

- **Setup:** it runs on a project that already has other tables, and running it again gives no errors and no duplicate built-in rows.
- **Existing tables:** the 6 other tables and their data are untouched.
- **Rules:** duplicate emails, unknown roles, impossible dates and fake `created_by` ids are all rejected.
- **Attempt functions:** they count 1 to 5 and then stop.
- **Security:** `anon` and `authenticated` see no rows and can't insert or call the functions, while the secret key (`service_role`) can.
- **Deleting a user:** their sessions and codes go too, and their opportunities stay with `created_by` set to `null`.

## 4. Security

- **Secret key = backend only.** `SUPABASE_SECRET_KEY` (`sb_secret_...`) skips
  all database security. It belongs only in `backend/.env`, and never in
  frontend code, commits or screenshots.
- **The publishable key isn't used.** The frontend doesn't talk to Supabase.
- **Row Level Security is on, with no policies,** for every table. Even if the
  publishable key leaks, it can't read or change anything. The backend's secret
  key skips RLS, so it still works.
- The attempt functions can't be called with the publishable key.

## 5. Files Affected

| File | What changed |
|---|---|
| `backend/package.json` | Added `@supabase/supabase-js` and the `db:check` script |
| `backend/src/db/supabase.js` | New. One shared Supabase client, or `null` without `.env` values |
| `backend/scripts/checkDb.js` | New. `npm run db:check`, which checks the connection and that every table exists |
| `backend/supabase/schema.sql` | New. All tables, the sql functions, RLS and the built-in data |
| `backend/src/db/helpers.js` | New. Error checking, ids and dates, shared by the stores |
| `backend/src/stores/*.js` | Every store has a Supabase version next to the in-memory one |
| `backend/src/routes/emailVerification.js`, `passwordReset.js` | Take the code lifetime from the store |
| `docs/database.md` | This doc |

## 6. What's Next

- [ ] Remove the jobs feature: `routes/opportunities.js`, its tests and the `opportunities` table
