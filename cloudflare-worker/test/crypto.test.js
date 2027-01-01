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
