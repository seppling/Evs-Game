import type { FighterArt } from './animation';

/**
 * How strongly a pixel counts as accent red (hair, wrist wraps), 0..1. Those reds have almost no green; skin and
 * its shading, even when deep orange, have plenty. Dark pixels are left alone so outlines and shading lines stay.
 */
export function accentWeight(r: number, g: number): number {
  const lowGreen = Math.min(1, Math.max(0, (0.2 - g / Math.max(r, 1)) / 0.1));
  const bright = Math.min(1, Math.max(0, (r - 110) / 40));
  return lowGreen * bright;
}

/** Second-player colours: turns the accent reds blue by swapping red and blue, in place on RGBA data. */
export function recolorAccents(px: Uint8ClampedArray): void {
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const r = px[i]!, g = px[i + 1]!, b = px[i + 2]!;
    const t = accentWeight(r, g);
    if (t === 0) continue;
    px[i] = r + (b - r) * t;
    px[i + 2] = b + (r - b) * t;
  }
}

/** One fighter's atlas image. Starts loading when created; draws nothing until it has loaded. */
export class SpriteSheet {
  private readonly image: HTMLImageElement;
  private alt: HTMLCanvasElement | null = null;
  private loaded = false;
  private failed = false;

  constructor(readonly art: FighterArt) {
    this.image = new Image();
    this.image.decoding = 'async';
    this.image.onload = () => { this.loaded = true; };
    this.image.onerror = () => { this.failed = true; };
    this.image.src = art.image;
  }

  get ready(): boolean { return this.loaded && !this.failed; }

  /** The second-player colours, made once on first use. Falls back to the normal colours if the canvas is unreadable. */
  private altImage(): CanvasImageSource {
    if (this.alt) return this.alt;
    const c = document.createElement('canvas');
    c.width = this.image.naturalWidth;
    c.height = this.image.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return this.image;
    ctx.drawImage(this.image, 0, 0);
    try {
      const data = ctx.getImageData(0, 0, c.width, c.height);
      recolorAccents(data.data);
      ctx.putImageData(data, 0, 0);
    } catch {
      return this.image;
    }
    this.alt = c;
    return c;
  }

  /**
   * Draws `name` with its anchor at (x, y) in logical units, mirrored when facing left.
   * Returns false (drawing nothing) if the atlas has not loaded or has no such frame.
   */
  draw(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, facing: 1 | -1, altColors: boolean): boolean {
    const fr = this.art.frames[name];
    if (!this.ready || !fr) return false;
    const [sx, sy, sw, sh, ax, ay] = fr;
    const k = this.art.scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * k, k);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(altColors ? this.altImage() : this.image, sx, sy, sw, sh, -ax, -ay, sw, sh);
    ctx.restore();
    return true;
  }
}
