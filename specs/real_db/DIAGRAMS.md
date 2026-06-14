# Sequence Diagrams: Characters Router (Post-Migration)

These reflect the **target architecture** after the PostgreSQL migration (see
`EXECUTION.md`): `characters.router.js` → `characters.repository.js` (Prisma) →
Postgres, with `characters_events` published to RabbitMQ on mutations, and
`error.middleware.js` catching unexpected failures.

> Note: `GET /api/characters/test/not-allowed` and
> `PUT /api/characters/update/:id/broken` are dev/test-only routes unrelated to data
> storage — not included below.

## GET /api/characters

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL

    Client->>Router: GET /api/characters
    Router->>Repo: getAllCharacters()
    Repo->>DB: SELECT * FROM "Character"
    alt query succeeds
        DB-->>Repo: rows
        Repo-->>Router: Character[]
        Router-->>Client: 200 OK + Character[]
    else DB error
        DB-->>Repo: error
        Repo-->>Router: throws
        Router-->>Client: 500 { status, message } (via error.middleware)
    end
```

## GET /api/characters/:id

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL

    Client->>Router: GET /api/characters/:id

    alt id is invalid (NaN or < 1)
        Router-->>Client: 400 { status: 400, message: "Invalid id provided!" }
    else id is valid
        Router->>Repo: getCharacterById(id)
        Repo->>DB: SELECT * FROM "Character" WHERE id = $1
        DB-->>Repo: row | null
        alt found
            Repo-->>Router: Character
            Router-->>Client: 200 OK + Character
        else not found
            Repo-->>Router: null
            Router-->>Client: 404 { status: 404, message: "Character not found!" }
        end
    end
```

## GET /api/characters/:id/slow

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL

    Client->>Router: GET /api/characters/:id/slow

    alt id is invalid (NaN or < 1)
        Router-->>Client: 400 { status: 400, message: "Invalid id provided!" }
    else id is valid
        Router->>Repo: getCharacterByIdSlowed(id)
        Note over Repo: await setTimeout(60_000)
        Repo->>DB: SELECT * FROM "Character" WHERE id = $1
        DB-->>Repo: row | null
        Router->>Client: set header X-Response-Duration: 60 000ms
        alt found
            Repo-->>Router: Character
            Router-->>Client: 200 OK + Character
        else not found
            Repo-->>Router: null
            Router-->>Client: 404 { status: 404, message: "Character not found!" }
        end
    end
```

## POST /api/characters/new

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Auth as auth.middleware.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL
    participant RMQ as characters_events exchange
    participant Worker as characters.worker.js

    Client->>Router: POST /api/characters/new (x-auth-token, body)
    Router->>Auth: check x-auth-token header

    alt header missing
        Auth-->>Client: 401 { status: 401, message: "Unauthorized!" }
    else header present
        Auth-->>Router: next()
        alt body missing
            Router-->>Client: 400 { status: 400, message: "Invalid create request!" }
        else body present
            Router->>Repo: createCharacter({ name, profession, race })
            Repo->>DB: INSERT INTO "Character" (...) VALUES (...)
            DB-->>Repo: new row (id, dateInserted, dateUpdated auto-set)
            Repo-->>Router: Character
            Router->>RMQ: publish "characters.created" (Character)
            RMQ->>Worker: characters.created event
            Worker->>Worker: console.log(routingKey, character)
            Router-->>Client: 201 Created + Character
        end
    end
```

## PUT /api/characters/update/:id

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Auth as auth.middleware.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL
    participant RMQ as characters_events exchange
    participant Worker as characters.worker.js

    Client->>Router: PUT /api/characters/update/:id (x-auth-token, body)
    Router->>Auth: check x-auth-token header

    alt header missing
        Auth-->>Client: 401 { status: 401, message: "Unauthorized!" }
    else header present
        Auth-->>Router: next()
        alt id invalid or body missing
            Router-->>Client: 400 { status: 400, message: "Invalid id/update request!" }
        else valid
            Router->>Repo: updateCharacter(id, { name, profession, race })
            Repo->>DB: UPDATE "Character" SET ... WHERE id = $1
            alt row exists
                DB-->>Repo: updated row (dateUpdated refreshed)
                Repo-->>Router: Character
                Router->>RMQ: publish "characters.updated" (Character)
                RMQ->>Worker: characters.updated event
                Worker->>Worker: console.log(routingKey, character)
                Router-->>Client: 200 OK + Character
            else row not found
                DB-->>Repo: null
                Repo-->>Router: null
                Router-->>Client: 404 { status: 404, message: "Character not found!" }
            end
        end
    end
```

## DELETE /api/characters/delete/:id

```mermaid
sequenceDiagram
    actor Client
    participant Router as characters.router.js
    participant Auth as auth.middleware.js
    participant Repo as characters.repository.js
    participant DB as PostgreSQL
    participant RMQ as characters_events exchange
    participant Worker as characters.worker.js

    Client->>Router: DELETE /api/characters/delete/:id (x-auth-token)
    Router->>Auth: check x-auth-token header

    alt header missing
        Auth-->>Client: 401 { status: 401, message: "Unauthorized!" }
    else header present
        Auth-->>Router: next()
        alt id invalid
            Router-->>Client: 400 { status: 400, message: "Invalid id provided!" }
        else id valid
            Router->>Repo: deleteCharacter(id)
            Repo->>DB: DELETE FROM "Character" WHERE id = $1 RETURNING *
            alt row existed
                DB-->>Repo: deleted row
                Repo-->>Router: Character
                Router->>RMQ: publish "characters.deleted" (Character)
                RMQ->>Worker: characters.deleted event
                Worker->>Worker: console.log(routingKey, character)
                Router-->>Client: 200 { status: 200, message: "Character deleted successfully!" }
            else row not found
                DB-->>Repo: null
                Repo-->>Router: false
                Router-->>Client: 404 { status: 404, message: "Character not found!" }
            end
        end
    end
```
