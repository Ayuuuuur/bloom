# bloom

Bloom is a personal life management app where goals grow into plants as milestones are completed. Open [the garden](http://localhost:3000/garden) or [the dashboard](http://localhost:3000/dashboard) to explore the interactive frontend. The original welcome page remains at `/`.

## Garden demo

Run `npm ci` on a fresh checkout, then `npm run dev`. The garden runs without Docker or a database. The weather and Nada profile are illustrative. Journal and Finance are reserved for later tickets.

Select a plant to inspect its milestones and complete its daily task. You can also check a task under Today’s Progress. Practice coding moves the daisy from 45% to 50%, and reviewing Italian words moves the tulip from 20% to 25%. The first two demo tasks start completed.

Each completed task adds five points once per local day, capped at 100%. Stages begin at 0%, 25%, 50% and 85%. Milestones represent demo progress in quarters. Weekly Growth shows daily task counts over the last seven days. Missed days leave progress intact.

Demo data lives in `src/modules/garden/demo.ts` and persists in browser storage under `bloom.garden.v1`. Open a private window for a fresh demo. Run `node tests/growth.test.mjs` with Node 24 to check growth rules.

[Desktop](docs/screenshots/desktop.png) · [Tablet](docs/screenshots/tablet.png) · [Phone](docs/screenshots/mobile.png) · [Watering](docs/screenshots/watering.png)

## Local setup

Use Node.js 24, npm, and Docker with Compose v2. From the project root, run

```sh
npm ci
cp -n .env.example .env
```

If you created a new environment file, replace both occurrences of `replace_me` with the same random hex password before starting PostgreSQL. Keep an existing configured file. Never commit .env or expose DATABASE_URL through a public variable.

```sh
docker compose up -d --wait db
npm run db:generate
npm run dev
```

Open [Bloom](http://localhost:3000). The welcome page also works without Docker. PostgreSQL 17 listens on localhost port 5432. Run `docker compose ps` to check health and `docker compose down` to stop it. The named volume retains data and the original password across restarts.

## Architecture

A modular monolith keeps one Next.js App Router deployment and one PostgreSQL database. Feature modules own business rules so pages and API handlers can share them without network calls.

- `src/app` holds pages, layouts, global Tailwind tokens, and API handlers. The (auth) and (dashboard) groups organize future routes without affecting URLs.
- `src/components` holds shared UI, layouts, dashboard and garden components.
- `src/modules` separates auth, goals, garden, habits, journal, finance and analytics. Keep database operations in server-only code within each module.
- `src/lib` holds the shared Prisma client and placeholders for authentication and utilities.
- `src/validations` and `src/types` hold shared Zod schemas and TypeScript types. React Hook Form and Motion are installed for future forms and animations.
- `prisma` holds the schema and migrations. Prisma generates its client under src/generated. After introducing the first models, run `npx prisma migrate dev --name init` and regenerate the client.
- `public` holds images and icons. `tests` is reserved for automated tests.

Use strict TypeScript, kebab-case file names, PascalCase components and types, and camelCase functions and variables. Imports starting with `@/` resolve to src.

## Checks and production

```sh
npm run db:validate
npm run lint
npm run typecheck
npm run format:check
npm run build
npm start
```

Use `npm run format` to apply Prettier. To package the app separately, run `docker build -t bloom .` and `docker run --rm -p 127.0.0.1:3000:3000 bloom`. Compose runs only PostgreSQL.
