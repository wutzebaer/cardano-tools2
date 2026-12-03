// Minting: metadata, the registration of a collection and the limits of uploads. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { assetNameFor, cip25Metadata, tokenMetadata, tokensFromMetadata, tokensMetadata } from "../app/cardano/metadata.ts";
import { assetNameText, isPresentable } from "../app/cardano/readableName.ts";
import { collectionNameError, policyRegistration } from "../app/cardano/registration.ts";
import { policyLockSlot } from "../app/cardano/nativeScript.ts";
import { DEFAULT_UPLOAD_LIMITS, uploadLimitsFrom, UploadMeter } from "../app/mint/uploadLimit.ts";

// ---------------------------------------------------------------------------
// Collection registration (CIP-88)
// ---------------------------------------------------------------------------

test("a policy registers its collection name with the royalty token as proof", () => {
  const policyId = "3668b628d7bd0cbdc4b7a60fe9bd327b56a1902e89fd01251a34c8be";
  const scriptCbor = "8200581c4bdb4c5017cdcb50c001af21d2488ed2e741df55b252dd3ab2482050".repeat(3);
  const registration = policyRegistration({ policyId, scriptCbor, name: " Cool NFT Project ", royalty: { rate: "0.05", addr: ["addr_test1qqp7", "lpy25"] }, nonce: 12345 });
  // maps with number keys to plain objects, to read the registration like its reader does
  const plain = (value) =>
    "map" in value ? Object.fromEntries(value.map.map(({ k, v }) => [k.int, plain(v)])) : "list" in value ? value.list.map(plain) : "bytes" in value ? `0x${value.bytes}` : (value.int ?? value.string);
  const read = plain(registration);

  assert.equal(read[0], 1);
  assert.deepEqual(read[2], []);
  const payload = read[1];
  assert.equal(payload[1][0], 0);
  assert.equal(payload[1][1], `0x${policyId}`);
  assert.equal(payload[1][2].map((piece) => piece.slice(2)).join(""), scriptCbor);
  assert.ok(payload[1][2].every((piece) => piece.length <= 2 + 128));
  assert.deepEqual(payload[2], [25, 27]);
  assert.deepEqual(payload[3], [1, [`0x${policyId}`, "0x"]]);
  assert.equal(payload[4], 12345);
  assert.deepEqual(payload[6][25], { 0: 1, 1: { 0: "Cool NFT Project" } });
  assert.deepEqual(payload[6][27], { 0: 1, 1: { 1: "0.05", 2: ["addr_test1qqp7", "lpy25"] } });

  // description and picture are cut into pieces of at most 64 bytes, between characters
  const long = `${"ä".repeat(40)} and a text that goes on for a while, well past the first piece`;
  const image = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
  const full = plain(policyRegistration({ policyId, scriptCbor, name: "Name", description: ` ${long} `, image, nonce: 1 }))[1][6][25][1];
  assert.equal(full[1].join(""), long);
  assert.ok(full[1].length > 1 && full[1].every((piece) => new TextEncoder().encode(piece).length <= 64));
  assert.equal(full[2].join(""), image);
  assert.ok(full[2].every((piece) => piece.length <= 64));
  assert.deepEqual(Object.keys(payload[6][25][1]), ["0"]);

  const plainOnly = plain(policyRegistration({ policyId, scriptCbor, name: "Name", nonce: 1 }));
  assert.deepEqual(plainOnly[1][2], [25]);
  assert.equal(plainOnly[1][6][27], undefined);

  assert.equal(collectionNameError("Robots"), undefined);
  assert.equal(collectionNameError("  "), "Needs a name");
  assert.equal(collectionNameError("x".repeat(65)), "At most 64 bytes");
  assert.equal(collectionNameError("ä".repeat(33)), "At most 64 bytes");
});

// ---------------------------------------------------------------------------
// Mint metadata
// ---------------------------------------------------------------------------

const token = (patch = {}) => ({
  id: "1",
  standard: 222,
  assetName: "Token001",
  amount: "1",
  name: "Token 001",
  description: "",
  image: "ipfs://QmImage",
  mediaType: "image/png",
  ticker: "",
  url: "",
  decimals: "",
  files: [],
  properties: [],
  extra: {},
  ...patch,
});

test("asset names are alphanumeric and leave room for the CIP-67 label", () => {
  assert.equal(assetNameFor("My Token #1"), "MyToken1");
  assert.equal(assetNameFor("a".repeat(40)).length, 28);
});

