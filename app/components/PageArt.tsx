import { ReactNode } from "react";

export type PageArtName =
  | "mint"
  | "burn"
  | "timelock"
  | "gift"
  | "rewards"
  | "statement"
  | "tokens"
  | "browse"
  | "check"
  | "governance"
  | "close"
  | "tidy"
  | "retired"
  | "treasury"
  | "wrapped"
  | "tax"
  | "drops"
  | "verify"
  | "guides"
  | "koios"
  | "submit"
  | "mcp";

/** Four-pointed sparkle around a point. */
const sparkle = (x: number, y: number, size: number) =>
  `M${x} ${y - size}Q${x} ${y} ${x + size} ${y}Q${x} ${y} ${x} ${y + size}Q${x} ${y} ${x - size} ${y}Q${x} ${y} ${x} ${y - size}Z`;

/** A line drawing of what the tool does, in the 200 x 160 box at the right of the page header: one colour, and white for the part that matters most. */
const ART: Record<PageArtName, { drawing: (stroke: string, fill: string, accent: string) => ReactNode }> = {
  mint: {
    drawing: (stroke, fill, accent) => (
      <>
        <circle cx="196" cy="104" r="27" stroke={stroke} strokeWidth="2" opacity="0.45" />
        <circle cx="252" cy="84" r="40" fill={fill} opacity="0.12" />
        <circle cx="252" cy="84" r="40" stroke={stroke} strokeWidth="2.5" />
        <circle cx="252" cy="84" r="30" stroke={stroke} strokeWidth="1.5" opacity="0.5" />
        <path d="M239 100l13-34 13 34M243 88h18M240 80h24" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={sparkle(312, 38, 15)} fill={fill} />
        <path d={sparkle(166, 46, 9)} fill={fill} opacity="0.7" />
        <path d={sparkle(322, 124, 8)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  burn: {
    drawing: (stroke, fill, accent) => (
      <>
        <path
          d="M252 22c20 30 50 45 40 82-5 26-28 40-46 40-24 0-46-17-44-44 1-18 14-27 18-45 12 10 16 22 16 31 10-17 18-40 16-64Z"
          fill={fill}
          opacity="0.12"
        />
        <path
          d="M252 22c20 30 50 45 40 82-5 26-28 40-46 40-24 0-46-17-44-44 1-18 14-27 18-45 12 10 16 22 16 31 10-17 18-40 16-64Z"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M248 96c10 12 17 23 10 36-5 9-18 10-24 1-6-9 0-21 14-37Z" fill={accent} opacity="0.9" />
        <circle cx="176" cy="60" r="3" fill={fill} opacity="0.7" />
        <circle cx="318" cy="48" r="4" fill={fill} opacity="0.6" />
        <circle cx="190" cy="28" r="2" fill={fill} opacity="0.5" />
        <circle cx="326" cy="96" r="2.5" fill={fill} opacity="0.5" />
      </>
    ),
  },
  timelock: {
    drawing: (stroke, fill, accent) => (
      <>
        <circle cx="250" cy="84" r="66" stroke={stroke} strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" opacity="0.5" />
        <circle cx="250" cy="84" r="66" stroke={stroke} strokeWidth="3" strokeDasharray="150 415" strokeLinecap="round" transform="rotate(-90 250 84)" />
        <rect x="216" y="76" width="68" height="54" rx="11" fill={fill} opacity="0.14" />
        <rect x="216" y="76" width="68" height="54" rx="11" stroke={stroke} strokeWidth="2.5" />
        <path d="M231 76V60a19 19 0 0 1 38 0v16" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="250" cy="98" r="6" fill={accent} />
        <path d="M250 102v12" stroke={accent} strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  gift: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="212" y="80" width="76" height="56" rx="8" fill={fill} opacity="0.14" />
        <rect x="212" y="80" width="76" height="56" rx="8" stroke={stroke} strokeWidth="2.5" />
        <rect x="204" y="62" width="92" height="18" rx="6" fill={fill} opacity="0.22" />
        <rect x="204" y="62" width="92" height="18" rx="6" stroke={stroke} strokeWidth="2.5" />
        <path d="M250 62v74" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M250 62c-6-18-30-26-33-11-2 11 17 12 33 11ZM250 62c6-18 30-26 33-11 2 11-17 12-33 11Z" stroke={accent} strokeWidth="2.5" strokeLinejoin="round" />
        <path d={sparkle(318, 36, 13)} fill={fill} />
        <path d={sparkle(180, 48, 8)} fill={fill} opacity="0.7" />
        <path d={sparkle(326, 122, 7)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  rewards: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M250 82L186 38M250 82l72-40M250 82l80 34M250 82l-22 58M250 82l-74 38M250 82l46 56" stroke={stroke} strokeWidth="1.5" opacity="0.45" />
        <circle cx="250" cy="82" r="20" fill={fill} opacity="0.16" />
        <circle cx="250" cy="82" r="20" stroke={stroke} strokeWidth="2.5" />
        <path d="M243 91l7-19 7 19M245 85h10" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="186" cy="38" r="9" fill={fill} opacity="0.8" />
        <circle cx="322" cy="42" r="12" fill={fill} opacity="0.9" />
        <circle cx="330" cy="116" r="7" fill={fill} opacity="0.7" />
        <circle cx="228" cy="140" r="6" fill={fill} opacity="0.6" />
        <circle cx="176" cy="120" r="10" fill={fill} opacity="0.75" />
        <circle cx="296" cy="138" r="5" fill={fill} opacity="0.55" />
      </>
    ),
  },
  statement: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M176 134h160" stroke={stroke} strokeWidth="1.5" opacity="0.5" strokeLinecap="round" />
        <rect x="188" y="104" width="18" height="30" rx="4" fill={fill} opacity="0.35" />
        <rect x="216" y="88" width="18" height="46" rx="4" fill={fill} opacity="0.5" />
        <rect x="244" y="98" width="18" height="36" rx="4" fill={fill} opacity="0.45" />
        <rect x="272" y="70" width="18" height="64" rx="4" fill={fill} opacity="0.7" />
        <rect x="300" y="50" width="18" height="84" rx="4" fill={fill} opacity="0.9" />
        <path d="M197 84l28-18 28 10 28-30 28-18" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="197" cy="84" r="4" fill={fill} />
        <circle cx="225" cy="66" r="4" fill={fill} />
        <circle cx="253" cy="76" r="4" fill={fill} />
        <circle cx="281" cy="46" r="4" fill={fill} />
        <circle cx="309" cy="28" r="4" fill={fill} />
      </>
    ),
  },
  tokens: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="186" y="42" width="66" height="88" rx="11" stroke={stroke} strokeWidth="2" opacity="0.5" transform="rotate(-12 219 86)" />
        <rect x="258" y="42" width="66" height="88" rx="11" stroke={stroke} strokeWidth="2" opacity="0.5" transform="rotate(12 291 86)" />
        <rect x="220" y="32" width="70" height="96" rx="12" fill="#0f1114" />
        <rect x="220" y="32" width="70" height="96" rx="12" fill={fill} opacity="0.14" />
        <rect x="220" y="32" width="70" height="96" rx="12" stroke={stroke} strokeWidth="2.5" />
        <circle cx="255" cy="68" r="17" fill={fill} opacity="0.8" />
        <path d="M234 102h42M240 114h30" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  check: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M246 22l52 18v40c0 32-22 54-52 64-30-10-52-32-52-64V40l52-18Z" fill={fill} opacity="0.12" />
        <path d="M246 22l52 18v40c0 32-22 54-52 64-30-10-52-32-52-64V40l52-18Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M222 82l17 17 32-36" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="318" cy="118" r="15" stroke={stroke} strokeWidth="2.5" />
        <path d="M329 129l13 13" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <path d={sparkle(172, 44, 8)} fill={fill} opacity="0.7" />
        <path d={sparkle(332, 46, 10)} fill={fill} opacity="0.8" />
      </>
    ),
  },
  governance: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="204" y="66" width="92" height="76" rx="10" fill={fill} opacity="0.12" />
        <rect x="204" y="66" width="92" height="76" rx="10" stroke={stroke} strokeWidth="2.5" />
        <path d="M232 82h36" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <rect x="226" y="20" width="48" height="58" rx="6" fill="#0f1114" transform="rotate(8 250 49)" />
        <rect x="226" y="20" width="48" height="58" rx="6" stroke={stroke} strokeWidth="2.5" transform="rotate(8 250 49)" />
        <path d="M238 46l9 9 16-18" stroke={accent} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" transform="rotate(8 250 49)" />
        <path d={sparkle(326, 44, 10)} fill={fill} opacity="0.8" />
        <path d={sparkle(176, 108, 8)} fill={fill} opacity="0.65" />
        <path d={sparkle(322, 124, 6)} fill={fill} opacity="0.5" />
      </>
    ),
  },
  // the old wallet, emptied, and the new one everything moves to
  close: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="166" y="62" width="70" height="54" rx="10" stroke={stroke} strokeWidth="2" strokeDasharray="5 7" strokeLinecap="round" opacity="0.5" />
        <path d="M166 78h70" stroke={stroke} strokeWidth="2" strokeDasharray="5 7" strokeLinecap="round" opacity="0.5" />
        <rect x="264" y="62" width="70" height="54" rx="10" fill={fill} opacity="0.14" />
        <rect x="264" y="62" width="70" height="54" rx="10" stroke={stroke} strokeWidth="2.5" />
        <path d="M264 78h70" stroke={stroke} strokeWidth="2.5" />
        <circle cx="318" cy="98" r="5" fill={fill} />
        <path d="M204 48c20-26 70-26 92-2" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M296 46l-3-14M296 46l-14 1" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <path d={sparkle(250, 136, 8)} fill={fill} opacity="0.7" />
        <path d={sparkle(332, 34, 7)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  // scattered outputs on the left, the same as a neat stack on the right
  tidy: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="170" y="36" width="26" height="19" rx="4" stroke={stroke} strokeWidth="2" opacity="0.55" transform="rotate(-18 183 45)" />
        <rect x="200" y="62" width="23" height="17" rx="4" stroke={stroke} strokeWidth="2" opacity="0.55" transform="rotate(14 211 70)" />
        <rect x="166" y="86" width="27" height="19" rx="4" stroke={stroke} strokeWidth="2" opacity="0.55" transform="rotate(9 179 95)" />
        <rect x="196" y="114" width="23" height="17" rx="4" stroke={stroke} strokeWidth="2" opacity="0.55" transform="rotate(-12 207 122)" />
        <circle cx="214" cy="40" r="4" fill={fill} opacity="0.6" />
        <path d="M234 84h18M244 75l9 9-9 9" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="268" y="40" width="64" height="24" rx="7" fill={fill} opacity="0.8" />
        <rect x="268" y="72" width="64" height="24" rx="7" fill={fill} opacity="0.14" />
        <rect x="268" y="72" width="64" height="24" rx="7" stroke={stroke} strokeWidth="2.5" />
        <rect x="268" y="104" width="64" height="24" rx="7" fill={fill} opacity="0.14" />
        <rect x="268" y="104" width="64" height="24" rx="7" stroke={stroke} strokeWidth="2.5" />
      </>
    ),
  },
  // the treasury as a house on columns, with coins leaving it
  treasury: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M176 62l62-34 62 34z" fill={fill} opacity="0.12" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
        <path d="M190 74v44M222 74v44M254 74v44M286 74v44" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <path d="M176 130h124" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <circle cx="238" cy="47" r="5" fill={fill} opacity="0.7" />
        <circle cx="322" cy="118" r="9" fill={fill} opacity="0.15" stroke={stroke} strokeWidth="2.5" />
        <circle cx="342" cy="88" r="6" fill={fill} opacity="0.5" />
        <circle cx="352" cy="62" r="4" fill={fill} opacity="0.4" />
        <path d={sparkle(150, 48, 9)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  // switched off, and the delegators still standing around it
  retired: {
    drawing: (stroke, fill, accent) => (
      <>
        <circle cx="250" cy="95" r="44" fill={fill} opacity="0.1" />
        <path d="M226 58a44 44 0 1 0 48 0" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        <path d="M250 32v50" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle cx="180" cy="50" r="5" fill={fill} opacity="0.6" />
        <circle cx="170" cy="100" r="3.5" fill={fill} opacity="0.45" />
        <circle cx="326" cy="56" r="4" fill={fill} opacity="0.5" />
        <circle cx="332" cy="112" r="6" fill={fill} opacity="0.6" />
      </>
    ),
  },
  wrapped: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="210" y="76" width="80" height="62" rx="8" fill={fill} opacity="0.14" />
        <rect x="210" y="76" width="80" height="62" rx="8" stroke={stroke} strokeWidth="2.5" />
        <rect x="202" y="56" width="96" height="22" rx="7" fill="#0f1114" />
        <rect x="202" y="56" width="96" height="22" rx="7" stroke={stroke} strokeWidth="2.5" />
        <path d="M250 56v82" stroke={accent} strokeWidth="2.5" />
        <path d="M250 56c-8-24-36-24-31-7 3 10 20 9 31 7Z" fill={fill} opacity="0.8" />
        <path d="M250 56c8-24 36-24 31-7-3 10-20 9-31 7Z" fill={fill} opacity="0.8" />
        <path d={sparkle(322, 38, 12)} fill={fill} />
        <path d={sparkle(176, 50, 9)} fill={fill} opacity="0.7" />
        <path d={sparkle(328, 112, 7)} fill={fill} opacity="0.6" />
        <path d={sparkle(180, 124, 6)} fill={fill} opacity="0.5" />
      </>
    ),
  },
  // the report as a sheet of paper with the reward it adds up
  tax: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="204" y="24" width="78" height="114" rx="10" fill={fill} opacity="0.12" />
        <rect x="204" y="24" width="78" height="114" rx="10" stroke={stroke} strokeWidth="2.5" />
        <path d="M220 50h46M220 68h46M220 86h28" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="296" cy="112" r="25" fill="#0f1114" />
        <circle cx="296" cy="112" r="25" fill={fill} opacity="0.16" />
        <circle cx="296" cy="112" r="25" stroke={stroke} strokeWidth="2.5" />
        <path d="M287 123l9-23 9 23M290 115h12" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="176" cy="62" r="8" fill={fill} opacity="0.7" />
        <circle cx="172" cy="104" r="5" fill={fill} opacity="0.5" />
        <path d={sparkle(326, 42, 9)} fill={fill} opacity="0.8" />
      </>
    ),
  },
  drops: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M212 62h76l8 78h-92l8-78Z" fill={fill} opacity="0.12" />
        <path d="M212 62h76l8 78h-92l8-78Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M232 62V48a18 18 0 0 1 36 0v14" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        <path d={sparkle(250, 102, 16)} fill={accent} />
        <path d={sparkle(322, 44, 10)} fill={fill} opacity="0.8" />
        <path d={sparkle(176, 112, 8)} fill={fill} opacity="0.65" />
        <path d={sparkle(184, 40, 6)} fill={fill} opacity="0.5" />
      </>
    ),
  },
  verify: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M250 38L260 46L272 44L276 56L288 60L286 72L294 82L286 92L288 104L276 108L272 120L260 118L250 126L240 118L228 120L224 108L212 104L214 92L206 82L214 72L212 60L224 56L228 44L240 46Z" fill={fill} opacity="0.12" />
        <path d="M250 38L260 46L272 44L276 56L288 60L286 72L294 82L286 92L288 104L276 108L272 120L260 118L250 126L240 118L228 120L224 108L212 104L214 92L206 82L214 72L212 60L224 56L228 44L240 46Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="250" cy="82" r="25" stroke={stroke} strokeWidth="1.5" opacity="0.5" />
        <path d="M238 83l8 8 17-18" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d={sparkle(318, 36, 13)} fill={fill} />
        <path d={sparkle(176, 50, 8)} fill={fill} opacity="0.7" />
        <path d={sparkle(320, 124, 7)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  guides: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M250 48c-18-12-44-14-66-8v84c22-6 48-4 66 8Z" fill={fill} opacity="0.12" />
        <path d="M250 48c18-12 44-14 66-8v84c-22-6-48-4-66 8Z" fill={fill} opacity="0.12" />
        <path d="M250 48c-18-12-44-14-66-8v84c22-6 48-4 66 8Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M250 48c18-12 44-14 66-8v84c-22-6-48-4-66 8Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M200 64c12-2 24-1 36 4M200 82c12-2 24-1 36 4M200 100c12-2 24-1 36 4M264 68c12-5 24-6 36-4M264 86c12-5 24-6 36-4" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        <path d={sparkle(250, 24, 9)} fill={fill} opacity="0.8" />
        <path d={sparkle(330, 22, 6)} fill={fill} opacity="0.6" />
      </>
    ),
  },
  // a wall of freshly minted tokens, one of them picked
  browse: {
    drawing: (stroke, fill, accent) => (
      <>
        <rect x="178" y="22" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" opacity="0.55" />
        <rect x="232" y="22" width="44" height="52" rx="9" fill={fill} opacity="0.12" />
        <rect x="232" y="22" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" />
        <rect x="286" y="22" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" opacity="0.55" />
        <rect x="178" y="86" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" opacity="0.55" />
        <rect x="232" y="86" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" opacity="0.55" />
        <rect x="286" y="86" width="44" height="52" rx="9" stroke={stroke} strokeWidth="2.5" opacity="0.3" />
        <path d="M240 60l10-13 8 9 5-6 9 10Z" fill={accent} opacity="0.9" />
        <circle cx="263" cy="36" r="4" fill={accent} />
        <path d="M186 124h22M240 124h22M186 60h22M294 60h22" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
        <path d={sparkle(338, 14, 7)} fill={fill} opacity="0.8" />
      </>
    ),
  },
  koios: {
    drawing: (stroke, fill, accent) => (
      <>
        <circle cx="250" cy="84" r="58" fill={fill} opacity="0.08" />
        <path d="M216 52l-36 32 36 32M284 52l36 32-36 32" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M264 38l-28 92" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle cx="172" cy="36" r="4" fill={fill} opacity="0.6" />
        <circle cx="330" cy="134" r="5" fill={fill} opacity="0.6" />
        <path d={sparkle(326, 34, 8)} fill={fill} opacity="0.8" />
      </>
    ),
  },
  // a transaction on its way to the network
  submit: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M176 82l156-56-46 116-34-44-76-16Z" fill={fill} opacity="0.12" />
        <path d="M176 82l156-56-46 116-34-44-76-16Z" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M332 26l-80 72" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        <path d="M170 114h30M162 132h46" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
        <path d={sparkle(186, 40, 8)} fill={fill} opacity="0.7" />
      </>
    ),
  },
  mcp: {
    drawing: (stroke, fill, accent) => (
      <>
        <path d="M232 48V34M250 48V34M268 48V34M232 134v-14M250 134v-14M268 134v-14M214 66h-14M214 84h-14M214 102h-14M300 66h-14M300 84h-14M300 102h-14" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="214" y="48" width="72" height="72" rx="12" fill={fill} opacity="0.12" />
        <rect x="214" y="48" width="72" height="72" rx="12" stroke={stroke} strokeWidth="2.5" />
        <rect x="233" y="67" width="34" height="34" rx="7" fill={accent} opacity="0.9" />
        <path d={sparkle(328, 34, 10)} fill={fill} opacity="0.8" />
        <path d={sparkle(174, 130, 7)} fill={fill} opacity="0.6" />
      </>
    ),
  },
};

/** The drawing of a page, glowing at the right of its header. */
export default function PageArt({ name, className = "" }: { name: PageArtName; className?: string }) {
  return (
    <svg
      viewBox="150 0 200 160"
      fill="none"
      aria-hidden="true"
      className={className}
      preserveAspectRatio="xMaxYMid meet"
      style={{ filter: "drop-shadow(0 0 14px rgb(34 211 238 / 0.45))" }}
    >
      {ART[name].drawing("#22d3ee", "#22d3ee", "#ffffff")}
    </svg>
  );
}
