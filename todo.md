# Twinkle API backlog

Proposed endpoints for turning Twinkle's creator brief and footage into an editable, exportable short. The [API reference](api.md) documents shipped endpoints. When an endpoint ships, move its contract into that reference in the same change.

## Build order

| Phase | What ships | Depends on |
| --- | --- | --- |
| [1. Saved projects](#1-saved-projects) | Save, reopen, organize and duplicate a creator's edit briefs. | Existing Firebase authentication |
| [2. Private uploads and jobs](#2-private-uploads-and-jobs) | Upload and play private footage, track processing, enforce quotas and delete expired media after seven days. | Phase 1 |
| [3. Editable drafts and export](#3-editable-drafts-and-export) | Edit captions, cuts and audio, preview saved revisions and download an MP4. | Phases 1–2 |
| [4. AI editing agent and templates](#4-ai-editing-agent-and-templates) | Generate an editable first cut from an original Twinkle template, revise it in chat and export it. | Phases 2–3 |
| [5. Film Now and source discovery](#5-film-now-and-source-discovery) | Get a filmable idea from the current setup, adapt it, save the script and turn it into a project. | Phase 1 for projects and Phase 2 for async jobs and quotas |
| [6. Advanced AI editing](#6-advanced-ai-editing) | Promote long-video highlights into shorts, import reusable styles and preview optional generated media. | Phases 2–4 |

Phase 5 can be built in parallel with the editor once projects and jobs are ready. Twinkle owns the API contracts and workflow.

## Shared API contracts

- Reuse the existing Firebase session and verify project ownership on the server. Scope files, revisions, jobs and downloads to the same project. Keep footage local until the creator chooses to upload for a stated purpose.
- Store source media privately. Use short-lived, scoped upload and download URLs. Check size, duration and media type. Set usage limits before starting expensive jobs. Record asset licensing and consent for footage, stock media, voice and likeness where applicable.
- Store edit operations independently of source media. Keep immutable revisions, with stable IDs for tracks, words, scenes and timeline elements. Use integer milliseconds. Retain source time ranges when building a cut. A revision defines exactly what a preview or export uses.
- Use `PATCH` for partial updates and `PUT` for full replacement. Use `If-Match` on draft mutations and return `412` for stale edits. Use idempotency keys for retriable uploads, renders and AI jobs so retries do not duplicate work or consume the creator's quota twice.
- Return `202` with a job ID for slow work. Jobs report stage, progress, result references and sanitized errors. A result references the revision it was generated from so a stale suggestion cannot overwrite newer edits. Let the user review AI proposals before applying them.
- Normalize errors with a stable code, message and retryability. Cover unauthenticated requests, missing or inaccessible resources, invalid input, conflicts, stale revisions, oversized uploads and rate limits. Keep sensitive media, transcripts, user notes and tokens out of logs.

## 1. Saved projects

[Phase 1 system design](docs/phase-1-saved-projects.md) covers storage, ownership, concurrency and implementation order.

The ten saved-project API routes are implemented. See [api.md](api.md#saved-project-api) for their contracts, including pagination, folder moves and version checks. Studio integration remains pending.

**Done when** a signed-in creator can turn an edit brief into a project, reopen it after refresh, organize it into a folder, duplicate it and delete it. Verify that a second account cannot read or mutate either project.

## 2. Private uploads and jobs

Use the [Twinkle UploadThing app](https://uploadthing.com/dashboard/ankanganguly24-personal-team/gqh0tw7kft) for private media. Upload directly from the browser after the creator chooses to transfer a file. Keep storage keys and expiry timestamps in Firestore, and issue short-lived signed URLs only after checking the project's owner. Verify that the app supports private files before enabling creator uploads. UploadThing lists private files as a paid-plan feature. [UploadThing access controls](https://docs.uploadthing.com/concepts/regions-acl)

### Seven-day media retention

- Use a rolling seven-day lifetime. Set `expiresAt` when a file upload completes or an export becomes available. Derived previews, proxies and other temporary processing files expire by the earliest expiry of their source files. A completed export gets its own seven-day download window.
- Show the seven-day policy before upload and display the exact expiry date and time once the file is available. Offer **Download to this device** for originals and finished exports. Suggested copy: “Download this file to your device within 7 days. Twinkle permanently deletes expired files.”
- Stop issuing playback and download URLs at expiry and cap signed URL lifetimes at the file's expiry. Reject processing if a required source has expired. Run a scheduled sweep for due files, delete them through UploadThing, and retry provider failures without granting access again. Apply cleanup to incomplete uploads and temporary worker files as well. [UploadThing deletion and signing API](https://docs.uploadthing.com/api-reference/ut-api)
- Keep project text and a minimal expired-file status so the creator knows to re-upload from their device. Keep no Twinkle media backups or recoverable copies. Before launch, verify the provider's deletion behavior and test expired links, failed cleanup retries and project reopening after expiry.

| Method | Path | Planned contract |
| --- | --- | --- |
| GET | `/api/projects/{projectId}/assets` | List source takes, audio, graphics and generated assets with duration, dimensions, provenance, processing status and expiry. |
| POST | `/api/projects/{projectId}/uploads` | Issue a resumable upload session after the creator chooses to transfer a file. Accept media type, size and purpose. |
| POST | `/api/projects/{projectId}/uploads/{uploadId}/complete` | Verify the uploaded object and register an asset. Queue metadata extraction and a playback proxy if needed. |
| GET | `/api/projects/{projectId}/assets/{assetId}/playback` | Authorize the project owner and return signed access to a playable rendition or the original file for download. Return the media expiry and respond with `410` for known expired media. |
| POST | `/api/projects/{projectId}/imports` | Import creator-authorized media from an approved media source. Validate source access, allowed hosts and rights. |
| DELETE | `/api/projects/{projectId}/assets/{assetId}` | Remove an unused asset or return a conflict if a retained revision still depends on it. |
| GET | `/api/projects/{projectId}/jobs/{jobId}` | Poll processing status and retrieve result references. For AI edits, return the stage and any proposal, preview, clarification or no-change result. |
| POST | `/api/projects/{projectId}/jobs/{jobId}/cancel` | Request cancellation and return the resulting job state. |
| POST | `/api/projects/{projectId}/jobs/{jobId}/retry` | Retry an eligible failed job without duplicating work or output. |
| POST | `/api/projects/{projectId}/mobile-upload-sessions` | Issue a short-lived, single-use QR pairing code for a specific project and upload purpose. |
| GET | `/api/projects/{projectId}/mobile-upload-sessions/{sessionId}` | Let the signed-in desktop owner poll paired, uploading, completed, expired and canceled states. Return the registered asset ID on completion. |
| POST | `/api/mobile-upload-sessions/{sessionId}/claim` | Exchange the one-time code for an upload grant bound to the specified project and one validated file. The grant gives the phone upload access only. |
| DELETE | `/api/projects/{projectId}/mobile-upload-sessions/{sessionId}` | Cancel the pairing session and revoke unused upload access. |
| GET | `/api/projects/{projectId}/uploads/{uploadId}` | Return resumable upload state to the authorized owner so a reconnect can continue with the same verified upload. |
| DELETE | `/api/projects/{projectId}/uploads/{uploadId}` | Cancel an incomplete upload and schedule cleanup of partial data. |

### Processing operations

Build the shared `POST /api/projects/{projectId}/processing-jobs` contract in Phase 2 with a typed `operation`, options, asset or range, and input revision. Return a job ID and put results in the transcript, a proposed edit or the private asset library, depending on the operation. Enable each operation in its delivery phase and expose availability through capabilities.

| Operation | Delivery phase | Planned result |
| --- | --- | --- |
| `transcribe` | 3 | Word timestamps, language detection, confidence, and speaker labels when available. |
| `generate_captions` | 3 | Editable, styled captions based on the transcript with optional emphasis or emoji suggestions. |
| `translate_captions` | 6 | A separate translated track that retains reviewable timing. |
| `detect_scenes` | 6 | Reviewable scene ranges and keyframes. |
| `suggest_cuts` | 3 | Separate suggestions for pauses, fillers, stumbles, repeated takes and moving the hook forward. Each cut can be applied or restored independently. |
| `clean_audio` | 3 | A derived speech track with configurable noise reduction and level normalization. |
| `suggest_b_roll` | 4 | Licensed or creator-owned cutaway suggestions aligned to transcript words or source ranges. Return candidate anchors when a phrase matches several times. |
| `suggest_effects` | 4 | Optional punch-ins, reframing, transitions, timed overlays and effects suggestions. |
| `suggest_soundtrack` | 4 | Suitable cleared tracks, speech ducking and optional beat markers for silent footage. |
| `generate_thumbnail` | 6 | Thumbnail options based on a validated frame, transcript, title or approved brand assets. |
| `generate_copy` | 5 | Selectable hooks, titles, scripts and calls to action for the creator's video. |

### Usage limits

| Method | Path | Planned contract |
| --- | --- | --- |
| GET | `/api/capabilities` | Report available operations, account limits and reason codes the interface can display when an operation is gated. Enforce the same limits on the server. |
| POST | `/api/processing/estimates` | Estimate usage for a proposed operation and input duration, including remaining allowance when applicable. The estimate is read-only. |
| GET | `/api/usage` | Report current processing quotas, reserved work and available capacity. |

**Done when** an owner can upload, replay and download a clip, reconnect to an interrupted upload and safely retry a job. Verify QR expiry, quota enforcement, cross-account denial and permanent media cleanup, including temporary files and failed deletion retries.

## 3. Editable drafts and export

| Method | Path | Planned contract |
| --- | --- | --- |
| GET | `/api/projects/{projectId}/edit` | Load the editable timeline, scenes, elements, mix and output framing. |
| PATCH | `/api/projects/{projectId}/edit` | Apply validated operations to trim, split, combine or reorder takes, restore a cut, or add or move an element. Supports intro and outro clips, A-roll, B-roll, images, GIFs, text, titles, transitions, zooms, motion graphics, speaker labels, CTAs and audio tracks. Also covers crop, fit, fill, safe-area guides and aspect ratios including 9:16, 4:5, 1:1 and 16:9. |
| PUT | `/api/projects/{projectId}/edit` | Replace the complete draft timeline, for example when importing an edit from an accepted edit file. |
| GET | `/api/projects/{projectId}/revisions` | List saved revisions for undo, redo and comparison with the original. |
| GET | `/api/projects/{projectId}/revisions/{revisionId}` | Retrieve the exact saved edit, including its source asset references. |
| POST | `/api/projects/{projectId}/revisions/{revisionId}/restore` | Restore a saved revision as a new revision so both versions remain available. |
| POST | `/api/projects/{projectId}/previews` | Render a playable preview for a particular revision or the original footage. |
| POST | `/api/projects/{projectId}/exports` | Render a specific saved revision as an MP4 with optional burned-in captions, a clean or music-free video, SRT or VTT, a subtitle overlay, or a thumbnail. Accept revision ID, resolution, frame rate and preset. Validate source and output limits. |
| GET | `/api/projects/{projectId}/exports` | List past and in-progress exports and their revision IDs. |
| GET | `/api/projects/{projectId}/exports/{exportId}` | Get export status, format, expiry and a short-lived download link when ready. Return `410` for a known expired export. |
| POST | `/api/projects/{projectId}/captions/imports` | Parse an uploaded SRT or VTT file into a reviewable track. Report inconsistent timings and enforce project duration before applying it. |
| GET | `/api/library/assets` | List reusable creator-owned assets such as music, graphics and logos across authorized projects. Support filtering by media type and usage rights. |
| POST | `/api/library/assets` | Register a verified upload or authorized project asset in the reusable library. Preserve provenance and rights when it is used in other projects. |

### Captions, styles, B-roll and audio

| Method | Path | Planned contract |
| --- | --- | --- |
| GET | `/api/projects/{projectId}/transcript` | Return detected language, timestamped words, speaker labels where available, and transcriber confidence. |
| GET | `/api/projects/{projectId}/captions` | List source and translated tracks with cue and word timing for the selected revision. |
| PATCH | `/api/projects/{projectId}/captions/{trackId}` | Correct words, find and replace text, split or merge cues, adjust timing and position, or override emphasis and style per cue. |
| PUT | `/api/projects/{projectId}/captions/{trackId}` | Replace an entire caption track with validated timed cues. |
| DELETE | `/api/projects/{projectId}/captions/{trackId}` | Remove an unused or selected caption track in a new edit revision. |
| GET | `/api/editor/catalog` | List supported languages, effect types and caption, transition, motion and export presets. |
| GET | `/api/media-library` | Search cleared B-roll, images, GIFs, music and sound effects. Return source, attribution and terms of use. |
| GET | `/api/styles` | List built-in and creator-owned presets with preview settings. Include caption fonts, sizes, colors, animations, highlights, emoji, line length and placement. |
| POST | `/api/styles` | Save a reusable caption, editing, thumbnail or export preset. |
| PATCH | `/api/styles/{styleId}` | Change part of a saved preset. |
| DELETE | `/api/styles/{styleId}` | Remove a creator-owned preset from future selection. |
| GET | `/api/brand-kits` | List available logos, font assets, colors and default styles by kit. |
| POST | `/api/brand-kits` | Create a kit using verified brand asset references. |
| PATCH | `/api/brand-kits/{brandKitId}` | Update a kit's logos, colors, fonts or default templates. |
| DELETE | `/api/brand-kits/{brandKitId}` | Remove a kit from future use while preserving assets used by saved revisions. |
| GET | `/api/dictionary` | Read custom spellings and pronunciation hints for names and specialist terms. |
| PUT | `/api/dictionary` | Replace the creator's vocabulary with a validated set of entries. |
| PATCH | `/api/projects/{projectId}/audio-mix` | Change voice, music and effects levels, fades, ducking, mute or music removal in a new edit revision. |
| PUT | `/api/projects/{projectId}/thumbnail` | Select a source frame, uploaded image or approved generated thumbnail and save crop or title settings. |

Caption-track updates can apply atomic operations to selected cues for visibility, placement, style and reset. Keep transcript review and render completion as separate states.

**Done when** one uploaded clip can go through a known edit with timed captions, restorable trims and audio adjustments, then preview and export as a 9:16 MP4 from a selected revision. Verify that an old revision still renders correctly after a new edit and that an expired export loses download access.

## 4. AI editing agent and templates

Twinkle's Auto Edit begins with a template gallery. Each original template includes a preview made from cleared footage and defines the full edit treatment. Start with **Fast Fitness Tip**, then add **Clean Talking Head** and **Silent Demo**. Keep template versions immutable so an existing draft can reproduce the same choices. [Submagic Auto Edit workflow](https://care.submagic.co/en/article/how-to-use-ai-auto-edit-in-submagic-gaxw7t/)

| Method | Path | Planned contract |
| --- | --- | --- |
| GET | `/api/edit-templates` | List available Auto Edit templates with preview clips, supported footage types, output aspect ratios and active versions. |
| GET | `/api/edit-templates/{templateId}` | Read template defaults for cut pacing, caption treatment, zooms, transitions, B-roll, music and voice mix. Accept an optional version for reproducibility and expose allowed overrides. |
| POST | `/api/projects/{projectId}/auto-edits` | Accept an owner-scoped source asset, template ID and version, input revision and supported creator overrides. Return `202` and a job ID for the proposed first cut and playable preview. |
| GET | `/api/projects/{projectId}/edit-conversations/{conversationId}/messages` | Read the project-scoped history of requested edits, clarification replies, proposal IDs and applied revisions. |
| POST | `/api/projects/{projectId}/edit-conversations` | Start an editing conversation against a specific revision. |
| POST | `/api/projects/{projectId}/edit-conversations/{conversationId}/messages` | Accept a plain-language request and base revision ID. Accept a reply to a clarification in the same conversation. Return `202` and a job ID. |
| POST | `/api/projects/{projectId}/edit-proposals/{proposalId}/apply` | Apply an approved proposal against its expected revision and return the new revision ID. Reject a stale revision with `412`. |
| GET | `/api/edit-preferences` | Retrieve saved defaults such as caption position, terminology, music preference and words to keep. |
| PATCH | `/api/edit-preferences` | Update defaults that future first cuts and editing conversations can use. |

### Editing agent first release

Support one short English talking-to-camera fitness clip in 9:16. The first cut offers editable captions, restorable pause and retake trims, a graphic timed to a spoken phrase, and an optional cleared soundtrack. The first chat edits cover caption position, soundtrack removal and restoring a cut. Broaden clip and template support after this flow works end to end.

1. **Generate the first cut.** Auto Edit queues a job with the source asset, template version and base revision pinned. Analyze the footage, transcribe with stable word IDs, and identify candidate pauses and repeated takes. The agent proposes operations from a list the editor supports. Validate the operations against the timeline and asset permissions before rendering.
2. **Preview the result.** The worker renders from the validated timeline and checks caption bounds, timing and audio sync before returning a proposal and preview. Persist job stages so the creator can reopen the project and resume. Retry failed stages with idempotency and recheck media expiry before processing or publishing output.
3. **Revise in chat.** Translate a request into a previewable change against the selected revision. Ask for clarification when several cuts or phrases match. For “move the captions up and remove the music,” keep the existing cuts and sound effects. Approval creates a new revision and keeps the previous version available to restore.
4. **Export.** Render from the selected saved revision through the existing export flow. Keep all inputs and previews subject to the seven-day cleanup policy, and give the completed export its own seven-day download window.

Define the timeline schema, supported edit operations and worker job states in Phases 2 and 3. Prove the upload-to-MP4 path with a fixed edit before connecting the agent in Phase 4. Test the full flow with a clip containing a repeat and a deliberate pause, a chat edit that preserves unrelated tracks, a manual edit landing before proposal approval, a worker retry, and an expired source.

**Done when** the creator can generate a first cut with **Fast Fitness Tip**, approve a chat revision, restore the prior version and export the revision they choose. Roll out the other original templates once this flow passes.

## 5. Film Now and source discovery

### Dashboard · What can you film right now?

Start from the creator's saved focus, audience, language and preferred format. Interpret the current setup as minutes available, space, noise, seating, ability to speak, and any footage already on hand. Keep profile notes and raw setup text within Twinkle's planning service. Send only topic keywords and supported filters to source providers.

Return one idea with a hook, a short spoken script or on-screen text, two to four shots, why it fits, and source links where available. Include an editable project brief so **Make this video** can use the existing `POST /api/projects` contract. **Adapt this idea** keeps the topic and source references while changing how to film it. **New idea** finds a different topic under the same setup. Keep the latest plan visible while a new request is pending.

| Method | Path | Planned contract |
| --- | --- | --- |
| POST | `/api/ideas/film-now` | Accept a bounded setup description and optional structured constraints or source preferences. Return one owner-scoped plan or `202` with a job ID. Fall back to a reviewed library idea when source retrieval is slow, unavailable or sparse. |
| GET | `/api/ideas/film-now/{ideaId}` | Reopen an owner's plan and its source provenance after a reload. |
| POST | `/api/ideas/film-now/{ideaId}/adapt` | Create a variant that keeps the topic and adjusts framing, script or shots for the revised filming setup. |
| POST | `/api/ideas/film-now/{ideaId}/alternatives` | Generate one different idea under the same constraints. Exclude recent topics and use the cached source pool when it has suitable results. |

Example setup is “I’m sitting on a chair, have two minutes, and can’t speak.” Return a seated, silent plan with two shots and short overlays, plus a source link if one supports the suggestion. Use a bounded timeout, cached results and the reviewed local library so the creator can start filming even when a provider is unavailable.

### Reference lookup and saved scripts

| Method | Path | Planned contract |
| --- | --- | --- |
| POST | `/api/ideas/generations` | Suggest topics, scripts, hooks and shot plans from the creator's approved profile, niche, audience and filming setup. Attach source references where available. |
| GET | `/api/ideas/search` | Search the reviewed library and allowed providers by keyword, platform, language, region and date. Return canonical links, display metadata, source availability and retrieval timestamps. |
| GET | `/api/ideas/references/{referenceId}` | Return the canonical link, creator attribution where available and the source context allowed for display. |
| POST | `/api/ideas/references` | Save an owner-supplied YouTube or public Instagram link as a reference, with optional creator notes. Validate the platform and canonical URL. Apply each provider's display and data-use rules. |
| POST | `/api/ideas/references/{referenceId}/analyses` | Queue a breakdown of the hook, pacing and structure from source material cleared for analysis or creator-provided notes. Let the creator use the analysis in the existing ideas generation request to produce an original script. |
| GET | `/api/scripts` | List saved creator scripts with search and revision summaries. |
| POST | `/api/scripts` | Save an original script or an approved generated draft with its language and source references. |
| GET | `/api/scripts/{scriptId}` | Retrieve an owned script and its revision or translation references. |
| PATCH | `/api/scripts/{scriptId}` | Update a script's title, hook or body against its current revision. |
| DELETE | `/api/scripts/{scriptId}` | Remove a saved script. Existing projects retain the version they imported. |
| POST | `/api/scripts/{scriptId}/translations` | Queue a separate translation for review. Pass an approved script revision into an edit brief or consented avatar generation. |
| GET | `/api/jobs/{jobId}` | Return status for jobs created outside a project, such as a Film Now request, reference analysis or script translation. Keep access scoped to the caller. |

- **YouTube first.** Query the YouTube Data API by topic, language, region and recency. Favor short videos and label a result as a Short only when that classification is supported by the source. Use links and display metadata as references, with original Twinkle scripts. [YouTube video search](https://developers.google.com/youtube/data/reference/rest/v3/search/list)
- **Instagram in two steps.** Start with reviewed or creator-pasted public Reel links. Use official embeds for display, and base planning on Twinkle's reviewed notes or the creator's notes. Add a limited approved-hashtag adapter once Meta grants the appropriate access and the use case meets its terms. Keep Instagram embed metadata and media out of the generation pipeline. [Instagram embeds](https://developers.facebook.com/documentation/instagram-platform/oembed) · [Instagram hashtag search requirements](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-hashtag-search)

**Done when** the dashboard returns an idea that fits the creator's setup, cites available sources, adapts without losing the topic, and opens as an editable project. Verify that source-provider timeouts still produce a reviewed fallback idea and that saved scripts can be reopened.

## 6. Advanced AI editing

Build long-video highlights first. Reuse the timeline, jobs and previews from earlier phases so a selected highlight opens in the same editor and exports through the same workflow. Add reference-based style suggestions and optional media generation after highlight promotion works.

| Method | Path | Planned contract |
| --- | --- | --- |
| POST | `/api/projects/{projectId}/highlight-jobs` | Find possible short clips in a long interview, recording or podcast. Accept source assets, length limits and requested count. |
| GET | `/api/projects/{projectId}/highlights` | Return candidate time ranges, previews, transcript excerpts and an optional estimated score labeled as a prediction. |
| POST | `/api/projects/{projectId}/highlights/{highlightId}/promote` | Create an editable short from a selected highlight, with an optional vertical reframe that follows the speaker. |
| POST | `/api/style-imports` | Suggest an original reusable style from an authorized reference by extracting general attributes such as pacing, placement and color. |
| POST | `/api/projects/{projectId}/media-generations` | Queue a typed derived-media operation for AI images, generated B-roll, background removal, eye-contact adjustment, avatar footage or voice dubbing. Return a private asset and generation provenance. |

Require explicit consent for voice or likeness generation or transformation. Link generated outputs to their source and provider. Let creators preview and approve generated media before it becomes part of an export.

**Done when** a creator can turn a highlight into a short, apply a reviewed style suggestion, and preview and approve optional generated media. Verify that highlights and generated assets respect project ownership, quotas, consent and seven-day cleanup.
