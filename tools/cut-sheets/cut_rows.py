#!/usr/bin/env python3
"""Cut a fighter's *row* sprite sheet into one transparent PNG per frame.

Usage (from the repository root):
    python3 tools/cut-sheets/cut_rows.py tools/cut-sheets/blackblood.json [--preview DIR]

A row sheet is one large flat magenta image: rows of labelled actions (black boxes with
white text), every figure standing clear of its neighbours, with a flat black shadow on
the floor under each one. This tool:
  1. finds every separate shape and sorts them into labels, floor shadows, figures and
     loose bits (drips), which go to the nearest figure,
  2. names the figures from the layout, row by row, left to right,
  3. removes the shadow under standing figures, keeping the outline of the feet
     (frames listed in "keepFloor" keep it: a splash or puddle that is part of the art),
  4. scales the frames ("scale" for all, "sizeFix" for single animations or frames), and
  5. anchors each frame: standing, on the middle of the planted feet (under the belt);
     in the air, on the middle of the trousers.
See README.md in this folder.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_sheets import key_alpha, preview, render, scaled  # noqa: E402

EIGHT = np.ones((3, 3), bool)
SHADOW_BAND = 24    # rows at the bottom of a standing figure where its floor shadow is
OUTLINE = 9         # thickness of the black outline kept around the feet


def find_shapes(rgb, alpha):
    lab, n = ndi.label(alpha > 0.5, EIGHT)
    shapes = []
    areas = ndi.sum(alpha > 0.5, lab, range(1, n + 1))
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if areas[i - 1] < 60:
            continue
        mask = lab[sl] == i
        px = rgb[sl][mask]
        h, w = mask.shape
        white, dark = (px.min(axis=1) > 200).mean(), (px.max(axis=1) < 60).mean()
        kind = ('label' if h < 110 and w > 250 and white > 0.08 and white + dark > 0.7
                else 'shadow' if h < 45 and w > 100 and w > 6 * h and dark > 0.5
                else 'figure' if areas[i - 1] > 12000 else 'bit')
        shapes.append(dict(id=i, sl=sl, kind=kind, x0=sl[1].start, y0=sl[0].start, x1=sl[1].stop, y1=sl[0].stop))
    return lab, shapes


def gap(a, b):
    """Distance between two shapes' boxes."""
    dx = max(a['x0'] - b['x1'], b['x0'] - a['x1'], 0)
    dy = max(a['y0'] - b['y1'], b['y0'] - a['y1'], 0)
    return (dx * dx + dy * dy) ** 0.5


def drop_shadow(rgb, mask, rows):
    """The figure without the flat shadow under its feet: near the floor, black survives
    only within an outline's width of something coloured."""
    bottom = np.nonzero(mask.any(axis=1))[0].max()
    # Green tells his skin and trousers from the shadow's blurry edge, which is black mixed with magenta.
    coloured = mask & (rgb[..., 1] > 80)
    near = ndi.distance_transform_edt(~coloured) <= OUTLINE
    band = np.zeros_like(mask)
    band[max(0, bottom - rows):] = True
    out = mask & (~band | near)
    lab, n = ndi.label(out, EIGHT)          # scraps of shadow left on their own
    if n > 1:
        sizes = ndi.sum(out, lab, range(1, n + 1))
        out &= np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s > 150])
    return out


def body_x(rgba, airborne):
    """x of the body: on the ground the middle of the planted feet, which is under the belt
    knot and doesn't slide between frames; in the air the middle of the trousers."""
    a = rgba[..., 3] > 128
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    three = np.ones((3, 3), bool)
    if airborne:
        trousers = ndi.binary_opening(a & (r > 170) & (b > 125) & (r - b < 85) & (g > 140), three)
        return float(np.median(np.nonzero(trousers)[1])) if trousers.sum() > 200 else None
    skin = ndi.binary_opening(a & (r > 150) & (r - b > 95), three)
    rows = np.nonzero(a.any(axis=1))[0]
    skin[:int(rows.max() - 0.16 * np.ptp(rows))] = False
    if skin.sum() < 30:
        return None
    xs = np.nonzero(skin)[1]
    return float(np.percentile(xs, 1) + np.percentile(xs, 99)) / 2


