# Sprite sheet cutter

Turns a fighter's labelled sprite sheets (several poses per image, on a flat magenta or green background, with black label boxes, divider lines and frame numbers) into one transparent PNG per frame, named the way the game expects.

```bash
pip install numpy scipy pillow
python3 tools/cut-sheets/cut_sheets.py tools/cut-sheets/mohawk-man.json --preview /tmp/preview
```

- **Input:** the sheets, in the folder the layout file names (`sheetsDir`). Raw art lives under `art-src/`, which git ignores (spec section 13: only processed assets are committed).
- **Output:** `<outDir>/<frame>.png` plus `frames.json`, which records the source sheet, label, cut rectangle, scale and floor line of every frame, and its `anchor`: the pixel that goes on the fighter's position. x is the centre of the black belt (found as the largest thick dark area), which marks where the body is in every pose, so the drawn body stays over the game's collision boxes; y is the bottom of the figure.
- **`--preview`:** writes one contact sheet per input sheet, every frame on a checkerboard with its name, for a quick visual check.

What it does to each sheet:
1. Removes the background, keeping soft edges and unmixing the background color from the outlines.
2. Removes divider lines (even slightly slanted ones), label boxes and frame numbers.
3. Splits sprites that touch each other, using the frame numbers to know how many are there.
4. Joins loose pieces such as dizzy stars to the nearest sprite.
5. Names the sprites left to right from the layout file and checks that the counts match.
6. Scales each sheet so the fighter is the same size everywhere (`sameSizeAs` in the layout file: frames in the same pose as `idle_01` or `crouch_02`), then applies any size fixes (below).

## Layout file

Each sheet lists its rows top to bottom. Each row lists its labelled groups left to right as `[file name, frame count, label on the sheet]`. A count of `0` saves a single frame with no `_NN` number. A sheet with `"outDir"` writes into that subfolder, used here for an alternate version of a sheet.

Matching heights can't tell a big figure in a deep, wide stance from a normal one standing taller, so some sheets come out too large. `"sizeFix"` on a sheet, and `"groupSizeFix"` for one animation (e.g. `"crouch": 0.92`), multiply the size after the height match. Set them by lining frames up with `idle_01` and comparing head sizes. For Mohawk Man: sheet 4 (jumping attacks, throw) ×0.82, sheet 6 (block, hit, knockdown, dizzy) ×0.87, sheets 7 and 8 (Mohawk Ram, Rising Chop) ×0.80, crouch ×0.92 (which also sizes the crouching attacks, matched to `crouch_02`).

## Mohawk Man

Cut from 8 sheets on 2026-12-05 into `public/assets/fighters/mohawk-man/`: 102 frames, plus 11 alternates in `alt/`. Sheets 7 and 8 both show Mohawk Ram and Rising Chop. Sheet 8 is used (its labels match the other sheets), and sheet 7's version is kept in `alt/`.

| Sheet label | Files |
|---|---|
| Reference (front, side, back) | `reference-front`, `reference-side`, `reference-back` |
| Intro 1–4, Victory 1–3, Lose 1 | `intro_01`–`04`, `win_01`–`03`, `lose_01` |
| Idle, Walk, Crouch, Jump, Jump Flip | `idle_01`–`03`, `walk_01`–`04`, `crouch_01`–`02`, `jump_01`–`03`, `jump-flip_01`–`02` |
| Standing Punch / Strong Punch / Chop | `stand-light-punch_01`–`04`, `stand-medium-punch_01`–`03`, `stand-heavy-punch_01`–`03` |
| Standing Kick / Strong Kick / Roundhouse Kick | `stand-light-kick_01`–`04`, `stand-medium-kick_01`–`03`, `stand-heavy-kick_01`–`03` |
| Crouching Punch / Strong Punch | `crouch-light-punch_01`–`03`, `crouch-medium-punch_01`–`03` |
| Crouching Kick / Strong Kick | `crouch-light-kick_01`–`03`, `crouch-medium-kick_01`–`03` |
| Jumping Punch / Chop | `jump-punch_01`–`03`, `jump-heavy-punch_01`–`02` |
| Jumping Kick / Strong Kick | `jump-kick_01`–`03`, `jump-heavy-kick_01`–`03` |
| Throw Start 1–2, Execute 1–2, End 1 | `throw_01`–`05` |
| Block, Block Hit | `block-stand_01`–`02`, `block-hit_01` |
| Hit Light, Hit Heavy | `hit-light_01`–`02`, `hit-heavy_01`–`03` |
| Knockdown, Get Up, Downed | `knockdown_01`–`03`, `getup_01`–`03`, `downed_01` |
| Stun | `dizzy_01`–`03` (the stars are part of the frames) |
| Mohawk Ram, Rising Chop | `mohawk-ram_01`–`06`, `rising-chop_01`–`05` |

"Strong" is the medium strength and "Chop" or "Roundhouse" the heavy one, following the brief's flavor note that his heavy punches are karate chops.

**Not drawn yet**, compared with `docs/image-model-brief.md`:
- Crouching heavy punch (uppercut) and crouching heavy kick (sweep)
- Crouching block and crouching hit
- Karate Wave (`karate-wave_01`–`02`) and its fireball (`karate-wave-fx_01`–`02`)
- The super, Thousand Chops (`super_01`–`04`)
- Portrait

Some names differ from the brief's frame list because the art has different groups: `hit-light`/`hit-heavy` instead of `hit-high`, `getup_01`–`03` instead of `knockdown_03`–`04`, plus `block-hit` and `downed`. The art import in Milestone 3 should follow these files.

### In the game

