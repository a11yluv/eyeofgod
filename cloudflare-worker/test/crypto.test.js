import test from "node:test";
import assert from "node:assert/strict";
import * as openpgp from "openpgp";
import { strToU8, strFromU8, zipSync, unzipSync } from "fflate";

test("OpenPGP encrypts to a public key and the matching private key decrypts", async () => {
  const generated = await openpgp.generateKey({
    type: "ecc",
    curve: "curve25519",
    userIDs: [{ name: "EOG test recipient", email: "test@example.invalid" }],
    format: "armored",
  });

  const publicKey = await openpgp.readKey({ armoredKey: generated.publicKey });
  const privateKey = await openpgp.readPrivateKey({ armoredKey: generated.privateKey });
  const source = JSON.stringify({ kind: "sensitive-test", value: "owner-only" });

  const encrypted = await openpgp.encrypt({
    message: await openpgp.createMessage({ text: source }),
    encryptionKeys: publicKey,
    format: "armored",
  });

  assert.match(encrypted, /BEGIN PGP MESSAGE/);

  const decrypted = await openpgp.decrypt({
    message: await openpgp.readMessage({ armoredMessage: encrypted }),
    decryptionKeys: privateKey,
    format: "utf8",
  });

  assert.equal(decrypted.data, source);
});

test("ZIP archive round-trips JSONL content", () => {
  const value = '{"kind":"crawler","result":"ordinary"}\n';
  const archive = zipSync({ "records/test.jsonl": strToU8(value) }, { level: 6 });
  const files = unzipSync(archive);

  assert.equal(strFromU8(files["records/test.jsonl"]), value);
  assert.ok(archive.byteLength > 0);
});

import { inspectData, inspectString } from "../src/index.js";

test("sensitive data aliases are classified for PGP encryption", () => {
  for (const record of [
    { emailAddress: "person@example.invalid" },
    { phoneNumber: "+10000000000" },
    { ipAddress: "192.0.2.1" },
    { userAgent: "Example Browser" },
    { displayName: "Example User" },
    { nested: { firstName: "Example", lastName: "Person" } },
  ]) {
    assert.equal(inspectData(record), true);
  }
});

test("ordinary crawler and bot telemetry can remain unencrypted", () => {
  assert.equal(inspectData({
    crawler: "ExampleCrawler",
    path: "/robots.txt",
    status: 200,
    durationMs: 12
  }), false);
});

test("raw token and credential fields are rejected from archives", () => {
  for (const record of [
    { token: "raw-token" },
    { accessToken: "raw-token" },
    { authorization: "Bearer secret" },
    { cookie: "session=secret" },
    { privateKey: "never-store" },
  ]) {
    assert.throws(() => inspectData(record), /forbidden_log_field/);
  }
});

test("excessively nested log payloads are rejected", () => {
  let value = {};
  for (let index = 0; index < 14; index++) value = { nested: value };
  assert.throws(() => inspectData(value), /data_nesting_too_deep/);
});

import { hmacSha256 } from "../src/index.js";

test("AWS Signature V4 HMAC helper matches RFC 4231 test case 1", async () => {
  const key = new Uint8Array(20).fill(0x0b);
  const signature = await hmacSha256(key, "Hi There");
  const hex = Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
  assert.equal(
    hex,
    "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7"
  );
});

test("URL-embedded EOG clearance tokens are rejected, including encoded URLs", () => {
  for (const value of [
    "https://example.invalid/site.html?eg=ABCDEFGH#top",
    "/site.html?eg=23456789",
    "/site.html?eg=JLMNPQRS",
    "/site.html?eg%3DABCDEFGH",
    "referer=https%3A%2F%2Fexample.invalid%2F%3Feg%3DABCDEFGH",
  ]) {
    assert.throws(() => inspectString(value), /forbidden_log_value/);
  }
});

test("bearer credentials, JWTs and private-key blocks are rejected from string values", () => {
  for (const value of [
    "Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456",
    "eyJabcdefgh.abcdefgh.abcdefgh",
    "-----BEGIN PRIVATE KEY-----\nredacted\n-----END PRIVATE KEY-----",
  ]) {
    assert.throws(() => inspectString(value), /forbidden_log_value/);
  }
});

test("sensitive URL, header and client address fields force PGP classification", () => {
  for (const record of [
    { requestUrl: "https://example.invalid/path" },
    { referrer: "https://example.invalid/" },
    { headers: { "user-agent": "Example Browser" } },
    { clientIp: "192.0.2.2" },
    { remoteAddress: "192.0.2.3" },
    { forwardedFor: "192.0.2.4" },
  ]) {
    assert.equal(inspectData(record), true);
  }
});

test("proof and API key fields are rejected from archives", () => {
  for (const record of [
    { eg: "ABCDEFGH" },
    { clearance: "temporary" },
    { proof: "proof-material" },
    { apiKey: "secret" },
    { csrf: "csrf-secret" },
  ]) {
    assert.throws(() => inspectData(record), /forbidden_log_field/);
  }
});
