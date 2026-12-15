# Twinkle API

Paths are relative to the Twinkle origin. Request and response bodies are JSON where specified. See the [Firebase setup](README.md#connect-firebase) for environment variables and provider configuration.

## Saved project API

All routes require a Firebase bearer token or API session cookie. Ownership comes from the verified identity. Mutations check the request origin. Responses use Cache-Control: no-store.

A brief contains title, script, shots (string array), why and captionLanguage (English or Hinglish). Optional fields are audience, experience, directions and reference. A reference contains id, title, source, HTTPS url, date, dateLabel and takeaway. JSON bodies are limited to 64 KiB.

Errors return an error string. Statuses include 400 for invalid input, 401 for invalid sessions, 403 for disallowed origins, 404 for inaccessible resources, 409 for conflicting keys or full folders, 412 for stale versions, 413 for oversized bodies, 415 for non-JSON bodies, 428 for missing If-Match and 502 for service failures. Each folder holds up to 100 projects.

### GET · Saved projects

#### `GET /api/projects`

List project summaries. Query fields are limit (1–50, default 20), cursor, folderId, status (draft or archived), sort (recent or title), and search (title prefix, requires sort=title). Returns 200 with projects and nextCursor. Reuse the same filters with the cursor.

#### `GET /api/projects/{projectId}`

Read the project and brief. Returns 200 with the project and ETag.

#### `GET /api/project-folders`

List folders ordered by display order. Returns 200 with folders.

### POST · Saved projects

#### `POST /api/projects`

Create a draft with title, optional brief and optional folderId. Supply a 16–128 character alphanumeric, underscore or hyphen Idempotency-Key. Returns 201 with the project and ETag. Matching retries return the existing project.

#### `POST /api/projects/{projectId}/duplicate`

Copy the current brief into a new draft. Supply an Idempotency-Key and no body. Returns 201 with the new project and ETag.

#### `POST /api/project-folders`

Create a folder with name and an Idempotency-Key. Returns 201 with the folder and project count.

### PATCH · Saved projects

#### `PATCH /api/projects/{projectId}`

Update one or more of title, brief, status or folderId. Null clears the brief or folder. Supply If-Match with the current ETag, such as "1". Returns 200 with the updated project and ETag.

#### `PATCH /api/project-folders/{folderId}`

Update name or integer order (0–10000). Returns 200 with the updated folder.

### DELETE · Saved projects

#### `DELETE /api/projects/{projectId}`

Delete the project and adjust its folder count. Returns 204, including for an already deleted project.

#### `DELETE /api/project-folders/{folderId}`

Delete the folder and unfile its projects. Returns 204, including for an already deleted folder.

## GET

### `GET /api/auth/me`

Returns the signed-in user's identity and profile. Send the session cookie from sign-in or `Authorization: Bearer <Firebase ID token>`. When supplied, the Authorization header takes precedence. The route derives the profile UID from Firebase and applies the Firestore owner rule. The request has no body.

`200 OK` returns `{ "user": { "uid": "...", "email": "creator@example.test" }, "profile": null }` before onboarding. A saved profile includes `name`, `niche`, `format` and `language`. It may also include `experience` and `audience`, each a string of up to 240 characters.

`401` means the session is missing, invalid or denied. `429` means Firebase throttled the request. `502` and `503` indicate a provider or configuration failure.

## POST

### `POST /api/auth/sign-in`

Signs in an existing Firebase account. Send a same-origin request with `Content-Type: application/json` and a body like `{ "email": "creator@example.test", "password": "example-password" }`. Users register through `/signup` and request a password reset through `/login`.

`200 OK` returns `{ "ok": true }` and sets an HTTP-only cookie scoped to `/api` with `SameSite=Strict`. The cookie requires HTTPS outside loopback development and expires within one hour. Cookie-based API clients sign in again after expiration. The web UI uses the Firebase Web SDK to refresh its ID token.

`400` means invalid input, `401` means invalid credentials, `403` means a disallowed origin, `413` means the declared body size exceeds the limit, `415` means the body is missing a JSON content type, and `429` means Firebase throttled the attempt. `502` and `503` indicate a provider or configuration failure.

### `POST /api/auth/sign-out`

Clears the API session cookie. Send a same-origin request with no body. `204 No Content` includes an expired cookie and is safe to repeat. `403` means the request came from a disallowed origin. The web UI also signs out of the Firebase Web SDK. Previously issued bearer tokens keep their usual Firebase lifetime.

All auth responses use `Cache-Control: no-store`. Auth error responses use `{ "error": "…" }`.

### `POST /api/quote`

Returns a legacy estimate in INR. This public endpoint takes a JSON body such as `{ "plan": "Single", "items": ["ideas"] }`. Plans are `Single`, `Weekly` and `Daily`. Supply at least one distinct item ID from `ideas`, `guide`, `cut`, `captions`, `motion` and `sound`.

`200 OK` returns `{ "amount": 49, "currency": "INR", "uses": 1 }` for the example. `400` returns an error message for an invalid selection. `413` means the declared body size exceeds the limit. `415` means the body is missing a JSON content type.

## PATCH

### `PATCH /api/auth/me`

Updates the signed-in user's existing creator profile. Send a same-origin request with `Content-Type: application/json` and the session cookie or a Firebase bearer token. The header takes precedence. The profile owner is determined by the authenticated Firebase UID.

Send at least one of `name`, `niche`, `format`, `language`, `experience` or `audience`. A patch like `{ "audience": "New gym members" }` changes only the supplied field. Use an empty string to clear `experience` or `audience`. The API validates the same field limits and choices as onboarding.

`200 OK` returns the same `{ user, profile }` shape as GET, with the updated profile. `400` means invalid fields or an empty patch, `401` means the session is missing or denied, `403` means a disallowed origin, and `404` means the user needs to finish onboarding. `413` means the declared body size exceeds the limit and `415` means a JSON content type is required. `429` indicates throttling, and `502` or `503` indicate a provider or configuration failure.

## PUT

No endpoints currently use `PUT`. Use it to replace a resource.

## DELETE

No endpoints currently use `DELETE`.
