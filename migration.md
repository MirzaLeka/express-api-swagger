# Migrating to TypeScript

## TL;DR

This is a small, well-organized project (15 source files, no framework magic, no
decorators/DI). A full migration is **low-to-medium effort — roughly 1-2 focused days**,
and can be done incrementally without breaking the app at any point. Nothing in the
current codebase is hostile to TypeScript.

## Why it's relatively easy here

- Plain CommonJS `require`/`module.exports` throughout — converts cleanly to ES module
  `import`/`export` syntax with `esModuleInterop`.
- No dynamic `require()` calls, no metaprogramming, no `eval`.
- Express 5 + well-known middleware (helmet, morgan, swagger) all ship official
  `@types/*` packages.
- The "domain model" is tiny: a `Character` shape (`id`, `name`, `profession`, `race`)
  used in the repository, router, and RabbitMQ events. One shared interface covers most
  of the type surface.
- `amqplib` v2 ships its own TypeScript types (no `@types/amqplib` needed).

## Things that need a bit of care

- **`src/db/data.json`** is read/written as untyped JSON — needs a `Character[]`
  type asserted at the repository boundary.
- **`logs.router.js`**'s `parseLogLine` regex returns a loosely-typed object — worth
  defining an `AccessLogEntry` interface.
- **Express 5 + `swagger-jsdoc`/`swagger-ui-express`** types occasionally lag behind
  runtime versions slightly; may need a few `as` casts or `@ts-expect-error` in
  `app.js`/`swagger.config.js`.
- **`rotating-file-stream`** has community types (`@types/rotating-file-stream`) but
  they may be incomplete — worst case, write a small local `.d.ts` shim.
- Route handler return types in Express 5 (`res.send` vs implicit `undefined`) can
  trigger noisy `TS7030` warnings — recommend `noImplicitReturns: false` initially.

## Recommended approach: incremental, not big-bang

TypeScript can compile `.js` files too (`allowJs`), so we don't need to convert
everything in one PR. Suggested order:

### Phase 0 — Tooling setup (no code changes)
1. Add dev dependencies:
   ```
   npm i -D typescript ts-node-dev @types/node @types/express @types/morgan
            @types/swagger-jsdoc @types/swagger-ui-express @tsconfig/node22
   ```
2. Add `tsconfig.json`:
   - `target: ES2022`, `module: commonjs` (matches Node's default, avoids ESM friction)
   - `allowJs: true`, `checkJs: false` (so existing `.js` files keep working untouched)
   - `outDir: dist`, `rootDir: src`
   - `strict: true` but `noImplicitReturns: false` initially
3. Update `package.json` scripts:
   - `"build": "tsc"`
   - `"start": "node dist/app.js"`
   - `"dev": "ts-node-dev src/app.js"` (or `.ts` once renamed)
4. Update `Dockerfile` to run `npm run build` and execute from `dist/`.

At this point the project still runs exactly as before — TS is just watching.

### Phase 1 — Shared types & leaf modules (low risk)
Convert files with no/few dependencies first, renaming `.js` → `.ts`:
- `src/config/*.config.js` (helmet, swagger, rabbitmq, logger configs)
- `src/middleware/auth.middleware.js`
- Create `src/types/character.ts` with the shared `Character` interface, and
  `src/types/rabbitmq-events.ts` for the `characters.created/updated/deleted` payloads.

### Phase 2 — Repository & worker
- `src/repository/characters.repository.js` → type `readCharacters`/`writeCharacters`
  against `{ characters: Character[] }`.
- `src/api/characters/characters.worker.js` → type the `subscribeToEvents` callback.

### Phase 3 — Routers
- `health.router.js` + `health.service.js` (already split — easy, small surface)
- `logs.router.js` (define `AccessLogEntry`)
- `characters.router.js` (largest file, but mostly typing `req`/`res` and reusing
  `Character`)

### Phase 4 — Entry point & swagger doc comments
- `app.js` → `app.ts`
- Leave `*.swagger.js` files as `.js` (JSDoc-only, `allowJs` covers them) — converting
  them buys nothing.

### Phase 5 — Cleanup
- Flip `checkJs: true` and remove `allowJs` once everything is `.ts`.
- Tighten `noImplicitReturns`, `noUnusedLocals`, etc.
- Remove the now-unused `dist/` from `.gitignore` checks if not already present.

## Estimated effort

| Phase | Effort |
|---|---|
| 0 — Tooling | 1-2 hrs |
| 1 — Configs & middleware | 1-2 hrs |
| 2 — Repository & worker | 1-2 hrs |
| 3 — Routers | 2-4 hrs |
| 4 — Entry point | 30 min |
| 5 — Cleanup/strictness | 1-2 hrs |

**Total: ~1-2 days**, and the app stays runnable/deployable after every phase.

## Recommendation

Worth doing if the project will keep growing (more routers, more RabbitMQ event types,
more shared models) — the `Character` and RabbitMQ event types alone will catch real
bugs at the router/repository/worker boundaries. If this stays a small demo project,
the ROI is lower and JSDoc + `// @ts-check` on a few files might be a cheaper middle
ground.
