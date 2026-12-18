# Twinkle

Twinkle is a creator studio for turning a video idea or a rough recording into a short-form video. It brings personalized ideas, public-video research, project organization, and a lightweight editing workflow into one account-aware workspace.

![Twinkle homepage on desktop](docs/readme-home.jpg)

![Twinkle homepage on a phone](docs/readme-mobile.jpg)

## What is in the MVP

- **Accounts and creator profile:** Firebase email/password sign-in, recovery, profile-aware onboarding, and account-scoped check-ins and creator feedback.
- **Ideas and research:** a daily personalized idea, saved reactions, YouTube search with relevance checks and public engagement signals, and source evidence shown with research results. YouTube results are linked or embedded; Twinkle does not download them.
- **Projects:** owner-scoped saved drafts, folders, archive, duplicate, version checks, and seven-day media retention.
- **Editor:** a multi-clip timeline, word-timed captions, 14 caption looks, line/word/highlight display, caption entrance motion, five speech-based zoom treatments, transcript-based opening title suggestions, pause cleanup, reversible filler removal, speech cleanup, audio tracks, transcript-based soundtrack/effect suggestions, preview and MP4 export.
- **Pricing preview:** free 720p export, a server-owned token wallet for 1080p export, a limited welcome offer and two planned token packs. See [pricing strategy](docs/pricing-strategy.md).
- **Local-first media:** local clips remain in the browser unless the creator chooses a cloud upload. Cloud uploads require an explicit visibility choice and expire after seven days. The creator should download source and exported files before expiry.

Audio matching is currently a lightweight transcript-based prototype that uses audio the creator uploads. It does not fetch or license a stock music catalog. The soundtrack mood suggestion is based on transcript wording; it does not inspect video frames. Caption and zoom controls edit the timeline; the configured FFmpeg and transcription services determine which processing and export actions can complete.

## Screenshots

The screenshots above show the current public landing page at desktop and phone widths. Studio routes require a signed-in account.

## Run locally

Use Node.js 24 and npm. Install dependencies, copy the environment template, configure the Firebase web app, then start the app:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep `.env.local`, service account credentials, and provider secrets out of Git.

### Environment configuration

The checked-in [.env.example](.env.example) lists every supported variable and leaves values empty.

