# Backend: Email Verification

How email verification works right now, what's done, and what still needs deciding.
Newest entries at the top.

---

## 2026-11-06: Per-IP limits raised for campus Wi-Fi

**Status:** Done  
**Files changed:** `backend/src/routes/emailVerification.js`, `backend/tests/emailVerification.test.js`

### What changed
- Code emails per IP: **5 → 50** every 15 minutes.
- Code checks per IP: **20 → 100** every 15 minutes.
- `requireAuth` now runs **before** the IP limiters, so logged out requests get a `401` without using up the limit.

### Why
Everyone on campus Wi-Fi reaches the server from the same IP address. With 5 per IP, after 5 students
asked for a code in 15 minutes, everyone else on campus was blocked. Each account still has its own
limits (5 codes an hour, 60 seconds between codes, 5 guesses per code), so the IP limit only needs to stop floods.

### New tests
| Case | Expected |
|---|---|
| 6 students on the same IP ask for a code | All `200` |
| 60 logged out `/send` requests, then a real one | `401`s, then `200` |
| 51 students ask for a code from the same IP | First 50 work, 51st gets `429` |
| 30 logged out `/confirm` requests, then the right code | `401`s, then `200` |

---

## 2026-10-25: Automated tests added

**Status:** Done  
**Files added:** `backend/tests/emailVerification.test.js`

### What changed
17 tests for `/send` and `/confirm`. They run with the rest of the tests:

```bash
cd backend
npm test
```

### How the tests work
- **No real emails.** `jest.mock('../src/utils/sendEmail')` swaps `sendEmail` for a fake.
  The tests read the 6-digit code out of the fake email (`lastCode()`), like a user reading their inbox.
- **A fresh app for every test.** The store and the rate limiters keep their data in memory, so
  `beforeEach` reloads the app (`jest.resetModules()`). Otherwise one test would use up the limits
  for the next one.
- **No waiting around.** Expiry and cooldown are tested by moving `Date.now` forward
  (`skipAhead()`) instead of really waiting 60 seconds or 10 minutes. `afterEach` puts the real
  `Date.now` back.
- Uses `supertest` like `health.test.js`, so no real server or port is needed.

### What it tests

**`POST /send`**

| Test | Expected |
|---|---|
| Non-`@mumail.ie` email | `400`, no email sent |
| Missing email | `400` |
| Valid email | `200`, one email sent to that address with a 6-digit code |
| `  Test@MUMAIL.ie ` | Cleaned up to `test@mumail.ie` |
| Second request within 60 seconds | `429`, no second email |
| New code after the cooldown | Old code stops working, new code works |
| Email fails to send | `500`, and you can try again straight away (no cooldown) |
| Resend fails | `500`, but the old code still works |
| Already verified email | `400` "already verified" |
| 6 codes from one device in 15 minutes | First 5 work, 6th gets `429` |

**`POST /confirm`**

| Test | Expected |
|---|---|
| Missing code, or letters instead of digits | `400` |
| No code ever requested | `400` "No code found" |
| Right code | `200` "Email verified" |
| Same code used twice | Second time `400` |
| Wrong code | `400` "Incorrect code. 4 attempt(s) left" |
| 5 wrong codes | 5th gets `429`, then even the right code doesn't work |
| Code older than 10 minutes | `400` "expired" |

### Not tested
- **The per-email limit (5 per hour).** supertest sends every request from the same IP, so the
  per-IP limit (5 per 15 minutes) always kicks in first. Testing it would need a way to fake
  different IPs.

---

## 2026-10-23: Current state

**Status:** Sending and checking codes works for the logged in account.  
**Files:**

| File | Job |
|---|---|
| `backend/src/routes/emailVerification.js` | The `/send` and `/confirm` routes |
| `backend/src/stores/verificationStore.js` | Stores pending codes and verified emails (**in memory for now**) |
| `backend/src/middleware/rateLimit.js` | Limits requests per IP address |
| `backend/src/middleware/emailLimit.js` | Limits code emails per email address (across all IPs) |
| `backend/src/utils/sendEmail.js` | Sends the email through Brevo, or prints it in the terminal if there are no SMTP settings |
| `backend/src/utils/emailTemplates.js` | The text + HTML version of the verification email |

Routes are mounted in `app.js` at `/api/auth/verify-email`.

### How it works

