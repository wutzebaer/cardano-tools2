"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { explorerPoolUrl, IS_MAINNET } from "@cardano/network";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { formatAda, formatLovelace, formatNumber, shortenId } from "@cardano/format";
import CopyButton from "@components/CopyButton";
import TelegramStart from "@components/TelegramStart";
import { ExternalLink, secondaryButtonClass } from "@components/ui";
import {
  ArrowRightStartOnRectangleIcon,
  BellAlertIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  GiftIcon,
  InformationCircleIcon,
  ScaleIcon,
  ServerStackIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { ComponentType, ReactNode, SVGProps } from "react";
import { DelegateToPool, StopStaking, VoteDelegation, WithdrawRewards } from "./CheckActions";
import { drepFinding, drepKind, Finding, Level, marginCostPerYear, saturation } from "./checkLogic";
import type { CheckData, EpochReward, PoolCheck, PoolPerformance } from "./loadCheck";

const LEVEL_STYLE: Record<Level, { icon: ReactNode; border: string }> = {
  problem: { icon: <XCircleIcon className="size-5 shrink-0 text-error" />, border: "border-error/40" },
  warning: { icon: <ExclamationTriangleIcon className="size-5 shrink-0 text-warning" />, border: "border-warning/40" },
  info: { icon: <InformationCircleIcon className="size-5 shrink-0 text-info" />, border: "border-line" },
  ok: { icon: <CheckCircleIcon className="size-5 shrink-0 text-success" />, border: "border-success/30" },
};

/** What the Telegram bot writes about, in the order a staker would worry about it. */
const ALERTS = ["Your pool retires", "Your pool stops making blocks", "Your pool raises its fees", "Your pool gets oversaturated", "Your voting choice is missing", "Your DRep retires or goes inactive", "A timelock of yours opens"];

const percent = (share: number) => `${formatNumber(share * 100)} %`;

const poolTitle = (pool: PoolCheck) => (pool.ticker ? `[${pool.ticker}] ${pool.name ?? ""}`.trim() : shortenId(pool.poolHash, 10));

function Card({ title, icon: Icon, children }: { title: string; icon: ComponentType<SVGProps<SVGSVGElement>>; children: ReactNode }) {
  return (
    <section className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="icon-brand flex size-9 shrink-0 items-center justify-center rounded-field">
          <Icon className="size-5" />
        </span>
        <h2 className="section-label">{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** The offer of the page: the Telegram bot that keeps checking this address. */
function AlertsCard({ stakeAddress }: { stakeAddress: string }) {
  const details = (
    <>
      <ul className="flex flex-wrap gap-2">
        {ALERTS.map((alert) => (
          <li key={alert} className="flex items-center gap-1.5 rounded-full border border-line bg-base-300/60 px-3 py-1 text-xs text-base-content/80">
            <CheckCircleIcon className="size-4 text-primary" />
            {alert}
          </li>
        ))}
      </ul>
      <p className="text-xs text-base-content/50">The bot looks at this address once an hour. It stores your Telegram chat and this address, nothing else, and /stop ends it.</p>
    </>
  );
  return (
    <section className="alert-card flex flex-col gap-4 rounded-box p-4 sm:gap-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="icon-brand flex size-9 shrink-0 items-center justify-center rounded-field sm:size-12">
            <BellAlertIcon className="size-5 sm:size-6" />
          </span>
          <div>
            <h2 className="font-semibold tracking-tight sm:text-lg">Get a message when your staking needs you</h2>
            <p className="mt-0.5 hidden text-sm text-base-content/65 sm:block">Free alerts on Telegram, so you do not have to come back and check.</p>
          </div>
        </div>
        <TelegramStart stakeAddress={stakeAddress}>Get alerts on Telegram</TelegramStart>
      </div>
      {/* on a phone the list of alerts opens on demand, from a tablet on it is always there */}
      <details className="text-sm sm:hidden">
        <summary className="cursor-pointer py-2 text-base-content/65">What the bot writes about</summary>
        <div className="mt-3 flex flex-col gap-4">{details}</div>
      </details>
      <div className="hidden flex-col gap-5 sm:flex">{details}</div>
    </section>
  );
}

function FindingRow({ finding }: { finding: Finding }) {
  const style = LEVEL_STYLE[finding.level];
  return (
    <li className={`flex gap-3 rounded-field border bg-base-300/40 px-4 py-3 ${style.border}`}>
      {style.icon}
      <div className="min-w-0">
        <p className="text-sm font-medium">{finding.title}</p>
        <p className="mt-0.5 text-sm text-base-content/65">{finding.text}</p>
      </div>
    </li>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-base-content/45">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums">{children}</dd>
    </div>
  );
}

const VERDICT: Record<Level, { dot: string; box: string }> = {
  ok: { dot: "bg-success shadow-[0_0_10px_var(--color-success)]", box: "border-success/25 bg-success/[0.06]" },
  info: { dot: "bg-primary", box: "border-line bg-base-300/40" },
  warning: { dot: "bg-warning", box: "border-warning/30 bg-warning/[0.06]" },
  problem: { dot: "bg-error", box: "border-error/35 bg-error/[0.06]" },
};

/** A large amount in the row of figures: whole ADA, written out as on the home page. */
const wholeAda = (lovelace: number) => formatLovelace(lovelace, { whole: true, unit: "\xa0₳" });
/** A fee: no decimals where there are none, 170 ₳ and not 170.0 ₳. */
const feeAda = (lovelace: number) => formatLovelace(lovelace, { unit: "\xa0₳" });

/** One of the six figures of the pool, in the row under the address. */
function Figure({ label, title, accent, children }: { label: string; title?: string; accent?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0 bg-base-200 p-4 sm:p-5" title={title}>
      <dt className="text-xs text-base-content/55">{label}</dt>
      <dd className={`text-brand mt-1 truncate text-xl sm:text-2xl ${accent ? "!text-primary" : ""}`}>{children}</dd>
    </div>
  );
}

/** The blocks of the last epochs as glowing bars with the epoch below; an epoch without a block is a flat grey line. */
function BlockChart({ performance }: { performance: PoolPerformance }) {
  const most = Math.max(1, ...performance.blocks.map((epoch) => epoch.blocks));
  return (
    <div className="flex h-44 items-stretch gap-1 sm:gap-2.5" role="img" aria-label={`Blocks per epoch: ${performance.blocks.map((epoch) => `${epoch.epoch}: ${epoch.blocks}`).join(", ")}`}>
      {performance.blocks.map((epoch) => (
        <div key={epoch.epoch} className="flex min-w-0 flex-1 flex-col items-center gap-2" title={`Epoch ${epoch.epoch}: ${epoch.blocks} block${epoch.blocks === 1 ? "" : "s"}`}>
          <div className="flex w-full flex-1 items-end justify-center">
            {epoch.blocks > 0 ? (
              <div className="w-full max-w-9 rounded-md bg-linear-to-b from-primary to-cyan-deep shadow-[0_0_14px_rgb(34_211_238/0.35)]" style={{ height: `${Math.max(12, (epoch.blocks / most) * 100)}%` }} />
            ) : (
              <div className="h-[3px] w-full max-w-9 rounded-full bg-line-strong" />
            )}
          </div>
          <span className="text-[10px] text-base-content/40 tabular-nums">{epoch.epoch}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * What the address was paid over the last epochs, as a curve that adds up: it climbs with every payout and stays flat
 * through an epoch without one. Below it the first and the last epoch.
 */
function RewardsChart({ rewards }: { rewards: EpochReward[] }) {
  const WIDTH = 480;
  const HEIGHT = 150;
  const total = rewards.reduce((sum, epoch) => sum + epoch.amount, 0);
  const points = rewards.map((_, index) => {
    const sum = rewards.slice(0, index + 1).reduce((paid, epoch) => paid + epoch.amount, 0);
    // the curve keeps clear of the top edge, so that its glow is not cut off
    return { x: (index / Math.max(rewards.length - 1, 1)) * WIDTH, y: HEIGHT - (total > 0 ? sum / total : 0) * (HEIGHT - 12) };
  });
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join("");
  return (
    <div className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="h-[150px] w-full overflow-visible"
        role="img"
        aria-label={`Rewards per epoch: ${rewards.map((epoch) => `${epoch.epoch}: ${formatAda(epoch.amount)}`).join(", ")}`}
      >
        <defs>
          <linearGradient id="rewards-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#22d3ee" stopOpacity="0.28" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((share) => (
          <path key={share} d={`M0 ${HEIGHT * share}H${WIDTH}`} stroke="#1f242a" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${line}L${WIDTH} ${HEIGHT}L0 ${HEIGHT}Z`} fill="url(#rewards-area)" />
        <path d={line} fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ filter: "drop-shadow(0 0 6px rgb(34 211 238 / 0.6))" }} />
      </svg>
      <div className="flex justify-between text-[10px] text-base-content/40 tabular-nums">
        <span>{rewards[0]?.epoch}</span>
        <span>added up, epoch by epoch</span>
        <span>{rewards[rewards.length - 1]?.epoch}</span>
      </div>
    </div>
  );
}

/** One bar per epoch, an epoch without a block keeps a stub so the gap is visible. */
function BlockBars({ performance }: { performance: PoolPerformance }) {
  const most = Math.max(1, ...performance.blocks.map((epoch) => epoch.blocks));
  return (
    <div className="flex h-12 items-end gap-1" role="img" aria-label={`Blocks per epoch: ${performance.blocks.map((epoch) => `${epoch.epoch}: ${epoch.blocks}`).join(", ")}`}>
      {performance.blocks.map((epoch) => (
        <div
          key={epoch.epoch}
          title={`Epoch ${epoch.epoch}: ${epoch.blocks} block${epoch.blocks === 1 ? "" : "s"}`}
          className={`w-full max-w-6 rounded-sm ${epoch.blocks > 0 ? "bg-primary/80" : "bg-base-content/15"}`}
          style={{ height: epoch.blocks > 0 ? `${Math.max(18, (epoch.blocks / most) * 100)}%` : "8%" }}
        />
      ))}
    </div>
  );
}

function PoolFacts({ pool, performance }: { pool: PoolCheck; performance: PoolPerformance | null }) {
  useBrowserFormat();
  const blocks = performance?.blocks.reduce((sum, epoch) => sum + epoch.blocks, 0);
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <Fact label="Margin">{percent(pool.margin)}</Fact>
        <Fact label="Fixed fee per epoch">{feeAda(pool.fixedCost)}</Fact>
        <Fact label="Stake">{formatAda(pool.activeStake)}</Fact>
        <Fact label="Saturation">{percent(saturation(pool))}</Fact>
        <Fact label="Delegators">{formatNumber(pool.delegators)}</Fact>
        <Fact label="Pledge">{formatAda(pool.pledge)}</Fact>
        {performance ? (
          <>
            <Fact label={`Return, epochs ${performance.fromEpoch} to ${performance.toEpoch}`}>{performance.roa != null ? `${formatNumber(performance.roa)} % per year` : "no rewards"}</Fact>
            <Fact label="Network average">{formatNumber(performance.networkRoa)} % per year</Fact>
          </>
        ) : null}
      </dl>
      {performance ? (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] uppercase tracking-wide text-base-content/45">
            {blocks} block{blocks === 1 ? "" : "s"} in the last {performance.blocks.length} epochs, {formatNumber(performance.lifetimeBlocks)} in total
          </p>
          <BlockBars performance={performance} />
        </div>
      ) : null}
    </>
  );
}

/** Explains the check to someone who opens a shared link, and what the page cannot know. */
const DISCLAIMER = "Chain data as of the current epoch. A short-term return says little about a small pool, its blocks come irregularly. This is information, not financial advice.";

export default function CheckResult({ data }: { data: CheckData }) {
  useBrowserFormat();
  const { check, known, performance, rewards, drepName, findings, alternatives, stakeAddress, label } = data;
  const sharePath = `/check/${encodeURIComponent(label)}`;

  const pool = check.pool ?? null;
  const stake = check.balance + check.rewardsAvailable;
  const vote = drepKind(check.drepId);
  // a DRep that retired or stopped voting: the choice has to be made again
  const drep = drepFinding(check.drepId, check.drepStatus);
  const drepLabel = drepName ?? `one without a name, ${shortenId(check.drepId ?? "", 10)}`;
  const marginCost = pool ? marginCostPerYear(stake, pool.margin, performance?.roa ?? performance?.networkRoa ?? 0) : 0;
  const paidLately = rewards?.reduce((sum, epoch) => sum + epoch.amount, 0) ?? 0;
  const blocksLately =performance?.blocks.reduce((sum, epoch) => sum + epoch.blocks, 0) ?? 0;
  // the line under the address: the most serious thing about the staking, in one sentence
  const verdict: Finding = !check.registered
    ? { level: "problem", title: "This address is not delegated yet", text: "It earns no staking rewards. The pools to pick from are below." }
    : !pool
      ? { level: "problem", title: "This address is not delegated to a pool", text: "The stake key is registered but points to no pool, so it earns no rewards." }
      : findings[0]?.level === "ok" || !findings[0]
        ? { level: "ok", title: "Nothing stands out", text: findings[0]?.text ?? "The pool is active and not retiring." }
        : findings[0];
  const furtherFindings = findings.filter((finding) => finding.level !== "ok" && finding.title !== verdict.title);

  const rewardsCard = check.registered ? (
    <Card title="Rewards" icon={GiftIcon}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-brand text-2xl font-semibold tracking-tight">{formatAda(check.rewardsAvailable)}</p>
          <p className="text-sm text-base-content/55">
            {check.rewardsAvailable > 0 ? "waiting to be withdrawn. They already count for staking, withdrawing only moves them into the spendable balance." : "Nothing to withdraw right now."}
          </p>
        </div>
        {check.rewardsAvailable > 0 && vote !== "none" ? <WithdrawRewards stakeAddress={stakeAddress} lovelace={check.rewardsAvailable} /> : null}
      </div>
      {check.rewardsAvailable > 0 && vote === "none" ? <p className="text-xs text-warning">Before they can be withdrawn, make the choice under &quot;Your voting rights&quot;.</p> : null}
    </Card>
  ) : null;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <section className="surface flex flex-col gap-4 p-4 sm:gap-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="icon-brand flex size-12 shrink-0 items-center justify-center rounded-field text-xl font-extrabold">
              {label.startsWith("$") ? "$" : <ShieldCheckIcon className="size-6" />}
            </span>
            <div className="min-w-0">
              <p className="text-brand max-w-full truncate text-xl sm:text-2xl">{label.startsWith("$") ? label : shortenId(stakeAddress, 14)}</p>
              <p className="mt-0.5 text-sm text-base-content/55">
                {label.startsWith("$") ? `${shortenId(stakeAddress, 8)} · ` : ""}
                {!known
                  ? "a new address, the chain has not seen it yet"
                  : pool
                    ? `delegates to ${poolTitle(pool)}${check.delegationActiveEpoch != null ? ` ${check.delegationActiveEpoch > check.currentEpoch ? "from" : "since"} epoch ${check.delegationActiveEpoch}` : ""}`
                    : "not delegated to a pool"}
              </p>
            </div>
          </div>
          <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:flex-col sm:items-end sm:gap-2">
            {known ? (
              <div className="sm:text-right">
                <p className="text-brand text-2xl sm:text-4xl">{formatAda(stake)}</p>
                <p className="text-xs text-base-content/55">staked or stakeable · epoch {check.currentEpoch}</p>
              </div>
            ) : null}
            <CopyButton text={`https://cardano-tools.io${sharePath}`}>
              <span>
                Copy link<span className="hidden sm:inline"> to this check</span>
              </span>
            </CopyButton>
          </div>
        </div>
        <p className={`flex items-start gap-3 rounded-field border px-4 py-3 text-sm ${VERDICT[verdict.level].box}`}>
          <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${VERDICT[verdict.level].dot}`} />
          <span>
            <span className="font-semibold">{verdict.title}.</span> <span className="text-base-content/75">{verdict.text}</span>
          </span>
        </p>
      </section>

      {pool ? (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-box border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
          <Figure label="Margin">{percent(pool.margin)}</Figure>
          <Figure label="Fixed fee">{feeAda(pool.fixedCost)}</Figure>
          <Figure label="Stake">{wholeAda(pool.activeStake)}</Figure>
          <Figure label="Delegators">{formatNumber(pool.delegators)}</Figure>
          <Figure label="Pledge">{wholeAda(pool.pledge)}</Figure>
          <Figure label="Return / year" accent>
            {performance?.roa != null ? `${formatNumber(performance.roa)} %` : "–"}
          </Figure>
        </dl>
      ) : null}

      {pool && performance ? (
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          <section className="surface flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold tracking-tight">Blocks per epoch</h2>
              <p className="text-xs text-base-content/55 tabular-nums">
                {blocksLately} in the last {performance.blocks.length} · {formatNumber(performance.lifetimeBlocks)} in total
              </p>
            </div>
            <BlockChart performance={performance} />
          </section>
          {paidLately > 0 && rewards ? (
            <section className="surface flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold tracking-tight">Your rewards</h2>
                <p className="text-xs text-base-content/55 tabular-nums">
                  last {rewards.length} epochs · {formatAda(paidLately)}
                </p>
              </div>
              <RewardsChart rewards={rewards} />
            </section>
          ) : (
            rewardsCard
          )}
        </div>
      ) : null}

      <Card title="Stake pool" icon={ServerStackIcon}>
        {!check.registered ? (
          <ul className="flex flex-col gap-2">
            <FindingRow
              finding={{
                level: "problem",
                title: "This address is not delegated yet",
                text: `${stake > 0 ? `Its ${formatAda(stake)} earn no staking rewards.` : "It holds no ADA yet, and what arrives earns no staking rewards."} Delegate to [${POOL_TICKER}] or one of the other pools below: it is one transaction, the ADA stays in the wallet, and the 2 ₳ deposit for registering the stake key comes back when you stop staking.`,
              }}
            />
          </ul>
        ) : !pool ? (
          <ul className="flex flex-col gap-2">
            <FindingRow finding={{ level: "problem", title: "This address is not delegated to a pool", text: "The stake key is registered but points to no pool, so it earns no rewards." }} />
          </ul>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 break-words text-lg font-semibold tracking-tight">{poolTitle(pool)}</p>
              <ExternalLink href={explorerPoolUrl(pool.poolHash)} className={`${secondaryButtonClass} shrink-0`}>
                cexplorer
              </ExternalLink>
            </div>
            {/* the most serious finding already stands under the address: here only what comes on top of it */}
            {furtherFindings.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {furtherFindings.map((finding) => (
                  <FindingRow key={finding.title} finding={finding} />
                ))}
              </ul>
            ) : null}
            <p className="text-sm text-base-content/65 tabular-nums">
              Saturation {percent(saturation(pool))}
              {performance ? ` · return in epochs ${performance.fromEpoch} to ${performance.toEpoch}, the network average is ${formatNumber(performance.networkRoa)} % per year` : ""}
            </p>
            <div className="flex flex-col gap-1 border-t border-line pt-4">
              <h3 className="text-[11px] uppercase tracking-wide text-base-content/45">What the pool&apos;s margin costs you</h3>
              <p className="font-semibold tracking-tight">{pool.margin > 0 ? `About ${formatAda(marginCost)} per year` : "Nothing, the pool takes no margin"}</p>
              <p className="text-xs text-base-content/55">
                {pool.margin > 0
                  ? `Estimated for ${formatAda(stake)} from the pool's returns of the last epochs, compared with a pool that takes 0 %. `
                  : ""}
                The margin is the share of the rewards a pool keeps. The return shown above is what delegators received after the margin and the fixed fee of {feeAda(pool.fixedCost)} per
                epoch, which nearly every pool takes.
              </p>
            </div>
          </>
        )}
      </Card>

      {IS_MAINNET ? <AlertsCard stakeAddress={stakeAddress} /> : null}

      {check.registered ? (
        <Card title="Your voting rights" icon={ScaleIcon}>
          <p className="text-sm text-base-content/65">
            Cardano&apos;s rules and its shared budget are decided by vote, and your ADA counts. You do not vote yourself: you hand your vote to a representative, called a
            DRep, or you opt out.
          </p>
          <ul className="flex flex-col gap-2">
            {vote === "none" ? (
              <FindingRow
                finding={{
                  level: "warning",
                  title: "You have not made this choice yet",
                  text: "Rewards can only be withdrawn once it is made. One transaction, about 0.2 ₳ fee, changeable at any time.",
                }}
              />
            ) : drep ? (
              <FindingRow finding={{ ...drep, text: `Your DRep is ${drepLabel}. ${drep.text}` }} />
            ) : (
              <FindingRow
                finding={{
                  level: "ok",
                  title: vote === "abstain" ? "You do not take part in votes" : vote === "no_confidence" ? "Your ADA counts as a vote of no confidence" : "A representative votes for you",
                  text: vote === "drep" ? `Your DRep is ${drepLabel}. The choice is made, so rewards can be withdrawn.` : "The choice is made, so rewards can be withdrawn.",
                }}
              />
            )}
          </ul>
          <p className="text-sm">
            <Link href={`/votes/${encodeURIComponent(label)}`} className="text-primary hover:underline">
              {vote === "drep" ? "See what is being voted on and how your representative voted" : "See what Cardano is voting on right now"}
            </Link>
          </p>
          <details className="text-sm" open={vote === "none" || drep != null}>
            <summary className="cursor-pointer py-2 text-base-content/65 sm:py-0">{vote === "none" ? "Make the choice now" : drep ? "Choose again" : "Change the choice"}</summary>
            <div className="mt-3">
              <VoteDelegation
                stakeAddress={stakeAddress}
                current={check.drepId}
                currentName={drepName}
                suggested={pool?.operatorDrepId?.startsWith("drep1") ? { drepId: pool.operatorDrepId, name: pool.operatorDrepName, poolTicker: pool.ticker } : null}
              />
            </div>
          </details>
        </Card>
      ) : null}

      {/* next to the blocks when there is no curve to show there, otherwise here */}
      {pool && performance && paidLately === 0 ? null : rewardsCard}

      {alternatives.length > 0 ? (
        <Card title={pool ? "Pools to consider instead" : "Pools to consider"} icon={Squares2X2Icon}>
          <p className="text-sm text-base-content/65">
            A few of the pools that make blocks, are not retiring, take at most 1 % margin with the minimum fixed fee and hold 300 thousand to 30 million ₳. The selection is random
            per address, apart from [TOOLS], the pool that runs and funds this site. Switching is one transaction, the ADA never leaves the wallet.
          </p>
          <ul className="flex flex-col gap-3">
            {alternatives.map(({ pool: option, performance: results }) => (
              <li key={option.poolHash} className="flex flex-col gap-3 rounded-field border border-line bg-base-300/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-semibold">
                    {poolTitle(option)}
                    {option.poolHash === POOL_ID ? <span className="ml-2 text-xs font-normal text-base-content/55">runs this site</span> : null}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <ExternalLink href={explorerPoolUrl(option.poolHash)}>cexplorer</ExternalLink>
                    <DelegateToPool stakeAddress={stakeAddress} poolHash={option.poolHash} ticker={option.ticker ?? "pool"} prominent={option.poolHash === POOL_ID} />
                  </div>
                </div>
                <PoolFacts pool={option} performance={results} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {check.registered ? (
        <Card title="Stop staking" icon={ArrowRightStartOnRectangleIcon}>
          <p className="text-sm text-base-content/65">
            For closing a wallet: deregistering the stake key ends the delegation to the pool and the choice about the voting rights, pays out the rewards and returns the 2 ₳ deposit that was
            taken when the key was registered. Many wallets have no button for this. Switching pools does not need it.
          </p>
          <div>
            <StopStaking stakeAddress={stakeAddress} rewards={check.rewardsAvailable} voteDelegated={vote !== "none"} />
          </div>
        </Card>
      ) : null}

      <p className="text-xs text-base-content/45">{DISCLAIMER}</p>
    </div>
  );
}
