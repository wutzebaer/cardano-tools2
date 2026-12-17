// Entries for the Cardano Token Registry, signed as token-metadata-creator signs them. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Ed25519Signature, PrivateKey, PublicKey } from "@emurgo/cardano-serialization-lib-nodejs";
import { attestationDigest, registryEntry, registryFieldErrors, registryFileName } from "../app/cardano/registryEntry.ts";

// NightJak, merged into the registry in December 2026: its signatures have to check out against our digests
const NJAK = "e5305a5f489b8553ea8d467a39361df225bc2421553b455eb50eb3740014df104e4a414b";
const NJAK_KEY = PublicKey.from_bytes(Buffer.from("6bc1a56187d508daeb95629ccbd83fd8a69a16987c01d5122da3725bab20c8ec", "hex"));
const NJAK_SIGNED = {
  name: ["NightJak", "21bf40b8a7052afc28ccc58199a4e8b7f639b8c2ac9536c29660fb99651bd4657abafcf30d7c3e7e694edacfd8ac5ca671d9c4f81a9a334c52c955b197bfdf04"],
  description: [
    "Born from two legends. Created for a new generation. Made for the $Night.\n\nThe $Night belongs to NightJak.",
    "67a09a21d71bf861e0abfa73acf2cc67497433422f86c6de36ce06df5ac6deb166740fd652a730cd9f89f1f380a020a762bf5830d1069b79be730b4af214b30d",
  ],
  ticker: ["NJAK", "7152538bdef13f91322a4305cb1c99a1210c2d0f81b9738dfb962981b7d9209cad9e0693128b6b81eec90809b76c3a9891828f550c0c0ce5bc7dd6cefef2c10c"],
  decimals: [6, "e736d7cdbcce0a654132175f487162152998d1924100a93ffbb493748e0ed76f4ac405e88f5ef14b5f772b57fe4ff4b8e4561b7c7d008a4c2056173a4413dd0b"],
};

test("the digests are the ones a registered token was signed over", () => {
  for (const [property, [value, signature]] of Object.entries(NJAK_SIGNED)) {
    assert.ok(NJAK_KEY.verify(attestationDigest(NJAK, property, value), Ed25519Signature.from_hex(signature)), property);
  }
});

test("an entry carries every given property, signed by the policy key", () => {
  const key = PrivateKey.generate_ed25519();
  const publicKey = key.to_public();
  const logo = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3);
  const entry = registryEntry(NJAK, "8200581c00", { name: " Tools ", description: "A token", ticker: "TLS", url: "", decimals: 0, logo }, (digest) => ({
    publicKey: Buffer.from(publicKey.as_bytes()).toString("hex"),
    signature: key.sign(digest).to_hex(),
  }));
  assert.deepEqual(Object.keys(entry), ["subject", "policy", "name", "description", "ticker", "decimals", "logo"]);
  assert.equal(entry.name.value, "Tools");
  assert.equal(entry.decimals.value, 0);
  assert.equal(entry.logo.value, Buffer.from(logo).toString("base64"));
  for (const property of ["name", "description", "ticker", "decimals", "logo"]) {
    const value = property === "logo" ? logo : entry[property].value;
    assert.ok(publicKey.verify(attestationDigest(NJAK, property, value), Ed25519Signature.from_hex(entry[property].signatures[0].signature)), property);
  }
});

test("the fields the registry would turn down are named", () => {
  assert.deepEqual(Object.keys(registryFieldErrors({ name: "", description: "x", ticker: "A", url: "http://x.io", decimals: 1.5, logo: Uint8Array.of(1, 2) })), ["name", "ticker", "url", "decimals", "logo"]);
  assert.deepEqual(registryFieldErrors({ name: "Tools", description: "A token", ticker: "TLS", url: "https://cardano-tools.io", decimals: 6 }), {});
});

test("the file is named after the subject, in lower case", () => {
  assert.equal(registryFileName("ABCdef"), "abcdef.json");
});
