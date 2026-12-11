import { chainFetch } from "@cardano/chain";
import { getPoolEpoch, getPoolEpochFacts } from "@cardano/dbsync";
import { epochStartUnix, explorerBlockUrl, NETWORK } from "@cardano/network";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { battleNote, battlesByEpoch, blockCaption, blockTimeNote, epochStartNote, formatExpected, formatStake, funFact, luck, planCaption, planFunFact, PoolBlock, resultCaption } from "@/app/alerts/poolPosts";
import { pushgatewayMetrics } from "@/app/alerts/pushgateway";
import { AdaSign, AngryMob, BlockForge } from "../../poolPostArt";
import { OG, logoUri, ogOptions } from "@components/ogCard";

/** 16:9, as X and Telegram show a picture without cropping it */
const SIZE = { width: 1600, height: 900 };

/** A piece of the sentence under the number: the part that matters stands in white, the rest in grey. */
interface Phrase {
  text: string;
  strong?: boolean;
  /** For what went wrong: a lost battle, a missed block */
  warn?: boolean;
}

interface Figure {
  label: string;
  value: string;
  /** The one figure that is the news of the picture, in cyan */
  accent?: boolean;
  /** An amount of ADA: the sign is drawn behind it, the font has none */
  ada?: boolean;
}

/** The bar of a picture, only where it measures something: how far into the epoch, or how many of the blocks were made. */
interface Bar {
  /** 0 to 1 */
  share: number;
  /** A point at the end of the fill: a moment, not an amount */
  point?: boolean;
  left: string;
  right: string;
}

/** A label written in capitals, as the facts come, in the quiet writing of the figures: "ADA MOVED" becomes "ADA moved". */
const quiet = (label: string) => {
  const lower = label.toLowerCase();
  return (lower.charAt(0).toUpperCase() + lower.slice(1)).replace(/\bada\b/gi, "ADA");
};

const weekTime = (unix: number) => {
  const time = new Date(unix * 1000);
  return `${time.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })} ${time.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })}`;
};

/**
 * The picture all posts about the pool share: what it is about in cyan and the pool at the top, one huge number, a
 * sentence, the glowing bar where it measures something, and a row of figures with the address of the pool below.
 */
