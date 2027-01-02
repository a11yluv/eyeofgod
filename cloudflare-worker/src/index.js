import * as openpgp from "openpgp";
import { strToU8, zipSync } from "fflate";

const SERVICE = "eye-of-god-api";
const VERSION = "1.3.0";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ARCHIVE_ROWS = 100;
const MAX_ARCHIVE_BATCH_BYTES = 256 * 1024;
const TOKEN_FINGERPRINT_RETENTION_DAYS = 90;
const MAX_THEME_BODY_BYTES = 32 * 1024;
const MAX_THEME_WRITE_PER_HOUR = 40;
const THEME_PREFIX = "everything/peruserthemes/";
const THEME_ARCHIVE_THRESHOLD_BYTES = 1024 * 1024 * 1024;
const THEME_ARCHIVE_BATCH_BYTES = 8 * 1024 * 1024;
const THEME_ARCHIVE_BATCH_FILES = 256;
const MAX_THEME_BODY_BYTES = 32 * 1024;
const MAX_THEME_WRITE_PER_HOUR = 40;
const THEME_PREFIX = "everything/peruserthemes/";
const THEME_ARCHIVE_THRESHOLD_BYTES = 1024 * 1024 * 1024;
const THEME_ARCHIVE_BATCH_BYTES = 8 * 1024 * 1024;
const THEME_ARCHIVE_BATCH_FILES = 256;
const CATEGORIES = new Set(["visitors", "crawler", "bots", "errors", "audit"]);
const FORBIDDEN_LOG_FIELD = /^(?:.*token.*|eg|clearance|proof|authorization|cookie|setcookie|password|secret|private.?key|access.?key|secretaccesskey|api.?key|client.?secret|csrf)$/i;
const SENSITIVE_FIELD = /^(?:email(?:address)?|ip|ipaddr|ipaddress|clientip(?:address)?|remoteip(?:address)?|sourceip(?:address)?|remoteaddress|sourceaddress|forwardedfor|xforwardedfor|user(?:id|name)?|fullname|firstname|lastname|displayname|phone(?:number)?|address|useragent|deviceid|devicehash|session(?:id)?|visitor(?:id|hash)?|browser(?:id|hash)?|.*fingerprint.*|location|geolocation|headers|requestheaders|url|requesturl|originalurl|referer|referrer|querystring)$/i;
const RAW_SECRET_TEXT_PATTERNS = [
  /(?:[?&]|%3[fF]|%26)(?:eg|clearance(?:_?token)?)(?:=|%3[dD])[A-HJ-NP-Z2-9]{8}(?:[&#]|%26|%23|$)/i,
  /\bBearer\s+[A-Za-z0-9._~+/-]{12,}={0,2}/i,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/i,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
];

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
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-EOG-Theme-Key",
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

export async function constantTimeSecretMatch(provided, expected) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const leftBytes = new Uint8Array(left);
  const rightBytes = new Uint8Array(right);
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(leftBytes, rightBytes);
  }
  let mismatch = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < leftBytes.length; index++) {
    mismatch |= leftBytes[index] ^ rightBytes[index];
  }
  return mismatch === 0;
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

export function inspectString(value) {
  const candidates = [value];
  try {
    const decoded = decodeURIComponent(value);
    if (decoded !== value) candidates.push(decoded);
  } catch (_) {
    // Malformed percent-encoding is still scanned as-is.
  }
  if (candidates.some((candidate) =>
    RAW_SECRET_TEXT_PATTERNS.some((pattern) => pattern.test(candidate))
  )) {
    throw Object.assign(new Error("forbidden_log_value"), { status: 400 });
  }
}

