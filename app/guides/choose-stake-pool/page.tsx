import Link from "next/link";
import { Article, guideMetadata } from "../Article";

export const metadata = guideMetadata("choose-stake-pool");

export default function Page() {
  return (
    <Article slug="choose-stake-pool" tool={{ href: "/check", label: "Check your pool" }}>
      <p>
        There are around three thousand stake pools on Cardano. Staking with any of them is safe: your ADA never leaves your wallet and you can switch whenever you
        like. What differs is how much of the rewards reaches you, how steady they come and what your stake supports.
      </p>

      <h2>Margin and fixed fee</h2>
      <p>
        Every pool takes a <strong>fixed fee</strong> from its rewards in each epoch in which it made a block, at least 170 ₳ by protocol, and on top a{" "}
        <strong>margin</strong>, a share of what is left. The rest is split between the delegators by stake.
      </p>
      <p>
        The margin is easy to compare. The fixed fee is not: it is the same 170 ₳ for a pool with 50 million ₳ as for one with 500 thousand, so in a small pool it
        takes a much bigger share of the rewards. A small pool with 0% margin can still pay less than a large pool with 2% margin. This is also why every
        delegator that joins a small pool makes it better for all the others.
      </p>

      <h2>Size: saturated, large, small</h2>
      <ul>
        <li>
          <strong>Saturated pools</strong> hold more stake than the protocol rewards, so everybody in them earns less. Avoid them.
        </li>
        <li>
          <strong>Large pools</strong> make blocks in almost every epoch and pay steadily.
        </li>
        <li>
          <strong>Small pools</strong> make a block only in some epochs, so rewards come in bigger, irregular steps. Over a long time luck evens out, the fixed fee
          does not.
        </li>
      </ul>

      <h2>Warning signs</h2>
      <ul>
        <li>The pool is retiring: once it is gone, your stake earns nothing until you move it.</li>
        <li>No blocks for a long time although its stake should have made some.</li>
        <li>A margin or fixed fee that was raised recently.</li>
      </ul>

      <h2>What your stake supports</h2>
      <p>
        Many delegators pick a pool for more than its return: an independent single operator instead of an exchange, a pool in their country, or one that funds
        something useful. Spreading Cardano over many independent pools is what keeps it decentralized.
      </p>

      <h2>Check yours in a minute</h2>
      <p>
        The <Link href="/check">staking check</Link> shows for any address whether its pool is active, retiring or saturated, its blocks, its return next to the
        network average and what its fees cost you per year. It also suggests a few pools without warning signs. If you want to support these free tools, the
        pool behind them is <Link href="/pool">[TOOLS]</Link>.
      </p>
    </Article>
  );
}
