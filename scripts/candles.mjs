// Flickering candle glows laid over the pink suite photo (public/img/room.webp, 1920x1080).
// Same size as the photo, shown with the same object-fit: cover, so every glow sits on its candle.
// Flame positions were measured on the photo (bright warm spots). Output: public/img/candles.svg
import { writeFileSync } from "node:fs";
const FLAMES = [
  [47, 380, 1], [301, 450, 1.2], [357, 475, 1.1], [408, 498, 1], [752, 522, 1.3], [714, 572, 1.1], [791, 572, 1.1],
  [1304, 475, 1.2], [1341, 524, 1], [1368, 493, 1.1], [1473, 522, 1.1], [1518, 571, 1], [1840, 360, 1.3], [1866, 380, 1.1],
  [1848, 630, 1.3], [1904, 712, 1.2],
];
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const glows = FLAMES.map(([x, y, s], i) => {
  const d1 = (1.3 + rnd() * 1.6).toFixed(2), d2 = (0.18 + rnd() * 0.22).toFixed(2), del = (-rnd() * 3).toFixed(2);
  return `<g class="c" style="transform-origin:${x}px ${y}px;animation-duration:${d1}s;animation-delay:${del}s">
    <circle cx="${x}" cy="${y + 10 * s}" r="${70 * s}" fill="url(#halo)"/>
    <g class="f" style="transform-origin:${x}px ${y + 8 * s}px;animation-duration:${d2}s;animation-delay:${del}s">
      <ellipse cx="${x}" cy="${y}" rx="${5 * s}" ry="${11 * s}" fill="url(#flame)"/>
    </g>
  </g>`;
}).join("\n");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
<defs>
  <radialGradient id="halo"><stop offset="0" stop-color="#ffd59a" stop-opacity="0.7"/><stop offset="0.25" stop-color="#ff9a5c" stop-opacity="0.28"/><stop offset="1" stop-color="#ff5a8a" stop-opacity="0"/></radialGradient>
  <radialGradient id="flame" cx="0.5" cy="0.65" r="0.6"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.5" stop-color="#ffe2a0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient>
  <style>
    .c { animation: glow ease-in-out infinite alternate; }
    @keyframes glow { 0% { opacity: 0.55; transform: scale(0.92); } 35% { opacity: 0.9; transform: scale(1.04); } 60% { opacity: 0.7; transform: scale(0.97); } 100% { opacity: 1; transform: scale(1.06); } }
    .f { animation: flick steps(3) infinite alternate; }
    @keyframes flick { 0% { transform: scale(1, 1) skewX(0deg); } 50% { transform: scale(0.9, 1.12) skewX(4deg); } 100% { transform: scale(1.05, 0.92) skewX(-3deg); } }
    @media (prefers-reduced-motion: reduce) { .c, .f { animation: none; } }
  </style>
</defs>
<g style="mix-blend-mode:screen">
${glows}
</g>
</svg>
`;
writeFileSync(new URL("../public/img/candles.svg", import.meta.url), svg);
console.log("public/img/candles.svg", svg.length, "bytes");