export function inspectData(value, depth = 0) {
  if (depth > 12) {
    throw Object.assign(new Error("data_nesting_too_deep"), { status: 400 });
  }
  if (typeof value === "string") {
    inspectString(value);
    return false;
  }
  if (Array.isArray(value)) {
    let sensitive = false;
    for (const item of value) sensitive = inspectData(item, depth + 1) || sensitive;
    return sensitive;
  }
  if (value && typeof value === "object") {
    let sensitive = false;
    for (const [key, child] of Object.entries(value)) {
      const normalisedKey = key.replace(/[-_]/g, "").toLowerCase();
      if (FORBIDDEN_LOG_FIELD.test(normalisedKey)) {
        throw Object.assign(new Error("forbidden_log_field"), { status: 400 });
      }
      if (SENSITIVE_FIELD.test(normalisedKey)) sensitive = true;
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

export async function verifyStorageConnection(env) {
  const payload = strToU8("Eye of God storage connectivity verification\n");
  const expectedSha256 = await sha256Hex(payload);
  const objectKey = "_eog-healthchecks/" + crypto.randomUUID() + ".txt";
  let uploaded = false;
  let result = null;
  let failure = null;

  try {
    const put = await signS3(env, "PUT", objectKey, payload, {
      "Content-Type": "text/plain; charset=utf-8",
      "x-amz-meta-sha256": expectedSha256,
    });
    if (!put.ok) {
      await put.body?.cancel();
      throw new Error("storage_probe_upload_failed");
    }
    uploaded = true;
    await put.body?.cancel().catch(() => {});

    const head = await signS3(env, "HEAD", objectKey);
    if (!head.ok) {
      await head.body?.cancel();
      throw new Error("storage_probe_head_failed");
    }
    const storedLength = Number(head.headers.get("content-length"));
    const storedSha256 = head.headers.get("x-amz-meta-sha256");
    await head.body?.cancel().catch(() => {});
    if (!Number.isFinite(storedLength) || storedLength !== payload.byteLength) {
      throw new Error("storage_probe_size_mismatch");
    }
    if (storedSha256 && storedSha256 !== expectedSha256) {
      throw new Error("storage_probe_checksum_mismatch");
    }

    const get = await signS3(env, "GET", objectKey);
    if (!get.ok) {
      await get.body?.cancel();
      throw new Error("storage_probe_read_failed");
    }
    const downloaded = new Uint8Array(await get.arrayBuffer());
    if (
      downloaded.byteLength !== payload.byteLength ||
      await sha256Hex(downloaded) !== expectedSha256
    ) {
      throw new Error("storage_probe_readback_mismatch");
    }

    result = {
      operation: "PUT_HEAD_GET_DELETE",
      uploadVerified: true,
      headVerified: true,
      readBackVerified: true,
      cleanupVerified: true,
      bytes: payload.byteLength,
      sha256: expectedSha256,
    };
  } catch (error) {
    failure = error;
  }

  if (uploaded) {
    try {
      const deleted = await signS3(env, "DELETE", objectKey);
      if (!deleted.ok) {
        await deleted.body?.cancel();
        throw new Error("storage_probe_cleanup_failed");
      }
      await deleted.body?.cancel().catch(() => {});
    } catch (_) {
      throw new Error("storage_probe_cleanup_failed");
    }
  }

  if (failure) throw failure;
  if (!result) throw new Error("storage_probe_failed");
  return result;
}

async function uploadArchive(env, category, encrypted, rows) {
  const files = {};
  const entries = [];
  for (const row of rows) {
    const extension = encrypted ? "pgp" : "jsonl";
    const content = encrypted ? row.payload : row.payload + "\n";
    const path = "records/" + row.id + "." + extension;
    const bytes = strToU8(content);
    files[path] = bytes;
    entries.push({
      path,
      bytes: bytes.byteLength,
      sha256: await sha256Hex(bytes),
    });
  }

  files["manifest.json"] = strToU8(JSON.stringify({
    schemaVersion: 1,
    service: SERVICE,
    category,
    encrypted,
    recordCount: rows.length,
    generatedAt: new Date().toISOString(),
    recipientFingerprint: encrypted ? env.EOG_PGP_FINGERPRINT : null,
    entries,
  }, null, 2) + "\n");

  const archiveBytes = zipSync(files, { level: 1 });
  const archiveSha256 = await sha256Hex(archiveBytes);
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
    "x-amz-meta-sha256": archiveSha256,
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
  const storedLength = Number(head.headers.get("content-length"));
  const storedSha256 = head.headers.get("x-amz-meta-sha256");
  await head.body?.cancel();
  if (!Number.isFinite(storedLength) || storedLength !== archiveBytes.byteLength) {
    throw new Error("archive_verification_size_mismatch");
  }
  if (storedSha256 && storedSha256 !== archiveSha256) {
    throw new Error("archive_verification_checksum_mismatch");
  }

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
    sha256: archiveSha256,
    checksumVerified: storedSha256 === archiveSha256,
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
      try {
        results.push(await uploadArchive(env, category, Boolean(encrypted), rows));
      } catch (error) {
        if (error && typeof error === "object") error.partialArchives = results;
        throw error;
      }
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


export function validateThemeProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.schemaVersion !== 1) {
    throw Object.assign(new Error("invalid_theme_profile"), { status: 400 });
  }
  const cleanTheme = (theme, saved = false) => {
    if (!theme || typeof theme !== "object" || Array.isArray(theme)) throw Object.assign(new Error("invalid_theme"), {status:400});
    const mode = theme.mode;
    const background = theme.background;
    const name = typeof theme.name === "string" ? theme.name.normalize("NFC").trim() : "";
    if (!["black","white","custom"].includes(mode) || !["black","white"].includes(background) ||
        !name || name.length > 32 || /[\u0000-\u001f\u007f]/.test(name)) {
      throw Object.assign(new Error("invalid_theme_fields"), {status:400});
    }
    const result = {mode, background:mode==="white"?"white":mode==="black"?"black":background, name,
      accent:mode==="white"?"#171717":mode==="black"?"#ededed":""};
    if (mode==="custom") {
      if (typeof theme.accent!=="string" || !/^#[0-9a-f]{6}$/i.test(theme.accent)) throw Object.assign(new Error("invalid_theme_accent"),{status:400});
      result.accent=theme.accent.toLowerCase();
    }
    if (saved) {
      if (typeof theme.id!=="string" || !/^[A-Za-z0-9_-]{1,64}$/.test(theme.id)) throw Object.assign(new Error("invalid_saved_theme_id"),{status:400});
      result.id=theme.id;
    }
    return result;
  };
  if (!Array.isArray(value.savedThemes) || value.savedThemes.length > 12) throw Object.assign(new Error("invalid_saved_themes"),{status:400});
  const savedThemes=value.savedThemes.map(theme=>cleanTheme(theme,true));
  const ids=savedThemes.map(theme=>theme.id);
  if (new Set(ids).size!==ids.length || savedThemes.some(theme=>theme.mode!=="custom")) throw Object.assign(new Error("invalid_saved_theme_collection"),{status:400});
  return {schemaVersion:1,updatedAt:new Date().toISOString(),activeTheme:cleanTheme(value.activeTheme),savedThemes};
}

async function themeOwnerHash(env, request) {
  const key=request.headers.get("X-EOG-Theme-Key")||"";
  if(!/^[a-f0-9]{64}$/i.test(key)) throw Object.assign(new Error("invalid_theme_device_key"),{status:401});
  if(typeof env.EOG_TOKEN_HMAC_KEY!=="string"||env.EOG_TOKEN_HMAC_KEY.length<32) throw Object.assign(new Error("theme_identity_not_configured"),{status:503});
  return hmacHex(env.EOG_TOKEN_HMAC_KEY,"eog-user-theme-v1:"+key.toLowerCase());
}

async function enforceThemeWriteLimit(env, ownerHash) {
  const row=await env.EOG_STATE.prepare(
    "INSERT INTO user_theme_limits (owner_hash,window_started_at,write_count) VALUES (?,datetime('now'),1) " +
    "ON CONFLICT(owner_hash) DO UPDATE SET " +
    "write_count=CASE WHEN window_started_at<=datetime('now','-1 hour') THEN 1 ELSE write_count+1 END, " +
    "window_started_at=CASE WHEN window_started_at<=datetime('now','-1 hour') THEN datetime('now') ELSE window_started_at END " +
    "RETURNING write_count"
  ).bind(ownerHash).first();
  if(!row) throw Object.assign(new Error("theme_rate_limit_unavailable"),{status:503});
  if(Number(row.write_count)>MAX_THEME_WRITE_PER_HOUR) throw Object.assign(new Error("theme_write_rate_limited"),{status:429});
}

async function verifyThemeObject(env, objectKey, bytes, checksum) {
  const head=await signS3(env,"HEAD",objectKey);
  if(!head.ok){await head.body?.cancel();throw new Error("theme_object_verification_failed")}
  const length=Number(head.headers.get("content-length"));
  const stored=head.headers.get("x-amz-meta-sha256");
  await head.body?.cancel().catch(()=>{});
  if(!Number.isFinite(length)||length!==bytes.byteLength) throw new Error("theme_object_size_mismatch");
  if(stored&&stored!==checksum) throw new Error("theme_object_checksum_mismatch");
  return {bytes:length,checksumVerified:stored===checksum};
}

async function getThemeProfile(env,ownerHash) {
  const key=THEME_PREFIX+"users/"+ownerHash+"/current.json";
  const response=await signS3(env,"GET",key);
  if(response.status===404){await response.body?.cancel().catch(()=>{});return null}
  if(!response.ok){await response.body?.cancel();throw new Error("theme_load_failed")}
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength>MAX_THEME_BODY_BYTES) throw new Error("stored_theme_too_large");
  let parsed;
  try{parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes))}
  catch(_){throw new Error("stored_theme_invalid_json")}
  return validateThemeProfile(parsed);
}

