/**
 * What the bot remembers. Subscriptions live in a JSON file: a chat id, a stake address and the alerts already
 * reported for it. Next to them are the chats that wait for the move to a quantum-safe address.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { log, reason } from "./alertLog";
import { PoolPostState } from "./poolPosts";

export interface Subscription {
  chatId: number;
  stakeAddress: string;
  /** Keys of the alerts that have been reported */
  alerts: string[];
  since: string;
}

interface Store {
  /** Next Telegram update to ask for */
  offset: number;
  subscriptions: Subscription[];
  /** Chats that asked for one message once the Close wallet page can move a wallet to a quantum-safe address */
  quantumChats: number[];
  /** Which epochs the group has been told about, missing until the first look */
  poolPosts?: PoolPostState;
}

export const STORE_FILE = path.join(process.env.ALERTS_DIR || "/data", "alerts.json");

/** The one store of the process: its fields are changed in place and written with saveStore. */
export const store: Store = { offset: 0, subscriptions: [], quantumChats: [] };
let saving: Promise<void> = Promise.resolve();

export async function loadStore() {
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_FILE, "utf8")) as Partial<Store>;
    store.offset = Number(parsed.offset) || 0;
    store.subscriptions = Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [];
    store.quantumChats = Array.isArray(parsed.quantumChats) ? parsed.quantumChats : [];
    store.poolPosts = parsed.poolPosts;
  } catch (error) {
    // no file yet is the normal first start, anything else must not be overwritten silently
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/** Writes are queued, and a write replaces the file in one step so a crash never leaves half of it. */
export function saveStore() {
  const content = JSON.stringify(store, null, 1);
  saving = saving
    .then(async () => {
      const temporary = `${STORE_FILE}.tmp`;
      await fs.writeFile(temporary, content, "utf8");
      await fs.rename(temporary, STORE_FILE);
    })
    .catch((error) => log(`could not save subscriptions: ${reason(error)}`));
  return saving;
}
