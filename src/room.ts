// Game room: one Durable Object per room code.
// It is the single source of truth for a game: players, everyone's test answers, the rounds, guesses and sips.
//
// Flow: lobby -> test (everyone takes the kink test on their own phone) -> guess (a category is drawn,
// everyone guesses who in the room scored highest) -> reveal (all percentages for that category) -> guess ...
// -> final (awards; every phone shows its own full result, privately).
//
// Privacy: a player's answers and full profile only ever go to that player. The room only sees the
// percentages of a category once it has been revealed.
import { DurableObject } from "cloudflare:workers";
import type { GameContent, GameItem } from "./content";
import type { Settings } from "./seed";
import type { Env } from "./worker";
import { AVATARS, AVATAR_IDS } from "./avatars";
import { BUILD } from "./build";

type Phase = "lobby" | "test" | "guess" | "reveal" | "final";

interface Player {
  id: string;
  name: string;
  token: string;
  connected: boolean;
  joinedAt: number;
  color: number;
  avatar: string;
  answers: (number | null)[]; // one per statement, -3..3, null = not answered yet
  sig: string; // which statement set the answers belong to
  done: boolean; // finished the test (or the host moved on without them)
  sins: number; // sips this game = Sin Meter
  score: number; // right guesses
  suspected: number; // votes received over the game
  undercover: number; // rounds on top that nobody saw coming
}

interface Round {
  key: string; // category key
  candidates: string[]; // players who can be guessed (finished the test)
  pct: Record<string, number>; // secret until the reveal
  votes: Record<string, string>; // voter -> guessed player
  top: string[];
  sips: Record<string, number>;
  why: Record<string, string>;
}

interface RoomState {
  build?: string;
  code: string;
  createdAt: number;
  lastActivity: number;
  phase: Phase;
  phaseEndsAt: number | null;
  hostId: string | null;
  players: Record<string, Player>;
  parked?: Record<string, Player>; // left the lobby before the first game; kept so a reload gets the same seat back
  settings: Settings | null;
  content: GameContent | null;
  sig: string;
  gameNo: number;
  roundNo: number;
  rounds: number;
  used: string[]; // category keys played this game
  round: Round | null;
  history: { key: string; top: string[]; pct: Record<string, number> }[];
}

const IDLE_TTL_MS = 3 * 60 * 60 * 1000; // rooms vanish 3 hours after the last activity
const PLAYER_COLORS = 8;

function clean(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
export function rid(n = 8): string {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => abc[x % abc.length]).join("");
}
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Percent per category from a player's answers. Agreement counts for positive weights, disagreement for
// negative ones; "neutral" counts for nothing. 100% = "absolutely" on everything that points to the category.
export function profile(answers: (number | null)[], statements: GameItem[], categories: GameItem[]): Record<string, number> {
  const got: Record<string, number> = {}, max: Record<string, number> = {};
  statements.forEach((st, i) => {
    const v = Math.max(-3, Math.min(3, Number(answers[i] ?? 0) || 0));
    for (const [k, w] of Object.entries((st.data?.w ?? {}) as Record<string, number>)) {
      max[k] = (max[k] ?? 0) + Math.abs(w);
      got[k] = (got[k] ?? 0) + Math.abs(w) * (Math.max(0, Math.sign(w) * v) / 3);
    }
  });
  const out: Record<string, number> = {};
  for (const c of categories) {
    const k = c.data.key;
    out[k] = max[k] ? Math.round((100 * got[k]) / max[k]) : 0;
  }
  return out;
}

