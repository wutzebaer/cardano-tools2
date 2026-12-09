import { ImageResponse } from "next/og";

export const alt = "A gift for you on Cardano: open the link to claim it to any wallet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Preview image of a shared gift link. The amount is not in it: it lies after the `#` of the link, which no server
 * ever sees, so the picture is the same for every gift.
 */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: 72,
          color: "#e6e8ee",
          background: "radial-gradient(circle at 80% 20%, rgba(167, 139, 250, 0.35), transparent 55%), radial-gradient(circle at 10% 100%, rgba(77, 124, 254, 0.32), transparent 55%), #0b0d11",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%", flexGrow: 1 }}>
          <div style={{ display: "flex", fontSize: 30, color: "#8b93a7", letterSpacing: 4 }}>CARDANO GIFT LINK</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <div
              style={{
                display: "flex",
                fontSize: 92,
                fontWeight: 700,
                lineHeight: 1.05,
                backgroundImage: "linear-gradient(90deg, #22d3ee, #6f95ff, #a78bfa)",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              A gift for you
            </div>
            <div style={{ display: "flex", fontSize: 40, lineHeight: 1.35, color: "#c9cdd8", maxWidth: 640 }}>Open the link and claim it to any Cardano wallet.</div>
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#8b93a7" }}>No account · no signature · cardano-tools.io</div>
        </div>
        <svg width="340" height="340" viewBox="0 0 24 24" fill="none" stroke="url(#g)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
          <defs>
            <linearGradient id="g" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#22d3ee" />
              <stop offset="0.5" stopColor="#6f95ff" />
              <stop offset="1" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          <path d="M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
        </svg>
      </div>
    ),
    size
  );
}
