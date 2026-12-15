// Kink Rank logo: arcade/racing wordmark. "KINK" in hot pink chrome, "RANK" in white, and the
// results bars of the test (hot, warm, cold) running in from the left like speed stripes.
// Text outlines come from scripts/logo/text-paths.json (python3 scripts/logo/text-paths.py).
import { readFileSync, writeFileSync } from "node:fs";
const T = JSON.parse(readFileSync(new URL("./logo/text-paths.json", import.meta.url)));
const W = 640, H = 300;
const kx = 600 - T.kink.advance, ky = 150; // right-aligned at x=600
const rx = 600 - T.rank.advance, ry = 262;
const bars = [
  { y: 186, w: 150, c: "#fc048c" },
  { y: 210, w: 112, c: "#d0388f" },
  { y: 234, w: 72, c: "#898989" },
];
const barX = rx - 22; // bars end just before "RANK"
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Kink Rank">
  <defs>
    <linearGradient id="kr-chrome" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd2ea"/><stop offset="0.42" stop-color="#ff5cb4"/><stop offset="0.5" stop-color="#fc048c"/><stop offset="1" stop-color="#b0027a"/>
    </linearGradient>
    <linearGradient id="kr-white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d9d9"/></linearGradient>
    <filter id="kr-glow" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g transform="translate(30 0) skewX(-10)">
    <!-- speed stripes behind KINK -->
    <g stroke="#fc048c" stroke-linecap="round" opacity="0.85">
      <path d="M${kx - 150} ${ky - 78}h120" stroke-width="5"/>
      <path d="M${kx - 110} ${ky - 56}h86" stroke-width="4" opacity="0.7"/>
      <path d="M${kx - 80} ${ky - 34}h60" stroke-width="3" opacity="0.5"/>
    </g>
    <g transform="translate(${kx} ${ky})">
      <path d="${T.kink.d}" transform="translate(7 7)" fill="#121212"/>
      <path d="${T.kink.d}" transform="translate(4 4)" fill="#5c0034"/>
      <path d="${T.kink.d}" fill="url(#kr-chrome)" stroke="#121212" stroke-width="3" stroke-linejoin="round" filter="url(#kr-glow)"/>
      <path d="${T.kink.d}" fill="none" stroke="#ffe3f2" stroke-width="1.2" opacity="0.6"/>
    </g>
    <!-- the results bars -->
    <g>
      ${bars.map((b) => `<rect x="${barX - b.w}" y="${b.y}" width="${b.w}" height="14" rx="3" fill="#121212" transform="translate(3 3)"/><rect x="${barX - b.w}" y="${b.y}" width="${b.w}" height="14" rx="3" fill="${b.c}"/>`).join("\n      ")}
    </g>
    <g transform="translate(${rx} ${ry})">
      <path d="${T.rank.d}" transform="translate(6 6)" fill="#fc048c"/>
      <path d="${T.rank.d}" fill="url(#kr-white)" stroke="#121212" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
  </g>
</svg>
`;
writeFileSync(new URL("../public/img/kinkrank-logo.svg", import.meta.url), svg);
console.log("public/img/kinkrank-logo.svg", svg.length, "bytes");
