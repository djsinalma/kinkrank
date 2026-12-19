// Kink Rank client. Vanilla JS, no build step. All game logic lives on the server;
// this file only renders state and sends player actions.

// Must match src/build.ts. A different server build makes the page reload itself.
const BUILD = "2026-12-19.1";

import * as Fx from "/fx.js?v=2026-12-19.1";
import * as Stage from "/stage.js?v=2026-12-19.1";
// Sin Radio lives on sinlash (one playlist for all three games).
Fx.setRadio("https://sinlash.sinalma-official.workers.dev/audio/radio.json");

const $app = document.getElementById("app");
const $toast = document.getElementById("toast");
const params = new URLSearchParams(location.search);
// When embedded in the shop, the theme passes the page URL so invite links point to the shop.
const SHARE_BASE = params.get("share") || location.origin + location.pathname;

let ws = null;
let state = null;
let session = null; // { code, pid, token, name }
let clockOffset = 0;
let screenKey = "";
let retry = 0;
let retryTimer = null;
let wantSocket = false;
let ui = { confettiGame: null };

// ---- helpers ------------------------------------------------------------------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // only ever used with static strings
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const pad2 = (n) => String(n).padStart(2, "0");
const me = () => state?.players.find((p) => p.id === state.me);
const isHost = () => state && state.hostId === state.me;
const avatar = (p, size) => p.avatar
  ? h("img", { class: `avatar avatar--img${size ? " avatar--" + size : ""}`, src: avSrc(p.avatar), alt: "", "aria-hidden": "true" })
  : h("span", { class: `avatar c${p.color % 8}`, "aria-hidden": "true" }, (p.name || "?")[0].toUpperCase());

// Avatar art URL, versioned so phones never keep showing an old drawing.
function avSrc(id) { return `/img/avatars/${id}.webp?v=${BUILD}`; }
const CROWN_SVG = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16 L1 4 L7 9 L12 1 L17 9 L23 4 L22 16Z" fill="#ffd84a" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="11" r="1.8" fill="#fc048c"/></svg>';
function crownIcon(cls = "") { const el = h("span", { class: `crown ${cls}` }); el.innerHTML = CROWN_SVG; return el; }
// Devil horns for the Biggest Sinner, a halo for the Saint.
const HORNS_SVG = '<svg viewBox="0 0 32 18" aria-hidden="true"><path d="M3 17 C2 9 4 3 9 1 C8 6 9 10 13 14Z" fill="#fc048c" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/><path d="M29 17 C30 9 28 3 23 1 C24 6 23 10 19 14Z" fill="#fc048c" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const HALO_SVG = '<svg viewBox="0 0 32 14" aria-hidden="true"><ellipse cx="16" cy="7" rx="13" ry="4.5" fill="none" stroke="#121212" stroke-width="5"/><ellipse cx="16" cy="7" rx="13" ry="4.5" fill="none" stroke="#ffd84a" stroke-width="2.6"/></svg>';
function hornsIcon(cls = "") { const el = h("span", { class: `crown horns ${cls}` }); el.innerHTML = HORNS_SVG; return el; }
function haloIcon(cls = "") { const el = h("span", { class: `crown halo ${cls}` }); el.innerHTML = HALO_SVG; return el; }

// Character-select roster (art in /img/avatars, film renders, see scripts/avatars.mjs for ids).
const ROSTER = [
  {
    "id": "sin-alma",
    "name": "Sin Alma",
    "tag": "your idol's favorite dj. born to sin!",
    "crown": "king"
  },
  {
    "id": "fur-fifi",
    "name": "SixSeven",
    "tag": "Arrived Friday, leaves Tuesday",
    "crown": "queen"
  },
  {
    "id": "tracksuit-tobi",
    "name": "Parasexx",
    "tag": "Whistle at every drop",
    "crown": "king"
  },
  {
    "id": "kinky-karo",
    "name": "Kinky K",
    "tag": "Knows every darkroom by name, position and taste.",
    "crown": "queen"
  },
  {
    "id": "latex-lana",
    "name": "Latex Lana",
    "tag": "Dress code is a lifestyle",
    "crown": "queen"
  },
  {
    "id": "afterhours-andy",
    "name": "Afterhours Arti",
    "tag": "Still going, somehow",
    "crown": "king"
  },
  {
    "id": "wodka-willy",
    "name": "Wodka Willy",
    "tag": "Just one more round",
    "crown": "king"
  },
  {
    "id": "hinge-heidi",
    "name": "Hinge Heidi",
    "tag": "Swiping between sets",
    "crown": "queen"
  },
  {
    "id": "poly-pascal",
    "name": "Poly Pascal",
    "tag": "Brought his partner, her partner and their partner",
    "crown": "king"
  },
  {
    "id": "horny-hannah",
    "name": "Horny Hannah",
    "tag": "Already flirting with the bouncer",
    "crown": "queen"
  },
  {
    "id": "sidequest-simon",
    "name": "Sidequest Simon",
    "tag": "Went for a lighter, came back with a band",
    "crown": "king"
  },
  {
    "id": "promiscuous-phil",
    "name": "Promiscuous P",
    "tag": "Shirt off by the second drop",
    "crown": "king"
  },
  {
    "id": "acrobatic-anna",
    "name": "Acrobatic Anna",
    "tag": "Best moves, right behind the decks",
    "crown": "queen"
  },
  {
    "id": "rambling-rosalie",
    "name": "Rambling Rosalie",
    "tag": "Long story short... it's not short",
    "crown": "queen"
  },
  {
    "id": "ursa",
    "name": "Kuma",
    "tag": "Free hugs, all night long",
    "crown": "queen"
  },
  {
    "id": "vesper",
    "name": "Vesper",
    "tag": "Only comes out after dark",
    "crown": "queen"
  }
];


function toast(msg, ms = 2600) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($toast.hidden = true), ms);
}

function saveSession() { if (session) localStorage.setItem("krank:" + session.code, JSON.stringify(session)); localStorage.setItem("krank:name", session?.name || ""); }
function loadSession(code) { try { return JSON.parse(localStorage.getItem("krank:" + code) || "null"); } catch { return null; } }

function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); else toast("Reconnecting…"); }

