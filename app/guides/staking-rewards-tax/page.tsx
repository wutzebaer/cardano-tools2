import Link from "next/link";
import { Article, guideMetadata } from "../Article";

export const metadata = guideMetadata("staking-rewards-tax");

export default function Page() {
  return (
    <Article slug="staking-rewards-tax" tool={{ href: "/tax", label: "Open the rewards report" }}>
      <p>
        Cardano pays staking rewards every epoch, every five days, so a year has about 73 payouts. For a tax return you usually need the value of each of them on
        the day it arrived. Wallets show the ADA, but not what it was worth back then.
      </p>
      <p className="text-sm text-base-content/55">This guide explains where the numbers come from. It is not tax advice: rules differ by country and change.</p>

      <h2>What most tax offices want</h2>
      <ul>
        <li>
          <strong>The value when received.</strong> Many countries treat staking rewards as income at their market value at the time you get them. Cardano credits
          them to your reward account at the start of each epoch, whether you withdraw them or not.
        </li>
        <li>
          <strong>A total per year,</strong> in your currency, with the single payouts as proof.
        </li>
        <li>
          <strong>Later sales separately.</strong> When you sell or swap rewarded ADA, that is often a second event with its own rules, for example a holding
          period.
        </li>
      </ul>

      <h2>Example: Germany</h2>
      <p>
        In Germany staking rewards are other income under § 22 Nr. 3 EStG, at their euro value on the day they are received. They stay tax free if all income of
        this kind together is below <strong>256 euros a year</strong>; that is an exemption limit, so above it everything is taxed, not only the part above. ADA
        received as rewards can be sold tax free after holding it for one year. Check the current letters of the federal ministry of finance or ask an advisor
        for your own case.
      </p>

      <h2>Getting the numbers</h2>
      <ol>
        <li>
          Open the <Link href="/tax">rewards report</Link> and enter your stake address or $handle, or connect your wallet. Several addresses can be merged
          into one report.
        </li>
        <li>Choose EUR or USD. Each epoch&apos;s reward is listed with its value on the day of the payout.</li>
        <li>Take the totals per year, and download the CSV or print the report as a PDF for your records.</li>
      </ol>
      <p>
        For every other transaction of the wallet, purchases, sales and transfers with their value at the time, use the{" "}
        <Link href="/statement">wallet statement</Link>.
      </p>
    </Article>
  );
}
