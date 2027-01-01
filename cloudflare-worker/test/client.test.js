import test from "node:test";
import assert from "node:assert/strict";
import { createEogClient, EogApiError } from "../client/index.js";

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    return handler(String(url), options);
  };
  return { fetchImpl, calls };
}

test("server-side client sends the bearer token only to protected routes", async () => {
  const mock = mockFetch(async () => Response.json({ ok: true, archive: { queued: true } }, { status: 202 }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    token: "x".repeat(48),
    fetchImpl: mock.fetchImpl,
  });

  await client.ingest({ category: "crawler", data: { path: "/robots.txt" } });
  assert.equal(mock.calls.length, 1);
  assert.equal(mock.calls[0].options.headers.authorization, "Bearer " + "x".repeat(48));
  assert.equal(mock.calls[0].options.method, "POST");
  assert.equal(mock.calls[0].options.redirect, "error");
  assert.equal(mock.calls[0].options.cache, "no-store");
});

test("public health request does not send an API token", async () => {
  const mock = mockFetch(async () => Response.json({ ok: true, version: "1.1.0" }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    token: "x".repeat(48),
    fetchImpl: mock.fetchImpl,
  });

  await client.health();
  assert.equal(mock.calls[0].options.headers.authorization, undefined);
  assert.match(mock.calls[0].url, /\/health$/);
});

test("protected operations fail before network access when no token is configured", async () => {
  const mock = mockFetch(async () => Response.json({ ok: true }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    fetchImpl: mock.fetchImpl,
  });
  await assert.rejects(() => client.archiveStatus(), /server-side EOG API token is required/);
  assert.equal(mock.calls.length, 0);
});

test("client rejects insecure base URLs", () => {
  assert.throws(() => createEogClient({ baseUrl: "http://eog-api.example.invalid" }), /HTTPS/);
});

test("API errors expose status and a stable code without response body contents", async () => {
  const mock = mockFetch(async () => Response.json({
    ok: false,
    error: "unauthorized",
    privateDetails: "must-not-be-in-error",
  }, { status: 401 }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    token: "x".repeat(48),
    fetchImpl: mock.fetchImpl,
  });
  await assert.rejects(
    () => client.archiveStatus(),
    (error) => {
      assert.ok(error instanceof EogApiError);
      assert.equal(error.status, 401);
      assert.equal(error.code, "unauthorized");
      assert.equal(error.message.includes("must-not-be-in-error"), false);
      return true;
    },
  );
});

test("malformed server responses fail closed", async () => {
  const mock = mockFetch(async () => new Response("not-json", { status: 200 }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    fetchImpl: mock.fetchImpl,
  });
  await assert.rejects(() => client.health(), /invalid response/);
});

test("storage verification is authenticated and sends a single POST", async () => {
  const mock = mockFetch(async () => Response.json({
    ok: true,
    storage: "verified",
    verification: { uploadVerified: true, readBackVerified: true, cleanupVerified: true },
  }));
  const client = createEogClient({
    baseUrl: "https://eog-api.example.invalid",
    token: "x".repeat(48),
    fetchImpl: mock.fetchImpl,
  });

  const result = await client.verifyStorage();
  assert.equal(result.storage, "verified");
  assert.match(mock.calls[0].url, /\/api\/v1\/storage\/verify$/);
  assert.equal(mock.calls[0].options.method, "POST");
  assert.equal(mock.calls[0].options.headers.authorization, "Bearer " + "x".repeat(48));
  assert.equal(mock.calls[0].options.redirect, "error");
  assert.equal(mock.calls[0].options.body, "{}");
});
