import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";

/** Size of a preview image for links shared on X, Telegram or Discord */
export const OG_SIZE = { width: 1200, height: 630 };

/** The colours of the site, for pictures drawn on the server */
export const OG = { background: "#08090b", surface: "#0f1114", raised: "#15181c", line: "#1f242a", text: "#f3f4f6", muted: "#8b93a1", cyan: "#22d3ee", cyanDeep: "#0e7490" };

let logo: Promise<string> | undefined;
/** The logo as a data address, read once; empty if the file is not there, the card then shows the name alone. */
export const logoUri = () =>
  (logo ??= readFile(join(process.cwd(), "public/images/cardano-tools-logo.svg"))
    .then((file) => `data:image/svg+xml;base64,${file.toString("base64")}`)
    .catch(() => ""));

const fontFile = (weight: number) => readFile(join(process.cwd(), `public/fonts/inter-latin-${weight}-normal.woff`));
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 800; style: "normal" }[]> | undefined;

/**
 * Size and fonts of a preview image: Inter, heavy for the title and regular for the rest, as on the site. Without the
 * font files the picture falls back to the font that comes with the renderer.
 */
export async function ogOptions(size: { width: number; height: number } = OG_SIZE) {
  fonts ??= Promise.all([fontFile(400), fontFile(800)])
    .then(([regular, heavy]) => [
      { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "Inter", data: heavy, weight: 800 as const, style: "normal" as const },
    ])
    .catch(() => []);
  const loaded = await fonts;
  return loaded.length ? { ...size, fonts: loaded } : size;
}

interface OgCard {
  /** The line at the top left, in cyan capitals */
  kicker: string;
  title: string;
  titleSize?: number;
  /** What stands under the title: a sentence, or rows of its own */
  children?: ReactNode;
  /** A drawing or a chart at the right of the title */
  aside?: ReactNode;
  /** The address at the bottom left, in cyan */
  link: string;
  /** The few words at the bottom right */
  footer?: string;
}

/**
 * The frame every preview image shares: the near-black ground with a cyan glow, the subject in cyan at the top left,
 * the logo at the top right, a heavy white title, and the address of the page in cyan at the bottom.
 */
export async function ogCard({ kicker, title, titleSize = 88, children, aside, link, footer }: OgCard) {
  const logoSrc = await logoUri();
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "60px 72px",
        color: OG.text,
        fontFamily: "Inter",
        background: `radial-gradient(circle at 82% 64%, rgba(34, 211, 238, 0.15), transparent 52%), ${OG.background}`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 40, fontSize: 22, letterSpacing: 4 }}>
        <span style={{ color: OG.cyan }}>{kicker.toUpperCase()}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 14, color: OG.muted }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
          {logoSrc ? <img src={logoSrc} width={40} height={40} alt="" /> : null}
          <span>CARDANO TOOLS</span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 22, flexShrink: 1, minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 800, lineHeight: 1.04, letterSpacing: -3, color: "#ffffff" }}>{title}</div>
          {children}
        </div>
        {aside}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28 }}>
        <span style={{ color: OG.cyan }}>{link}</span>
        <span style={{ color: OG.muted }}>{footer ?? ""}</span>
      </div>
    </div>
  );
}

/** The sentence under a title. */
export function OgText({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", fontSize: 36, lineHeight: 1.35, color: OG.muted }}>{children}</div>;
}