1. The user signs up or logs in, and the frontend calls `/send`. Both routes verify the account that is logged in.
2. The backend makes a random 6-digit code, stores a **hash** of it (never the code itself) and emails the code.
3. The user types the code in and the frontend calls `/confirm`.
4. If it matches, the code is deleted (so it can't be used twice) and the email is marked as verified.

### API (for the frontend)

All requests and responses are JSON. Errors always look like `{ "error": "message" }`.
The error message is safe to show to the user directly.

#### `POST /api/auth/verify-email/send`

Needs the session cookie. No body is needed.

| Status | When |
|---|---|
| `200 {"message":"Verification code sent"}` | Code was emailed |
| `400` | The email is already verified |
| `401` | Not logged in |
| `429` | Asked again within 60 seconds, or hit one of the rate limits (see below) |
| `500` | The email failed to send (try again) |

#### `POST /api/auth/verify-email/confirm`

Needs the session cookie. Body: `{ "code": "123456" }`

| Status | When |
|---|---|
| `200 {"message":"Email verified"}` | Correct code, email is now verified |
| `400` | Missing/invalid code, no code was requested, code expired, or wrong code (message says how many attempts are left) |
| `401` | Not logged in |
| `429` | 5 wrong attempts (code is deleted, request a new one), or hit the IP limit |

### Limits

| Rule | Value |
|---|---|
| Code lifetime | 10 minutes |
| Wrong guesses per code | 5, then the code is deleted |
| Resend cooldown | 60 seconds per email |
| Code emails per IP | 50 every 15 minutes |
| Code checks per IP | 100 every 15 minutes |
| Code emails per email address | 5 per hour (from any IP) |

A request that didn't actually send an email (already verified, cooldown, send failed)
**doesn't count** towards the per-email limit.

### Decisions made and why

- **Only `@mumail.ie` emails.** The app is for Maynooth students only.
- **6-digit code instead of a link.** Easier to type on a phone, and no frontend URL is needed.
- **Store a hash of the code, not the code.** If the storage ever leaked, the codes still can't be read.
- **`crypto.randomInt` for the code.** `Math.random()` is predictable. `crypto` isn't.
- **`timingSafeEqual` to compare.** The response time doesn't give away how close a guess was.
- **The attempt is used up before checking the code** (`useAttempt` in the store), so two
  requests at the same time can't both get past the 5-attempt limit.
- **Limits per IP and per email.** The per-IP limit stops one person spamming lots of emails. The per-email
  limit stops someone with many IPs spamming one person. Neither protects the Brevo limit of
  300 emails a day on its own (see "To discuss" in `login.md`).
- **If sending fails, the old code is restored** (if there was one), so it still works.
- **Store functions are `async` already**, so switching to a database later won't change the routes.

### How to verify

Leave `SMTP_HOST` out of `.env` and the email is printed in the terminal instead of being sent.

```bash
cd backend
npm run dev
```

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"email\":\"test@mumail.ie\",\"password\":\"password123\"}"
curl -b cookies.txt -X POST http://localhost:3000/api/auth/verify-email/send
# copy the code from the server terminal
curl -b cookies.txt -X POST http://localhost:3000/api/auth/verify-email/confirm -H "Content-Type: application/json" -d "{\"code\":\"123456\"}"
```

On Windows PowerShell use `curl.exe` instead of `curl`.

| Try | Expected |
|---|---|
| Send without logging in | `401` "Please log in" |
| Send twice within a minute | second one `429` "Please wait X seconds" |
| Confirm with a wrong code | `400` "Incorrect code. 4 attempt(s) left" |
| 5 wrong codes | `429` and the code no longer works |
| Correct code | `200` "Email verified" |
| Send again after verifying | `400` "This email is already verified" |

---

## OPEN: What's still missing

**Status:** To discuss at next team meeting  
**Raised:** 2026-10-23

### 1. Verification isn't connected to anything yet (most important)
Verified emails are kept in a `Set` in memory, so **they're wiped every time the server restarts**.
Accounts can log in before verifying. `requireVerified` exists for routes that need it, but nothing uses it yet.

Once we have a database:
- add an `email_verified` column to the users table
- `markVerified` / `isVerified` read and write that column instead of the `Set`
- pending codes go in a table too (email, code_hash, expires_at, attempts, last_sent_at)
- routes that need a verified account use `requireVerified`

### 2. ~~No automated tests~~ (done 2026-10-25, see the entry at the top)
- [x] non-mumail email returns 400
- [x] valid email returns 200
- [x] second send within 60s returns 429
- [x] wrong code returns "4 attempt(s) left"
- [x] 5 wrong codes return 429 and delete the code
- [x] correct code verifies, and using it again fails
- [x] expired code is rejected

### 3. Needed before deploying: `trust proxy`
The rate limiters use `req.ip`. Behind a hosting platform's proxy, every user can show up with
the same IP, so the whole site would share 5 code emails per 15 minutes.
Fix: `app.set('trust proxy', 1)` in `app.js` when we deploy.

### Small known issues (fine for now)
- Expired codes are only removed when someone calls `/confirm`, so the map can slowly grow.
  This goes away with the database.
- Two `/send` requests at the exact same time can both get past the 60s cooldown. Two emails go out
  and only the second code works. The per-email limit still caps it, so it's harmless.
- "This email is already verified" tells anyone whether an email is verified. That's OK for mumail-only accounts.

### Questions for the meeting

- [x] Do we verify the email **before** an account is created (current design) or **after** sign-up?
- [x] What can an unverified user do: nothing, or browse only?

### Decision
