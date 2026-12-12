import { buttonAt, dragOrigin, inRect, NO_INSETS, onPause, stickDirection, touchLayout, type Insets, type TouchLayout } from './touch-layout';
import { btn, NEUTRAL, type InputButton, type RawInput } from './types';

type Track = { kind: 'stick' } | { kind: 'button'; id: InputButton | null } | { kind: 'pause' };

const KIND: Record<InputButton, string> = {
  LP: 'punch', MP: 'punch', HP: 'punch', LK: 'kick', MK: 'kick', HK: 'kick', THROW: 'throw', SPECIAL: 'special',
};

/** Reads the screen's safe-area insets (notch, home bar) through a hidden probe element. */
export function readInsets(doc: Document): Insets {
  const probe = doc.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;'
    + 'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  doc.body.appendChild(probe);
  const cs = doc.defaultView?.getComputedStyle(probe);
  const px = (v: string | undefined) => Number.parseFloat(v ?? '') || 0;
  const insets = cs ? { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) } : NO_INSETS;
  probe.remove();
  return insets;
}

/**
 * On-screen stick and buttons for Player 1. One layer catches every touch, so several fingers work at once
 * and a thumb can slide from one button to the next. The pause button acts as Start.
 */
export class TouchControls {
  private layout: TouchLayout = touchLayout(1280, 720);
  private readonly root: HTMLDivElement;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly pauseEl: HTMLDivElement;
  private readonly buttonEls = new Map<InputButton, HTMLDivElement>();
  private readonly tracks = new Map<number, Track>();
  private stickTouch: number | null = null;
  private origin = { x: 0, y: 0 };
  private dir: { x: -1 | 0 | 1; y: -1 | 0 | 1 } = { x: 0, y: 0 };
  /** Buttons pressed since the last read(), so a tap shorter than one frame still counts once. */
  private tapped = 0;
  private startTapped = false;
  private shown = false;

  constructor(private readonly doc: Document) {
    this.root = this.el('div', 'touch');
    this.base = this.el('div', 'stick-base', this.root);
    this.knob = this.el('div', 'stick-knob', this.base);
    this.pauseEl = this.el('div', 'tbtn tpause', this.root);
    this.pauseEl.textContent = 'II';
    this.pauseEl.setAttribute('aria-label', 'Pause');
    doc.body.appendChild(this.root);
    const opts = { passive: false } as const;
    this.root.addEventListener('touchstart', this.onStart, opts);
    this.root.addEventListener('touchmove', this.onMove, opts);
    this.root.addEventListener('touchend', this.onEnd, opts);
    this.root.addEventListener('touchcancel', this.onEnd, opts);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.style.display = 'none';
  }

  get visible(): boolean { return this.shown; }
  get current(): TouchLayout { return this.layout; }

  setVisible(v: boolean): void {
    if (v === this.shown) return;
    this.shown = v;
    this.root.style.display = v ? 'block' : 'none';
    if (!v) this.reset();
  }

  /** Places the controls for a window of w×h CSS pixels. */
  relayout(w: number, h: number, insets: Insets): void {
    this.layout = touchLayout(w, h, insets);
    for (const el of this.buttonEls.values()) el.remove();
    this.buttonEls.clear();
    for (const b of this.layout.buttons) {
      const el = this.el('div', 'tbtn', this.root);
      el.dataset.kind = KIND[b.id];
      el.dataset.id = b.id;
      el.textContent = b.label;
      el.style.fontSize = `${Math.round(b.c.r * (b.label.length > 2 ? 0.3 : 0.5))}px`;
      this.place(el, b.c.x, b.c.y, b.c.r);
      this.buttonEls.set(b.id, el);
    }
    this.place(this.pauseEl, this.layout.pause.x, this.layout.pause.y, this.layout.pause.r);
    this.placeStick(null);
    this.paint();
  }

