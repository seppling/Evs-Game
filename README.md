# Evs-Game

An original 2D fighting game for friends and family, in the spirit of early-90s arcade fighters. It runs in a web browser: open the link, plug in two controllers, and fight, or play on a phone against the computer. Eight fighters are designed by our head character designer; the first two are playable now. Mohawk Man is drawn from his finished art; Spin Kicker is still a placeholder figure until hers is done.

## How to play

1. Open the game link (GitHub Pages, see below), or run it locally with `npm run dev`.
2. On the title screen, pick the fighters and the opponent: the **CPU** (Easy, Medium or Hard) or **Player 2**. Each player with a controller presses **Start** to join. The first controller to join is Player 1; a second controller joining makes Player 2 a person. (Players on the keyboard don't need to join.)
3. Press **FIGHT!** (or **Start**, or **Enter**).
4. **Start** pauses. After a match, press **Start** or **Rematch**, or **Menu** to change fighters.

The game remembers your last choices. **Keys:** **F1** shows hitboxes and frame info. **F** toggles fullscreen (between rounds). The game also pauses if the tab is hidden or a controller is unplugged.

### On an iPhone or iPad

Open the game link in Safari and turn the phone sideways (upright works too: the controls go under the picture).

- **For full screen:** tap **Share**, then **Add to Home Screen**, and start the game from its icon. It then runs like an app, without Safari's bars.
- **Left thumb:** the stick. Put your thumb down anywhere on the left side and slide; it follows your thumb.
- **Right thumb:** six attack buttons (punches on top, kicks below, light to heavy from left to right), plus **Throw** and **Special**. You can slide from one button to the next.
- **II** (top left) pauses.
- On a touch screen the game starts against the CPU on Easy, with **Easy specials** on, so Special plus a direction does the special moves. Turn it off on the title screen to use the classic motions.
- A Bluetooth controller works too: press its Start on the title screen to join.

### Controls

| | Gamepad (standard layout) | Keyboard P1 | Keyboard P2 |
|---|---|---|---|
| Move / jump / crouch | D-pad or left stick | W A S D | Arrow keys |
| Light / Medium / Heavy Punch | X / Y / RB | U / I / O | Numpad 4 / 5 / 6 |
| Light / Medium / Heavy Kick | A / B / RT | J / K / L | Numpad 1 / 2 / 3 |
| Throw (same as Light Punch + Light Kick) | LT | H | Numpad 0 |
| Easy Special | LB | Y | Numpad 7 |
| Start | Start | Enter | Numpad Enter |

Hold **away** from your opponent to block. Crouch-block (down-away) stops low attacks; stand-block stops jumping attacks and overheads.

### Moves

Inputs are written for a fighter facing right (↓↘→ = quarter-circle forward). **P** = any punch, **K** = any kick; Light, Medium and Heavy change speed, distance and damage.

| Fighter | Move | Input | Easy mode |
|---|---|---|---|
| Mohawk Man | Karate Wave (fireball, one at a time) | ↓↘→ + P | Special |
| | Mohawk Ram (headfirst charge) | ↓↙← + P | Special + → |
| | Rising Chop (anti-air, invincible start) | →↓↘ + P | Special + ↓ |
| | **Super:** Thousand Chops | ↓↘→↓↘→ + P | Special + Heavy |
| Spin Kicker | Tornado Kick (several hits) | ↓↘→ + K | Special |
| | Cartwheel (passes through fireballs) | ↓↙← + K | Special + → |
| | Handspring Heel (overhead: block standing) | →↓↘ + K | Special + ↓ |
| | **Super:** Human Tornado | ↓↘→↓↘→ + K | Special + Heavy |

- **Supers** need a full meter (the blue bar at the bottom). It fills as you attack and as you take damage, and it carries over between rounds.
- **Throws:** Light Punch + Light Kick together when close (hold back to throw backwards). Press the same to break a throw right after you're grabbed: "ESCAPE!".
- **Combos:** light attacks chain into each other, and light and medium attacks cancel into specials when they connect. Damage scales down the longer a combo goes.
- **Dizzy:** take too many hits quickly and your fighter sees stars. Mash buttons and wiggle the stick to recover sooner.

### Easy mode

On the title screen, tap **Easy specials**, or each player can press their **Special** button (LB / Y / Numpad 7), to turn Easy mode on or off. In Easy mode, Special plus a direction fires a special move and Special + a Heavy button fires the super. The regular inputs still work too. Easy-mode specials do 85% damage, so it stays fair.

### The CPU

The CPU sends the same controller input a person would, motions and all, and sees what you do a little late, like a person reacting. **Easy** reacts slowly and rarely blocks; **Medium** blocks and anti-airs about half the time and does some combos; **Hard** reacts fast and punishes mistakes.

## Development

```bash
npm install
npm run dev         # local dev server
npm test            # unit tests (Vitest)
npm run typecheck   # TypeScript
npm run build       # production build into dist/
npm run e2e         # browser smoke test (Playwright)
```

**Quick-setup URL parameters** (handy for testing): `?p1=spin-kicker&p2=mohawk-man&time=30&rounds=3&cpu=hard`
- `p1`, `p2`: `mohawk-man` or `spin-kicker`
- `time`: round timer in seconds, 1–99, or `none`
- `rounds`: round wins needed, 1–3
- `easy`: `1`, `2` or `12` turns on Easy mode for those players, `0` turns it off for both
- `cpu`: `easy`, `medium` or `hard` makes Player 2 the CPU; `off` makes Player 2 a person
- `touch`: `1` shows the touch controls (handy on a desktop browser in phone mode), `0` hides them

Anything invalid falls back to the remembered choice, then the default. Press **F1** during a fight to see hitboxes. `npm run e2e` also plays the game on an emulated iPhone (touch events, phone screen) in Chromium; real-device testing in Safari is still worth doing after changes to the controls.

### Fighter art

A fighter's art goes through two steps, both run by hand when the art changes:

1. `tools/cut-sheets` cuts the labelled sprite sheets into one PNG per frame in `public/assets/fighters/<id>/` (see its README).
2. `python3 tools/pack-atlas/pack_atlas.py <id>` packs those frames into `atlas.webp` (about 1 MB for Mohawk Man, one download) and writes `src/render/art/<id>-atlas.ts` with each frame's place in the atlas and the point that sits on the fighter's position.

`src/render/art/<id>.ts` says which frames each move shows: one list per move frame, spread over its ticks, so the most extended pose lines up with the hitbox. Moves with no art yet borrow the nearest drawn pose. A fighter with no art file is drawn as placeholder shapes. In a mirror match, Player 2's hair and wraps turn blue.

## Publishing

Every push to `main` runs the tests and deploys to GitHub Pages. The repository's **Settings → Pages → Source** must be set to **GitHub Actions** (one time).

## Documents

- [Game design spec](docs/superpowers/specs/2026-11-06-evs-game-design.md)
- [Art guide (for the humans)](docs/art-brief.md)
- [Image-model brief (upload this to the image model)](docs/image-model-brief.md)
- [Milestone 1 plan](docs/superpowers/plans/2026-11-06-m1-playable-skeleton.md)
- [Sprite sheet cutter, and which Mohawk Man frames exist](tools/cut-sheets/README.md)
