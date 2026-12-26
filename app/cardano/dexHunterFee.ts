import { DEXHUNTER_FEE_ADA } from "@cardano/dexhunter";
import { sendTransaction } from "@cardano/transaction";
import { messageLines } from "@cardano/txMessage";
import { WalletConnection } from "@cardano/types";
import { Address, BigNum, MetadataJsonSchema, TransactionOutput, Value } from "@emurgo/cardano-serialization-lib-browser";

const MESSAGE_LABEL = "674";

/** Pays DexHunter's verification fee from the wallet to the address of its handle, with a message naming the token (CIP-20). Answers the transaction hash. */
export async function payDexHunterFee(connection: WalletConnection, address: string, ticker: string, policyId: string) {
  return sendTransaction(connection, (txBuilder) => {
    txBuilder.add_output(TransactionOutput.new(Address.from_bech32(address), Value.new(BigNum.from_str(`${DEXHUNTER_FEE_ADA * 1_000_000}`))));
    txBuilder.add_json_metadatum_with_schema(BigNum.from_str(MESSAGE_LABEL), JSON.stringify({ msg: messageLines(`DexHunter verification ${ticker.trim()} ${policyId}`) }), MetadataJsonSchema.NoConversions);
  });
}
