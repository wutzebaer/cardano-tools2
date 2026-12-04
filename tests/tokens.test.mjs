// How tokens are read and listed. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { groupFeed } from "../app/browse/groupTokens.ts";
import { cip25Metadata } from "../app/cardano/metadata.ts";
import { REFERENCE_LABEL, USER_LABEL } from "../app/cardano/dropScript.ts";
import { policyRegistration } from "../app/cardano/registration.ts";
import { errorToMessage } from "../app/cardano/errors.ts";
import { formatAda, formatTokenAmount, shortenId } from "../app/cardano/format.ts";
import { assetNameFromHex, cip67Label } from "../app/cardano/hex.ts";
import { toIpfsUrl } from "../app/cardano/ipfs.ts";
import { metadataDecimals, parseMetadata, toDisplayMetadata, tokenFiles, tokenImage } from "../app/cardano/tokenMetadata.ts";
import { parseRegistryEntries, parseRegistryEntry } from "../app/cardano/tokenRegistry.ts";
import { estimateValues, parseSalesAverage, parseTokenPrice } from "../app/cardano/tokenValue.ts";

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

// ---------------------------------------------------------------------------
// Browse feed
// ---------------------------------------------------------------------------

test("the feed collapses a policy with several tokens into one entry", () => {
  const token = (policy, fingerprint, mintId) => ({ maPolicyId: policy, maFingerprint: fingerprint, maMintId: mintId, maName: "" });
  const feed = [token("a", "a1", 9), token("b", "b1", 8), token("a", "a2", 7), token("c", "c1", 6), token("a", "a3", 5), token("b", "b2", 4), token("a", "a1", 3)];
  const entries = groupFeed(feed);

  // policy a has three different tokens and takes the place of its first one, b and c stay single
  assert.deepEqual(
    entries.map((entry) => (entry.kind === "collection" ? `${entry.policyId}:${entry.tokens.map((t) => t.maFingerprint).join("+")}` : entry.token.maFingerprint)),
    ["a:a1+a2+a3", "b1", "c1", "b2"]
  );
  // below the threshold nothing is grouped
  assert.equal(groupFeed(feed.slice(0, 4)).every((entry) => entry.kind === "token"), true);
});

test("the feed shows a token that is minted repeatedly only once", () => {
  const token = (policy, fingerprint, mintId, quantity = 1) => ({ maPolicyId: policy, maFingerprint: fingerprint, maMintId: mintId, maName: "", quantity });
  const entries = groupFeed([token("a", "a1", 9), token("b", "b1", 8, 5), token("a", "a1", 7), token("b", "b2", 6, 50), token("a", "a1", 5), token("b", "b1", 4, 20)]);

  // the single entry tells how many tokens its mints created, a token minted once does not
  assert.deepEqual(
    entries.map((entry) => entry.kind === "token" && `${entry.token.maFingerprint}@${entry.token.maMintId}:${entry.minted}`),
    ["a1@9:3", "b1@8:25", "b2@6:undefined"]
  );
});

// ---------------------------------------------------------------------------
// Reading tokens: names, amounts and metadata as the lists show them
// ---------------------------------------------------------------------------

const hexOf = (text) => Buffer.from(text, "utf8").toString("hex");

test("a CIP-67 label is read from an asset name only where its checksum fits", () => {
  assert.equal(cip67Label(`000643b0${hexOf("Robot")}`), 100);
  assert.equal(cip67Label(`000de140${hexOf("Robot")}`), 222);
  assert.equal(cip67Label(`0014df10${hexOf("Robot")}`), 333);
  // the labels the drop contract writes are the ones read here
  assert.equal(cip67Label(REFERENCE_LABEL), 100);
  assert.equal(cip67Label(USER_LABEL), 222);
  // a wrong checksum, a plain name and a name too short for a label
  assert.equal(cip67Label(`000de150${hexOf("Robot")}`), undefined);
  assert.equal(cip67Label(hexOf("Robot")), undefined);
  assert.equal(cip67Label("0006"), undefined);

  assert.equal(assetNameFromHex(`000de140${hexOf("Robot")}`), "Robot");
  assert.equal(assetNameFromHex(hexOf("Robot")), "Robot");
  assert.equal(assetNameFromHex(""), "");
});

test("amounts and ids are written the same way everywhere", () => {
  assert.equal(formatAda(1_500_000), "1.5 ₳");
  assert.equal(formatAda(1_234_567_890), "1,234.57 ₳");
  assert.equal(formatAda(0), "0.0 ₳");
  assert.equal(formatAda(undefined), "");
  assert.equal(formatTokenAmount(1_234_567, 6), "1.234567");
  assert.equal(formatTokenAmount(1_234_567), "1,234,567");
  assert.equal(formatTokenAmount(undefined), "");
  assert.equal(shortenId("abcdefghijklmnop", 3), "abc…nop");
  assert.equal(shortenId("abcdefg", 3), "abcdefg");
});

