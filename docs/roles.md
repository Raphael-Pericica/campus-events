# Roles

Every account has a `role`. Routes can check it, so that only some kinds of users can do certain things.
For now the only role check is on the opportunities routes: **only organisers can create, edit or delete opportunities**.

## The roles

| Role | Who | How they get it |
|---|---|---|
| `student` | Everyone who signs up | Automatic, `userStore.createUser` defaults to it |
| `organiser` | People posting opportunities | Set by hand for now|
| `admin` | Not used yet | Planned. Nothing checks for it yet |

`GET /api/auth/me` returns the role: `{ "user": { "email", "role", "verified" } }`. The frontend can use it to show or hide buttons.
**Hiding a button isn't security**, though. The backend check is what actually stops people, because anyone can call the API directly.

## Opportunities routes

| Route | Who can use it | Not logged in | Logged in, wrong role |
|---|---|---|---|
| `GET /api/opportunities` | Anyone, no login needed | `200` | `200` |
| `POST /api/opportunities` | `organiser` | `401` | `403` |
| `PATCH /api/opportunities/:id` | `organiser` | `401` | `403` |
| `DELETE /api/opportunities/:id` | `organiser` | `401` | `403` |

The role is checked **before** anything else, so a student gets `403` even for a bad body or an id that doesn't exist.
Organisers still get the usual `400` / `404` errors after that.

Error bodies:
- `401` → `{ "error": "Please log in" }`
- `403` → `{ "error": "You do not have permission to do this" }`

## How it works

`backend/src/middleware/requireRole.js` exports `requireRole(...roles)`. You give it the roles that are allowed, and it gives you back middleware:

```js
requireRole('organiser')            // organisers only
requireRole('organiser', 'admin')   // either one
```

For each request:
1. No `req.user` → `401`. This is a safety net in case `requireAuth` was left out. It doesn't crash.
2. `req.user.role` isn't one of the allowed roles → `403`
3. Otherwise → `next()`, and the route runs

It also checks how it was set up **when the server starts**. `requireRole()`, `requireRole(['admin'])` (an array instead of separate names) and `requireRole('')` all throw an error straight away. Without this, a typo would silently block everyone.

Role names must also be one of the roles in `backend/src/roles.js` (`student`, `organiser`, `admin`), written exactly. So `requireRole('organizer')`, `requireRole('employer')` and `requireRole(' organiser')` throw at startup too. `userStore.createUser` uses the same list, so an account can't be saved with a role that doesn't exist.

### It has to come after `requireAuth`
`requireAuth` reads the session cookie and sets `req.user`, and `requireRole` then reads `req.user.role`. Order:

```
requireAuth  →  requireVerified (optional)  →  requireRole(...)  →  your handler
```

## Using it on a new route

```js
const { requireAuth, requireVerified } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

router.post('/', requireAuth, requireRole('organiser'), handler);                   // organisers only
router.post('/:id/approve', requireAuth, requireRole('admin'), handler);           // admins only
router.post('/:id/apply', requireAuth, requireVerified, requireRole('student'), handler); // verified students
```

If several routes in a file share the same rule, put the check in one variable. Then changing who's allowed means editing one line.
This is how `routes/opportunities.js` does it:

```js
// only organisers for now, if that changes (e.g. admins too) just add the role here:
//   requireRole('organiser', 'admin')
const canManageOpportunities = [requireAuth, requireRole('organiser')];

router.post('/', canManageOpportunities, (req, res) => { ... });
router.patch('/:id', canManageOpportunities, (req, res) => { ... });
router.delete('/:id', canManageOpportunities, (req, res) => { ... });
```

Express accepts an array of middleware anywhere it accepts a single one.

### Rules
- **Never take `role` from the request body** in register or anywhere else, or anyone could make themselves an organiser or admin.
- Check permissions in the backend even if the frontend already hides the button.
- `requireRole` only checks **what kind** of user someone is, not **which** user. "Organisers can only edit their own posts" needs an ownership check inside the handler (see To do).

## Making someone an organiser

Register never sets a role, so every new account is a `student`.

- **Now (in memory):** there's no route for it. Accounts are wiped on restart anyway. Tests create organisers directly with `userStore.createUser({ email, passwordHash, role: 'organiser' })`.
- **Once the database is linked:** change the `role` column for that user in the Supabase table editor, or with SQL:
  ```sql
  update users set role = 'organiser' where email = 'someone@mumail.ie';
  ```
- **Later:** an admin only route for changing a user's role.

## Database notes

`requireRole` itself won't need to change when we move to Supabase. It only reads `req.user.role`. What matters:
- The `users` table needs a role column that only allows our roles:
  ```sql
  role text not null default 'student' check (role in ('student', 'organiser', 'admin'))
  ```
- `userStore.findUser` must still return `role`, because `requireAuth` puts that object on `req.user`.
- The `opportunities` table should get a `created_by` column pointing at the user who posted it. That makes the ownership check possible.

## Tests

In `backend/tests/opportunities.test.js`, under `who can change opportunities`:

| Test | Checks |
|---|---|
| Anyone can view | `GET` works logged out |
| Logged out | `POST`, `PATCH`, `DELETE` all give `401` |
| Student creates | `403` and nothing is added |
| Student edits | `403` and the job is unchanged |
| Student deletes | `403` and the job is still there |
| Organiser | Can create, edit and delete |
| Bad setup | `requireRole()` and `requireRole([...])` throw |
| Unknown role names | `requireRole('organizer')`, `'employer'` and `' organiser'` throw |
| Bad role on an account | `createUser` with an unknown role throws |

The older opportunities tests (including the job details tests from the opportunities enhancements MR) now log in as an organiser first, using the `loginAs(role)` helper at the top of the file.
Use `loginAs` if you write tests for other role protected routes:

```js
const student = await loginAs('student');
const res = await student.post('/api/opportunities').send({ ... });
expect(res.status).toBe(403);
```

## Frontend

`backend/public/manage-opportunities.html` checks who is logged in (`GET /api/auth/me`) when it loads:
- **Organisers** see the add form and the Edit / Delete buttons.
- **Students** see the list and a notice that only organisers can make changes.
- **Logged out** visitors see the list and a notice to log in with an organiser account.

This only hides buttons to avoid confusing errors. The backend check is still what stops people.
`fetch` sends the session cookie automatically on the same site, so no extra headers are needed. Cookies aren't tied to a port, so logging in on the React app (`localhost:5173`) also works for the backend pages on `localhost:3000`.

## To do
- Decide whether admins can also manage opportunities. If so, it's a one line change in `canManageOpportunities`.
- Organisers can only edit or delete **their own** opportunities, once the database has `created_by`
- A way to give someone the organiser role, other than editing the database by hand
- ~~A `ROLES` constant~~ Done: `backend/src/roles.js`
- ~~`requireRole(' organiser')` passes the startup check~~ Done: unknown or misspelled role names now throw at startup
