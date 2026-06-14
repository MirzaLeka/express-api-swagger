# Execution Plan: Migrate Character Storage to PostgreSQL

Based on `TEMPLATE.md` and the decisions in its Open Questions section. Steps are
ordered so the app keeps working at each checkpoint where practical.

## 0. Architecture / data-flow (target state)

How a request and its side effects flow through the system once this migration is
complete:

```mermaid
flowchart LR
    Client[Client] -->|HTTP request| Router[characters.router.js]

    Router -->|asyncHandler| Repo[characters.repository.js]
    Repo -->|Prisma Client| DB[(PostgreSQL\nCharacter table)]
    DB -->|row data\nincl. dateInserted/dateUpdated| Repo
    Repo --> Router

    Router -->|on create/update/delete| Publish[publishCharacterEvent]
    Publish -->|publishEvent| Exchange{{characters_events\ntopic exchange}}
    Exchange -->|characters.created/updated/deleted| Worker[characters.worker.js]
    Worker -->|console.log| Logs[(stdout / docker logs)]

    Router -->|HTTP response| Client

    Health[health.router.js] -->|checkDatabase| DB
    Health -->|checkRabbitMQ| Exchange
    Health -->|checkDataFile - legacy data.json| OldFile[(src/db/data.json\nunused, kept for seed)]

    ErrorMW[error.middleware.js] -.->|catches thrown/rejected errors| Router
```

Key points reflected in the diagram:
- `characters.router.js` now talks to Postgres via `characters.repository.js` +
  Prisma instead of reading/writing `data
<!-- @import "[TOC]" {cmd="toc" depthFrom=1 depthTo=6 orderedList=false} -->
.json`.
- The RabbitMQ publish/subscribe flow (`characters_events` exchange →
  `characters.worker.js`) is unchanged — it sits downstream of the repository call.
- `error.middleware.js` wraps router handlers via `asyncHandler` and catches any
  Prisma/repository errors centrally.
- `/api/health/ready` now checks the database connection in addition to the existing
  RabbitMQ and (legacy) data-file checks.
- `src/db/data.json` and `characters.repository-old.js` remain on disk, unused by the
  running app, kept only as the source for the one-time seed script and for
  reference/rollback.

## 1. Add PostgreSQL to docker-compose.yml

- New `postgres` service using `postgres:17-alpine`.
- Env vars: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (e.g. `characters`).
- Named volume (`postgres_data:/var/lib/postgresql/data`) so data survives
  `docker compose down`.
- Healthcheck via `pg_isready`.
- `api` service gets `DB_URL=postgresql://<user>:<pass>@postgres:5432/<db>` and
  `depends_on: postgres: condition: service_healthy`.
- Add `DB_URL=postgresql://...localhost:5432/...` to `.env` for running `npm start`
  outside Docker (assumes Postgres port 5432 is published).

## 2. Install Prisma + client

- `npm install prisma @prisma/client`
- Install `prisma` (the CLI) as a **regular dependency**, not a dev dependency —
  the Dockerfile uses `npm ci --omit=dev`, and `prisma generate` needs the CLI
  available at build time.
- Add `"postinstall": "prisma generate"` to `package.json` scripts, so the client is
  (re)generated automatically after `npm ci` / `npm install`.

## 3. Set up Prisma schema + client singleton

- `npx prisma init` → creates `prisma/schema.prisma`, sets `datasource db` to
  `env("DB_URL")`.
- Define the `Character` model:
  ```prisma
  model Character {
    id           Int      @id @default(autoincrement())
    name         String   @db.VarChar(50)
    profession   String   @db.VarChar(50)
    race         String   @db.VarChar(50)
    dateInserted DateTime @default(now())
    dateUpdated  DateTime @updatedAt
  }
  ```
- `npx prisma migrate dev --name init` to generate the migration and create the table
  (run against the dockerized Postgres, or a local one during development).
