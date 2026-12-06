// Timeline panel: time labels, size estimate and the thumbnail strip.
//
// The timeline shows the clip with its cuts taken out, so everything here is in
// timeline time — the labels and the strip are mapped through the kept-time
// mapping (clip.ts). The recording's own time is what playback and the export use.

import { clock, el } from '../dom.js';
import { t } from '../i18n/index.js';
import { currentPhase } from '../../state.js';
import { session } from '../../session.js';
import { cardFrameSource, cardNow, cardSecondsNow, keptLengthNow, keptOf, outroNow, outroSecondsNow, player, resizeReview, sourceOf, timelineTrack } from './clip.js';
import { drawCard, drawCardBackground } from '../exporting/card-render.js';
import { loadCardMark } from '../exporting/logo-image.js';
import { playback } from './playback.js';
import { waveform } from './waveform.js';
import { drawThumb, thumbBox } from './thumbnail.js';

const COUNT = 22;         // thumbnail frames across the strip

// The timeline is a view of the clip and nothing else, so the clip saying what
// changed is the whole of the coupling: an approved or undone cut re-cuts the
// strip and the readouts, a new take only moves what is drawn from the model.
export function initTimeline(): void {
  session.clip.onChange(event => {
    if (event.type === 'cut-approved' || event.type === 'cut-undone') {
      void rebuildTimeline();     // the clip is a different length now
    }
    if (event.type === 'take-added') {
      resizeReview();             // a larger take, or the size set: the frame may move
    }
    if (event.type === 'property-changed') {
      // A word, a logo or the switch to add the card moves the timeline's head: the strip is
      // built again with the card in its room, and the picture follows where it stands.
      void rebuildTimeline();
      playback.repaint();
    }
    updateTimeUI();
    waveform.draw();
  });
  // The labels are as dense as the strip is wide, so a wider window earns more of them.
  window.addEventListener('resize', renderRuler);
}

// The clip's own length at the ruler's far end. The timeline changes length when a cut is
// approved or taken back, so the ruler and its length are drawn again.
export function updateTimeUI(): void {
  el.tClip.textContent = keptLengthNow().toFixed(2) + 's';
  renderCardRooms();
  renderRuler();
}

// The air a per-second label wants between itself and the next, in pixels. Every second still
// gets its tick; only the labels thin out when the strip is too narrow to hold them all.
const LABEL_GAP = 12;

/**
 * The ruler over the range line: a tick for every whole second of the clip, a label where the
 * seconds stand far enough apart to read, and the clip's length at its far end (`#t-clip`). The
 * exact position is the badge riding the playhead, so it is not drawn here.
 *
 * Labels are placed as a fraction of the clip's kept length, so a cut closes up over them as it
 * does the strip; the length at the end is the one figure the review no longer states in words.
 * Drawn only in the review: while a take records the head is the take's own, not the clip's.
 */
export function renderRuler(): void {
  const host = el.tlRuler;
  host.querySelectorAll('.tl-tick, .tl-lbl').forEach(node => node.remove());
  const total = keptLengthNow();
  if (currentPhase() !== 'review' || !(total > 0)) return;
  // The strip and the ruler share the track's width; a collapsed room has none, so the panel's
  // own width stands in until the review opens.
  const width = timelineTrack().width || Math.max(0, el.timeline.clientWidth - 34);
  if (width <= 0) return;
  // The ruler is monospace, so the length label's own box gives the advance of one character —
  // measured rather than guessed, since the font is whatever the machine resolved.
  const totalText = el.tClip.textContent ?? '';
  const totalWidth = el.tClip.getBoundingClientRect().width;
  const advance = totalText.length > 0 && totalWidth > 0 ? totalWidth / totalText.length : 5.4;
  const textWidth = (text: string): number => text.length * advance;
  const perSec = width / total;
  const last = Math.floor(total);
  // A label is as wide as the widest the ruler will draw; they are spaced to leave the gap after.
  const step = Math.max(1, Math.ceil((textWidth(`${last}s`) + LABEL_GAP) / perSec));
  let html = '';
  for (let s = 0; s <= last; s++) {
    const left = ((s / total) * 100).toFixed(3) + '%';
    const centre = (s / total) * width;
    html += `<span class="tl-tick" aria-hidden="true" style="left:${left}"></span>`;
    if (s % step !== 0) continue;                          // too close to the last label
    // The length label is right-aligned at the far end; one that would run under it is left to
    // its tick, so the last labels never overlap.
    if (width - centre < totalWidth + textWidth(`${s}s`) / 2 + 6) continue;
    html += `<span class="tl-lbl" aria-hidden="true" style="left:${left}">${s}s</span>`;
  }
  host.insertAdjacentHTML('afterbegin', html);
}

/**
 * The cards' rooms on the timeline: greyed out and named, because there is nothing in them to
 * cut or annotate — the playhead runs over them like the rest. Hidden when the clip wears no
 * such card, or is not being reviewed.
 */
function renderCardRooms(): void {
  const total = keptLengthNow();
  const reviewing = currentPhase() === 'review' && total > 0;
  const card = cardSecondsNow();
  el.tlCard.hidden = !(reviewing && card > 0);
  if (!el.tlCard.hidden) el.tlCard.style.width = `${Math.min(100, (card / total) * 100).toFixed(3)}%`;
  const outro = outroSecondsNow();
  el.tlOutro.hidden = !(reviewing && outro > 0);
  if (!el.tlOutro.hidden) el.tlOutro.style.width = `${Math.min(100, (outro / total) * 100).toFixed(3)}%`;
}

