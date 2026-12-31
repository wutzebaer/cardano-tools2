/** The bot API of Telegram, and the messages the bot sends through it. */
import { saveStore, store } from "./alertStore";

export class TelegramError extends Error {
  constructor(
    readonly status: number,
    description: string,
    readonly retryAfterSeconds?: number
  ) {
    super(description);
  }
}

/** Calls the bot API, with a form where a file is sent. The token is part of the address, so errors are reported without it. */
export async function telegram<T>(method: string, body: Record<string, unknown> | FormData, timeoutMs = 20_000): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      ...(body instanceof FormData ? { body } : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch {
    throw new TelegramError(0, `${method}: no connection to Telegram`);
  }
  const payload = (await response.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } } | null;
  if (!response.ok || !payload?.ok) {
    throw new TelegramError(response.status, `${method}: ${payload?.description ?? response.status}`, payload?.parameters?.retry_after);
  }
  return payload.result as T;
}

export async function send(chatId: number, text: string) {
  try {
    await telegram("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
  } catch (error) {
    // the user blocked the bot or deleted the chat: nobody is left to tell
    if (error instanceof TelegramError && error.status === 403) {
      store.subscriptions = store.subscriptions.filter((subscription) => subscription.chatId !== chatId);
      store.quantumChats = store.quantumChats.filter((chat) => chat !== chatId);
      await saveStore();
      return;
    }
    throw error;
  }
}

/** A picture with a text under it. Bots send files as a form, not as JSON. */
export async function sendPhoto(chatId: number, image: Blob, caption: string) {
  const form = new FormData();
  form.append("chat_id", `${chatId}`);
  form.append("caption", caption);
  form.append("photo", image, "pool.png");
  await telegram("sendPhoto", form, 60_000);
}