async function putThemeProfile(env,ownerHash,profile) {
  const bytes=new TextEncoder().encode(JSON.stringify(profile));
  if(bytes.byteLength>MAX_THEME_BODY_BYTES) throw Object.assign(new Error("theme_profile_too_large"),{status:413});
  const checksum=await sha256Hex(bytes),stamp=new Date().toISOString(),versionId=crypto.randomUUID();
  const currentKey=THEME_PREFIX+"users/"+ownerHash+"/current.json";
  const versionKey=THEME_PREFIX+"versions/"+ownerHash+"/"+stamp.slice(0,10).replace(/-/g,"/")+"/"+stamp.slice(11,19).replace(/:/g,"")+"-"+versionId+".json";
  await enforceThemeWriteLimit(env,ownerHash);
  for(const [objectKey,kind] of [[versionKey,"revision"],[currentKey,"current"]]){
    const put=await signS3(env,"PUT",objectKey,bytes,{"Content-Type":"application/json; charset=utf-8","x-amz-meta-sha256":checksum,"x-amz-meta-eog-encrypted":"false","x-amz-meta-eog-theme-object":kind});
    if(!put.ok){await put.body?.cancel();throw new Error(kind==="revision"?"theme_revision_upload_failed":"theme_current_upload_failed")}
    await put.body?.cancel().catch(()=>{});
    await verifyThemeObject(env,objectKey,bytes,checksum);
  }
  await env.EOG_STATE.prepare(
    "INSERT INTO user_theme_profiles (owner_hash,updated_at,current_bytes,theme_count) VALUES (?,?,?,?) " +
    "ON CONFLICT(owner_hash) DO UPDATE SET updated_at=excluded.updated_at,current_bytes=excluded.current_bytes,theme_count=excluded.theme_count"
  ).bind(ownerHash,profile.updatedAt,bytes.byteLength,1+profile.savedThemes.length).run();
  await env.EOG_STATE.prepare(
    "INSERT INTO user_theme_history (object_key,owner_hash,bytes,sha256,created_at) VALUES (?,?,?,?,?)"
  ).bind(versionKey,ownerHash,bytes.byteLength,checksum,stamp).run();
  return {saved:true,encrypted:false,prefix:THEME_PREFIX,currentObject:currentKey,revisionObject:versionKey,bytes:bytes.byteLength,checksum};
}