export class Room extends DurableObject<Env> {
  state: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<RoomState>("state")) ?? null;
      const s = this.state;
      if (s && s.build !== BUILD) {
        // Room from an older version: keep the code and the players, drop any game in progress.
        s.build = BUILD;
        this.resetGame(s);
        const ids = AVATARS.map((a) => a.id);
        for (const p of Object.values(s.players ?? {})) {
          if (!p.avatar || !AVATAR_IDS.has(p.avatar)) p.avatar = shuffle(ids)[0];
          p.answers = []; p.sig = ""; p.done = false; p.sins = 0; p.score = 0; p.suspected = 0; p.undercover = 0;
        }
        await ctx.storage.put("state", s);
      }
    });
  }

  resetGame(s: RoomState) {
    s.phase = "lobby"; s.phaseEndsAt = null; s.settings = null; s.content = null; s.sig = s.sig ?? "";
    s.roundNo = 0; s.rounds = 0; s.used = []; s.round = null; s.history = [];
  }

  async save() {
    if (!this.state) return;
    await this.ctx.storage.put("state", this.state);
    await this.schedule();
  }

  async schedule() {
    if (!this.state) return;
    const idleAt = this.state.lastActivity + IDLE_TTL_MS;
    const at = this.state.phaseEndsAt ? Math.min(this.state.phaseEndsAt, idleAt) : idleAt;
    await this.ctx.storage.setAlarm(at);
  }

  // ---- RPC from the worker ---------------------------------------------------
  async create(code: string): Promise<boolean> {
    if (this.state && Date.now() - this.state.lastActivity < IDLE_TTL_MS) return false;
    const now = Date.now();
    const s = { build: BUILD, code, createdAt: now, lastActivity: now, hostId: null, players: {}, gameNo: 0, sig: "" } as unknown as RoomState;
    this.resetGame(s);
    this.state = s;
    await this.save();
    return true;
  }

  async exists(): Promise<boolean> {
    return !!this.state && Date.now() - this.state.lastActivity < IDLE_TTL_MS;
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ pid: null });
    if (!(await this.exists())) {
      server.send(JSON.stringify({ t: "error", code: "no_room", message: "This room doesn't exist (anymore)." }));
      server.close(4404, "no room");
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- WebSocket handlers (hibernation API) ---------------------------------
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    try { await this.handleMessage(ws, raw); }
    catch (e: any) { console.error("room message failed", this.state?.code, e?.stack || e); try { this.sendError(ws, "server", "Something glitched. Try again."); } catch {} }
  }

  async handleMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.state) return;
    let msg: any;
    try { msg = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)); } catch { return; }
    const att = (ws.deserializeAttachment() ?? {}) as { pid: string | null };
    const s = this.state;

    if (msg.t === "ping") { ws.send(JSON.stringify({ t: "pong", serverNow: Date.now() })); return; }
    s.lastActivity = Date.now();
    if (msg.t === "join") return this.onJoin(ws, msg);
    if (msg.t === "present") return this.onPresent(ws);

    const pid = att.pid;
    if (!pid || !s.players[pid]) { this.sendError(ws, "not_joined", "Join the room first."); return; }
    const isHost = s.hostId === pid;
    const me = s.players[pid];
    const r = s.round;

    switch (msg.t) {
      case "react":
        return this.onReact(pid, msg.e);
      case "start":
        if (!isHost) return this.sendError(ws, "not_host", "Only the host can start.");
        return this.startGame(ws);
      case "avatar":
        if (!AVATAR_IDS.has(msg.id)) return;
        me.avatar = msg.id;
        return this.commit();
      case "ans": {
        // One test answer. Works during the whole game, so late joiners can take the test while the others play.
        if (s.phase === "lobby" || s.phase === "final" || me.done || !s.content) return;
        const i = Number(msg.i), v = Number(msg.v);
        if (!Number.isInteger(i) || i < 0 || i >= s.content.statement.length || !Number.isInteger(v) || v < -3 || v > 3) return;
        this.ensureAnswers(me);
        me.answers[i] = v;
        if (me.answers.every((x) => x !== null)) me.done = true;
        await this.commit();
        return this.checkAllDone();
      }
      case "vote": {
        if (s.phase !== "guess" || !r || !me.done || !r.candidates.includes(pid)) return;
        const target = String(msg.pid ?? "");
        if (!r.candidates.includes(target)) return this.sendError(ws, "bad_vote", "Pick a player.");
        if (r.votes[pid]) return this.sendError(ws, "voted", "Your guess is locked in.");
        r.votes[pid] = target;
        await this.commit();
        return this.checkAllDone();
      }
      case "skip":
        if (!isHost || s.phase === "lobby" || s.phase === "final") return;
        return this.advance();
      case "again":
        if (!isHost || s.phase !== "final") return;
        this.resetGame(s);
        return this.commit();
      case "retake":
        // Back in the lobby: wipe my answers so I take the test again next game.
        if (s.phase !== "lobby") return;
        me.answers = []; me.sig = ""; me.done = false;
        return this.commit();
      case "kick": {
        if (!isHost || msg.pid === pid || !s.players[msg.pid]) return;
        for (const other of this.ctx.getWebSockets()) {
          const a = other.deserializeAttachment() as { pid: string | null };
          if (a?.pid === msg.pid) { other.send(JSON.stringify({ t: "kicked" })); other.close(4000, "kicked"); }
        }
        delete s.players[msg.pid];
        if (r) {
          r.candidates = r.candidates.filter((id) => id !== msg.pid);
          delete r.votes[msg.pid];
          for (const [v, t] of Object.entries(r.votes)) if (t === msg.pid) delete r.votes[v];
        }
        await this.commit();
        return this.checkAllDone();
      }
    }
  }

  async commit() {
    await this.save();
    this.broadcast();
  }

  async webSocketClose(ws: WebSocket) { try { if ((ws.deserializeAttachment() as any)?.screen) { this.broadcast(ws); return; } await this.onDisconnect(ws); } catch (e: any) { console.error("close failed", e?.stack || e); } }
  async webSocketError(ws: WebSocket) { try { await this.onDisconnect(ws); } catch (e: any) { console.error("error handler failed", e?.stack || e); } }

  async onDisconnect(ws: WebSocket) {
    const s = this.state;
    if (!s) return;
    const att = ws.deserializeAttachment() as { pid: string | null } | null;
    const pid = att?.pid;
    if (!pid || !s.players[pid]) return;
    const stillOpen = this.ctx.getWebSockets().some((o) => o !== ws && o.readyState === WebSocket.OPEN && (o.deserializeAttachment() as any)?.pid === pid);
    if (stillOpen) return;
    s.players[pid].connected = false;
    if (s.phase === "lobby" && !s.gameNo) { (s.parked ??= {})[pid] = s.players[pid]; delete s.players[pid]; }
    if (s.hostId === pid) s.hostId = this.connectedIds()[0] ?? s.hostId;
    await this.commit();
    await this.checkAllDone();
  }

  async alarm() {
    try { await this.onAlarm(); }
    catch (e: any) {
      console.error("room alarm failed", this.state?.code, e?.stack || e);
      if (this.state?.phaseEndsAt) { this.state.phaseEndsAt = Date.now() + 3000; await this.save(); }
    }
  }

  async onAlarm() {
    const s = this.state;
    if (!s) return;
    const now = Date.now();
    if (now - s.lastActivity >= IDLE_TTL_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4410, "expired");
      await this.ctx.storage.deleteAll();
      this.state = null;
      return;
    }
    if (s.phaseEndsAt && now >= s.phaseEndsAt - 250) await this.advance();
    else await this.schedule();
  }

  // ---- Actions ---------------------------------------------------------------
  async onJoin(ws: WebSocket, msg: any) {
    const s = this.state!;
    let player = msg.pid && s.players[msg.pid];
    // Back in the lobby after a reload, a wrong tap or an app switch: same name, avatar and seat as before.
    const back = msg.pid ? s.parked?.[msg.pid] : undefined;
    if (back) delete s.parked![msg.pid];
    const clash = (o: Player) => (["avatar", "color", "seat"] as const).some((k) => (back as any)?.[k] !== undefined && (o as any)[k] === (back as any)[k]);
    if (!player && back && back.token === msg.token && s.phase === "lobby" && !Object.values(s.players).some(clash)) player = s.players[back.id] = back;
    if (player && player.token === msg.token) {
      player.connected = true;
    } else {
      const max = s.settings?.game.maxPlayers ?? (await this.contentStub().publicSettings()).game.maxPlayers;
      if (Object.keys(s.players).length >= max) return this.sendError(ws, "full", "This room is full.");
      let name = clean(msg.name, 16) || "Player";
      const taken = new Set(Object.values(s.players).map((p) => p.name.toLowerCase()));
      let n = 2;
      const base = name;
      while (taken.has(name.toLowerCase())) name = `${base.slice(0, 14)}${n++}`;
      const used = new Set(Object.values(s.players).map((p) => p.color));
      let color = 0;
      while (used.has(color) && color < PLAYER_COLORS - 1) color++;
      const takenAv = new Set(Object.values(s.players).map((p) => p.avatar));
      const freeAv = AVATARS.map((a) => a.id).filter((a) => !takenAv.has(a));
      const avatar = shuffle(freeAv.length ? freeAv : AVATARS.map((a) => a.id))[0];
      player = { id: rid(10), name, token: rid(24), connected: true, joinedAt: Date.now(), color, avatar, answers: [], sig: "", done: false, sins: 0, score: 0, suspected: 0, undercover: 0 };
      s.players[player.id] = player;
      if (s.content) this.ensureAnswers(player);
    }
    if (!s.hostId || !s.players[s.hostId] || !s.players[s.hostId].connected) s.hostId = player.id;
    ws.serializeAttachment({ pid: player.id });
    ws.send(JSON.stringify({ t: "welcome", pid: player.id, token: player.token, code: s.code, build: BUILD }));
    await this.commit();
  }

  // Live reactions: a phone throws an emoji onto the big screen. Not game state: nothing is saved,
  // only Presentation Mode screens get it. One per player every 400 ms.
  private reactAt = new Map<string, number>();
  onReact(pid: string, e: unknown) {
    const i = Number(e);
    if (!Number.isInteger(i) || i < 0 || i > 5) return;
    const now = Date.now();
    if (now - (this.reactAt.get(pid) ?? 0) < 400) return;
    this.reactAt.set(pid, now);
    const out = JSON.stringify({ t: "react", pid, e: i });
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN || !(ws.deserializeAttachment() as any)?.screen) continue;
      try { ws.send(out); } catch { /* closing */ }
    }
  }

  // Presentation Mode: a big screen (TV, beamer) that watches the room without playing.
  async onPresent(ws: WebSocket) {
    const s = this.state!;
    ws.serializeAttachment({ pid: null, screen: true });
    ws.send(JSON.stringify({ t: "welcome", screen: true, code: s.code, build: BUILD }));
    await this.commit();
  }

  // Answers belong to one statement set. A changed set (admin edits between games) means a fresh test.
  ensureAnswers(p: Player) {
    const s = this.state!;
    const n = s.content?.statement.length ?? 0;
    if (p.sig !== s.sig || p.answers.length !== n) { p.answers = Array(n).fill(null); p.sig = s.sig; p.done = false; }
  }

  async startGame(ws: WebSocket) {
    const s = this.state!;
    if (s.phase !== "lobby" && s.phase !== "final") return;
    const content = (await this.contentStub().getGameContent()) as unknown as GameContent;
    const connected = this.connectedIds();
    if (connected.length < content.settings.game.minPlayers) {
      return this.sendError(ws, "too_few", `You need at least ${content.settings.game.minPlayers} players.`);
    }
    if (content.category.length < 1 || content.statement.length < 1) return this.sendError(ws, "no_content", "No test statements yet. Add some in /admin.");
    this.resetGame(s);
    s.content = content;
    s.settings = content.settings;
    s.sig = JSON.stringify(content.statement.map((x) => [x.id, x.data?.w]));
    for (const p of Object.values(s.players)) {
      if (!p.connected) { delete s.players[p.id]; continue; }
      p.sins = 0; p.score = 0; p.suspected = 0; p.undercover = 0;
      this.ensureAnswers(p); // a rematch keeps finished tests
    }
    s.gameNo += 1;
    s.rounds = Math.min(s.settings.game.rounds, content.category.length);
    if (this.connectedIds().every((id) => s.players[id].done)) await this.nextRound();
    else { this.setPhase("test", s.settings.timers.testSeconds); await this.commit(); }
  }

  // ---- Engine ----------------------------------------------------------------
  connectedIds(): string[] {
    return Object.values(this.state!.players).sort((a, b) => a.joinedAt - b.joinedAt).filter((p) => p.connected).map((p) => p.id);
  }

  setPhase(phase: Phase, seconds: number | null) {
    const s = this.state!;
    s.phase = phase;
    s.phaseEndsAt = seconds ? Date.now() + seconds * 1000 : null;
  }

  profileOf(pid: string): Record<string, number> {
    const s = this.state!;
    return profile(s.players[pid].answers, s.content!.statement, s.content!.category);
  }

  async checkAllDone() {
    const s = this.state!;
    if (s.phase === "test" && this.connectedIds().every((id) => s.players[id].done)) return this.nextRound();
    const r = s.round;
    if (s.phase === "guess" && r) {
      const voters = r.candidates.filter((id) => s.players[id]?.connected);
      if (voters.length && voters.every((id) => r.votes[id])) return this.revealRound();
    }
  }

  // Draw the next category. Prefer ones where somebody actually scores and the room isn't all tied.
  async nextRound() {
    const s = this.state!;
    // Whoever hasn't finished by now plays on: their missing answers count as neutral.
    if (s.phase === "test") for (const id of this.connectedIds()) s.players[id].done = true;
    const candidates = this.connectedIds().filter((id) => s.players[id].done);
    if (s.roundNo >= s.rounds || candidates.length < 2) { this.setPhase("final", null); s.round = null; return this.commit(); }
    const profiles = Object.fromEntries(candidates.map((id) => [id, this.profileOf(id)]));
    const fresh = s.content!.category.filter((c) => !s.used.includes(c.data.key));
    const spread = (k: string) => { const v = candidates.map((id) => profiles[id][k]); return Math.max(...v) - Math.min(...v); };
    const good = fresh.filter((c) => Math.max(...candidates.map((id) => profiles[id][c.data.key])) >= 15 && spread(c.data.key) > 0);
    const pool = good.length ? good : fresh;
    if (!pool.length) { this.setPhase("final", null); s.round = null; return this.commit(); }
    const cat = shuffle(pool)[0];
    const key = cat.data.key as string;
    s.used.push(key);
    s.roundNo += 1;
    s.round = { key, candidates, pct: Object.fromEntries(candidates.map((id) => [id, profiles[id][key]])), votes: {}, top: [], sips: {}, why: {} };
    this.setPhase("guess", s.settings!.timers.guessSeconds);
    await this.commit();
  }

  addSips(pid: string, n: number, why: string) {
    const s = this.state!;
    const r = s.round!;
    if (!s.players[pid] || n <= 0) return;
    r.sips[pid] = (r.sips[pid] ?? 0) + n;
    r.why[pid] = r.why[pid] ? `${r.why[pid]} + ${why}` : why;
    s.players[pid].sins += n;
  }

  async revealRound() {
    const s = this.state!;
    const r = s.round!;
    const sp = s.settings!.sips;
    const ids = r.candidates.filter((id) => s.players[id]);
    const best = Math.max(...ids.map((id) => r.pct[id] ?? 0));
    r.top = ids.filter((id) => (r.pct[id] ?? 0) === best);
    for (const [voter, target] of Object.entries(r.votes)) {
      if (!s.players[voter]) continue;
      if (s.players[target]) s.players[target].suspected += 1;
      if (r.top.includes(target)) s.players[voter].score += 1;
      else this.addSips(voter, sp.wrong, "wrong guess");
    }
    const anyRight = Object.values(r.votes).some((t) => r.top.includes(t));
    if (!anyRight && Object.keys(r.votes).length) {
      for (const id of r.top) { this.addSips(id, sp.undercover, "nobody saw it coming"); s.players[id].undercover += 1; }
    }
    s.history = [...s.history, { key: r.key, top: r.top, pct: r.pct }];
    this.setPhase("reveal", s.settings!.timers.revealSeconds);
    await this.commit();
  }

  // Timer ran out or the host skipped: take the default for the current phase.
  async advance() {
    const s = this.state!;
    if (s.phase === "test") return this.nextRound();
    if (s.phase === "guess") return this.revealRound();
    if (s.phase === "reveal") return this.nextRound();
  }

  // ---- Views -----------------------------------------------------------------
  contentStub() {
    return this.env.CONTENT.get(this.env.CONTENT.idFromName("global"));
  }

  sendError(ws: WebSocket, code: string, message: string) {
    ws.send(JSON.stringify({ t: "error", code, message }));
  }

  broadcast(closing?: WebSocket) {
    const sockets = this.ctx.getWebSockets().filter((w) => w !== closing);
    const screens = sockets.filter((w) => w.readyState === WebSocket.OPEN && (w.deserializeAttachment() as any)?.screen).length;
    let screenView: string | null = null;
    for (const ws of sockets) {
      const att = ws.deserializeAttachment() as { pid: string | null; screen?: boolean } | null;
      if (!att?.pid && !att?.screen) continue;
      try {
        if (att.screen) ws.send(screenView ??= JSON.stringify({ ...this.view(null), screen: true, screens }));
        else ws.send(JSON.stringify({ ...this.view(att.pid!), screens }));
      } catch { /* socket closing */ }
    }
  }

  // pid null = the Presentation Mode screen: sees what everyone sees, never anyone's answers.
  view(pid: string | null) {
    const s = this.state!;
    const r = s.round;
    const total = s.content?.statement.length ?? 0;
    const players = Object.values(s.players).sort((a, b) => a.joinedAt - b.joinedAt).map((x) => ({
      id: x.id, name: x.name, connected: x.connected, color: x.color, avatar: x.avatar,
      sins: x.sins, score: x.score, suspected: x.suspected, undercover: x.undercover,
      done: x.done, progress: x.sig === s.sig ? x.answers.filter((a) => a !== null).length : 0,
      tested: x.done && x.sig === s.sig && !!s.sig,
    }));
    const cats = (s.content?.category ?? []).map((c) => ({ key: c.data.key, name: c.text, blurb: c.data.blurb ?? "", color: c.data.color ?? "#fc048c" }));
    const out: any = {
      t: "state",
      build: BUILD,
      serverNow: Date.now(),
      code: s.code,
      me: pid,
      hostId: s.hostId,
      phase: s.phase,
      phaseEndsAt: s.phaseEndsAt,
      gameNo: s.gameNo,
      roundNo: s.roundNo,
      rounds: s.rounds,
      total,
      players,
      categories: cats,
      sips: s.settings?.sips ?? null,
      history: s.history ?? [],
    };
    if (r) {
      const open = s.phase === "reveal";
      out.round = {
        key: r.key,
        candidates: r.candidates,
        // Who has guessed is public, whom they guessed only after the reveal.
        voted: Object.keys(r.votes),
        votes: open ? r.votes : pid && r.votes[pid] ? { [pid]: r.votes[pid] } : {},
        pct: open ? r.pct : pid && pid in r.pct ? { [pid]: r.pct[pid] } : {},
        top: open ? r.top : [],
        sips: open ? r.sips : {},
        why: open ? r.why : {},
      };
    }
    const mine = pid ? s.players[pid] : null;
    if (mine && s.content) {
      // My own test: the statements while I still take it, my full result once I'm done. Only ever sent to me.
      if (!mine.done && s.phase !== "lobby" && s.phase !== "final") {
        out.test = { statements: s.content.statement.map((x) => x.text), answers: mine.sig === s.sig ? mine.answers : [] };
      }
      if (mine.done && mine.sig === s.sig && s.sig) {
        const prof = this.profileOf(mine.id);
        out.profile = cats.map((c) => ({ key: c.key, name: c.name, pct: prof[c.key] ?? 0 })).sort((a, b) => b.pct - a.pct);
      }
    }
    if (s.phase === "final" && s.content) {
      // The room's vibe: average per category over everyone who took the test. No single person's numbers.
      const tested = Object.values(s.players).filter((x) => x.done && x.sig === s.sig);
      if (tested.length >= 2) {
        const profs = tested.map((x) => this.profileOf(x.id));
        out.vibe = cats.map((c) => ({ key: c.key, name: c.name, pct: Math.round(profs.reduce((a, p) => a + (p[c.key] ?? 0), 0) / profs.length) }))
          .sort((a, b) => b.pct - a.pct).slice(0, 5);
      }
    }
    return out;
  }
}
