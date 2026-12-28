import { CAMERA_HEIGHT, CAMERA_WIDTH } from '../engine/constants';
import { loadImage } from './sprites';

type XY = [number, number];
interface Placed { at: XY; size: XY }
/** stage.json, as tools/build-stage writes it. Positions are stage units, y down from the top of the screen. */
export interface StageData {
  street: Placed; sky: Placed; clouds: { size: XY };
  train: { car: XY; railTop: XY[]; base: [XY, XY]; heights: XY };
  cars: { size: XY; road: number; from: number; to: number };
  patrons: { cell: XY; frames: number; windows: Placed[] };
  neon: (Placed & { x: number })[];
  steam: XY;
}
const IMAGES = ['street', 'sky', 'clouds', 'train', 'cars', 'patrons', 'neon-off'] as const;
type Images = Record<(typeof IMAGES)[number], HTMLImageElement>;

// ---- Timing, in ticks (60 a second). Everything follows from the match tick, so it needs no state.
const CLOUD_SPEED = 0.1;                       // units per tick
const PATRON_TICKS = 11;
/** The train passes once in every period, starting part-way through it. */
export const TRAIN = { period: 1500, start: 420, cars: 6, carsPerTick: 0.045 };
/** Cars cross one at a time; each kind has its own period so the traffic doesn't look like a loop. */
const TRAFFIC = [
  { sprite: 0, dir: -1, period: 830, start: 60, speed: 3.2 },
  { sprite: 1, dir: 1, period: 1130, start: 500, speed: 2.7 },
] as const;

/** The people in the windows go through their frames and back again, so the loop has no jump. */
export function patronFrame(tick: number, frames: number, window: number): number {
  const span = Math.max(1, frames * 2 - 2);
  const i = (Math.floor(tick / PATRON_TICKS) + window * 7) % span;
  return i < frames ? i : span - i;
}

/** Whether a neon sign is off now: mostly on, with a short stutter now and then. Each sign has its own rhythm. */
export function neonOff(tick: number, sign: number): boolean {
  const period = [420, 610, 950][sign % 3]!, t = (tick + sign * 170) % period;
  return t < 4 || (t >= 9 && t < 12) || (t >= 20 && t < 30 && sign !== 2);
}

/**
 * The train runs away from the viewer along the bridge, so it shrinks towards the left. At a point
 * where a car would be `h` tall, `along(h)` is how far along the track that is, in car lengths
 * (perspective: distance goes with 1/height).
 */
export function trackPosition(h: number, heights: XY): number {
  const perCar = 4.7 * heights[1];             // sized so a car looks as long as it is in the art
  return perCar * (1 / h - 1 / heights[1]);
}

export class Stage {
  /** The street already resized for the screen (`scale` pixels per unit), so each frame only copies it. */
  private street: { scale: number; canvas: HTMLCanvasElement } | null = null;
  private puff: HTMLCanvasElement | null = null;

  private constructor(private readonly img: Images, private readonly d: StageData) {}