export async function compactThemeHistory(env) {
  const usage=await env.EOG_STATE.prepare(
    "SELECT (SELECT COALESCE(SUM(current_bytes),0) FROM user_theme_profiles) + " +
    "(SELECT COALESCE(SUM(bytes),0) FROM user_theme_history WHERE archived_at IS NULL) AS active_bytes"
  ).first();
  let activeBytes=Number(usage?.active_bytes||0);
  const result={created:false,activeBytes,thresholdBytes:THEME_ARCHIVE_THRESHOLD_BYTES,archives:[]};

  const pending=await env.EOG_STATE.prepare("SELECT object_key FROM user_theme_history WHERE cleanup_pending=1 ORDER BY created_at LIMIT ?")
    .bind(THEME_ARCHIVE_BATCH_FILES).all();
  for(const row of pending.results||[]){
    const del=await signS3(env,"DELETE",row.object_key);
    if(del.ok||del.status===404){
      await del.body?.cancel().catch(()=>{});
      await env.EOG_STATE.prepare("UPDATE user_theme_history SET cleanup_pending=0 WHERE object_key=?").bind(row.object_key).run();
    }else await del.body?.cancel().catch(()=>{});
  }

  for(let round=0;round<2&&activeBytes>=THEME_ARCHIVE_THRESHOLD_BYTES;round++){
    const query=await env.EOG_STATE.prepare(
      "SELECT object_key,owner_hash,bytes,sha256,created_at FROM user_theme_history " +
      "WHERE archived_at IS NULL ORDER BY created_at,object_key LIMIT ?"
    ).bind(THEME_ARCHIVE_BATCH_FILES).all();
    const rows=[];let rawBytes=0;
    for(const row of query.results||[]){
      const size=Number(row.bytes)||0;
      if(rows.length&&rawBytes+size>THEME_ARCHIVE_BATCH_BYTES)break;
      rows.push(row);rawBytes+=size;
      if(rawBytes>=THEME_ARCHIVE_BATCH_BYTES)break;
    }
    if(!rows.length)break;
    const archiveFiles={},manifestEntries=[];
    for(const row of rows){
      const get=await signS3(env,"GET",row.object_key);
      if(!get.ok){await get.body?.cancel();throw new Error("theme_revision_read_failed")}
      const data=new Uint8Array(await get.arrayBuffer());
      if(data.byteLength!==Number(row.bytes)||await sha256Hex(data)!==row.sha256)throw new Error("theme_revision_integrity_mismatch");
      const path="revisions/"+row.owner_hash+"/"+row.object_key.split("/").pop();
      archiveFiles[path]=data;
      manifestEntries.push({sourceObject:row.object_key,archivePath:path,bytes:data.byteLength,sha256:row.sha256});
    }
    archiveFiles["manifest.json"]=strToU8(JSON.stringify({
      schemaVersion:1,service:SERVICE,category:"per-user-themes",encrypted:false,
      generatedAt:new Date().toISOString(),recordCount:rows.length,entries:manifestEntries
    },null,2)+"\n");
    const archiveBytes=zipSync(archiveFiles,{level:6}),archiveSha=await sha256Hex(archiveBytes);
    const keyHash=(await sha256Hex(rows.map(row=>row.object_key).join("\n"))).slice(0,24),now=new Date();
    const archiveKey=THEME_PREFIX+"archives/"+now.getUTCFullYear()+"/"+
      String(now.getUTCMonth()+1).padStart(2,"0")+"/"+now.toISOString().slice(0,10)+"-"+keyHash+".zip";
    const put=await signS3(env,"PUT",archiveKey,archiveBytes,{"Content-Type":"application/zip","x-amz-meta-sha256":archiveSha,"x-amz-meta-eog-encrypted":"false"});
    if(!put.ok){await put.body?.cancel();throw new Error("theme_archive_upload_failed")}
    await put.body?.cancel().catch(()=>{});
    await verifyThemeObject(env,archiveKey,archiveBytes,archiveSha);

    const archivedAt=new Date().toISOString();
    for(const row of rows){
      await env.EOG_STATE.prepare("UPDATE user_theme_history SET archived_at=?,archive_key=?,cleanup_pending=1 WHERE object_key=?")
        .bind(archivedAt,archiveKey,row.object_key).run();
    }
    for(const row of rows){
      const del=await signS3(env,"DELETE",row.object_key);
      if(del.ok||del.status===404){
        await del.body?.cancel().catch(()=>{});
        await env.EOG_STATE.prepare("UPDATE user_theme_history SET cleanup_pending=0 WHERE object_key=?").bind(row.object_key).run();
      }else await del.body?.cancel().catch(()=>{});
    }
    result.created=true;
    result.archives.push({objectKey:archiveKey,records:rows.length,originalBytes:rawBytes,archiveBytes:archiveBytes.byteLength,checksum:archiveSha,encrypted:false,verified:true});
    activeBytes=Math.max(0,activeBytes-rawBytes);
  }
  result.activeBytes=activeBytes;
  return result;
}


