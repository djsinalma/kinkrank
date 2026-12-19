# Kink Rank

**Take the test. Guess the kinkiest.** A party game by Sin Alma, played on phones.
Sister game of sinlash, Never Have I Ever Sinned, SIN & TONIC and Sinner's Cup: same stack, avatars, Presentation Mode, Sin Alma Radio and haptics.

## How it plays

1. 2 to 12 players join a 4-letter room on their own phones and pick one of the 16 Sin Alma avatars.
2. **The test:** everyone answers 42 short statements on a 7-step scale from "absolutely not" to "absolutely" (about 3 minutes).
   The answers score 21 categories in percent (Dominant, Submissive, Switch, Sadist, Masochist, Brat, Brat Tamer, Rigger, Rope Bunny,
   Exhibitionist, Voyeur, Primal Hunter, Primal Prey, Owner, Pet, Degrader, Degradee, Daddy / Mommy, Experimentalist, Non-Monogamist, Vanilla).
   The idea comes from the classic online BDSM test; statements and categories here are our own and much shorter.
3. **Rounds** (8 by default): a category is drawn, everyone guesses who in the room scored highest (voting for yourself is allowed).
4. **Reveal:** everyone's percentage for that category, the winner gets a crown. Right guess = 1 point, wrong guess = 1 sip.
   Nobody guessed the winner = the winner drinks 2 ("undercover sinner").
5. **Final:** Mind Reader (most right guesses), Most Suspected, Undercover Sinner, Thirstiest, the room's vibe (averages).
   Every phone shows its own full result. Only that player ever sees it.

Privacy: answers and full results go only to their owner. The room (and the TV) only sees the percentages of the drawn categories,
after the reveal. In a rematch the test is kept (players can retake it in the lobby). Late joiners take the test while the others play
and join from the next round. If the test timer runs out, missing answers count as neutral.

## How it works

- **Cloudflare Worker** (`src/worker.ts`) serves the app from `public/` and routes the API.
- **Room** Durable Object (`src/room.ts`), one per room code: players, test answers, rounds, guesses, sips. Scoring in `profile()`.
  Every phase has a timer (DO alarm), so a game never gets stuck. Rooms delete themselves 3 hours after the last activity.
- **Content** Durable Object (`src/content.ts`): one global SQLite table `items` (kind = category | statement) plus settings.
  Seeded once from `src/seed.ts`. A statement has weights per category (`dominant:2, vanilla:-1`): positive = agreeing counts,
  negative = disagreeing counts. Later changes to the live database go into `contentUpdates()`.
- **Admin** at `/admin` (password = secret `ADMIN_TOKEN`): edit statements, weights, categories, sips, timers and rounds.
- **Art:** logo `npm run art` (`scripts/logo.mjs`, Cormorant Garamond Light outlines from `scripts/logo/text-paths.py`, SIL OFL).
  Backgrounds are Canva AI photos (`public/img/room*.webp` pink suite for home/lobby/final, `public/img/bed*.webp` rumpled bed
  while testing and guessing). Full-size sources live in the Sin Alma project files (sin-alma-store/kinkrank/).
- **Presentation Mode:** open `/?present` or the TV chip in the lobby. Shows test progress, the category, who has guessed, the animated reveal.

## Develop

```sh
npm install
echo 'ADMIN_TOKEN=dev-admin' > .dev.vars
npm run dev                 # http://localhost:8787 and /admin
npm run simulate            # plays full games (2, 3, 5 players, plus a straggler + a late joiner) and checks scoring + privacy
```

## Deploy

Cloudflare dashboard > Workers & Pages > Create > Import a repository > pick this repo (build command empty,
deploy command `npx wrangler deploy`). Then Settings > Variables and Secrets > add secret `ADMIN_TOKEN`.
Free plan is enough (SQLite Durable Objects are included).

## Releasing

Bump `BUILD` in `src/build.ts`, `public/app.js` and the `?v=` in `public/index.html` (same value) on every
release that changes the client or the room state. Open tabs reload themselves, old rooms reset to their lobby.

## Look: Sin Alma Game Kit

The shared look (buttons, glass cards, lobby, awards, radio, sounds) comes from the
[Sin Alma Game Kit](https://github.com/djsinalma/sin-alma-game-kit), copied into `public/kit/` (see `public/kit/KIT.json`).
Don't edit `public/kit/` here: change the kit, then run `node ../sin-alma-game-kit/scripts/sync.mjs .` in this repo.
`public/style.css` holds only the Kink Rank skin (silver accent, serif headlines, darkroom glass) and the game's own screens.
