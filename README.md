# bloom

Bloom is a personal life management app where goals grow into plants as milestones are completed. Ticket 01 provides a static welcome page and the project foundation. Feature routes, Auth.js, and database models are reserved for later tickets.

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
