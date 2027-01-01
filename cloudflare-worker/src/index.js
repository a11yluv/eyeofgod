import * as openpgp from "openpgp";
import { strToU8, zipSync } from "fflate";

const SERVICE = "eye-of-god-api";
const VERSION = "1.0.3";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ARCHIVE_ROWS = 100;
const MAX_ARCHIVE_BATCH_BYTES = 256 * 1024;
const TOKEN_FINGERPRINT_RETENTION_DAYS = 90;
const CATEGORIES = new Set(["visitors", "crawler", "bots", "errors", "audit"]);
const FORBIDDEN_LOG_FIELD = /^(?:token|.*token.*|authorization|cookie|set-cookie|password|secret|private.?key|access.?key|secretaccesskey)$/i;
const SENSITIVE_FIELD = /^(?:email(?:address)?|ip(?:address)?|user(?:id|name)?|fullname|firstname|lastname|displayname|phone(?:number)?|address|useragent|deviceid|session(?:id)?|fingerprint|location|geolocation)$/i;

function json(body, status = 200, cors = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      ...cors,
    },
  });
}

function getCors(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return {};
  if (!env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN) return null;
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return bytesToHex(await crypto.subtle.digest("SHA-256", bytes));
}

async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );
  return bytesToHex(signature);
}

export async function hmacSha256(keyBytes, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  ));
}

async function constantTimeSecretMatch(provided, expected) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(left, right);
}

async function isAuthorized(request, env) {
  const header = request.headers.get("Authorization") || "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  return constantTimeSecretMatch(provided, env.EOG_INGEST_TOKEN);
}

async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  const declared = request.headers.get("Content-Length");
  if (declared && Number(declared) > maxBytes) {
    throw Object.assign(new Error("request_too_large"), { status: 413 });
  }

  if (!request.body) {
    throw Object.assign(new Error("missing_json_body"), { status: 400 });
  }

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;

  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw Object.assign(new Error("request_too_large"), { status: 413 });
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(merged));
  } catch (_) {
    throw Object.assign(new Error("invalid_json"), { status: 400 });
  }
}

export function inspectData(value, depth = 0) {
  if (depth > 12) {
    throw Object.assign(new Error("data_nesting_too_deep"), { status: 400 });
  }
  if (Array.isArray(value)) {
    let sensitive = false;
    for (const item of value) sensitive = inspectData(item, depth + 1) || sensitive;
    return sensitive;
  }
  if (value && typeof value === "object") {
    let sensitive = false;
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_LOG_FIELD.test(key.replace(/[-_]/g, ""))) {
        throw Object.assign(new Error("forbidden_log_field"), { status: 400 });
      }
      if (SENSITIVE_FIELD.test(key.replace(/[-_]/g, ""))) sensitive = true;
      sensitive = inspectData(child, depth + 1) || sensitive;
    }
    return sensitive;
  }
  return false;
}

async function loadRecipientKey(env) {
  if (!env.EOG_PGP_PUBLIC_KEY || !env.EOG_PGP_FINGERPRINT) {
    throw new Error("pgp_recipient_not_configured");
  }
  const key = await openpgp.readKey({ armoredKey: env.EOG_PGP_PUBLIC_KEY });
  const fingerprint = key.getFingerprint().toUpperCase();
  if (fingerprint !== env.EOG_PGP_FINGERPRINT.toUpperCase()) {
    throw new Error("pgp_recipient_fingerprint_mismatch");
  }
  return { key, fingerprint };
}

async function encryptForOwner(env, value) {
  const { key, fingerprint } = await loadRecipientKey(env);
  const message = await openpgp.createMessage({
    text: JSON.stringify(value),
  });
  const armored = await openpgp.encrypt({
    message,
    encryptionKeys: key,
    format: "armored",
  });
  return { armored, fingerprint };
}

function encodeRfc3986(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    "%" + char.charCodeAt(0).toString(16).toUpperCase()
  );
}

