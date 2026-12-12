import { App } from './app/app';
import { loadPrefs, parseSetup } from './app/setup';
import type { MatchState } from './engine/types';

declare global {
  interface Window { __evs?: { mode: () => string; state: () => MatchState | null; touch: () => boolean; opponent: () => string; art: () => string[] } }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Phones and tablets: no pinch-zoom, double-tap zoom, page bounce or long-press menus while playing.
const stop = (e: Event) => e.preventDefault();
for (const type of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(type, stop);
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest?.('.menu')) e.preventDefault(); }, { passive: false });

const touchDetected = navigator.maxTouchPoints > 0 && window.matchMedia?.('(pointer: coarse)').matches === true;
const canvas = document.getElementById('game') as HTMLCanvasElement;
const app = new App(canvas, window, parseSetup(window.location.search, { prefs: loadPrefs(storage()), touchDetected }));
window.__evs = { mode: () => app.mode, state: () => app.state, touch: () => app.touchControls, opponent: () => app.opponent, art: () => app.artReady };

const loop = (now: number) => {
  app.frame(now);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
