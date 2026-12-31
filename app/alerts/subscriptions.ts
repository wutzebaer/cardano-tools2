/** The subscriptions of the bot: the messages it answers and the look at every subscribed address. */
import { sleep } from "@cardano/async";
import { chainJson, chainText } from "@cardano/chain";
import { currentEpoch, currentSlot, NETWORK } from "@cardano/network";
import { POOL_ID } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { unlockSlotsFromMetadata } from "@cardano/timelockScript";
import { poolFindings, PoolFacts, PoolResults } from "@/app/check/checkLogic";
import { Alert, alertMessage, alertsOf, AlertState, HELP_MESSAGE, isScriptAddress, listMessage, lockAlerts, LockOutput, locksOf, MAX_SUBSCRIPTIONS_PER_CHAT, mayPreview, newAlerts, parseCommand, pendingLocksLine, QUANTUM_MESSAGE, UtxoRow, watchSummary, welcomeMessage } from "./alertLogic";
import { log, reason } from "./alertLog";
import { saveStore, store, Subscription } from "./alertStore";
import { leaderlogNumbers, POOL_CHAT_ID, poolPost, sendBlock } from "./poolNews";
import { FUN_FACTS, PoolBlock } from "./poolPosts";
import { send, sendPhoto, telegram, TelegramError } from "./telegram";

interface StakeCheck extends AlertState {
  currentEpoch: number;
  pool?: PoolFacts | null;
}

const RETRY_LOCK_AFTER_SECONDS = 5 * 60;
const POLL_SECONDS = 50;

/** Unlock slot a transaction names in its metadata, null if it names none. A transaction never changes, so it is asked once. */
const unlockSlots = new Map<string, number | null>();
const MAX_REMEMBERED_TRANSACTIONS = 20_000;

/** What the address has locked on the timelock page. */
async function locksOfAddress(stakeAddress: string): Promise<LockOutput[]> {
  const rows = ((await chainJson<UtxoRow[]>(`/${stakeAddress}/utxos`)) ?? []).filter((row) => isScriptAddress(row.owningAddress));
  for (const txHash of new Set(rows.map((row) => row.txHash))) {
    if (unlockSlots.has(txHash)) continue;
    if (unlockSlots.size >= MAX_REMEMBERED_TRANSACTIONS) unlockSlots.clear();
    // a failed lookup ends the look at this address for now: guessing "no lock" would report the lock again later
    const slots = unlockSlotsFromMetadata(await chainText(`/transaction/${txHash}/metadata`));
    // one transaction makes one lock; should it ever name several slots, the message comes when all of them are over
    unlockSlots.set(txHash, slots.length > 0 ? Math.max(...slots) : null);
  }
  return locksOf(rows, (txHash) => unlockSlots.get(txHash) ?? undefined);
}

/** The staking state of an address and what stands out about it, by the rules of the staking check, and its timelocks. */
async function look(stakeAddress: string): Promise<{ state: AlertState; alerts: Alert[]; locks: LockOutput[] }> {
  const locks = await locksOfAddress(stakeAddress);
  const opened = lockAlerts(locks, currentSlot(), NETWORK.slotZeroUnix, SITE_URL);
  const check = await chainJson<StakeCheck>(`/${stakeAddress}/stakeCheck`);
  if (!check) return { state: { registered: false }, alerts: [...alertsOf({ registered: false }, []), ...opened], locks };
  const results = check.pool ? await chainJson<PoolResults>(`/pool/${check.pool.poolHash}/performance`) : null;
  const findings = check.pool ? poolFindings(check.pool, results, check.currentEpoch) : [];
  return { state: check, alerts: [...alertsOf(check, findings), ...opened], locks };
}

/** Whether the sender is the one the previews are for. Asks Telegram who made the pool's group; no answer means no. */
async function isOperator(chatType: string | undefined, userId: number | undefined) {
  if (!POOL_CHAT_ID || userId == null || chatType !== "private") return false;
  const member = await telegram<{ status?: string }>("getChatMember", { chat_id: POOL_CHAT_ID, user_id: userId }).catch(() => null);
  return mayPreview(chatType, member?.status);
}

