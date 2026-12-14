# Twinkle

A web studio for people who film their own Reels and Shorts. Start with a four-question creator profile, choose a spoken or silent shot list, and preview up to six local clips.

[Product decisions](product.md) · [Design system](design.md) · [Contributor rules](AGENTS.md)

![Twinkle landing page](docs/home.png)

## Run locally

Use Node.js 24 and npm. From a checkout of this repository run

```sh
npm ci
npm run dev
```

Open [Twinkle](http://127.0.0.1:3000). No separate font installation is required. Next serves the bundled, licensed Manrope and Inter Latin variable fonts locally. No font network request is needed at build time.

For a quick tour, open Pricing, turn off Smart cuts, choose Single and continue as a guest. Pick Fitness and Silent vlog. Switch “No talking today” off in the studio to see the directions change. Open Plan to see the estimate. Use Add footage to preview clips. Leaving the page releases those files.

## Current scope

| Entry point | Behaviour |
| --- | --- |
| `/`, `/use-case` | Responsive marketing pages, mobile menu and expandable guide |
| `/pricing` | Six independent feature switches and three usage packs. Selection stays in this tab |
| `POST /api/quote` | Server validation and INR estimate from the shared catalog |
| `/tools` | Placeholder for future free utilities |
| `/login`, `/signup` | Firebase email and password, recovery and a separate guest path |
| `/onboarding` | Four questions, also used to edit the profile |
| `/dashboard` | Personalised rule-based shot list, profile, pricing estimate and local playback |

This release stops at the studio foundation. AI research, recording, automated editing, cloud video storage, rendered exports, paid entitlements and checkout remain planned. The first video offer describes launch pricing. Nobody is charged.

## Connect Firebase

1. Register a web app in a dedicated Firebase project. Enable Email/Password in Authentication and create a Firestore database in production mode.
2. Copy `.env.example` to `.env.local`. Fill the four public web app values from Project settings. Keep service account credentials outside the repository. Configure the host used for password reset links under Authentication → Authorized domains.
3. Review [firestore.rules](firestore.rules) before deploying to the intended project. The file is a complete ruleset. Do not replace a shared project's policies without merging and testing them first.
4. With a signed-in Firebase CLI, run `firebase deploy --only firestore:rules --project YOUR_DEDICATED_PROJECT_ID`. Restart the development server or rebuild after changing public config.
5. Verify account creation, refresh persistence, sign-out, password recovery and a second account denied access to the first profile. The web config is public. Access is enforced by Firebase Auth and Firestore rules.

The guest path never creates a Firebase identity. The guest profile and pricing estimate use session storage. Signed-in profiles use `profiles/{uid}`. Native Firestore access plus Zod validation keeps the data model small. There is no ORM or privileged server SDK. Future private API routes must verify ID tokens before reading user data.

## Verify changes

```sh
npm run check
npm run build
npx playwright install chromium
npm run e2e
```

The browser suite starts the production build on 127.0.0.1 port 3123. Set CHROME_BIN to use an existing compatible browser. Screenshots go to the ignored test-results directory. Use `npm start` for a production server after building.

## Source map

- **src/app** owns routing, metadata, the quote endpoint and global tokens.
- **src/features** contains account, marketing, pricing and studio behaviour.
- **src/components/ui** contains the local shadcn/ui component sources. Shared branding lives one level up.
- **src/lib** contains the semantic color bindings and class name utility.
- **tests** covers domain validation, token consistency and complete browser journeys.

## Artwork and dependencies

The alpine landscape and phone cutout are original generated campaign artwork. The supporting [hike](https://images.unsplash.com/photo-1551632811-561732d1e306), [fitness](https://images.unsplash.com/photo-1538805060514-97d9cc17730c) and [city](https://images.unsplash.com/photo-1519501025264-65ba15a82390) images are from Unsplash. See the [Unsplash license](https://unsplash.com/license). The [shadcn/ui](https://github.com/shadcn-ui/ui) primitives are adapted from its New York registry under the [MIT license](docs/shadcn-license.txt).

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
