import { getPoolCheck, getPoolEpoch, getPoolEpochFacts } from "@cardano/dbsync";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { battleNote, battlesByEpoch, blockCaption, blockTimeNote, epochStartNote, formatExpected, formatStake, funFact, luck, planCaption, planFunFact, PoolBlock, resultCaption, shortAda } from "../../../alerts/poolPosts";
import { epochStartUnix, explorerBlockUrl } from "@cardano/network";
import { pushgatewayMetrics } from "../../../alerts/pushgateway";

const SIZE = { width: 1200, height: 630 };

const BRAND = "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)";

/** The ADA sign, drawn: the font of these pictures has no glyph for it. An A with two bars, as tall as a capital. */
function AdaSign() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8b93a7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 22 L12 3 L19 22" />
      <path d="M3 13 H21" />
      <path d="M3 17.5 H21" />
    </svg>
  );
}

/** An angry mob with torches and a pitchfork, for the pool that took one of our blocks. Drawn, the font has no emoji. */
function AngryMob() {
  return (
    <svg width="81" height="54" viewBox="0 0 72 48" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 40 L5 13" stroke="#b07a45" strokeWidth="2.6" />
      <path d="M5 2 C9 6 9.5 9 8 11.5 C7 13 3.5 13 2.6 11.5 C1.4 9.3 2.6 6 5 2 Z" fill="#f97316" />
      <path d="M5 5.8 C6.6 7.6 6.8 9.4 6 10.6 C5.4 11.3 4.3 11.2 3.9 10.5 C3.4 9.5 4 7.8 5 5.8 Z" fill="#facc15" />
      <path d="M36 41 V8" stroke="#b07a45" strokeWidth="2.6" />
      <path d="M30 1.5 V6 C30 8.2 31.6 9 36 9 C40.4 9 42 8.2 42 6 V1.5 M36 1.5 V9" stroke="#c9cdd8" strokeWidth="2.2" />
      <path d="M65 40 L67 13" stroke="#b07a45" strokeWidth="2.6" />
      <path d="M67 2 C71 6 71.5 9 70 11.5 C69 13 65.5 13 64.6 11.5 C63.4 9.3 64.6 6 67 2 Z" fill="#f97316" />
      <path d="M67 5.8 C68.6 7.6 68.8 9.4 68 10.6 C67.4 11.3 66.3 11.2 65.9 10.5 C65.4 9.5 66 7.8 67 5.8 Z" fill="#facc15" />
      <path d="M9 48 C9 39 29 39 29 48 Z" fill="#7c3aed" />
      <path d="M13 42 L6 27" stroke="#7c3aed" strokeWidth="3.4" />
      <circle cx="19" cy="31" r="7.5" fill="#f2c9a0" />
      <path d="M13.5 26.5 L17.5 29 M24.5 26.5 L20.5 29" stroke="#3b2a1a" strokeWidth="1.8" />
      <circle cx="16.4" cy="31.2" r="1" fill="#3b2a1a" />
      <circle cx="21.6" cy="31.2" r="1" fill="#3b2a1a" />
      <path d="M16 35.8 Q19 33.2 22 35.8" stroke="#3b2a1a" strokeWidth="1.5" />
      <path d="M43 48 C43 39 63 39 63 48 Z" fill="#2563eb" />
      <path d="M59 42 L66 27" stroke="#2563eb" strokeWidth="3.4" />
      <circle cx="53" cy="31" r="7.5" fill="#f2c9a0" />
      <path d="M47.5 26.5 L51.5 29 M58.5 26.5 L54.5 29" stroke="#3b2a1a" strokeWidth="1.8" />
      <circle cx="50.4" cy="31.2" r="1" fill="#3b2a1a" />
      <circle cx="55.6" cy="31.2" r="1" fill="#3b2a1a" />
      <path d="M50 35.8 Q53 33.2 56 35.8" stroke="#3b2a1a" strokeWidth="1.5" />
      <path d="M26 48 C26 39 46 39 46 48 Z" fill="#dc2626" />
      <path d="M42 42 L36 25" stroke="#dc2626" strokeWidth="3.4" />
      <circle cx="36" cy="31" r="7.5" fill="#f2c9a0" />
      <path d="M30.5 26.5 L34.5 29 M41.5 26.5 L37.5 29" stroke="#3b2a1a" strokeWidth="1.8" />
      <circle cx="33.4" cy="31.2" r="1" fill="#3b2a1a" />
      <circle cx="38.6" cy="31.2" r="1" fill="#3b2a1a" />
      <path d="M33 35.8 Q36 33.2 39 35.8" stroke="#3b2a1a" strokeWidth="1.5" />
    </svg>
  );
}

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

