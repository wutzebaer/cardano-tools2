// The file and the links for Minswap's list of verified tokens. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Address } from "@emurgo/cardano-serialization-lib-nodejs";
import { MINSWAP_FEE_ADDRESS, minswapEntryErrors, minswapFeeMessage, minswapNewFileUrl, minswapYaml } from "../app/cardano/minswap.ts";

const entry = {
  project: 'Tools "Token"',
  categories: ["DeFi", "Other"],
  decimals: 6,
  socialLinks: { website: "https://cardano-tools.io", twitter: " https://x.com/wutzebaer1 ", discord: "" },
};

test("the file has the fields of the README, texts quoted, empty links left out", () => {
  assert.equal(
    minswapYaml(entry),
    ['project: "Tools \\"Token\\""', "categories:", '  - "DeFi"', '  - "Other"', "decimals: 6", "socialLinks:", '  website: "https://cardano-tools.io"', '  twitter: "https://x.com/wutzebaer1"', "verified: true", ""].join("\n")
  );
});

test("without links there is no socialLinks block", () => {
  assert.ok(!minswapYaml({ ...entry, socialLinks: {} }).includes("socialLinks"));
});

test("missing pieces are named", () => {
  assert.deepEqual(minswapEntryErrors({ project: " ", categories: [], decimals: 0, socialLinks: { website: "http://x" } }), ["the project name", "at least one category", "links that start with https://"]);
  assert.deepEqual(minswapEntryErrors(entry), []);
});

test("the fee message carries the last four characters of the policy and the ticker", () => {
  assert.equal(minswapFeeMessage("29d222ce763455e3d7a09a665ce554f00ac89d2e99a1a83d267170c6", " MIN "), "Verify 70c6 MIN");
});

test("the GitHub link names the file after the token and carries its content", () => {
  const url = new URL(minswapNewFileUrl("abc", "project: x\n"));
  assert.equal(url.pathname, "/minswap/minswap-tokens/new/main/src/tokens");
  assert.equal(url.searchParams.get("filename"), "abc.yaml");
  assert.equal(url.searchParams.get("value"), "project: x\n");
});

test("the fee address is a valid mainnet address", () => {
  assert.equal(Address.from_bech32(MINSWAP_FEE_ADDRESS).network_id(), 1);
});
