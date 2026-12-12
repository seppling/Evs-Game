import type { Rect } from '../input/touch-layout';

export interface MenuItem { label: string; pick: () => void; primary?: boolean }

/**
 * A few big buttons over the game (title options, pause, rematch), for touch and mouse.
 * Controllers and the keyboard keep using Start, so they never need it.
 */
export class Menu {
  private readonly root: HTMLDivElement;
  private signature = '';
  private items: MenuItem[] = [];

  constructor(private readonly doc: Document) {
    this.root = doc.createElement('div');
    this.root.className = 'menu';
    this.root.style.display = 'none';
    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest('button');
      const i = el ? Number(el.dataset.i) : -1;
      if (i >= 0) this.items[i]?.pick();
    });
    doc.body.appendChild(this.root);
  }

  /** Shows the items inside `rect` (CSS pixels). Cheap to call every frame: it only rebuilds when something changed. */
  show(items: MenuItem[], rect: Rect, note = ''): void {
    this.items = items;
    const sig = `${items.map((i) => `${i.primary ? '!' : ''}${i.label}`).join('|')}#${note}#${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.w)},${Math.round(rect.h)}`;
    if (sig === this.signature) return;
    this.signature = sig;
    const s = this.root.style;
    s.display = 'flex';
    s.left = `${rect.x}px`;
    s.top = `${rect.y}px`;
    s.width = `${rect.w}px`;
    s.height = `${rect.h}px`;
    s.fontSize = `${Math.round(Math.max(12, Math.min(22, Math.min(rect.w / 28, rect.h / (note ? 11 : 9)))))}px`;
    this.root.replaceChildren(...items.map((item, i) => {
      const b = this.doc.createElement('button');
      b.type = 'button';
      b.textContent = item.label;
      b.dataset.i = String(i);
      if (item.primary) b.className = 'primary';
      return b;
    }));
    if (note) {
      const p = this.doc.createElement('p');
      p.className = 'note';
      p.textContent = note;
      this.root.appendChild(p);
    }
  }

  hide(): void {
    if (this.signature === '') return;
    this.signature = '';
    this.root.style.display = 'none';
    this.root.replaceChildren();
  }
}