/** A block seen from above its corner: its top corner at (x, y), `half` its half width. */
function cube(x: number, y: number, half: number, colors: { top: string; left: string; right: string }) {
  const rise = half / 2;
  const side = half * 1.1;
  return (
    <g key={`${x}-${y}`}>
      <path d={`M${x} ${y} L${x + half} ${y + rise} L${x} ${y + half} L${x - half} ${y + rise} Z`} fill={colors.top} />
      <path d={`M${x - half} ${y + rise} L${x} ${y + half} L${x} ${y + half + side} L${x - half} ${y + rise + side} Z`} fill={colors.left} />
      <path d={`M${x + half} ${y + rise} L${x} ${y + half} L${x} ${y + half + side} L${x + half} ${y + rise + side} Z`} fill={colors.right} />
    </g>
  );
}

/** A little star with four points, for what glitters. */
const star = (x: number, y: number, size: number, color: string) => (
  <path key={`${x}-${y}`} d={`M${x} ${y - size} L${x + size * 0.28} ${y - size * 0.28} L${x + size} ${y} L${x + size * 0.28} ${y + size * 0.28} L${x} ${y + size} L${x - size * 0.28} ${y + size * 0.28} L${x - size} ${y} L${x - size * 0.28} ${y - size * 0.28} Z`} fill={color} />
);

const CYAN = { top: "#a5f3fc", left: "#22d3ee", right: "#0ea5b7" };
const BLUE = { top: "#c7d7ff", left: "#6f95ff", right: "#4d6fe0" };
const VIOLET = { top: "#ddd6fe", left: "#a78bfa", right: "#7c5cf0" };

/** For the plan of an epoch: the crystal ball that shows the blocks to come. The leaderlog is a look into the future. */
function PlanArt() {
  return (
    <svg width="270" height="162" viewBox="0 0 300 180" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="150" cy="80" r="78" fill="rgba(167, 139, 250, 0.1)" />
      {/* the stand */}
      <path d="M96 172 H204 L188 146 H112 Z" fill="#3b4266" />
      <ellipse cx="150" cy="146" rx="40" ry="9" fill="#565f8f" />
      {/* the ball, the block inside it and the light on the glass */}
      <circle cx="150" cy="82" r="62" fill="rgba(111, 149, 255, 0.22)" stroke="#a78bfa" strokeWidth="5" />
      <circle cx="150" cy="86" r="42" fill="rgba(34, 211, 238, 0.16)" />
      {cube(150, 52, 28, CYAN)}
      <path d="M103 62 C108 46 120 34 136 28" stroke="rgba(255, 255, 255, 0.75)" strokeWidth="6" />
      {star(232, 36, 16, "#fde047")}
      {star(58, 70, 12, "#ffffff")}
      {star(248, 112, 10, "#a5f3fc")}
      {star(72, 22, 8, "#fde047")}
    </svg>
  );
}

/** For the result of an epoch: the chest it filled, with the blocks and the rewards they bring. */
function ResultArt() {
  return (
    <svg width="270" height="162" viewBox="0 0 300 180" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="150" cy="78" r="78" fill="rgba(253, 224, 71, 0.1)" />
      {/* the lid, thrown open */}
      <path d="M66 100 L82 42 Q150 20 218 42 L234 100 Z" fill="#5c3716" />
      <path d="M82 42 Q150 20 218 42" stroke="#b07a45" strokeWidth="7" />
      {/* what is inside */}
      {cube(108, 52, 24, CYAN)}
      {cube(190, 54, 24, VIOLET)}
      {cube(150, 36, 26, BLUE)}
      <circle cx="84" cy="96" r="11" fill="#fde047" stroke="#ca8a04" strokeWidth="3" />
      <circle cx="216" cy="96" r="11" fill="#fde047" stroke="#ca8a04" strokeWidth="3" />
      <circle cx="128" cy="98" r="10" fill="#facc15" stroke="#ca8a04" strokeWidth="3" />
      <circle cx="172" cy="99" r="10" fill="#fde047" stroke="#ca8a04" strokeWidth="3" />
      {/* the chest */}
      <path d="M62 100 H238 V160 Q238 170 228 170 H72 Q62 170 62 160 Z" fill="#7c4a1e" />
      <path d="M62 100 H238 V114 H62 Z M86 100 H100 V170 H86 Z M200 100 H214 V170 H200 Z" fill="#b07a45" />
      <rect x="138" y="106" width="24" height="28" rx="5" fill="#fde047" />
      <circle cx="150" cy="118" r="4" fill="#7c4a1e" />
      {star(246, 40, 15, "#fde047")}
      {star(50, 54, 11, "#ffffff")}
      {star(262, 86, 8, "#fde047")}
    </svg>
  );
}