test("CIP-25 metadata lists the tokens by asset name and cuts long texts into pieces", () => {
  const long = "ä".repeat(40);
  const metadata = cip25Metadata("ab".repeat(28), [token({ description: long, extra: { traits: ["a", "b"], rank: 3 } })]);
  assert.deepEqual(Object.keys(metadata), ["ab".repeat(28)]);
  const entry = metadata["ab".repeat(28)].Token001;
  assert.equal(entry.name, "Token 001");
  assert.equal(entry.image, "ipfs://QmImage");
  // 40 characters of two bytes each: 32 fit into the 64 bytes of a piece
  assert.deepEqual(entry.description, ["ä".repeat(32), "ä".repeat(8)]);
  assert.deepEqual(entry.traits, ["a", "b"]);
  assert.equal(entry.rank, 3);
});

test("metadata that was put together elsewhere is written as it is", () => {
  // these names are fields of a fungible token in the form, for an NFT they are attributes like any other
  const metadata = { name: "Robot #1", image: "ipfs://QmImage", url: "https://example.org", ticker: "RBT", decimals: "none", logo: "round", files: [{ src: "ipfs://QmFile", note: "kept" }], story: "ä".repeat(40) };
  const ready = token({ name: "ignored", image: "ignored", properties: [{ key: "ignored", value: "x" }], metadata });
  assert.deepEqual(tokenMetadata(ready), metadata);
  const entry = cip25Metadata("ab".repeat(28), [ready])["ab".repeat(28)].Token001;
  assert.deepEqual(entry, { ...metadata, story: ["ä".repeat(32), "ä".repeat(8)] });
});

test("CIP-25 metadata of a fungible token carries its logo as image", () => {
  const metadata = cip25Metadata("ab".repeat(28), [token({ standard: 333, ticker: "TKN", decimals: "6" })]);
  assert.deepEqual(metadata["ab".repeat(28)].Token001, { name: "Token 001", ticker: "TKN", decimals: 6, image: "ipfs://QmImage" });
});

test("tokens named by a hash and without a picture stay out of the feed", () => {
  const hex = (text) => Buffer.from(text, "utf8").toString("hex");
  assert.equal(isPresentable({ maName: hex("Foxxy002"), name: "Foxxy #2", image: "" }), true);
  assert.equal(isPresentable({ maName: "000de140" + hex("Foxxy002"), name: "", image: "" }), true);
  // a name of raw bytes, as contracts use for their own bookkeeping
  assert.equal(isPresentable({ maName: "f3a9c1ffee0102", name: "\uFFFD\uFFFD", image: "" }), false);
  assert.equal(isPresentable({ maName: "f3a9c1ffee0102", name: "", image: "" }), false);
  // with a picture it is somebody's token after all
  assert.equal(isPresentable({ maName: "f3a9c1ffee0102", name: "Fluid tokens bond", image: "ipfs://Qm" }), true);
  // the royalty token
  assert.equal(isPresentable({ maName: "", name: "", image: "" }), true);
});

test("an asset name is text only where its bytes are", () => {
  const hex = (text) => Buffer.from(text, "utf8").toString("hex");
  assert.equal(assetNameText(hex("Foxxy002")), "Foxxy002");
  assert.equal(assetNameText("000de140" + hex("Foxxy002")), "Foxxy002");
  assert.equal(assetNameText("f3a9c1ffee0102"), undefined);
  assert.equal(assetNameText(""), undefined);
});

test("token metadata contains only what is set", () => {
  assert.deepEqual(tokenMetadata(token()), { name: "Token 001", image: "ipfs://QmImage", mediaType: "image/png" });
  assert.deepEqual(tokenMetadata(token({ standard: 333, ticker: "TKN", decimals: "6", properties: [{ key: "artist", value: "me" }], extra: { traits: ["a", "b"] } })), {
    name: "Token 001",
    ticker: "TKN",
    decimals: 6,
    logo: "ipfs://QmImage",
    artist: "me",
    traits: ["a", "b"],
  });
});

test("edited metadata becomes the token list again", () => {
  const original = [
    token({ amount: "5", description: "d".repeat(100), files: [{ name: "full", mediaType: "image/png", src: "ipfs://QmFull" }], properties: [{ key: "artist", value: "me" }], extra: { traits: ["a", "b"], rank: 3 } }),
  ];
  const edited = tokensMetadata(original);
  assert.deepEqual(Object.keys(edited), ["Token001"]);
  edited.Second = { name: "Second", image: ["ipfs://", "QmSecond"] };

  const tokens = tokensFromMetadata(edited, original);
  assert.equal(tokens.length, 2);
  assert.equal(tokens[0].id, "1");
  assert.equal(tokens[0].amount, "5");
  assert.deepEqual(tokens[0].properties, [{ key: "artist", value: "me" }]);
  assert.deepEqual(tokens[0].extra, { traits: ["a", "b"], rank: 3 });
  assert.deepEqual(tokenMetadata(tokens[0]), tokenMetadata(original[0]));
  assert.equal(tokens[1].assetName, "Second");
  assert.equal(tokens[1].image, "ipfs://QmSecond");
  assert.equal(tokens[1].amount, "1");

  assert.throws(() => tokensFromMetadata([], []), /object/);
  assert.throws(() => tokensFromMetadata({ ["x".repeat(29)]: { name: "x" } }, []), /bytes/);
});

