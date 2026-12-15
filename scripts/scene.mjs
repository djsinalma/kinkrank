// Home background: a red-light darkroom. Brick wall, velvet curtains, hanging chains, two red ceiling lamps
// and a flickering neon leaderboard on the wall (the test's results bars, the top row crowned).
// Original art, drawn as SVG. Output: public/img/home-scene.svg
import { writeFileSync } from "node:fs";
const W = 1600, H = 1000;
const r = (a, b) => a + Math.random() * (b - a);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Brick rows
let bricks = "";
for (let y = 0, row = 0; y < 760; y += 34, row++) {
  for (let x = row % 2 ? -60 : 0; x < W; x += 120) {
    const shade = 18 + Math.floor(rnd() * 14);
    bricks += `<rect x="${x + 2}" y="${y + 2}" width="116" height="30" rx="3" fill="rgb(${shade + 14},${shade - 6},${shade})"/>`;
  }
}

// Chain: a column of alternating links
function chain(x, y0, len, sway) {
  let s = `<g class="sway" style="transform-origin:${x}px ${y0}px;animation-duration:${sway}s">`;
  for (let i = 0; i < len; i++) {
    const y = y0 + i * 22;
    s += i % 2
      ? `<rect x="${x - 3}" y="${y}" width="6" height="26" rx="3" fill="none" stroke="#6d5a66" stroke-width="3"/>`
      : `<ellipse cx="${x}" cy="${y + 13}" rx="8" ry="14" fill="none" stroke="#8c7783" stroke-width="3.2"/>`;
  }
  s += `<path d="M${x - 16} ${y0 + len * 22 + 4} a16 16 0 1 0 32 0" fill="none" stroke="#8c7783" stroke-width="5"/>`;
  return s + "</g>";
}

// Neon leaderboard on the wall
const SX = 520, SY = 150, SW = 560, SH = 400;
const rows = [
  { w: 0.98, c: "#fc048c" }, { w: 0.86, c: "#fc048c" }, { w: 0.64, c: "#d0388f" }, { w: 0.39, c: "#a1537f" }, { w: 0.09, c: "#898989" },
];
let board = `<g class="flicker">
  <rect x="${SX}" y="${SY}" width="${SW}" height="${SH}" rx="26" fill="none" stroke="#fc048c" stroke-width="20" opacity="0.25" filter="url(#blur)"/>
  <rect x="${SX}" y="${SY}" width="${SW}" height="${SH}" rx="26" fill="rgba(20,4,12,0.55)" stroke="#ff69bc" stroke-width="5"/>
  <rect x="${SX + 12}" y="${SY + 12}" width="${SW - 24}" height="${SH - 24}" rx="18" fill="none" stroke="#fc048c" stroke-width="1.5" opacity="0.6"/>`;
rows.forEach((row, i) => {
  const y = SY + 62 + i * 68;
  const x0 = SX + 150, len = (SW - 210) * row.w;
  board += `
  <circle cx="${SX + 70}" cy="${y}" r="20" fill="none" stroke="${row.c}" stroke-width="4"/>
  <rect x="${SX + 106}" y="${y - 4}" width="22" height="8" rx="4" fill="${row.c}"/>
  <rect class="grow" style="animation-delay:${i * 0.18}s" x="${x0}" y="${y - 9}" width="${len}" height="18" rx="9" fill="${row.c}" filter="url(#neon)"/>`;
});
board += `
  <path d="M2 16 L1 4 L7 9 L12 1 L17 9 L23 4 L22 16Z" transform="translate(${SX + 52} ${SY + 6}) rotate(-12) scale(1.6)" fill="#ffd84a" stroke="#121212" stroke-width="1.4" stroke-linejoin="round"/>
</g>`;

