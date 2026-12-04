import { ImageResponse } from "next/og";

export const alt = "Cardano Tools: free toolbox for your Cardano wallet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOOLS = ["Staking check", "Rewards report for taxes", "Governance", "Mint & burn NFTs", "Reward stakers"];

/** Preview image of every page that has none of its own, for links shared on X, Telegram or Discord. Same look as the one of the staking check. */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          color: "#e6e8ee",
          background: "radial-gradient(circle at 85% 30%, rgba(52, 211, 153, 0.28), transparent 55%), radial-gradient(circle at 20% 100%, rgba(77, 124, 254, 0.3), transparent 55%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, color: "#8b93a7", letterSpacing: 4 }}>FREE · NON-CUSTODIAL · OPEN SOURCE</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700, backgroundImage: "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)", backgroundClip: "text", color: "transparent" }}>
            Cardano Tools
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {TOOLS.map((tool) => (
              <div key={tool} style={{ display: "flex", fontSize: 32, padding: "10px 22px", borderRadius: 999, border: "2px solid rgba(201, 205, 216, 0.25)", color: "#c9cdd8" }}>
                {tool}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: "#8b93a7" }}>
          <span>cardano-tools.io</span>
          <span>No account, no service fee</span>
        </div>
      </div>
    ),
    size
  );
}
