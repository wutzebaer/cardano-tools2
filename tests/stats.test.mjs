// What the site counts for its operator, and the small helpers around a request. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { forwardedFor } from "../app/cardano/site.ts";
import { isListed, technicalToken } from "../app/cardano/technicalToken.ts";
import { markerName } from "../app/cardano/dropScript.ts";
import { transactionKind } from "../app/cardano/txReport.ts";
import { countLoad, countView, metricsText, pageOf } from "../app/stats/statsStore.ts";

test("a view is counted for its page, made-up paths count as other", () => {
  assert.equal(pageOf("/"), "home");
  assert.equal(pageOf("/mint"), "mint");
  assert.equal(pageOf("/drop/abc/def"), "drop");
  assert.equal(pageOf("/koios"), "koios");
  assert.equal(pageOf("/wp-admin/setup.php"), "other");
  assert.equal(pageOf("/Mint"), "other");
});

test("the counts for Prometheus name every page and every kind of transaction from the start", async () => {
  const text = await metricsText();
  assert.match(text, /^cardano_tools_visitors_total \d+$/m);
  assert.match(text, /^cardano_tools_visitors_today \d+$/m);
  for (const page of ["home", "koios", "votes", "other"]) assert.match(text, new RegExp(`^cardano_tools_page_views_total\\{page="${page}"\\} \\d+$`, "m"));
  for (const kind of ["mint", "drop-buy", "send"]) assert.match(text, new RegExp(`^cardano_tools_transactions_total\\{kind="${kind}"\\} \\d+$`, "m"));
  assert.equal(text.endsWith("\n"), true);
  // every sample has its HELP and TYPE line
  assert.equal(text.match(/^# TYPE /gm).length, 6);
});

test("a page that was only loaded is no visitor and no view", async () => {
  const count = async (name, page) => Number((await metricsText()).match(new RegExp(`^cardano_tools_${name}(?:\\{page="${page}"\\})? (\\d+)$`, "m"))[1]);
  const before = { loads: await count("page_loads_total", "tax"), views: await count("page_views_total", "tax"), visitors: await count("visitors_total") };
  await countLoad("/tax");
  await countLoad("/tax");
  assert.equal(await count("page_loads_total", "tax"), before.loads + 2);
  assert.equal(await count("page_views_total", "tax"), before.views);
  assert.equal(await count("visitors_total"), before.visitors);
  // a person counts as a view, and as a visitor once however many pages they open
  await countView("/tax", "203.0.113.7", "test browser");
  await countView("/tax", "203.0.113.7", "test browser");
  assert.equal(await count("page_views_total", "tax"), before.views + 2);
  assert.equal(await count("visitors_total"), before.visitors + 1);
});

/** As much of a transaction as its kind is told from. */
const tx = ({ minted, redeemers = 0, vote = false, certs = 0, withdrawals = 0 } = {}) => ({
  body: () => ({
    mint: () => (minted == null ? undefined : { as_positive_multiasset: () => ({ len: () => minted }) }),
    voting_procedures: () => (vote ? {} : undefined),
    certs: () => (certs ? { len: () => certs } : undefined),
    withdrawals: () => (withdrawals ? { len: () => withdrawals } : undefined),
  }),
  witness_set: () => ({ redeemers: () => (redeemers ? { len: () => redeemers } : undefined) }),
});

test("the kind of a transaction is told from what it does and the page it was sent from", () => {
  assert.equal(transactionKind(tx({ minted: 1 }), "/mint"), "mint");
  assert.equal(transactionKind(tx({ minted: 0 }), "/burn"), "burn");
  // only the drop contract runs a script when it mints
  assert.equal(transactionKind(tx({ minted: 1, redeemers: 1 }), "/drop"), "drop-create");
  assert.equal(transactionKind(tx({ minted: 1, redeemers: 1 }), "/drop/abc"), "drop-buy");
  assert.equal(transactionKind(tx({ minted: 0, redeemers: 2 }), "/drop/abc"), "drop-burn");
  assert.equal(transactionKind(tx({ vote: true, certs: 1 }), "/votes"), "vote");
  assert.equal(transactionKind(tx({ certs: 1, withdrawals: 1 }), "/pool"), "delegation");
  assert.equal(transactionKind(tx({ withdrawals: 1 }), "/my"), "withdrawal");
  assert.equal(transactionKind(tx(), "/close"), "send");
});

test("tokens a policy needs to work are told apart, and only those nobody can own stay out of the lists", () => {
  // CIP-27: the token without a name sets the royalties
  assert.equal(technicalToken("")?.kind, "royalty");
  assert.equal(technicalToken(null)?.kind, "royalty");
  assert.equal(isListed(""), true);
  // the marker of a drop group
  assert.deepEqual(technicalToken(markerName(2)), { kind: "group", name: "Drop group 3", badge: "Drop", note: "Keeps a part of a drop while it is for sale" });
  assert.equal(isListed(markerName(0)), false);
  // CIP-68: the reference NFT (label 100), not the token people own (label 222)
  assert.equal(technicalToken(`000643b0${"ab".repeat(4)}`)?.kind, "reference");
  assert.equal(isListed(`000643b0${"ab".repeat(4)}`), false);
  assert.equal(technicalToken(`000de140${"ab".repeat(4)}`), undefined);
  assert.equal(isListed(`000de140${"ab".repeat(4)}`), true);
  // an ordinary name, also one that only starts like a marker
  assert.equal(technicalToken("526f626f7431"), undefined);
  assert.equal(technicalToken("67727058585858"), undefined);
});

test("the address of a visitor is the first one the proxy names", () => {
  assert.equal(forwardedFor(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.2" })), "203.0.113.7");
  assert.equal(forwardedFor(new Headers({ "x-forwarded-for": " 203.0.113.7 " })), "203.0.113.7");
  assert.equal(forwardedFor(new Headers()), undefined);
});