  /** Lets go of everything (the page was hidden or lost focus, so touch-ends may never arrive). */
  reset(): void {
    this.tracks.clear();
    this.stickTouch = null;
    this.dir = { x: 0, y: 0 };
    this.placeStick(null);
    this.paint();
  }

  /** This frame's input. Buttons tapped since the last call count once even if already released. */
  read(): RawInput {
    if (!this.shown) {
      this.tapped = 0;
      this.startTapped = false;
      return NEUTRAL;
    }
    const buttons = this.held() | this.tapped;
    const start = this.startTapped;
    this.tapped = 0;
    this.startTapped = false;
    return { x: this.dir.x, y: this.dir.y, buttons, start };
  }

  private held(): number {
    let mask = 0;
    for (const t of this.tracks.values()) if (t.kind === 'button' && t.id) mask |= btn(t.id);
    return mask;
  }

  private readonly onStart = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const x = t.clientX, y = t.clientY, l = this.layout;
      if (onPause(l, x, y)) {
        this.tracks.set(t.identifier, { kind: 'pause' });
        this.startTapped = true;
        continue;
      }
      const id = buttonAt(l, x, y);
      if (id) {
        this.tracks.set(t.identifier, { kind: 'button', id });
        this.tapped |= btn(id);
        continue;
      }
      if (this.stickTouch === null && inRect(l.stickZone, x, y)) {
        this.stickTouch = t.identifier;
        this.tracks.set(t.identifier, { kind: 'stick' });
        this.origin = { x, y };
        this.moveStick(x, y);
        continue;
      }
      // A touch in the button area but between buttons still slides onto one.
      if (x > l.stickZone.x + l.stickZone.w) this.tracks.set(t.identifier, { kind: 'button', id: null });
    }
    this.paint();
  };

  private readonly onMove = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const track = this.tracks.get(t.identifier);
      if (!track) continue;
      if (track.kind === 'stick') this.moveStick(t.clientX, t.clientY);
      else if (track.kind === 'button') {
        const id = buttonAt(this.layout, t.clientX, t.clientY);
        if (id && id !== track.id) this.tapped |= btn(id);
        track.id = id;
      }
    }
    this.paint();
  };

  private readonly onEnd = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      this.tracks.delete(t.identifier);
      if (t.identifier === this.stickTouch) {
        this.stickTouch = null;
        this.dir = { x: 0, y: 0 };
        this.placeStick(null);
      }
    }
    this.paint();
  };

  private moveStick(x: number, y: number): void {
    const r = this.layout.stick.r;
    this.origin = dragOrigin(this.origin, x, y, r);
    this.dir = stickDirection(x - this.origin.x, y - this.origin.y, r * 0.28);
    this.placeStick({ x, y });
  }

  /** Draws the stick at its resting place (null) or under the thumb. */
  private placeStick(thumb: { x: number; y: number } | null): void {
    const s = this.layout.stick;
    const c = thumb ? this.origin : s;
    this.place(this.base, c.x, c.y, s.r);
    const kx = thumb ? thumb.x - c.x : 0, ky = thumb ? thumb.y - c.y : 0;
    const kr = s.r * 0.45;
    this.knob.style.width = this.knob.style.height = `${2 * kr}px`;
    this.knob.style.left = `${s.r - kr + kx}px`;
    this.knob.style.top = `${s.r - kr + ky}px`;
    this.base.classList.toggle('on', thumb !== null);
  }

  private paint(): void {
    const held = this.held();
    for (const [id, el] of this.buttonEls) el.classList.toggle('on', (held & btn(id)) !== 0);
  }

  private place(el: HTMLElement, cx: number, cy: number, r: number): void {
    el.style.left = `${cx - r}px`;
    el.style.top = `${cy - r}px`;
    el.style.width = el.style.height = `${2 * r}px`;
  }

  private el(tag: 'div', cls: string, parent?: HTMLElement): HTMLDivElement {
    const e = this.doc.createElement(tag);
    e.className = cls;
    parent?.appendChild(e);
    return e;
  }
}
