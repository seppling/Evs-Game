import { Cpu, type CpuLevel } from '../ai/cpu';
import { createMatch } from '../engine/match';
import { step } from '../engine/step';
import type { Defs, MatchState, PlayerIndex } from '../engine/types';
import { FIGHTER_IDS, getFighter } from '../fighters/index';
import { DeviceManager, type GamepadLike } from '../input/devices';
import { readInsets, TouchControls } from '../input/touch';
import { NO_INSETS, touchLayout, type Insets, type Rect } from '../input/touch-layout';
import { Renderer } from '../render/renderer';
import { advanceClock } from './clock';
import { Menu, type MenuItem } from './menu';
import { OPPONENTS, savePrefs, type Opponent, type Setup } from './setup';
import { specialEdges } from './title';

export type AppMode = 'title' | 'match' | 'paused';

const LEVEL_NAMES: Record<CpuLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const cycle = <T>(list: readonly T[], v: T): T => list[(list.indexOf(v) + 1) % list.length]!;

/** Is this an iPhone or iPad browser tab (not already a home-screen app)? Then it can't go full screen by itself. */
function iosBrowserTab(win: Window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  const ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const app = nav.standalone === true || !!win.matchMedia?.('(display-mode: standalone)').matches || !!win.matchMedia?.('(display-mode: fullscreen)').matches;
  return ios && !app;
}

