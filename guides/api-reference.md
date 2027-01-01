# EOG API integration

The EOG API is a server-side service. It is not a browser telemetry endpoint and it must never receive its ingestion credential from GitHub Pages JavaScript.

## Quick start

The lightweight client lives at `cloudflare-worker/client/`. It uses the Fetch API and has no runtime dependencies.

```js
import { createEogClient } from "./cloudflare-worker/client/index.js";

const eog = createEogClient({
  baseUrl: "https://eog-api.eyeofgods.workers.dev",
  token: process.env.EOG_INGEST_TOKEN,
});

await eog.ingest({
  category: "crawler",
  data: { path: "/robots.txt", method: "GET", status: 200, durationMs: 15 },
});
```

For a Cloudflare Worker server component, pass the secret binding from the server environment:

```js
import { createEogClient } from "./client/index.js";

export default {
  async fetch(request, env) {
    const eog = createEogClient({ token: env.EOG_INGEST_TOKEN });
    await eog.ingest({
      category: "audit",
      data: { event: "trusted-proxy-request", method: request.method },
    });
    return new Response("ok");
  },
};
```

The code above is an integration example only. Do not copy it into the public GitHub Pages runtime. Never add the token to HTML, CSS, browser JavaScript, a query string, or a public repository.

## API routes

The canonical machine-readable contract is [`cloudflare-worker/openapi.yaml`](../cloudflare-worker/openapi.yaml).

| Route | Purpose | Authentication |
| --- | --- | --- |
| `GET /health` | Worker health and version | Public |
| `GET /api/v1/status` | Non-secret configuration/capabilities | Public |
| `GET /api/v1/storage/status` | Hugging Face S3 listing probe | Public |
| `POST /api/v1/storage/verify` | Temporary S3 PUT/HEAD/GET/DELETE integrity check with cleanup | Bearer token |
| `GET /api/v1/crypto/status` | Validate recipient key and fingerprint | Public |
| `GET /api/v1/archive/status` | Queue counts and last flush result | Bearer token |
| `POST /api/v1/archive/ingest` | Queue a single record | Bearer token |
| `POST /api/v1/archive/flush` | Trigger a flush immediately | Bearer token |
| `POST /api/v1/tokens/check` | HMAC token reuse check | Bearer token |

Use `await eog.verifyStorage()` from a trusted server component to validate object upload, HEAD metadata, downloaded content SHA-256 and cleanup against the private Hugging Face bucket. It writes a small random, non-sensitive object and deletes it before reporting success. This diagnostic requires the server-side bearer token.

The client deliberately does not retry POST operations automatically. A caller must decide how to handle ambiguous network failures so it does not accidentally duplicate an ingestion event or increment a token reuse counter twice.

## Record schema

Supported categories are `visitors`, `crawler`, `bots`, `errors` and `audit`. Visitor records are always encrypted to the configured PGP recipient. Other categories are encrypted when explicitly marked sensitive or when recognised user-data fields are present.

The `data` member must be an object. Keep event payloads structured and small. The current request limit is 64 KiB; a queued record larger than that is rejected.

## Privacy and field classification

Fields containing email, IP address, user identity, phone/address, User-Agent, session/device identifiers, URL/referrer/query or request headers make the full record PGP-encrypted before it is written to D1.

Raw tokens, EOG clearance query values, proof values, API keys, passwords, authorization/cookie values, JWT-looking values, Bearer credentials and private-key blocks are rejected. This is a defensive classifier, not general-purpose DLP: do not submit secrets in free-text fields. Never log raw request bodies or authorization headers.

Configuration and settings snapshots are deliberately not valid archive categories.

## Delivery and recovery

Ingestion stores the encrypted/plain record in D1 staging. A 15-minute Cron Trigger builds ZIP archives, uploads them to the private Hugging Face EOGS bucket, checks the stored object size and available SHA-256 metadata, then deletes staged rows only after verification succeeds.

Each ZIP contains `manifest.json` with a SHA-256 checksum and byte length for every record entry. The authenticated archive-status endpoint reports pending counts and the latest scheduled/manual flush outcome. Failed archive uploads leave their queue rows available for the next attempt.

The D1 `archive_runs` table retains the last 30 days of run outcomes. Token fingerprints are retained for 90 days. Raw tokens are never written to D1 or the bucket.

## Operational boundary

GitHub Pages cannot provide raw request logs to the EOG API. Full visitor, crawler and bot access logging requires a trusted edge proxy or server component to submit events. The current client SDK is the safe integration surface for such server-side components; it does not turn the existing static Pages host into a request-time server.
