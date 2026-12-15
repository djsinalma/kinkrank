// Kink Rank logo: elegant, erotic-novel style. Thin, widely tracked serif capitals (Cormorant Garamond Light)
// in brushed silver for "KINK", hairlines and a smaller hot pink "RANK" below.
// Text outlines come from scripts/logo/text-paths.json (python3 scripts/logo/text-paths.py).
import { readFileSync, writeFileSync } from "node:fs";
const T = JSON.parse(readFileSync(new URL("./logo/text-paths.json", import.meta.url)));
const W = 640, H = 250;
const kx = (W - T.kink.advance) / 2, ky = 132;
const rx = (W - T.rank.advance) / 2, ry = 212;
const gap = 26, lineY = ry - 13;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Kink Rank">
  <defs>
    <linearGradient id="kr-silver" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#d6d6d6"/><stop offset="0.55" stop-color="#9a9a9a"/><stop offset="1" stop-color="#e6e6e6"/>
    </linearGradient>
    <linearGradient id="kr-line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#898989" stop-opacity="0"/><stop offset="1" stop-color="#c9c9c9"/></linearGradient>
    <filter id="kr-soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="5" result="b"/><feColorMatrix in="b" type="matrix" values="0 0 0 0 0.99  0 0 0 0 0.02  0 0 0 0 0.55  0 0 0 0.55 0" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g transform="translate(${kx} ${ky})" filter="url(#kr-soft)">
    <path d="${T.kink.d}" fill="url(#kr-silver)"/>
  </g>
  <rect x="${rx - gap - 150}" y="${lineY}" width="150" height="1.2" fill="url(#kr-line)"/>
  <rect x="${rx + T.rank.advance + gap}" y="${lineY}" width="150" height="1.2" fill="url(#kr-line)" transform="rotate(180 ${rx + T.rank.advance + gap + 75} ${lineY + 0.6})"/>
  <g transform="translate(${rx} ${ry})"><path d="${T.rank.d}" fill="#fc048c"/></g>
</svg>
`;
writeFileSync(new URL("../public/img/kinkrank-logo.svg", import.meta.url), svg);
console.log("public/img/kinkrank-logo.svg", svg.length, "bytes");
