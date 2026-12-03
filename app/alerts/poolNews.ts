/** The posts about the pool for its group: the plan and the result of an epoch, and every block the pool makes. */
import { chainJson } from "@cardano/chain";
import { currentEpoch, epochStartUnix, explorerBlockUrl, slotToUnix, unixToEpoch } from "@cardano/network";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { log } from "./alertLog";
import { saveStore, store } from "./alertStore";
import { battlesByEpoch, blockCaption, duePoolPosts, EpochBattles, EpochNumbers, funFact, initialPoolPostState, isBlockDue, planCaption, planFunFact, PoolBlock, PoolEpochFacts, PoolPostKind, resultCaption, scheduledBlocks } from "./poolPosts";
import { pushgatewayMetrics } from "./pushgateway";
import { send, sendPhoto } from "./telegram";

/** The one chat the posts about the pool go to. Fixed here and not by a command, so nobody can point the bot at another group. */
export const POOL_CHAT_ID = Number(process.env.TELEGRAM_POOL_CHAT_ID) || undefined;
/** How long a result waits for the leaderlog job to look at the battles of the epoch before it is posted without */
const BATTLES_WAIT_SECONDS = 3 * 60 * 60;
const OWN_URL = `http://127.0.0.1:${process.env.PORT || 3000}`;

/** Scheduled blocks and battles per epoch from the leaderlog job. Empty when the Pushgateway cannot be reached. */
export async function leaderlogNumbers() {
  const metrics = await pushgatewayMetrics();
  return { scheduled: scheduledBlocks(metrics), battles: battlesByEpoch(metrics) };
}

/**
 * Picture and text of a post about the pool, null when there is nothing to say about the epoch yet. `factStart` picks
 * the fun fact to start from instead of the epoch, for previews.
 */
export async function poolPost(kind: PoolPostKind, epoch: number, scheduled: Map<number, number>, battles: Map<number, EpochBattles>, factStart?: number): Promise<{ image: Blob; caption: string } | null> {
  const count = scheduled.get(epoch);
  if (kind === "plan" && count == null) return null;
  const facts = await chainJson<PoolEpochFacts>(`/pool/${POOL_ID}/epoch/${epoch}`);
  if (!facts) return null;
  // the page draws the picture, the bot runs in the same process and asks it directly
  const query = new URLSearchParams();
  if (count != null) query.set("scheduled", `${count}`);
  if (factStart != null) query.set("fact", `${factStart}`);
  const picture = await fetch(`${OWN_URL}/pool-post/${kind}/${epoch}${query.size > 0 ? `?${query}` : ""}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!picture.ok) throw new Error(`picture of the post: ${picture.status}`);
  // a plan speaks of the pool's history up to the last finished epoch, two before its own
  const numbers = await chainJson<EpochNumbers>(`/pool/${POOL_ID}/epoch/${kind === "plan" ? epoch - 2 : epoch}/facts`).catch(() => null);
  const caption =
    kind === "plan"
      ? planCaption(POOL_TICKER, facts, count!, SITE_URL, planFunFact(numbers, facts.stake, facts.delegators, count!, facts.expectedBlocks, epoch, factStart))
      : resultCaption(POOL_TICKER, facts, count, SITE_URL, battles.get(epoch), funFact(numbers, facts.stake, facts.delegators, factStart));
  return { image: await picture.blob(), caption };
}

/** Posts what is due about the pool to its group. Without a configured group nothing is posted anywhere. */
export async function postPoolNews() {
  if (!POOL_CHAT_ID) return;
  const now = currentEpoch();
  store.poolPosts ??= initialPoolPostState(now);
  const tip = await chainJson<number>("/tip");
  if (tip == null) return;
  const { scheduled, battles } = await leaderlogNumbers();
  for (const due of duePoolPosts(store.poolPosts, now, unixToEpoch(slotToUnix(tip)), scheduled)) {
    // the leaderlog job tells who took a missing block half an hour into the next epoch: the result waits for it, but not forever
    if (due.kind === "result" && (scheduled.get(due.epoch) ?? 0) > 0 && !battles.has(due.epoch) && Date.now() / 1000 - epochStartUnix(due.epoch + 1) < BATTLES_WAIT_SECONDS) continue;
    // an epoch without a block is not worth a message, neither as a plan nor as a result
    let worthPosting = due.post;
    if (worthPosting && due.kind === "result") {
      const facts = await chainJson<PoolEpochFacts>(`/pool/${POOL_ID}/epoch/${due.epoch}`);
      if (!facts) continue;
      worthPosting = facts.blocks > 0;
    }
    if (worthPosting) {
      const post = await poolPost(due.kind, due.epoch, scheduled, battles);
      if (!post) continue;
      await sendPhoto(POOL_CHAT_ID, post.image, post.caption);
      log(`posted the ${due.kind} of epoch ${due.epoch}`);
    }
    // ticked off after it is out: a post that fails is tried again, the group rather sees it late than never
    store.poolPosts[due.kind] = due.epoch;
    await saveStore();
  }
}

/** The post about a block: its picture with the text under it, or the text alone if the picture cannot be drawn. */
export async function sendBlock(chatId: number, block: PoolBlock, scheduled: number | undefined) {
  const caption = blockCaption(POOL_TICKER, block, scheduled, explorerBlockUrl(block.hash));
  const picture = await fetch(`${OWN_URL}/pool-post/block/${block.blockNo}${scheduled != null ? `?scheduled=${scheduled}` : ""}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (picture?.ok) await sendPhoto(chatId, await picture.blob(), caption);
  else await send(chatId, caption);
}

/**
 * Tells the group about a block the pool has made, once it is safe on the chain. A first start only notes the newest
 * block: nothing about the past is posted.
 */
export async function postPoolBlock() {
  if (!POOL_CHAT_ID) return;
  const block = await chainJson<PoolBlock>(`/pool/${POOL_ID}/latestBlock`);
  if (!block) return;
  store.poolPosts ??= initialPoolPostState(currentEpoch());
  if (store.poolPosts.block == null) {
    store.poolPosts.block = block.blockNo;
    await saveStore();
    return;
  }
  if (!isBlockDue(store.poolPosts, block)) return;
  const { scheduled } = await leaderlogNumbers();
  await sendBlock(POOL_CHAT_ID, block, scheduled.get(block.epoch));
  log(`posted block ${block.blockNo}`);
  store.poolPosts.block = block.blockNo;
  await saveStore();
}
