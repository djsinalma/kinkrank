// The living start photo of Kink Rank (kit/backdrop.js): the pink suite.
// Curtains sway where the pointer passes, candles lean in, a tap on a candle blows it out (it lights itself again),
// a tap on the window sets off fireworks over the city, anywhere else rose petals fall.
const CANDLES = [[1304, 475], [1341, 524], [1368, 493], [1473, 522], [1518, 571], [1840, 360], [1848, 630], [1866, 380], [1904, 712], [301, 450], [357, 475], [408, 498], [47, 380], [714, 572], [752, 522], [791, 572]];
const ROSE = ["#c8102e", "#e23a5e", "#8e0b22", "#ff6f9c"];

function petals(s, x, y, n) {
  const [px, py] = s.at(x, y);
  for (let i = 0; i < (s.calm ? 4 : n); i++) s.add({ x: px, y: py, vx: s.rnd(-34, 34), vy: s.rnd(-46, -4), g: 26, drag: 1.7, life: s.rnd(1.8, 3.2), size: s.rnd(1, 1.9), rot: s.rnd(0, 6), vr: s.rnd(-3, 3), c: s.pick(ROSE), w: s.rnd(0, 6),
    draw(g, p, f, u) { g.rotate(p.rot); g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.age * 3 + p.w))); g.globalAlpha = Math.min(1, f * 3); g.fillStyle = p.c; const r = p.size * u; g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.3, 0, -r * 0.8, -r, 0, -r * 0.6); g.bezierCurveTo(r * 0.8, -r, r * 1.3, 0, 0, r); g.fill(); } });
}
function wisp(s, l) { const [x, y] = s.at(l.x, l.y); for (let i = 0; i < 9; i++) s.add({ x, y, vx: s.rnd(-1.5, 1.5), vy: s.rnd(-9, -4), size: s.rnd(0.7, 1.5), life: s.rnd(0.9, 1.8), age: -i * 0.07, c: [92, 80, 92] }); }

