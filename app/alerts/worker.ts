/**
 * The Telegram bot of the site: takes subscriptions and looks at the subscribed addresses once an hour.
 * Runs inside the one server process, started by instrumentation.ts when TELEGRAM_BOT_TOKEN is set.
 * What it remembers is in alertStore.ts, the subscriptions in subscriptions.ts, the posts about the pool in poolNews.ts.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { sleep } from "@cardano/async";
import { log, reason } from "./alertLog";
import { loadStore, saveStore, store, STORE_FILE } from "./alertStore";
import { postPoolBlock, postPoolNews } from "./poolNews";
import { checkAll, pollForever } from "./subscriptions";

const CHECK_EVERY_MS = 60 * 60 * 1000;
const FIRST_CHECK_AFTER_MS = 2 * 60 * 1000;
const LOCK_CHECK_EVERY_MS = 60 * 1000;
const POOL_NEWS_EVERY_MS = 5 * 60 * 1000;

/**
 * Everything is looked at once an hour. In between a minute's tick only asks about the addresses whose lock has
 * opened in the meantime: the date of a lock is known, so its message does not have to wait for the hour.
 */
async function checkForever() {
  await sleep(FIRST_CHECK_AFTER_MS);
  let lastFullCheck = 0;
  let lastPoolNews = 0;
  for (;;) {
    const everything = Date.now() - lastFullCheck >= CHECK_EVERY_MS;
    if (everything) lastFullCheck = Date.now();
    await checkAll(everything).catch((error) => log(`check failed: ${reason(error)}`));
    if (Date.now() - lastPoolNews >= POOL_NEWS_EVERY_MS) {
      lastPoolNews = Date.now();
      await postPoolNews().catch((error) => log(`pool post failed: ${reason(error)}`));
    }
    // every minute: a block is news for a few minutes only
    await postPoolBlock().catch((error) => log(`block post failed: ${reason(error)}`));
    await sleep(LOCK_CHECK_EVERY_MS);
  }
}

const started = globalThis as { __alertsStarted?: boolean };

export async function startAlerts() {
  if (started.__alertsStarted) return;
  started.__alertsStarted = true;
  try {
    await fs.mkdir(path.dirname(STORE_FILE), { recursive: true });
    await loadStore();
    // proves that the folder can be written before anybody subscribes
    await saveStore();
    await fs.access(STORE_FILE);
  } catch (error) {
    log(`not started, the store ${STORE_FILE} cannot be used: ${reason(error)}`);
    return;
  }
  log(`started with ${store.subscriptions.length} subscriptions`);
  void pollForever();
  void checkForever();
}
