# Stage builder

Turns a stage's asset overview picture into the layers the game draws (`src/render/stage.ts`).

```bash
pip install numpy scipy pillow
python3 tools/build-stage/diner_street.py
```

- **Input:** `art-src/stages/diner-street/overview.webp` (git ignores `art-src/`).
- **Output:** `public/assets/stages/diner-street/`: the images, and `stage.json` with where each goes. The script's notes say what each file is.

**For the next stage**, the ideal art is separate images rather than one overview:
- The background at **1920 x 720** (or twice that, 3840 x 1440), with nothing cropped at the sides. Fighters stand 80 units above the bottom edge.
- Anything that moves on its own transparent image, drawn once and whole: the game does the moving. Frame-by-frame art is only needed for things that change shape, such as the diners.

Diner Street's background is only 870 pixels wide in the overview, so it looks a little soft, and it is narrowed by about 15% because it was drawn wider than the stage.
