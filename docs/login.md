# Login

Accounts and sessions. Both are saved in Supabase (see `database.md`), so a restart doesn't log anyone out.
Every new account is a `student`. Role checks are described in `roles.md`.

## API

All requests and responses are JSON. Errors look like `{ "error": "message" }`.

| Route | Body | Result |
|---|---|---|
| `POST /api/auth/register` | `{ email, password }` | `201` creates the account and logs in. `400` bad email or password, `409` email already has an account |
| `POST /api/auth/login` | `{ email, password }` | `200` logs in. `400` something missing, `401` wrong email or password |
| `POST /api/auth/logout` | none | `200` ends this session |
| `GET /api/auth/me` | none | `200` the logged in user, `401` if nobody is |

Successful replies give `{ "user": { "email", "role", "verified" } }`, except logout.

## Sessions

- The session token is a random value in an `httpOnly` cookie. Only a hash of it is stored.
- Sessions last 7 days. Logging in again ends the session that browser already had.
- A password reset ends every session for that account.

## Protecting a route

```js
const { requireAuth, requireVerified } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

router.get('/profile', requireAuth, handler); //any logged in user, req.user is the account
router.post('/:id/signup', requireAuth, requireVerified, handler); //verified users only
router.post('/', requireAuth, requireRole('organiser'), handler); //organisers only, see roles.md
```

## Limits

| Rule | Value |
|---|---|
| Sign up attempts per IP | 50 per hour |
| Failed login attempts per IP | 100 per 15 minutes |
| Failed logins per account, from any IP | 10 per 15 minutes |
| Password length | 8 characters to 72 bytes |

## Still to do

- Permanent storage, when the database is built
- Change password, log out everywhere and delete account
- `app.set('trust proxy', 1)` when we deploy, see `email-verification.md`

## To discuss

- **Anyone can lock an account out of login.** 10 wrong passwords from any device block that account for 15 minutes, even with the correct password. A password reset doesn't clear the block, and an attacker can keep repeating it. We could limit on email and IP together, or clear the counter after a reset.
- ~~**Campus Wi-Fi can block email verification.**~~ Fixed 2026-11-06: the limits are now 50 code emails and 100 code checks per IP every 15 minutes, and `requireAuth` runs first so logged out requests don't count. Cooldown replies still count towards the IP limit, but 50 leaves plenty of room.
- **Nothing caps emails for the whole app.** Brevo's free plan sends 300 emails a day in total. One script on one IP could use that up in a day by signing up many accounts and asking for codes (the old limit of 5 per 15 minutes already allowed 480 a day, so raising it to 50 doesn't change much). Once it runs out, nobody gets verification or reset codes until the next day. We could add a daily cap for the whole app that stops before 300 and logs a warning.
- **`/forgot-password` timing shows which accounts exist.** Existing accounts wait for the email to send, while unknown emails get a reply straight away. If the email fails, only existing accounts get a `500`.
- **Reset emails can be used up.** Requests for an email with no account, or during its 60 second cooldown, still count towards its 5 per hour. Someone can block a user's reset without any email going out. Together with the login lockout, that user can be locked out of both.
- **Anyone can register someone else's email.** The account is logged in straight away, and nothing uses `requireVerified` yet. The real owner gets a `409` when they sign up and has to use password reset, which also logs the other person out. We could use `requireVerified` on routes that matter, or remove unverified accounts after a while.
- **`/register` shows which accounts exist.** The `409` says an email is taken. Hiding it would mean changing the sign up flow, so this is minor and probably fine to leave, but it is worth agreeing on.
