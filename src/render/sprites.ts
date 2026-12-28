import { BASE_HEIGHT, SIZE_SCALE } from '../engine/constants';
import type { FighterDef, FighterState } from '../engine/types';
import { artTable } from './art/index';
import { poseFrame, resolveFrame, type ArtTable } from './poses';

/** One frame as tools/cut-sheets writes it to frames.json. */
interface ManifestFrame { file: string; size: [number, number]; anchor: [number, number] }
interface Manifest { frames: Record<string, ManifestFrame> }

export interface Sprite { image: CanvasImageSource; anchorX: number; anchorY: number }
/** The sprite to draw now and the art frame it is (a stand-in when the pose isn't drawn yet). */
export interface Pose { sprite: Sprite; frame: string }

/** The frame every fighter's art is measured against: standing, at full height. */
const SIZE_FRAME = 'idle_01';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

/** A fighter's sprites, ready to draw. */
export class FighterArt {
  /** World units per art pixel, so the standing frame is as tall as the fighter. */
  readonly unitsPerPixel: number;

  private constructor(private readonly sprites: ReadonlyMap<string, Sprite>, readonly table: ArtTable, def: FighterDef) {
    const ref = sprites.get(SIZE_FRAME);
    this.unitsPerPixel = ref ? (BASE_HEIGHT * SIZE_SCALE[def.size]) / ref.anchorY : 1;
  }

  /** The sprite for this moment, or null to draw the placeholder. */
  spriteFor(f: FighterState, def: FighterDef): Pose | null {
    const frame = resolveFrame(poseFrame(f, def, this.table), (n) => this.sprites.has(n), this.table);
    const sprite = frame ? this.sprites.get(frame) : undefined;
    return frame && sprite ? { sprite, frame } : null;
  }

  /** The art for a projectile this fighter threw (`<visual>-fx_01`, `_02`, … looped), or null to draw the stand-in shape. */
  effectFor(visual: string, t: number): Sprite | null {
    const name = (n: number) => `${visual}-fx_${String(n).padStart(2, '0')}`;
    let count = 0;
    while (this.sprites.has(name(count + 1))) count++;
    return count === 0 ? null : this.sprites.get(name(1 + (Math.floor(t / 5) % count)))!;
  }

  /**
   * Loads assets/fighters/<id>/ (relative to the page). Resolves to null when the fighter has no art yet
   * or anything fails to load, so the game keeps its placeholder figure.
   */
  static async load(def: FighterDef, baseUrl = 'assets/fighters'): Promise<FighterArt | null> {
    try {
      const dir = `${baseUrl}/${def.id}/`;
      const res = await fetch(`${dir}frames.json`);
      if (!res.ok) return null;
      const manifest = (await res.json()) as Manifest;
      // Skip the reference sheets and alternates kept in subfolders (alt/): the game never shows them.
      const entries = Object.entries(manifest.frames).filter(([name]) => !name.startsWith('reference') && !name.includes('/'));
      const loaded = await Promise.all(entries.map(async ([name, fr]) => {
        const image = await loadImage(dir + fr.file);
        return [name, { image, anchorX: fr.anchor[0], anchorY: fr.anchor[1] }] as const;
      }));
      const sprites = new Map<string, Sprite>(loaded);
      return sprites.has(SIZE_FRAME) ? new FighterArt(sprites, artTable(def.id), def) : null;
    } catch {
      return null;
    }
  }
}