export default {
  alive: "curtain", still: true,
  torch: { color: [255, 120, 165], size: 0.25, power: 0.95 },
  photos: { room: { eggs: [[0.845, 0.32, 0.055], [0.42, 0.37, 0.05]], /* the perfume bottles, on phones the back of the sofa */ lamps: CANDLES.map(([x, y]) => ({ x: x / 1920, y: y / 1080, r: 0.018, c: [255, 170, 95], kind: "candle" })) } },
  sounds: {
    meow: (t, k) => { k.blip("triangle", 620, t, 0.18, 0.12, 980); k.blip("triangle", 980, t + 0.17, 0.4, 0.12, 520); },
    purr: (t, k) => { for (let i = 0; i < 16; i++) k.noise(t + i * 0.055, 0.04, 0.12, 180, 120, 2); },
    blow: (t, k) => k.noise(t, 0.35, 0.3, 2400, 300, 0.8),
    firework: (t, k) => { k.blip("sine", 300, t, 0.3, 0.06, 1100); k.noise(t + 0.3, 0.5, 0.3, 3000, 300, 0.7); },
  },
  // Easter egg: rest the pointer on the perfume bottles. Cleo, the black cat from Glitter Gladiator, strolls over the dressing table.
  egg: {
    life: 11, sound: "meow",
    draw(s, k) {
      const { g } = s, u = s.unit * 0.95, [l, r] = s.span, wide = r > 0.9, y0 = wide ? 0.383 : 0.462, from = wide ? r + 0.06 : r + 0.05, seat = wide ? 0.885 : 0.52;
      const walk = k < 0.32 ? k / 0.32 : k > 0.76 ? (1 - k) / 0.24 : 1, x = from + (seat - from) * walk, sit = walk >= 1, dir = k > 0.76 ? 1 : -1, step = sit ? 0 : s.t * 9, [px, py] = s.at(x, y0);
      g.translate(px, py); g.scale(dir * -1, 1); g.fillStyle = g.strokeStyle = "#08050a"; g.lineCap = "round";
      const tail = Math.sin(s.t * 2.4) * 1.6, hx = sit ? u * 1.5 : u * 5, hy = sit ? -u * 9.6 : -u * 7.6;
      for (const rim of [true, false]) { // first a pink rim of light, then the black fur over it
        g.shadowColor = "rgba(252,4,140,.9)"; g.shadowBlur = rim ? u * 1.2 : 0; g.lineWidth = u * 1.1; g.beginPath();
        if (sit) { g.moveTo(-u * 2, -u * 0.8); g.bezierCurveTo(-u * 6, u * 0.2, -u * (6 + tail), -u * 3, -u * (5 + tail), -u * 5); g.stroke(); g.beginPath(); g.moveTo(-u * 3, 0); g.bezierCurveTo(-u * 4, -u * 5, -u * 1, -u * 8, u * 0.8, -u * 8.4); g.lineTo(u * 2.6, -u * 6); g.quadraticCurveTo(u * 2.2, -u * 2, u * 2.8, 0); g.fill(); }
        else { g.moveTo(-u * 4, -u * 5); g.bezierCurveTo(-u * 7, -u * 6, -u * 6, -u * (10 + tail), -u * (8 + tail * 0.4), -u * 11); g.stroke(); g.beginPath(); g.roundRect(-u * 4.6, -u * 6.6, u * 9.2, u * 3.6, u * 1.8); g.fill(); for (const [a, p] of [[-3.7, 0], [-2.7, 3.1], [2.7, 1.6], [3.7, 4.7]]) { g.beginPath(); g.moveTo(u * a, -u * 4); g.lineTo(u * (a + Math.sin(step + p) * 1.3), -u * (0.4 + Math.max(0, Math.cos(step + p)) * 0.8)); g.stroke(); } }
        g.save(); g.translate(hx, hy);
        g.beginPath(); g.ellipse(0, 0, u * 2.5, u * 2.1, 0, 0, 7); g.moveTo(-u * 2.3, -u * 0.8); g.lineTo(-u * 1.9, -u * 3.8); g.lineTo(-u * 0.3, -u * 1.8); g.moveTo(u * 2.3, -u * 0.8); g.lineTo(u * 1.9, -u * 3.8); g.lineTo(u * 0.3, -u * 1.8); g.fill(); g.restore();
      }
      // the eyes follow the pointer, glow and blink
      g.translate(hx, hy); const look = Math.max(-1, Math.min(1, (s.ptr.x - x) * 4)) * -dir * s.ptr.on;
      const lid = (s.t % 2.6) < 0.14 ? 0.12 : 1; for (const e of [-1, 1]) { const ex = u * (e * 0.95 + look * 0.35), ey = -u * 0.1; s.glow(ex, ey, u * 2, [182, 255, 61], 0.5 * lid); g.globalCompositeOperation = "source-over"; g.fillStyle = "#d8ff5a"; g.beginPath(); g.ellipse(ex, ey, u * 0.62, u * 0.62 * lid, 0, 0, 7); g.fill(); g.fillStyle = "#08050a"; g.beginPath(); g.ellipse(ex + look * u * 0.2, ey, u * 0.17, u * 0.52 * lid, 0, 0, 7); g.fill(); }
    },
  },
  click(s, x, y) {
    const l = s.lampAt(x, y, 2.4);
    if (l) { if (l.off <= 0) { l.off = 4; wisp(s, l); } else l.off = 0.01; return l.off > 1 ? "blow" : "select"; }
    if (s.alive(x, y) > 0.4) { // a gust through the curtain puts out the candles next to it
      s.pulse("stir", x, y, { r: 0.5, v: 1, life: 2.4 });
      for (const q of s.spec.lamps) { const d = s.dist(x, 0.45, q.x, q.y); if (d < 0.26) setTimeout(() => { q.off = 2.5 + d * 4; wisp(s, q); }, d * 1500); }
      return "whoosh";
    }
    if (x > 0.28 && x < 0.63 && y < 0.36) {
      const c = s.pick([[252, 4, 140], [255, 190, 110], [200, 120, 255]]);
      s.burst(x, y, 70, { speed: 46, up: 4, g: 16, life: 1.4, size: 0.7, colors: [c, c, [255, 255, 255]] }); s.pulse("light", x, y, { r: 0.35, v: 0.8, life: 0.9 }); return "firework";
    }
    petals(s, x, y, 18); return "whoosh";
  },
};
