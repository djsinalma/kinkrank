// Plays full Kink Rank games against a running server (wrangler dev) and checks the rules and the privacy.
// Usage: node scripts/simulate.mjs [baseUrl] [adminToken] [playerCounts, e.g. 2,3,5]
const BASE = process.argv[2] || "http://127.0.0.1:8787";
const ADMIN = process.argv[3] || "dev-admin";
const COUNTS = (process.argv[4] || "2,3,5").split(",").map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let restore = null;
const assert = async (c, m) => { if (!c) { console.error("FAIL:", m); if (restore) await restore(); process.exit(1); } else console.log("ok  ", m); };
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(25); } return false; };

const admin = (method, path, body) => fetch(`${BASE}/api/admin/${path}`, { method, headers: { authorization: `Bearer ${ADMIN}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }).then((r) => r.json());
const content = await admin("GET", "content");
const original = content.settings;
const cats = content.items.filter((i) => i.kind === "category" && i.active);
const stmts = content.items.filter((i) => i.kind === "statement" && i.active);
await assert(cats.length === 21 && stmts.length === 42, `seeded content: ${cats.length} categories, ${stmts.length} statements`);
const keys = new Set(cats.map((c) => c.data.key));
await assert(stmts.every((s) => Object.keys(s.data.w).every((k) => keys.has(k))), "every statement weight points to a real category");
await assert(cats.every((c) => stmts.filter((s) => (s.data.w[c.data.key] ?? 0) > 0).length >= 2), "every category has 2+ statements that score it");
await assert((await fetch(`${BASE}/api/admin/content`, { headers: { authorization: "Bearer nope" } })).status === 401, "admin API rejects wrong token");
const added = await admin("POST", "items", { kind: "statement", text: "Test statement.", data: { w: "dominant:2, vanilla: -1, junk:abc" } });
await assert(added.data.w.dominant === 2 && added.data.w.vanilla === -1 && !("junk" in added.data.w), `admin parses weights: ${JSON.stringify(added.data.w)}`);
await admin("DELETE", `items/${added.id}`);

// Same scoring as the server (src/room.ts profile()).
function profile(answers) {
  const got = {}, max = {};
  stmts.forEach((st, i) => {
    const v = answers[i] ?? 0;
    for (const [k, w] of Object.entries(st.data.w)) { max[k] = (max[k] ?? 0) + Math.abs(w); got[k] = (got[k] ?? 0) + Math.abs(w) * (Math.max(0, Math.sign(w) * v) / 3); }
  });
  return Object.fromEntries(cats.map((c) => [c.data.key, max[c.data.key] ? Math.round((100 * got[c.data.key]) / max[c.data.key]) : 0]));
}
// The admin returns items by kind + id, the game sends statements in id order: same order.
const all3 = profile(stmts.map(() => 3)), allNeg = profile(stmts.map(() => -3)), allZero = profile(stmts.map(() => 0));
await assert(all3.dominant >= 85 && all3.experimentalist > all3.vanilla && Object.values(allZero).every((x) => x === 0) && allNeg.vanilla > 0 && allNeg.brat === 0, `scoring: all-agree dominant ${all3.dominant}%, vanilla ${all3.vanilla}%; all-disagree vanilla ${allNeg.vanilla}%; neutral = 0%`);

restore = () => admin("PUT", "settings", original);
await admin("PUT", "settings", { ...original, timers: { testSeconds: 5, guessSeconds: 2, revealSeconds: 1 }, game: { ...original.game, rounds: 4 } });

function player(code, name) {
  const p = { name, state: null, errors: [], states: [], answers: [], ws: new WebSocket(`${BASE.replace("http", "ws")}/api/rooms/${code}/ws`) };
  p.ready = new Promise((res) => {
    p.ws.onopen = () => p.ws.send(JSON.stringify({ t: "join", name }));
    p.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "welcome") { p.pid = m.pid; res(); } if (m.t === "state") { p.state = m; p.states.push(m); } if (m.t === "error") p.errors.push(m.code); };
  });
  p.send = (m) => p.ws.send(JSON.stringify(m));
  return p;
}

async function takeTest(p, upto = stmts.length) {
  p.answers = stmts.map(() => null);
  for (let i = 0; i < upto; i++) { const v = pickOne([-3, -2, -1, 0, 1, 2, 3, 3, 2]); p.answers[i] = v; p.send({ t: "ans", i, v }); }
}

async function game(N, { lazy = false, late = false } = {}) {
  console.log(`\n===== ${N} players${lazy ? " (one never finishes the test: timer decides)" : ""}${late ? " (+1 joins mid-game)" : ""} =====`);
  const { code } = await fetch(`${BASE}/api/rooms`, { method: "POST" }).then((r) => r.json());
  const names = ["Kim", "Lou", "Max", "Rae", "Ida", "Jo"].slice(0, N);
  const players = names.map((n) => player(code, n));
  for (const p of players) { await p.ready; await sleep(30); }
  const tv = { states: [], ws: new WebSocket(`${BASE.replace("http", "ws")}/api/rooms/${code}/ws`) };
  tv.ws.onopen = () => tv.ws.send(JSON.stringify({ t: "present" }));
  tv.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "state") tv.states.push(m); };
  await sleep(300);
  const host = players.find((p) => p.pid === players[0].state.hostId);
  await assert(tv.states.at(-1)?.screen && tv.states.at(-1).players.length === N && host.state.screens === 1, "Presentation Mode screen joins as spectator, not as a player");
  host.send({ t: "start" });
  await assert(await until(() => players.every((p) => p.state.phase === "test" && p.state.test)), `test phase starts (${players.map((p) => p.state.phase + ":" + !!p.state.test + ":" + p.errors).join(" ")})`);
  await assert(players.every((p) => p.state.test.statements.length === 42) && !tv.states.at(-1).test, "everyone gets the 42 statements, the TV doesn't");

  const lazyP = lazy ? players.at(-1) : null;
  for (const p of players) await takeTest(p, p === lazyP ? 10 : stmts.length);
  if (!lazy) await assert(await until(() => host.state.phase === "guess", 4000), "test ends as soon as everyone is done");
  else await assert(await until(() => host.state.phase === "guess", 9000), "test timer runs out, the straggler plays with neutral answers");
  await assert(players.every((p) => p.states.every((s) => !s.profile || s.me === p.pid)), "a profile only ever goes to its owner");

  const by = Object.fromEntries(players.map((p) => [p.pid, p]));
  const expected = Object.fromEntries(players.map((p) => [p.pid, 0]));
  const score = Object.fromEntries(players.map((p) => [p.pid, 0]));
  const sp = host.state.sips;
  let rounds = 0, lateP = null, lastRound = 0;

  for (let guard = 0; guard < 4000 && host.state.phase !== "final"; guard++) {
    const s = host.state;
    if (s.phase === "guess" && s.roundNo !== lastRound) {
      lastRound = s.roundNo; rounds++;
      const r = s.round;
      const tvS = tv.states.at(-1);
      await assert(Object.keys(tvS.round?.pct ?? {}).length === 0 && players.every((p) => Object.keys(p.state.round.pct).every((k) => k === p.pid)), `round ${s.roundNo} (${r.key}): no percentages leak before the reveal (TV sees none, players only their own)`);
      if (late && rounds === 1) { lateP = player(code, "Zed"); await lateP.ready; await until(() => lateP.state?.test); await assert(!!lateP.state.test && !host.state.round.candidates.includes(lateP.pid), "late joiner gets the test and sits this round out"); }
      if (lateP && !lateP.answers.length) await takeTest(lateP);
      const voters = r.candidates.map((id) => by[id] ?? lateP).filter((p) => p && (!lazy || p !== lazyP || rounds % 2));
      const picks = {};
      voters.forEach((v) => (picks[v.pid] = pickOne(r.candidates)));
      if (voters.length > 1) { const v = voters[0]; v.send({ t: "vote", pid: picks[v.pid] }); await sleep(80); v.send({ t: "vote", pid: r.candidates[0] }); await sleep(80); await assert(v.errors.includes("voted"), "no take-backs on a guess"); }
      for (const v of voters.length > 1 ? voters.slice(1) : voters) v.send({ t: "vote", pid: picks[v.pid] });
      await until(() => host.state.phase !== "guess" || host.state.roundNo !== lastRound, 6000);
      const R = host.state.round;
      await assert(host.state.phase === "reveal" || host.state.phase === "final", "everyone guessed (or the timer ran out): reveal");
      // Check the percentages against our own scoring of the answers we sent.
      const everyone = [...players, ...(lateP ? [lateP] : [])];
      for (const id of R.candidates) {
        const p = everyone.find((x) => x.pid === id);
        await assert(R.pct[id] === profile(p.answers)[R.key], `${p.name}: ${R.pct[id]}% ${R.key} matches the test answers`);
      }
      const best = Math.max(...R.candidates.map((id) => R.pct[id]));
      await assert(JSON.stringify([...R.top].sort()) === JSON.stringify(R.candidates.filter((id) => R.pct[id] === best).sort()), `top = ${R.top.map((id) => everyone.find((x) => x.pid === id).name).join(" & ")} with ${best}%`);
      const anyRight = Object.values(picks).some((t) => R.top.includes(t));
      for (const [v, t] of Object.entries(picks)) { if (R.top.includes(t)) score[v] = (score[v] ?? 0) + 1; else expected[v] = (expected[v] ?? 0) + sp.wrong; }
      if (!anyRight && Object.keys(picks).length) for (const id of R.top) expected[id] = (expected[id] ?? 0) + sp.undercover;
      await assert(Object.entries(expected).every(([id, n]) => (host.state.players.find((x) => x.id === id)?.sins ?? n) === n), `sips: wrong guess ${sp.wrong}, undercover top ${sp.undercover} (${anyRight ? "someone guessed right" : "nobody guessed right"})`);
      await assert(Object.entries(score).every(([id, n]) => (host.state.players.find((x) => x.id === id)?.score ?? n) === n), "points for right guesses");
      if (late && lateP && rounds === 2) await assert(R.candidates.includes(lateP.pid), "late joiner is in from the next round after the test");
    }
    await sleep(25);
  }
  await until(() => host.state.phase === "final", 8000);
  await assert(host.state.phase === "final" && rounds === 4, `game over after ${rounds} rounds`);
  const finals = players.map((p) => p.state);
  await assert(finals.every((s) => s.profile?.length === 21 && s.profile[0].pct >= s.profile.at(-1).pct), "final: everyone gets their own full result, sorted");
  await assert(!tv.states.at(-1).profile && tv.states.at(-1).vibe?.length === 5, "final: the TV gets the room's vibe (averages), no one's profile");
  const used = new Set(host.state.history.map((x) => x.key));
  await assert(used.size === host.state.history.length, "no category twice in one game");

  // Rematch: tests are saved, so it goes straight to guessing.
  host.send({ t: "again" }); await until(() => host.state.phase === "lobby");
  host.send({ t: "start" });
  await assert(await until(() => host.state.phase === "guess", 3000), "rematch skips the test (answers saved)");
  host.send({ t: "skip" }); await sleep(200);
  for (const p of [...players, ...(lateP ? [lateP] : [])]) p.ws.close();
  tv.ws.close();
}

try {
  for (const n of COUNTS) await game(n);
  await game(3, { lazy: true, late: true });
  console.log("\nall good");
} finally {
  await restore?.();
}
