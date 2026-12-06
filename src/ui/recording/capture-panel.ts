// The capture panel: the record sources, revealed by the first press of Record.
//
// The bar carries the record button alone; the sources — Screen, Webcam, Mic, and the
// camera caret — are chosen here when a take is about to be made. It is a two-step: the
// first press of Record opens the panel, the second starts the take
// (record-flow.ts, `toggleRecord`). A take in flight owns the phase, so the panel is
// closed the moment the take starts — the next press opens it again, so every take is
// armed on purpose rather than started by a stray press.
//
// It is view state and nothing else: which source is on is the model's (`capture.sources`),
// and this only remembers whether the panel is open. It sits above the bar, in the lower
// band of the picture, so the sources and the level meter are where the take is set up.
//
// It does not close on a press elsewhere. The picture above it is where the crop is dragged
// and the bubble moved, and that is part of setting the take up — a panel that vanished
// under the first drag would fight the very thing it is for. It closes on Escape, on its
// own Close, and when a take starts.

import { el } from '../dom.js';

class CapturePanel {
  private open = false;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') this.close();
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
    document.addEventListener('keydown', this.onKeyDown);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    el.capturePanel.classList.remove('on');
    el.recBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', this.onKeyDown);
  }

  init(): void {
    el.captureClose.addEventListener('click', () => this.close());
  }
}

export const capturePanel = new CapturePanel();
