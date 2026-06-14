# Test Cases: Characters Router (Postman-style)

Base URL assumed: `http://localhost:3000`

`x-auth-token` only needs to be **present** (any non-empty value) — see
`src/middleware/auth.middleware.js`. Examples use `dev-token`.

> Note: `GET /api/characters/test/not-allowed` and
> `PUT /api/characters/update/:id/broken` are dev/test-only routes unrelated to data
> storage — not included below.

---

## GET /api/characters

### Success
**Request**
```
GET /api/characters
```

**Response — 200 OK**
```json
[
  {
    "id": 1,
    "name": "Son Goku",
    "profession": "Martial Artist",
    "race": "Saiyan",
    "dateInserted": "2026-06-14T08:00:00.000Z",
    "dateUpdated": "2026-06-14T08:00:00.000Z"
  }
]
```

### Error
**Request** — Postgres unreachable
```
GET /api/characters
```

**Response — 500 Internal Server Error** (via `error.middleware.js`)
```json
{
  "status": 500,
  "message": "Internal server error"
}
```

---

## GET /api/characters/:id

### Success
**Request**
```
GET /api/characters/1
```

**Response — 200 OK**
```json
{
  "id": 1,
  "name": "Son Goku",
  "profession": "Martial Artist",
  "race": "Saiyan",
  "dateInserted": "2026-06-14T08:00:00.000Z",
  "dateUpdated": "2026-06-14T08:00:00.000Z"
}
```

### Error
**Request** — non-existent id
```
GET /api/characters/9999
```

**Response — 404 Not Found**
```json
{
  "status": 404,
  "message": "Character not found!"
}
```

---

## GET /api/characters/:id/slow

### Success
**Request**
```
GET /api/characters/1/slow
```

**Response — 200 OK** (after ~60s, header `X-Response-Duration: 60 000ms`)
```json
{
  "id": 1,
  "name": "Son Goku",
  "profession": "Martial Artist",
  "race": "Saiyan",
  "dateInserted": "2026-06-14T08:00:00.000Z",
  "dateUpdated": "2026-06-14T08:00:00.000Z"
}
```

### Error
**Request** — invalid id
```
GET /api/characters/0/slow
```

**Response — 400 Bad Request**
```json
{
  "status": 400,
  "message": "Invalid id provided!"
}
```

---

## POST /api/characters/new

### Success
**Request**
```
POST /api/characters/new
Headers:
  x-auth-token: dev-token
  Content-Type: application/json

Body:
{
  "name": "Vegeta",
  "profession": "Martial Artist",
  "race": "Saiyan"
}
```

**Response — 201 Created**
```json
{
  "id": 13,
  "name": "Vegeta",
  "profession": "Martial Artist",
  "race": "Saiyan",
  "dateInserted": "2026-06-14T10:00:00.000Z",
  "dateUpdated": "2026-06-14T10:00:00.000Z"
}
```

### Error
**Request** — missing `x-auth-token` header
```
POST /api/characters/new
Headers:
  Content-Type: application/json

Body:
{
  "name": "Vegeta",
  "profession": "Martial Artist",
  "race": "Saiyan"
}
```

**Response — 401 Unauthorized**
```json
{
  "status": 401,
  "message": "Unauthorized!"
}
```

---

## PUT /api/characters/update/:id

### Success
**Request**
```
PUT /api/characters/update/1
Headers:
  x-auth-token: dev-token
  Content-Type: application/json

Body:
{
  "name": "Son Goku",
  "profession": "Martial Artist / Farmer",
  "race": "Saiyan"
}
```

**Response — 200 OK**
```json
{
  "id": 1,
  "name": "Son Goku",
  "profession": "Martial Artist / Farmer",
  "race": "Saiyan",
  "dateInserted": "2026-06-14T08:00:00.000Z",
  "dateUpdated": "2026-06-14T10:05:00.000Z"
}
```

### Error
**Request** — non-existent id
```
PUT /api/characters/update/9999
Headers:
  x-auth-token: dev-token
  Content-Type: application/json

Body:
{
  "name": "Nobody",
  "profession": "Nobody",
  "race": "Nobody"
}
```

**Response — 404 Not Found**
```json
{
  "status": 404,
  "message": "Character not found!"
}
```

---

## DELETE /api/characters/delete/:id

### Success
**Request**
```
DELETE /api/characters/delete/13
Headers:
  x-auth-token: dev-token
```

**Response — 200 OK**
```json
{
  "status": 200,
  "message": "Character deleted successfully!"
}
```

### Error
**Request** — missing `x-auth-token` header
```
DELETE /api/characters/delete/1
```

**Response — 401 Unauthorized**
```json
{
  "status": 401,
  "message": "Unauthorized!"
}
```
