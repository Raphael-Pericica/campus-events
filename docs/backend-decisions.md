# Backend: Changes & Decisions Log

A running record of changes to the backend and decisions the team still needs to make.
Newest entries at the top.

---

## 2026-10-16: Error handling + configurable port

**Status:** Done  
**Files changed:** `backend/src/app.js`

### What changed

1. **JSON 404 handler.** Requests to routes that don't exist now return
   `404 {"error":"Not found"}` instead of Express's default HTML page ("Cannot GET /").
2. **JSON error handler.** Any error (invalid JSON in a request body, a bug inside a route)
   now returns a JSON response instead of an HTML page with a stack trace.
   - Errors that are safe to show (e.g. bad JSON → `400`) return their message.
   - Anything else returns `500 {"error":"Internal server error"}`.
   - Full error details are still printed in the server terminal for debugging.
3. **Port reads from the environment.** `const PORT = process.env.PORT || 3000;`
   Uses the `PORT` the hosting platform provides, and falls back to 3000 locally.

### Why
- The frontend will expect every response to be JSON. HTML error pages make `res.json()` crash.
- The default error page leaked the stack trace and file paths to the client (security risk).
- Hosting platforms assign the port via `PORT`. A hardcoded 3000 would fail on deploy.

### Rule for everyone adding routes

**New routes must go ABOVE the 404 and error handlers** (there's a marker comment:
`// ---- add new routes ABOVE this line ----`).
Express checks handlers top to bottom, so a route placed below the 404 handler will never be reached.

### How to verify
```bash
cd backend
npm run dev
```

| Request | Expected response |
|---|---|
| `GET http://localhost:3000/health` | `200 {"status":"ok"}` |
| `GET http://localhost:3000/` | `404 {"error":"Not found"}` |
| `POST /health` with body `{bad` and `Content-Type: application/json` | `400 {"error":"..."}` (JSON, no stack trace) |

To check the port (PowerShell): `$env:PORT=4000; npm start` should print `localhost:4000`.

---

## OPEN DECISION: Split `app.js` into `app.js` + `server.js`?
**Status:** To discuss at next team meeting  
**Raised:** 2026-10-16

### The problem
`app.js` currently both **builds** the app (routes, middleware) and **starts** it (`app.listen`).
Any file that `require`s it starts a real server on the port. This makes automated testing
(e.g. with `supertest`) awkward: tests hang or crash with `EADDRINUSE`.

### Proposed option

| File | Job |
|---|---|
| `src/app.js` | Create app, register middleware and routes, `module.exports = app` |
| `src/server.js` | `require('./app')` and call `app.listen(PORT)` |
| `package.json` | `main`, `start` and `dev` point to `src/server.js` |

### Alternatives
- **Keep as is** if we decide not to write automated API tests.
- **Fuller structure now:** also add `src/routes/`, `src/controllers/`, `src/db/` folders.

### Questions for the meeting

- [ ] Are we writing automated tests for the API? (If yes, the split is basically required.)
- [ ] What folder structure do we want for routes / controllers / database code?
- [ ] Who makes the change, and when? (Ideally **before** several people start adding routes,
      to avoid merge conflicts.)

### Decision
Decided [x] — Split the Express application setup into app.js and server.js. The app.js file now configures and exports the Express application, while server.js is responsible for starting the server and listening on the specified port.

This separation allows automated tests to import the application directly using Supertest without starting a separate server instance. It prevents tests from hanging or encountering EADDRINUSE errors caused by attempting to listen on a port that is already in use, making the application easier to test and maintain.

---