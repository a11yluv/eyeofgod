# EOG Cloudflare API Worker

This directory is the source of truth for the deployed `eog-api` Worker.

## Data handling rules

- `visitors` records are always OpenPGP-encrypted to the configured owner public key.
- Other records are OpenPGP-encrypted when explicitly marked sensitive or when recognised user-data fields are present.
- Ordinary `crawler`, `bots`, `errors` and `audit` records are batched into ZIP archives.
- Encrypted records are encrypted before entering the pending queue; their ZIP contains only PGP ciphertext files.
- Every ZIP contains `manifest.json` with each entry's byte length and SHA-256 checksum. After upload, the Worker checks the object with S3 HEAD and verifies the stored byte length (and returned SHA-256 metadata when supported) before deleting the staged D1 rows. The uncompressed pending copies are not retained in the bucket.
- Raw tokens, EOG clearance query values, proof values, API keys, passwords, authorization/cookie values, JWT-looking values, Bearer credentials and private-key blocks are rejected from archive records. Sensitive user fields, URL/referrer/query fields and request headers trigger PGP encryption. Token reuse checks store only keyed HMAC-SHA-256 fingerprints in D1; raw token values are never persisted.
- Configuration and settings snapshots are not accepted as archive categories.
- The private key and passphrase are never configured on Cloudflare. Only the public key is stored in a Worker variable.

## Archive layout

- `everything/logs/<category>/YYYY/MM/DD/<batch-id>.zip` — ordinary JSONL records.
- `secure/<category>/YYYY/MM/DD/<batch-id>.zip` — ZIP containers holding individually PGP-encrypted records.

Each ZIP contains `manifest.json` and record entries under `records/`. The manifest contains a checksum and byte count for each entry; PGP records remain encrypted within the ZIP. The archive object is the only long-term copy written to Hugging Face. The D1 queue is temporary staging and is cleared only after upload and HEAD size verification succeeds.

## Token reuse

`POST /api/v1/tokens/check` accepts a token over HTTPS, computes an HMAC fingerprint using the Worker secret `EOG_TOKEN_HMAC_KEY`, and stores only the fingerprint, first/last seen times and count in D1. Fingerprints older than 90 days are removed by the scheduled handler. The token value is never written to logs or the bucket.

Token fingerprints are a duplicate-detection record, not authentication by themselves. The endpoint requires `EOG_INGEST_TOKEN`.

## API routes

- `GET /health`
- `GET /api/v1/status`
- `GET /api/v1/storage/status` — read-only Hugging Face S3 listing check
- `POST /api/v1/storage/verify` — authenticated temporary PUT/HEAD/GET/DELETE round-trip with read-back checksum and cleanup
- `GET /api/v1/crypto/status`
- `POST /api/v1/archive/ingest` — requires `Authorization: Bearer <EOG_INGEST_TOKEN>`
- `POST /api/v1/archive/flush` — authenticated manual flush
- `GET /api/v1/archive/status` — authenticated queue counts and last flush outcome
- `POST /api/v1/tokens/check` — authenticated token fingerprint check

The storage round-trip route requires the same bearer token as archive ingestion. It creates a random, non-sensitive probe object under `_eog-healthchecks/`, verifies the object size and downloaded SHA-256, and deletes it immediately. The route fails when cleanup cannot be confirmed.

The ingest API is intended for trusted server-side EOG components. Do not put `EOG_INGEST_TOKEN` into GitHub Pages JavaScript or any browser bundle. CORS is not authentication.

## Required Worker secrets

- `HF_S3_ACCESS_KEY_ID`
- `HF_S3_SECRET_ACCESS_KEY`
- `EOG_INGEST_TOKEN`
- `EOG_TOKEN_HMAC_KEY`

The public `EOG_PGP_PUBLIC_KEY` is stored as a private Worker variable (not a secret). The expected public-key fingerprint is pinned in `wrangler.jsonc`.