| Variables | Purpose |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Public Firebase web app configuration. Enable Email/Password sign-in and Firestore in the Firebase project. |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` | Set to `1` only when using the local Auth and Firestore emulators. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional path to Firebase Admin credentials for server-side Firestore access. Keep the credential file outside this repository. |
| `FIREBASE_ADMIN_SERVICE_ACCOUNT` | Server-only Firebase service account JSON for hosted deployments such as Vercel. Store it as a sensitive Production environment variable. |
| `OPENROUTER_API_KEY`, `OPENROUTER_EDITOR_MODEL` | Optional idea generation/ranking and AI-assisted editing. Provider usage can incur charges; server-side rate limits apply. |
| `YOUTUBE_API_KEY` | Enables YouTube metadata search for Ideas. |
| `UPLOADTHING_TOKEN`, `UPLOADTHING_PRIVATE_ENABLED`, `UPLOADTHING_PUBLIC_ENABLED` | Cloud uploads. Private and public upload paths are configured separately; the user chooses visibility for each upload. |
| `MEDIA_IMPORT_HOSTS` | Exact HTTPS hosts allowed for user-authorized media imports. |
| `FFMPEG_PATH`, `FFPROBE_PATH`, `EDITOR_OUTPUT_DIR` | Optional binary overrides and self-hosted render directory. Hosted renders use bundled FFmpeg and FFprobe with encrypted output in configured UploadThing storage. |
| `WHISPER_MODEL_DIR`, `WHISPER_PYTHON`, `EDITOR_FONT_DIR` | Optional local speech recognition and export runtime configuration. |
| `MEDIA_MAINTENANCE_SECRET` | Protects the media expiry and cleanup endpoint. |
| `TWINKLE_SITE_URL` | Optional public site origin for metadata and social previews. |

The Firebase web configuration is public. All other provider credentials are server-only. To use Firebase Admin, either configure Application Default Credentials with `gcloud auth application-default login` or set `GOOGLE_APPLICATION_CREDENTIALS` to a secure file path. The Firebase Auth API itself uses the public web configuration and does not require a service account.

For Vercel, use a dedicated service account in the configured Firebase project with the Cloud Datastore User role (`roles/datastore.user`). Save its service account JSON in the sensitive Production variable `FIREBASE_ADMIN_SERVICE_ACCOUNT` and redeploy. Projects, saved ideas, check-ins and the token wallet use this credential.

### Firebase setup

1. Create a dedicated Firebase project, register a web app, enable Email/Password authentication, and create Firestore.
2. Copy the Firebase web configuration into `.env.local`. Configure the app's authorized domain for password recovery.
3. Review [firestore.rules](firestore.rules) and [firestore.indexes.json](firestore.indexes.json) before applying them to the intended project. Merge policies carefully when using a shared Firebase project.
4. With an authenticated Firebase CLI, deploy the rules and indexes to the dedicated project:

   ```sh
   firebase deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID
   ```

5. Verify account creation, profile update, sign-out, password recovery, project ownership, and denial of cross-account reads and writes.

### Optional providers and media processing

- Without `YOUTUBE_API_KEY`, Ideas can still use its reviewed reference library, but live YouTube search is unavailable.
- Idea and editor chat requests try GPT-4.1, Gemini 2.5 Flash Lite and GPT-4.1 Mini in that order. `OPENROUTER_EDITOR_MODEL` sets a preferred model for first-cut planning with up to two backups. If chat models are unavailable, or `OPENROUTER_API_KEY` is missing, these features fall back to local or deterministic behavior.
- UploadThing must be configured before cloud upload is available. Private media requires an UploadThing app that supports private ACLs. Public upload is a separate opt-in path.
- Phone pairing uses private storage when configured. The public QR option is available on public-only storage and requires consent on both devices. A bundled FFprobe binary checks uploaded video files unless `FFPROBE_PATH` overrides it.
- Set the FFmpeg, FFprobe, speech model, and output directory variables only when those runtimes are installed and available to the server. A user-facing control may be disabled or return a configuration error when its worker is unavailable. For speech cleanup and timing analysis, use the existing faster-whisper Python environment (including NumPy and the bundled Silero voice activity model). The cleaned editor preview uses a private render of the saved revision. Source files stay intact.
- Vercel without a local Whisper model uses the configured OpenRouter key for word-timed transcription after the creator consents to sending extracted audio. The hosted worker uses quiet gaps for conservative timing edits and FFmpeg noise reduction for audio cleanup. Speech isolation and independent filler recovery require the local Python worker. Hosted transcription has a separate daily request limit to bound provider costs.
- Source media and generated outputs are temporary. Files expire after seven days; Twinkle does not promise a cloud backup.

## API and product docs

- [API reference](api.md) — HTTP methods, routes, request fields, authentication, ownership, responses, and errors.
- [Product plan](product.md) — product scope and decisions.
- [Design system](design.md) — visual rules, tokens, and responsive layout.
- [Phase 3 editor notes](docs/phase-3-editor.md) — editor architecture and runtime requirements.
- [Backlog](todo.md) — planned product work.

Update `api.md` in the same change whenever an HTTP endpoint is added, changed, or removed. Group entries under their actual HTTP method and document auth/ownership, request fields, success response, and errors.

## Development checks

```sh
npm run check
npm run build
npm run e2e
```

`npm run check` runs ESLint, TypeScript, and the Node test suite. Playwright browser tests need Chromium and a local server on `127.0.0.1:3123`. Authenticated Firebase journeys need the Auth and Firestore emulators:

```sh
export NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1
npm run build
npx firebase-tools@15.39.0 emulators:exec --only auth,firestore --project demo-twinkle "npm run e2e"
unset NEXT_PUBLIC_USE_FIREBASE_EMULATORS
npm run build
```

Keep the emulator flag enabled for both the build and test command. Never deploy a build configured for emulators. `CHROME_BIN` can point Playwright to an installed compatible Chromium browser.

## Repository map

- `src/app` — Next.js routes, API handlers, layout, and global design tokens.
- `src/features` — account, ideas, projects, media, and editor code grouped by feature.
- `src/components/ui` — shared shadcn/ui primitives.
- `src/lib` — shared semantic color and utility bindings.
- `tests` — domain, API, Firestore-index, and browser coverage.

## Media and licenses

Twinkle's campaign and product artwork is original. The fitness demo adapts [Squats Wikipedia by CRiles23](https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Supporting images and the knee photo are from Unsplash and Pexels; see the [Unsplash license](https://unsplash.com/license) and [Pexels license](https://www.pexels.com/license/). shadcn/ui components are adapted under the [MIT license](docs/shadcn-license.txt).
