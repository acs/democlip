// The corner controls: the clip's settings and the annotate kinds, placed in the
// clearest room beside the picture.
//
// They used to hang at the picture's top-right, over it, which covered a strip of the
// picture wherever the picture reached that corner: a phone held upright, or a
// full-screen capture on a window whose shape is the capture's. Here the picture's own
// rectangle is measured — the canvas is centred in the wrap and its shape is the
// clip's, so the room beside it is not known until it is drawn — and the controls are
// put in the first side that has room for them: to the right, to the left, above,
// below. Only when no side has room do they go over the picture's own corner, and then
// as one row when a column would not stand in the room that is left.
//
// The words go only when they must: the column is tried with its labels first and with
// the marks alone after, so a phone — whose margin beside a portrait picture is a
// sliver — keeps the kinds as icons, and a tablet with room keeps the words. Nothing
// here moves the picture; the room it has is the room it keeps.
//
// The wrap carries the picture's rectangle (`--video-x/-y/-w/-h`, relative to the wrap)
// and the chosen side (`data-place`), shape (`data-shape`) and labels (`data-labels`);
// web/styles.css turns those into a position. This module decides; it lays out nothing.

import { el } from '../dom.js';
import { onPhaseChange } from '../../state.js';
import { session } from '../../session.js';

/** The least gap between the controls and the picture, and with the window's edge. */
const EDGE = 8;

type Place = 'right' | 'left' | 'above' | 'below' | 'overlay';
type Shape = 'col' | 'row';
interface Candidate { place: Place; shape: Shape; labels: boolean }

// In order of preference: a side that holds the column with its words, then the same
// column with marks alone, then the letterbox above or below as a row of marks, and
// over the picture's own corner only when nothing else fits.
const CANDIDATES: Candidate[] = [
  { place: 'right', shape: 'col', labels: true },
  { place: 'left', shape: 'col', labels: true },
  { place: 'above', shape: 'col', labels: true },
  { place: 'below', shape: 'col', labels: true },
  { place: 'right', shape: 'col', labels: false },
  { place: 'left', shape: 'col', labels: false },
  { place: 'above', shape: 'col', labels: false },
  { place: 'below', shape: 'col', labels: false },
  { place: 'above', shape: 'row', labels: false },
  { place: 'below', shape: 'row', labels: false },
  { place: 'overlay', shape: 'col', labels: false },
  { place: 'overlay', shape: 'row', labels: false },
];

let queued = false;

export function initCornerActions(): void {
  const observer = new ResizeObserver(schedule);
  observer.observe(el.previewWrap);       // the room, when the window or the rows change
  observer.observe(el.cv);                // the picture, when the clip or its shape changes
  observer.observe(el.cornerActions);     // the controls, when a kind or a label goes
  window.addEventListener('resize', schedule);
  onPhaseChange(schedule);
  session.clip.onChange(schedule);
  void document.fonts?.ready.then(schedule);   // the labels' width, once the font is in
  schedule();
}

/** Place the controls again on the next frame — several changes in one task are one pass. */
function schedule(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; place(); });
}

function place(): void {
  const actions = el.cornerActions;

  // The four measures the shapes can take, taken once: the column and the row, each with
  // the words and with the marks alone. Which one is used is the choice below.
  const sizeOf = (shape: Shape, labels: boolean): [number, number] => {
    actions.dataset.shape = shape;
    actions.dataset.labels = labels ? 'on' : 'off';
    return [actions.offsetWidth, actions.offsetHeight];
  };
  const [colW, colH] = sizeOf('col', true);
  const [iconW, iconH] = sizeOf('col', false);
  const [rowW, rowH] = sizeOf('row', false);

  // Nothing to place: no clip, and neither the settings nor a kind is offered.
  if (colW === 0 && colH === 0 && iconW === 0) return;

  const wrap = el.previewWrap;
  const wr = wrap.getBoundingClientRect();
  const cv = el.cv.getBoundingClientRect();

  // The picture's rectangle, relative to the wrap, for the CSS placements to read.
  wrap.style.setProperty('--video-x', `${cv.left - wr.left}px`);
  wrap.style.setProperty('--video-y', `${cv.top - wr.top}px`);
  wrap.style.setProperty('--video-w', `${cv.width}px`);
  wrap.style.setProperty('--video-h', `${cv.height}px`);

  const winW = window.innerWidth;
  const room = {
    right: winW - cv.right,
    left: cv.left,
    above: cv.top - wr.top,          // inside the wrap, so never over the header
    below: wr.bottom - cv.bottom,
  };

  const fits = ({ place, shape, labels }: Candidate): boolean => {
    const [w, h] = shape === 'col'
      ? (labels ? [colW, colH] : [iconW, iconH])
      : [rowW, rowH];
    switch (place) {
      // A column hung to a side stays inside the picture's own band, so it never runs
      // down over the timeline below it that shares the window.
      case 'right': return h + 2 * EDGE <= wr.height && room.right >= w + EDGE;
      case 'left': return h + 2 * EDGE <= wr.height && room.left >= w + EDGE;
      // Right-aligned to the picture's own right edge, so it must come back inside the wrap.
      case 'above': return room.above >= h + EDGE && cv.right - wr.left >= w + EDGE;
      case 'below': return room.below >= h + EDGE && cv.right - wr.left >= w + EDGE;
      // Over the picture: a column must stand inside it, a row may run past a narrow one.
      case 'overlay': return shape === 'col'
        ? h <= cv.height - 2 * EDGE
        : w + 2 * EDGE <= winW;
    }
  };

  const chosen = CANDIDATES.find(fits) ?? { place: 'overlay', shape: 'row', labels: false };
  actions.dataset.shape = chosen.shape;
  actions.dataset.labels = chosen.labels ? 'on' : 'off';
  actions.dataset.place = chosen.place;
}