## Build and tests

Run with Node.js 22:

```sh
npm ci
npm run check
npm test
npm run build
```

The GitHub Actions build uses a committed `package-lock.json`, runs `npm audit`, checks syntax and executes the Worker/client unit tests. It publishes a short-lived bundle branch named `eog-worker-build` for the connected deployment process. That branch contains only split, checksummed bundle parts and a manifest. Do not commit the public key or any secret into the source repository.

## Important hosting boundary

GitHub Pages does not expose its raw HTTP access logs to this Worker. The archive API only stores records submitted by trusted server-side components. To capture every request, including crawler and bot hits to the static site, EOG will eventually need to put the request path behind a Cloudflare Worker/proxy or another server-side edge. Browser JavaScript must never hold the archive-ingest token.

## Server-side client

The dependency-free Fetch client is available at `client/index.js`, with TypeScript declarations at `client/index.d.ts`. It provides health/status reads plus authenticated `verifyStorage`, `ingest`, `checkToken`, `archiveStatus` and `flushArchives` operations. It never retries mutating POST requests automatically. See [the API integration guide](../guides/api-reference.md) and the [OpenAPI contract](openapi.yaml).

## Operational history

D1 stores scheduled/manual archive flush outcomes in `archive_runs`. The latest result and pending queue counts are available through the authenticated archive status endpoint. Run history is pruned after 30 days; token fingerprints are pruned after 90 days.


## Per-user appearance themes

- Browser users create a random 256-bit device capability key. Only its HMAC-SHA-256 owner hash appears in object paths; the raw key and personal identifiers are never uploaded or logged.
- `GET /api/v1/themes` and `PUT /api/v1/themes` use the `X-EOG-Theme-Key` capability header, separate from the archive-ingest bearer token.
- The API accepts only theme mode, black/white background, name, hex accent and saved-theme list. Payloads are limited to 32 KiB and 40 writes per device key per hour.
- Current profiles live at `everything/peruserthemes/users/<owner-hash>/current.json`; older snapshots live under `everything/peruserthemes/versions/`.
- Theme JSON is deliberately **not OpenPGP-encrypted by EOG**. It contains appearance preferences only, not names, emails, tokens, IP addresses or browser identifiers. The bucket itself remains private.
- When active data reaches 1 GiB, older revisions are batched into verified ZIP files under `everything/peruserthemes/archives/`. Each archive contains a SHA-256 manifest. Source revisions are removed only after upload and HEAD verification; failed deletes are retried. Current per-user profiles are never archived or removed.
- Compaction runs after saves and during scheduled maintenance. Other bucket prefixes and existing encrypted logs are untouched.


## Per-user appearance themes

- Browser users create a random 256-bit device capability key. Only its HMAC-SHA-256 owner hash appears in object paths; the raw key and personal identifiers are never uploaded or logged.
- `GET /api/v1/themes` and `PUT /api/v1/themes` use the `X-EOG-Theme-Key` capability header, separate from the archive-ingest bearer token.
- The API accepts only theme mode, black/white background, name, hex accent and saved-theme list. Payloads are limited to 32 KiB and 40 writes per device key per hour.
- Current profiles live at `everything/peruserthemes/users/<owner-hash>/current.json`; older snapshots live under `everything/peruserthemes/versions/`.
- Theme JSON is deliberately **not OpenPGP-encrypted by EOG**. It contains appearance preferences only, not names, emails, tokens, IP addresses or browser identifiers. The bucket itself remains private.
- When active theme data reaches 1 GiB, older revisions are batched into verified ZIP files under `everything/peruserthemes/archives/`. Each archive contains a SHA-256 manifest. Source revisions are removed only after upload and HEAD verification; failed deletes are retried. Current per-user profiles are never archived or removed.
- Compaction runs after saves and during scheduled maintenance. Other bucket prefixes and existing encrypted logs are untouched.
