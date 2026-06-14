# Feature: Migrate Character Storage to PostgreSQL

## Problem / Motivation
Saving Characters to the database.

## Goals
Move the data from the db/data.json file into the actual database. We'll use PostgreSQL.
For this, we need to add PostgreSQL image into our Docker compose file.

## Non-goals
- Database schema migrations beyond the Character model
- Adding new Character fields

## API design
<irrelevant>

## Test cases
Include sample Postman requests for each endpoint on Character router. Add one case for the success and one for the error.
Put tests in the specs/real_db/TESTS.md directory.

## Diagrams
Create sequence diagram for each endpoint on Character router. Use Mermaid.js.
Put diagrams in the specs/real_db/DIAGRAMS.md directory.

## Data models
Character model:
```js
  class Character {
    id: number;
    name: string;
    profession: string;
    race: string;
    dateInserted: Date;
    dateUpdated: Date;
}
```
- Make sure to autoincrement "id" by one on each insert.
- Make sure to set appropriate constraints on the string fields (e.g., nvarchar(100))
- Columns "dateInserted" and "dateUpdated" will default to the current date and time upon inserting a record.
- After updating the record, "dateUpdated" will be set to the date of the update, while the "dateInserted" will remain unchanged.

## Events
<irrelevant>

## Implementation plan
1. Set up a PostgreSQL docker image in the docker-compose.yml file
2. Install the Prisma ORM and the Node.js driven for PGSQL
3. Set up the Prisma ORM in the src/db folder (db.js)
4. Wire up the src/db/db.js file in the app.js file
5. Extend the health check readyness route (src/health/) to also include checking out database connection as part of the readyness test
6. Updated characters.repository.js. Replace inserts and queries for data.json (FileSystem) with the database queries for Prisma ORM
7. Wrap database operations with the try-catch block

## Also
Suggest me an extension to preview PostgreSQL in VSCode.

## Open questions

1. **`nvarchar(100)` is T-SQL (SQL Server), not Postgres.** Postgres equivalent is
   `VARCHAR(100)`. Worth deciding actual lengths for `name`/`profession`/`race` — or
   just use `TEXT` and skip arbitrary length limits unless there's a real constraint.

   No. Let's use a constraint VARCHAR(50).

2. **`id` auto-increment**: current `data.json` approach
   (`data.characters.length + 1`) is racy and reused IDs after deletes would collide.
   With Postgres we'd use a `SERIAL`/`IDENTITY` column (Prisma: `@id @default(autoincrement())`).
   Should existing IDs from `data.json` be preserved on migration, or can they be
   reassigned?

   Let's preserve it if possible.

3. **Existing data migration**: do we need a one-time seed script that reads
   `src/db/data.json` and inserts those rows into Postgres (with `dateInserted`
   defaulted to "now" for all of them), or is starting with an empty table fine?

   Let's create a migration script that reads from data.json file and inserts data into the table.

4. **`src/db/data.json` and `src/repository/characters.repository.js`** — once Prisma
   is in, should the JSON file/repository be deleted outright, or kept temporarily as a
   fallback? (Recommendation: delete — keeping two storage paths in sync is its own
   source of bugs, and `CLAUDE.md` would need updating either way.)

   Let's keep if for fallback. Rename it to characters.repository-old.js and make those changes in the new characters.repository.js.

