# Bloom

Bloom is a personal garden for your goals. Each goal grows one plant. The dashboard and garden use the signed-in account’s PostgreSQL records. The illustrated weather and avatar remain decorative. Journal and Finance are reserved for later tickets.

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

1. Choose **Plant a goal**. Enter Read 12 books, current 5, target 12, unit books.
2. Add a milestone at 6. Add a daily task for today called Finish a book, with credit 1.
3. Click the task in the plant panel or check it under Today’s Progress. Watch the plant advance from 41% to 50%. Refresh and verify the milestone and the weekly chart.
4. A reading habit can instead have credit 0. This waters the plant while leaving the book count unchanged. Edit the goal to record a finished book manually.

Tasks represent individual scheduled dates. Create a new occurrence for another day. Only today’s tasks on active goals can be completed. Schedule changes are available through the API. Missed days never reduce growth. Archiving removes a goal from the garden and retains its history.

## Architecture

One Next.js App Router application shares a server-only Prisma client. PostgreSQL 17 listens locally on port 5432. Compose runs only the database. Use `docker compose down` to stop it without deleting its volume.

- `src/lib/auth.ts` configures Auth.js credentials with seven-day JWT sessions. Registration stores salted scrypt hashes. Protected pages and each private route resolve the session owner on the server.
- `src/app/api` handles HTTP, using Zod schemas from `src/validations`. JSON responses use `{data}` or `{error}`. Dates use YYYY-MM-DD. Prisma decimal amounts serialize as strings on resource endpoints. The garden view converts amounts to numbers.
- `src/modules/goals` owns goal CRUD, plant allocation and milestones. A unique plant foreign key plus nested creation gives each goal one plant. Four positions repeat across garden pages. Milestones reflect current units against their thresholds.
- `src/modules/garden` owns the dashboard view and watering. A serializable transaction updates the task, records one unique completion, applies the configured units up to the target, recalculates milestones and plant growth, then records one unique event per completion. Both watering routes call the same service. Duplicate requests return a conflict. The browser animates only after success.
- Growth uses floor(current / target × 100) with up to three decimal places for units. Seed, Sprout, Growing and Blooming begin at 0%, 25%, 50% and 85%. A goal finishes at 100%.
- `src/components` and `public/images` preserve the Ticket 02 design. Historical [desktop](docs/screenshots/desktop.png) and [phone](docs/screenshots/mobile.png) screenshots show demo data.

## API

All paths are under `/api`. Send JSON for mutations that take fields. Auth.js handles credentials login, CSRF, session cookies and sign-out via `/auth/[...nextauth]`. Only registration and Auth.js public flows are available without a session.

| Method             | Path                     | Purpose                                                                                                            |
| ------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| POST               | /auth/register           | name, email, password, optional timezone (default UTC)                                                             |
| GET                | /auth/me                 | Current public profile                                                                                             |
| GET, POST          | /goals                   | List or create with title, targetValue, unit and optional currentValue, category, description, deadline, plantType |
| GET, PATCH, DELETE | /goals/:id               | View, update or archive                                                                                            |
| GET                | /garden                  | Dashboard data, today’s tasks and seven days of activity                                                           |
| GET                | /garden/plants/:id       | Owned plant and goal                                                                                               |
| POST               | /garden/plants/:id/water | Complete the supplied taskId for this plant                                                                        |
| GET                | /tasks/today             | Today’s tasks                                                                                                      |
| POST               | /tasks                   | goalId, title, scheduledDate, optional description and progressValue (default 0)                                   |
| PATCH              | /tasks/:id               | Edit a pending task                                                                                                |
| POST               | /tasks/:id/complete      | Complete and water, no body needed                                                                                 |
| GET, POST          | /goals/:id/milestones    | List or create with title and targetValue                                                                          |
| PATCH              | /milestones/:id          | Edit title or targetValue                                                                                          |

## Checks

```sh
node tests/growth.test.mjs
npm run db:validate
npm run lint
npm run typecheck
npm run format:check
npm run build
```

Integration tests create two accounts, exercise concurrent requests and temporarily add a database check constraint to verify rollback. Use a dedicated disposable local database ending in `_test`. The test server and test process must use the same database. Run once to create it, then start the production build in this shell.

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
```

For production set AUTH_URL to the canonical HTTPS origin and supply AUTH_SECRET and DATABASE_URL at runtime. Run migrations before serving. For the optional Dockerfile, use a database address reachable from inside the app container.