test("addresses of files become links a browser can load", () => {
  assert.equal(toIpfsUrl("ipfs://QmFile"), "https://cardano-tools.io/ipfs/QmFile");
  assert.equal(toIpfsUrl("ipfs://ipfs/QmFile"), "https://cardano-tools.io/ipfs/QmFile");
  // CIP-25 cuts a long address into pieces
  assert.equal(toIpfsUrl(["ipfs://Qm", "File"]), "https://cardano-tools.io/ipfs/QmFile");
  assert.equal(toIpfsUrl("ar://abc"), "https://arweave.net/abc");
  assert.equal(toIpfsUrl("https://example.org/a.png"), "https://example.org/a.png");
  assert.equal(toIpfsUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(toIpfsUrl(null), "");
});

test("metadata is flattened to one line per value, with texts in pieces joined again", () => {
  const metadata = parseMetadata(
    JSON.stringify({
      name: "Robot #1",
      image: ["ipfs://Qm", "Image"],
      rank: 1234.5,
      attributes: { eyes: "blue" },
      tags: ["a", "b"],
      files: [
        { name: "Full size", mediaType: "image/png", src: ["ipfs://Qm", "Full"] },
        { mediaType: "image/png", src: "ipfs://QmImage" },
      ],
    })
  );
  assert.equal(metadata.name, "Robot #1");
  assert.equal(metadata.image, "ipfs://QmImage");
  assert.equal(metadata.rank, "1,234.5");
  assert.equal(metadata["attributes / eyes"], "blue");
  assert.equal(metadata["tags / 0"], "a");
  assert.equal(metadata["tags / 1"], "b");
  assert.equal(tokenImage(metadata), "ipfs://QmImage");
  // the file that is the picture itself is not listed a second time
  assert.deepEqual(tokenFiles(metadata, "ipfs://QmImage"), [{ name: "Full size", mediaType: "image/png", src: "ipfs://QmFull" }]);
  assert.deepEqual(toDisplayMetadata({ name: "Robot #1", image: "ipfs://QmImage", eyes: "blue", "files / 0 / src": "ipfs://QmFull" }), { eyes: "blue" });
  assert.deepEqual(toDisplayMetadata({ name: "Robot #1", attributes: { eyes: "red" } }), { eyes: "red" });

  assert.equal(tokenImage({ logo: "ipfs://QmLogo" }), "ipfs://QmLogo");
  assert.equal(tokenImage({}), "");
  assert.deepEqual(parseMetadata("not json"), {});
});

test("CIP-25 metadata is found under its policy and asset name, written as text or as hex", () => {
  const policyId = "ab".repeat(28);
  const other = { name: "Another one" };
  const asText = JSON.stringify({ 721: { [policyId]: { Other: other, Robot: { name: "Robot" } } } });
  const asHex = JSON.stringify({ 721: { [policyId]: { [hexOf("Other")]: other, [hexOf("Robot")]: { name: "Robot" } } } });
  assert.deepEqual(parseMetadata(asText, policyId, hexOf("Robot")), { name: "Robot" });
  assert.deepEqual(parseMetadata(asHex, policyId, hexOf("Robot")), { name: "Robot" });
  // a CIP-68 token is listed without its label
  assert.deepEqual(parseMetadata(asText, policyId, `000de140${hexOf("Robot")}`), { name: "Robot" });
  // metadata that is not wrapped stays as it is
  assert.deepEqual(parseMetadata(JSON.stringify({ name: "Plain" }), policyId, hexOf("Robot")), { name: "Plain" });
});

test("decimals are read as a number however the metadata writes them", () => {
  assert.equal(metadataDecimals({ decimals: 6 }), 6);
  assert.equal(metadataDecimals({ decimals: "6" }), 6);
  assert.equal(metadataDecimals({ decimals: "six" }), 0);
  assert.equal(metadataDecimals({}), 0);
});

test("an error is told in its own words, a failure of the live server by its number", () => {
  assert.equal(errorToMessage(new Error("Too little ADA")), "Too little ADA");
  assert.equal(errorToMessage(new Error("Mint stopped", { cause: new Error("declined") })), "Mint stopped, declined");
  // CIP-30 wallets answer with an object that has no message
  assert.equal(errorToMessage({ code: 2, info: "User declined to sign" }), "User declined to sign");
  assert.equal(errorToMessage("plain text"), "plain text");
  assert.equal(errorToMessage({ digest: "123456" }), "The server could not answer this request. Please try again in a moment. (error 123456)");
  assert.equal(errorToMessage(null), "An unexpected error occurred.");
});

test("the two places that cut long metadata texts cut them alike", () => {
  // one, two, three and four bytes per character, so the pieces end at different places than characters do
  const long = `${"a".repeat(63)}ä${"€".repeat(30)}${"😀".repeat(20)} and some more text at the end`;
  const fromMint = cip25Metadata("ab".repeat(28), [token({ description: long })])["ab".repeat(28)].Token001.description;
  const registration = policyRegistration({ policyId: "ab".repeat(28), name: "Name", description: long, nonce: 1 });
  const entry = (map, key) => map.map.find(({ k }) => k.int === key).v;
  const collection = entry(entry(entry(entry(registration, 1), 6), 25), 1);
  const fromRegistration = entry(collection, 1).list.map((piece) => piece.string);
  assert.deepEqual(fromMint, fromRegistration);
  assert.equal(fromMint.join(""), long);
  assert.ok(fromMint.length > 1 && fromMint.every((piece) => new TextEncoder().encode(piece).length <= 64));
});

test("an entry of the token registry gives name, decimals and a picture", () => {
  const answer = {
    subject: "0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa4e49474854",
    name: { sequenceNumber: 0, value: "NIGHT" },
    ticker: { sequenceNumber: 0, value: "NIGHT" },
    url: { sequenceNumber: 0, value: "https://midnight.network" },
    decimals: { sequenceNumber: 0, value: 6 },
    logo: { sequenceNumber: 0, value: "iVBORw0KGgo=" },
  };
  assert.deepEqual(parseRegistryEntry(answer), {
    name: "NIGHT",
    description: undefined,
    ticker: "NIGHT",
    url: "https://midnight.network",
    decimals: 6,
    logo: "data:image/png;base64,iVBORw0KGgo=",
  });
});

test("what the token registry says is not trusted blindly", () => {
  // no link for something that is no web address, no picture from something that is no base64, no absurd decimals
  const entry = parseRegistryEntry({ name: { value: "X" }, url: { value: "javascript:alert(1)" }, logo: { value: "<svg onload=1>" }, decimals: { value: 400 } });
  assert.deepEqual(entry, { name: "X", description: undefined, ticker: undefined, url: undefined, decimals: undefined, logo: undefined });
  assert.equal(parseRegistryEntry({ subject: "00" }), null);
  assert.equal(parseRegistryEntry(null), null);
});

test("a query of the token registry gives the entries by token, without the unknown ones", () => {
  const answer = {
    subjects: [
      { subject: "aa", name: { value: "NIGHT" }, ticker: { value: "NIGHT" }, decimals: { value: 6 }, logo: { value: "iVBORw0KGgo=" } },
      { subject: "bb" },
      { name: { value: "no subject" } },
    ],
  };
  assert.deepEqual(parseRegistryEntries(answer), { aa: { name: "NIGHT", ticker: "NIGHT", decimals: 6 } });
  assert.deepEqual(parseRegistryEntries(null), {});
  assert.deepEqual(parseRegistryEntries({ subjects: "x" }), {});
});

test("a token has a price where it is really traded", () => {
  const metrics = { asset: { metadata: { decimals: 6 } }, price: 0.359, liquidity: 13594737 };
  assert.deepEqual(parseTokenPrice(metrics), { ada: 0.359, decimals: 6 });
  assert.equal(parseTokenPrice({ ...metrics, liquidity: 12 }), null);
  assert.equal(parseTokenPrice({ ...metrics, price: 0 }), null);
  assert.equal(parseTokenPrice(null), null);
});

test("an NFT is worth the average of the last ten sales of its collection", () => {
  const sales = (prices) => [{ result: { data: { results: prices.map((price) => ({ eventType: "sweep", price })) } } }];
  assert.equal(parseSalesAverage(sales([500_000_000, 600_000_000, 0])), 550);
  // the eleventh sale no longer counts
  assert.equal(parseSalesAverage(sales([...Array(10).fill(100_000_000), 9_000_000_000])), 100);
  assert.equal(parseSalesAverage(sales([])), null);
  assert.equal(parseSalesAverage([{ error: {} }]), null);
});

test("tokens are valued at their price, single tokens at what their policy sold for", () => {
  const tokens = [
    { maPolicyId: "aa", maName: "01", maFingerprint: "night", quantity: 37_362_442_780 },
    { maPolicyId: "bb", maName: "02", maFingerprint: "nft", quantity: 1 },
    { maPolicyId: "cc", maName: "03", maFingerprint: "registered", quantity: 500 },
    { maPolicyId: "dd", maName: "04", maFingerprint: "unknown", quantity: 7 },
  ];
  const values = estimateValues(tokens, { aa01: { ada: 0.5, decimals: 6 }, cc03: { ada: 2 } }, { bb: 513, dd: 9 }, { cc03: 2 });
  assert.deepEqual(values, {
    night: { ada: 18_681.22139, kind: "price" },
    nft: { ada: 513, kind: "sales" },
    registered: { ada: 10, kind: "price" },
  });
});