// Curtains: deep velvet folds
function curtain(x0, flip) {
  let s = `<g transform="${flip ? `translate(${W} 0) scale(-1 1)` : ""}">`;
  s += `<path d="M0 0 H${x0} C${x0 - 40} 300 ${x0 + 30} 600 ${x0 - 50} ${H} H0Z" fill="url(#velvet)"/>`;
  for (let i = 0; i < 5; i++) {
    const fx = (x0 / 5) * i + 18;
    s += `<path d="M${fx} 0 C${fx - 20} 300 ${fx + 26} 620 ${fx - 14} ${H}" stroke="#2a020f" stroke-width="${10 + i * 2}" fill="none" opacity="0.7"/>`;
    s += `<path d="M${fx + 12} 0 C${fx - 8} 300 ${fx + 38} 620 ${fx - 2} ${H}" stroke="#a0124e" stroke-width="3" fill="none" opacity="0.35"/>`;
  }
  return s + "</g>";
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14060c"/><stop offset="1" stop-color="#22070f"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0610"/><stop offset="1" stop-color="#080305"/></linearGradient>
  <linearGradient id="velvet" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3c0216"/><stop offset="0.7" stop-color="#6e0a2c"/><stop offset="1" stop-color="#2a010e"/></linearGradient>
  <radialGradient id="lamp" cx="0.5" cy="0" r="1"><stop offset="0" stop-color="#ff2a4f" stop-opacity="0.5"/><stop offset="0.6" stop-color="#ff0a46" stop-opacity="0.08"/><stop offset="1" stop-color="#ff0a46" stop-opacity="0"/></radialGradient>
  <radialGradient id="pool" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fc048c" stop-opacity="0.35"/><stop offset="1" stop-color="#fc048c" stop-opacity="0"/></radialGradient>
  <filter id="blur"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="neon" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <style>
    .flicker { animation: flick 7s infinite steps(1); }
    @keyframes flick { 0%,100% { opacity: 1 } 61% { opacity: 1 } 62% { opacity: 0.35 } 63% { opacity: 1 } 64.5% { opacity: 0.5 } 65.5% { opacity: 1 } }
    .grow { transform-box: fill-box; transform-origin: left center; animation: grow 9s ease-in-out infinite; }
    @keyframes grow { 0%,8% { transform: scaleX(0) } 22%,86% { transform: scaleX(1) } 100% { transform: scaleX(0) } }
    .sway { animation: sway 5s ease-in-out infinite alternate; }
    @keyframes sway { from { transform: rotate(-2deg) } to { transform: rotate(2deg) } }
    .lampglow { animation: lamp 4s ease-in-out infinite alternate; }
    @keyframes lamp { from { opacity: 0.75 } to { opacity: 1 } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important } }
  </style>
</defs>
<rect width="${W}" height="${H}" fill="url(#wall)"/>
<g opacity="0.9">${bricks}</g>
<rect y="0" width="${W}" height="760" fill="url(#wall)" opacity="0.45"/>
<rect y="760" width="${W}" height="${H - 760}" fill="url(#floor)"/>
<rect y="756" width="${W}" height="6" fill="#3a0a1c"/>
<ellipse cx="800" cy="840" rx="520" ry="70" fill="url(#pool)"/>
<!-- ceiling lamps -->
<g class="lampglow">
  <path d="M330 0 L120 1000 H760 Z" fill="url(#lamp)"/>
  <path d="M1270 0 L840 1000 H1480 Z" fill="url(#lamp)"/>
</g>
<rect x="318" y="0" width="24" height="26" fill="#2b1520"/><ellipse cx="330" cy="30" rx="34" ry="12" fill="#ff2a4f"/>
<rect x="1258" y="0" width="24" height="26" fill="#2b1520"/><ellipse cx="1270" cy="30" rx="34" ry="12" fill="#ff2a4f"/>
${board}
<!-- bench -->
<rect x="560" y="660" width="480" height="40" rx="10" fill="#2a0a16" stroke="#4a1428" stroke-width="3"/>
<rect x="590" y="700" width="18" height="70" fill="#1a060e"/><rect x="992" y="700" width="18" height="70" fill="#1a060e"/>
<g>${chain(430, 0, 16, 5.5)}${chain(470, 0, 12, 6.3)}${chain(1130, 0, 14, 5.8)}${chain(1172, 0, 18, 6.8)}</g>
${curtain(250, false)}${curtain(250, true)}
<rect width="${W}" height="${H}" fill="url(#pool)" opacity="0.15"/>
</svg>`;
writeFileSync(new URL("../public/img/home-scene.svg", import.meta.url), svg);
console.log("public/img/home-scene.svg", svg.length, "bytes");
