# Phase 1 system design · Saved projects

The server-side project APIs are implemented. See [api.md](../api.md) for the request contracts. Studio integration remains a separate step.

## Runtime configuration

Project storage uses Firebase Admin with Google Application Default Credentials and the existing Firebase project ID. Configure a least-privilege runtime identity with Firestore data access. On Vercel, configure Google Cloud workload identity federation and supply the resulting credentials through ADC. Verify the credential integration in the target runtime before enabling writes. Local development can use the Firebase emulators with `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1`.

Deploy the reviewed Firestore rules and indexes to the intended dedicated project. Enable the `expiresAt` TTL policy for `projectOperations` receipts if it is not enabled by the index deployment. The project collections remain denied to direct client access. Receipt expiration is asynchronous, so clients should use a new idempotency key for each new operation.

A signed-in creator can save the studio's current reel brief, reopen it after refresh or on another device, and organize it from Projects. Save the script, shots, directions, caption language and selected reference. Footage and browser file handles stay on the device. Uploads, processing jobs and timeline revisions enter in later phases.

## Request path

```mermaid
flowchart LR
    UI[Studio and Projects] --> API[Next.js route handlers]
    API --> Auth[Existing Firebase identity verification]
    API --> Projects[Project service]
    Projects --> Store[Owner-scoped Firestore queries and transactions]
```

Reuse the Firebase bearer token and existing API session cookie. Share the token extraction and Firebase identity lookup with account routes so project requests derive the UID without fetching a profile. Route handlers authenticate, validate with strict Zod schemas and map errors. Keep business rules and Firestore access in `src/features/projects`, with thin routes under `src/app/api`. Adapt the studio's existing `ReelBrief` to the saved schema and keep pending edits in the editor if a save fails.

## Firestore model

| Path | Stored fields |
| --- | --- |
| `accounts/{uid}/projects/{projectId}` | Random ID in the path, title, normalized title, project type, status, nullable folder ID, bounded brief, schema version, write version, and server timestamps. The path identifies the owner. |
| `accounts/{uid}/projectFolders/{folderId}` | Name, normalized name, display order, project count, write version and server timestamps. |
| `accounts/{uid}/projectOperations/{operationId}` | Idempotency key hash, validated request hash, result ID and expiry. Keep brief content out of receipts. |

Create projects lazily on the creator's first save. Keep list responses to summaries. Store a bounded brief in the project document and exempt the brief payload from indexing. Keep project IDs stable so later phases can add assets, jobs and immutable timeline revisions under the same project. Phase 1's write version tracks concurrent metadata edits.

## API and consistency

The [Phase 1 backlog](../todo.md#1-saved-projects) lists all ten routes. The initial implementation starts with four.

| Route | Behavior |
| --- | --- |
| `POST /api/projects` | Create a blank project or save a brief. Return `201`, project ID and its `ETag`. |
| `GET /api/projects` | Return project summaries and an opaque `nextCursor`. Start with 20 per page and cap at 50. |
| `GET /api/projects/{projectId}` | Return the saved brief and metadata with an `ETag`. |
| `PATCH /api/projects/{projectId}` | Update supplied fields. Require `If-Match` and compare it inside the transaction. Return `428` if missing or `412` if stale so the editor can keep the unsaved draft and reload the server version. |

- **Listing.** Query the verified caller's project collection using committed Firestore indexes. Sort recent results by `updatedAt` and document ID, and title results by normalized title and document ID. Bind and validate cursors against the sort and filters. Start search with a normalized title prefix in title order. [Firestore query cursors](https://firebase.google.com/docs/firestore/query-data/query-cursors)
- **Retryable writes.** Require an `Idempotency-Key` for create, folder create and duplicate. Write the receipt and resource in the same transaction. During the receipt window, a retry with matching input resolves to the same resource. Return `409` if the input changed. A retry after the resource was deleted returns `404` without recreating it.
- **Folders.** Keep a count of assigned projects, including archived ones. Validate the target folder and update counts in the same transaction as project moves, copies and deletes. Use a proposed cap of 100 projects per folder so deleting a folder can clear its assignments and remove the folder atomically. [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions)
- **Project lifecycle.** Archive and restore through `PATCH`. Duplicate copies the current saved brief into a new draft with its own ID. Delete removes the project and adjusts its folder count transactionally. Repeated deletes return `204`. Add deletion state and media cleanup in Phase 2 before projects can hold uploads.

## Security and deployment

- **Ownership.** Build all document paths and queries from the verified Firebase UID. Validate project and folder IDs as single path segments. Return `404` for an inaccessible project or folder and `401` for an invalid session. Reject unknown fields and derive versions and timestamps on the server.
- **Firestore access.** Use the Firebase Admin SDK only in server-side project code. Keep project collections denied to direct client reads and writes through Firestore rules. Admin access bypasses those rules, so every repository operation receives the verified owner scope. Keep the existing Firebase Web SDK profile flow. [Firestore security rules](https://firebase.google.com/docs/firestore/security/get-started)
- **Request boundaries.** Apply same-origin checks to cookie-authenticated mutations and `Cache-Control: no-store` to private responses. Limit JSON request bodies before parsing, with a proposed 64 KiB cap and field-level bounds. Validate references as HTTPS links for display. Keep tokens, script text, notes and provider errors out of logs. Return stable error codes and apply per-user rate limits through shared state so limits work across instances.
- **Server identity.** Run the first slice with Firebase emulators. For production, use Vercel OIDC to obtain short-lived Google Cloud credentials for a dedicated runtime service account, with Firestore data access and no project administration. Bind trust to the intended project and environment and isolate previews from production. Configure and verify federation before enabling writes. [Vercel and Google Cloud federation](https://vercel.com/docs/oidc/gcp)

## Build and verify

1. Implement the four core endpoints and connect **Save project** and **Open project** to the existing studio. Verify the brief survives refresh and opens in a second session.
2. Add project deletion, duplication, folders, archive and restore, and indexed filters. Check stable pagination for tied timestamps, retrying concurrent creates, stale draft saves, and folder deletion racing with a move.
3. Test with two Firebase users through both the HTTP API and direct Firestore client access. Cover cross-account reads, lists, copies, moves and deletes, direct Firestore project access, and forged owner fields. Run the emulator browser suite and document each shipped endpoint in [api.md](../api.md).