async function signS3(env, method, objectKey, body, extraHeaders = {}) {
  const endpoint = new URL(env.HF_S3_ENDPOINT);
  if (endpoint.protocol !== "https:" || !endpoint.hostname) {
    throw new Error("invalid_storage_endpoint");
  }
  const bucket = env.HF_S3_BUCKET;
  const region = env.HF_S3_REGION;
  const accessKeyId = env.HF_S3_ACCESS_KEY_ID;
  const secretAccessKey = env.HF_S3_SECRET_ACCESS_KEY;
  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new Error("storage_not_configured");
  }

  const url = new URL(endpoint.origin);
  const encodedKey = objectKey
    ? "/" + objectKey.split("/").map(encodeRfc3986).join("/")
    : "";
  url.pathname = "/" + encodeRfc3986(bucket) + encodedKey;

  let bodyBytes = new Uint8Array();
  if (body instanceof Uint8Array) bodyBytes = body;
  else if (body instanceof ArrayBuffer) bodyBytes = new Uint8Array(body);
  else if (typeof body === "string") bodyBytes = new TextEncoder().encode(body);
  else if (body != null) throw new Error("unsupported_s3_body_type");

  const payloadHash = await sha256Hex(bodyBytes);
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const headersToSign = {
    host: url.host.toLowerCase(),
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };

  for (const [name, value] of Object.entries(extraHeaders)) {
    headersToSign[name.toLowerCase()] = String(value).trim().replace(/\s+/g, " ");
  }

  const signedHeaderNames = Object.keys(headersToSign).sort();
  const canonicalHeaders = signedHeaderNames
    .map((name) => name + ":" + headersToSign[name] + "\n")
    .join("");
  const signedHeaders = signedHeaderNames.join(";");
  const canonicalRequest = [
    method,
    url.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = dateStamp + "/" + region + "/s3/aws4_request";
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const encoder = new TextEncoder();
  const kDate = await hmacSha256(encoder.encode("AWS4" + secretAccessKey), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, "s3");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = bytesToHex(await hmacSha256(kSigning, stringToSign));
  const authorization =
    "AWS4-HMAC-SHA256 Credential=" + accessKeyId + "/" + scope +
    ", SignedHeaders=" + signedHeaders +
    ", Signature=" + signature;

  const headers = new Headers({
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  });
  for (const [name, value] of Object.entries(extraHeaders)) headers.set(name, String(value));

  return fetch(url.toString(), {
    method,
    // Hugging Face GetObject responses may redirect to a CDN edge.
    // Mutating requests stay manual so a redirect cannot silently replay a write.
    redirect: method === "GET" ? "follow" : "manual",
    headers,
    body: method === "PUT" ? bodyBytes : undefined,
  });
}

async function signedListObjectsV2(env) {
  const endpoint = new URL(env.HF_S3_ENDPOINT);
  const url = new URL(endpoint.origin);
  url.pathname = "/" + encodeRfc3986(env.HF_S3_BUCKET);
  url.search = "list-type=2&max-keys=1";

  const payloadHash = await sha256Hex(new Uint8Array());
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeaders =
    "host:" + url.host.toLowerCase() + "\n" +
    "x-amz-content-sha256:" + payloadHash + "\n" +
    "x-amz-date:" + amzDate + "\n";
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "GET",
    url.pathname,
    "list-type=2&max-keys=1",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = dateStamp + "/" + env.HF_S3_REGION + "/s3/aws4_request";
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const encoder = new TextEncoder();
  const kDate = await hmacSha256(encoder.encode("AWS4" + env.HF_S3_SECRET_ACCESS_KEY), dateStamp);
  const kRegion = await hmacSha256(kDate, env.HF_S3_REGION);
  const kService = await hmacSha256(kRegion, "s3");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = bytesToHex(await hmacSha256(kSigning, stringToSign));
  const authorization =
    "AWS4-HMAC-SHA256 Credential=" + env.HF_S3_ACCESS_KEY_ID + "/" + scope +
    ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

  return fetch(url.toString(), {
    method: "GET",
    // The Hugging Face namespace gateway may redirect. The previous working
    // storage probe followed this redirect; keep ListObjectsV2 on that path.
    redirect: "follow",
    headers: {
      Authorization: authorization,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    },
  });
}