export function validateThemeProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.schemaVersion !== 1) throw Object.assign(new Error("invalid_theme_profile"), {status:400});
  const cleanTheme=(theme,saved=false)=>{
    if(!theme||typeof theme!=="object"||Array.isArray(theme))throw Object.assign(new Error("invalid_theme"),{status:400});
    const mode=theme.mode,background=theme.background,name=typeof theme.name==="string"?theme.name.normalize("NFC").trim():"";
    if(!["black","white","custom"].includes(mode)||!["black","white"].includes(background)||!name||name.length>32||/[\u0000-\u001f\u007f]/.test(name))throw Object.assign(new Error("invalid_theme_fields"),{status:400});
    const result={mode,background:mode==="white"?"white":mode==="black"?"black":background,name,accent:mode==="white"?"#171717":mode==="black"?"#ededed":""};
    if(mode==="custom"){if(typeof theme.accent!=="string"||!/^#[0-9a-f]{6}$/i.test(theme.accent))throw Object.assign(new Error("invalid_theme_accent"),{status:400});result.accent=theme.accent.toLowerCase()}
    if(saved){if(typeof theme.id!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(theme.id))throw Object.assign(new Error("invalid_saved_theme_id"),{status:400});result.id=theme.id}
    return result;
  };
  if(!Array.isArray(value.savedThemes)||value.savedThemes.length>12)throw Object.assign(new Error("invalid_saved_themes"),{status:400});
  const savedThemes=value.savedThemes.map(t=>cleanTheme(t,true)),ids=savedThemes.map(t=>t.id);
  if(new Set(ids).size!==ids.length||savedThemes.some(t=>t.mode!=="custom"))throw Object.assign(new Error("invalid_saved_theme_collection"),{status:400});
  return{schemaVersion:1,updatedAt:new Date().toISOString(),activeTheme:cleanTheme(value.activeTheme),savedThemes};
}
async function themeOwnerHash(env,request){
  const key=request.headers.get("X-EOG-Theme-Key")||"";
  if(!/^[a-f0-9]{64}$/i.test(key))throw Object.assign(new Error("invalid_theme_device_key"),{status:401});
  if(typeof env.EOG_TOKEN_HMAC_KEY!=="string"||env.EOG_TOKEN_HMAC_KEY.length<32)throw Object.assign(new Error("theme_identity_not_configured"),{status:503});
  return hmacHex(env.EOG_TOKEN_HMAC_KEY,"eog-user-theme-v1:"+key.toLowerCase());
}
async function enforceThemeWriteLimit(env,ownerHash){
  const row=await env.EOG_STATE.prepare("INSERT INTO user_theme_limits (owner_hash,window_started_at,write_count) VALUES (?,datetime('now'),1) ON CONFLICT(owner_hash) DO UPDATE SET write_count=CASE WHEN window_started_at<=datetime('now','-1 hour') THEN 1 ELSE write_count+1 END,window_started_at=CASE WHEN window_started_at<=datetime('now','-1 hour') THEN datetime('now') ELSE window_started_at END RETURNING write_count").bind(ownerHash).first();
  if(!row)throw Object.assign(new Error("theme_rate_limit_unavailable"),{status:503});
  if(Number(row.write_count)>MAX_THEME_WRITE_PER_HOUR)throw Object.assign(new Error("theme_write_rate_limited"),{status:429});
}
async function verifyThemeObject(env,key,bytes,checksum){
  const head=await signS3(env,"HEAD",key);
  if(!head.ok){await head.body?.cancel();throw new Error("theme_object_verification_failed")}
  const length=Number(head.headers.get("content-length")),stored=head.headers.get("x-amz-meta-sha256");
  await head.body?.cancel().catch(()=>{});
  if(!Number.isFinite(length)||length!==bytes.byteLength)throw new Error("theme_object_size_mismatch");
  if(stored&&stored!==checksum)throw new Error("theme_object_checksum_mismatch");
  return{bytes:length,checksumVerified:stored===checksum};
}
async function getThemeProfile(env,ownerHash){
  const key=THEME_PREFIX+"users/"+ownerHash+"/current.json",response=await signS3(env,"GET",key);
  if(response.status===404){await response.body?.cancel().catch(()=>{});return null}
  if(!response.ok){await response.body?.cancel();throw new Error("theme_load_failed")}
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength>MAX_THEME_BODY_BYTES)throw new Error("stored_theme_too_large");
  let parsed;try{parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes))}catch(_){throw new Error("stored_theme_invalid_json")}
  return validateThemeProfile(parsed);
}
async function putThemeProfile(env,ownerHash,profile){
  const bytes=new TextEncoder().encode(JSON.stringify(profile));
  if(bytes.byteLength>MAX_THEME_BODY_BYTES)throw Object.assign(new Error("theme_profile_too_large"),{status:413});
  const checksum=await sha256Hex(bytes),stamp=new Date().toISOString(),id=crypto.randomUUID();
  const currentKey=THEME_PREFIX+"users/"+ownerHash+"/current.json";
  const versionKey=THEME_PREFIX+"versions/"+ownerHash+"/"+stamp.slice(0,10).replace(/-/g,"/")+"/"+stamp.slice(11,19).replace(/:/g,"")+"-"+id+".json";
  await enforceThemeWriteLimit(env,ownerHash);
  for(const [key,kind] of [[versionKey,"revision"],[currentKey,"current"]]){
    const put=await signS3(env,"PUT",key,bytes,{"Content-Type":"application/json; charset=utf-8","x-amz-meta-sha256":checksum,"x-amz-meta-eog-encrypted":"false","x-amz-meta-eog-theme-object":kind});
    if(!put.ok){await put.body?.cancel();throw new Error(kind==="revision"?"theme_revision_upload_failed":"theme_current_upload_failed")}
    await put.body?.cancel().catch(()=>{});
    await verifyThemeObject(env,key,bytes,checksum);
  }
  await env.EOG_STATE.prepare("INSERT INTO user_theme_profiles (owner_hash,updated_at,current_bytes,theme_count) VALUES (?,?,?,?) ON CONFLICT(owner_hash) DO UPDATE SET updated_at=excluded.updated_at,current_bytes=excluded.current_bytes,theme_count=excluded.theme_count").bind(ownerHash,profile.updatedAt,bytes.byteLength,1+profile.savedThemes.length).run();
  await env.EOG_STATE.prepare("INSERT INTO user_theme_history (object_key,owner_hash,bytes,sha256,created_at) VALUES (?,?,?,?,?)").bind(versionKey,ownerHash,bytes.byteLength,checksum,stamp).run();
  return{saved:true,encrypted:false,prefix:THEME_PREFIX,currentObject:currentKey,revisionObject:versionKey,bytes:bytes.byteLength,checksum};
}
export async function compactThemeHistory(env){
  const usage=await env.EOG_STATE.prepare("SELECT (SELECT COALESCE(SUM(current_bytes),0) FROM user_theme_profiles)+(SELECT COALESCE(SUM(bytes),0) FROM user_theme_history WHERE archived_at IS NULL) AS active_bytes").first();
  let activeBytes=Number(usage?.active_bytes||0);
  const result={created:false,activeBytes,thresholdBytes:THEME_ARCHIVE_THRESHOLD_BYTES,archives:[]};
  const pending=await env.EOG_STATE.prepare("SELECT object_key FROM user_theme_history WHERE cleanup_pending=1 ORDER BY created_at LIMIT ?").bind(THEME_ARCHIVE_BATCH_FILES).all();
  for(const row of pending.results||[]){
    const del=await signS3(env,"DELETE",row.object_key);
    if(del.ok||del.status===404){await del.body?.cancel().catch(()=>{});await env.EOG_STATE.prepare("UPDATE user_theme_history SET cleanup_pending=0 WHERE object_key=?").bind(row.object_key).run()}
    else await del.body?.cancel().catch(()=>{});
  }
  for(let round=0;round<2&&activeBytes>=THEME_ARCHIVE_THRESHOLD_BYTES;round++){
    const query=await env.EOG_STATE.prepare("SELECT object_key,owner_hash,bytes,sha256,created_at FROM user_theme_history WHERE archived_at IS NULL ORDER BY created_at,object_key LIMIT ?").bind(THEME_ARCHIVE_BATCH_FILES).all();
    const rows=[];let rawBytes=0;
    for(const row of query.results||[]){const size=Number(row.bytes)||0;if(rows.length&&rawBytes+size>THEME_ARCHIVE_BATCH_BYTES)break;rows.push(row);rawBytes+=size;if(rawBytes>=THEME_ARCHIVE_BATCH_BYTES)break}
    if(!rows.length)break;
    const files={},manifest=[];
    for(const row of rows){
      const get=await signS3(env,"GET",row.object_key);
      if(!get.ok){await get.body?.cancel();throw new Error("theme_revision_read_failed")}
      const data=new Uint8Array(await get.arrayBuffer());
      if(data.byteLength!==Number(row.bytes)||await sha256Hex(data)!==row.sha256)throw new Error("theme_revision_integrity_mismatch");
      const path="revisions/"+row.owner_hash+"/"+row.object_key.split("/").pop();files[path]=data;
      manifest.push({sourceObject:row.object_key,archivePath:path,bytes:data.byteLength,sha256:row.sha256});
    }
    files["manifest.json"]=strToU8(JSON.stringify({schemaVersion:1,service:SERVICE,category:"per-user-themes",encrypted:false,generatedAt:new Date().toISOString(),recordCount:rows.length,entries:manifest},null,2)+"\n");
    const zip=zipSync(files,{level:6}),sha=await sha256Hex(zip),batch=(await sha256Hex(rows.map(row=>row.object_key).join("\n"))).slice(0,24),now=new Date();
    const archiveKey=THEME_PREFIX+"archives/"+now.getUTCFullYear()+"/"+String(now.getUTCMonth()+1).padStart(2,"0")+"/"+now.toISOString().slice(0,10)+"-"+batch+".zip";
    const put=await signS3(env,"PUT",archiveKey,zip,{"Content-Type":"application/zip","x-amz-meta-sha256":sha,"x-amz-meta-eog-encrypted":"false"});
    if(!put.ok){await put.body?.cancel();throw new Error("theme_archive_upload_failed")}
    await put.body?.cancel().catch(()=>{});await verifyThemeObject(env,archiveKey,zip,sha);
    const archivedAt=new Date().toISOString();
    for(const row of rows)await env.EOG_STATE.prepare("UPDATE user_theme_history SET archived_at=?,archive_key=?,cleanup_pending=1 WHERE object_key=?").bind(archivedAt,archiveKey,row.object_key).run();
    for(const row of rows){
      const del=await signS3(env,"DELETE",row.object_key);
      if(del.ok||del.status===404){await del.body?.cancel().catch(()=>{});await env.EOG_STATE.prepare("UPDATE user_theme_history SET cleanup_pending=0 WHERE object_key=?").bind(row.object_key).run()}
      else await del.body?.cancel().catch(()=>{});
    }
    result.created=true;result.archives.push({objectKey:archiveKey,records:rows.length,originalBytes:rawBytes,archiveBytes:zip.byteLength,checksum:sha,encrypted:false,verified:true});
    activeBytes=Math.max(0,activeBytes-rawBytes);
  }
  result.activeBytes=activeBytes;return result;
}