/** The block forge, for the picture of a block the pool has made: a glowing block on the anvil, the hammer above it. */
function BlockForge() {
  return (
    <svg width="270" height="162" viewBox="0 0 300 180" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* the glow of the hot block */}
      <circle cx="150" cy="80" r="74" fill="rgba(249, 115, 22, 0.12)" />
      <circle cx="150" cy="80" r="50" fill="rgba(251, 146, 60, 0.2)" />
      {/* the anvil: horn to the left, a waist, a broad foot */}
      <path d="M26 112 L74 104 H234 V124 H196 C182 124 174 134 174 146 V152 H210 V170 H92 V152 H128 V146 C128 132 118 126 98 124 C68 122 44 120 26 112 Z" fill="#3b4266" />
      <path d="M74 104 H234" stroke="#8b9eff" strokeWidth="4" />
      {/* the block */}
      <path d="M150 44 L184 61 L150 78 L116 61 Z" fill="#fef3c7" />
      <path d="M116 61 L150 78 L150 112 L116 95 Z" fill="#fb923c" />
      <path d="M184 61 L150 78 L150 112 L184 95 Z" fill="#f97316" />
      {/* the hammer, raised */}
      <path d="M212 44 L276 6" stroke="#b07a45" strokeWidth="10" />
      <g transform="translate(208 46) rotate(-31)">
        <rect x="-14" y="-27" width="28" height="54" rx="5" fill="#c9cdd8" />
      </g>
      {/* sparks */}
      <path d="M108 46 L88 32 M98 70 L72 64 M124 32 L116 10 M190 86 L214 92 M150 30 L152 12" stroke="#fde047" strokeWidth="5" />
      <circle cx="66" cy="40" r="4" fill="#fde047" />
      <circle cx="100" cy="14" r="3.5" fill="#fb923c" />
      <circle cx="232" cy="84" r="3.5" fill="#fde047" />
    </svg>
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
  const answer = await fetch(`${process.env.CARDANO_DBSYNC_API_URL}/pool/${POOL_ID}/latestBlock`, { cache: "no-store", signal: AbortSignal.timeout(30_000) }).catch(() => null);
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
  const scheduledText = new URL(request.url).searchParams.get("scheduled");
  const scheduled = scheduledText != null && /^\d{1,4}$/.test(scheduledText) ? Number(scheduledText) : undefined;
  if (kind === "block") return blockPicture(epoch, scheduled, new URL(request.url).searchParams.get("format") === "text");
  // a preview asks for a fact of its own, without it the epoch picks one
  const factText = new URL(request.url).searchParams.get("fact");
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
  if (new URL(request.url).searchParams.get("format") === "text") {
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://cardano-tools.io").replace(/\/$/, "");
    const caption = kind === "plan" ? planCaption(POOL_TICKER, facts, scheduled!, siteUrl, fact) : resultCaption(POOL_TICKER, facts, scheduled, siteUrl, battles, fact);
    return new Response(caption, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  if (fact) tiles.push({ label: fact.label, value: fact.value, accent: false, note: fact.note });
  else if (facts.expectedBlocks != null) tiles.push({ label: "EXPECTED BY STAKE", value: formatExpected(facts.expectedBlocks), accent: false, note: "blocks on average" });
  if (percent != null) tiles.push({ label: "OF THE AVERAGE", value: `${percent} %`, accent: false, note: fact && facts.expectedBlocks != null ? `expected ${formatExpected(facts.expectedBlocks)}` : kind === "plan" ? "luck of the draw" : "luck of the epoch" });

  return postPicture({ badge: kind === "plan" ? "COMING EPOCH" : "EPOCH RESULT", poolName: pool?.name, subtitle: `Epoch ${epoch}`, art: kind === "plan" ? <PlanArt /> : <ResultArt />, tiles, stake: facts.stake, delegators: facts.delegators });
}
