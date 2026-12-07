import { ImageResponse } from "next/og";
import { loadWrapped, wrappedYear } from "../wrappedLogic";

export const alt = "Cardano Wrapped on Cardano Tools";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const number = (value: number) => Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MUTED = "#8b93a7";

/** Preview image of a shared year: the title it earned, three numbers and the rewards month by month. No balances. */
export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const year = wrappedYear();
  const data = await loadWrapped(decodeURIComponent((await params).address), year);
  const ok = !("error" in data);
  const stats = ok
    ? [
        { value: `${number(data.rewardsAda)} ADA`, label: "staking rewards" },
        data.stats.longestStreak > 1 ? { value: `${data.stats.longestStreak} epochs`, label: "rewards in a row" } : { value: number(data.transactions), label: "transactions" },
        { value: data.poolTicker ? `[${data.poolTicker}]` : "–", label: "stake pool" },
      ]
    : [];
  const months = ok ? data.stats.monthsAda : [];
  const highest = Math.max(...months, 1);
  const best = ok ? data.stats.bestMonth : null;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 64px",
          color: "#e6e8ee",
          background: "radial-gradient(circle at 85% 20%, rgba(167, 139, 250, 0.35), transparent 55%), radial-gradient(circle at 10% 100%, rgba(34, 211, 238, 0.25), transparent 55%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: MUTED, letterSpacing: 4 }}>
          <span>CARDANO WRAPPED {year}</span>
          <span>{ok ? data.name : ""}</span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <div style={{ display: "flex", fontSize: 88, fontWeight: 700, lineHeight: 1.05, backgroundImage: "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)", backgroundClip: "text", color: "transparent" }}>
              {ok ? data.persona.title : "Your year on Cardano"}
            </div>
            {ok && data.badges.length ? <div style={{ display: "flex", fontSize: 26, color: "#c4c9d6", marginTop: -12 }}>{`also ${data.badges.join(" · ")}`}</div> : null}
            <div style={{ display: "flex", gap: 44 }}>
              {stats.map((stat) => (
                <div key={stat.label} style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 46, fontWeight: 700, color: "#ffffff" }}>{stat.value}</span>
                  <span style={{ fontSize: 22, color: MUTED }}>{stat.label}</span>
                </div>
              ))}
            </div>
          </div>
          {best != null ? (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 190 }}>
              {months.map((ada, month) => (
                <div key={month} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 8, height: "100%" }}>
                  <div
                    style={{
                      width: 20,
                      height: Math.max((ada / highest) * 160, ada > 0 ? 6 : 3),
                      borderRadius: 5,
                      background: month === best ? "linear-gradient(0deg, #4d7cfe, #22d3ee)" : ada > 0 ? "rgba(111, 149, 255, 0.45)" : "rgba(255, 255, 255, 0.12)",
                    }}
                  />
                  <span style={{ fontSize: 16, color: month === best ? "#22d3ee" : MUTED }}>{MONTHS[month]}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: MUTED }}>
          <span>cardano-tools.io/wrapped</span>
          <span>What was your year?</span>
        </div>
      </div>
    ),
    size
  );
}