async function checkTokenReuse(env, token) {
  if (typeof token !== "string" || token.length < 8 || token.length > 512) {
    throw Object.assign(new Error("invalid_token_format"), { status: 400 });
  }
  if (typeof env.EOG_TOKEN_HMAC_KEY !== "string" || env.EOG_TOKEN_HMAC_KEY.length < 32) {
    throw Object.assign(new Error("token_hmac_key_not_configured"), { status: 503 });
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
  const [pending, latestRun] = await Promise.all([
    env.EOG_STATE.prepare(
      "SELECT category, encrypted, COUNT(*) AS pending_records " +
      "FROM archive_queue GROUP BY category, encrypted ORDER BY category, encrypted"
    ).all(),
    env.EOG_STATE.prepare(
      "SELECT trigger, outcome, started_at, finished_at, duration_ms, " +
      "archive_count, record_count, error_code FROM archive_runs " +
      "ORDER BY finished_at DESC LIMIT 1"
    ).first(),
  ]);
  return {
    pending: pending.results || [],
    latestRun: latestRun || null,
  };
}

async function recordArchiveRun(env, details) {
  await env.EOG_STATE.prepare(
    "INSERT INTO archive_runs (id, trigger, outcome, started_at, finished_at, " +
    "duration_ms, archive_count, record_count, error_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    crypto.randomUUID(),
    details.trigger,
    details.outcome,
    details.startedAt,
    details.finishedAt,
    details.durationMs,
    details.archiveCount,
    details.recordCount,
    details.errorCode || null,
  ).run();
}

function partialArchives(error) {
  return Array.isArray(error?.partialArchives) ? error.partialArchives : [];
}

async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const cors = getCors(request, env);
  if (cors === null) return json({ ok: false, error: "origin_not_allowed" }, 403, { Vary: "Origin" });

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-EOG-Theme-Key",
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
      tokenFingerprintingConfigured: typeof env.EOG_TOKEN_HMAC_KEY === "string" &&
        env.EOG_TOKEN_HMAC_KEY.length >= 32,
      capabilities: {
        compressedLogArchives: true,
        pgpSensitiveArchives: true,
        tokenFingerprintDeduplication: typeof env.EOG_TOKEN_HMAC_KEY === "string" &&
          env.EOG_TOKEN_HMAC_KEY.length >= 32,
        storageRoundTripVerification: true,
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

  if (url.pathname === "/api/v1/themes" && (request.method === "GET" || request.method === "PUT")) {
    try {
      const ownerHash = await themeOwnerHash(env, request);
      if (request.method === "GET") return json({ ok: true, theme: await getThemeProfile(env, ownerHash), encrypted: false }, 200, cors || {});
      const profile = validateThemeProfile(await readJson(request, MAX_THEME_BODY_BYTES));
      const storage = await putThemeProfile(env, ownerHash, profile);
      if (ctx?.waitUntil) ctx.waitUntil(compactThemeHistory(env).catch(error => {
        console.error(JSON.stringify({event:"theme_history_compaction_failed",code:error instanceof Error?error.message:"unknown"}));
      }));
      return json({ok:true,theme:profile,storage,encrypted:false},200,cors||{});
    } catch(error) {
      return json({ok:false,error:error instanceof Error?error.message:"theme_request_failed"},Number(error?.status)||502,cors||{});
    }
  }

  if (url.pathname === "/api/v1/themes" && (request.method === "GET" || request.method === "PUT")) {
    try {
      const ownerHash = await themeOwnerHash(env, request);
      if (request.method === "GET") return json({ ok: true, theme: await getThemeProfile(env, ownerHash), encrypted: false }, 200, cors || {});
      const profile = validateThemeProfile(await readJson(request, MAX_THEME_BODY_BYTES));
      const storage = await putThemeProfile(env, ownerHash, profile);
      if (ctx?.waitUntil) ctx.waitUntil(compactThemeHistory(env).catch(error => console.error(JSON.stringify({event:"theme_history_compaction_failed",code:error instanceof Error?error.message:"unknown"}))));
      return json({ok:true,theme:profile,storage,encrypted:false},200,cors||{});
    } catch(error) {
      return json({ok:false,error:error instanceof Error?error.message:"theme_request_failed"},Number(error?.status)||502,cors||{});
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

    if (url.pathname === "/api/v1/storage/verify") {
      try {
        const verification = await verifyStorageConnection(env);
        return json({ ok: true, storage: "verified", verification }, 200, cors || {});
      } catch (error) {
        const code = error instanceof Error ? error.message : "storage_probe_failed";
        console.error(JSON.stringify({ event: "storage_roundtrip_failed", code }));
        return json({ ok: false, error: code }, 502, cors || {});
      }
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
      const started = Date.now();
      const startedAt = new Date(started).toISOString();
      let archives = [];
      try {
        archives = await flushArchiveQueue(env);
        await recordArchiveRun(env, {
          trigger: "manual",
          outcome: "success",
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          archiveCount: archives.length,
          recordCount: archives.reduce((sum, item) => sum + item.recordCount, 0),
        });
        return json({ ok: true, archives }, 200, cors || {});
      } catch (error) {
        const partial = partialArchives(error);
        if (partial.length) archives = partial;
        console.error(JSON.stringify({
          event: "archive_flush_failed",
          code: error instanceof Error ? error.message.slice(0, 120) : "unknown",
          archivesCreated: archives.length,
        }));
        await recordArchiveRun(env, {
          trigger: "manual",
          outcome: "failed",
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          archiveCount: archives.length,
          recordCount: archives.reduce((sum, item) => sum + item.recordCount, 0),
          errorCode: error instanceof Error ? error.message : "unknown",
        }).catch(() => {});
        return json({ ok: false, error: "archive_flush_failed", archivesCreated: archives.length }, 502, cors || {});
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
  async fetch(request, env, ctx) {
    try {
      return await handleRequest(request, env, ctx);
    } catch (error) {
      const path = new URL(request.url).pathname;
      console.error(JSON.stringify({
        event: "unhandled_request_error",
        method: request.method,
        path,
        code: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      }));
      return json({ ok: false, error: "internal_error" }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil((async () => {
      const started = Date.now();
      const startedAt = new Date(started).toISOString();
      let archives = [];
      try {
        archives = await flushArchiveQueue(env);
        const scheduledAt = new Date(controller.scheduledTime);
        if (scheduledAt.getUTCHours() === 3 && scheduledAt.getUTCMinutes() < 15) {
          await env.EOG_STATE.prepare(
            "DELETE FROM token_fingerprints WHERE last_seen_at < datetime('now', '-" +
            TOKEN_FINGERPRINT_RETENTION_DAYS + " days')"
          ).run();
          await env.EOG_STATE.prepare(
            "DELETE FROM archive_runs WHERE finished_at < datetime('now', '-30 days')"
          ).run();
        }
        await compactThemeHistory(env).catch(error => {
          console.error(JSON.stringify({event:"theme_history_compaction_failed",code:error instanceof Error?error.message:"unknown"}));
        });
        await compactThemeHistory(env).catch(error => {
          console.error(JSON.stringify({event:"theme_history_compaction_failed",code:error instanceof Error?error.message:"unknown"}));
        });
        await recordArchiveRun(env, {
          trigger: "scheduled",
          outcome: "success",
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          archiveCount: archives.length,
          recordCount: archives.reduce((sum, item) => sum + item.recordCount, 0),
        });
        console.log(JSON.stringify({
          event: "archive_flush_complete",
          archivesCreated: archives.length,
          recordsArchived: archives.reduce((sum, item) => sum + item.recordCount, 0),
        }));
      } catch (error) {
        archives = partialArchives(error);
        console.error(JSON.stringify({
          event: "scheduled_archive_flush_failed",
          code: error instanceof Error ? error.message : "unknown",
          archivesCreated: archives.length,
        }));
        await recordArchiveRun(env, {
          trigger: "scheduled",
          outcome: "failed",
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          archiveCount: archives.length,
          recordCount: archives.reduce((sum, item) => sum + item.recordCount, 0),
          errorCode: error instanceof Error ? error.message : "unknown",
        }).catch(() => {});
      }
    })());
  },
};
