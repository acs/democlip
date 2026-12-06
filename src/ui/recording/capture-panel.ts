// The capture panel: the record sources, shown when a session begins and by the record
// button.
//
// The sources — Screen, Webcam, Mic, and the camera caret — are chosen here when a take is
// about to be made. A session begins with it open, so there is something to choose from at
// the start; if it has been closed, Record opens it again: the first press shows it, the
// second starts the take (record-flow.ts, `toggleRecord`). A take in flight owns the phase,
// so the panel is closed the moment the take starts — the next press opens it again, so
// every take is armed on purpose rather than started by a stray press.
//
// It is view state and nothing else: which source is on is the model's (`capture.sources`),
// and this only remembers whether the panel is open. It floats above the bar, under the
// record button, so the sources and the level meter are where the take is set up.
//
// It does not close on a press elsewhere. The picture above it is where the crop is dragged
// and the bubble moved, and that is part of setting the take up — a panel that vanished
// under the first drag would fight the very thing it is for. It closes on Escape, on its
// own Close, and when a take starts.

import { el } from '../dom.js';

// The least the panel may sit from a viewport edge.
const EDGE = 8;

class CapturePanel {
  private open = false;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') this.close();
  };

  private readonly onResize = (): void => {
    if (this.open) this.place();
  };

  get isOpen(): boolean {
    return this.open;
  }

  toggle(): void {
    if (this.open) this.close();
    else this.show();
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    el.capturePanel.classList.add('on');
    el.recBtn.setAttribute('aria-expanded', 'true');
    this.place();
    document.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    el.capturePanel.classList.remove('on');
    el.recBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
  }

  init(): void {
    el.captureClose.addEventListener('click', () => this.close());
  }

  // Sit under the record button and stay on screen: the button is at the left of the bar, so
  // a wide panel centred on it would leave the window there on a narrow one. Its arrow points
  // at the button, wherever the clamp has had to move the panel.
  private place(): void {
    const button = el.recBtn.getBoundingClientRect();
    const bar = el.ctrl.getBoundingClientRect();
    const width = el.capturePanel.offsetWidth;
    const centre = button.left + button.width / 2;
    const left = Math.max(EDGE, Math.min(centre - width / 2, window.innerWidth - width - EDGE));
    el.capturePanel.style.left = `${Math.round(left - bar.left)}px`;
    el.capturePanel.style.setProperty('--cap-arrow', `${Math.round(centre - left)}px`);
  }
}

export const capturePanel = new CapturePanel();
