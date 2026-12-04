import Link from "next/link";
import { Article, guideMetadata } from "../Article";

export const metadata = guideMetadata("mint-nft");

export default function Page() {
  return (
    <Article slug="mint-nft" tool={{ href: "/mint", label: "Start minting" }}>
      <p>
        You do not need the command line, a smart contract or an account to mint on Cardano. A browser wallet like Eternl, Lace, Vespr or Typhon and a few ADA
        are enough. The NFT is minted straight into your own wallet.
      </p>

      <h2>Before you start</h2>
      <ul>
        <li>
          <strong>Policy.</strong> Every Cardano token belongs to a policy, the rule that says who may mint and until when. Here the policy is signed by your own
          wallet, and you choose after how many days it locks, or no lock at all. After that date nobody can mint or burn tokens of it anymore, which is what collectors want to see.
        </li>
        <li>
          <strong>Royalties</strong> for later sales have to be set before the first token of a policy is minted. The mint page asks for them at the right
          moment.
        </li>
        <li>
          <strong>Costs.</strong> You pay the network fee and the minimum ADA that Cardano requires next to every token, a few ADA for a single NFT.
          Most of it is not spent but stays with the tokens. There is no service fee, and your wallet shows the exact amount before you sign.
        </li>
      </ul>

      <h2>Step by step</h2>
      <ol>
        <li>
          Open the <Link href="/mint">mint page</Link> and connect your wallet.
        </li>
        <li>Choose &quot;Mint now&quot;. With &quot;Sell as a drop&quot; buyers pay for the mint instead, more on that below.</li>
        <li>Create a policy: give the collection a name and set the days until it locks. Set royalties now if you want them.</li>
        <li>
          Add your token: name, image and description. Further files and your own properties are possible, and the metadata can be edited as JSON. Images are
          stored on IPFS for you.
        </li>
        <li>Press mint, check the transaction in your wallet and sign. After about a minute the NFT is in your wallet.</li>
      </ol>

      <h2>Selling instead of minting</h2>
      <p>
        A drop mints nothing up front. You prepare the tokens and set a price, and each one is minted the moment someone buys it on the page of the drop. Tokens
        nobody buys never exist. Made a mistake before the policy locked? Tokens of your own policies can be <Link href="/burn">burned</Link>.
      </p>
    </Article>
  );
}