async function uploadArchive(env, category, encrypted, rows) {
  const files = {};
  for (const row of rows) {
    const extension = encrypted ? "pgp" : "jsonl";
    const content = encrypted ? row.payload : row.payload + "\n";
    files["records/" + row.id + "." + extension] = strToU8(content);
  }

  const archiveBytes = zipSync(files, { level: 1 });
  const ids = rows.map((row) => row.id);
  const batchId = (await sha256Hex(ids.join("\n"))).slice(0, 24);
  const createdAt = String(rows[0].created_at);
  const date = createdAt.slice(0, 10).split("-");
  const prefix = encrypted ? "secure" : "everything/logs";
  const objectKey = [
    prefix,
    category,
    date[0],
    date[1],
    date[2],
    batchId + ".zip",
  ].join("/");

  const put = await signS3(env, "PUT", objectKey, archiveBytes, {
    "Content-Type": "application/zip",
  });
  if (!put.ok) {
    await put.body?.cancel();
    throw new Error("archive_upload_failed");
  }
  await put.body?.cancel();

  const head = await signS3(env, "HEAD", objectKey);
  if (!head.ok) {
    await head.body?.cancel();
    throw new Error("archive_verification_failed");
  }
  await head.body?.cancel();

  const placeholders = ids.map(() => "?").join(",");
  await env.EOG_STATE.prepare(
    "DELETE FROM archive_queue WHERE id IN (" + placeholders + ")"
  ).bind(...ids).run();

  return {
    category,
    encrypted,
    objectKey,
    recordCount: rows.length,
    bytes: archiveBytes.byteLength,
    verified: true,
  };
}

async function flushArchiveQueue(env) {
  const results = [];
  for (const category of CATEGORIES) {
    for (const encrypted of [0, 1]) {
      const query = await env.EOG_STATE.prepare(
        "SELECT id, payload, created_at FROM archive_queue " +
        "WHERE category = ? AND encrypted = ? ORDER BY created_at, id LIMIT ?"
      ).bind(category, encrypted, MAX_ARCHIVE_ROWS).all();

      const available = query.results || [];
      if (!available.length) continue;

      const rows = [];
      let batchBytes = 0;
      for (const row of available) {
        const rowBytes = new TextEncoder().encode(row.payload).byteLength;
        if (rows.length > 0 && batchBytes + rowBytes > MAX_ARCHIVE_BATCH_BYTES) break;
        rows.push(row);
        batchBytes += rowBytes;
      }
      if (!rows.length) continue;
      results.push(await uploadArchive(env, category, Boolean(encrypted), rows));
    }
  }
  return results;
}

async function ingestArchiveRecord(env, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw Object.assign(new Error("invalid_archive_record"), { status: 400 });
  }
  const category = body.category;
  if (!CATEGORIES.has(category)) {
    throw Object.assign(new Error("unsupported_archive_category"), { status: 400 });
  }
  if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
    throw Object.assign(new Error("archive_data_must_be_object"), { status: 400 });
  }

  const detectedSensitive = inspectData(body.data);
  const encrypted = category === "visitors" || body.sensitive === true || detectedSensitive;
  const record = {
    id: crypto.randomUUID(),
    category,
    recordedAt: new Date().toISOString(),
    data: body.data,
  };
  const serialised = JSON.stringify(record);
  if (new TextEncoder().encode(serialised).byteLength > MAX_BODY_BYTES) {
    throw Object.assign(new Error("archive_record_too_large"), { status: 413 });
  }

  let payload = serialised;
  let pgpFingerprint = null;
  if (encrypted) {
    const result = await encryptForOwner(env, record);
    payload = result.armored;
    pgpFingerprint = result.fingerprint;
  }

  await env.EOG_STATE.prepare(
    "INSERT INTO archive_queue (id, category, encrypted, payload, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(
    record.id,
    category,
    encrypted ? 1 : 0,
    payload,
    record.recordedAt
  ).run();

  return {
    accepted: true,
    recordId: record.id,
    category,
    encrypted,
    encryptionFingerprint: pgpFingerprint,
    queued: true,
  };
}

