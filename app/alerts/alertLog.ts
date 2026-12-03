/** What the bot writes to the log of the server. */
export const log = (message: string) => console.log(`[alerts] ${message}`);

/** What went wrong, in the words of the error itself. */
export const reason = (error: unknown) => (error instanceof Error ? error.message : `${error}`);
