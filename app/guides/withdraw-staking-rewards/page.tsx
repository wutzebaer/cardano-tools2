import Link from "next/link";
import { Article, guideMetadata } from "../Article";

export const metadata = guideMetadata("withdraw-staking-rewards");

export default function Page() {
  return (
    <Article slug="withdraw-staking-rewards" tool={{ href: "/check", label: "Check your address" }}>
      <p>
        You stake, the rewards show up in your wallet, but the withdrawal fails or your wallet asks you to pick a <strong>DRep</strong> first. Nothing is wrong with
        your wallet: since the Plomin hard fork in early 2025 Cardano pays out staking rewards only to stake addresses that decided what happens with their voting
        rights.
      </p>

      <h2>Your rewards are safe</h2>
      <p>
        Rewards keep arriving every epoch, every five days, and they keep counting towards your stake. Only taking them out of the reward account is blocked until
        you made the choice. Nothing is lost by waiting.
      </p>

      <h2>The three options</h2>
      <ul>
        <li>
          <strong>Delegate to a DRep.</strong> A delegated representative votes on governance actions for you, like treasury withdrawals or changes of protocol
          parameters. You can switch to another one at any time.
        </li>
        <li>
          <strong>Always abstain.</strong> Your stake does not take part in votes. Pick this if you do not want to deal with governance at all.
        </li>
        <li>
          <strong>Always no confidence.</strong> Your stake counts as a vote of no confidence in the constitutional committee. Only for people who mean it.
        </li>
      </ul>
      <p>
        None of them moves or locks your ADA, and none of them changes your stake pool. Choosing costs only the network fee of one transaction, about 0.2 ADA, and
        no deposit.
      </p>

      <h2>How to fix it</h2>
      <ol>
        <li>
          Open the <Link href="/check">staking check</Link> and enter your stake address, a payment address of the wallet or your $handle.
        </li>
        <li>Under voting rights it shows whether the choice is still open, and whom your stake is delegated to now.</li>
        <li>Connect the wallet, pick a DRep or one of the two fixed options and sign the transaction in your wallet.</li>
        <li>Once it is on chain, usually after a minute, you can withdraw your rewards as usual.</li>
      </ol>
      <p>
        Want to see how a DRep votes before you pick one? <Link href="/votes">Governance</Link> lists the open and recent votes in plain words, with the votes of
        your DRep and your pool.
      </p>
    </Article>
  );
}