async function handleMessage(chatId: number, text: string, chatType?: string, userId?: number) {
  let command = parseCommand(text);
  if (command.kind === "preview" && !(await isOperator(chatType, userId))) {
    // in a group the bot stays silent, anybody else in private hears what an unknown command gets
    if (chatType !== "private") return;
    command = { kind: "unknown" };
  }
  const mine = () => store.subscriptions.filter((subscription) => subscription.chatId === chatId);

  if (command.kind === "subscribe") {
    const existing = mine().find((subscription) => subscription.stakeAddress === command.stakeAddress);
    if (!existing && mine().length >= MAX_SUBSCRIPTIONS_PER_CHAT) {
      await send(chatId, `I watch at most ${MAX_SUBSCRIPTIONS_PER_CHAT} addresses per chat. /list shows them, /stop 1 ends the first.`);
      return;
    }
    const { state, alerts, locks } = await look(command.stakeAddress);
    const known = alerts.map((alert) => alert.key);
    const subscription = existing ?? { chatId, stakeAddress: command.stakeAddress, alerts: known, since: new Date().toISOString() };
    subscription.alerts = known;
    if (!existing) store.subscriptions.push(subscription);
    rememberNextUnlock(subscription, locks);
    await saveStore();
    await send(chatId, welcomeMessage(command.stakeAddress, state, alerts, SITE_URL, pendingLocksLine(locks, currentSlot(), NETWORK.slotZeroUnix)));
  } else if (command.kind === "quantum") {
    if (!store.quantumChats.includes(chatId)) store.quantumChats.push(chatId);
    await saveStore();
    await send(chatId, QUANTUM_MESSAGE);
  } else if (command.kind === "list") {
    const watched = [];
    for (const { stakeAddress } of mine()) {
      // the list is still worth showing when the chain data of an address cannot be read right now
      const summary = await look(stakeAddress).then(
        ({ state, alerts, locks }) => watchSummary(state, alerts, locks, currentSlot(), NETWORK.slotZeroUnix),
        () => undefined
      );
      watched.push({ stakeAddress, summary });
    }
    await send(chatId, listMessage(watched, store.quantumChats.includes(chatId)));
  } else if (command.kind === "stop") {
    const watched = mine();
    const stopped = command.index == null ? watched : watched.slice(command.index - 1, command.index);
    store.subscriptions = store.subscriptions.filter((subscription) => !stopped.includes(subscription));
    // without a number everything ends, the message about the quantum-safe address included
    const quantumStopped = command.index == null && store.quantumChats.includes(chatId);
    if (quantumStopped) store.quantumChats = store.quantumChats.filter((chat) => chat !== chatId);
    await saveStore();
    if (quantumStopped) await send(chatId, "I will not write about the quantum-safe address any more.");
    if (stopped.length > 0 || !quantumStopped) await send(chatId, stopped.length === 0 ? "There was nothing to stop. /list shows what I watch." : `Stopped watching ${stopped.length === 1 ? stopped[0].stakeAddress : `${stopped.length} addresses`}. Nothing about ${stopped.length === 1 ? "it" : "them"} is stored any more.`);
  } else if (command.kind === "help") {
    await send(chatId, HELP_MESSAGE);
  } else if (command.kind === "chatid") {
    await send(chatId, `This chat has the id ${chatId}.`);
  } else if (command.kind === "preview") {
    const { scheduled, battles } = await leaderlogNumbers();
    const now = currentEpoch();
    // the newest plan there is, and the epoch that ended last
    const planned = scheduled.has(now + 1) ? now + 1 : now;
    // a preview shows another fun fact each time, the posts in the group follow the epoch
    const factStart = Math.floor(Math.random() * FUN_FACTS.length);
    const posts = [await poolPost("plan", planned, scheduled, battles, factStart), await poolPost("result", now - 1, scheduled, battles, factStart)].filter((post) => post != null);
    if (posts.length === 0) await send(chatId, "There is nothing to show right now, the numbers of the pool could not be read.");
    for (const post of posts) await sendPhoto(chatId, post.image, post.caption);
    // and what the group reads when the pool makes a block, with the newest one as the example
    const block = await chainJson<PoolBlock>(`/pool/${POOL_ID}/latestBlock`).catch(() => null);
    if (block) await sendBlock(chatId, block, scheduled.get(block.epoch));
  } else {
    await send(chatId, "I did not understand that. Send me a stake address (it starts with stake1), or /list, /stop or /help.");
  }
}

