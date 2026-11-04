# Backend: Password Reset

How password reset works right now, what's done, and what still needs deciding.
Newest entries at the top.

---

## 2026-10-28: Automated tests added

**Status:** Done  
**Files added:** `backend/tests/passwordReset.test.js`

### What changed
21 tests for `/forgot-password` and `/reset-password`. They run with the rest of the tests:

```bash
cd backend
npm test
```

### How the tests work
Same setup as `emailVerification.test.js`:
- **No real emails.** `jest.mock('../src/utils/sendEmail')` swaps `sendEmail` for a fake, and
  `lastCode()` reads the 6-digit code out of the fake email.
- **A fresh app for every test** (`jest.resetModules()` in `beforeEach`), so one test doesn't use up
  the limits for the next one.
- **No waiting around.** Expiry and cooldown are tested by moving `Date.now` forward (`skipAhead()`).
- **Missing accounts** are faked with `jest.spyOn(store, 'userExists')`, because `userExists` always
  returns `true` for now.
- **Different devices** are faked with `fromDevice(n)`. It turns on `trust proxy` **in the test app
  only** and sets `X-Forwarded-For`, so each request gets a different `req.ip`. This lets the tests
  reach the per-email limit without hitting the per-IP limit first (both are 5).

### What it tests

**`POST /forgot-password`**

|          Test          |        Expected      |
|------------------------|----------------------|
| Non-`@mumail.ie` email | `400`, no email sent |
| Valid email with an account | `200` generic reply, one email with a 6-digit code |
| Email with no account | Same `200` generic reply, no email sent |
| Second request within 60 seconds | `200` generic reply (**not** `429`), no second email |
| New code after the cooldown | Old code stops working, new code works |
| Email fails to send | `500`, and you can try again straight away (no cooldown) |
| Resend fails | `500`, but the old code still works |
| 6 bad-format requests for one email from different devices | All `400`, never `429` |
| 6 failed sends for one email from different devices | All `500`, never `429` |
| 6 requests for a real account and 6 for a missing one | Both give `200` ×5 then `429` |
| 6 codes from one device in 15 minutes | First 5 work, 6th gets `429` |

**`POST /reset-password`**

