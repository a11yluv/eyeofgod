import test from "node:test";
import assert from "node:assert/strict";
import worker, { validateThemeProfile, compactThemeHistory } from "../src/index.js";
import { unzipSync, strFromU8 } from "fflate";

const DEVICE_KEY = "a".repeat(64);
const ORIGIN = "https://a11yluv.github.io";
const PROFILE = {
  schemaVersion: 1,
  activeTheme: { mode: "custom", background: "black", accent: "#7c5cff", name: "Violet" },
  savedThemes: [{ id: "violet-1", mode: "custom", background: "white", accent: "#7c5cff", name: "Violet light" }]
};

function mockDatabase({ activeBytes = 0, historyRow = null } = {}) {
  let archived = false;
  const calls = [];
  return {
    calls,
    prepare(sql) {
      let args = [];
      const statement = {
        bind(...values) { args = values; return statement; },
        async first() {
          if (sql.includes("user_theme_limits")) return { write_count: 1 };
          if (sql.includes("AS active_bytes")) return { active_bytes: activeBytes };
          return null;
        },
        async run() {
          calls.push({ sql, args });
          if (sql.includes("SET archived_at")) archived = true;
          return { success: true };
        },
        async all() {
          if (sql.includes("cleanup_pending = 1")) return { results: [] };
          if (sql.includes("archived_at IS NULL")) return { results: historyRow && !archived ? [historyRow] : [] };
          return { results: [] };
        },
      };
      return statement;
    },
    get archived() { return archived; },
  };
}

function mockStorage() {
  const objects = new Map();
  const methods = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method || "GET";
    const path = url.pathname.split("/").slice(2).map(decodeURIComponent).join("/");
    methods.push({ method, path });
    if (method === "PUT") {
      const bytes = new Uint8Array(init.body);
      const headers = new Headers(init.headers || {});
      objects.set(path, { bytes, sha256: headers.get("x-amz-meta-sha256") });
      return new Response(null, { status: 200 });
    }
    if (method === "HEAD") {
      const item = objects.get(path);
      return item ? new Response(null, { status: 200, headers: {
        "content-length": String(item.bytes.byteLength), "x-amz-meta-sha256": item.sha256 || ""
      }}) : new Response(null, { status: 404 });
    }
    if (method === "GET") {
      const item = objects.get(path);
      return item ? new Response(item.bytes.slice(), { status: 200 }) : new Response(null, { status: 404 });
    }
    if (method === "DELETE") {
      objects.delete(path);
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 405 });
  };
  return { objects, methods, fetchImpl };
}

function envFor(db) {
  return {
    ALLOWED_ORIGIN: ORIGIN,
    EOG_TOKEN_HMAC_KEY: "h".repeat(64),
    HF_S3_ENDPOINT: "https://storage.example.invalid",
    HF_S3_BUCKET: "EOGS",
    HF_S3_REGION: "us-east-1",
    HF_S3_ACCESS_KEY_ID: "test-access",
    HF_S3_SECRET_ACCESS_KEY: "test-secret",
    EOG_STATE: db,
  };
}

test("theme validation keeps only the permitted appearance fields", () => {
  const clean = validateThemeProfile({ ...PROFILE, email: "not-persisted@example.invalid", userId: "not-persisted" });
  assert.equal(clean.activeTheme.accent, "#7c5cff");
  assert.equal(clean.activeTheme.background, "black");
  assert.equal("email" in clean, false);
  assert.equal("userId" in clean, false);
  assert.equal(clean.savedThemes.length, 1);
});

test("theme validation preserves the stored update timestamp when loading", () => {
  const updatedAt = "2027-01-02T08:00:00.000Z";
  const loaded = validateThemeProfile({ ...PROFILE, updatedAt }, { preserveUpdatedAt: true });
  assert.equal(loaded.updatedAt, updatedAt);
  const newlySaved = validateThemeProfile({ ...PROFILE, updatedAt }, { preserveUpdatedAt: false });
  assert.notEqual(newlySaved.updatedAt, updatedAt);
});

test("theme validation rejects invalid accents, names and excess saved presets", () => {
  assert.throws(() => validateThemeProfile({
    schemaVersion: 1,
    activeTheme: { mode: "custom", background: "black", accent: "red", name: "Broken" },
    savedThemes: [],
  }), /invalid_theme_accent/);
  assert.throws(() => validateThemeProfile({
    schemaVersion: 1,
    activeTheme: { mode: "black", background: "black", name: "x".repeat(33) },
    savedThemes: [],
  }), /invalid_theme_fields/);
  assert.throws(() => validateThemeProfile({
    schemaVersion: 1,
    activeTheme: PROFILE.activeTheme,
    savedThemes: Array.from({ length: 13 }, (_, i) => ({ ...PROFILE.savedThemes[0], id: "t-" + i })),
  }), /invalid_saved_themes/);
});

