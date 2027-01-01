# EOG Cloudflare API Worker

This directory is the source of truth for the deployed `eog-api` Worker.

## Data handling rules

- `visitors` records are always OpenPGP-encrypted to the configured owner public key.
- Other records are OpenPGP-encrypted when explicitly marked sensitive or when recognised user-data fields are present.
- Ordinary `crawler`, `bots`, `errors` and `audit` records are batched into ZIP archives.
- Encrypted records are encrypted before entering the pending queue; their ZIP contains only PGP ciphertext files.
- After a ZIP is uploaded and its object is confirmed with S3 HEAD, the pending D1 rows are deleted. The uncompressed pending copies are not retained in the bucket.
- Raw tokens and credentials are rejected from archive records. Token reuse checks store only keyed HMAC-SHA-256 fingerprints in D1; raw token values are never persisted.
- Configuration and settings snapshots are not accepted as archive categories.
- The private key and passphrase are never configured on Cloudflare. Only the public key is stored in a Worker variable.

## Archive layout

- `everything/logs/<category>/YYYY/MM/DD/<batch-id>.zip` — ordinary JSONL records.
- `secure/<category>/YYYY/MM/DD/<batch-id>.zip` — ZIP containers holding individually PGP-encrypted records.

Each ZIP contains records under `records/`. The archive object is the only long-term copy written to Hugging Face. The D1 queue is temporary staging and is cleared only after upload and HEAD verification succeed.

## Token reuse

`POST /api/v1/tokens/check` accepts a token over HTTPS, computes an HMAC fingerprint using the Worker secret `EOG_TOKEN_HMAC_KEY`, and stores only the fingerprint, first/last seen times and count in D1. Fingerprints older than 90 days are removed by the scheduled handler. The token value is never written to logs or the bucket.

Token fingerprints are a duplicate-detection record, not authentication by themselves. The endpoint requires `EOG_INGEST_TOKEN`.

## API routes

- `GET /health`
- `GET /api/v1/status`
- `GET /api/v1/storage/status`
- `GET /api/v1/crypto/status`
- `POST /api/v1/archive/ingest` — requires `Authorization: Bearer <EOG_INGEST_TOKEN>`
- `POST /api/v1/archive/flush` — authenticated manual flush
- `GET /api/v1/archive/status` — authenticated queue status
- `POST /api/v1/tokens/check` — authenticated token fingerprint check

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
npm install
npm test
npm run build
```

The GitHub Actions build publishes a short-lived bundle branch named `eog-worker-build` for the connected deployment process. That branch contains only split, checksummed bundle parts and a manifest. Do not commit the public key or any secret into the source repository.

## Important hosting boundary

GitHub Pages does not expose its raw HTTP access logs to this Worker. The archive API only stores records submitted by trusted server-side components. To capture every request, including crawler and bot hits to the static site, EOG will eventually need to put the request path behind a Cloudflare Worker/proxy or another server-side edge. Browser JavaScript must never hold the archive-ingest token.