- Create `src/db/db.js` — exports a single cached `PrismaClient` instance (mirrors the
  cached-connection pattern already used in `src/config/rabbitmq.config.js`).

## 4. Wire `src/db/db.js` into `app.js`

- `app.js` doesn't need to call Prisma directly for normal requests (the repository
  does), but importing `src/db/db.js` at startup ensures the client is constructed
  early and any schema mismatch surfaces immediately in logs rather than on first
  request.
- No changes to middleware order — this is just an additional `require` near the top
  of `app.js`.

## 5. Extend `/api/health/ready`

- Add `checkDatabase()` to `src/api/health/health.service.js`: runs
  `prisma.$queryRaw\`SELECT 1\`` in a try/catch, returns `{ ok, error }` like the
  existing checks.
- `GET /api/health/ready` runs `checkDataFile`, `checkRabbitMQ`, and `checkDatabase` in
  parallel via `Promise.all`, adding `database: 'OK' | 'ERROR'` to the `checks` object.
- `GET /api/health/live` is unchanged.
- Update `health.swagger.js` to document the new `checks.database` field.

## 6. Rewrite `characters.repository.js` on Prisma

- Rename current `src/repository/characters.repository.js` →
  `src/repository/characters.repository-old.js`. Leave it as dead code (not imported
  anywhere) for reference/rollback.
- New `characters.repository.js` implements the same exported function signatures
  (`getAllCharacters`, `getCharacterById`, `getCharacterByIdSlowed`, `createCharacter`,
  `updateCharacter`, `deleteCharacter`) using `prisma.character.*` calls
  (`findMany`, `findUnique`, `create`, `update`, `delete`).
- `getCharacterByIdSlowed` keeps the existing artificial 60s delay
  (`setTimeout` from `node:timers/promises`) before querying.
- `createCharacter`/`updateCharacter` no longer need to manage `id` generation —
  Postgres handles it. `dateInserted`/`dateUpdated` are handled by Prisma defaults.
- Router/worker code (`characters.router.js`, `characters.worker.js`) needs **no
  changes** — they only depend on the repository's function signatures and the shape
  of the returned character object (which now has two extra date fields, which is
  fine for the `characters.*` events per decision #8).

## 7. Error-handling middleware

- New `src/middleware/error.middleware.js` exporting `asyncHandler` and
  `errorHandler` (snippet already shared and approved in `TEMPLATE.md`).
- Wrap all async route handlers in `characters.router.js`, `health.router.js`,
  `logs.router.js` with `asyncHandler`.
- Register `errorHandler` in `app.js` as the **last** `.use()` in the chain (after all
  routers) — Express identifies error-handling middleware by its 4-argument
  signature `(err, req, res, next)`.
- Repository/Prisma errors (e.g. connection refused, unique constraint violations)
  propagate to `errorHandler` and return a `500` with the existing
  `{ status, message }` shape, rather than crashing the request or needing per-route
  try/catch.

## 8. Seed script (data.json → Postgres)

- New `src/db/seed.js`:
  1. Read and parse `src/db/data.json` (via the existing read helper, or inline
     `fs.readFile`).
  2. `for` loop over `data.characters`, calling
     `prisma.character.create({ data: { id: char.id, name, profession, race } })`
     for each — preserves original IDs, `dateInserted`/`dateUpdated` default to "now".
  3. After the loop, run
     `` prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"Character"', 'id'), (SELECT MAX(id) FROM "Character"))` ``
     so the next auto-generated `id` continues after the highest seeded ID.
- Add `"db:seed": "node src/db/seed.js"` to `package.json` scripts. Run manually
  once after the first `prisma migrate deploy` against the Docker Postgres instance.

## Open items before starting implementation

- Confirm Postgres image/version preference (defaulting to `postgres:17-alpine`
  unless you'd rather pin an older major version).

OK.
- Confirm `characters` as the database name, or specify another.

OK.