// ── the export's progress ────────────────────────────────────────────────────
//
// The export is encoded offline, about ten times faster than the clip, and it
// says how far it has got as it writes: the playhead travels across the clip and
// the header counts down how much of it is left to write. `source` and `to` are
// times in the recording, and what is counted down is clip time rather than the
// wait — which is what the number beside "ENCODING" means.

// The chip says what the clip holds. The export takes it over while it runs and
// puts it back afterwards, so what it said is the export's own business and it is
// handed back to it, rather than kept here for whoever asks next.
export function beginEncoding(): string {
  const was = el.tCut.textContent ?? '';
  el.timeline.classList.add('encoding');
  el.tCut.textContent = t('timeline.encoding');
  el.tLive.classList.remove('on');
  return was;
}

// The clip is shown the way playback is, by the playhead travelling across it,
// with the time left in the header. `to` is where the export ends; the export runs
// at the clip's own speed, so what is left of it is what is left to wait.
export function encodingAt(source: number, to: number): void {
  const kept = Math.max(0.001, keptLengthNow());
  const head = keptOf(source), end = keptOf(to);
  el.playhead.style.left = ((head / kept) * 100).toFixed(2) + '%';
  el.tNow.textContent = head.toFixed(2) + 's';
  el.tCut.textContent = t('status.encoding.left', { time: clock(Math.max(0, end - head)) });
}

export function endEncoding(was: string): void {
  el.timeline.classList.remove('encoding');
  el.tCut.textContent = was;
  updateTimeUI();              // the length and the head come back
}

// Everything that shows how long the clip is: the timeline changes length when a
// cut is approved or taken back, so it all has to be drawn again. The clip's
// length is the timeline's own readout — there is no separate clock.
export function rebuildTimeline(): void {
  updateTimeUI();
  waveform.draw();
  // A sound-only clip has no frames for the strip; the timeline shows its sound alone.
  if (session.clip.hasPicture()) void strip.build();
  else el.thumbs.replaceChildren();
}

// The thumbnail strip: the clip's own frames, taken by seeking the element through
// it. It is the one thing on this panel that takes time — twenty-two seeks — so it
// is an object with a lifetime, and a build is abandoned the moment it is
// superseded or the session ends. Nothing else may draw into cells that are no
// longer there, and a build must not go on moving the element over a clip that has
// been dropped.
//
// Each cell is a picture of the take the frame came from, at that take's own shape
// (thumbnail.ts): a cropped take is not 16:9, and stretching it into a fixed cell
// would show a picture the clip does not hold.
class Strip {
  private generation = 0;

  /** Build the strip from the clip. A build already running is abandoned. */
  async build(): Promise<void> {
    const mine = ++this.generation;
    try {
      await this.buildFrames(mine);
    } finally {
      // The seeks carried the element through the clip and left it at the end; the playhead is
      // the playback's own, so it is put back where it stood — a press of play then starts there
      // rather than at the end and stopping. Only the build still current does it; a superseded
      // one leaves it to its successor.
      if (mine === this.generation) playback.restore();
    }
  }

  private async buildFrames(mine: number): Promise<void> {
    el.thumbs.replaceChildren();
    const frames: Array<{ tc: HTMLCanvasElement }> = [];
    for (let i = 0; i < COUNT; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'thumb-frame';
      const tc = document.createElement('canvas');
      // Sized to the take in hand, so the first frame does not have to resize it;
      // each cell is resized again only if its own take turns out a different shape.
      const { w, h } = thumbBox(el.rv.videoWidth, el.rv.videoHeight);
      tc.width = w; tc.height = h;
      wrap.appendChild(tc);
      el.thumbs.appendChild(wrap);
      frames.push({ tc });
    }
    for (let i = 0; i < COUNT; i++) {
      if (mine !== this.generation) return;     // superseded, or the session ended
      const total = keptLengthNow();
      const kept = (i / COUNT) * total;
      // The cards at the head and the end of the timeline are not the recording: their cells
      // wear the card itself — the middle frame with the logo and words over it — not a frame
      // of the clip.
      const card = cardNow();
      const outro = outroNow();
      const shown = card && kept < card.seconds ? card
        : outro && kept >= total - outro.seconds ? outro
          : null;
      if (shown) {
        // The card's backdrop: a frame from the middle of the recording, at the card's own
        // strength, with the card over it — the same the review and the file show.
        await loadCardMark(shown);
        await player.seek(cardFrameSource());
        if (mine !== this.generation) return;
        const box = thumbBox(el.rv.videoWidth, el.rv.videoHeight);
        const ctx = frames[i].tc.getContext('2d');
        if (ctx) {
          drawCardBackground(ctx, box.w, box.h, shown, () => drawThumb(frames[i].tc, el.rv, 0, 0, el.rv.videoWidth, el.rv.videoHeight));
          drawCard(ctx, shown, box.w, box.h);
        }
        continue;
      }
      await player.seek(sourceOf(kept));
      if (mine !== this.generation) return;
      drawThumb(frames[i].tc, el.rv, 0, 0, el.rv.videoWidth, el.rv.videoHeight);
    }
  }

  /** The session is over: whatever is being built is not wanted, and the cells go. */
  cancel(): void {
    this.generation++;
    el.thumbs.replaceChildren();
  }
}

export const strip = new Strip();