test("per-user theme API stores and reloads plain JSON under the dedicated bucket prefix", async () => {
  const originalFetch = globalThis.fetch;
  const db = mockDatabase();
  const storage = mockStorage();
  globalThis.fetch = storage.fetchImpl;
  try {
    const env = envFor(db);
    const jobs = [];
    const ctx = { waitUntil(promise) { jobs.push(promise); } };
    const put = await worker.fetch(new Request("https://eog-api.example.invalid/api/v1/themes", {
      method: "PUT",
      headers: { Origin: ORIGIN, "X-EOG-Theme-Key": DEVICE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(PROFILE),
    }), env, ctx);
    assert.equal(put.status, 200);
    const result = await put.json();
    assert.equal(result.ok, true);
    assert.equal(result.encrypted, false);
    assert.match(result.storage.currentObject, /^everything\/peruserthemes\/users\/[a-f0-9]{64}\/current\.json$/);
    assert.ok(result.storage.revisionObject.startsWith("everything/peruserthemes/versions/"));
    await Promise.all(jobs);

    const currentKey = result.storage.currentObject;
    const stored = storage.objects.get(currentKey);
    assert.ok(stored);
    const plain = new TextDecoder().decode(stored.bytes);
    assert.match(plain, /#7c5cff/);
    assert.doesNotMatch(plain, /BEGIN PGP MESSAGE/);
    assert.equal(storage.objects.has("everything/peruserthemes/users/" + DEVICE_KEY + "/current.json"), false);

    const get = await worker.fetch(new Request("https://eog-api.example.invalid/api/v1/themes", {
      headers: { Origin: ORIGIN, "X-EOG-Theme-Key": DEVICE_KEY },
    }), env, ctx);
    assert.equal(get.status, 200);
    const loaded = await get.json();
    assert.equal(loaded.theme.activeTheme.name, "Violet");
    assert.equal(loaded.theme.savedThemes[0].name, "Violet light");
    assert.ok(storage.methods.some(call => call.method === "GET" && call.path === currentKey));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("theme API rejects a missing device capability key", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockStorage().fetchImpl;
  try {
    const response = await worker.fetch(new Request("https://eog-api.example.invalid/api/v1/themes", {
      headers: { Origin: ORIGIN },
    }), envFor(mockDatabase()), {});
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, "invalid_theme_device_key");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("theme revision compaction verifies a ZIP before deleting only old revision objects", async () => {
  const originalFetch = globalThis.fetch;
  const versionKey = "everything/peruserthemes/versions/owner-hash/2027/01/02/120000-rev.json";
  const versionBytes = new TextEncoder().encode(JSON.stringify(PROFILE));
  const digest = await crypto.subtle.digest("SHA-256", versionBytes);
  const checksum = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const db = mockDatabase({
    activeBytes: 1024 * 1024 * 1024 + versionBytes.byteLength,
    historyRow: { object_key: versionKey, owner_hash: "owner-hash", bytes: versionBytes.byteLength,
      sha256: checksum, created_at: "2027-01-02T12:00:00.000Z" },
  });
  const storage = mockStorage();
  storage.objects.set(versionKey, { bytes: versionBytes, sha256: checksum });
  globalThis.fetch = storage.fetchImpl;
  try {
    const result = await compactThemeHistory(envFor(db));
    assert.equal(result.created, true);
    assert.equal(result.archives.length, 1);
    assert.ok(result.archives[0].objectKey.startsWith("everything/peruserthemes/archives/"));
    assert.equal(storage.objects.has(versionKey), false);
    const archive = storage.objects.get(result.archives[0].objectKey);
    assert.ok(archive);
    const unpacked = unzipSync(archive.bytes);
    const manifest = JSON.parse(strFromU8(unpacked["manifest.json"]));
    assert.equal(manifest.encrypted, false);
    assert.equal(manifest.recordCount, 1);
    const revisionPath = Object.keys(unpacked).find(path => path.startsWith("revisions/"));
    assert.ok(revisionPath);
    assert.equal(strFromU8(unpacked[revisionPath]), new TextDecoder().decode(versionBytes));
    assert.equal(db.archived, true);
    assert.ok(storage.methods.some(call => call.method === "DELETE" && call.path === versionKey));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
