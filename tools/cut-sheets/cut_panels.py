#!/usr/bin/env python3
"""Cut a fighter's *panel* sprite sheets into one transparent PNG per frame.

Usage (from the repository root):
    python3 tools/cut-sheets/cut_panels.py tools/cut-sheets/legament.json [--preview DIR]

Panel sheets have a dark background with each animation in its own framed panel
(glowing magenta borders, a title bar, sometimes small labels inside). This tool:
  1. finds the panels (dark areas walled in by the magenta frames), in reading order,
  2. finds the figures in each panel (bright shapes; small text labels are ignored),
     splitting any two that touch when the panel should hold more,
  3. cuts each figure out of the dark background (its black outline is kept),
  4. scales every sheet so the fighter is the same size (layout "sameSizeAs", then
     "sizeFix" corrections, as in cut_sheets.py), and anchors each frame on its body.
The layout lists each sheet's panels in reading order; see README.md in this folder.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_sheets import body_column, scaled  # noqa: E402

INK = 60            # brighter than this (max of R, G, B) is part of a figure, not background
MIN_FIGURE = 2500   # bright pixels a figure must have (labels and stray sparks have fewer)
PAD = 2


def masks(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    pink = (r > 90) & (b > 90) & (g < 0.9 * np.minimum(r, b))    # panel frames and title bars
    lo = np.minimum(r, b)
    frame_edge = pink | ((lo > 25) & (g < 0.35 * lo) & (b > 0.6 * r) & (r > 0.6 * b))   # plus their dark magenta edges
    ink = (rgb.max(axis=2) > INK) & ~pink
    return pink, frame_edge, ink


def find_panels(rgb, pink):
    """Dark areas walled in by the frames, sorted top to bottom then left to right."""
    walls = ndi.binary_dilation(pink, np.ones((3, 3), bool))
    lab, _ = ndi.label(~walls)
    panels = []
    for i, sl in enumerate(ndi.find_objects(lab)):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        area = int((lab[sl] == i + 1).sum())
        if area < 12000 or w * h > 0.6 * rgb.shape[0] * rgb.shape[1] or area / (w * h) < 0.75:
            continue
        panels.append((sl[0].start, sl[1].start, lab == i + 1))
    panels.sort(key=lambda p: (p[0] // 40, p[1]))
    return [p[2] for p in panels]


def find_figures(ink, region, want):
    """Figure masks in a panel, left to right; touching figures are split to reach `want`."""
    blob = ndi.binary_dilation(ink & region, np.ones((9, 9), bool)) & region
    lab, n = ndi.label(blob)
    figs = []
    for j in range(1, n + 1):
        m = lab == j
        ys, xs = np.nonzero(m)
        if (ink & m).sum() < MIN_FIGURE or ys.max() - ys.min() < 60:
            continue   # a text label or a stray piece
        figs.append(m)
    while len(figs) < want:
        widest = max(range(len(figs)), key=lambda k: np.ptp(np.nonzero(figs[k])[1]))
        figs[widest:widest + 1] = split_two(ink, figs[widest])
    figs.sort(key=lambda m: np.nonzero(m)[1].min())
    return figs


def split_two(ink, m):
    """Two figures that touch: cut at the thinnest column in the middle of the shape, then
    hand any piece stranded on the wrong side of the cut (a foot or fist reaching across)
    to the figure it is attached to."""
    xs = np.nonzero(m)[1]
    x0, x1 = xs.min(), xs.max()
    mine = ink & m
    cols = mine.sum(axis=0)[x0:x1 + 1].astype(float)
    lo, hi = int(len(cols) * 0.3), int(len(cols) * 0.7)
    cut = x0 + lo + int(np.argmin(np.convolve(cols, np.ones(5) / 5, mode='same')[lo:hi]))
    left, right = m.copy(), m.copy()
    left[:, cut:] = False
    right[:, :cut] = False
    for side, other in ((left, right), (right, left)):
        lab, n = ndi.label(ndi.binary_dilation(mine & side, np.ones((3, 3), bool)) & side)
        if n < 2:
            continue
        sizes = ndi.sum(lab > 0, lab, range(1, n + 1))
        for k in range(n):
            piece = lab == k + 1
            touches_cut = piece[:, max(0, cut - 2):cut + 2].any()
            if sizes[k] < 0.25 * sizes.max() and touches_cut:
                side &= ~piece
                other |= piece
    return [left, right]


def cut_out(rgb, ink, pink, fig, drop_detached):
    """The figure as RGBA, cropped: bright pixels plus the black outline around them."""
    mine = ink & fig
    if drop_detached:   # e.g. "impact" lines drawn beside a figure getting hit
        lab, n = ndi.label(ndi.binary_dilation(mine, np.ones((3, 3), bool)))
        sizes = ndi.sum(mine, lab, range(1, n + 1))
        mine &= np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s >= 0.15 * sizes.max()])
    solid = ndi.binary_closing(mine, np.ones((5, 5), bool))
    holes = ndi.binary_fill_holes(solid) & ~solid
    lab, n = ndi.label(holes)
    small = np.isin(lab, [k + 1 for k, s in enumerate(ndi.sum(holes, lab, range(1, n + 1))) if s < 300])
    solid = ndi.binary_dilation(solid | small, np.ones((5, 5), bool)) & ~pink   # keep the outline, not the panel frame
    alpha = ndi.gaussian_filter(solid.astype(float), 0.6)
    ys, xs = np.nonzero(solid)
    y0, y1 = max(0, ys.min() - PAD), min(rgb.shape[0], ys.max() + 1 + PAD)
    x0, x1 = max(0, xs.min() - PAD), min(rgb.shape[1], xs.max() + 1 + PAD)
    a = np.clip(alpha[y0:y1, x0:x1] * 255, 0, 255)
    rgba = np.dstack([rgb[y0:y1, x0:x1], a]).round().astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA'), (int(x0), int(y0), int(x1 - x0), int(y1 - y0))


def anchor(rgba, overrides_x=None):
    """[x, floor y]: x is the densest column of the body itself (the cape and fur trail
    behind the body and special effects reach out in front, so those colours are left
    out); y is the bottom of the figure."""
    a = rgba[..., 3] > 128
    rgb = rgba[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    cape = (r > 150) & (g < 0.75 * r) & (b < 0.6 * r)
    fur = (rgb.min(axis=2) > 170)
    water_or_lightning = (b > 180) & (g > 150)      # lighter than his blue armour
    vines = (g > r + 30) & (g > b + 30)
    body = a & ~cape & ~fur & ~water_or_lightning & ~vines
    rows = np.nonzero(a.any(axis=1))[0]
    x = overrides_x if overrides_x is not None else body_column((body * 255).astype(np.uint8), window=31)
    return [int(round(x)), int(rows.max()) + 1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('layout', type=Path)
    ap.add_argument('--preview', type=Path, help='write a contact sheet per sheet here')
    args = ap.parse_args()
    repo = Path(__file__).resolve().parents[2]
    layout = json.loads(args.layout.read_text())
    sheets_dir, out_root = repo / layout['sheetsDir'], repo / layout['outDir']

    cut = []
    for sheet in layout['sheets']:
        rgb = np.asarray(Image.open(sheets_dir / sheet['file']).convert('RGB')).astype(np.int32)
        pink, frame_edge, ink = masks(rgb)
        panels = find_panels(rgb, pink)
        if len(panels) != len(sheet['panels']):
            sys.exit(f'{sheet["file"]}: found {len(panels)} panels, layout lists {len(sheet["panels"])}')
        print(f'Cutting {sheet["file"]}')
        for region, spec in zip(panels, sheet['panels']):
            if spec.get('skip'):
                continue
            names = [n if count == 0 else f'{n}_{i:02d}' for n, count in spec['groups'] for i in range(1, max(count, 1) + 1)]
            figs = find_figures(ink, region, len(names))
            if len(figs) != len(names):
                sys.exit(f'{sheet["file"]}: a panel has {len(figs)} figures, layout lists {len(names)} ({names})')
            for name, fig in zip(names, figs):
                img, rect = cut_out(rgb, ink, frame_edge, fig, sheet.get('dropDetached', False))
                cut.append(dict(name=name, sheet=sheet['file'], outDir=spec.get('outDir', ''), img=img, rect=rect))

    # Same size on every sheet: matching poses against a target, then measured corrections.
    def height(f):
        return f['img'].height - 2 * PAD
    sheet_fix = {sh['file']: sh.get('sizeFix', 1.0) for sh in layout['sheets']}
    group_fix = layout.get('groupSizeFix', {})
    main_frames = {f['name']: f for f in cut if not f['outDir']}
    factors = {}
    for sheet in layout['sheets']:
        mine = {f['name']: f for f in cut if f['sheet'] == sheet['file'] and not f['outDir']}
        ratios = []
        for target, poses in layout['sameSizeAs'].items():
            ratios = [height(main_frames[target]) / height(mine[n]) for n in poses if n in mine]
            if ratios:
                break
        factors[sheet['file']] = (float(np.median(ratios)) if ratios else 1.0) * sheet_fix[sheet['file']]
        print(f'  {sheet["file"]}: scale {factors[sheet["file"]]:.3f}')

    overrides = layout.get('anchorX', {})
    manifest = {'fighter': layout['fighter'],
                'note': 'rect is where the frame was cut from its sheet, before scaling by scale. '
                        "anchor is the point [x, y] in the saved image that goes on the fighter's position: "
                        'x is the body (or a layout override), y the bottom of the figure.',
                'frames': {}}
    for f in cut:
        k = factors[f['sheet']] * group_fix.get(f['name'].rsplit('_', 1)[0], 1.0)
        f['img'] = scaled(f['img'], k)
        out = out_root / f['outDir'] / f'{f["name"]}.png'
        out.parent.mkdir(parents=True, exist_ok=True)
        f['img'].save(out, optimize=True)
        key = f'{f["outDir"]}/{f["name"]}' if f['outDir'] else f['name']
        ov = overrides.get(key)
        manifest['frames'][key] = dict(
            file=str(out.relative_to(out_root)), sheet=f['sheet'], rect=list(f['rect']), scale=round(k, 4),
            size=[f['img'].width, f['img'].height],
            anchor=anchor(np.asarray(f['img']), None if ov is None else ov * f['img'].width))
    (out_root / 'frames.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Wrote {len(cut)} frames to {out_root.relative_to(repo)}')

    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
        for sheet in layout['sheets']:
            frames = [f for f in cut if f['sheet'] == sheet['file']]
            if not frames:
                continue
            cw, ch = max(f['img'].width for f in frames) + 16, max(f['img'].height for f in frames) + 30
            cols = min(len(frames), 7)
            sheet_img = Image.new('RGB', (cols * cw, ((len(frames) + cols - 1) // cols) * ch), (90, 90, 90))
            d = ImageDraw.Draw(sheet_img)
            for i, f in enumerate(frames):
                x, y = (i % cols) * cw + 8, (i // cols) * ch + 22
                sheet_img.paste(f['img'], (x, y), f['img'])
                d.text((x, y - 16), f['name'], fill=(255, 255, 0))
            sheet_img.save(args.preview / (Path(sheet['file']).stem + '.png'))


if __name__ == '__main__':
    sys.exit(main())