5. **Connection config**: suggest a `DATABASE_URL` env var (Prisma's convention),
   added to `.env` and `docker-compose.yml`, plus a named volume for the Postgres
   container so data survives `docker compose down`.

   Feel free to call it DB_URL.

6. **Prisma client generation in Docker**: `prisma generate` needs to run as part of
   the image build (or `npm install` via a postinstall hook) — worth calling out
   explicitly in the Dockerfile step of the implementation plan.

   OK.

7. **Step 7 ("wrap database operations in try-catch")** — where should errors surface?
   Currently the routers don't have a generic error-handling pattern; this might be a
   good moment to add a small Express error-handling middleware rather than scattering
   try-catch + ad-hoc 500 responses across each route.

   Can you generate me a snippet of what you have in mind?

8. **RabbitMQ events**: marked `<irrelevant>`, but worth confirming — should
   `characters.updated` events now include `dateUpdated`, since consumers
   (`characters.worker.js`) currently just log the whole character object?

   Let's keep it as it is.

## Follow-up notes on answers

1. **VARCHAR(50)** — fine, all current values (`"Son Goku"`, professions, races) are
   well under that. Going with `VARCHAR(50)` for `name`/`profession`/`race`.

2/3. **Preserving IDs via seed script** — doable, but needs one extra step: when you
   `INSERT` rows with explicit `id` values, Postgres's autoincrement sequence doesn't
   know about them and will start from 1 again, causing a collision on the next
   `createCharacter`. The seed script will need to run
   `SELECT setval('Character_id_seq', (SELECT MAX(id) FROM "Character"))` after
   inserting. I'll bake that into the seed script.

   can we just do this with the for loop? If not, let's start over and do t your recommended way.

   Yes — a `for` loop is exactly how the seed script inserts each row (one
   `prisma.character.create({ data: { id, name, ... } })` per character, preserving
   the `id` from `data.json`). The `setval` call is just one extra line *after* the
   loop finishes, to tell Postgres's sequence "the next auto-generated id should be
   higher than the highest one we just inserted manually." No need to start over —
   it's an addition to the loop-based approach, not an alternative to it.

4. **Keeping `characters.repository-old.js` as a fallback** — before I implement this,
   I want to confirm what "fallback" means here, since it changes the scope a lot:
   - **(a) Reference only** — rename the file so the old JSON-based code is preserved
     for comparison/rollback via git history, but it's not imported or called from
     anywhere. (Low effort, no runtime behavior change.)
   - **(b) Runtime fallback** — if Postgres is unreachable, the app falls back to
     reading/writing `data.json`. This is a much bigger feature: it means every write
     needs a dual-write or reconciliation story, and "which one is the source of
     truth?" becomes ambiguous. I'd recommend against this unless there's a specific
     reason (e.g. demo resilience).

   I'll proceed with **(a)** unless you tell me otherwise — rename the file, leave it
   unused, and `characters.repository.js` becomes the Prisma-backed implementation.

5. **`DB_URL`** — will set `datasource db { url = env("DB_URL") }` in `schema.prisma`
   and add `DB_URL=postgresql://...` to `.env` / `docker-compose.yml`.

   OK.

7. **Error-handling middleware** — here's the shape I'm thinking of:

   ```js
   // src/middleware/error.middleware.js

   // Wrap async route handlers so rejected promises reach the error middleware
   const asyncHandler = (fn) => (req, res, next) => {
     fn(req, res, next).catch(next);
   };

   // Centralized error handler — last middleware in app.js
   function errorHandler(err, req, res, next) {
     console.error(err);

     const status = err.status || 500;
     res.status(status).send({
       status,
       message: status === 500 ? 'Internal server error' : err.message
     });
   }

   module.exports = { asyncHandler, errorHandler };
   ```

   Usage in routers:

   ```js
   router.get('/:id', asyncHandler(async (req, res) => {
     const character = await charactersRepository.getCharacterById(charId);
     if (!character) {
       const err = new Error('Character not found!');
       err.status = 404;
       throw err;
     }
     res.send(character);
   }));
   ```

   This replaces scattered try/catch with one `asyncHandler` wrapper per route + one
   `errorHandler` registered at the end of the middleware chain in `app.js`. Prisma
   errors (e.g. connection failures) would just propagate to `errorHandler` as 500s.
   Happy to adjust the response shape to match the existing `{ status, message }`
   convention more closely if needed.

   OK. Don't forget to register the error-mddleware in the pipeline.

8. **Noted** — no event payload changes.

  OK.