import { ImageResponse } from "next/og";
import { loadWrapped, wrappedYear } from "../wrappedLogic";

export const alt = "Cardano Wrapped on Cardano Tools";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const number = (value: number) => Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

/** Preview image of a shared year: the title it earned and three numbers. Same look as the other preview images. */
export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const year = wrappedYear();
  const data = await loadWrapped(decodeURIComponent((await params).address), year);
  const stats = "error" in data ? [] : [
    { value: `${number(data.rewardsAda)} ADA`, label: "staking rewards" },
    { value: number(data.transactions), label: "transactions" },
    { value: data.poolTicker ? `[${data.poolTicker}]` : "–", label: "stake pool" },
  ];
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
          background: "radial-gradient(circle at 85% 30%, rgba(167, 139, 250, 0.3), transparent 55%), radial-gradient(circle at 20% 100%, rgba(77, 124, 254, 0.3), transparent 55%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: "#8b93a7", letterSpacing: 4 }}>
          <span>CARDANO WRAPPED {year}</span>
          <span>{"error" in data ? "" : data.name}</span>
        </div>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 700, backgroundImage: "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)", backgroundClip: "text", color: "transparent" }}>
          {"error" in data ? "Your year on Cardano" : data.persona.title}
        </div>
        <div style={{ display: "flex", gap: 56 }}>
          {stats.map((stat) => (
            <div key={stat.label} style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 54, fontWeight: 700, color: "#ffffff" }}>{stat.value}</span>
              <span style={{ fontSize: 26, color: "#8b93a7" }}>{stat.label}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#8b93a7" }}>
          <span>cardano-tools.io/wrapped</span>
          <span>What was your year?</span>
        </div>
      </div>
    ),
    size
  );
}
