/** The drawings in the pictures of the posts about the pool. Drawn as SVG: the font of these pictures has no emoji. */

/** The ADA sign, drawn: the font of these pictures has no glyph for it. An A with two bars, as tall as a capital. */
export function AdaSign({ size = 24, color = "#8b93a1", weight = 2.4 }: { size?: number; color?: string; weight?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 22 L12 3 L19 22" />
      <path d="M3 13 H21" />
      <path d="M3 17.5 H21" />
    </svg>
  );
}

/** An angry mob with torches and a pitchfork, for the pool that took one of our blocks. Drawn, the font has no emoji. */
export function AngryMob() {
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
      <path d="M9 48 C9 39 29 39 29 48 Z" fill="#0e7490" />
      <path d="M13 42 L6 27" stroke="#0e7490" strokeWidth="3.4" />
      <circle cx="19" cy="31" r="7.5" fill="#f2c9a0" />
      <path d="M13.5 26.5 L17.5 29 M24.5 26.5 L20.5 29" stroke="#3b2a1a" strokeWidth="1.8" />
      <circle cx="16.4" cy="31.2" r="1" fill="#3b2a1a" />
      <circle cx="21.6" cy="31.2" r="1" fill="#3b2a1a" />
      <path d="M16 35.8 Q19 33.2 22 35.8" stroke="#3b2a1a" strokeWidth="1.5" />
      <path d="M43 48 C43 39 63 39 63 48 Z" fill="#64748b" />
      <path d="M59 42 L66 27" stroke="#64748b" strokeWidth="3.4" />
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

/** The block forge, for the picture of a block the pool has made: a glowing block on the anvil, the hammer above it. One colour, as the drawings of the site. */
export function BlockForge({ width = 400 }: { width?: number }) {
  return (
    <svg width={width} height={width * 0.6} viewBox="0 0 300 180" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* the glow of the hot block */}
      <circle cx="150" cy="80" r="74" fill="rgba(34, 211, 238, 0.07)" />
      <circle cx="150" cy="80" r="48" fill="rgba(34, 211, 238, 0.1)" />
      {/* the anvil: horn to the left, a waist, a broad foot */}
      <path
        d="M26 112 L74 104 H234 V124 H196 C182 124 174 134 174 146 V152 H210 V170 H92 V152 H128 V146 C128 132 118 126 98 124 C68 122 44 120 26 112 Z"
        fill="rgba(34, 211, 238, 0.08)"
        stroke="#22d3ee"
        strokeWidth="3"
      />
      {/* the block, the part that matters, in white */}
      <path d="M150 44 L184 61 L150 78 L116 61 Z" fill="#ffffff" />
      <path d="M116 61 L150 78 L150 104 L116 87 Z" fill="#a5f3fc" />
      <path d="M184 61 L150 78 L150 104 L184 87 Z" fill="#22d3ee" />
      {/* the hammer, raised */}
      <path d="M212 44 L276 6" stroke="#22d3ee" strokeWidth="6" opacity="0.6" />
      <g transform="translate(208 46) rotate(-31)">
        <rect x="-14" y="-27" width="28" height="54" rx="5" fill="rgba(34, 211, 238, 0.14)" stroke="#22d3ee" strokeWidth="3" />
      </g>
      {/* sparks */}
      <path d="M108 46 L88 32 M98 70 L72 64 M124 32 L116 10 M190 86 L214 92 M150 30 L152 12" stroke="#22d3ee" strokeWidth="4" opacity="0.8" />
      <circle cx="66" cy="40" r="4" fill="#ffffff" />
      <circle cx="100" cy="14" r="3.5" fill="#22d3ee" />
      <circle cx="232" cy="84" r="3.5" fill="#ffffff" />
    </svg>
  );
}