// ---- connection ---------------------------------------------------------------
function connect() {
  wantSocket = true;
  clearTimeout(retryTimer);
  if (ws && ws.readyState <= 1) { ws.onclose = null; ws.close(); }
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/api/rooms/${session.code}/ws`);
  ws.onopen = () => {
    retry = 0;
    ws.send(JSON.stringify(session.present ? { t: "present" } : { t: "join", name: session.name, pid: session.pid, token: session.token }));
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.build && msg.build !== BUILD) {
      // Old page open in a tab: reload once to get the current game.
      const key = "krank:reloaded:" + msg.build;
      if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); location.reload(); return; }
    }
    if (msg.t === "welcome" && msg.screen) { /* Presentation Mode: nothing to remember */ }
    else if (msg.t === "welcome") { session.pid = msg.pid; session.token = msg.token; saveSession(); }
    else if (msg.t === "state") {
      clockOffset = msg.serverNow - Date.now();
      const prev = state;
      state = msg;
      if (state.screen) stageOnState(prev, state);
      render();
      fxOnState(prev, state);
    }
    else if (msg.t === "react") stageOnReact(msg);
    else if (msg.t === "error") {
      if (msg.code === "no_room" || msg.code === "full") { leave(); toast(msg.message, 4000); }
      else toast(msg.message);
    } else if (msg.t === "kicked") { leave(); toast("The host removed you from the room."); }
  };
  ws.onclose = (e) => {
    if (!wantSocket || e.code === 4404 || e.code === 4000 || e.code === 4410) return;
    retry++;
    retryTimer = setTimeout(connect, Math.min(8000, 500 * 2 ** retry));
  };
}

function leave() {
  wantSocket = false;
  ws?.close();
  if (session && !session.present) localStorage.removeItem("krank:" + session.code);
  session = null; state = null; screenKey = "";
  Fx.radio(false); Fx.setRole("phone");
  document.body.classList.remove("is-present", "is-present-lobby");
  history.replaceState(null, "", location.pathname + (params.get("share") ? "?share=" + encodeURIComponent(params.get("share")) : ""));
  renderHome();
}

async function joinRoom(code, name) {
  code = code.toUpperCase().replace(/[^A-Z]/g, "");
  if (code.length !== 4) return toast("Room codes have 4 letters.");
  const res = await fetch(`/api/rooms/${code}`).then((r) => r.json()).catch(() => null);
  if (!res?.exists) return toast("Room not found. Check the code.");
  const prev = loadSession(code);
  session = prev && prev.pid ? { ...prev, name: name || prev.name } : { code, name };
  saveSession();
  const u = new URL(location.href); u.searchParams.set("room", code); history.replaceState(null, "", u);
  connect();
}

async function createRoom(name) {
  const res = await fetch("/api/rooms", { method: "POST" }).then((r) => r.json()).catch(() => null);
  if (!res?.code) return toast("Couldn't open a room. Try again.");
  await joinRoom(res.code, name);
}

// ---- timer loop -----------------------------------------------------------------
function tick() {
  requestAnimationFrame(tick);
  if (!state?.phaseEndsAt) return;
  const left = Math.max(0, state.phaseEndsAt - (Date.now() + clockOffset));
  const total = tick.total || 1;
  document.querySelectorAll("[data-timer-bar]").forEach((b) => {
    b.style.transform = `scaleX(${Math.min(1, left / total)})`;
    b.classList.toggle("low", left < 10000);
  });
  document.querySelectorAll("[data-secs]").forEach((s) => {
    const n = Math.ceil(left / 1000);
    s.textContent = n;
    s.classList.toggle("low", n <= 10);
  });
  fxTick(Math.ceil(left / 1000));
  if (state.screen) Stage.tense(["guess"].includes(state.phase) && left > 0 && left <= 5500);
}
requestAnimationFrame(tick);

function confetti() {
  const box = h("div", { class: "confetti", "aria-hidden": "true" });
  const colors = ["#fc048c", "#00e0ff", "#ffffff", "#fc048c"];
  for (let i = 0; i < 70; i++) {
    const s = h("i");
    s.style.left = Math.random() * 100 + "vw";
    s.style.background = colors[i % colors.length];
    s.style.animationDuration = 2.2 + Math.random() * 2.5 + "s";
    s.style.animationDelay = Math.random() * 0.8 + "s";
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 6000);
}



// QR code with the invite link: friends scan it with their camera and land on the join screen.
function qrBox(url) {
  if (typeof qrcode !== "function") return null;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(), m = 2;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`;
  const box = h("figure", { class: "qr", role: "button", tabindex: "0", title: "Show big", onclick: () => qrFull(box.querySelector("svg").outerHTML) });
  box.innerHTML = `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR code to join room ${state.code}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#121212"/></svg>`;
  box.append(h("figcaption", { class: "label" }, "scan to join · no typing"));
  return box;
}
function qrFull(svg) {
  const el = h("div", { class: "qr-full", onclick: () => el.remove() },
    h("span", { class: "eyebrow" }, "scan to join"), h("div", { class: "qr-full__code", html: svg }),
    h("span", { class: "code-box__code" }, state.code), h("span", { class: "muted" }, "Tap anywhere to close"));
  document.body.append(el);
}