The game loads `frames.json` and draws these sprites in place of the placeholder figure (`src/render/sprites.ts`). Which frame shows when is decided in `src/render/poses.ts` (actions such as walking, getting hit or getting up) and `src/render/art/mohawk-man.ts` (which frames play during each move's startup, active and recovery). Frames not drawn yet borrow a stand-in pose, listed in that file:

| Not drawn yet | Stand-in |
|---|---|
| Crouching heavy punch | `rising-chop_02`, `rising-chop_03`, then `crouch-medium-punch_01` |
| Crouching heavy kick | the crouching medium kick |
| Crouching block / hit | `crouch_02` / `crouch_01` |
| Karate Wave | `stand-heavy-punch_02`, `_03` (the fireball is still drawn by code) |
| Thousand Chops | `win_02`, then the chop and the strong punch alternating |

When the real frames arrive, cut them with this tool and they replace the stand-ins automatically.

# Panel sheet cutter

Some sheets come as framed panels instead: a dark background, each animation in its own panel with a glowing magenta border and a title bar. `cut_panels.py` cuts those.

```bash
python3 tools/cut-sheets/cut_panels.py tools/cut-sheets/legament.json --preview /tmp/preview
```

What it does to each sheet:
1. Finds the panels: dark areas walled in by the magenta borders, in reading order (top to bottom, then left to right).
2. Finds the figures in each panel, ignoring small labels such as "LIGHT (1–3)". Two figures that touch are split at the thinnest point between them, and any piece left on the wrong side (a foot or fist reaching across) goes back to the figure it is attached to.
3. Cuts each figure out of the dark background, keeping its black outline and any effects drawn with it (fire, water, lightning, vines). A sheet with `"dropDetached"` drops loose pieces, such as the "impact" lines beside a fighter getting hit.
4. Scales and anchors like `cut_sheets.py`: `sameSizeAs`, then `sizeFix` and `groupSizeFix`. The anchor's x is the densest column of the body itself, leaving out the cape, fur and effect colours; `"anchorX"` can override it for one frame (a fraction of the frame's width).

The layout lists each sheet's panels in reading order, and each panel's groups left to right as `[file name, frame count]`. `{ "skip": true }` ignores a panel (e.g. an icon), and `"outDir"` on a panel saves it as an alternate.

## Legament

Cut from 6 panel sheets on 2026-12-21 into `public/assets/fighters/legament/`: 84 frames and 4 reference views, plus 6 alternates in `alt/`. Sheets 1 and 2 (wide) repeat the reference, intro and victory art of sheet 3 and are not used. Sizes were matched with `idle_01` by template-matching his crown: victory ×0.9, standing and crouching attacks ×1.05, specials ×0.93.

| Sheet | Files |
|---|---|
| Reference, Intro 1–4, Victory 1–3 | `reference-front`, `reference-side`, `reference-back`, `reference-side-2`, `intro_01`–`04`, `win_01`–`03` |
| Idle, Walk, Crouch, Jump, Jump Flip | `idle_01`–`03`, `walk_01`–`04`, `crouch_01`–`02`, `jump_01`–`03`, `jump-flip_01`–`02` |
| Standing punches / kicks | `stand-light-punch_01`–`03`, `stand-medium-punch_01`–`03`, `stand-heavy-punch_01`–`03`, `stand-light-kick_01`–`02`, `stand-medium-kick_01`–`02`, `stand-heavy-kick_01`–`03` |
| Crouching punches / kicks | `crouch-light-punch_01`–`02`, `crouch-medium-punch_01`–`02`, `crouch-heavy-punch_01`–`02`, `crouch-light-kick_01`–`02`, `crouch-medium-kick_01`–`02`, `crouch-heavy-kick_01`–`03` |
| Jumping attacks, Throw | `jump-punch_01`–`02`, `jump-kick_01`–`02`, `jump-heavy-kick_01`–`03`, `throw_01`–`03` (a second set of jumping attacks is in `alt/`) |
| Hit high / low, Block, Knockdown, Get up | `hit-high_01`–`02`, `hit-low_01`–`02`, `block-stand_01`–`02`, `knockdown_01`–`03`, `getup_01`–`03` |
| Elemental specials | `fire-chop_01`–`03`, `water-wave_01`–`03`, `bolt-strike_01`–`03`, `vine-grasp_01`–`03` (the effects are part of the frames) |

**Not drawn yet** (stand-ins are listed in `src/render/art/legament.ts`): dizzy, lose, jumping heavy punch, crouching block and block hit, the super (Elemental Storm plays the four element frames), and a portrait. His normals use hitboxes measured from this art (`normalHitboxes` in `src/fighters/legament.ts`), because his arms and legs reach less far than the shared template's.

## Row sheets (`cut_rows.py`)

For one large flat-magenta image with many labelled rows, every figure standing clear of its neighbours on its own flat black floor shadow:

```bash
python3 tools/cut-sheets/cut_rows.py tools/cut-sheets/blackblood.json --preview /tmp/preview
```

It removes the floor shadow under standing figures (the game draws its own), gives loose drips to the nearest figure, and anchors on the middle of the planted feet, or of the trousers in the air. The layout file's `note` explains its settings.

## Blackblood

Cut from the full sheet of `ooze_fighter_high_res_sections.zip` on 2026-12-28 into `public/assets/fighters/blackblood/`: 91 frames. The sheet draws him at different sizes from row to row (`sizeFix`, ×0.86 to ×1.21), measured by template-matching his head and front foot against `idle_01`.

**Not drawn yet** (stand-ins are in `src/render/art/blackblood.ts`): standing kicks (his jumping kicks, which stand on one foot, play instead), standing medium punch (the ooze hook of his uppercut), light and medium crouching kicks (the low leg of his sweep), crouching heavy punch (his uppercut), crouching block and hit, dizzy, lose, and a portrait.