async function checkTokenReuse(env, token) {
  if (typeof token !== "string" || token.length < 8 || token.length > 512) {
    throw Object.assign(new Error("invalid_token_format"), { status: 400 });
  }
  const fingerprint = await hmacHex(env.EOG_TOKEN_HMAC_KEY, token);
  const now = new Date().toISOString();
  const row = await env.EOG_STATE.prepare(
    "INSERT INTO token_fingerprints (fingerprint, first_seen_at, last_seen_at, seen_count) " +
    "VALUES (?, ?, ?, 1) " +
    "ON CONFLICT(fingerprint) DO UPDATE SET " +
    "last_seen_at = excluded.last_seen_at, " +
    "seen_count = token_fingerprints.seen_count + 1 " +
    "RETURNING first_seen_at, seen_count"
  ).bind(fingerprint, now, now).first();

  if (!row) throw new Error("token_fingerprint_write_failed");
  return {
    seenBefore: Number(row.seen_count) > 1,
    seenCount: Number(row.seen_count),
    firstSeenAt: row.first_seen_at,
  };
}

async function getQueueStatus(env) {
  const query = await env.EOG_STATE.prepare(
    "SELECT category, encrypted, COUNT(*) AS pending_records " +
    "FROM archive_queue GROUP BY category, encrypted ORDER BY category, encrypted"
  ).all();
  return query.results || [];
}

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const cors = getCors(request, env);
  if (cors === null) return json({ ok: false, error: "origin_not_allowed" }, 403, { Vary: "Origin" });

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Max-Age": "600",
      },
    });
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return json({ ok: true, service: SERVICE, version: VERSION, status: "healthy" }, 200, cors || {});
  }

  if (request.method === "GET" && url.pathname === "/api/v1/status") {
    const configured = Boolean(
      env.HF_S3_ENDPOINT && env.HF_S3_BUCKET && env.HF_S3_REGION &&
      env.HF_S3_ACCESS_KEY_ID && env.HF_S3_SECRET_ACCESS_KEY
    );
    return json({
      ok: true,
      service: SERVICE,
      apiVersion: "v1",
      storageConfigured: configured,
      stateConfigured: Boolean(env.EOG_STATE),
      pgpConfigured: Boolean(env.EOG_PGP_PUBLIC_KEY && env.EOG_PGP_FINGERPRINT),
      capabilities: {
        compressedLogArchives: true,
        pgpSensitiveArchives: true,
        tokenFingerprintDeduplication: true,
        configurationArchiving: false,
        rawTokenArchiving: false,
      },
    }, 200, cors || {});
  }

  if (request.method === "GET" && url.pathname === "/api/v1/storage/status") {
    try {
      const response = await signedListObjectsV2(env);
      if (!response.ok) {
        await response.body?.cancel();
        return json({ ok: false, storage: "unavailable", status: response.status }, 502, cors || {});
      }
      await response.body?.cancel();
      return json({ ok: true, storage: "connected", operation: "ListObjectsV2" }, 200, cors || {});
    } catch (error) {
      console.error(JSON.stringify({
        event: "storage_probe_failed",
        code: error instanceof Error ? error.message : "unknown",
      }));
      return json({
        ok: false,
        storage: "unavailable",
        error: error instanceof Error ? error.message : "storage_probe_failed",
      }, 502, cors || {});
    }
  }

  if (request.method === "GET" && url.pathname === "/api/v1/crypto/status") {
    try {
      const { fingerprint } = await loadRecipientKey(env);
      return json({
        ok: true,
        encryption: "OpenPGP",
        mode: "public-key-encryption",
        privateKeyPresent: false,
        recipientFingerprint: fingerprint,
      }, 200, cors || {});
    } catch (error) {
      return json({
        ok: false,
        encryption: "unavailable",
        error: error instanceof Error ? error.message : "pgp_configuration_failed",
      }, 503, cors || {});
    }
  }

  if (request.method === "GET" && url.pathname === "/api/v1/archive/status") {
    if (!await isAuthorized(request, env)) {
      return json({ ok: false, error: "unauthorized" }, 401, cors || {});
    }
    try {
      return json({ ok: true, pending: await getQueueStatus(env) }, 200, cors || {});
    } catch (_) {
      return json({ ok: false, error: "archive_status_failed" }, 502, cors || {});
    }
  }

  if (request.method === "POST" && url.pathname.startsWith("/api/v1/")) {
    if (!await isAuthorized(request, env)) {
      return json({ ok: false, error: "unauthorized" }, 401, cors || {});
    }

    if (url.pathname === "/api/v1/archive/ingest") {
      try {
        const body = await readJson(request);
        const result = await ingestArchiveRecord(env, body);
        return json({ ok: true, archive: result }, 202, cors || {});
      } catch (error) {
        const status = Number(error?.status) || 502;
        return json({
          ok: false,
          error: error instanceof Error ? error.message : "archive_ingest_failed",
        }, status, cors || {});
      }
    }

    if (url.pathname === "/api/v1/archive/flush") {
      try {
        const archives = await flushArchiveQueue(env);
        return json({ ok: true, archives }, 200, cors || {});
      } catch (error) {
        console.error(JSON.stringify({
          event: "archive_flush_failed",
          code: error instanceof Error ? error.message : "unknown",
        }));
        return json({ ok: false, error: "archive_flush_failed" }, 502, cors || {});
      }
    }

    if (url.pathname === "/api/v1/tokens/check") {
      try {
        const body = await readJson(request, 4096);
        const result = await checkTokenReuse(env, body?.token);
        return json({ ok: true, token: result }, 200, cors || {});
      } catch (error) {
        const status = Number(error?.status) || 502;
        return json({
          ok: false,
          error: error instanceof Error ? error.message : "token_check_failed",
        }, status, cors || {});
      }
    }

  }

  if (
    url.pathname === "/api/v1/archive/ingest" ||
    url.pathname === "/api/v1/archive/flush" ||
    url.pathname === "/api/v1/tokens/check" ||
    url.pathname === "/api/v1/archive/status"
  ) {
    return json({ ok: false, error: "method_not_allowed" }, 405, {
      ...(cors || {}),
      Allow: "GET, POST, OPTIONS",
    });
  }

  return json({ ok: false, error: "not_found" }, 404, cors || {});
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const archives = await flushArchiveQueue(env);
        const scheduledAt = new Date(controller.scheduledTime);
        if (scheduledAt.getUTCHours() === 3 && scheduledAt.getUTCMinutes() < 15) {
          await env.EOG_STATE.prepare(
            "DELETE FROM token_fingerprints WHERE last_seen_at < datetime('now', '-" +
            TOKEN_FINGERPRINT_RETENTION_DAYS + " days')"
          ).run();
        }
        console.log(JSON.stringify({
          event: "archive_flush_complete",
          archivesCreated: archives.length,
          recordsArchived: archives.reduce((sum, item) => sum + item.recordCount, 0),
        }));
      } catch (error) {
        console.error(JSON.stringify({
          event: "scheduled_archive_flush_failed",
          code: error instanceof Error ? error.message : "unknown",
        }));
      }
    })());
  },
};
