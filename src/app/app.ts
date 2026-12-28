import { createMatch } from '../engine/match';
import { step } from '../engine/step';
import type { Defs, MatchState, PlayerIndex } from '../engine/types';
import { Sfx } from '../audio/sfx';
import { getFighter } from '../fighters/index';
import { DeviceManager, type GamepadLike } from '../input/devices';
import { Renderer } from '../render/renderer';
import { FighterArt } from '../render/sprites';
import { Stage } from '../render/stage';
import { advanceClock } from './clock';
import type { Setup } from './setup';
import { specialEdges } from './title';

export type AppMode = 'title' | 'match' | 'paused';

/** The browser shell: polls devices, runs the fixed-timestep simulation, and draws. */
export class App {
  mode: AppMode = 'title';
  state: MatchState | null = null;
  private readonly defs: Defs;
  private readonly devices: DeviceManager;
  private readonly renderer: Renderer;
  private acc = 0;
  private lastNow: number | null = null;
  private debug = false;
  private pauseLines: string[] = [];
  private tickTimes: number[] = [];
  private easy: [boolean, boolean];
  private prevButtons: [number, number] = [0, 0];
  private readonly sfx: Sfx;
  /** A short message such as SOUND OFF, and when to stop showing it. */
  private toast: { text: string; until: number } | null = null;
  /** Which players' fighters are drawn with sprite art (read by the end-to-end tests). */
  readonly artLoaded: [boolean, boolean] = [false, false];

  constructor(canvas: HTMLCanvasElement, private readonly win: Window, private readonly setup: Setup) {
    this.defs = [getFighter(setup.p1)!, getFighter(setup.p2)!];
    this.easy = [...setup.config.easy] as [boolean, boolean];
    this.devices = new DeviceManager(win, () => this.readPads());
    this.renderer = new Renderer(canvas);
    this.sfx = new Sfx(win);
    // Fighters show their placeholder figure until (or unless) their art loads.
    this.defs.forEach((def, i) => {
      void FighterArt.load(def).then((art) => {
        this.renderer.setArt(i as PlayerIndex, art);
        this.artLoaded[i] = art !== null;
      });
    });
    if (setup.stage) void Stage.load(setup.stage).then((stage) => this.renderer.setStage(stage));
    const resize = () => this.renderer.resize(win.innerWidth, win.innerHeight, win.devicePixelRatio || 1);
    resize();
    win.addEventListener('resize', resize);
    canvas.addEventListener('click', () => {
      this.sfx.unlock();
      if (this.mode === 'title') this.start();
    });
    win.addEventListener('keydown', (e) => this.onKey(e));
    win.document.addEventListener('visibilitychange', () => {
      if (win.document.visibilityState === 'hidden' && this.mode === 'match') this.pause(['Paused', 'Press Start to resume']);
    });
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
    this.sfx.unlock();
    if (e.code === 'F1') this.debug = !this.debug;
    if (e.code === 'KeyM') this.toast = { text: this.sfx.toggleMute() ? 'SOUND OFF (M)' : 'SOUND ON (M)', until: this.win.performance.now() + 1500 };
    // Fullscreen only outside live fighting, so a stray F press can't interrupt a round.
    const fighting = this.mode === 'match' && this.state !== null && this.state.phase !== 'matchEnd';
    if (e.code === 'KeyF' && !fighting) {
      const doc = this.win.document;
      if (doc.fullscreenElement) void doc.exitFullscreen?.();
      else void doc.documentElement.requestFullscreen?.().catch(() => {});
    }
  }

  start(): void {
    this.state = createMatch(this.defs, { ...this.setup.config, easy: [...this.easy] as [boolean, boolean] });
    this.mode = 'match';
    this.acc = 0;
  }

  private pause(lines: string[]): void {
    this.mode = 'paused';
    this.pauseLines = lines;
  }

  private joinedLabels(): [string, string] {
    const slots = this.devices.padSlots;
    const label = (i: PlayerIndex) => (slots[i] !== null ? `Gamepad ${slots[i]! + 1}` : 'Keyboard');
    return [label(0), label(1)];
  }

  private tickRate(now: number): number {
    this.tickTimes = this.tickTimes.filter((t) => now - t < 1000);
    return this.tickTimes.length;
  }

  frame(now: number): void {
    const elapsed = this.lastNow === null ? 0 : now - this.lastNow;
    this.lastNow = now;
    const poll = this.devices.poll();

    // A Start that just joined a controller only joins; the next Start (or Enter / click) begins.
    const go = poll.startPressed && poll.joined.length === 0;
    if (this.mode === 'title') {
      // Each player's Special button toggles their Easy mode.
      specialEdges(this.prevButtons, poll.inputs).forEach((edge, i) => { if (edge) this.easy[i] = !this.easy[i]; });
      this.prevButtons = [poll.inputs[0].buttons, poll.inputs[1].buttons];
      if (go) this.start();
      else {
        this.renderer.drawTitle(this.joinedLabels(), this.easy);
        if (this.toast && now < this.toast.until) this.renderer.drawToast(this.toast.text);
        return;
      }
    }

    if (this.mode === 'match' && poll.disconnected.length > 0) {
      this.pause(poll.disconnected.map((p) => `Player ${p + 1} controller disconnected. Reconnect and press Start.`));
    }

    if (this.mode === 'paused') {
      const visible = this.win.document.visibilityState !== 'hidden';
      if (go && poll.disconnected.length === 0 && visible) {
        this.mode = 'match';
        this.acc = 0;
      } else {
        if (this.state) this.renderer.drawMatch(this.state, this.defs, { debug: this.debug, tickRate: 0 });
        this.renderer.drawOverlay(this.pauseLines);
        return;
      }
    }

    if (!this.state) return;
    if (this.state.phase === 'matchEnd' && go) this.start();
    const { ticks, accMs } = advanceClock(this.acc, elapsed);
    this.acc = accMs;
    for (let i = 0; i < ticks; i++) {
      const r = step(this.state!, poll.inputs, this.defs);
      this.state = r.state;
      this.renderer.addEvents(r.events);
      this.renderer.tickEffects();
      this.sfx.play(r.events);
      this.tickTimes.push(now);
    }
    this.renderer.drawMatch(this.state!, this.defs, { debug: this.debug, tickRate: this.tickRate(now) });
    if (this.state!.phase === 'matchEnd' && this.state!.phaseTick > 60) this.renderer.drawOverlay(['Press Start for a rematch']);
    if (this.toast && now < this.toast.until) this.renderer.drawToast(this.toast.text);
  }
}
