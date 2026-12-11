import { OG, OG_SIZE, ogCard, ogOptions } from "@components/ogCard";
import { ImageResponse } from "next/og";
import { loadWrapped, wrappedYear } from "../wrappedLogic";

export const alt = "Cardano Wrapped on Cardano Tools";
export const size = OG_SIZE;
export const contentType = "image/png";

const number = (value: number) => Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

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
  const title = ok ? data.persona.title : "Your year on Cardano";
  return new ImageResponse(
    await ogCard({
      kicker: `Cardano Wrapped ${year}`,
      title,
      titleSize: title.length > 16 ? 70 : 84,
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          {ok ? <div style={{ display: "flex", fontSize: 28, color: OG.muted }}>{[data.name, ...(data.badges.length ? [`also ${data.badges.join(" · ")}`] : [])].join(" · ")}</div> : null}
          <div style={{ display: "flex", gap: 44 }}>
            {stats.map((stat) => (
              <div key={stat.label} style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 44, fontWeight: 800, color: "#ffffff" }}>{stat.value}</span>
                <span style={{ fontSize: 22, color: OG.muted }}>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      ),
      aside:
        best != null ? (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 200, flexShrink: 0 }}>
            {months.map((ada, month) => (
              <div key={month} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 8, height: "100%" }}>
                <div
                  style={{
                    width: 20,
                    height: Math.max((ada / highest) * 165, ada > 0 ? 6 : 3),
                    borderRadius: 5,
                    background: month === best ? `linear-gradient(0deg, ${OG.cyanDeep}, ${OG.cyan})` : ada > 0 ? "rgba(34, 211, 238, 0.32)" : OG.line,
                    boxShadow: month === best ? "0 0 18px rgba(34, 211, 238, 0.5)" : "none",
                  }}
                />
                <span style={{ fontSize: 16, color: month === best ? OG.cyan : OG.muted }}>{MONTHS[month]}</span>
              </div>
            ))}
          </div>
        ) : undefined,
      link: "cardano-tools.io/wrapped",
      footer: "What was your year?",
    }),
    await ogOptions()
  );
}