/** The browser shell: polls devices, runs the fixed-timestep simulation, and draws. */
export class App {
  mode: AppMode = 'title';
  state: MatchState | null = null;
  /** Title-screen choices. */
  p1: string;
  p2: string;
  opponent: Opponent;
  private defs: Defs;
  private readonly devices: DeviceManager;
  private readonly renderer: Renderer;
  private readonly touch: TouchControls;
  private readonly menu: Menu;
  private touchOn: boolean;
  private cpu: Cpu | null = null;
  private insets: Insets = NO_INSETS;
  private picture: Rect = { x: 0, y: 0, w: 1280, h: 720 };
  private acc = 0;
  private lastNow: number | null = null;
  private debug = false;
  private pauseLines: string[] = [];
  private tickTimes: number[] = [];
  private easy: [boolean, boolean];
  private prevButtons: [number, number] = [0, 0];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly win: Window, private readonly setup: Setup) {
    this.p1 = setup.p1;
    this.p2 = setup.p2;
    this.opponent = setup.opponent;
    this.touchOn = setup.touch;
    this.defs = [getFighter(setup.p1)!, getFighter(setup.p2)!];
    this.easy = [...setup.config.easy] as [boolean, boolean];
    const doc = win.document;
    this.touch = new TouchControls(doc);
    this.menu = new Menu(doc);
    this.devices = new DeviceManager(win, () => this.readPads(), this.touch);
    this.renderer = new Renderer(canvas);
    const resize = () => this.resize();
    resize();
    win.addEventListener('resize', resize);
    win.addEventListener('orientationchange', () => { resize(); win.setTimeout(resize, 300); });
    win.visualViewport?.addEventListener('resize', resize);
    // A touch anywhere means a touch screen, even if the browser didn't say so up front.
    win.addEventListener('touchstart', () => {
      if (this.touchOn) return;
      this.touchOn = true;
      resize();
    }, { capture: true, passive: true });
    canvas.addEventListener('click', () => { if (this.mode === 'title' && !this.touchOn) this.start(); });
    win.addEventListener('keydown', (e) => this.onKey(e));
    win.addEventListener('blur', () => this.touch.reset());
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState !== 'hidden') return;
      this.touch.reset();
      if (this.mode === 'match' && this.state?.phase !== 'matchEnd') this.pause(['Paused', ...this.resumeHint()]);
    });
  }

  get touchControls(): boolean { return this.touchOn; }
  /** Fighter ids whose drawn art has loaded. */
  get artReady(): string[] { return this.renderer.artReady; }

  private resize(): void {
    const w = this.win.innerWidth, h = this.win.innerHeight;
    this.insets = readInsets(this.win.document);
    const layout = touchLayout(w, h, this.insets);
    this.touch.relayout(w, h, this.insets);
    // In portrait the game goes at the top, leaving the bottom to the controls (or the menu).
    const area = this.touchOn && layout.portrait ? layout.game : { x: this.insets.left, y: 0, w: w - this.insets.left - this.insets.right, h };
    this.picture = this.renderer.resize(area, this.win.devicePixelRatio || 1);
  }

  private readPads(): readonly (GamepadLike | null)[] {
    try {
      return this.win.navigator.getGamepads?.() ?? [];
    } catch {
      return [];
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    if (e.code === 'F1') this.debug = !this.debug;
    // Fullscreen only outside live fighting, so a stray F press can't interrupt a round.
    const fighting = this.mode === 'match' && this.state !== null && this.state.phase !== 'matchEnd';
    if (e.code === 'KeyF' && !fighting) {
      const doc = this.win.document;
      if (doc.fullscreenElement) void doc.exitFullscreen?.();
      else void doc.documentElement.requestFullscreen?.().catch(() => {});
    }
  }

  start(): void {
    this.defs = [getFighter(this.p1)!, getFighter(this.p2)!];
    const vsCpu = this.opponent !== 'human';
    const easy: [boolean, boolean] = [this.easy[0], vsCpu ? false : this.easy[1]];
    this.state = createMatch(this.defs, { ...this.setup.config, easy });
    this.cpu = vsCpu ? new Cpu(1, this.opponent as CpuLevel, Math.floor(Math.random() * 2 ** 32)) : null;
    this.mode = 'match';
    this.acc = 0;
    savePrefs(this.storage(), { p1: this.p1, p2: this.p2, opponent: this.opponent, easy: this.easy[0] });
  }

  /** Back to the title screen. */
  quit(): void {
    this.mode = 'title';
    this.state = null;
    this.cpu = null;
  }

  private storage(): Storage | null {
    try {
      return this.win.localStorage;
    } catch {
      return null;
    }
  }

  private pause(lines: string[]): void {
    this.mode = 'paused';
    this.pauseLines = lines;
  }

  private resumeHint(): string[] {
    return this.touchOn ? [] : ['Press Start to resume'];
  }

  private joinedLabels(): [string, string] {
    const slots = this.devices.padSlots;
    const label = (i: PlayerIndex) => (i === 1 && this.opponent !== 'human' ? 'CPU' : slots[i] !== null ? `Gamepad ${slots[i]! + 1}` : 'Keyboard');
    return [label(0), label(1)];
  }

  private tickRate(now: number): number {
    this.tickTimes = this.tickTimes.filter((t) => now - t < 1000);
    return this.tickTimes.length;
  }

  /** Where a menu goes: over the lower part of the picture, or below it when the picture sits at the top (portrait). */
  private menuRect(top: number): Rect {
    const p = this.picture, h = this.win.innerHeight, w = this.win.innerWidth;
    const below = h - (p.y + p.h) - this.insets.bottom;
    if (below > p.h * 0.6) return { x: 12, y: p.y + p.h + 12, w: w - 24, h: below - 24 };
    return { x: p.x + p.w * 0.08, y: p.y + p.h * top, w: p.w * 0.84, h: p.h * (0.97 - top) };
  }

  private titleItems(): MenuItem[] {
    const name = (id: string) => getFighter(id)!.name;
    const vsCpu = this.opponent !== 'human';
    return [
      { label: `P1: ${name(this.p1)}`, pick: () => { this.p1 = cycle(FIGHTER_IDS, this.p1); } },
      { label: `${vsCpu ? 'CPU' : 'P2'}: ${name(this.p2)}`, pick: () => { this.p2 = cycle(FIGHTER_IDS, this.p2); } },
      { label: vsCpu ? `Vs CPU: ${LEVEL_NAMES[this.opponent as CpuLevel]}` : 'Vs Player 2', pick: () => { this.opponent = cycle(OPPONENTS, this.opponent); } },
      { label: `Easy specials: ${this.easy[0] ? 'On' : 'Off'}`, pick: () => { this.easy[0] = !this.easy[0]; } },
      { label: 'FIGHT!', pick: () => this.start(), primary: true },
    ];
  }

  private titleLines(): string[] {
    const [a, b] = this.joinedLabels();
    const tag = (i: PlayerIndex) => (this.easy[i] && !(i === 1 && this.opponent !== 'human') ? ' · EASY' : '');
    const players = `P1: ${a}${tag(0)}     P2: ${b}${tag(1)}`;
    if (this.touchOn) return ['Tap a box to change it, then FIGHT!'];
    return ['Controllers: Start joins, Special toggles Easy, Start again fights', players];
  }

  /** The menu for the current screen, or none. */
  private showMenu(): void {
    if (this.mode === 'title') {
      const note = iosBrowserTab(this.win) ? 'Full screen: tap Share, then "Add to Home Screen".' : '';
      return this.menu.show(this.titleItems(), this.menuRect(0.36), note);
    }
    if (this.mode === 'paused') {
      return this.menu.show([{ label: 'Resume', pick: () => this.resume(), primary: true }, { label: 'Quit to menu', pick: () => this.quit() }], this.menuRect(0.74));
    }
    if (this.resultsShown()) {
      return this.menu.show([{ label: 'Rematch', pick: () => this.start(), primary: true }, { label: 'Menu', pick: () => this.quit() }], this.menuRect(0.74));
    }
    this.menu.hide();
  }

  private resultsShown(): boolean {
    return this.mode === 'match' && this.state?.phase === 'matchEnd' && this.state.phaseTick > 60;
  }

  /** Resume from the menu. A controller that is still unplugged pauses it again on the next frame. */
  private resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'match';
    this.acc = 0;
  }

  frame(now: number): void {
    const elapsed = this.lastNow === null ? 0 : now - this.lastNow;
    this.lastNow = now;
    const poll = this.devices.poll();
    this.touch.setVisible(this.touchOn && this.mode === 'match' && !this.resultsShown() && this.devices.padSlots[0] === null);

    // A Start that just joined a controller only joins; the next Start (or Enter / click) begins.
    let go = poll.startPressed && poll.joined.length === 0;
    if (this.mode === 'title') {
      // A second controller joining means a second person: Player 2 stops being the CPU.
      if (poll.joined.includes(1)) this.opponent = 'human';
      // Each player's Special button toggles their Easy mode.
      specialEdges(this.prevButtons, poll.inputs).forEach((edge, i) => { if (edge) this.easy[i] = !this.easy[i]; });
      this.prevButtons = [poll.inputs[0].buttons, poll.inputs[1].buttons];
      if (go) {
        this.start();
        go = false;
      } else {
        this.renderer.drawTitle(this.titleLines());
        return this.showMenu();
      }
    }

    if (this.mode === 'match' && poll.disconnected.length > 0) {
      this.pause(poll.disconnected.map((p) => `Player ${p + 1} controller disconnected. Reconnect and press Start.`));
    }
    // Start during a fight pauses.
    if (this.mode === 'match' && go && this.state && this.state.phase !== 'matchEnd') {
      this.pause(['Paused', ...this.resumeHint()]);
      go = false;
    }

    if (this.mode === 'paused') {
      const visible = this.win.document.visibilityState !== 'hidden';
      if (go && poll.disconnected.length === 0 && visible) {
        this.mode = 'match';
        this.acc = 0;
      } else {
        if (this.state) this.renderer.drawMatch(this.state, this.defs, { debug: this.debug, tickRate: 0 });
        this.renderer.drawOverlay(this.pauseLines);
        return this.showMenu();
      }
    }

    if (!this.state) return this.showMenu();
    if (this.state.phase === 'matchEnd' && go) this.start();
    const { ticks, accMs } = advanceClock(this.acc, elapsed);
    this.acc = accMs;
    for (let i = 0; i < ticks; i++) {
      const p2 = this.cpu ? this.cpu.next(this.state!, this.defs) : poll.inputs[1];
      const r = step(this.state!, [poll.inputs[0], p2], this.defs);
      this.state = r.state;
      this.renderer.addEvents(r.events);
      this.renderer.tickEffects();
      this.tickTimes.push(now);
    }
    this.renderer.drawMatch(this.state!, this.defs, { debug: this.debug, tickRate: this.tickRate(now) });
    if (this.resultsShown() && !this.touchOn) this.renderer.drawOverlay(['Press Start for a rematch']);
    this.showMenu();
  }
}