// ---- Presentation Mode ------------------------------------------------------------------
// A big screen (TV, beamer, laptop on HDMI) that watches a room without playing: room code + QR,
// the test progress, every category, the guesses and the reveal. Players keep using their phones.
const TV_SVG = '<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M7 19h10M12 15v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6 6h4M6 9.5h7" stroke="#fc048c" stroke-width="2" stroke-linecap="round"/></svg>';
function tvIcon(cls = "") { const el = h("span", { class: `tv ${cls}` }); el.innerHTML = TV_SVG; return el; }
const presentUrl = (code) => `${location.origin}/?present=${code}${params.get("share") ? "&share=" + encodeURIComponent(params.get("share")) : ""}`;
const joinUrl = () => `${SHARE_BASE}${SHARE_BASE.includes("?") ? "&" : "?"}room=${state.code}`;
const shortUrl = (u) => { try { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, ""); } catch { return u; } };
function qrSvg(text) {
  if (typeof qrcode !== "function") return "";
  const qr = qrcode(0, "M"); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges" role="img" aria-label="QR code to join"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#121212"/></svg>`;
}

// Chip in the phone lobby: open the room on a TV, and see whether a screen is connected.
function presentChip() {
  const on = (state.screens || 0) > 0;
  return h("div", { class: `present-chip ${on ? "is-on" : ""}` },
    tvIcon(),
    h("span", { class: "present-chip__txt" }, h("b", {}, "Presentation Mode"), h("span", { class: "muted" }, on ? " · screen connected" : " · show the game on a TV or beamer")),
    h("a", { class: "btn btn--ghost btn--small", href: presentUrl(state.code), target: "_blank", rel: "noopener" }, on ? "Open again" : "Open"));
}

function renderPresentSetup() {
  $app.replaceChildren();
  document.body.classList.add("is-home");
  const codeIn = h("input", { class: "input input--code", maxlength: 4, placeholder: "CODE", autocapitalize: "characters", autocomplete: "off", value: (params.get("room") || "").toUpperCase() });
  const go = async (code) => {
    code = String(code || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (code.length !== 4) return toast("Room codes have 4 letters.");
    const res = await fetch(`/api/rooms/${code}`).then((r) => r.json()).catch(() => null);
    if (!res?.exists) return toast("Room not found. Check the code.");
    startPresent(code);
  };
  const create = async () => {
    const res = await fetch("/api/rooms", { method: "POST" }).then((r) => r.json()).catch(() => null);
    if (!res?.code) return toast("Couldn't open a room. Try again.");
    startPresent(res.code);
  };
  $app.append(h("section", { class: "screen" },
    h("div", { class: "row", style: "justify-content:space-between" }, h("span", { class: "eyebrow" }, "presentation mode"), h("button", { class: "link", onclick: () => renderHome() }, "Back")),
    h("div", { class: "logo" }, h("h1", { class: "logo__mark" }, h("img", { src: LOGO(), alt: "Kink Rank", width: 640, height: 250 }))),
    h("div", { class: "card home-join" },
      h("div", { class: "row" }, tvIcon("tv--lg"), h("p", { style: "margin:0" }, "Put this screen on a TV or beamer. It doesn't play: it shows the room code, the test progress, every category and the big reveal while everyone plays on their phone. Nobody's answers ever show up here.")),
      h("button", { class: "btn", onclick: create }, "Open a new room on this screen"),
      h("div", { class: "divider pixel" }, "or show a room"),
      h("div", { class: "row" }, codeIn, h("button", { class: "btn btn--ghost", style: "width:auto;flex:none", onclick: () => go(codeIn.value) }, "Show")),
      h("p", { class: "muted", style: "font-size:13px;margin:0" }, "Tip: press F for fullscreen. The first player who joins becomes the host and starts the game."),
    ),
  ));
}

function startPresent(code) {
  session = { code, present: true };
  const u = new URL(location.href); u.searchParams.delete("room"); u.searchParams.set("present", code); history.replaceState(null, "", u);
  document.body.classList.add("is-present");
  Fx.setRole("screen");
  keepAwake();
  connect();
}

// Keep the TV from going to sleep while the game runs.
async function keepAwake() {
  try { keepAwake.lock = await navigator.wakeLock?.request("screen"); } catch { /* not supported */ }
}
document.addEventListener("visibilitychange", () => { if (session?.present && document.visibilityState === "visible") keepAwake(); });
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
document.addEventListener("keydown", (e) => { if (session?.present && (e.key === "f" || e.key === "F") && !e.target.closest?.("input,textarea")) toggleFullscreen(); });


// ---- Kink Rank screens ------------------------------------------------------------------
const byId = (id) => state.players.find((p) => p.id === id);
const nameOf = (id) => byId(id)?.name ?? "someone";
const sipLabel = (n) => `${n} sip${n === 1 ? "" : "s"}`;
const LOGO = () => `/img/kinkrank-logo.svg?v=${BUILD}`;
const cat = (key) => state.categories?.find((c) => c.key === key) ?? { key, name: key, blurb: "" };
const round = () => state.round;
const tier = (pct) => (pct >= 70 ? "hot" : pct >= 40 ? "warm" : pct >= 15 ? "mild" : "cold");

// The 7-step answer scale, from "absolutely not" to "absolutely".
const SCALE = [-3, -2, -1, 0, 1, 2, 3];
const SCALE_WORDS = { "-3": "absolutely not", "-2": "no", "-1": "rather not", 0: "neutral", 1: "rather yes", 2: "yes", 3: "absolutely" };

function hud(title = null) {
  const meP = me();
  return h("div", { class: "hud-wrap" },
    h("div", { class: "hud" },
      h("div", { class: "row hud__left" }, h("img", { class: "hud__logo", src: LOGO(), alt: "Kink Rank" }),
        title ? h("span", { class: "pixel muted hud__title" }, title) : null),
      h("div", { class: "row" },
        isHost() && state.phase !== "lobby" && state.phase !== "final" ? h("button", { class: "btn btn--ghost btn--small", onclick: () => send({ t: "skip" }), title: "Host: skip to the next step" }, "skip >") : null,
        state.phaseEndsAt && state.phase !== "test" ? h("span", { class: "secs", "data-secs": "" }, "") : null,
        h("span", { class: "score-chip" }, `${meP?.score ?? 0} ✓ · ${sipLabel(meP?.sins ?? 0)}`),
      ),
    ),
    state.phaseEndsAt ? h("div", { class: "timer" }, h("div", { class: "timer__bar", "data-timer-bar": "" })) : null,
  );
}

// One result row, like the classic test's summary: percent, bar, category (or player).
function bar(pct, label, { lead = null, mark = null, sub = null, delay = 0, me: isMe = false, top = false } = {}) {
  const row = h("li", { class: `kbar kbar--${tier(pct)} ${isMe ? "is-me" : ""} ${top ? "is-top" : ""}`, style: `--d:${delay}s;--w:${pct}%` },
    h("span", { class: "kbar__pct" }, `${pct}%`),
    lead,
    h("span", { class: "kbar__label" }, label, mark, sub ? h("span", { class: "kbar__sub" }, sub) : null),
    h("span", { class: "kbar__track" }, h("span", { class: "kbar__fill" })));
  return row;
}

function profileList(list, { compact = false } = {}) {
  return h("ol", { class: `kbars ${compact ? "kbars--compact" : ""}` }, list.map((x, i) => bar(x.pct, x.name, { delay: Math.min(i, 20) * 0.04 })));
}

function renderHome() {
  $app.replaceChildren();
  setBg(null);
  document.body.classList.add("is-home");
  const name = localStorage.getItem("krank:name") || "";
  const presetCode = (params.get("room") || "").toUpperCase();
  const nameIn = h("input", { class: "input", id: "name", maxlength: 16, placeholder: "Your name", autocomplete: "nickname", value: name, enterkeyhint: "next" });
  const codeIn = h("input", { class: "input input--code", id: "code", maxlength: 4, placeholder: "CODE", autocapitalize: "characters", autocomplete: "off", value: presetCode, inputmode: "text" });
  const getName = () => {
    const n = nameIn.value.trim();
    if (!n) { toast("Pick a name first."); nameIn.focus(); return null; }
    return n;
  };
  $app.append(h("section", { class: "screen" },
    h("div", { class: "logo" },
      h("h1", { class: "logo__mark" }, h("img", { src: LOGO(), alt: "Kink Rank", width: 640, height: 250 })),
      h("p", { class: "logo__tag" }, "Take the test. ", h("b", {}, "Guess the kinkiest.")),
      h("p", { class: "age" }, h("span", { class: "age__badge" }, "18+"), "Adult content. Results get revealed to the room, so play with people you trust."),
    ),
    h("div", { class: "card home-join" },
      h("label", { class: "label", for: "name" }, "Your name"),
      nameIn,
      presetCode
        ? h("button", { class: "btn", onclick: () => { const n = getName(); if (n) joinRoom(codeIn.value, n); } }, `Join room ${presetCode}`)
        : h("button", { class: "btn", onclick: () => { const n = getName(); if (n) createRoom(n); } }, "Start a room"),
      h("div", { class: "divider pixel" }, presetCode ? "or other code" : "or join one"),
      h("div", { class: "row" },
        codeIn,
        h("button", { class: "btn btn--ghost", style: "width:auto;flex:none", onclick: () => { const n = getName(); if (n) joinRoom(codeIn.value, n); } }, "Join"),
      ),
    ),
    h("details", { class: "card" },
      h("summary", { class: "row", style: "justify-content:space-between" }, h("span", { class: "eyebrow" }, "How to play"), h("span", { class: "pixel muted" }, "+")),
      h("ol", { class: "steps", style: "margin-top:10px" },
        h("li", {}, h("span", { class: "pixel" }, "01"), h("span", {}, "Everyone takes the kink test on their own phone: short statements, tap how much you agree. Takes about 3 minutes.")),
        h("li", {}, h("span", { class: "pixel" }, "02"), h("span", {}, "Each round draws a category, like Dominant, Brat or Voyeur. Guess who in the room scored highest.")),
        h("li", {}, h("span", { class: "pixel" }, "03"), h("span", {}, "The reveal shows everyone's percentage for that category. Right guess: a point. Wrong guess: drink. Nobody saw it coming? The winner drinks.")),
        h("li", {}, h("span", { class: "pixel" }, "04"), h("span", {}, "At the end, your phone shows your full result. Only you see it."))),
    ),
    h("button", { class: "card present-entry", onclick: () => renderPresentSetup() },
      tvIcon("tv--lg"),
      h("span", {}, h("span", { class: "eyebrow" }, "Presentation Mode"), h("span", { class: "present-entry__txt" }, "Cast the game to a TV or beamer. This screen shows the categories and the reveals, everyone plays on their phone.")),
      h("span", { class: "pixel muted" }, ">")),
    h("p", { class: "foot" }, h("a", { href: "https://sinalma.berlin", target: "_blank", rel: "noopener" }, "a sin alma game · sin in paradise")),
  ));
}

function renderLobby() {
  const host = isHost();
  const players = state.players;
  const enough = players.filter((p) => p.connected).length >= 2;
  const shareUrl = joinUrl();
  const share = async () => {
    const data = { title: "Kink Rank", text: `Join my Kink Rank room ${state.code}. Take the test, guess the kinkiest.`, url: shareUrl };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(shareUrl); toast("Invite link copied."); }
    } catch { /* cancelled */ }
  };
  const mine = me();
  const pick = ROSTER.find((a) => a.id === mine?.avatar) || ROSTER[0];
  return h("section", { class: "screen" },
    h("div", { class: "row", style: "justify-content:space-between" },
      h("span", { class: "eyebrow" }, state.gameNo ? "back in the lobby" : "lobby"),
      h("button", { class: "link", onclick: () => leave() }, "Leave"),
    ),
    h("div", { class: "code-box" },
      h("span", { class: "label" }, "Room code"),
      h("span", { class: "code-box__code" }, state.code),
      qrBox(shareUrl),
      h("button", { class: "btn btn--ghost btn--small", onclick: share }, "Invite friends"),
    ),
    presentChip(),
    h("div", { class: "card select" },
      h("span", { class: "eyebrow" }, "Choose your sinner"),
      h("div", { class: "select__hero" },
        h("img", { class: "select__big", src: avSrc(pick.id), alt: pick.name }),
        h("div", {}, h("p", { class: "select__name" }, pick.name), h("p", { class: "muted" }, pick.tag), h("p", { class: "pixel select__you" }, `player · ${mine?.name ?? ""}`))),
      h("div", { class: "select__grid" }, ROSTER.map((a) => {
        const others = players.filter((p) => p.avatar === a.id && p.id !== state.me);
        return h("button", { class: `select__opt ${a.id === pick.id ? "is-on" : ""}`, "aria-label": a.name, "aria-pressed": String(a.id === pick.id), onclick: () => send({ t: "avatar", id: a.id }) },
          h("img", { src: avSrc(a.id), alt: "" }),
          others.length ? h("span", { class: "select__taken" }, others.map((o) => o.name[0].toUpperCase()).join("")) : null);
      })),
    ),
    h("div", { class: "card" },
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", { class: "label" }, `Players · ${players.length}/12`),
        h("span", { class: "label" }, enough ? "ready" : "need 2+")),
      h("ul", { class: "players" }, players.map((p) =>
        h("li", { class: `player ${p.connected ? "" : "off"}` },
          avatar(p),
          h("span", { class: "player__name" }, p.name),
          p.tested ? h("span", { class: "player__tag" }, "tested") : null,
          p.id === state.hostId ? h("span", { class: "player__tag" }, "host") : p.id === state.me ? h("span", { class: "player__tag" }, "you") : null,
          host && p.id !== state.me ? h("button", { class: "player__x", "aria-label": `Remove ${p.name}`, onclick: () => send({ t: "kick", pid: p.id }) }, "×") : null,
        ))),
    ),
    mine?.tested ? h("div", { class: "card row", style: "justify-content:space-between" },
      h("p", { class: "muted", style: "margin:0;font-size:14px" }, "Your test from the last game is saved, so you skip it next time."),
      h("button", { class: "btn btn--ghost btn--small", style: "width:auto;flex:none", onclick: () => send({ t: "retake" }) }, "Retake")) : null,
    h("div", { class: "card" },
      h("span", { class: "label" }, "The run"),
      h("ol", { class: "steps" },
        h("li", {}, h("span", { class: "pixel" }, "01"), h("span", {}, `Everyone takes the test on their phone. ${state.total || 42} quick statements, be honest.`)),
        h("li", {}, h("span", { class: "pixel" }, "02"), h("span", {}, "A category gets drawn. Guess who in the room scored highest.")),
        h("li", {}, h("span", { class: "pixel" }, "03"), h("span", {}, "The reveal shows everyone's percentage. Wrong guess: drink. Nobody guessed the winner: the winner drinks."))),
      h("p", { class: "muted", style: "font-size:13px" }, "Your answers never leave your phone's view, only the percentages of the drawn categories get revealed. What's said in the game stays in the game. Not drinking? Water counts."),
    ),
    h("div", { class: "sticky-cta" },
      host
        ? h("button", { class: "btn", disabled: !enough, onclick: () => send({ t: "start" }) }, enough ? "Start the test" : "Waiting for players")
        : h("p", { class: "pixel center muted", style: "text-align:center" }, "Waiting for the host to start…"),
    ),
  );
}

// ---- the test --------------------------------------------------------------------------
// One statement at a time, tap an answer and the next one slides in. Answers go to the server one by one,
// so a reload picks up where you left off.
function firstOpen(answers, n) {
  for (let i = 0; i < n; i++) if (answers[i] == null) return i;
  return n;
}

function renderTest() {
  const t = state.test;
  const n = t.statements.length;
  if (!ui.test || ui.test.sig !== state.gameNo + ":" + n) ui.test = { sig: state.gameNo + ":" + n, answers: [...t.answers], i: firstOpen(t.answers, n) };
  const T = ui.test;
  for (let k = 0; k < n; k++) if (T.answers[k] == null && t.answers[k] != null) T.answers[k] = t.answers[k];
  const late = state.phase !== "test";
  const answer = (j, v) => {
    T.answers[j] = v;
    send({ t: "ans", i: j, v });
    Fx.fx(v > 0 ? "select" : "tap");
    if (T.answers.every((x) => x != null)) { T.i = n; return; } // the server marks me done, the next state moves on
    T.i = j + 1 < n ? j + 1 : firstOpen(T.answers, n);
    swap();
  };
  const back = (j) => { if (j > 0) { T.i = j - 1; swap(); } };
  const swap = () => { const el = testCard(); $app.querySelector(".ktest")?.replaceWith(el); };
  function testCard() {
    const j = Math.min(T.i, n - 1);
    const cur = T.answers[j];
    const done = T.answers.filter((x) => x != null).length;
    return h("div", { class: "ktest" },
      h("div", { class: "ktest__progress" },
        h("span", { class: "pixel" }, `${pad2(j + 1)} / ${n}`),
        h("span", { class: "ktest__track" }, h("span", { style: `width:${Math.round((done / n) * 100)}%` })),
        h("span", { class: "pixel muted" }, `${Math.round((done / n) * 100)}%`)),
      h("div", { class: "ktest__card", key: j }, h("p", { class: "ktest__q" }, t.statements[j])),
      h("div", { class: "ktest__ends" }, h("span", {}, "absolutely not"), h("span", {}, "neutral"), h("span", {}, "absolutely")),
      h("div", { class: "kscale", role: "radiogroup", "aria-label": "How much do you agree?" }, SCALE.map((v) =>
        h("button", { class: `kscale__b kscale__b--${v + 3} ${cur === v ? "is-on" : ""}`, role: "radio", "aria-checked": String(cur === v), "aria-label": SCALE_WORDS[v], onclick: () => answer(j, v) }, h("i")))),
      h("div", { class: "row", style: "justify-content:space-between" },
        h("button", { class: "link", disabled: j === 0, onclick: () => back(j) }, "‹ back"),
        h("span", { class: "muted", style: "font-size:13px" }, "Be honest. Only percentages get revealed.")));
  }
  if (T.i >= n) return renderTested();
  return h("section", { class: "screen" }, hud(late ? "late test" : "the test"),
    late ? h("div", { class: "card card--pink" }, h("span", { class: "eyebrow" }, "you're late"), h("p", { style: "margin:6px 0 0" }, "The others are already guessing. Finish the test and you're in from the next round.")) : null,
    testCard());
}

// Done with the test, waiting for the others: their progress, and a peek at my own result.
function renderTested() {
  const others = state.players.filter((p) => p.connected);
  return h("section", { class: "screen" }, hud("the test"),
    h("div", { class: "card card--pink center" },
      h("span", { class: "eyebrow" }, "test done"),
      h("h2", { class: "h2", style: "margin-top:6px" }, "Now we wait."),
      h("p", { class: "muted", style: "margin-top:6px" }, "When everyone is done, the first category gets drawn.")),
    h("div", { class: "card", "data-dyn": "progress" }, progressList(others)),
    state.profile ? h("details", { class: "card" },
      h("summary", { class: "row", style: "justify-content:space-between" }, h("span", { class: "eyebrow" }, "peek at your result"), h("span", { class: "pixel muted" }, "+")),
      h("p", { class: "muted", style: "font-size:13px;margin:8px 0" }, "Only you see this. Careful who's looking over your shoulder."),
      profileList(state.profile, { compact: true })) : null,
  );
}

function progressList(list) {
  const n = state.total || 1;
  return h("ul", { class: "kprog" }, list.map((p) => h("li", { class: p.done ? "is-done" : "" },
    avatar(p), h("span", { class: "kprog__name" }, p.name),
    h("span", { class: "kprog__track" }, h("span", { style: `width:${p.done ? 100 : Math.round((p.progress / n) * 100)}%` })),
    h("span", { class: "pixel kprog__n" }, p.done ? "done" : `${p.progress}/${n}`))));
}

// ---- guessing ----------------------------------------------------------------------------
function catCard(key, { big = false } = {}) {
  const c = cat(key);
  return h("div", { class: `kcat ${big ? "kcat--big" : ""}` },
    h("span", { class: "eyebrow" }, `round ${state.roundNo} of ${state.rounds}`),
    h("h2", { class: "kcat__name" }, c.name),
    c.blurb ? h("p", { class: "kcat__blurb" }, c.blurb) : null);
}

function renderGuess() {
  if (state.test) return renderTest();
  const r = round();
  const mine = r.votes?.[state.me];
  const inRound = r.candidates.includes(state.me);
  const waiting = r.candidates.filter((id) => byId(id)?.connected && !r.voted.includes(id)).length;
  const myPct = r.pct?.[state.me];
  return h("section", { class: "screen" }, hud(),
    catCard(r.key),
    !inRound ? h("p", { class: "muted center" }, "You join the guessing from the next round.") :
      h("div", { class: "card" },
        h("p", { class: "kq" }, "Who in this room scored the ", h("b", {}, "highest"), "?"),
        myPct != null ? h("p", { class: "muted", style: "font-size:13px;margin-top:4px" }, `Psst: you scored ${myPct}%. Voting for yourself is allowed.`) : null),
    inRound ? h("div", { class: "buddygrid" }, r.candidates.map(byId).filter(Boolean).map((p) =>
      h("button", { class: `buddy ${mine === p.id ? "is-on" : ""} ${mine && mine !== p.id ? "is-dim" : ""}`, disabled: !!mine, onclick: () => { Fx.fx("lock"); send({ t: "vote", pid: p.id }); } },
        h("img", { src: avSrc(p.avatar), alt: "" }), h("span", {}, p.id === state.me ? `${p.name} (me)` : p.name)))) : null,
    mine ? h("p", { class: "pixel muted", style: "text-align:center", "data-dyn": "waiting" }, waiting ? `locked in · waiting for ${waiting}` : "locked in") : null,
  );
}

// ---- reveal ------------------------------------------------------------------------------
function rankRows(r, { tv = false } = {}) {
  const ids = [...r.candidates].filter(byId).sort((a, b) => (r.pct[b] ?? 0) - (r.pct[a] ?? 0));
  const votersFor = (id) => Object.entries(r.votes || {}).filter(([, t]) => t === id).map(([v]) => byId(v)).filter(Boolean);
  return h("ol", { class: `kbars kbars--rank ${tv ? "kbars--tv" : ""}` }, ids.map((id, i) => {
    const p = byId(id);
    const top = r.top.includes(id);
    const voters = votersFor(id);
    return bar(r.pct[id] ?? 0, p.name, {
      lead: h("span", { class: "kbar__av av-wrap" }, h("img", { src: avSrc(p.avatar), alt: "" }), top ? crownIcon("crown--on") : null),
      sub: voters.length ? h("span", { class: "kbar__votes" }, voters.map((v) => h("img", { src: avSrc(v.avatar), alt: v.name, title: `${v.name} guessed ${p.name}` }))) : null,
      delay: (ids.length - i) * (tv ? 0.35 : 0.2), me: id === state.me, top,
    });
  }));
}

function revealHead(r) {
  const tops = r.top.map(byId).filter(Boolean);
  const c = cat(r.key);
  const right = Object.values(r.votes || {}).filter((t) => r.top.includes(t)).length;
  return {
    title: tops.length > 1 ? `${tops.map((x) => x.name).join(" & ")} share the top` : `${tops[0]?.name ?? "Nobody"} is the most ${c.name}`,
    sub: right ? `${right} of ${Object.keys(r.votes || {}).length} guessed right.` : "Nobody saw that coming. Undercover sinner drinks!",
  };
}

function renderReveal() {
  const r = round();
  const head = revealHead(r);
  const myVote = r.votes?.[state.me];
  const mySips = r.sips?.[state.me] ?? 0;
  const verdict = !r.candidates.includes(state.me) ? null
    : !myVote ? h("div", { class: "card verdict" }, h("b", {}, "No guess, no point."), mySips ? ` Drink ${sipLabel(mySips)}.` : "")
    : r.top.includes(myVote) ? h("div", { class: "card verdict verdict--good" }, h("b", {}, "Right! +1 point."), mySips ? ` But drink ${sipLabel(mySips)}: ${r.why[state.me]}.` : "")
    : h("div", { class: "card verdict verdict--bad" }, h("b", {}, `Wrong. Drink ${sipLabel(mySips)}.`), r.why[state.me]?.includes("nobody") ? " And nobody saw you coming, so that's on you too." : "");
  if (state.test) return renderTest();
  return h("section", { class: "screen" }, hud(),
    catCard(r.key),
    h("div", { class: "card kreveal" },
      h("h2", { class: "h2 kreveal__title" }, head.title),
      h("p", { class: "muted" }, head.sub),
      rankRows(r)),
    verdict,
    scoreBoard(),
  );
}

function scoreBoard({ tv = false } = {}) {
  const sorted = [...state.players].filter((p) => p.connected || p.score || p.sins).sort((a, b) => b.score - a.score || a.sins - b.sins);
  const top = Math.max(1, ...sorted.map((p) => p.sins));
  return h("div", { class: `card meter ${tv ? "pmeter" : ""}` },
    h("div", { class: "row", style: "justify-content:space-between" }, h("span", { class: tv ? "pres__h" : "label" }, "scoreboard"), h("span", { class: "label muted" }, "✓ right · 🍸 sips")),
    h("ol", { class: "meter__list" }, sorted.map((x) => h("li", { class: x.id === state.me ? "me" : "" },
      h("img", { class: "avatar avatar--img", src: avSrc(x.avatar), alt: "" }), h("span", { class: "meter__name" }, x.name),
      h("span", { class: "meter__bar" }, h("span", { style: `width:${Math.round((x.sins / top) * 100)}%` })),
      h("span", { class: "meter__n" }, `${x.score}✓ ${x.sins}🍸`)))));
}

// ---- final -------------------------------------------------------------------------------
function awards() {
  const ps = state.players.filter((p) => p.tested || p.score || p.sins);
  const best = (f) => { const m = Math.max(0, ...ps.map(f)); return m > 0 ? { who: ps.filter((p) => f(p) === m), n: m } : null; };
  return {
    reader: best((p) => p.score),
    suspect: best((p) => p.suspected),
    undercover: best((p) => p.undercover),
    sinner: best((p) => p.sins),
  };
}

function awardCard(a, title, line, icon) {
  if (!a) return null;
  return h("div", { class: "card saint" },
    h("div", { class: "row" }, h("span", { class: "podium__avatars" }, a.who.map((w) => h("span", { class: "av-wrap" }, avatar(w), icon ? icon() : null))),
      h("div", {}, h("span", { class: "eyebrow" }, title), h("p", { style: "margin:4px 0 0;font-weight:700" }, a.who.map((w) => w.name).join(" & ")), h("p", { class: "muted", style: "margin:2px 0 0;font-size:13px" }, line(a.n)))));
}

function renderFinal() {
  const a = awards();
  if (ui.confettiGame !== state.gameNo) { ui.confettiGame = state.gameNo; setTimeout(confetti, 200); }
  return h("section", { class: "screen" },
    h("div", { class: "podium" },
      h("span", { class: "podium__crown" }, a.reader ? (a.reader.who.length > 1 ? "shared mind readers" : "mind reader of the night") : "game over"),
      a.reader ? h("div", { class: "podium__avatars" }, a.reader.who.map((w) => h("span", { class: "av-wrap" }, avatar(w, "xl"), crownIcon("crown--xl")))) : null,
      a.reader ? h("h2", { class: "podium__name" }, a.reader.who.map((w) => w.name).join(" & ")) : null,
      h("p", { class: "pixel muted" }, a.reader ? `${a.reader.n} right guess${a.reader.n === 1 ? "" : "es"} · sin in paradise` : "sin in paradise"),
    ),
    state.profile ? h("div", { class: "card" },
      h("span", { class: "eyebrow" }, "your kink rank"),
      h("p", { class: "muted", style: "font-size:13px;margin:6px 0 10px" }, "Only you see this. Screenshot it if you dare."),
      profileList(state.profile)) : null,
    awardCard(a.suspect, "most suspected", (n) => `The room guessed them ${n} times.`, hornsIcon),
    awardCard(a.undercover, "undercover sinner", (n) => `Topped ${n} ${n === 1 ? "category" : "categories"} nobody saw coming.`, null),
    awardCard(a.sinner, "thirstiest", (n) => `${sipLabel(n)} this game.`, null),
    state.vibe ? h("div", { class: "card" }, h("span", { class: "eyebrow" }, "the room's vibe"), h("p", { class: "muted", style: "font-size:13px;margin:6px 0 10px" }, "Average of everyone who took the test."), profileList(state.vibe, { compact: true })) : null,
    scoreBoard(),
    h("div", { class: "sticky-cta", style: "display:grid;gap:10px" },
      isHost() ? h("button", { class: "btn", onclick: () => send({ t: "again" }) }, "Play again") : h("p", { class: "pixel muted", style: "text-align:center" }, "The host can start a rematch"),
      h("button", { class: "btn btn--ghost", onclick: () => leave() }, "Leave room"),
    ),
  );
}

// ---- Presentation Mode screens -------------------------------------------------------------------
const pAv = (p) => h("img", { src: avSrc(p.avatar), alt: "" });

function pBar() {
  const inGame = state.phase !== "lobby" && state.phase !== "final";
  return h("header", { class: "pres__bar" },
    h("img", { class: "pres__logo", src: LOGO(), alt: "Kink Rank" }),
    inGame && state.roundNo ? h("span", { class: "pres__round" }, `round ${state.roundNo}/${state.rounds}`) : h("span"),
    h("span", { class: "grow" }),
    state.phaseEndsAt && inGame ? h("span", { class: "pres__secs secs", "data-secs": "" }, "") : null,
    state.phase !== "lobby" ? h("span", { class: "pres__code" }, h("span", { class: "muted" }, shortUrl(SHARE_BASE) + " · "), h("b", {}, state.code)) : null,
    h("button", { class: "pres__fs", onclick: toggleFullscreen, title: "Fullscreen (F)", "aria-label": "Fullscreen" }, "⛶"),
  );
}

function pFrame(phase, ...stage) {
  return h("section", { class: `pres pres--${phase}` },
    pBar(),
    h("main", { class: "pres__stage" }, ...stage),
    state.phaseEndsAt && phase !== "lobby" ? h("div", { class: "timer pres__timer" }, h("div", { class: "timer__bar", "data-timer-bar": "" })) : null,
  );
}

function pPlayer(p, { sub = null, big = false, mark = null, done = null } = {}) {
  return h("div", { class: `pp ${big ? "pp--big" : ""} ${p.connected ? "" : "off"} ${done === true ? "is-done" : done === false ? "is-wait" : ""}` },
    h("span", { class: "pp__av av-wrap" }, pAv(p), mark, done === true ? h("span", { class: "pp__ok" }, "✓") : null),
    h("span", { class: "pp__name" }, p.id === state.hostId && state.phase === "lobby" ? "★ " : "", p.name),
    sub != null ? h("span", { class: "pp__sub" }, sub) : null);
}

function pLobby() {
  const players = state.players.filter((p) => p.connected);
  const host = byId(state.hostId);
  const qr = h("div", { class: "pres__qr" }); qr.innerHTML = qrSvg(joinUrl());
  return pFrame("lobby",
    h("div", { class: "pres__join" },
      h("span", { class: "eyebrow" }, "scan to join"),
      qr,
      h("span", { class: "pres__or muted" }, "or go to ", h("b", {}, shortUrl(SHARE_BASE)), " and enter"),
      h("span", { class: "pres__bigcode" }, state.code),
    ),
    h("div", { class: "pres__side" },
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", { class: "pres__h" }, state.gameNo ? "back in the lobby" : "the sinners"),
        h("span", { class: "pres__count" }, `${players.length}/12`)),
      players.length
        ? h("div", { class: "pres__roster" }, players.map((p) => pPlayer(p, { big: true })))
        : h("p", { class: "pres__empty muted" }, "Nobody here yet. Grab your phone and scan the code."),
      h("div", { class: "pres__info" },
        h("p", {}, players.length < 2 ? "Need 1 more to start (2 to 12 players, 18+)." : host ? `${host.name} starts the game on their phone.` : "Ready when you are."),
        h("p", { class: "muted" }, "Everyone takes a short kink test on their phone. Then: guess who in the room ranks highest."),
      ),
    ),
  );
}

function pTest() {
  const people = state.players.filter((p) => p.connected);
  const done = people.filter((p) => p.done).length;
  return pFrame("test",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main pres__center" },
        h("span", { class: "eyebrow" }, "phones out"),
        h("h2", { class: "pres__title" }, "Take the test."),
        h("p", { class: "pres__rules" }, `${state.total} statements. Tap how much you agree, from "absolutely not" to "absolutely". Nobody sees your answers, only the percentages of the drawn categories get revealed.`),
        h("p", { class: "pres__headline" }, `${done} of ${people.length} done`)),
      h("div", { class: "pres__aside" }, h("span", { class: "pres__h" }, "progress"), h("div", { class: "kprog-tv" }, progressList(people)))));
}

function pGuess() {
  const r = round();
  const voters = r.candidates.map(byId).filter((p) => p && p.connected);
  const late = state.players.filter((p) => p.connected && !p.done);
  return pFrame("guess",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main pres__center" },
        catCard(r.key, { big: true }),
        h("p", { class: "pres__prompt" }, "Who in this room scored the highest?"),
        h("p", { class: "pres__rules" }, `Vote on your phone. ${r.voted.length} of ${voters.length} guesses in.`)),
      h("div", { class: "pres__aside" },
        h("span", { class: "pres__h" }, "suspects"),
        h("div", { class: "pres__roster" }, voters.map((p) => pPlayer(p, { done: r.voted.includes(p.id) }))),
        late.length ? h("p", { class: "muted" }, `Still testing: ${late.map((p) => p.name).join(", ")}`) : null)));
}

function pReveal() {
  const r = round();
  const head = revealHead(r);
  const drinkers = Object.keys(r.sips || {}).map(byId).filter(Boolean);
  return pFrame("reveal",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main" },
        h("div", { class: "row", style: "align-items:baseline;gap:2vmin;flex-wrap:wrap" }, h("span", { class: "eyebrow" }, `round ${state.roundNo} · ${cat(r.key).name}`)),
        h("h2", { class: "pres__headline kreveal__title" }, head.title),
        rankRows(r, { tv: true }),
        h("p", { class: "pres__rules" }, head.sub)),
      h("div", { class: "pres__aside" },
        drinkers.length ? h("div", {}, h("span", { class: "pres__h" }, "drink up"),
          h("div", { class: "pres__roster pres__drinkers" }, drinkers.map((x, i) => {
            const el = pPlayer(x, { sub: r.why?.[x.id] || "" });
            el.style.animationDelay = `${2 + i * 0.1}s`;
            el.append(h("span", { class: "pp__sips" }, `${r.sips[x.id]}× 🍸`));
            return el;
          }))) : null,
        scoreBoard({ tv: true }))));
}

function pFinal() {
  const reel = stageReel();
  if (reel) return reel;
  const a = awards();
  if (ui.confettiGame !== state.gameNo) { ui.confettiGame = state.gameNo; setTimeout(confetti, 200); }
  const mini = (x, title, line) => x ? h("div", { class: "card saint pres__saint kmini" }, h("div", { class: "row" },
    h("span", { class: "podium__avatars" }, x.who.map((w) => h("span", { class: "av-wrap" }, pAv(w)))),
    h("div", {}, h("span", { class: "eyebrow" }, title), h("p", { class: "law__text" }, x.who.map((w) => w.name).join(" & ")), h("p", { class: "muted" }, line(x.n))))) : null;
  return pFrame("final",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main podium" },
        h("span", { class: "podium__crown" }, a.reader ? (a.reader.who.length > 1 ? "shared mind readers" : "mind reader of the night") : "game over"),
        a.reader ? h("div", { class: "podium__avatars" }, a.reader.who.map((w) => h("span", { class: "av-wrap pres__hero" }, pAv(w), crownIcon("crown--xl")))) : null,
        a.reader ? h("h2", { class: "podium__name pres__title" }, a.reader.who.map((w) => w.name).join(" & ")) : null,
        h("p", { class: "pixel muted" }, a.reader ? `${a.reader.n} right guess${a.reader.n === 1 ? "" : "es"} · sin in paradise` : "sin in paradise"),
        h("div", { class: "row", style: "gap:18px;justify-content:center;flex-wrap:wrap" },
          mini(a.suspect, "most suspected", (n) => `guessed ${n}×`),
          mini(a.undercover, "undercover sinner", (n) => `${n}× nobody saw it coming`),
          mini(a.sinner, "thirstiest", (n) => sipLabel(n)))),
      h("div", { class: "pres__aside" },
        state.vibe ? h("div", {}, h("span", { class: "pres__h" }, "the room's vibe"), profileList(state.vibe, { compact: true })) : null,
        scoreBoard({ tv: true }),
        h("p", { class: "muted" }, "Everyone's full result is on their own phone. The host can start a rematch."))));
}

function presentKey(s) {
  const r = s.round;
  const ppl = JSON.stringify(s.players.map((x) => [x.id, x.connected, x.name, x.avatar, x.sins, x.score, x.done, s.phase === "test" ? x.progress : 0]));
  return `P:${s.phase}:${s.gameNo}:${s.roundNo}:${ppl}:${r ? r.voted.length : ""}:${s.hostId}`;
}

function renderPresent() {
  const key = presentKey(state);
  if (key === screenKey) return;
  const samePhase = screenKey.split(":").slice(0, 4).join(":") === key.split(":").slice(0, 4).join(":");
  screenKey = key;
  document.body.classList.remove("is-home");
  document.body.classList.add("is-present");
  document.body.classList.toggle("is-present-lobby", state.phase === "lobby");
  if (!samePhase) tick.total = state.phaseEndsAt ? Math.max(1, state.phaseEndsAt - (Date.now() + clockOffset)) : 1;
  const view = { lobby: pLobby, test: pTest, guess: pGuess, reveal: pReveal, final: pFinal }[state.phase];
  const el = view();
  if (samePhase) el.classList.add("no-anim");
  if (!samePhase) stageCut(el);
  $app.replaceChildren(el);
  el.start?.();
}

// ---- sound + haptics ---------------------------------------------------------------------
// The big screen carries Sin Radio and the public moments. Phones buzz for their own moments.
const fxMem = { tick: "", hurry: "" };
function fxOnState(prev, s) {
  Fx.radio(true);
  const ph = s.phase, was = prev?.phase;
  const newRound = ph === "guess" && (was !== "guess" || prev?.roundNo !== s.roundNo);
  const newReveal = ph === "reveal" && was !== "reveal";
  if (s.screen) {
    const on = (l) => (l || []).filter((p) => p.connected).length;
    if (prev && ph === "lobby" && was === "lobby") {
      if (on(s.players) > on(prev.players)) Fx.sfx("join");
      else if (on(s.players) < on(prev.players)) Fx.sfx("leave");
    }
    if (ph === "test" && prev && s.players.filter((p) => p.done).length > prev.players.filter((p) => p.done).length) Fx.sfx("lock");
    if (newRound) Fx.sfx("whoosh");
    if (ph === "guess" && was === "guess" && (s.round?.voted.length ?? 0) > (prev.round?.voted.length ?? 0)) Fx.sfx("tap");
    if (newReveal) { if (s.roundNo === 1) Fx.drop(); else Fx.sfx("reveal"); setTimeout(() => Fx.sfx("crown", 0.5), 2400); }
    if (ph === "final" && was !== "final") { Fx.drop(); Fx.sfx("win", 0.9); }
    return;
  }
  const meP = s.players.find((p) => p.id === s.me);
  if (!meP) return;
  if (newRound && s.round?.candidates.includes(s.me)) Fx.fx("select");
  if (newReveal) {
    const r = s.round;
    if (r.top.includes(s.me)) setTimeout(() => Fx.fx("win"), 1800);
    else if (r.sips?.[s.me]) setTimeout(() => Fx.fx("shot"), 1800);
    else setTimeout(() => Fx.fx("reveal"), 1800);
  }
  if (ph === "final" && was !== "final") setTimeout(() => Fx.fx("reveal"), 400);
}
// Countdown: the big screen ticks through the last 5 seconds; a phone that still owes something buzzes at 5.
function fxTick(n) {
  if (!state || !state.phaseEndsAt || state.phase === "lobby" || state.phase === "test") return;
  const key = `${state.phase}:${state.gameNo}:${state.roundNo}`;
  if (state.screen) {
    if (n >= 1 && n <= 5 && state.phase === "guess" && fxMem.tick !== key + n) { fxMem.tick = key + n; Fx.sfx(n === 1 ? "tickLast" : "tick"); }
    return;
  }
  const r = state.round;
  const owes = state.phase === "guess" && r?.candidates.includes(state.me) && !r.voted.includes(state.me);
  if (owes && n === 5 && fxMem.hurry !== key) { fxMem.hurry = key; Fx.haptic("hurry"); }
}

// ---- render dispatch -----------------------------------------------------------------
function keyFor(s) {
  const r = s.round;
  const base = `${s.phase}:${s.gameNo}:${s.roundNo}`;
  const mine = s.players.find((p) => p.id === s.me);
  if (s.phase === "lobby") return base + ":" + JSON.stringify(s.players.map((x) => [x.id, x.connected, x.name, x.avatar, x.tested])) + s.hostId + ":" + (s.screens || 0);
  if (s.test) return base + `:test:${s.hostId}:${s.test.statements.length}`; // my own test: the page keeps its place itself
  if (s.phase === "test") return base + `:waiting:${s.hostId}:${!!s.profile}`;
  if (s.phase === "guess") return base + `:${s.hostId}:${r?.votes?.[s.me] ?? ""}:${mine?.done}`;
  return base + ":" + s.hostId + ":" + JSON.stringify(s.players.map((x) => [x.id, x.connected, x.score, x.sins]));
}

// Background photo: the pink suite for home, lobby and the final; the rumpled bed while testing and guessing.
function setBg(phase) {
  document.body.dataset.bg = !phase || phase === "lobby" || phase === "final" ? "room" : "bed";
}

function render() {
  if (!state) return;
  setBg(state.phase);
  if (state.screen) return renderPresent();
  const key = keyFor(state);
  if (key !== screenKey) {
    const prevPhase = screenKey.split(":").slice(0, 3).join(":");
    const newPhase = key.split(":").slice(0, 3).join(":");
    screenKey = key;
    document.body.classList.remove("is-home");
    tick.total = state.phaseEndsAt ? Math.max(1, state.phaseEndsAt - (Date.now() + clockOffset)) : 1;
    const view = { lobby: renderLobby, test: state.test ? renderTest : renderTested, guess: renderGuess, reveal: renderReveal, final: renderFinal }[state.phase];
    const el = view();
    if (prevPhase === newPhase) el.classList.add("no-anim");
    // A TV is watching: phones get a reaction strip that throws emojis onto the big screen.
    if (state.screens && state.phase !== "lobby") el.append(Stage.reactBar((e) => send({ t: "react", e })));
    $app.replaceChildren(el);
    if (prevPhase !== newPhase) window.scrollTo({ top: 0 });
  } else {
    // Same screen: only refresh live parts.
    const prog = $app.querySelector('[data-dyn="progress"]');
    if (prog) prog.replaceChildren(progressList(state.players.filter((p) => p.connected)));
    const w = $app.querySelector('[data-dyn="waiting"]');
    if (w && state.round) { const n = state.round.candidates.filter((id) => byId(id)?.connected && !state.round.voted.includes(id)).length; w.textContent = n ? `locked in · waiting for ${n}` : "locked in"; }
    const chip = $app.querySelector(".score-chip");
    if (chip) chip.textContent = `${me()?.score ?? 0} ✓ · ${sipLabel(me()?.sins ?? 0)}`;
  }
}

// ---- boot -----------------------------------------------------------------------------
const bootCode = (params.get("room") || "").toUpperCase();
const presentCode = (params.get("present") || "").toUpperCase().replace(/[^A-Z]/g, "");
const saved = bootCode && loadSession(bootCode);
Fx.mount();
Stage.mount({ level: Fx.level });
Fx.autoTap();
if (presentCode.length === 4) startPresent(presentCode);
else if (params.has("present")) renderPresentSetup();
else if (saved?.pid) { session = saved; connect(); } else renderHome();
setInterval(() => { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: "ping" })); }, 25000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && session && wantSocket && (!ws || ws.readyState >= 2)) { retry = 0; connect(); }
});

// ---- TV stage (camera, lights, live reactions, moments of the night; see stage.js) ------
// stageMove(), stageOnState() and STAGE_GAME are this game's part; the rest is the same in every game.
const stagePlayer = (id) => state.players.find((p) => p.id === id);
const stageWho = (ids, s = state) => ids.map((id) => s.players.find((p) => p.id === id)).filter(Boolean).map((p) => ({ name: p.name, avatar: p.avatar }));
function stageCut(el) {
  const [move, flash, mood] = stageMove();
  Stage.mood(mood);
  if (move && !el.classList.contains("stg-reel")) Stage.cut(el, move, { flash });
}
function stageNight() {
  const key = `${STAGE_GAME}:${state.code}:${state.gameNo}`;
  if (ui.night?.key !== key) ui.night = Stage.night(key);
  return ui.night;
}
function stageOnReact(msg) {
  if (!state?.screen) return;
  Stage.react(stagePlayer(msg.pid), msg.e, avSrc);
  if (state.phase !== "lobby") stageNight().react(msg.e);
  const now = Date.now();
  if (now - (stageOnReact.at || 0) > 220) { stageOnReact.at = now; Fx.sfx("tap"); }
}
// Final on the TV: first the replay of the night's best moments, then the podium.
function stageReel() {
  const key = `${state.code}:${state.gameNo}`;
  if (ui.reelDone === key) return null;
  if (ui.reel?.key === key) return ui.reel;
  const night = stageNight();
  const best = night.reel(3).filter((m) => m.kind !== "pending");
  if (!best.length) { ui.reelDone = key; return null; }
  ui.reel = Stage.reel(best, { avatarSrc: avSrc, brand: STAGE_BRAND, onDone: () => { ui.reelDone = key; ui.reel = null; screenKey = ""; render(); } });
  ui.reel.key = key;
  return ui.reel;
}
const STAGE_GAME = "kinkrank";
const STAGE_BRAND = "kink rank · tonight";
function stageMove() {
  const ph = state.phase;
  const move = { test: "whip", guess: "pan", reveal: "crash", final: "crane" }[ph];
  const mood = ph === "lobby" ? "off" : ph === "reveal" ? "spot" : ph === "final" ? "party" : "sweep";
  return [move, ph === "reveal" ? "pink" : null, mood];
}
// Every category is a moment: an undercover sinner nobody suspected beats an obvious pick.
function stageOnState(prev, s) {
  const r = s.round;
  if (!r || !["guess", "reveal"].includes(s.phase)) return;
  const id = `${s.roundNo}`;
  const night = stageNight();
  const eyebrow = `round ${s.roundNo} · ${cat(r.key).name}`;
  if (s.phase === "guess") { if (prev?.phase !== "guess" || prev?.roundNo !== s.roundNo) night.moment(id, { kind: "pending", eyebrow, title: "", text: "Who in this room scored the highest?" }); return; }
  if (prev?.phase === "reveal" && prev?.roundNo === s.roundNo) return;
  const head = revealHead(r);
  const votes = Object.values(r.votes || {});
  const right = votes.filter((t) => r.top.includes(t)).length;
  const kind = !right ? "undercover" : right === votes.length && votes.length > 1 ? "obvious" : "reveal";
  night.moment(id, { kind, eyebrow: kind === "undercover" ? `${eyebrow} · undercover sinner` : kind === "obvious" ? `${eyebrow} · everyone knew` : eyebrow, title: head.title, text: head.sub, people: stageWho(r.top, s), drama: kind === "undercover" ? 3 : kind === "obvious" ? 2 : 1 });
}