|                   Test                 |  Expected |
|----------------------------------------|-----------|
| Missing code, or letters instead of digits | `400` |
| Password under 8 characters / over 72 bytes | `400` |
| 6 requests with a bad password and a wrong code, then the right code | Right code still works (bad passwords don't use up guesses) |
| No code ever requested | `400` "Invalid or expired" |
| Right code | `200` "Password updated", and `bcrypt.compare` matches the saved hash |
| Same code used twice | Second time `400` |
| Two correct requests at the same time | One `200`, one `400`, and the saved password is from the `200` |
| Wrong code | `400` "Incorrect code. 4 attempt(s) left" |
| 5 wrong codes | 5th gets `429`, then even the right code doesn't work |
| Code older than 15 minutes | `400` "expired" |

---

## 2026-10-28: Current state

**Status:** Sending codes and changing the password works. **Not connected to real user accounts yet.**  
**Files:**

|                 File                  |                         Job                         |
|---------------------------------------|-----------------------------------------------------|
| `backend/src/routes/passwordReset.js` | The `/forgot-password` and `/reset-password` routes |
| `backend/src/stores/passwordStore.js` | Stores reset codes and password hashes (**in memory for now**) |
| `backend/src/middleware/rateLimit.js` | Limits requests per IP address |
| `backend/src/middleware/emailLimit.js`| Limits code emails per email address (across all IPs) |
| `backend/src/utils/sendEmail.js` | Sends the email through Brevo, or prints it in the terminal if there are no SMTP settings |
| `backend/src/utils/emailTemplates.js` | The text + HTML version of the reset email (`resetEmail`) |

Routes are mounted in `app.js` at `/api/auth`.

### How it works

1. The user enters their `@mumail.ie` email and the frontend calls `/forgot-password`.
2. If the email has an account, the backend makes a random 6-digit code, stores a **hash** of it and
   emails the code. The reply is **the same whether the account exists or not**.
3. The user types the code and a new password, and the frontend calls `/reset-password`.
4. If the code matches, the code is deleted first (so it can't be used twice), then the new password
   is hashed with bcrypt and saved.

### API (for the frontend)

All requests and responses are JSON. Errors always look like `{ "error": "message" }`.
The error message is safe to show to the user directly.

#### `POST /api/auth/forgot-password`

Body: `{ "email": "student@mumail.ie" }`

| Status | When |
|- ------|------|
| `200 {"message":"If that email has an account, a reset code has been sent"}` | Always, when the email format is fine: code sent, no account, or asked again within 60 seconds |
| `400` | Not a `@mumail.ie` email |
| `429` | Hit one of the rate limits (see below) |
| `500` | The email failed to send (try again) |

The frontend should always show the same "check your inbox" screen after a `200`. It can't tell
whether an email was actually sent, and that's on purpose.

#### `POST /api/auth/reset-password`

Body: `{ "email": "student@mumail.ie", "code": "123456", "newPassword": "..." }`

| Status | When |
|--------|------|
| `200 {"message":"Password updated"}` | Correct code, password changed |
| `400` | Missing/invalid email or code, password too short/long, no code was requested, code expired, or wrong code (message says how many attempts are left) |
| `429` | 5 wrong attempts (code is deleted, request a new one), or hit the IP limit |

Emails are trimmed and lowercased, so `Student@MUMAIL.ie` and `student@mumail.ie` are the same.

### Limits

| Rule | Value |
|------|-------|
| Code lifetime | 15 minutes |
| Wrong guesses per code | 5, then the code is deleted |
| Resend cooldown | 60 seconds per email (silent, still replies `200`) |
| Reset emails per IP | 5 every 15 minutes |
| Reset attempts per IP | 20 every 15 minutes |
| Code emails per email address | 5 per hour (from any IP) |
| Password length | At least 8 characters, at most 72 bytes |

**Different from email verification:** only a bad email format or a failed send gives the per-email
slot back. The "no account" and cooldown paths **keep** the slot used up. See the decisions below for why.

### Decisions made and why

Same as email verification:
- **Only `@mumail.ie` emails**, a **6-digit code**, stored as a **hash**, made with `crypto.randomInt`
  and compared with `timingSafeEqual`.
- **The attempt is used up before checking the code** (`useAttempt` in the store), so two requests
  at the same time can't both get past the 5-attempt limit. This matters more here than for
  verification, because guessing a reset code lets someone take over the account.
- **If sending fails, the old code is restored** (if there was one), so it still works.
- **Limits per IP and per email**, and **store functions are `async`** so switching to a database
  won't change the routes.

Only in password reset:
- **Same reply whether the account exists or not** (`GENERIC_REPLY`). Otherwise anyone could use
  this page to find out which emails have accounts.
- **The cooldown replies `200`, not `429`.** A `429` would only ever happen for real accounts, which
  would give them away.
- **The email slot isn't given back on the "no account" or cooldown paths.** If it were, an attacker
  could send 6 quick requests for an email: a missing account would get `429` on the 6th, but a real
  account would get its slots back from the cooldown and reply normally. Both now hit `429` on the 6th.
  **Don't "fix" this to match email verification.**
- **The code is deleted before the password is hashed.** `bcrypt.hash` takes about 100ms. If the
  code were deleted after, two correct requests at the same time could both change the password.
  If hashing fails, the user just has to ask for a new code.
- **Password rules are checked before the code**, so a typo in the new password doesn't use up a guess.
- **bcrypt with 10 rounds.** Slow on purpose so leaked hashes are hard to crack. Passwords over
  72 bytes are rejected because bcrypt ignores everything after that.

### How to verify

Leave `SMTP_HOST` out of `.env` and the email is printed in the terminal instead of being sent.

```bash
cd backend
npm run dev
```

```bash
curl -X POST http://localhost:3000/api/auth/forgot-password -H "Content-Type: application/json" -d "{\"email\":\"test@mumail.ie\"}"
# copy the code from the server terminal
curl -X POST http://localhost:3000/api/auth/reset-password -H "Content-Type: application/json" -d "{\"email\":\"test@mumail.ie\",\"code\":\"123456\",\"newPassword\":\"newPassword123\"}"
```

On Windows PowerShell use `curl.exe` instead of `curl`.

|             Try              |      Expected      |
|------------------------------|--------------------|
| Forgot with `test@gmail.com` | `400` mumail error |
| Forgot twice within a minute | both `200`, only one email in the terminal |
| Reset with a password under 8 characters | `400`, and the guess isn't used up |
| Reset with a wrong code | `400` "Incorrect code. 4 attempt(s) left" |
| 5 wrong codes | `429` and the code no longer works |
| Correct code | `200` "Password updated" |
| Same code again | `400` "Invalid or expired code" |

To test two correct requests at the same time in Postman, use a Pre-request script with two
`pm.sendRequest` calls. The results show in the Postman Console, not the response panel.
You should get one `200` and one `400`.

---

## OPEN: What's still missing

**Status:** To discuss at next team meeting  
**Raised:** 2026-10-28

### 1. Not connected to real accounts yet (most important)
- `userExists` **always returns `true`**, so every `@mumail.ie` email gets a code.
- New password hashes are kept in a `Map` in memory, so **they're wiped every time the server restarts**.
- Nothing reads the saved password yet, because there's no login.

Once we have a database:
- `userExists` checks the users table
- `updatePassword` writes the `password_hash` column
- reset codes go in a table too (email, code_hash, expires_at, attempts, last_sent_at)

### 2. Log the user out everywhere after a reset
Once login and sessions exist, a password reset should end every existing session for that user.
Otherwise someone who already stole a session stays logged in after the real user changes the password.

### 3. Needed before deploying: `trust proxy`
Same as email verification: the rate limiters use `req.ip`, so behind a hosting proxy every user can
show up with the same IP. Fix: `app.set('trust proxy', 1)` in `app.js` when we deploy.

### Small known issues (fine for now)
- **A failed send returns `500`, which only happens for real accounts.** That's a small leak, but it
  depends on Brevo failing, so it's acceptable for now.
- Expired codes are only removed when someone calls `/reset-password`, so the map can slowly grow.
  This goes away with the database.
- Two `/forgot-password` requests at the exact same time can both get past the 60s cooldown. Two
  emails go out and only the second code works. The per-email limit still caps it.
- A successful reset doesn't send a "your password was changed" email. Worth adding later so users
  notice if it wasn't them.

### Questions for the meeting

- [ ] Do we want a "your password was changed" email?
- [ ] What should happen to existing sessions after a reset, once login exists?

### Decision
