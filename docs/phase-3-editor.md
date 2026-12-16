# Phase 3 editor and exports

See the [HTTP contracts](../api.md#editor-caption-and-creator-library-apis), [source uploads](phase-2-private-media.md) and [end-to-end example](../tests/support/editor-workflow.ts). Phase 3 covers the 32 planned operations plus removal of a library registration. Four processing operations share the existing processing endpoint.

## Data flow

1. Start with a saved project and a verified, ready video. A device-local clip stays on the device. The server cannot transcribe or render it. Transfer requires the user's storage choice. Public UploadThing URLs can be copied and may remain accessible after a deletion acknowledgement.
2. Read the edit and keep the quoted ETag. Save a timeline with source-relative clip times. Caption, element and thumbnail positions refer to the edited timeline. Each write compares the current version in a Firestore transaction, checks referenced assets, creates an immutable revision and advances the head. A 412 requires a refresh and reconciliation. Restore creates a new revision.
3. Queue transcribe on the original source. After it succeeds, generate_captions and suggest_cuts use the transcript. Apply reviewed captions with PUT and approved cuts with split, remove and restore operations. Align source times with trims before applying. Suggestions never change a draft automatically.
4. Submit a saved revision for preview or export with a unique Idempotency-Key. Reuse that key for transport retries only. Poll the returned export ID for status and results. Authenticated signed downloads support single byte ranges and expire within five minutes. Refresh the detail endpoint for another URL.
5. A completed export has seven days from completion. Preview, speech and temporary outputs expire with their earliest input. Expiry blocks access even between maintenance runs. Download files to the user's device in time. No media backup is created by Twinkle.

## Worker configuration

Use a Node runtime with server credentials as in Phase 2. Set the following server-only values in the ignored local environment or the worker's secret manager.

| Variable | Value |
| --- | --- |
| MEDIA_MAINTENANCE_SECRET | Random secret of at least 32 characters shared with the trusted maintenance caller |
| EDITOR_OUTPUT_DIR | Absolute, private directory outside public web assets, writable by the worker and readable by the download service |
| FFMPEG_PATH and FFPROBE_PATH | Executables with H.264, AAC, drawtext, QTRLE, WAV and audio filters |
| EDITOR_FONT_DIR | Directory containing inter500.ttf, inter700.ttf, manrope500.ttf and manrope700.ttf derived from the app fonts |
| WHISPER_PYTHON | Python executable in an environment with faster-whisper 1.2.1 |
| WHISPER_MODEL_DIR | Local CTranslate2 Whisper model snapshot with tokenizer and configuration files |

The Python entry point is [transcribe.py](../src/features/editor/transcribe.py). Include it with the worker. It uses CPU int8 inference and disables model downloads. The local test used multilingual Whisper tiny. No OpenRouter account, key or external transcription service is required. Caller-supplied speaker labels are supported. This model does not perform diarization. Caption grouping, spelling substitutions, emphasis, emoji and cut suggestions use deterministic rules. Audio cleanup uses FFmpeg. The built-in media catalog is a small starter set with credits and usage terms.

## Scheduling and release checks

Each authenticated POST to the media maintenance endpoint claims at most one queued job or recovers a stalled lease. It also sweeps due source records, outputs and pairing sessions. Editor leases last ten minutes. The worker checks the lease and source access again before publishing. Cancellation prevents publication even if a subprocess is finishing. A canceled or failed job can be retried within the three-attempt limit while its inputs remain available.

Production needs a trusted recurring caller, sufficient CPU, memory and disk, and a shared private filesystem or equivalent storage implementation across worker and download instances. Temporary directories on a developer machine or isolated serverless instances are unsuitable for production retention. Configure cleanup for interrupted processes, monitor queue age and cleanup failures, and verify deletion on the target host. Restrict the worker's filesystem and network access. Deploy Firestore rules and indexes and verify them against the target project. No deployment or scheduler is configured by this change.

Revision history orders by version. Export history orders by creation time with document ID as a tie-breaker. Cleanup uses expiresAt. These use Firestore single-field indexes. Large draft, result and transcript payloads have indexing disabled in firestore.indexes.json. The emulator does not prove deployed index availability or production latency.

## Verification

Run npm run check and npm run build. With NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1 at build and test time, run npm run e2e under the Auth and Firestore emulators for demo-twinkle. The editor regression creates two test accounts and seeds isolated media metadata. It exercises competing updates, rollback, duplicate restores, invalid timings, cross-account access and expiry.

For a separate real upload test, use a dedicated UploadThing app with public uploads explicitly enabled. Export the worker paths above, NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1, TWINKLE_TEST_LIVE_UPLOADTHING=1 and TWINKLE_SYNTHETIC_SPEECH pointing to a short synthetic speech recording. The test uploads a public synthetic video. Never use personal footage or a real person's voice for this fixture.

```sh
npx firebase-tools emulators:exec --only auth,firestore --project demo-twinkle \
  'npx playwright test --config playwright.live.config.ts'
```

The live test checks provider registration, inspection, ownership, selected-revision rendering, media dimensions and duration, subtitle contents, processing results, retry, private links and forced expiry. It requests provider deletion in cleanup and polls the original and cache-busted URLs. A successful poll establishes denial at that time only. It cannot revoke third-party copies.


## Fast Fitness Tip first cut

The editor’s AI Tools tab offers a one-source first cut. Upload explicitly from Media and wait for the ready state first. The worker stores word timings and waveform silence in the existing transcript record. It builds a bounded suggestion bank from verified silence gaps and repeated phrases. Optional model selection can only reference existing cut IDs, and invalid, unavailable, or over-quota responses fall back to high-confidence pauses. Set `OPENROUTER_EDITOR_MODEL` only to override the default model. Optional AI receives short transcript excerpts with explicit consent. The job stores the proposal and pins its base version. Approval creates a new revision. Use the preview to check skipped ranges and caption placement, then restore individual ranges, toggle the opening zoom, edit caption words, and export a chosen revision. Local development also starts first-cut MP4 exports and editor retries after the request. Production maintenance drives queued exports and retries.

The preview seeks within the source, with browser captions and a zoom approximation. Attach a rights-confirmed library video to a suggested cutaway slot where available. Use the exported file to verify final layout and audio. Automated B-roll sourcing, separate per-segment render caching, and live checkout are outside this release.
