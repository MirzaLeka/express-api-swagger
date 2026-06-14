# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install` — install dependencies
- `npm start` — run the API (`node src/app.js`), default port 3000 (from `.env` / `PORT`)
- `docker compose up -d --build` — run the full stack (API + RabbitMQ with management UI on 15672)
- `docker compose logs -f api` — tail API logs (includes RabbitMQ worker event logs)

No test suite or lint config currently exists in this project.

## Architecture

This is a small Express 5 API with a JSON-file data store and RabbitMQ-based eventing.

### Module layout

- `src/app.js` — entry point. Builds the Express app, wires middleware/routers in order,
  and starts the RabbitMQ worker once the HTTP server is listening.
- `src/api/<feature>/` — each feature (`characters`, `health`, `logs`) has its own
  directory containing:
  - `<feature>.router.js` — route handlers
  - `<feature>.swagger.js` — JSDoc `@openapi` annotations, `require`'d by the router
    purely for its side effect of registering docs with `swagger-jsdoc`
  - `<feature>.service.js` — business logic extracted out of the router (see `health`)
  - `<feature>.worker.js` — RabbitMQ consumer (see `characters`)
- `src/repository/` — data access layer. `characters.repository.js` reads/writes
  `src/db/data.json` directly (no database).
- `src/middleware/auth.middleware.js` — simple `x-auth-token` header check, applied to
  mutating character routes.
- `src/config/` — config modules for helmet, morgan/rotating-file-stream logging,
  swagger-jsdoc, and RabbitMQ.

### RabbitMQ event flow

`src/config/rabbitmq.config.js` owns a single cached `amqplib` connection/channel and a
topic exchange named `characters_events`. Two helpers build on it:

- `publishEvent(routingKey, payload)` — publishes JSON messages.
- `subscribeToEvents(pattern, onMessage)` — creates an exclusive queue bound to the
  exchange and consumes messages.

`characters.router.js` publishes `characters.created` / `characters.updated` /
`characters.deleted` after each successful mutation, via a `publishCharacterEvent`
wrapper that swallows publish errors (a RabbitMQ outage must not break API responses).

`characters.worker.js` (`startCharactersWorker`) subscribes to `characters.*` and logs
each event; it's started from `app.js` after the server starts listening.

### Health checks

`src/api/health/health.service.js` exposes two independent checks:
- `checkDataFile()` — validates `src/db/data.json` exists and has a `characters` array.
- `checkRabbitMQ()` — validates a channel can be obtained via `rabbitmq.config.js`.

`GET /api/health/live` uses only `checkDataFile`. `GET /api/health/ready` runs both
checks in parallel and returns 503 if either fails, with a `checks: { dataFile, rabbitmq }`
breakdown.

### Logging

`src/config/logger.config.js` configures morgan with a custom detailed format, writing
to rotating log files in `src/logs/` (daily rotation or 10MB, whichever first). The
active file is always `src/logs/access.log`. `GET /api/logs/today` (in
`logs.router.js`) reads and regex-parses that file into structured JSON.

### Middleware ordering in app.js

Order matters: `httpLogger` → `express.json()` → Swagger UI mount → `helmet` → feature
routers. Helmet is intentionally applied *after* the `/swagger` mount so its CSP doesn't
break the Swagger UI assets.

## Docker

- `Dockerfile` builds the API on `node:22-alpine`, running `node src/app.js`.
- `docker-compose.yml` runs the API alongside `rabbitmq:4-management-alpine`. The API
  waits for RabbitMQ's healthcheck and connects via `RABBITMQ_URL=amqp://rabbitmq:5672`.
  `src/db` is bind-mounted so character data persists/edits are visible on the host.
