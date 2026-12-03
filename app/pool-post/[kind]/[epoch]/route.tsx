import { chainFetch } from "@cardano/chain";
import { getPoolCheck, getPoolEpoch, getPoolEpochFacts } from "@cardano/dbsync";
import { epochStartUnix, explorerBlockUrl } from "@cardano/network";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { battleNote, battlesByEpoch, blockCaption, blockTimeNote, epochStartNote, formatExpected, formatStake, funFact, luck, planCaption, planFunFact, PoolBlock, resultCaption, shortAda } from "@/app/alerts/poolPosts";
import { pushgatewayMetrics } from "@/app/alerts/pushgateway";
import { AdaSign, AngryMob, BlockForge, PlanArt, ResultArt } from "../../poolPostArt";

const SIZE = { width: 1200, height: 630 };

const BRAND = "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)";

/** Heights of the rows in a tile: every tile has the same, so values and notes line up whatever their size. */
const VALUE_HEIGHT = 92;
const NOTE_HEIGHT = 56;

function Tile({ label, value, accent = false, note = "", noteRow = false }: { label: string; value: string; accent?: boolean; note?: string; noteRow?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flexGrow: 1,
        flexBasis: 0,
        gap: 10,
        padding: "26px 30px",
        borderRadius: 24,
        border: `2px solid ${accent ? "rgba(139, 158, 255, 0.55)" : "rgba(255, 255, 255, 0.1)"}`,
        background: accent ? "rgba(77, 124, 254, 0.16)" : "rgba(255, 255, 255, 0.04)",
      }}
    >
      <div style={{ display: "flex", fontSize: 20, letterSpacing: 2, whiteSpace: "nowrap", color: "#8b93a7" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", height: VALUE_HEIGHT, fontSize: value.length <= 6 ? 76 : value.length <= 8 ? 60 : 48, fontWeight: 700, color: accent ? "#ffffff" : "#e6e8ee" }}>
        {value}
      </div>
      {noteRow ? (
        <div style={{ display: "flex", alignItems: "center", height: NOTE_HEIGHT, gap: 12, fontSize: 22, color: note.includes("lost to") || note.includes("missed") ? "#fdba74" : "#8b93a7" }}>
          {note.includes("lost to") ? <AngryMob /> : null}
          {/* several winners take two lines rather than leave the tile */}
          <span style={{ display: "flex", textAlign: "center", maxWidth: note.includes("lost to") ? 150 : 270 }}>{note}</span>
        </div>
      ) : null}
    </div>
  );
}

interface TileContent {
  label: string;
  value: string;
  accent: boolean;
  note?: string;
}

/** The picture all posts about the pool share: what it is about, the pool, a row of tiles and the stake below. */
function postPicture({ badge, poolName, subtitle, art, tiles, stake, delegators }: { badge: string; poolName?: string | null; subtitle: string; art?: ReactNode; tiles: TileContent[]; stake: number; delegators: number }) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          color: "#e6e8ee",
          background: "radial-gradient(circle at 88% 12%, rgba(34, 211, 238, 0.22), transparent 50%), radial-gradient(circle at 12% 100%, rgba(139, 92, 246, 0.3), transparent 55%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, color: "#8b93a7", letterSpacing: 4 }}>
          <span>{badge}</span>
          <span>{poolName ? poolName.toUpperCase() : "STAKE POOL"}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 28 }}>
            <div style={{ display: "flex", fontSize: 104, fontWeight: 700, backgroundImage: BRAND, backgroundClip: "text", color: "transparent" }}>[{POOL_TICKER}]</div>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 600, color: "#c9cdd8" }}>{subtitle}</div>
          </div>
          {art}
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          {tiles.map((tile) => (
            <Tile key={tile.label} {...tile} noteRow={tiles.some((other) => other.note)} />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, color: "#8b93a7" }}>
          <span>cardano-tools.io/pool</span>
          {stake > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span>{formatStake(stake).replace(" ₳", "")}</span>
              <AdaSign />
              <span>staked by {delegators.toLocaleString("en-US")} delegators</span>
            </div>
          ) : (
            <span>Stake with [{POOL_TICKER}]</span>
          )}
        </div>
      </div>
    ),
    SIZE
  );
}

