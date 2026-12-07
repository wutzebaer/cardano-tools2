import { ImageResponse } from "next/og";
import type { Wrapped } from "./wrappedLogic";

/** Square, as wallets and marketplaces show NFTs */
export const NFT_IMAGE_SIZE = { width: 1080, height: 1080 };

const number = (value: number) => Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MUTED = "#8b93a7";

/** The picture of a Cardano Wrapped NFT: the title, a few numbers and the months, with its number once it has one. No balances. */
export function nftImage(data: Wrapped, nftNumber?: number) {
  const stats = [
    { value: `${number(data.rewardsAda)} ADA`, label: "staking rewards" },
    data.stats.longestStreak > 1 ? { value: `${data.stats.longestStreak} epochs`, label: "rewards in a row" } : { value: number(data.transactions), label: "transactions" },
    { value: data.poolTicker ? `[${data.poolTicker}]` : "–", label: "stake pool" },
  ];
  const months = data.stats.monthsAda;
  const highest = Math.max(...months, 1);
  const best = data.stats.bestMonth;
  const facts = data.facts.slice(0, 3);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 76px",
          color: "#e6e8ee",
          background: "radial-gradient(circle at 85% 12%, rgba(167, 139, 250, 0.4), transparent 50%), radial-gradient(circle at 8% 95%, rgba(34, 211, 238, 0.28), transparent 50%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: MUTED, letterSpacing: 4 }}>
          <span>CARDANO WRAPPED {data.year}</span>
          <span>{nftNumber ? `#${String(nftNumber).padStart(4, "0")}` : ""}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <span style={{ fontSize: 34, color: "#c4c9d6" }}>{data.name}</span>
          <div style={{ display: "flex", fontSize: 104, fontWeight: 700, lineHeight: 1.02, backgroundImage: "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)", backgroundClip: "text", color: "transparent" }}>
            {data.persona.title}
          </div>
          {data.badges.length ? <span style={{ fontSize: 30, color: "#c4c9d6" }}>{`also ${data.badges.join(" · ")}`}</span> : null}
        </div>

        <div style={{ display: "flex", gap: 56 }}>
          {stats.map((stat) => (
            <div key={stat.label} style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 50, fontWeight: 700, color: "#ffffff" }}>{stat.value}</span>
              <span style={{ fontSize: 24, color: MUTED }}>{stat.label}</span>
            </div>
          ))}
        </div>

        {facts.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {facts.map((fact) => (
              <div key={fact.label} style={{ display: "flex", gap: 14, fontSize: 28 }}>
                <span style={{ color: MUTED }}>{fact.label}:</span>
                <span style={{ color: "#ffffff", fontWeight: 700 }}>{fact.value}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 170 }}>
            {months.map((ada, month) => (
              <div key={month} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 8, height: "100%" }}>
                <div
                  style={{
                    width: 30,
                    height: Math.max((ada / highest) * 140, ada > 0 ? 6 : 3),
                    borderRadius: 6,
                    background: month === best ? "linear-gradient(0deg, #4d7cfe, #22d3ee)" : ada > 0 ? "rgba(111, 149, 255, 0.45)" : "rgba(255, 255, 255, 0.12)",
                  }}
                />
                <span style={{ fontSize: 18, color: month === best ? "#22d3ee" : MUTED }}>{MONTHS[month]}</span>
              </div>
            ))}
          </div>
          <span style={{ fontSize: 26, color: MUTED }}>cardano-tools.io/wrapped</span>
        </div>
      </div>
    ),
    NFT_IMAGE_SIZE
  );
}
