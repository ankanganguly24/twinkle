# Twinkle

A web studio for first-time fitness creators. Plan a spoken or silent fitness short, record a local take or preview up to six clips, and draft instructions for a future edit.

[Product decisions](product.md) · [Design system](design.md) · [Contributor rules](AGENTS.md)

![Twinkle landing page](docs/home.png)

## Run locally

Use Node.js 24 and npm. From a checkout of this repository run

```sh
npm ci
npm run dev
```

Local development uses the same configured Firebase project as production. Set the four public web app values in `.env.local`, then configure Google Application Default Credentials for the server-side project API. You can run `gcloud auth application-default login` with an account that has access to the Firebase project, or set `GOOGLE_APPLICATION_CREDENTIALS` to a service account key stored outside the repository. Open [Twinkle](http://127.0.0.1:3000). No separate font installation is required. Next serves the bundled, licensed Manrope and Inter Latin variable fonts locally. No font network request is needed at build time.

Private uploads, phone pairing and link imports require an UploadThing app that supports private files. Set `UPLOADTHING_TOKEN` and `UPLOADTHING_PRIVATE_ENABLED=1` on the server only after verifying that the app supports private ACLs. Link imports also require `MEDIA_IMPORT_HOSTS`. Public uploads use the separate `UPLOADTHING_PUBLIC_ENABLED` flag and require the creator to opt in for each file.

For a production build, set `TWINKLE_SITE_URL` to the public origin (for example, `https://example.com`) so social previews use the right image URL. On Vercel, the production project URL is used when this value is empty.

For a quick tour, connect Firebase, choose **Try a shot plan**, create an account and pick Fitness. In the studio, choose **Help me find an idea**, **Record**, or **Upload**. In a supported browser, Record requests camera and microphone access only after you enable it. Recordings and uploads are held in the page and released when you leave the studio.

## Current scope

| Entry point | Behaviour |
| --- | --- |
| \`/\`, \`/use-case\` | Fitness examples, audible before-and-after demo, sample timed visual and challenge brief |
| \`/pricing\` | Normal (₹400/month) and Creator (₹800/month), without checkout |
| \`POST /api/quote\` | Legacy estimate endpoint, retained for existing clients |
| \`/tools\` | Placeholder for future free utilities |
| \`/login\`, \`/signup\` | Firebase email and password and recovery |
| \`/onboarding\` | Four questions, also used to edit the profile |
| \`/dashboard\` | Setup-aware shot plans with optional OpenRouter generation, local recording and clip preview |
| \`/dashboard/ideas\` | Reviewed references, optional YouTube short-form search, and creator-note-based inspiration from public Shorts or Reels |

Automatic editing, challenge progress, finished video exports, checkout and paid entitlements remain planned. The sample MP4 on the homepage is a manually assembled demo.

AI idea generation is opt-in and uses OpenRouter's paid \`openai/gpt-4.1-mini\` model with short responses and server-side daily limits. Add \`OPENROUTER_API_KEY\` to the server environment to enable it. Provider calls also require the Firebase Admin credentials described above so Twinkle can enforce quotas. Add \`YOUTUBE_API_KEY\` to enable official YouTube searches. YouTube's \`videoDuration=short\` filter means videos shorter than four minutes; it does not certify that each result is a YouTube Short. Twinkle embeds eligible results and never downloads them. For Instagram, discovery is limited to public links supplied by the creator. The inspiration flow uses the creator's notes and does not fetch, watch or send the linked video to OpenRouter. Discovery fetches recent popular videos from YouTube and uses paid Perplexity Decider V1.2 to rank up to ten results. The ranker receives the keyword, niche and public candidate metadata. When ranking is unavailable, the app displays YouTube's view order.

## Connect Firebase

1. Register a web app in a dedicated Firebase project. Enable Email/Password in Authentication and create a Firestore database in production mode.
2. Copy `.env.example` to `.env.local`. Fill the four public web app values from Project settings. Keep service account credentials outside the repository. Configure the host used for password reset links under Authentication → Authorized domains.
3. Review [firestore.rules](firestore.rules) before deploying to the intended project. The file is a complete ruleset. Do not replace a shared project's policies without merging and testing them first.
4. With a signed-in Firebase CLI, run `firebase deploy --only firestore:rules --project YOUR_DEDICATED_PROJECT_ID`. Restart the development server or rebuild after changing public config.
5. Verify account creation, refresh persistence, sign-out, password recovery and a second account denied access to the first profile. The web config is public. Access is enforced by Firebase Auth and Firestore rules.

Previously created guest sessions and saved estimates remain in session storage. Signed-in profiles use `profiles/{uid}`. The [API reference](api.md) covers every endpoint, including Firebase authentication and the owner-scoped profile read. The auth API uses the Firebase web app configuration and requires no service account.

## Verify changes

```sh
npm run check
npm run build
npx playwright install chromium
npm run e2e
```

The browser suite starts the production build on 127.0.0.1 port 3123. Set CHROME_BIN to use an existing compatible browser. Screenshots go to the ignored test-results directory. Use `npm start` for a production server after building.

## Source map

- **src/app** owns routing, metadata, API entry points and global tokens.
- **src/features** contains account, marketing, pricing and studio behaviour.
- **src/components/ui** contains the local shadcn/ui component sources. Shared branding lives one level up.
- **src/lib** contains the semantic color bindings and class name utility.
- **tests** covers domain validation, token consistency and complete browser journeys.

## Artwork and dependencies

The alpine landscape and phone cutout are original generated campaign artwork. The supporting [hike](https://images.unsplash.com/photo-1551632811-561732d1e306), [fitness](https://images.unsplash.com/photo-1538805060514-97d9cc17730c) and [city](https://images.unsplash.com/photo-1519501025264-65ba15a82390) images are from Unsplash. See the [Unsplash license](https://unsplash.com/license). The [shadcn/ui](https://github.com/shadcn-ui/ui) primitives are adapted from its New York registry under the [MIT license](docs/shadcn-license.txt).

The fitness demo adapts [Squats Wikipedia by CRiles23](https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm). The two MP4s and their poster are distributed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The original demo excerpt is cropped and transcoded. The edited version also removes the opening setup and adds timed text, a still from the source, and a Twinkle demonstration score. The [bandaged-knee photo by cottonbro studio](https://www.pexels.com/photo/hands-applying-adhesive-plaster-on-the-knee-6188612/) is resized and transcoded under the [Pexels license](https://www.pexels.com/license/).

The fitness shot plan uses Pexels stills from [SHVETS production](https://www.pexels.com/photo/low-angle-shot-of-a-person-tying-her-shoelaces-8007594/), [Andrea Piacquadio](https://www.pexels.com/photo/serious-young-male-athlete-resting-on-mat-during-training-in-modern-gym-3931104/), and [Ivan S](https://www.pexels.com/photo/man-sitting-on-the-floor-and-tying-his-shoes-4164651/).

## Local Firebase integration tests

To exercise registration and Firestore rules without a cloud account, use JDK 21 or later, Firebase CLI 15 and Chromium. Install the test browser first. In a POSIX shell run

```sh
export NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1
npm run build
npx firebase-tools@15.39.0 emulators:exec --only auth,firestore --project demo-twinkle "npm run e2e"
unset NEXT_PUBLIC_USE_FIREBASE_EMULATORS
npm run build
```

In PowerShell use `$env:NEXT_PUBLIC_USE_FIREBASE_EMULATORS="1"` and `Remove-Item Env:NEXT_PUBLIC_USE_FIREBASE_EMULATORS` for the two environment commands. Keep the variable set for both the build and the test command. The suite uses generated example.test identities and checks sign-up, reloading a saved profile, sign-out, sign-in, a password reset request, invalid profile fields and cross-account read/write denial.

For interactive development, run `npx firebase-tools@15.39.0 emulators:start --only auth,firestore --project demo-twinkle` alongside the app with the flag set. This configuration uses fixed local endpoints and the demo project. Never deploy an emulator build.
