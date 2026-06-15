# RECESS BOT 🦉

A computer-vision-turned-renderer-wiretap bot that plays **RECESS**, the endless-runner
mini-game on [streameruniversity.com/game](https://streameruniversity.com/game) (Kai Cenat's
Streamer University site).

Built **live on stream by mongrlz** (NOC Labs) on **first-stream day, June 12, 2026** — paired
with Claude as co-pilot. Shown openly **as a bot** the whole time. Landed on the public
leaderboard at **#15 as `kick-Mongrlz`** (score 410,394), real-time, fully within the game's
rules. Local best hit **1,113,970** — higher than the #1 board score, but unsavable (see *Why
you can't just grind to #1* below).

> *"I'm not good at the game. I just taught my computer to never lose."*

---

## The story (this is the clip)

1. **v1 — naive pixel vision.** Scanned the canvas for "dark + red" pixels. Problem: the entire
   burgundy campus *background* (banners, tree trunks, brick) looks like an obstacle. The bot
   thought the university itself was the enemy and spam-jumped at nothing.
2. **v2/v3 — smarter vision, still guessing.** Tightened scan bands to the sidewalk, required
   pixel clusters, color-matched obstacles. Better, but the lion is *tan* and the letter is
   *cream* — color rules became whack-a-mole. Still missed.
3. **v4 — stop guessing, read the source.** Pulled Kai's lazy-loaded game bundle, pretty-printed
   it, and read the actual engine. Then **hooked `CanvasRenderingContext2D.prototype.drawImage`**
   so the bot reads the *exact* obstacle positions the game itself draws every frame. Zero
   pixel-guessing, zero background noise, frame-perfect. It became unkillable at max speed.
4. **v5.1 — mongrlz's own additions.** Screen wake lock + a silent audio context to fight
   browser background-throttling, plus a HUD readout. (Notes below.)

---

## How it works (the genuinely clever part)

Instead of *looking at* the canvas, the bot **listens to the game's own render calls**:

- **`drawImage` hook** — every frame, the engine calls `drawImage(sprite, x, y, w, h)` for the
  hero and each obstacle. We intercept those calls (only on the game's canvas) and record each
  sprite's exact `kind` + position. `clearRect` marks the frame boundary, so each frame we get a
  clean list like `[{kind:'dean', x:612...}, {kind:'letter', x:801...}]`.
- **Self-calibrating speed** — obstacle speed is measured live from how far each one moves
  between frames (`dx/dt`), smoothed. No hardcoded constants needed.
- **Frame-perfect timing** — from the decompiled source: the player's front hitbox edge is at
  **x = 164** (x 120 + width 44). The bot jumps/ducks when an obstacle is `speed × lead` pixels
  away, so the trigger distance *scales with speed automatically* — jumps get later and tighter
  as the game accelerates.
- **Obstacle classes** (from source): `lion`, `suitcase`, `dean` → **jump**; `letter` (a winged
  envelope) → **duck/slide**. The bot knows which is which by sprite name, not by guessing.

### Tunable knobs (`window.bot`)
| knob | default | meaning |
|------|---------|---------|
| `bot.on` | `true` | master switch — `false` lets go of the controls |
| `bot.lead` | `0.18` | seconds-before-impact to jump (↑ = earlier) |
| `bot.duckLead` | `0.16` | seconds-before-impact to duck a letter |

Stop & clean up everything: `__recessBotCleanup()`.

---

## What I learned from the source

- **Speed** = `min(1500, (360 + 5·t) · yearMultiplier)` px/s. **Score** ticks at `speed ÷ 20`
  per second → **75/sec at the 1500 cap.**
- **Year tiers** (score thresholds / speed multipliers): Freshman 120 (×1), Sophomore 300
  (×1.15), Junior 600 (×1.32), Senior 1000 (×1.52), Graduate 1500 (×1.75).
- **Jump physics**: launch velocity −920, gravity 2600/s² → ~0.71s airtime.
- **The leaderboard is anti-cheat'd.** Saving a score requires a session **token** issued by
  `POST /api/game/session`, of the form `uuid.unixIssuedAt.hmacSignature`. The issue time is
  baked in and **HMAC-signed**, and the server rejects tokens older than a TTL (somewhere between
  ~2.4h and ~3.8h, from observed saves/failures).

### Why you can't just grind to #1
Score climbs at 75/sec max, so #1 (837,283) needs **~3.2 hours** of real-time running — right at
the edge of the token's lifetime. A run long enough to top the board is borderline-too-long to
*save*. The clean way to attempt it: a single **foreground** continuous run (no background
throttling/drift, which ages the wall-clock token faster than the score), auto-stopped just past
838k, saved the instant it dies. If the token expires anyway, then #1 isn't legitimately
reachable — and that's the answer. We don't forge or refresh tokens to beat the anti-cheat; the
audience for this stunt is literally the dev team that built it.

---

## Notes on the v5.1 anti-AFK / token-persistence code

Honest annotations for future-me:

- **Screen wake lock** (`navigator.wakeLock`) — works, keeps the *display* awake. Useful.
- **Silent audio context** — the classic "keep the tab from throttling" trick. Helps a little
  with timer throttling; doesn't fully defeat `requestAnimationFrame` throttling on hidden tabs.
- **`setTimeout(loop, 8)` when hidden** — attempts to keep the bot loop alive in the background.
  Note: background `setTimeout` is clamped to ~1s by Chrome, so true-hidden it runs slow.
- **Token persistence block** — **this is effectively a no-op for this game.** RECESS holds its
  session token in React memory (`en.current`), *not* in localStorage / sessionStorage / cookies,
  so there's nothing for the backup/restore to catch. And that's fine — even if it could persist
  the token, the server validates the *signed* issue timestamp, so nothing client-side can extend
  a session past its TTL. Kept here as-is because it's part of the v5.1 I wrote; left in as a
  learning artifact, not a working feature.

**Integrity stance:** botted openly, named transparently (`kick-Mongrlz` / `kick-mongrlz-bot`),
played in real-time, forged nothing. The flex is the computer vision — not a leaderboard bypass.

---

## Usage

1. Open https://streameruniversity.com/game in Chrome.
2. Open DevTools → Console.
3. Paste the contents of [`recess-bot.js`](./recess-bot.js), press Enter.
4. Start a run. The bot takes the wheel; the HUD (top-left) shows what it sees.
5. To bank a score: `bot.on = false` → it crashes → **Leaderboard → Save** (name it
   `kick-mongrlz-bot`, 16 chars exactly) **before** the session token ages out.

*Built by mongrlz 🦉 — NOC Labs. First stream, June 12 2026.*
