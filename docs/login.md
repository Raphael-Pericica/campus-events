# Login

Accounts and sessions. Both are **in memory until we have a database**, so a restart wipes them.
Roles are also waiting for the database, so every account is a `student` for now.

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

router.get('/profile', requireAuth, handler); //any logged in user, req.user is the account
router.post('/:id/signup', requireAuth, requireVerified, handler); //verified users only
```

## Limits

| Rule | Value |
|---|---|
| Sign up attempts per IP | 50 per hour |
| Failed login attempts per IP | 100 per 15 minutes |
| Failed logins per account, from any IP | 10 per 15 minutes |
| Password length | 8 characters to 72 bytes |

## Still to do

- Roles and permanent storage, when the database is built
- Put `requireAuth` and role checks on the opportunities routes. `POST`, `PATCH` and `DELETE` work logged out for now
- Change password, log out everywhere and delete account
- `app.set('trust proxy', 1)` when we deploy, see `email-verification.md`

## To discuss

- **Anyone can lock an account out of login.** 10 wrong passwords from any device block that account for 15 minutes, even with the correct password. A password reset doesn't clear the block, and an attacker can keep repeating it. We could limit on email and IP together, or clear the counter after a reset.
- **Campus Wi-Fi can block email verification.** `/verify-email/send` allows 5 requests per IP every 15 minutes, while sign up allows 50 because of shared Wi-Fi. The limiter runs before `requireAuth`, and logged out requests and cooldown replies also count, so a few sign ups or one script can block the whole network. We could raise the limit, or only count requests that send an email.
- **`/forgot-password` timing shows which accounts exist.** Existing accounts wait for the email to send, while unknown emails get a reply straight away. If the email fails, only existing accounts get a `500`.
- **Reset emails can be used up.** Requests for an email with no account, or during its 60 second cooldown, still count towards its 5 per hour. Someone can block a user's reset without any email going out. Together with the login lockout, that user can be locked out of both.
- **Anyone can register someone else's email.** The account is logged in straight away, and nothing uses `requireVerified` yet. The real owner gets a `409` when they sign up and has to use password reset, which also logs the other person out. We could use `requireVerified` on routes that matter, or remove unverified accounts after a while.
- **`/register` shows which accounts exist.** The `409` says an email is taken. Hiding it would mean changing the sign up flow, so this is minor and probably fine to leave, but it is worth agreeing on.
