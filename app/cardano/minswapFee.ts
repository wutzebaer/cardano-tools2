import { MINSWAP_FEE_ADA, MINSWAP_FEE_ADDRESS, minswapFeeMessage } from "@cardano/minswap";
import { sendTransaction } from "@cardano/transaction";
import { messageLines } from "@cardano/txMessage";
import { WalletConnection } from "@cardano/types";
import { Address, BigNum, MetadataJsonSchema, TransactionOutput, Value } from "@emurgo/cardano-serialization-lib-browser";

const MESSAGE_LABEL = "674";

/** Pays Minswap's verification fee from the wallet, with the message the README asks for (CIP-20). Answers the transaction hash. */
export async function payMinswapFee(connection: WalletConnection, policyId: string, ticker: string) {
  return sendTransaction(connection, (txBuilder) => {
    txBuilder.add_output(TransactionOutput.new(Address.from_bech32(MINSWAP_FEE_ADDRESS), Value.new(BigNum.from_str(`${MINSWAP_FEE_ADA * 1_000_000}`))));
    txBuilder.add_json_metadatum_with_schema(BigNum.from_str(MESSAGE_LABEL), JSON.stringify({ msg: messageLines(minswapFeeMessage(policyId, ticker)) }), MetadataJsonSchema.NoConversions);
  });
}
