# Bloom

Bloom is a personal garden for your goals. Each goal grows one plant. The dashboard and garden use the signed-in account’s PostgreSQL records. The illustrated weather and avatar remain decorative. Habits track daily and weekly routines. Note, Finance and Analytics use the same private records.

## Local setup

Use Node 24, npm and Docker Compose v2. In the project root run

```sh
npm ci
cp -n .env.example .env
```

Keep any existing local credentials. For a fresh installation, replace both occurrences of `replace_me` with the same random hexadecimal database password and set `AUTH_SECRET` to a separate secret. Generate each independently using `openssl rand -hex 32`. Never commit .env. Keep the same database password when reusing a Compose volume.

```sh
docker compose up -d --wait db
npx prisma migrate deploy
npm run db:generate
npm run dev
```

[Register](http://localhost:3000/register) with a name, email and 12–128 character password. Registration saves your browser timezone. [Sign in](http://localhost:3000/login) to open [Dashboard](http://localhost:3000/dashboard) or [Garden](http://localhost:3000/garden). Use the profile menu to sign out. The former browser demo is never imported.

## Try watering

1. Choose **Plant a goal**. Enter Learn Backend Development and 10 days.
2. Open its plant. Check that the journey shows 0/10 days and ten pending entries.
3. Click **Complete today's progress**. The saved check-in waters just this plant. Reopen it to see 1/10 days and the date of the first check-in.
4. Refresh or sign out and back in. The same day stays checked and cannot be credited twice. The next day becomes available at midnight in the account timezone.

Each numbered day represents one actual check-in. Skipping dates preserves progress and moves the estimated finish forward. The estimate includes today when still available. Completed journeys show their actual final date. Editing a duration below the number of recorded days is rejected.

## Habits

Open [Habits](http://localhost:3000/habits) from the sidebar, or complete today's habits from the dashboard. Choose **New habit** and set a name, description, category, daily or weekly frequency, start date and optional reminder time. Weekly habits use a target of 1–7 check-ins per week. Reminder times are shown in the interface only. No notifications are sent.

- Each habit has one check-in per local date, enforced by a unique habit/date record. The server supplies the date from the account timezone.
- Weeks run Monday to Sunday. A weekly habit stops accepting check-ins once its target is met. Its weekly rate is check-ins divided by target. A daily rate divides by every day of the week, or by the days from the start date to Sunday in a habit's first week.
- A daily streak counts consecutive days. A weekly streak counts consecutive weeks that met their target. The current day or week stays open until it ends, so an unfinished period never breaks a streak early. The longest streak is always kept.
- Archiving hides a habit and stops new check-ins, but its history and calendar stay available under **View archive**.
- A habit is independent by default and never changes a goal. To link one, pick an active goal in **Water a goal**. The first linked check-in each day waters that goal, if it still needs credit, in the same transaction. Further linked habits that day only record themselves. Archiving a goal keeps the link in habit history.

## Analytics

Open [Analytics](http://localhost:3000/analytics) from the sidebar for the Overview, Goals, Habits, Note and Finance views. Choose this week (from Monday), this month, this year or a custom range of up to 366 days. Ranges end today or earlier in the account timezone. Everything is calculated from saved records on each request and nothing is cached. There is no combined life score.

- Goal totals describe the last day of the range and leave out archived goals. Progress is credited days divided by the goal's current duration, averaged over goals that had started. Completion rate is completed goals divided by all goals.
- Habit completion rate is credited check-ins divided by targeted check-ins. A daily habit is due on each day of the range, including today. A weekly habit is measured on every whole Monday to Sunday week the range touches, including the current one. Targets never exceed the days a habit existed that week, and extra check-ins earn no credit.
- Streaks use the full history up to the end of the range with the rules above. Archived habits show only their longest streak.
- Note charts count entries and the moods chosen for them. Titles and text are never read. Entries per week is entries divided by days in the range, times seven.
- Finance amounts are summed as exact decimals and kept separate for each currency. Budgets compare a full monthly limit with that whole month's spending. Savings include contributions up to the end of the range. Subscription costs cover subscriptions active now, whatever the range, with a monthly average of (weekly × 52 + monthly × 12 + yearly) ÷ 12.

## Migrating existing goals

Back up an existing database before deploying the migrations. The original numeric fields remain available for historical reference. Each goal gets a start date from its creation timestamp in the owner’s timezone. The migration credits one historical task per goal and scheduled date. Additional same-day task records keep their original timestamps and watering events with a null credit date.

Completed goals with history keep their credited day count as duration. Otherwise, the migration uses an existing day target, an inclusive deadline span, or a 30-day fallback. Duration covers at least one day and all credited days. Old numeric progress creates no artificial dates. Review the migrated duration in **Edit goal**.

## Architecture

One Next.js App Router application shares a server-only Prisma client. PostgreSQL 17 listens locally on port 5432. Compose runs only the database. Use `docker compose down` to stop it without deleting its volume.

- `src/lib/auth.ts` configures Auth.js credentials with seven-day JWT sessions. Registration stores salted scrypt hashes. Protected pages and each private route resolve the session owner on the server.
- `src/app/api` handles HTTP, using Zod schemas from `src/validations`. JSON responses use `{data}` or `{error}`. Dates use YYYY-MM-DD. Goal responses include completedDays, durationDays, dates, start, expected, doneToday and canComplete.
- `src/modules/goals` creates each goal and its unique plant together. Four positions repeat across garden pages. Archiving retains history.
- `src/modules/garden` credits one local calendar date per goal. Both plant watering and the compatibility task endpoint use one serializable transaction. A unique goal/date pair prevents duplicate credits. A successful check-in updates the stage and status and records a watering event with the before and after day counts. A second attempt returns 409.
- Seed means zero dates. For a ten-day goal, days 1–2 are Small sprout, 3–5 Growing plant, 6–9 Developing flower and 10 Fully blooming flower. Other durations scale the two intermediate transitions proportionally. Only the last day blooms.
- `src/components` and `public/images` preserve the Ticket 02 design. Historical [desktop](docs/screenshots/desktop.png) and [phone](docs/screenshots/mobile.png) screenshots show demo data.

## API

All paths are under `/api`. Send JSON for mutations that take fields. Auth.js handles credentials login, CSRF, session cookies and sign-out via `/auth/[...nextauth]`. Only registration and Auth.js public flows are available without a session.

| Method             | Path                     | Purpose                                                               |
| ------------------ | ------------------------ | --------------------------------------------------------------------- |
| POST               | /auth/register           | name, email, password, optional timezone (default UTC)                |
| GET                | /auth/me                 | Current public profile                                                |
| GET, POST          | /goals                   | List or create with only title and durationDays (1–36500)             |
| GET, PATCH, DELETE | /goals/:id               | View, update or archive                                               |
| GET, POST          | /habits                  | List (archived=true for archived) or create a habit                   |
| GET, PATCH, DELETE | /habits/:id              | View, update or archive a habit                                       |
| POST               | /habits/:id/complete     | Check in for today with no request body                               |
| GET                | /habits/:id/history      | Completion dates, oldest first                                        |
| GET                | /habits/overview         | Today's habits, weekly counts and completion rate                     |
| GET                | /garden                  | Dashboard data, today’s check-ins and seven days of activity          |
| GET                | /garden/plants/:id       | Owned plant and goal                                                  |
| POST               | /garden/plants/:id/water | Check in for today with no request body. The server supplies the date |
| GET                | /tasks/today             | Today’s tasks                                                         |
| POST               | /tasks                   | goalId, title, scheduledDate, optional description                    |
| PATCH              | /tasks/:id               | Edit a pending task                                                   |
| POST               | /tasks/:id/complete      | Same daily credit limit as direct plant watering                      |
| GET, POST          | /goals/:id/milestones    | Optional API with title and targetValue in days                       |
| PATCH              | /milestones/:id          | Edit title or targetValue                                             |
| GET                | /analytics/overview      | Summary of goals, habits, journal and finance                         |
| GET                | /analytics/goals         | Totals, progress over time, check-ins and growth stages               |
| GET                | /analytics/habits        | Completion rate, streaks, daily, weekly and monthly activity          |
| GET                | /analytics/journal       | Entry frequency and mood counts                                       |
| GET                | /analytics/finance       | Cash flow, categories, budgets, savings and subscriptions             |

Analytics endpoints accept `period=week`, `month` (default), `year` or `custom` with `from` and `to`. They return `{range, data}`.

## Checks

```sh
node tests/growth.test.mjs
node tests/habits.test.mjs
node tests/analytics.test.mjs
npm run db:validate
npm run lint
npm run typecheck
npm run format:check
npm run build
```

Integration tests create accounts, exercise concurrent requests, cover goals and habits, and temporarily add a database check constraint to verify rollback. Use a dedicated disposable local database ending in `_test`. The test server and test process must use the same database. Run once to create it, then start the production build in this shell.

```sh
docker compose exec -T db createdb -U bloom bloom_test
export DATABASE_URL="$(node --env-file=.env -p 'const u=new URL(process.env.DATABASE_URL);u.pathname="/bloom_test";u.href')"
export AUTH_URL=http://127.0.0.1:3150
npx prisma migrate deploy
npm start -- --hostname 127.0.0.1 --port 3150
```

In another shell in the project root run

```sh
export DATABASE_URL="$(node --env-file=.env -p 'const u=new URL(process.env.DATABASE_URL);u.pathname="/bloom_test";u.href')"
AUTH_URL=http://127.0.0.1:3150 BLOOM_TEST=1 node tests/integration.test.mjs
AUTH_URL=http://127.0.0.1:3150 BLOOM_TEST=1 node tests/analytics.test.mjs
```

For production set AUTH_URL to the canonical HTTPS origin and supply AUTH_SECRET and DATABASE_URL at runtime. Run migrations before serving. For the optional Dockerfile, use a database address reachable from inside the app container.