  /** Loads assets/stages/<id>/. Resolves to null if anything is missing, so the game keeps its plain backdrop. */
  static async load(id: string, baseUrl = 'assets/stages'): Promise<Stage | null> {
    try {
      const dir = `${baseUrl}/${id}/`;
      const res = await fetch(`${dir}stage.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as StageData;
      const images = await Promise.all(IMAGES.map(async (n) => [n, await loadImage(`${dir}${n}.webp`)] as const));
      return new Stage(Object.fromEntries(images) as Images, data);
    } catch {
      return null;
    }
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, tick: number): void {
    ctx.save();
    ctx.translate(-camX, 0);
    ctx.imageSmoothingEnabled = true;
    this.drawSky(ctx, tick);
    this.drawStreet(ctx, camX);
    this.drawTrain(ctx, tick, camX);
    this.drawTraffic(ctx, tick);
    this.drawPatrons(ctx, tick);
    this.d.neon.forEach((s, i) => {
      if (neonOff(tick, i)) ctx.drawImage(this.img['neon-off'], s.x, 0, ...s.size, ...s.at, ...s.size);
    });
    this.drawSteam(ctx, tick);
    ctx.restore();
  }

  private drawStreet(ctx: CanvasRenderingContext2D, camX: number): void {
    const { at: [x, y], size: [w, h] } = this.d.street, scale = ctx.getTransform().a;
    if (this.street?.scale !== scale) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const c = canvas.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.drawImage(this.img.street, 0, 0, canvas.width, canvas.height);
      this.street = { scale, canvas };
    }
    // Copy just the part on screen (with room for a screen shake), pixel for pixel.
    const { canvas } = this.street;
    const left = Math.max(0, Math.floor((camX - x - 14) * scale));
    const width = Math.min(canvas.width - left, Math.ceil((CAMERA_WIDTH + 30) * scale));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, left, 0, width, canvas.height, x + left / scale, y, width / scale, canvas.height / scale);
    ctx.imageSmoothingEnabled = true;
  }

  private drawSky(ctx: CanvasRenderingContext2D, tick: number): void {
    const { at: [x, y], size: [w, h] } = this.d.sky, strip = this.d.clouds.size[0];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(this.img.sky, x, y, w, h);
    for (let cx = x - ((tick * CLOUD_SPEED) % strip); cx < x + w; cx += strip) ctx.drawImage(this.img.clouds, cx, y);
    ctx.restore();
  }

  private drawTrain(ctx: CanvasRenderingContext2D, tick: number, camX: number): void {
    const { car: [cw, ch], railTop, base: [b0, b1], heights } = this.d.train;
    const t = (tick % TRAIN.period) - TRAIN.start;
    const far = trackPosition(heights[0], heights);
    const front = t * TRAIN.carsPerTick;           // how far its nose has come, in car lengths
    if (t < 0 || front - TRAIN.cars > far) return;
    ctx.save();
    // It runs behind the bridge's railing, between the buildings on each side.
    const [first, last] = [railTop[0]!, railTop[railTop.length - 1]!];
    ctx.beginPath();
    ctx.moveTo(first[0], 0);
    for (const p of railTop) ctx.lineTo(...p);
    ctx.lineTo(last[0], 0);
    ctx.clip();
    // Drawn in thin upright slices, each as tall as the train is at that point.
    const step = 3;
    for (let x = Math.max(first[0], camX - 24); x < Math.min(last[0], camX + CAMERA_WIDTH + 24); x += step) {
      const f = (x - b0[0]) / (b1[0] - b0[0]);
      const h = heights[0] + (heights[1] - heights[0]) * f;
      const u = front - trackPosition(h, heights);  // car lengths behind the nose
      if (u < 0 || u >= TRAIN.cars) continue;
      const n = Math.floor(u), part = u - n;
      const isFront = n === 0, isTail = n === TRAIN.cars - 1;
      const sx = (isFront || !isTail ? part : 1 - part) * (cw - 2) + (isFront || isTail ? 0 : cw);
      ctx.drawImage(this.img.train, sx, 0, 2, ch, x, b0[1] + (b1[1] - b0[1]) * f - h, step + 0.6, h);
    }
    ctx.restore();
  }

  private drawTraffic(ctx: CanvasRenderingContext2D, tick: number): void {
    const { size: [w, h], road, from, to } = this.d.cars;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, 0, to - from, CAMERA_HEIGHT);
    ctx.clip();
    for (const c of TRAFFIC) {
      const t = ((tick % c.period) - c.start) * c.speed;
      if (t < 0 || t > to - from + w) continue;
      const x = c.dir === 1 ? from - w + t : to - t;
      ctx.drawImage(this.img.cars, c.sprite * w, 0, w, h, x, road - h, w, h);
      // Its reflection on the wet street.
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.translate(0, 2 * road - 4);
      ctx.scale(1, -1);
      ctx.drawImage(this.img.cars, c.sprite * w, 0, w, h, x, road - h, w, h);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawPatrons(ctx: CanvasRenderingContext2D, tick: number): void {
    const { cell: [cw, ch], frames, windows } = this.d.patrons;
    windows.forEach((w, i) => ctx.drawImage(this.img.patrons, patronFrame(tick, frames, i) * cw, i * ch, ...w.size, ...w.at, ...w.size));
  }

  /** Soft puffs rising from the manhole, over the steam painted in the street. */
  private drawSteam(ctx: CanvasRenderingContext2D, tick: number): void {
    if (!this.puff) {
      this.puff = document.createElement('canvas');
      this.puff.width = this.puff.height = 64;
      const c = this.puff.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(225,205,240,1)');
      g.addColorStop(1, 'rgba(225,205,240,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }
    const [sx, sy] = this.d.steam, life = 210, puffs = 6;
    ctx.save();
    for (let i = 0; i < puffs; i++) {
      const p = ((tick + (i * life) / puffs) % life) / life;
      const x = sx + p * 95 + Math.sin(p * 7 + i * 2) * 12, y = sy - p * 230, r = 14 + p * 42;
      ctx.globalAlpha = 0.2 * Math.sin(p * Math.PI);
      ctx.drawImage(this.puff, x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
}