/** The picture of a block the pool has made. Only its newest block has one, the number in the address has to name it. */
async function blockPicture(blockNo: number, scheduled: number | undefined, asText: boolean) {
  const answer = await chainFetch(`/pool/${POOL_ID}/latestBlock`, { cache: "no-store", signal: AbortSignal.timeout(30_000) }).catch(() => null);
  const text = answer?.ok ? await answer.text() : "";
  const block = text ? (JSON.parse(text) as PoolBlock) : null;
  if (!block || block.blockNo !== blockNo) return new Response("Not found", { status: 404 });
  // the words the bot writes under the picture, for posting it somewhere else by hand
  if (asText) return new Response(blockCaption(POOL_TICKER, block, scheduled, explorerBlockUrl(block.hash)), { headers: { "content-type": "text/plain; charset=utf-8" } });
  const [facts, pool] = await Promise.all([getPoolEpoch(POOL_ID, block.epoch), getPoolCheck(POOL_ID)]);
  const planned = scheduled != null && scheduled >= block.epochBlocks;
  return postPicture({
    badge: "FRESH FROM THE FORGE",
    poolName: pool?.name,
    subtitle: `Epoch ${block.epoch}`,
    art: <BlockForge />,
    tiles: [
      // three tiles: the number of a block needs the width
      { label: "BLOCK", value: block.blockNo.toLocaleString("en-US"), accent: true, note: blockTimeNote(block.unixTime) },
      { label: planned ? "FORGED / SCHEDULED" : "BLOCKS THIS EPOCH", value: planned ? `${block.epochBlocks} / ${scheduled}` : `${block.epochBlocks}`, accent: false, note: `${block.lifetimeBlocks.toLocaleString("en-US")} blocks in all` },
      { label: "TRANSACTIONS", value: block.transactions.toLocaleString("en-US"), accent: false, note: block.transactions > 0 ? `moving ${shortAda(block.lovelaceMoved)} ADA` : "an empty block" },
    ],
    stake: facts?.stake ?? 0,
    delegators: facts?.delegators ?? 0,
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

  const [facts, pool, metrics, numbers] = await Promise.all([
    getPoolEpoch(POOL_ID, epoch),
    getPoolCheck(POOL_ID),
    kind === "result" ? pushgatewayMetrics() : Promise.resolve(""),
    // a plan speaks of the pool's history up to the last finished epoch, two before its own
    getPoolEpochFacts(POOL_ID, kind === "plan" ? epoch - 2 : epoch),
  ]);
  if (!facts) return new Response("Not found", { status: 404 });

  const battles = kind === "result" ? battlesByEpoch(metrics).get(epoch) : undefined;
  const counted = kind === "plan" ? scheduled! : facts.blocks;
  const percent = luck(counted, facts.expectedBlocks);
  const tiles: TileContent[] =
    kind === "plan"
      ? [{ label: "SCHEDULED BLOCKS", value: `${scheduled}`, accent: true, note: epochStartNote(epochStartUnix(epoch)) }]
      : [
          {
            label: scheduled != null ? "BLOCKS FORGED" : "BLOCKS",
            value: scheduled != null ? `${facts.blocks} / ${scheduled}` : `${facts.blocks}`,
            accent: true,
            // every tile has a line under its number, or the row looks crooked
            note: battleNote(battles) || blocksNote(facts.blocks, scheduled),
          },
        ];
  // the result tells a different little fact each epoch; the expectation moves under the percentage
  const fact =
    kind === "result"
      ? funFact(numbers, facts.stake, facts.delegators, factStart)
      : planFunFact(numbers, facts.stake, facts.delegators, scheduled!, facts.expectedBlocks, epoch, factStart);
  // the text that goes with the picture, for posting it somewhere else by hand: the same words the bot writes
  if (asText) {
    const caption = kind === "plan" ? planCaption(POOL_TICKER, facts, scheduled!, SITE_URL, fact) : resultCaption(POOL_TICKER, facts, scheduled, SITE_URL, battles, fact);
    return new Response(caption, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  if (fact) tiles.push({ label: fact.label, value: fact.value, accent: false, note: fact.note });
  else if (facts.expectedBlocks != null) tiles.push({ label: "EXPECTED BY STAKE", value: formatExpected(facts.expectedBlocks), accent: false, note: "blocks on average" });
  if (percent != null) tiles.push({ label: "OF THE AVERAGE", value: `${percent} %`, accent: false, note: fact && facts.expectedBlocks != null ? `expected ${formatExpected(facts.expectedBlocks)}` : kind === "plan" ? "luck of the draw" : "luck of the epoch" });

  return postPicture({ badge: kind === "plan" ? "COMING EPOCH" : "EPOCH RESULT", poolName: pool?.name, subtitle: `Epoch ${epoch}`, art: kind === "plan" ? <PlanArt /> : <ResultArt />, tiles, stake: facts.stake, delegators: facts.delegators });
}
