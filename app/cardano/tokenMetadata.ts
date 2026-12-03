/**
 * Metadata of a token as the lists and the token page show it: found under its policy and asset name, flattened to
 * one line per value. Imported by the tests: relative imports with their extension, no path aliases.
 */
import { formatNumber } from "./format.ts";
import { cip67Payload, hexToUtf8 } from "./hex.ts";

export function parseMetadata(metadata: unknown, policyId?: string, assetNameHex?: string) {
  try {
    return flattenAndTransform(unwrapCip68Metadata(JSON.parse(metadata as string), policyId, assetNameHex));
  } catch {
    return {};
  }
}

/** CIP-68 v4 / CIP-25: metadata lives at `721[policy_id][asset_name]` (asset name without CIP-67 prefix). */
function unwrapCip68Metadata(obj: unknown, policyId?: string, assetNameHex?: string): unknown {
  if (obj == null || typeof obj !== "object" || Array.isArray(obj)) {
    return obj;
  }
  const nested = (obj as Record<string, unknown>)["721"];
  if (nested == null || typeof nested !== "object" || Array.isArray(nested)) {
    return obj;
  }
  const policies = nested as Record<string, unknown>;
  const policy = (policyId ? Object.entries(policies).find(([key]) => metadataKeyMatches(key, policyId))?.[1] : undefined) ?? Object.values(policies)[0];
  if (policy == null || typeof policy !== "object" || Array.isArray(policy)) {
    return obj;
  }
  const assets = policy as Record<string, unknown>;
  const nameHex = cip67Payload(assetNameHex ?? "")?.nameHex ?? assetNameHex;
  const asset =
    (nameHex ? Object.entries(assets).find(([key]) => metadataKeyMatches(key, nameHex, hexToUtf8(nameHex)))?.[1] : undefined) ??
    Object.values(assets).find((value) => value != null && typeof value === "object" && !Array.isArray(value));
  return asset ?? obj;
}

function metadataKeyMatches(key: string, expectedHex: string, expectedUtf8 = expectedHex) {
  const k = key.toLowerCase();
  if (k === expectedHex.toLowerCase() || k === expectedUtf8.toLowerCase()) {
    return true;
  }
  return hexToUtf8(key).toLowerCase() === expectedUtf8.toLowerCase();
}

function metadataText(value: unknown) {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value.join("");
  }
  return "";
}

export function tokenImage(metadata: Record<string, unknown>) {
  return metadataText(metadata.image) || metadataText(metadata.logo);
}

export function tokenFiles(metadata: Record<string, unknown>, image?: string) {
  const files = new Map<string, { name: string; mediaType: string; src: string }>();
  for (const [key, value] of Object.entries(metadata)) {
    const match = key.match(/^files \/ (\d+) \/ (name|mediaType|src)$/);
    if (!match || typeof value !== "string") {
      continue;
    }
    const item = files.get(match[1]) ?? { name: "", mediaType: "", src: "" };
    item[match[2] as "name" | "mediaType" | "src"] = value;
    files.set(match[1], item);
  }
  return [...files.values()].filter((file) => file.src && file.src !== image);
}

export function metadataDecimals(metadata: Record<string, unknown>) {
  const value = metadata.decimals;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const n = Number(value.replaceAll(",", ""));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function isJoinedTextPath(path: string[]) {
  const last = path.at(-1);
  return last === "name" || last === "image" || last === "description" || last === "logo" || last === "mediaType" || last === "src";
}

function flattenAndTransform(obj: ReturnType<typeof JSON.parse>, path: string[] = []): ReturnType<typeof JSON.parse> {
  if (Array.isArray(obj)) {
    // CIP-25: name/image/description (and similar) may be split across strings
    if (obj.length > 0 && obj.every((item) => typeof item === "string") && isJoinedTextPath(path)) {
      return { [path.join(" / ")]: obj.join("") };
    }
    return Object.assign({}, ...obj.map((item, index) => flattenAndTransform(item, [...path, index.toString()])));
  } else if (typeof obj === "object") {
    // an object: every entry on its own, with its key added to the path
    return Object.assign({}, ...Object.entries(obj).map(([key, value]) => flattenAndTransform(value, [...path, key])));
  } else if (typeof obj === "number") {
    // numbers are shown the way the rest of the site formats them
    return { [path.join(" / ")]: formatNumber(obj) };
  }
  // anything else is a value, keyed by its path
  return { [path.join(" / ")]: obj };
}

export function toDisplayMetadata(metadata: ReturnType<typeof JSON.parse>): object {
  if (metadata.properties) {
    return metadata.properties;
  }
  if (metadata.attributes) {
    return metadata.attributes;
  }
  const RESERVED_METADATA_FIELDS = ["name", "description", "files", "image", "logo", "mediaType"];
  return Object.fromEntries(Object.entries(metadata).filter(([key, value]) => !RESERVED_METADATA_FIELDS.some((field) => key.startsWith(field)) && typeof value !== "object"));
}
