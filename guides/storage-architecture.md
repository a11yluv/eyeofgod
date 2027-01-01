# EOG storage and archive architecture

## Classification

EOG separates durable archives from live anti-replay state.

| Information | Storage | Handling |
| --- | --- | --- |
| Ordinary crawler/bot/error/audit logs | Hugging Face EOGS | JSONL records in ZIP archives |
| Visitor records and records containing user data | Hugging Face EOGS | OpenPGP encrypted before entering the archive queue, then stored in ZIP containers containing only encrypted PGP files |
| Token reuse records | Cloudflare D1 | HMAC-SHA-256 fingerprints only; never the raw token |
| Configuration and settings | Not archived | Deliberately excluded |
| Credentials and raw tokens | Not archived | Rejected from archive payloads |

## OpenPGP ownership

The configured recipient is the owner public key with fingerprint:

`53164FE8C906C485A590FEC9FC639A010DBB2BE6`

The Worker encrypts with the public key. It does not receive, store, or derive the private key or its passphrase. Decryption happens separately under the owner's control.

A fingerprint mismatch disables sensitive archive ingestion rather than silently encrypting to a different key. Public-key rotation requires an explicit fingerprint update and a plan for retaining the old private key to decrypt historical archives.

## Archive lifecycle

1. A trusted server-side EOG component submits a record to the authenticated archive API.
2. The Worker rejects raw token/credential fields and determines whether the record is sensitive.
3. Visitor records and records with user-data fields are encrypted using OpenPGP immediately.
4. The pending record is held in D1. Sensitive queue payloads are already PGP ciphertext.
5. Every 15 minutes, the Worker batches records by category and sensitivity, writes a ZIP archive to Hugging Face, and includes a manifest containing per-entry SHA-256 checksums and byte lengths.
6. The Worker confirms the object with S3 HEAD and verifies the stored size (and returned SHA-256 metadata when supported). Only then are the corresponding D1 queue rows deleted. Failed uploads leave the queue rows for retry.
7. Each scheduled or manual flush outcome is recorded in D1 `archive_runs`; the authenticated archive-status endpoint reports pending counts and the last run.

Long-term bucket layout:

```text
EOGS/
├── everything/
│   └── logs/
│       ├── crawler/
│       ├── bots/
│       ├── errors/
│       └── audit/
└── secure/
    └── visitors/
        └── ... .zip
```

Other sensitive categories use the same `secure/<category>/` prefix. ZIP files contain `records/<random-id>.jsonl` for ordinary records, or `records/<random-id>.pgp` for sensitive records. No loose uncompressed archive copy is uploaded.

## Token deduplication

The token-check API computes:

`HMAC-SHA-256(EOG_TOKEN_HMAC_KEY, token)`

Only that keyed fingerprint, first-seen time, last-seen time and use count are stored in D1. Raw token values are never written to D1, ZIP archives, PGP files or application logs. Fingerprints are retained for 90 days by default and then pruned by the scheduled Worker.

This is a replay/deduplication index, not a substitute for authentication or a server-side verification protocol.

## API trust boundary

Archive ingestion and token checks require the server-side secret `EOG_INGEST_TOKEN`. It must never be included in GitHub Pages HTML or JavaScript. CORS is only a browser policy and is not authentication.

GitHub Pages cannot expose its raw HTTP request logs to a separate Worker. The API can archive records sent by trusted server-side components, but complete visitor/crawler/bot access logs will require placing the relevant EOG request path behind a Cloudflare Worker/proxy. That integration is a separate rollout.

## Server-side integration

A dependency-free Fetch client is provided in `cloudflare-worker/client/`, with TypeScript declarations and tests. Use it only from a trusted server-side component. Never expose `EOG_INGEST_TOKEN` to public HTML or browser JavaScript. See the [API integration guide](api-reference.md) and [OpenAPI contract](../cloudflare-worker/openapi.yaml).

## Operational limits

The current Worker batches at most 100 records and 256 KiB of queued payload per ZIP, using low-cost compression. This bounds archive creation within Worker memory and CPU budgets. A single oversized record is rejected. Archives are not accumulated to 1 GB in memory; large histories are split into multiple independently verifiable ZIP files.
