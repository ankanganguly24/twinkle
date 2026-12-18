# Twinkle API

Paths are relative to the Twinkle origin. Request and response bodies are JSON where specified. See the [Firebase setup](README.md#connect-firebase) for environment variables and provider configuration.

## Saved project API

All routes require a Firebase bearer token or API session cookie. Ownership comes from the verified identity. Mutations check the request origin. Responses use Cache-Control: no-store.

A brief contains title, script, shots (string array), why and captionLanguage (English or Hinglish). Optional fields are audience, experience, directions and reference. A reference contains id, title, source, HTTPS url, date, dateLabel and takeaway. JSON bodies are limited to 64 KiB.

Errors return an error string. Statuses include 400 for invalid input, 401 for invalid sessions, 403 for disallowed origins, 404 for inaccessible resources, 409 for conflicting keys or full folders, 412 for stale versions, 413 for oversized bodies, 415 for non-JSON bodies, 428 for missing If-Match and 502 for service failures. Each folder holds up to 100 projects.

### GET · Saved projects

#### `GET /api/projects`

List project summaries. Query fields are limit (1–50, default 20), cursor, folderId, status (draft or archived), sort (recent or title), and search (title prefix, requires sort=title). Returns 200 with projects and nextCursor. Each summary includes hasBrief, a boolean indicating whether a brief is saved, and mediaCount, the number of registered project files. Reuse the same filters with the cursor.

#### `GET /api/projects/{projectId}`

Read the project and brief. Returns 200 with the project and ETag.

#### `GET /api/project-folders`

List folders ordered by display order. Returns 200 with folders.

### POST · Saved projects

### `POST /api/account/check-ins`

Records one check-in per calendar day for the authenticated account and returns `{ currentStreak, bestStreak, lastCheckIn, checkInDates, timeZone }`. Requires a Firebase bearer token or session, same origin, and JSON with `timeZone` (for example, `"Asia/Kolkata"`). The server determines the date and keeps the account’s first time zone across devices. Repeated or concurrent calls on the same day return the same count. The response includes up to 90 recent dates. Browser-only history is excluded because it has no account owner. Returns `400` for invalid input, `401` for missing authentication, `403` for a foreign origin, `413` for an oversized body, `415` for a non-JSON body, and `502` or `503` if the service is unavailable.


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

## Private media and jobs

All endpoints require Firebase authentication and project ownership except the scoped mobile claim, signed UploadThing callbacks and the secret-protected maintenance endpoint. Responses use no-store. Uploads require configured UploadThing storage. Public uploads require explicit consent for each file. Anyone with a public file link can access it. Files are limited to 256 MiB and 180 seconds after inspection. Originals expire seven days after registration. Reserved uploads expire after one hour.

Supported types are video/mp4, video/quicktime, video/webm, audio/mpeg, audio/wav, image/png, image/jpeg and image/gif. Upload requests require an Idempotency-Key. Access URLs last at most five minutes and never exceed media expiry. Storage is limited to 1 GiB per user and 30 reservations per hour.

Errors return an error string. Statuses include 400 for invalid input, 401 for invalid identity or grant, 403 for disallowed origin or source host, 404 for inaccessible resources, 409 for conflicting state, 410 for expired media, 413 for oversized bodies, 415 for non-JSON bodies, 429 for quota limits, 502 for service failures and 503 for missing storage configuration.

### GET · Private media

#### `GET /api/projects/{projectId}/assets`

List owned media summaries. Optional cursor is the last returned ID. Returns 200 with assets and nextCursor.

#### `GET /api/projects/{projectId}/uploads/{uploadId}`

Read the owned reservation or upload status. Returns 200 with media metadata, or 410 after expiry.

#### `GET /api/projects/{projectId}/assets/{assetId}/playback`

Return a short-lived signed URL for a ready owned asset, with URL and media expiry timestamps. Returns 200.

#### `GET /api/projects/{projectId}/jobs/{jobId}`

Read an owned job. Returns 200 with state, progress, assetId and sanitized errorCode.

#### `GET /api/projects/{projectId}/mobile-upload-sessions/{sessionId}`

Read the owner's pairing state, expiry and upload ID. The state is `waiting`, `claimed`, `processing`, `completed`, `failed`, `expired` or `canceled`. The clip is available to the editor when the state reaches `completed`.

#### `GET /api/capabilities`

Return available upload and processing capabilities and limits for the signed-in user. `hostedTranscription` indicates that speech recognition sends the extracted audio to the configured speech recognition service and requires explicit consent.

#### `GET /api/usage`

Return the signed-in user's reserved and stored bytes and storage limit.

#### `GET /api/uploadthing`

UploadThing SDK handler. The privateMedia and publicMedia routes validate a matching reservation with Firebase identity or a scoped mobile grant. Public reservations require explicit consent. Provider callbacks register the file and queue inspection.

### POST · Private media

#### `POST /api/uploadthing`

Use the UploadThing client protocol with the reserved endpoint, file metadata and input containing projectId and uploadId. Requires the owner session or scoped mobile grant and a matching reservation. Public uploads require separate consent. Returns 200 with upload instructions or a provider callback acknowledgement. Invalid requests, unauthorized grants and mismatched reservations return 4xx. Provider errors return 5xx.

#### `POST /api/projects/{projectId}/uploads`

Reserve a private file with size in bytes, type, purpose (source, audio or image), and name. For a public file, send `{ "publicConsent": true, "file": { "size": 1024, "type": "video/mp4", "purpose": "source", "name": "clip.mp4" } }`. Supply Idempotency-Key. Returns 201 with upload and endpoint. Pass projectId and uploadId to the returned UploadThing route. Public and private reservations cannot be interchanged. Public uploads return 503 unless configured.

#### `POST /api/projects/{projectId}/uploads/{uploadId}/complete`

For the project owner, confirm a verified callback has registered the upload. Returns 200 with media metadata or 409 while awaiting the callback. No body. If FFPROBE_PATH is configured and inspection is pending, the response also schedules the existing inspection job. The maintenance worker can resume interrupted jobs.

#### `POST /api/projects/{projectId}/imports`

Import a rights-confirmed file from an exact HTTPS host in MEDIA_IMPORT_HOSTS. Supply url, rightsConfirmed true, file (the upload fields), and Idempotency-Key. Maximum 32 MiB. Returns 202 with media metadata.

#### `POST /api/projects/{projectId}/processing-jobs`

Send `assetId` and `operation`. For `inspect_media` this returns the existing owned job ID and schedules pending inspection using the bundled FFprobe or the configured override. For `transcribe`, `generate_captions`, `suggest_cuts` or `clean_audio`, supply an Idempotency-Key and optionally a revisionId and options. These operations work on the source clip. Caption and cut proposals require its transcript and return 409 if missing. Options include style, emphasis, emoji, noiseReduction (0–1) and normalize. Returns 202 with jobId and exportId for new operations. Transcription and caption generation also start the queued worker after the response. Read results through the export detail route. Review the proposed track before applying it with PUT. Missing runtime configuration returns 503, invalid fields 400, missing sources 404, unavailable sources 409 or 410 and rate limits 429.

For speech editing, send `{ "operation": "transcribe", "assetId": "…", "options": { "speechAnalysis": true } }`. The local worker calculates voice activity and checks timed filler sounds separately from the readable transcript. On hosted deployments, set `options.allowCloudTranscription: true` only after the creator explicitly agrees to send extracted audio to the speech recognition provider. Without consent the job returns 403. Hosted transcription returns actual word timings and uses detected quiet gaps for conservative pause edits. The owned transcript endpoint can return `speechAnalysisVersion`, `speech` and `fillers` after analysis completes. Hosted requests are limited separately from idea research.

For a first cut, send `{"operation":"auto_edit","assetId":"…","autoEdit":{"templateId":"fast-fitness-tip","templateVersion":1,"baseVersion":0,"allowAI":false}}` with an `Idempotency-Key`. The ready source must belong to this project and be at most 90 seconds and 256 MiB. If `allowAI` is true, the planner may receive short transcript excerpts. The worker reuses or checkpoints local source analysis and stores a proposal without changing the selected revision. Poll GET export detail by the returned job ID for `result.edit` and `result.baseVersion`. The export listing marks these jobs with `stage: "first-cut"`. An outdated base version returns 412. Existing retry and cancellation APIs apply.

#### `POST /api/projects/{projectId}/jobs/{jobId}/cancel`

Cancel a queued or running owned job. Returns 200 with the job state.

#### `POST /api/projects/{projectId}/jobs/{jobId}/retry`

Retry a failed or canceled owned job while its media remains available, up to three attempts. Returns 202 with the job state.

#### `POST /api/projects/{projectId}/mobile-upload-sessions`

Create a ten-minute pairing grant for the owned project. Omit the body or send `{}` for a private upload. Send `{ "publicConsent": true }` to authorize a public upload that anyone with the file link can access. Returns 201 with `id`, `grant`, `expiresAt` and `visibility`. Returns 503 when the requested storage mode is unavailable.

#### `POST /api/mobile-upload-sessions/{sessionId}/claim`

Exchange `grant` and video `file` fields for a reservation. Public grants additionally require `publicConsent: true` in the claim body. Returns 201 with `upload`, `projectId` and the matching `privateMedia` or `publicMedia` endpoint. Send the grant as `x-twinkle-upload-grant` on the subsequent UploadThing request. Returns 401 for invalid or revoked grants, 409 for missing public consent or a conflicting claim, and 503 if its storage mode is unavailable.

#### `POST /api/processing/estimates`

Estimate storage for a positive size in bytes. Returns 200 with bytes and maxBytes.

#### `POST /api/media-maintenance`

Server scheduler endpoint. Requires Authorization Bearer with MEDIA_MAINTENANCE_SECRET. Deletes due media, clears expired pairing sessions and runs one queued inspection, processing or render job and cleans expired outputs. Returns 200 with counts.

### DELETE · Private media

#### `DELETE /api/projects/{projectId}/assets/{assetId}`

Delete owned media and release its quota after provider deletion. Returns 202 with deleted indicating whether deletion completed. Failed deletion is retried by maintenance.

#### `DELETE /api/projects/{projectId}/uploads/{uploadId}`

Cancel and delete the owned upload using the same cleanup flow. Returns 202 with deleted.

#### `DELETE /api/projects/{projectId}/mobile-upload-sessions/{sessionId}`

Revoke an owned pairing grant and schedule cleanup of a pending upload. Returns 204.

## GET

### `GET /api/pricing/wallet`

Read the signed-in creator's wallet using a Firebase bearer token or session cookie. No request fields. Returns `200` with `{ "balance": 10, "claimed": false, "selectedPack": null, "couponsRemaining": 50 }` for a new account before any claims. The response is private and uncached. `401` means invalid or missing session, `429` means Firebase throttled the request, and `502` or `503` indicate service failure.


### GET · AI ideas and discovery

#### `GET /api/ideas/search`

Research embeddable YouTube videos under four minutes. Requires a verified Firebase bearer token or API session and an onboarded profile. Accepts one optional `q` (up to 300 characters, single line), `days` (7, 30 or 90, default 30), `region` (global, IN, US, GB, CA or AU, default global), and `minViews` (0, 1000, 10000 or 100000, default 1000). YouTube receives the search and preferred language. The saved niche is used when the search is blank.

Returns `200` with `youtubeAvailable`, `ranking` (`perplexity` or `youtube`), and up to ten results with title, description, channel, publish date, thumbnail, canonical watch link, views and available likes and comments. Twinkle filters titles and short descriptions against the original topic before requesting public statistics. Topic coverage and title matches determine eligibility. Public playback status and YouTube’s child-directed designation are checked before ranking. Views per day and engagement help order eligible results. Perplexity can rerank only that shortlist using the original brief and creator feedback. Skipped videos are excluded. If the first search yields no matches, Twinkle can try a shorter retrieval query under the same relevance check and quotas. If the shortlist is empty, YouTube is unconfigured, or video research fails or exceeds quota, the response has an empty `youtube` array and three original `ideas` containing `title`, `hook`, `payoff`, `script`, `shots` and `why`. These concepts have no source URLs or performance metrics. `youtubeAvailable` is true for an empty completed search and false when video research is unavailable. The fallback can use OpenRouter with the brief, niche, format, language and parsed filming constraints. It uses the local discovery skill if AI is unavailable. YouTube searches allow 10 per owner and 70 globally per UTC day. Ranking and fallback generation draw from the shared OpenRouter quota.

`400` means an invalid or repeated query parameter, `401` means a missing or invalid session, and `409` means onboarding is incomplete. Account service failures can still return an error before research begins.

### `GET /api/ideas/feedback`

Returns the caller’s recent idea and reference feedback in `{ items }`, most recent first. Each item contains `kind`, `id`, `title`, `reaction`, optional `reason`, and UTC `at`. Requires a verified Firebase session and an onboarded profile. Unauthenticated requests return `401`, incomplete profiles return `409`, and storage errors return `503`.

### `GET /api/auth/me`

Returns the signed-in user's identity and profile. Send the session cookie from sign-in or `Authorization: Bearer <Firebase ID token>`. When supplied, the Authorization header takes precedence. The route derives the profile UID from Firebase and applies the Firestore owner rule. The request has no body.

`200 OK` returns `{ "user": { "uid": "...", "email": "creator@example.test" }, "profile": null }` before onboarding. A saved profile includes `name`, `niche`, `format` and `language`. It may also include `experience` and `audience`, each a string of up to 240 characters.

`401` means the session is missing, invalid or denied. `429` means Firebase throttled the request. `502` and `503` indicate a provider or configuration failure.

## POST

### POST · AI ideas and discovery

#### `POST /api/ideas/film-now`

Create or adapt one idea for the signed-in creator. Requires a verified Firebase bearer token or API session and a same-origin request. The server reads the caller's profile through the Firebase owner rule. Send JSON with `setup` (up to 500 characters), optional `action` (`new` or `adapt`, default `new`), `index` (0–2, default 0), `alternate` (default false, selects the alternative local filming treatment), `useAI` (default false), and `currentIdea` for `adapt` (`title`, `script` and 1–4 `shots`). Returns `200` with `{ "plan": { "title", "script", "shots", "why", "source?" }, "poweredByAI": boolean, "message?": string }`.

Send `{ "action": "daily", "setup": "…" }` to create or retrieve the owner's recommendation. The first completed recommendation is reused for 24 hours across reloads and devices. The plan contains `title`, `script`, `shots`, `why`, and, when returned by the idea generator, separate `hook` and `payoff` strings. The response also returns `nextIdeaAt` (UTC ISO timestamp), `mode` (spoken, quiet or existing), and up to three relevant `evidence` YouTube references. Send `readOnly: true` with the daily action to retrieve an existing recommendation without generating one. This returns `204` if none is available. Concurrent generation returns `202` with `{ "pending": true }` until the active request completes.

A silent setup with an explicit budget of 1–30 seconds uses a single-shot plan with on-screen text and a reviewed reference. It returns `plan.recordingSeconds` and skips video search and model generation. A short setup can replace an existing standard plan once during the same daily window. Its `nextIdeaAt` stays the same and its new `feedbackId` keeps reactions separate. Read-only requests never change the saved idea.

Daily generation researches up to two focused topics using the creator's language, filters out irrelevant or skipped videos and selects up to one result per channel. OpenRouter drafts against that evidence and the creator profile, structured filming constraints, previous idea title and recent feedback. If the draft drifts from the researched topic, Twinkle uses the sourced local draft for that same topic. A reviewed guide can also serve as a source. Silent UGC requests are recognized from setup notes such as “I’m sleeping, I cannot talk”; they receive a no-talking product demonstration plan with a reviewed niche guide as fallback, so an empty YouTube search does not block a usable sourced idea. With neither qualified video evidence nor a reviewed guide, the request returns 422 and does not start the 24-hour cycle. A short retry cooldown avoids repeating the same provider searches immediately, except for a silent UGC request with a reviewed fallback. Older unsupported recommendations are ignored. The setup note is parsed before provider calls.

When `useAI` is true, Twinkle requires `OPENROUTER_API_KEY` and sends only the creator's niche, format, language and parsed filming constraints to OpenRouter. An adaptation also sends the current idea. The model order is `openai/gpt-4.1`, `google/gemini-2.5-flash-lite` and `openai/gpt-4.1-mini`. Twinkle caps completion length and allows at most 10 AI requests per owner per UTC day and 40 globally per day. In new and adapt mode, the raw setup note and optional profile notes stay in Twinkle. If AI is unconfigured, the provider fails, or the rate counter store is unavailable, the route returns the local plan with `poweredByAI: false`. `400` means invalid input, `401` means an invalid session, `403` means a disallowed origin, `409` means onboarding is incomplete, `413` means the body exceeds 8 KiB, `415` means JSON content type is missing, `429` means a provider limit was reached and `502` or `503` indicate an account service or server configuration failure.

### `POST /api/ideas/feedback`

Records a signal for the signed-in creator. Requires Firebase authentication, an onboarded profile, and a same-origin JSON request. Send `kind` (`daily` or `youtube`), `id` (the daily idea’s ISO `feedbackId` when present, otherwise `nextIdeaAt` or an 11-character YouTube ID), `reaction` (`love`, `skip`, or `used`), optional `reason` (`Topic`, `Hook`, `Format`, or `Audience fit`), and `title` for YouTube only. Twinkle reads the daily title from the owner’s saved recommendation. A new love or skip replaces the prior rating on that item, with use tracked separately. Returns `200` with `{ items }`. Storage keeps up to 60 recent signals per creator. Invalid fields return `400`, missing authentication `401`, foreign origin `403`, a missing daily idea `404`, incomplete onboarding `409`, large bodies `413`, non-JSON bodies `415`, and storage errors `503`.

### `POST /api/auth/sign-in`

Signs in an existing Firebase account. Send a same-origin request with `Content-Type: application/json` and a body like `{ "email": "creator@example.test", "password": "example-password" }`. Users register through `/signup` and request a password reset through `/login`.

`200 OK` returns `{ "ok": true }` and sets an HTTP-only cookie scoped to `/api` with `SameSite=Strict`. The cookie requires HTTPS outside loopback development and expires within one hour. Cookie-based API clients sign in again after expiration. The web UI uses the Firebase Web SDK to refresh its ID token.

`400` means invalid input, `401` means invalid credentials, `403` means a disallowed origin, `413` means the declared body size exceeds the limit, `415` means the body is missing a JSON content type, and `429` means Firebase throttled the attempt. `502` and `503` indicate a provider or configuration failure.

### `POST /api/auth/sign-out`

Clears the API session cookie. Send a same-origin request with no body. `204 No Content` includes an expired cookie and is safe to repeat. `403` means the request came from a disallowed origin. The web UI also signs out of the Firebase Web SDK. Previously issued bearer tokens keep their usual Firebase lifetime.

All auth responses use `Cache-Control: no-store`. Auth error responses use `{ "error": "…" }`.

### `POST /api/pricing/wallet`

A signed-in creator can send `{ "code": "WELCOME50" }` to reserve the 50% launch discount on one future pack and add 50 tokens. The code is case-insensitive. Firestore grants at most 50 claims campaign-wide, one per owner account. Replaying a successful claim returns the current wallet without granting again. Send `{ "pack": "creator" }` or `{ "pack": "studio" }` to save a preference. Neither action charges money or grants paid tokens. Returns `200` with balance, claimed and selectedPack. `400` invalid body, `401` invalid or missing session, `403` wrong origin, `404` invalid code, `409` exhausted campaign, `413` body exceeds 1 KiB, `415` incorrect content type, `429` Firebase throttle, and `502` or `503` service unavailable.

### `POST /api/quote`

Returns a legacy estimate in INR. This public endpoint takes a JSON body such as `{ "plan": "Single", "items": ["ideas"] }`. Plans are `Single`, `Weekly` and `Daily`. Supply at least one distinct item ID from `ideas`, `guide`, `cut`, `captions`, `motion` and `sound`.

`200 OK` returns `{ "amount": 49, "currency": "INR", "uses": 1 }` for the example. `400` returns an error message for an invalid selection. `413` means the declared body size exceeds the limit. `415` means the body is missing a JSON content type.

## PATCH

### `PATCH /api/auth/me`

Updates the signed-in user's existing creator profile. Send a same-origin request with `Content-Type: application/json` and the session cookie or a Firebase bearer token. The header takes precedence. The profile owner is determined by the authenticated Firebase UID.

Send at least one of `name`, `niche`, `format`, `language`, `experience` or `audience`. A patch like `{ "audience": "New gym members" }` changes only the supplied field. Use an empty string to clear `experience` or `audience`. The API validates the same field limits and choices as onboarding.

`200 OK` returns the same `{ user, profile }` shape as GET, with the updated profile. `400` means invalid fields or an empty patch, `401` means the session is missing or denied, `403` means a disallowed origin, and `404` means the user needs to finish onboarding. `413` means the declared body size exceeds the limit and `415` means a JSON content type is required. `429` indicates throttling, and `502` or `503` indicate a provider or configuration failure.

## DELETE

### `DELETE /api/ideas/feedback`

Clears the signed-in owner’s idea and reference feedback. Requires an onboarded Firebase session and a same-origin request. Returns `204`, including when memory is already empty. Errors include `401`, `403`, `409`, and `503`.

## Editor and exports

Hosted outputs are encrypted before temporary object storage. The authenticated export detail includes `downloadBytes` for hosted files. Use the signed URL with a byte range of up to 3 MiB per download request. Expired links and requests by another account cannot retrieve the bytes.

All routes below require a verified Firebase bearer token or API session. Every project and asset must belong to that account. Cross-project assets must first be registered in the owner's library. Responses are private and uncached. Mutations require same-origin requests when Origin is present. Send application/json for bodies up to 64 KiB.

Common errors include 400 for validation, 401 for authentication, 403 for origin or download signature, 404 for unavailable resources, 409 for conflicts, 410 for expiry, 412 for stale edits, 413 for size, 415 for content type, 428 for missing version, 429 for job limits, 502 for service errors and 503 for missing runtime configuration.

Read the edit first. The initial ETag is `"0"`. Supply its quoted value in If-Match for edit, caption track, mix, thumbnail and restore writes. Each successful write atomically returns 200 with edit, revisionId, version, createdAt and a new ETag. Times are integer milliseconds. A draft supports 60 clips, 20 unique source assets, 80 elements, 12 tracks, 500 cues per track and 180 seconds. PATCH operation lists contain 1–100 operations. All operations succeed together or the draft remains unchanged.

Example replacement draft

```json
{"clips":[{"id":"first","assetId":"verifiedAssetId","startMs":0,"endMs":3000}],"framing":{"ratio":"9:16","mode":"fit","safeArea":true}}
```

Preview, export and processing submissions require a fresh Idempotency-Key (16–128 letters, digits, underscores or hyphens). Exact retries reuse the job. The combined limit is 30 new jobs per account per hour. Use GET job status and POST cancel or retry from Phase 2. Rendered outputs are private. A preview expires with the earliest source and a completed export expires seven days after rendering. Download requests require the same owner session even with a signed URL.

### GET · Editor and exports

#### `GET /api/projects/{projectId}/edit`

Load the editable timeline, scenes, elements, mix and output framing. Optional revisionId. Returns 200 with edit, revisionId, version and ETag. For the current edit (without revisionId), version and ETag use the editor-head version checked by writes, including legacy projects whose head counter differs from the pointed revision's version.

#### `GET /api/projects/{projectId}/revisions`

List saved revisions for undo, redo and comparison with the original. Optional cursor. Returns 200 with revisions and nextCursor.

#### `GET /api/projects/{projectId}/revisions/{revisionId}`

Retrieve the exact saved edit, including its source asset references. No body. Returns 200 with edit, revisionId, version and ETag.

#### `GET /api/projects/{projectId}/exports`

List past and in-progress exports and their revision IDs. Optional cursor. Returns 200 with exports, including preview and processing jobs, and nextCursor.

#### `GET /api/projects/{projectId}/exports/{exportId}`

Get export status, format, expiry and a short-lived download link when ready. Returns 200 with state, progress, revisionId, format, result, errorCode, expiresAt and, for ready files, downloadUrl and downloadExpiresAt. Follow the returned URL unchanged within five minutes. Single byte ranges return 206 or 416.

#### `GET /api/library/assets`

List reusable creator-owned assets such as music, graphics and logos across authorized projects. Optional type, rights and cursor. Returns 200 with assets and nextCursor.

#### `GET /api/projects/{projectId}/transcript`

Return detected language, timestamped words, speaker labels and transcriber confidence when available. Optional assetId, defaults to latest. Returns 200 with language, words, expiresAt and optional confidence. Local Whisper does not infer speaker identities.

#### `GET /api/projects/{projectId}/captions`

List source and translated tracks with cue and word timing for the selected revision. Optional revisionId. Returns 200 with tracks, version and revisionId.

#### `GET /api/editor/catalog`

List supported languages, effect types and caption, transition, motion and export presets. No parameters. Returns 200 with languages, effects, transitions, motion, styles, presets and formats.

#### `GET /api/media-library`

Search cleared B-roll, images, GIFs, music and sound effects. Optional type and search. Returns 200 with matching assets and credits. Supported types are b-roll, image, gif, music and sound-effect. Entries contain a relative URL or inline data URL. Check the terms and attribution on each item.

#### `GET /api/styles`

List built-in and creator-owned presets with preview settings. Optional cursor. Returns 200 with styles and nextCursor.

#### `GET /api/brand-kits`

List available logos, font assets, colors and default styles by kit. Optional cursor. Returns 200 with kits and nextCursor.

#### `GET /api/dictionary`

Read custom spellings and pronunciation hints for names and specialist terms. No parameters. Returns 200 with entries.

### POST · Editor and exports

#### `POST /api/projects/{projectId}/revisions/{revisionId}/restore`

Restore a saved revision as a new revision so both versions remain available. No body. The revision ID is in the path.

#### `POST /api/projects/{projectId}/previews`

Render a playable preview for a particular revision or the original footage. Send revisionId and optional original (first untrimmed source), resolution (360p or 720p), fps or preset. A 1080p preview request returns 400. Returns 202 with jobId, exportId and state and starts the worker after responding. When speech cleanup is on, the studio uses this rendered result so audio treatment matches MP4 export.

#### `POST /api/projects/{projectId}/exports`

Render a specific saved revision as an MP4 with optional burned-in captions, a clean or music-free video, SRT or VTT, a subtitle overlay, or a thumbnail. Send revisionId, format (mp4, thumbnail, overlay, srt or vtt), resolution (360p, 720p or 1080p), fps (24, 25, 30 or 60), preset (draft, standard or quality), optional trackId and boolean burnCaptions, clean and musicFree. Only revisionId is required. Returns 202 with jobId, exportId and state. Hosted exports and thumbnail exports start the worker after the response. Hosted rendering currently supports up to 120 MiB of source files and an 80 MiB output. A 1080p MP4 costs 10 tokens to unlock per owner, project and revision, committed atomically with the queued job. Subsequent exports of that revision use its existing unlock, including after failure or cancellation. Insufficient balance returns 402 without queuing or charging the export.

#### `POST /api/projects/{projectId}/captions/imports`

Parse an uploaded SRT or VTT file into a reviewable track. Send language and content as UTF-8 text. Returns 200 with track and issues without applying changes.

#### `POST /api/library/assets`

Register a verified upload or authorized project asset in the reusable library. Send projectId, assetId, rights (owned or licensed) and rightsConfirmed true. Returns 201 with the registration.

#### `POST /api/styles`

Save a reusable caption, editing, thumbnail or export preset. Send name, kind (caption, editing, thumbnail or export) and settings. Settings accept font, size, color, highlight, animation, emoji, lineLength, position, bold and preset. Returns 201 with the style.

#### `POST /api/brand-kits`

Create a kit using verified brand asset references. Send name and optional logos (owned image IDs), fonts (Inter or Manrope), colors and styles (IDs). Returns 201 with the kit.

### PATCH · Editor and exports

#### `PATCH /api/projects/{projectId}/edit`

Apply validated operations to trim, split, combine or reorder takes, restore a cut, or add or move an element. Send operations with op. add and restore take clip and optional index. trim takes id and source bounds. split takes id, atMs and newId. combine joins the next contiguous range of the same asset. move takes id and index. remove and removeElement take id. element upserts an element with id, kind, startMs, endMs and text or assetId. moveElement takes id, bounds and optional x/y. frame takes framing. Crop uses normalized x, y, width and height.

Writes require the current editor-head ETag in If-Match and return 412 on stale edits. The single initial add operation may be safely rebased when the saved timeline is still empty; it only appends the validated clip to the current edit.

For first-cut review, send one command with the current `If-Match`: `{ "action": "applyFirstCut", "jobId": "…" }`, `{ "action": "setCut", "cutId": "cut-1", "active": true }` (restore the source range), `{ "action": "setZoom", "enabled": true }`, `{ "action": "setBroll", "assetId": "…", "enabled": true }` (an optional rights-confirmed library video for a suggested cutaway slot; omit the asset ID to toggle the current cutaway), `{ "action": "setCaptionPosition", "position": "top" }`, or `{ "action": "removeMusic" }`. Success returns the new saved edit and ETag. The server loads the stored proposal; an unready job returns 409, wrong owner or project 404, expired inputs 410, and a stale proposal or edit 412. Restoring a cut recalculates downstream timings. Reapplying a cut across a manually changed caption may require reconciliation (409).

To generate or clear transcript-based zooms, send `{ "action": "autoZoom", "enabled": true, "preset": "punch" }`. Zoom presets are `subtle`, `punch`, `rhythmic`, `cinematic` and `dynamic`; `punch` is the default. To apply a caption template across the saved tracks, send `{ "action": "captionStyle", "preset": "karaoke" }`. Presets are `clean`, `punchy`, `paper`, `karaoke`, `editorial`, `headline`, `spotlight`, `scribble`, `contrast`, `gradient`, `roaming`, `roaming-plain`, `scroll` and `editorial-mix`. To set caption word behavior and entrance motion, send `{ "action": "captionMode", "mode": "highlight", "animation": "pop" }`. Modes are `line`, `word` or `highlight`; animations are `none`, `fade` or `pop`. Cues without word timestamps display as full lines. To save an opening title, send `{ "action": "hookTitle", "enabled": true, "text": "…" }`. Omit `text` to rank complete lines using the transcript of the kept video ranges. When configured, OpenRouter receives up to 14,000 transcript characters and up to 16 candidate lines, under existing provider quotas. It tries GPT-4.1, Gemini 2.5 Flash Lite and GPT-4.1 Mini in that order. The model must select a candidate index. Local ranking covers unavailable providers and uses timeline captions when source transcripts are unavailable, or send `enabled: false` to remove the title. Title text is limited to 90 characters. These commands require a matching revision and return the saved edit and ETag. Missing speech, clips or tracks can return 409. The browser no longer offers cutaway creation.

Send `{ "action": "removeFillers", "enabled": true }` or `{ "action": "trimPauses", "enabled": true }` with the owner session and current `If-Match`. The server plans against the current edit using an owned source transcript and voice activity. `speechTiming` records the applied filler and pause counts. Both switches share a baseline and save a new revision with adjusted caption, overlay and thumbnail timing. Setting one switch to false retains the other switch’s cuts. A 409 indicates missing analysis or intervening timeline changes that would be overwritten. A 412 indicates a stale edit. A 422 distinguishes no clear sound or pause from candidates that cannot be safely cut.

#### `PATCH /api/projects/{projectId}/captions/{trackId}`

Correct words, find and replace text, split or merge cues, adjust timing and position, or override emphasis and style per cue. Send operations with op. replace takes find and replacement. update takes id and changes. split takes id, atMs, newId and character offset. merge, remove and reset take id. add takes cue.

#### `PATCH /api/styles/{styleId}`

Change part of a saved preset. Send changed creation fields. Returns 200 with the updated object.

#### `PATCH /api/brand-kits/{brandKitId}`

Update a kit's logos, colors, fonts or default templates. Send changed creation fields. Returns 200 with the updated object.

#### `PATCH /api/projects/{projectId}/audio-mix`

Change voice, music and effects levels, fades, ducking, mute or music removal in a new edit revision. Send any of voice, music, effects, noiseReduction (0–1), fadeInMs, fadeOutMs, mute, ducking, removeMusic or normalize.

### PUT · Editor and exports

#### `PUT /api/projects/{projectId}/edit`

Replace the complete draft timeline, for example when importing an edit from an accepted edit file. Send clips plus optional elements, framing, mix, thumbnail and tracks. Each clip has id, assetId, startMs, endMs and optional role and crop.

#### `PUT /api/projects/{projectId}/captions/{trackId}`

Replace an entire caption track with validated timed cues. Send language, optional style and cues with id, startMs, endMs, text and optional words, style, emphasis or visible. Word fields include text, startMs, endMs, speaker and confidence. `If-Match` is required. A stale revision normally returns 412; generated `auto-{assetId}` tracks may safely merge onto the latest revision only while that revision still contains the same full source clip. If that generated track already exists, the endpoint returns the current edit without overwriting it.

#### `PUT /api/dictionary`

Replace the creator's vocabulary with a validated set of entries. Send entries with term, spelling and optional pronunciation, up to 150. Returns 200 with saved entries.

#### `PUT /api/projects/{projectId}/thumbnail`

Select a source frame, uploaded image or approved generated thumbnail and save crop or title settings. Send frameMs or assetId, optional crop and title.

### DELETE · Editor and exports

#### `DELETE /api/projects/{projectId}/captions/{trackId}`

Remove an unused or selected caption track in a new edit revision. No body. The path identifies the track.

#### `DELETE /api/styles/{styleId}`

Remove a creator-owned preset from future selection. No body. Returns 204.

#### `DELETE /api/brand-kits/{brandKitId}`

Remove a kit from future use while preserving assets used by saved revisions. No body. Returns 204.

#### `DELETE /api/library/assets/{assetId}`

Remove an account-owned library registration. The original project media is not deleted. Returns 204. Returns 404 for an unknown registration. Cross-project edits using this registration require re-registration before another render.
