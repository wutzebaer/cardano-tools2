/**
 * The other services of the site for AI agents: the history and the year of an address, the newest tokens, and links
 * that open a page of the site filled in for what needs a wallet. No tool holds keys or signs: whoever owns the wallet
 * opens the link, checks everything and signs on the page. Server only.
 */
import { getPoolList, getTokenFeed } from "@cardano/dbsync";
import { LOVELACE_PER_ADA } from "@cardano/format";
import { explorerTxUrl } from "@cardano/network";
import { isPresentable } from "@cardano/readableName";
import { SITE_URL } from "@cardano/site";
import { isListed } from "@cardano/technicalToken";
import { isPoolId } from "@cardano/validation";
import { resolvePool } from "../rewards/rewardsFormLogic";
import { loadPrices, loadStatement, type Currency } from "../statement/loadStatement";
import { priceAt } from "../statement/statement";
import { loadWrapped, wrappedYear } from "../wrapped/wrappedLogic";
import { tokenItem, ToolError } from "./tools";

const ada = (lovelace: number) => Math.round((lovelace / LOVELACE_PER_ADA) * 1_000_000) / 1_000_000;
const MAX_ENTRIES = 500;

const OPERATIONS: Record<string, string> = {
  IN: "received",
  OUT: "sent",
  WITHDRAW: "reward withdrawal",
  REWARD_member: "staking reward",
  REWARD_leader: "pool operator reward",
  REWARD_refund: "deposit refund",
  REWARD_reserves: "reserves payout",
  REWARD_treasury: "treasury payout",
};

/**
 * Transactions and rewards of an address in one calendar year (UTC), each with the change in ADA and, if asked, its
 * value at the time. Without the running balance the statement page shows: the agent learns what happened, not what
 * the address holds.
 */
export async function accountStatement(address: string, year: number, currency?: string) {
  const fiat = currency ? (currency.toUpperCase() as Currency) : null;
  if (fiat && fiat !== "EUR" && fiat !== "USD") throw new ToolError("The currency is EUR or USD.");
  const [statement, prices] = await Promise.all([loadStatement([address.trim()]), fiat ? loadPrices(fiat) : null]);
  if (!statement.ok) throw new ToolError(statement.error);
  if (prices && !prices.ok) throw new ToolError(prices.error);
  const rows = statement.value.filter((row) => new Date(row.timestamp).getUTCFullYear() === year);
  const sum = (pick: (row: (typeof rows)[number]) => number) => ada(rows.reduce((total, row) => total + pick(row), 0));
  const entries = rows.slice(-MAX_ENTRIES).map((row) => {
    const price = prices?.ok ? priceAt(prices.value, Date.parse(row.timestamp) / 1000) : undefined;
    return {
      time: row.timestamp,
      epoch: row.epoch,
      what: row.operations.map((operation) => OPERATIONS[operation] ?? operation),
      changeAda: ada(row.change),
      ...(fiat ? { value: price == null ? null : Math.round(((price * row.change) / LOVELACE_PER_ADA) * 100) / 100 } : {}),
      transaction: row.txHash ? explorerTxUrl(row.txHash) : null,
    };
  });
  return {
    address: address.trim(),
    year,
    timeZone: "UTC",
    ...(fiat ? { currency: fiat, prices: "ADA price at the time: Kraken daily close, weekly before the last two years" } : {}),
    totals: { entries: rows.length, receivedAda: sum((row) => row.in), sentAda: sum((row) => row.out), rewardsAda: sum((row) => row.rewards), withdrawnAda: sum((row) => row.withdrawn) },
    entries,
    ...(rows.length > MAX_ENTRIES ? { note: `Only the last ${MAX_ENTRIES} of ${rows.length} entries are listed. The page has all of them, as CSV too.` } : {}),
    page: `${SITE_URL}/statement`,
  };
}

/** The year of an address in numbers, the way the shareable page shows it: no balances. */
export async function cardanoWrapped(address: string, year?: number) {
  const shown = year ?? wrappedYear();
  const wrapped = await loadWrapped(address.trim(), shown);
  if ("error" in wrapped) throw new ToolError(wrapped.error);
  return {
    year: wrapped.year,
    name: wrapped.name,
    stakeAddress: wrapped.stakeAddress,
    persona: wrapped.persona,
    rewardsAda: Math.round(wrapped.rewardsAda * 100) / 100,
    rewardsUsdOnPayoutDays: wrapped.rewardsUsd == null ? null : Math.round(wrapped.rewardsUsd * 100) / 100,
    epochsWithRewards: wrapped.rewardEpochs,
    transactions: wrapped.transactions,
    onChainSince: wrapped.firstYear,
    pool: wrapped.poolTicker,
    drep: wrapped.vote,
    page: `${SITE_URL}/wrapped/${encodeURIComponent(address.trim())}`,
  };
}

