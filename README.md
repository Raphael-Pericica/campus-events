# Campus Events

A web app that puts every event at Maynooth University in one place. Students can browse events from societies and clubs, sign up with one tap, join a waitlist when an event is full and see everything they've signed up for on a calendar. Societies can create and run their own events, and admins make sure only real, approved societies can post.

Built by a team of seven over one semester for **CS353 (Team Project)** at Maynooth University, using Scrum.

## Features

- **Accounts:** sign up with a student email, verify it with a 6-digit code, log in and reset a forgotten password
- **Browse as a guest:** anyone can look at events, and an account is only needed to sign up
- **Event sign-up:** register, cancel and join a waitlist. When a spot opens, the next person on the waitlist gets it automatically and is notified
- **Calendar:** a monthly view of the events you've signed up for
- **Roles:** students, organisers and admins. Students apply to become organisers, and admins approve or reject them
- **Organiser tools:** create, edit and cancel your own events
- **Notifications and feedback:** in-app notifications for changes, and feedback after an event

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite |
| Backend | Node.js, Express 5 |
| Database | Supabase (PostgreSQL) with Row Level Security on every table |
| Email | Brevo via Nodemailer |
| Testing | Jest and SuperTest, around 150 tests |
| CI | GitLab CI runs the full test suite on every push and merge request |

## How it works

```
React frontend  ──/api──>  Express backend  ──>  Supabase
 (browser)                 routes → middleware → stores
```

- The frontend never talks to the database. Every request goes through the backend, which holds the only database key.
- **Middleware** checks every request before it reaches a route: `requireAuth` (logged in?), `requireVerified` (email verified?) and `requireRole` (organiser or admin?).
- **Stores** are the only part that touches data. Each one has an in-memory version and a Supabase version with the same functions, so the app runs without a database (handy for testing) and switches to Supabase when the keys are in `.env`.

## Security

- Passwords are hashed with bcrypt, never stored as plain text
- Sessions use a random token in an `httpOnly`, `sameSite` cookie. Only a SHA-256 hash of the token is stored, so a leaked table can't be used to log in
- Login always says "Incorrect email or password" and takes the same time either way, so it can't be used to find out which emails have accounts
- Verification and reset codes expire, allow limited attempts and are rate-limited per email and per IP address
- Resetting a password logs you out everywhere

## Running it locally

You need [Node.js](https://nodejs.org) 20 or newer.

**Backend**
```bash
cd backend
npm install
cp .env.example .env   # fill in your own values, or leave Supabase blank to use in-memory data
npm run dev            # runs on http://localhost:3000
```

**Frontend** (in a second terminal)
```bash
cd frontend
npm install
npm run dev            # opens on http://localhost:5173
```

Vite forwards anything starting with `/api` to the backend, so the two work together with no extra setup.

**Tests**
```bash
cd backend
npm test
```

The database schema is in `backend/supabase/schema.sql`. Run it in the Supabase SQL editor to create the tables.

## My part

I was one of the two backend developers. I built:

- **The account system:** sign-up, email verification, login and password reset, including rate limiting, code expiry and protection against account enumeration
- **The auth middleware** (`requireAuth`, `requireVerified`) that the rest of the team used to protect their own features
- **Email sending** through Brevo, including setting up our own domain so emails are authenticated
- **The testing pipeline** on GitLab CI, plus Jest and SuperTest tests for the account features
- **The first version of the React frontend** (login, verification and reset pages), which was later redesigned by our frontend lead

I also reviewed and merged a lot of the team's merge requests and sorted out merge conflicts.

## The team

Raphael and Danielius (backend), Katie (frontend lead and UX/UI design), Malak and Laoise (frontend), Aaron (database) and Nicholas.

## What's next

- Bring back QR code tickets, which were built for a demo and then cut to focus on the main flow
- Let users change their password and delete their account
- Deploy to a proper host, switch email to the Brevo API and add a daily email cap
- Add frontend tests to the CI pipeline
