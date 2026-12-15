# Twinkle engineering rules

Read README.md, product.md and design.md before changing this repository. These rules apply to every feature.

## Structure and naming

- Keep Next App Router files thin. Own business logic, validation, UI and tests by feature. Shared primitives live in src/components/ui. Shared utilities must be genuinely domain independent.
- Use strict TypeScript. Use PascalCase for components and types, camelCase for functions and values, kebab-case for file names and verb-led names for actions. Prefer explicit types at boundaries. Ban implicit any, unsafe casts, silent error suppression and undocumented lint exceptions.
- Default to server components. Isolate interactive controls and browser APIs behind small client boundaries. Never import privileged SDKs into client code. Use the Firebase Web SDK for owner-scoped profile access.
- Keep catalog data in one place. Never duplicate prices in components or trust totals, roles or purchase state from storage or requests.

## API documentation

- Update the root [api.md](api.md) in the same change whenever you add, change or remove an HTTP endpoint. Group endpoints by their actual HTTP method and use the method and path in each endpoint heading. Use `PATCH` for a partial update and `PUT` for a full replacement.
- For each endpoint, document its purpose, authentication or ownership rules, request fields, success response and error statuses. Add examples when they clarify the contract.

## Visual discipline

- Use shadcn/ui first. Adapt components through shared variants. Preserve Radix keyboard navigation, focus trapping, labels and accessible names.
- Load only Manrope and Inter, once in the root layout via next/font. Never install fonts separately, add font packages, insert external font tags, or define feature-specific font stacks.
- All interface colors originate in src/app/globals.css. Use semantic Tailwind tokens or globalColors from src/lib/colors.ts. Never use palette utilities such as gray-300, white or black, arbitrary color values, or raw hex/RGB in components. The isolated favicon must match the brand token.
- Respect the 1160 px grid, square controls, restrained typography and reduced-motion settings. Keep the three primary navigation links. Check small screens and long names. Use loading, empty, error and success states where appropriate.
- Use original assets and copy. Label future features, samples and estimates accurately. Do not invent customers, performance data or creator claims.

## Security and privacy

- Never commit credentials, private media, service account files, .env.local or generated output. Maintain .env.example with empty values. Only public web configuration may use NEXT_PUBLIC_.
- Validate untrusted data with Zod at the boundary. Deny access by default. Check identity and document ownership in Firestore rules and independently on privileged server paths. A client redirect or guest flag is never authorisation.
- Keep guest profiles in session storage. Keep uploaded footage local until the user explicitly chooses a documented transfer. Revoke object URLs on replacement and unmount. Never log user notes, tokens, transcripts, images or raw provider errors.
- Verify payment signatures, currency, amount, customer and project before any future grant. Make retries idempotent. Apply file limits, quotas and rate controls before adding expensive operations.
- Do not add CI, Docker, deployment automation, live billing, analytics or external publishing without a scope change.

## Definition of done

Run npm run check, npm run build and npm run e2e. Add regression tests for changed behaviour and permission boundaries. Verify account recovery and owner isolation when modifying auth or rules. Review git diff, responsive states and keyboard-only operation. Document environment changes and any verification gaps. Commit only intentional files.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