async function postPicture({ badge, number, phrases, art, mob, bar, figures }: { badge: string; number: string; phrases: Phrase[]; art?: ReactNode; mob?: boolean; bar?: Bar; figures: Figure[] }) {
  const logoSrc = await logoUri();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "92px 96px 84px",
          color: OG.text,
          fontFamily: "Inter",
          background: `radial-gradient(circle at 52% 78%, rgba(34, 211, 238, 0.14), transparent 46%), ${OG.background}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 40, fontSize: 24, letterSpacing: 4 }}>
          <span style={{ color: OG.cyan }}>{badge}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 16, color: OG.muted }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
            {logoSrc ? <img src={logoSrc} width={46} height={46} alt="" /> : null}
            <span>{`[${POOL_TICKER}] · CARDANO TOOLS`}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 40 }}>
            <div style={{ display: "flex", flexShrink: 0, fontSize: art ? 176 : 210, fontWeight: 800, lineHeight: 1, letterSpacing: art ? -7 : -9, color: OG.text }}>{number}</div>
            {art}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ display: "flex", flexWrap: "wrap", fontSize: 33, color: OG.muted }}>
              {phrases.map((phrase, index) => (
                <span key={index} style={{ whiteSpace: "pre", color: phrase.warn ? "#fdba74" : phrase.strong ? "#ffffff" : OG.muted }}>
                  {phrase.text}
                </span>
              ))}
            </div>
            {mob ? <AngryMob /> : null}
          </div>
          {bar ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 22 }}>
              <div style={{ display: "flex", position: "relative", height: 10, borderRadius: 5, background: OG.raised }}>
                <div
                  style={{
                    display: "flex",
                    width: `${Math.min(Math.max(bar.share, 0), 1) * 100}%`,
                    height: 10,
                    borderRadius: 5,
                    background: `linear-gradient(90deg, ${OG.cyanDeep}, ${OG.cyan})`,
                    boxShadow: "0 0 22px rgba(34, 211, 238, 0.55)",
                  }}
                />
                {bar.point ? (
                  <div
                    style={{
                      display: "flex",
                      position: "absolute",
                      top: -8,
                      left: `${Math.min(Math.max(bar.share, 0.008), 0.992) * 100}%`,
                      marginLeft: -13,
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      background: "#ffffff",
                      border: `4px solid ${OG.cyan}`,
                      boxShadow: "0 0 20px rgba(34, 211, 238, 0.8)",
                    }}
                  />
                ) : null}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, color: OG.muted }}>
                <span>{bar.left}</span>
                <span>{bar.right}</span>
              </div>
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 40 }}>
          <div style={{ display: "flex", gap: 76 }}>
            {figures.map((figure) => (
              <div key={figure.label} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontSize: 21, color: OG.muted }}>{figure.label}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 46, fontWeight: 800, letterSpacing: -1, color: figure.accent ? OG.cyan : "#ffffff" }}>
                  <span>{figure.value}</span>
                  {figure.ada ? <AdaSign size={38} color="#ffffff" weight={3.4} /> : null}
                </div>
              </div>
            ))}
          </div>
          <span style={{ fontSize: 27, color: OG.cyan, paddingBottom: 6 }}>cardano-tools.io/pool</span>
        </div>
      </div>
    ),
    await ogOptions(SIZE)
  );
}

const staked = (lovelace: number): Figure => ({ label: "Staked", value: formatStake(lovelace).replace(/\s*₳/, ""), ada: true });

/** The picture of a block the pool has made. Only its newest block has one, the number in the address has to name it. */
async function blockPicture(blockNo: number, scheduled: number | undefined, asText: boolean) {
  const answer = await chainFetch(`/pool/${POOL_ID}/latestBlock`, { cache: "no-store", signal: AbortSignal.timeout(30_000) }).catch(() => null);
  const text = answer?.ok ? await answer.text() : "";
  const block = text ? (JSON.parse(text) as PoolBlock) : null;
  if (!block || block.blockNo !== blockNo) return new Response("Not found", { status: 404 });
  // the words the bot writes under the picture, for posting it somewhere else by hand
  if (asText) return new Response(blockCaption(POOL_TICKER, block, scheduled, explorerBlockUrl(block.hash)), { headers: { "content-type": "text/plain; charset=utf-8" } });
  const facts = await getPoolEpoch(POOL_ID, block.epoch);
  const planned = scheduled != null && scheduled >= block.epochBlocks;
  const start = epochStartUnix(block.epoch);
  const share = Math.min(Math.max((block.unixTime - start) / NETWORK.epochSeconds, 0), 1);
  const figures: Figure[] = [
    planned ? { label: "Forged", value: `${block.epochBlocks} / ${scheduled}` } : { label: "Blocks this epoch", value: `${block.epochBlocks}` },
    { label: "Transactions", value: block.transactions.toLocaleString("en-US") },
    { label: "Blocks in all", value: block.lifetimeBlocks.toLocaleString("en-US") },
  ];
  if (facts?.stake) figures.push(staked(facts.stake));
  return postPicture({
    badge: "FRESH FROM THE FORGE",
    number: block.blockNo.toLocaleString("en-US"),
    phrases: [{ text: `Block forged in epoch ${block.epoch} at ` }, { text: blockTimeNote(block.unixTime), strong: true }, { text: `, ${Math.round(share * 100)} % into the epoch` }],
    art: <BlockForge width={300} />,
    // when in the epoch the block came: it is on the chain, so its time is no secret
    bar: { share, point: true, left: `start · ${weekTime(start)}`, right: `end · ${weekTime(start + NETWORK.epochSeconds)}` },
    figures,
  });
}

/** The line under the blocks of a result when no slot battle was lost: whether all scheduled blocks made it. */
function blocksNote(blocks: number, scheduled: number | undefined) {
  if (scheduled == null) return "this epoch";
  if (blocks >= scheduled) return scheduled === 1 ? "made it" : "all made it";
  return `${scheduled - blocks} not made`;
}

/**
 * The picture of a post about the site's pool: `plan` for the blocks an epoch holds, `result` for what the pool
 * made of it, `block` for a block it has just made (then the number is that of the block). The number of scheduled
 * blocks comes with the request, the site itself does not know it.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; epoch: string }> }) {
  const { kind, epoch: epochText } = await params;
  const epoch = Number(epochText);
  if ((kind !== "plan" && kind !== "result" && kind !== "block") || !Number.isInteger(epoch) || epoch < 0) return new Response("Not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const scheduledText = query.get("scheduled");
  const scheduled = scheduledText != null && /^\d{1,4}$/.test(scheduledText) ? Number(scheduledText) : undefined;
  const asText = query.get("format") === "text";
  if (kind === "block") return blockPicture(epoch, scheduled, asText);
  // a preview asks for a fact of its own, without it the epoch picks one
  const factText = query.get("fact");
  const factStart = factText != null && /^\d{1,2}$/.test(factText) ? Number(factText) : undefined;
  if (kind === "plan" && scheduled == null) return new Response("Not found", { status: 404 });

  const [facts, metrics, numbers] = await Promise.all([
    getPoolEpoch(POOL_ID, epoch),
    kind === "result" ? pushgatewayMetrics() : Promise.resolve(""),
    // a plan speaks of the pool's history up to the last finished epoch, two before its own
    getPoolEpochFacts(POOL_ID, kind === "plan" ? epoch - 2 : epoch),
  ]);
  if (!facts) return new Response("Not found", { status: 404 });

  const battles = kind === "result" ? battlesByEpoch(metrics).get(epoch) : undefined;
  const counted = kind === "plan" ? scheduled! : facts.blocks;
  const percent = luck(counted, facts.expectedBlocks);
  // the result tells a different little fact each epoch
  const fact =
    kind === "result"
      ? funFact(numbers, facts.stake, facts.delegators, factStart)
      : planFunFact(numbers, facts.stake, facts.delegators, scheduled!, facts.expectedBlocks, epoch, factStart);
  // the text that goes with the picture, for posting it somewhere else by hand: the same words the bot writes
  if (asText) {
    const caption = kind === "plan" ? planCaption(POOL_TICKER, facts, scheduled!, SITE_URL, fact) : resultCaption(POOL_TICKER, facts, scheduled, SITE_URL, battles, fact);
    return new Response(caption, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  const figures: Figure[] = [];
  if (fact) figures.push({ label: quiet(fact.label), value: fact.value });
  if (facts.expectedBlocks != null) figures.push({ label: "Expected", value: formatExpected(facts.expectedBlocks) });
  if (percent != null) figures.push({ label: "Of the average", value: `${percent} %`, accent: true });
  if (facts.stake > 0) figures.push(staked(facts.stake));

  if (kind === "plan") {
    // no bar: the picture knows how many blocks are scheduled, never when. The slots do not leave the block producer.
    return postPicture({
      badge: "COMING EPOCH",
      number: `${scheduled} block${scheduled === 1 ? "" : "s"}`,
      phrases: [{ text: `scheduled in epoch ${epoch}, which ` }, { text: epochStartNote(epochStartUnix(epoch)), strong: true }],
      figures,
    });
  }

  const lost = battleNote(battles);
  const made = scheduled != null ? `scheduled block${scheduled === 1 ? "" : "s"} forged in epoch ${epoch}` : `block${facts.blocks === 1 ? "" : "s"} forged in epoch ${epoch}`;
  const allMade = scheduled != null && scheduled > 0 && facts.blocks >= scheduled;
  return postPicture({
    badge: "EPOCH RESULT",
    number: scheduled != null ? `${facts.blocks} / ${scheduled}` : `${facts.blocks}`,
    phrases: lost
      ? [{ text: `${made}, ` }, { text: lost, warn: true }]
      : scheduled != null
        ? [{ text: `${made}, ` }, { text: allMade ? "nothing missed" : blocksNote(facts.blocks, scheduled), strong: true }]
        : [{ text: made }],
    mob: lost.includes("lost to"),
    // how many of the scheduled blocks were made: full when all of them were
    bar: scheduled != null && scheduled > 0 ? { share: facts.blocks / scheduled, left: `epoch ${epoch}`, right: allMade ? "all scheduled blocks forged" : `${facts.blocks} of ${scheduled} scheduled blocks forged` } : undefined,
    figures,
  });
}