/** The newest NFTs and tokens minted on Cardano, as the browse page lists them. */
export async function recentMints(limit: number) {
  const tokens = (await getTokenFeed()).filter((token) => isListed(token.maName) && isPresentable(token));
  return {
    tokens: tokens.slice(0, limit).map((token) => ({ ...tokenItem(token), page: `${SITE_URL}/browse/token/${token.maFingerprint}` })),
    page: `${SITE_URL}/browse`,
  };
}

function link(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") query.set(key, String(value));
  const text = query.toString();
  return `${SITE_URL}${path}${text ? `?${text}` : ""}`;
}

const SIGN_NOTE = "Open the link, connect the wallet and check everything on the page before signing. Nothing is sent before the wallet owner signs there.";

export function mintTokenLink(token: { name: string; amount: number; ticker?: string; decimals?: number; description?: string; url?: string }) {
  const name = token.name.trim();
  if (!/[a-z0-9]/i.test(name)) throw new ToolError("The name needs letters or numbers.");
  if (token.url && !/^https:\/\/\S+$/.test(token.url)) throw new ToolError("The url starts with https://.");
  return {
    link: link("/mint", { kind: "fungible", name, amount: token.amount, ticker: token.ticker?.trim(), decimals: token.decimals, description: token.description?.trim(), url: token.url }),
    whatHappens:
      "A CIP-68 fungible token is minted into the connected wallet under a policy of that wallet. A logo can be added on the page. The wallet pays the network fee and the ADA that has to stay with the token, the page shows the costs before signing; there is no service fee.",
    nfts: `NFTs need their images, which are uploaded on the page: ${SITE_URL}/mint`,
    note: SIGN_NOTE,
  };
}

export async function rewardDelegatorsLink(input: { pool: string; ada?: number; epoch?: number; minStakeAda?: number; message?: string }) {
  const pools = await getPoolList().catch(() => []);
  const pool = input.pool.trim();
  if (!isPoolId(pool) && !resolvePool(pool, pools)) throw new ToolError(`No single pool with the ticker ${pool}. Give the pool id (pool1…).`);
  if (input.message && new TextEncoder().encode(input.message).length > 64) throw new ToolError("The message is at most 64 bytes.");
  return {
    link: link("/rewards", { pool, ada: input.ada, epoch: input.epoch, minStake: input.minStakeAda, message: input.message }),
    whatHappens:
      "ADA and, if added on the page, tokens of the connected wallet are sent to the delegators of the pool, in proportion to their stake in the chosen epoch, in as few transactions as possible. The page lists every recipient and amount before anything is signed.",
    note: SIGN_NOTE,
  };
}

export function timelockLink(input: { ada?: number; until?: string }) {
  let until: string | undefined;
  if (input.until) {
    const time = Date.parse(input.until);
    if (!Number.isFinite(time)) throw new ToolError("until is a date and time, e.g. 2027-06-01T00:00:00Z.");
    if (time <= Date.now()) throw new ToolError("until lies in the past.");
    until = new Date(time).toISOString();
  }
  return {
    link: link("/timelock", { ada: input.ada, until }),
    whatHappens:
      "ADA and, if added on the page, tokens are locked at a native script of the connected wallet's own key until the date. Before it nobody can move them, not even the owner; after it only the owner can take them back on the same page. No smart contract and nobody else holds them.",
    note: SIGN_NOTE,
  };
}

const PAGES = {
  burn: { path: "/burn", text: "Burn tokens and NFTs of policies the connected wallet signs for, as long as the policy is not locked." },
  drops: { path: "/drop", text: "The NFT drops created in this browser: what is sold, and closing them. A new drop starts on the mint page." },
  close_wallet: {
    path: "/close",
    text: "Empty a wallet into a new address: all ADA and tokens in one go, and stop staking on the way out. The new address is typed on the page by the owner; a link never fills it in, so that nobody can be sent there with someone else's address.",
  },
  wallet_viewer: { path: "/my", text: "The ADA, tokens and NFTs of a wallet or address and what they are worth." },
} as const;

export type WalletPage = keyof typeof PAGES;
export const WALLET_PAGES = Object.keys(PAGES) as [WalletPage, ...WalletPage[]];

export function walletPageLink(page: WalletPage, address?: string) {
  const target = PAGES[page];
  return { link: link(target.path, page === "wallet_viewer" ? { address: address?.trim() } : {}), whatHappens: target.text, note: page === "wallet_viewer" ? "The page shows the holdings; this server does not give them out." : SIGN_NOTE };
}