interface Update {
  update_id: number;
  message?: { chat: { id: number; type?: string }; from?: { id: number }; text?: string };
}

/** Long polling: one request waits for up to POLL_SECONDS, so there is exactly one open connection to Telegram. */
export async function pollForever() {
  let backoffMs = 30_000;
  let connected = false;
  for (;;) {
    try {
      const updates = await telegram<Update[]>("getUpdates", { offset: store.offset, timeout: POLL_SECONDS, allowed_updates: ["message"] }, (POLL_SECONDS + 15) * 1000);
      backoffMs = 30_000;
      if (!connected) {
        connected = true;
        log("connected to Telegram");
      }
      for (const update of updates) {
        // the update counts as handled before it is answered: a message that keeps failing must not block the rest
        store.offset = update.update_id + 1;
        if (update.message?.text) {
          await handleMessage(update.message.chat.id, update.message.text, update.message.chat.type, update.message.from?.id).catch((error) => log(`message not handled: ${reason(error)}`));
        }
      }
      if (updates.length > 0) await saveStore();
    } catch (error) {
      // 409 means a second process is polling, which happens for a moment during a rollout
      // never sooner than Telegram asks for, and slower with every failure in a row: knocking on a throttled bot
      // at the earliest allowed moment again and again only keeps the throttle up
      const askedFor = error instanceof TelegramError && error.retryAfterSeconds ? (error.retryAfterSeconds + 1) * 1000 : 0;
      const wait = Math.max(askedFor, backoffMs);
      connected = false;
      log(`${reason(error)}, next try in ${Math.round(wait / 1000)} s`);
      await sleep(wait);
      backoffMs = Math.min(backoffMs * 2, 10 * 60_000);
    }
  }
}

/** When the next lock of a subscription opens, as a slot, known from the last look at it. Gone with a restart, the first check brings it back. */
const nextUnlock = new Map<Subscription, number>();

function rememberNextUnlock(subscription: Subscription, locks: LockOutput[]) {
  const pending = locks.map((lock) => lock.unlockSlot).filter((slot) => slot > currentSlot());
  if (pending.length > 0) nextUnlock.set(subscription, Math.min(...pending));
  else nextUnlock.delete(subscription);
}

/** Looks at every subscription, or only at those with a lock that has opened since the last look. */
export async function checkAll(everything: boolean) {
  const due = [...store.subscriptions].filter((subscription) => everything || (nextUnlock.get(subscription) ?? Infinity) <= currentSlot());
  if (due.length === 0) return;
  for (const subscription of due) {
    try {
      const { alerts, locks } = await look(subscription.stakeAddress);
      rememberNextUnlock(subscription, locks);
      const fresh = newAlerts(subscription.alerts, alerts);
      // remembered before sending: an alert that cannot be delivered is not repeated every hour
      subscription.alerts = alerts.map((alert) => alert.key);
      if (fresh.length > 0) {
        await saveStore();
        await send(subscription.chatId, alertMessage(subscription.stakeAddress, fresh, SITE_URL));
      }
    } catch (error) {
      log(`check of one address failed: ${reason(error)}`);
      // an opened lock is asked for again in a few minutes, not every minute while the chain data is away
      if (nextUnlock.has(subscription)) nextUnlock.set(subscription, currentSlot() + RETRY_LOCK_AFTER_SECONDS);
    }
    await sleep(500);
  }
  await saveStore();
}
