import { registryEntry, RegistryFields, registryHex } from "@cardano/registryEntry";
import { toNativeScript } from "@cardano/transaction";
import { MintPolicy } from "@cardano/types";
import { PrivateKey } from "@emurgo/cardano-serialization-lib-browser";

/** Whether this browser holds the key of the policy, which the registry's signatures need. */
export const canSignRegistry = (policy: MintPolicy | undefined): policy is MintPolicy & { skey: string } => Boolean(policy?.skey);

/** The token's registry file, signed in this browser with the policy's key, as the JSON text to save. */
export function signedRegistryFile(policy: MintPolicy & { skey: string }, assetNameHex: string, fields: RegistryFields): string {
  const key = PrivateKey.from_hex(policy.skey);
  const publicKey = registryHex(key.to_public().as_bytes());
  const entry = registryEntry(`${policy.policyId}${assetNameHex}`, toNativeScript(policy.script).to_hex(), fields, (digest) => ({ publicKey, signature: key.sign(digest).to_hex() }));
  return `${JSON.stringify(entry, null, 2)}\n`;
}
