/** The message of a transaction (CIP-20). Imported by the tests: no path aliases in here. */
// with its extension, so that the tests can load this module with plain Node
import { utf8Length } from "./hex.ts";

/** CIP-20 keeps a message as lines of text, each at most this many bytes */
export const MESSAGE_LINE_BYTES = 64;

/**
 * The lines a message is stored in: split between words where it can, inside a word only where one word alone is
 * longer than a line. Line breaks typed into the message start a new line.
 */
export function messageLines(message: string): string[] {
  const lines: string[] = [];
  for (const paragraph of message.trim().split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (utf8Length(joined) <= MESSAGE_LINE_BYTES) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      // a word longer than a line is cut, character by character so that no character is split
      let rest = word;
      while (utf8Length(rest) > MESSAGE_LINE_BYTES) {
        let piece = "";
        for (const char of rest) {
          if (utf8Length(piece + char) > MESSAGE_LINE_BYTES) break;
          piece += char;
        }
        lines.push(piece);
        rest = rest.slice(piece.length);
      }
      line = rest;
    }
    if (line) lines.push(line);
  }
  return lines;
}