test("a policy locks at the last slot its script can still validate", () => {
  const sig = { type: "sig", keyHash: "aa" };
  const before = (slot) => ({ type: "before", slot });
  const lock = (script) => policyLockSlot(JSON.stringify(script));

  // all: the first time lock ends it
  assert.equal(lock({ type: "all", scripts: [sig, before(500)] }), 500);
  assert.equal(lock({ type: "all", scripts: [sig, before(500), before(300)] }), 300);
  assert.equal(lock({ type: "all", scripts: [sig, before(500), { type: "any", scripts: [before(300)] }] }), 300);
  assert.equal(lock(before(700)), 700);

  // any: a branch without time lock keeps it open, otherwise the last one ends it
  assert.equal(lock({ type: "any", scripts: [sig, before(500)] }), undefined);
  assert.equal(lock({ type: "any", scripts: [before(300), before(500)] }), 500);

  // atLeast: open as long as enough branches are
  assert.equal(lock({ type: "atLeast", required: 1, scripts: [sig, before(500)] }), undefined);
  assert.equal(lock({ type: "atLeast", required: 2, scripts: [sig, before(500)] }), 500);
  assert.equal(lock({ type: "atLeast", required: 2, scripts: [before(100), before(300), before(500)] }), 300);
  assert.equal(lock({ type: "atLeast", required: 2, scripts: [sig, sig, before(500)] }), undefined);

  // nested
  assert.equal(lock({ type: "all", scripts: [sig, { type: "any", scripts: [sig, before(300)] }] }), undefined);
  assert.equal(lock({ type: "all", scripts: [before(900), { type: "any", scripts: [sig, before(300)] }] }), 900);
  assert.equal(lock({ type: "any", scripts: [{ type: "all", scripts: [sig, before(300)] }, { type: "all", scripts: [sig, before(800)] }] }), 800);

  // "after" opens a script, it never locks one
  assert.equal(lock({ type: "all", scripts: [sig, { type: "after", slot: 100 }] }), undefined);

  assert.equal(lock(sig), undefined);
  assert.equal(policyLockSlot(null), undefined);
  assert.equal(policyLockSlot("not json"), undefined);
});

// ---------------------------------------------------------------------------
// Uploads to IPFS
// ---------------------------------------------------------------------------

test("a visitor stores only so much on IPFS within a day, and so do all together", () => {
  const meter = new UploadMeter({ filesPerDay: 3, bytesPerDay: 100, totalBytesPerDay: 150 });
  const hour = 60 * 60 * 1000;
  assert.equal(meter.admit("a", 40, 0), undefined);
  assert.equal(meter.admit("a", 40, hour), undefined);
  // too many bytes for one visitor, which is not counted
  assert.match(meter.admit("a", 40, 2 * hour), /one visitor/);
  assert.equal(meter.admit("a", 20, 2 * hour), undefined);
  // too many files, however small
  assert.match(meter.admit("a", 0, 3 * hour), /one visitor/);
  // another visitor has an allowance of their own, until all together have used theirs
  assert.equal(meter.admit("b", 50, 3 * hour), undefined);
  assert.match(meter.admit("b", 1, 3 * hour), /within a day/);
  assert.doesNotMatch(meter.admit("b", 1, 3 * hour), /one visitor/);
  // a day after the first upload everything starts anew
  assert.equal(meter.admit("a", 100, 24 * hour), undefined);
  assert.equal(meter.admit("b", 50, 24 * hour), undefined);
});

test("the limits of uploads come from the environment where it sets them", () => {
  assert.deepEqual(uploadLimitsFrom({}), DEFAULT_UPLOAD_LIMITS);
  assert.deepEqual(uploadLimitsFrom({ IPFS_UPLOAD_FILES_PER_DAY: "100", IPFS_UPLOAD_GB_PER_DAY: "0.5", IPFS_UPLOAD_TOTAL_GB_PER_DAY: "2" }), {
    filesPerDay: 100,
    bytesPerDay: 536_870_912,
    totalBytesPerDay: 2_147_483_648,
  });
  // nothing that is no positive number switches a limit off
  assert.deepEqual(uploadLimitsFrom({ IPFS_UPLOAD_FILES_PER_DAY: "0", IPFS_UPLOAD_GB_PER_DAY: "many", IPFS_UPLOAD_TOTAL_GB_PER_DAY: " " }), DEFAULT_UPLOAD_LIMITS);
  // the largest drop fits into what one visitor may store
  assert.ok(DEFAULT_UPLOAD_LIMITS.filesPerDay > 10_000);
});
