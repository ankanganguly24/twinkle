# Phase 2 private uploads and jobs

Local preview is the default. An individual clip can be uploaded publicly only after the creator selects the public option and presses Upload publicly. Anyone with its file link can access the cloud copy. The server requires a matching public reservation with explicit consent.

## Request flow

1. Create a project through the Phase 1 API.
2. Reserve a file using `POST /api/projects/{projectId}/uploads` with an Idempotency-Key.
3. Send the file through the UploadThing `privateMedia` endpoint at `/api/uploadthing` with input `{ projectId, uploadId }` and the Firebase bearer token or session cookie. The middleware verifies the reservation. The signed provider callback registers the file and queues inspection.
4. Poll the job or upload status. A maintenance invocation inspects the media with ffprobe. Only validated, ready media can receive a signed playback URL.
5. Download originals to the creator's device before the displayed expiry. Each completed upload expires seven days after registration. Expired media access is denied immediately, and maintenance deletes the provider file and releases quota after successful deletion.

See [api.md](../api.md#private-media-and-jobs) for all contracts. Mobile pairing returns a ten-minute secret grant. Pass it as `x-twinkle-upload-grant` to the UploadThing request after exchanging it at the claim endpoint. The grant authorizes one reservation and never grants project read access.

## Runtime configuration

For public uploads, configure `UPLOADTHING_TOKEN` and set `UPLOADTHING_PUBLIC_ENABLED=1` only after confirming the app's default ACL is public. The public route inherits that default. This flag does not enable private storage. The UI keeps clips local if cloud configuration is unavailable. The same maintenance scheduler and seven-day cleanup requirements apply to public copies.

UploadThing requires a paid plan for private files. Its dashboard may reject saving private access on the free plan. Keep uploads disabled until the plan supports private files and the private ACL has been verified. Do not upgrade or enable public uploads as part of local setup. [UploadThing access controls](https://docs.uploadthing.com/concepts/regions-acl)

- Set `UPLOADTHING_TOKEN` to the server token for the Twinkle app. Enable private files and per-request ACL overrides in the UploadThing dashboard. Verify a raw file URL is denied and a signed URL works before setting `UPLOADTHING_PRIVATE_ENABLED=1`. Uploads remain disabled until both settings are present.
- Set `MEDIA_MAINTENANCE_SECRET` to a random secret of at least 32 characters. Arrange for a trusted scheduler to POST to `/api/media-maintenance` with `Authorization: Bearer <secret>` regularly. Each call deletes up to 20 due records, processes one job and removes up to 100 expired pairing sessions. Size the invocation frequency and worker capacity for the backlog. Monitor failures and oldest pending expiry. The endpoint retries failed deletions on subsequent calls.
- The maintenance runtime needs Node.js, ffprobe on PATH or `FFPROBE_PATH`, temporary disk space for a 256 MiB file, outbound access to UploadThing and enough execution time for the download and probe. Run maintenance on a suitable trusted server when the hosting function limits are too small. Temporary files are removed after each probe.
- Optionally set `MEDIA_IMPORT_HOSTS` to comma-separated exact hostnames of trusted public HTTPS media sources. Imports reject redirects and require rights confirmation. Keep this unset to disable remote imports. Imports have a 32 MiB limit.
- Deploy the updated Firestore indexes with the existing rules to the intended project. The media collections are server-only under the existing deny-by-default rules. Use the Phase 1 Firebase Admin runtime identity.

## Limits and recovery

The initial limits are 256 MiB and 180 seconds per file, 1 GiB of reserved and stored media per account, and 30 reservations per hour. Inspection permits up to three attempts. A canceled or failed job can be retried while the source remains available. Deleting a project with active media returns a conflict until the media is removed.

Source files and pending uploads stay private. Upload reservations expire after one hour. Cleanup retains minimal metadata for expired assets so clients can display an expiry state. Provider deletion failure keeps the file inaccessible and preserves its quota reservation until cleanup succeeds.

## Verification

Run the Firebase emulator suite with `TWINKLE_TEST_MEDIA=1`, a placeholder `UPLOADTHING_TOKEN` and `UPLOADTHING_PRIVATE_ENABLED=1` on the local test server. The media tests exercise reservations, ownership, quotas, pairing and job state transitions without transferring files. Live private upload, callback, signed playback, ffprobe and provider deletion require an isolated UploadThing test app and a synthetic sample. Verify those flows before production use.

The opt-in public integration test in `tests/live-uploadthing.spec.ts` sends a synthetic clip to the configured UploadThing app, exercises the real callback, inspection, playback, ownership checks and deletion, and checks the provider listing. Run it with `playwright.live.config.ts`, `TWINKLE_TEST_LIVE_UPLOADTHING=1`, Firebase Auth and Firestore emulators for `demo-twinkle`, `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1`, and paths to ffmpeg and ffprobe in `FFMPEG_PATH` and `FFPROBE_PATH`. It requires the local token and public flag. Use a dedicated test app when possible.

Public URLs can remain accessible briefly after a successful provider deletion. Live checks observed both 200 and 404 responses immediately after deletion. The provider listing and URL response are separate checks. Avoid promising immediate revocation of a public link.

The Phase 2 worker implements media inspection. Phase 3 adds the shared transcription, caption generation, cut suggestions, audio cleanup and export worker. See [Phase 3 setup](phase-3-editor.md) for required local models, FFmpeg and private output storage.

An interrupted transfer can reuse its reservation while it remains valid. Resuming individual multipart chunks across a browser reload requires provider-supported client persistence and remains unverified.

