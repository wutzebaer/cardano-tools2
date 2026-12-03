/** What the editor of a drop makes of what is typed and imported, apart from the editor itself so that it can be tested. */
// with their extension, so that the tests can load this module with plain Node
import { DROP_NAME_MAX_BYTES, type DropToken } from "../cardano/dropScript.ts";
import { assetNameFor, type MetaValue } from "../cardano/metadata.ts";

/** One attribute as the creator types it. Empty keys are ignored. */
export interface Attribute {
  key: string;
  value: string;
}

/** What differs from token to token: named once, with the values a token can have, as typed with commas between them. */
export interface Trait {
  name: string;
  values: string;
}

/** The values of a trait to choose from, each once. Without any, the value is typed at each token. */
export const traitValues = (trait: Trait) => [...new Set(trait.values.split(",").map((value) => value.trim()).filter(Boolean))];

/** A token while the drop is being put together. */
export interface DraftToken {
  id: string;
  assetName: string;
  name: string;
  image: string;
  mediaType: string;
  /** Local preview of an uploaded file, so it shows before the IPFS gateway has it. */
  preview?: string;
  attributes: Attribute[];
  /** Further metadata of an imported JSON file that is not edited here, kept as it is. */
  kept: Record<string, MetaValue>;
}

export const RESERVED = new Set(["name", "image", "mediaType"]);

/** An asset name from the display name that no other token uses yet. */
export function uniqueAssetName(name: string, taken: Set<string>, fallback: number) {
  const base = assetNameFor(name) || `Token${String(fallback).padStart(4, "0")}`;
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) {
    const suffix = String(n);
    candidate = base.slice(0, DROP_NAME_MAX_BYTES - suffix.length) + suffix;
  }
  taken.add(candidate);
  return candidate;
}

export function attributeErrors(attributes: Attribute[]) {
  const seen = new Set<string>();
  for (const { key } of attributes) {
    const trimmed = key.trim();
    if (!trimmed) continue;
    if (RESERVED.has(trimmed)) return `"${trimmed}" is set by the token itself`;
    if (seen.has(trimmed)) return `"${trimmed}" is used twice`;
    seen.add(trimmed);
  }
  return undefined;
}

/** More values than this are not offered as a list to pick from, the attribute stays as the file has it. */
const MAX_TRAIT_VALUES = 50;

/**
 * Finds the attributes of an imported list that can be edited here again, so that a list downloaded from this editor
 * comes back as it was: a text every token has with the same value is an attribute for all, a text that differs or
 * that only some tokens have is a trait with the values found. Anything else stays with the token as the file has it:
 * lists and numbers, and texts that do not fit a list of values separated by commas.
 */
export function sortAttributes(tokens: Record<string, MetaValue>[]): { common: Attribute[]; traits: Trait[] } {
  const common: Attribute[] = [];
  const traits: Trait[] = [];
  for (const key of new Set(tokens.flatMap((token) => Object.keys(token)))) {
    const found = tokens.filter((token) => key in token).map((token) => token[key]);
    if (key !== key.trim() || !found.every((value): value is string => typeof value === "string" && value.trim() !== "")) continue;
    const values = [...new Set(found)];
    if (values.length === 1 && found.length === tokens.length) {
      common.push({ key, value: values[0] });
    } else if (values.length <= MAX_TRAIT_VALUES && values.every((value) => value === value.trim() && !value.includes(","))) {
      traits.push({ name: key, values: values.join(", ") });
    }
  }
  return { common, traits };
}

/** The tokens as they go into the drop: kept metadata, then the attributes for all, then the token's values for the traits. */
export function buildTokens(drafts: DraftToken[], common: Attribute[]): DropToken[] {
  const apply = (target: Record<string, MetaValue>, attributes: Attribute[]) => {
    // a row without a value is left out, e.g. a trait that does not apply to this token
    for (const { key, value } of attributes) if (key.trim() && value.trim()) target[key.trim()] = value;
  };
  return drafts.map((draft) => {
    const metadata: Record<string, MetaValue> = { ...draft.kept };
    apply(metadata, common);
    apply(metadata, draft.attributes);
    metadata.name = draft.name;
    if (draft.image) metadata.image = draft.image;
    if (draft.mediaType) metadata.mediaType = draft.mediaType;
    return { assetName: draft.assetName, metadata };
  });
}
