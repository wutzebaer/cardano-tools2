/** Asset names and other hex strings, and the CIP-67 label an asset name may start with. Imported by the tests: no path aliases in here. */

export const hexToBytes = (hex: string) => Uint8Array.from(Buffer.from(hex, "hex"));

export const bytesToHex = (bytes: Uint8Array | number[]) => Buffer.from(bytes).toString("hex");

export const utf8Hex = (text: string) => Buffer.from(text, "utf8").toString("hex");

export function hexToUtf8(hex: string) {
  return Buffer.from(hex, "hex").toString("utf8");
}

/** Bytes a text takes on chain, where names and metadata are limited by bytes and not by characters. */
export const utf8Length = (text: string) => new TextEncoder().encode(text).length;

/** CIP-67: `0` + 4-hex label + CRC-8 + `0`, then the asset name. */
export function cip67Payload(hex: string) {
  if (hex.length >= 8 && hex[0] === "0" && hex[7] === "0") {
    const labelHex = hex.slice(1, 5);
    const crcHex = hex.slice(5, 7);
    if (crc8(Buffer.from(labelHex, "hex")) === parseInt(crcHex, 16)) {
      return { label: parseInt(labelHex, 16), nameHex: hex.slice(8) };
    }
  }
}

export function cip67Label(hex: string) {
  return cip67Payload(hex)?.label;
}

export function assetNameFromHex(hex: string) {
  const labeled = cip67Payload(hex);
  return hexToUtf8(labeled ? labeled.nameHex : hex);
}

export function crc8(bytes: Uint8Array) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc & 0x80) !== 0 ? (crc << 1) ^ 0x07 : crc << 1;
      crc &= 0xff;
    }
  }
  return crc;
}