def ball_centre(rgba):
    """The middle of a projectile's round head: the point deepest inside the shape."""
    depth = ndi.distance_transform_edt(np.pad(rgba[..., 3] > 128, 1))[1:-1, 1:-1]
    y, x = np.unravel_index(int(np.argmax(depth)), depth.shape)
    return [int(x), int(y)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('layout', type=Path)
    ap.add_argument('--preview', type=Path, help='write a contact sheet per row here')
    args = ap.parse_args()
    repo = Path(__file__).resolve().parents[2]
    layout = json.loads(args.layout.read_text())
    out_root = repo / layout['outDir']
    rgb = np.asarray(Image.open(repo / layout['sheet']).convert('RGB')).astype(np.float64)
    alpha, bg = key_alpha(rgb)
    lab, shapes = find_shapes(rgb, alpha)

    figures = [s for s in shapes if s['kind'] == 'figure']
    for bit in (s for s in shapes if s['kind'] == 'bit'):
        home = min(figures, key=lambda f: gap(bit, f))
        if gap(bit, home) <= 130:
            home.setdefault('bits', []).append(bit)
        else:
            print(f'  dropped a loose piece at x={bit["x0"]}, y={bit["y0"]}')

    # Each figure belongs to the last label row above its feet.
    tops = []
    for s in sorted((s for s in shapes if s['kind'] == 'label'), key=lambda s: s['y0']):
        if not tops or s['y0'] - tops[-1] > 100:
            tops.append(s['y0'])
    if len(tops) != len(layout['rows']):
        sys.exit(f'found {len(tops)} rows of labels, layout lists {len(layout["rows"])}')

    shadow_rows = layout.get('shadowRows', {})
    keep_floor, size_fix, anchor_x = set(layout.get('keepFloor', [])), layout.get('sizeFix', {}), layout.get('anchorX', {})
    manifest = {'fighter': layout['fighter'],
                'note': 'rect is where the frame was cut from the sheet, before scaling by scale. '
                        "anchor is the point [x, y] in the saved image that goes on the fighter's position: "
                        'x is the middle of the planted feet (of the trousers in the air), y the floor (the lowest point in the air). For effects (-fx) it is '
                        'the middle of the projectile.',
                'frames': {}}
    out_root.mkdir(parents=True, exist_ok=True)
    done = []
    for row, groups in enumerate(layout['rows']):
        names = [n for g in groups for n in ([g] if isinstance(g, str) else [f'{g[0]}_{i:02d}' for i in range(1, g[1] + 1)])]
        mine = sorted((f for f in figures if sum(t < f['y1'] - 60 for t in tops) - 1 == row), key=lambda f: f['x0'])
        if len(mine) != len(names):
            sys.exit(f'row {row + 1}: found {len(mine)} figures, layout lists {len(names)}')
        for name, f in zip(names, mine):
            parts = [f, *f.get('bits', [])]
            y0, y1 = max(0, min(p['y0'] for p in parts) - 8), max(p['y1'] for p in parts) + 8
            x0, x1 = max(0, min(p['x0'] for p in parts) - 8), max(p['x1'] for p in parts) + 8
            box = (slice(y0, y1), slice(x0, x1))
            whole = np.isin(lab[box], [p['id'] for p in parts])
            effect = '-fx_' in name
            airborne = any(s['kind'] == 'shadow' and s['x0'] < f['x1'] and s['x1'] > f['x0']
                           and 0 <= s['y0'] - f['y1'] < 400 for s in shapes)
            own = whole if effect or airborne or name in keep_floor else drop_shadow(rgb[box], whole, shadow_rows.get(name, SHADOW_BAND))
            others = (alpha[box] > 0.5) & ~own
            img, rect = render(rgb[box], alpha[box], bg, dict(mask=own), own | others, np.zeros_like(own))
            anim = name.rsplit('_', 1)[0]
            k = layout['scale'] * size_fix.get(name, size_fix.get(anim, 1.0))
            img = scaled(img, k)
            px = np.asarray(img)
            floor = int(np.nonzero((px[..., 3] > 128).any(axis=1))[0].max()) + 1
            if name in keep_floor:
                floor -= round(10 * k)      # his feet are in the splash, not under it
            if effect:
                at = ball_centre(px)
            else:
                x = anchor_x[name] * img.width if name in anchor_x else body_x(px, airborne)
                if x is None:
                    print(f'  {name}: no feet found, using the middle; set "anchorX" for it')
                    x = img.width / 2
                at = [int(round(x)), floor]
            img.save(out_root / f'{name}.png', optimize=True)
            manifest['frames'][name] = dict(file=f'{name}.png', rect=[x0 + rect[0], y0 + rect[1], rect[2], rect[3]],
                                            scale=round(k, 4), size=[img.width, img.height], anchor=at)
            done.append(dict(name=name, img=img, row=row))
    (out_root / 'frames.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Wrote {len(done)} frames to {out_root.relative_to(repo)}')
    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
        for row in range(len(layout['rows'])):
            preview([d for d in done if d['row'] == row], f'row {row + 1}', args.preview / f'row{row + 1}.png')


if __name__ == '__main__':
    sys.exit(main())
