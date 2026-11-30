// The control a **colour** clip property is edited with: a drop-down of the palette, each entry
// showing the colour itself beside its name — so a list of words is never the only thing a person
// has to tell red from orange by, which a native `<select>` cannot draw.
//
// One control shared by the clip's own panel and a profile's sheet, so neither surface knows which
// property it is drawing. The **free** state is a profile's alone: a clip always holds a colour
// (unset reads as the app's red), where a profile may fix nothing and leave the item the person's.
// There it leads, as **Not fixed**, and answers `null` so the caller hands the item back.
//
// The list is one element on the body rather than a child of the row: the panel it opens from
// scrolls, and a child would be clipped by it. It is placed under the face each time it opens —
// above it when there is no room below — and closes on a choice, an Escape, a click outside, or
// the window moving under it, as the app's other menus do.

import type { PropertyChoice } from './clip-properties.js';
import { t } from '../i18n/index.js';

export interface ColourSelectOptions {
  /** What the control is called for a screen reader: the property's label. */
  readonly label: string;
  readonly choices: readonly PropertyChoice[];
  /** The colour the property holds now. */
  readonly value: string;
  /** Is the item free — a profile that fixes nothing? Undefined when there is no free state. */
  readonly free?: boolean;
  readonly disabled?: boolean;
  /** A colour was picked, or `null` for free. */
  pick(value: string | null): void;
}

interface Entry {
  readonly value: string | null;
  readonly label: string;
  readonly colour: string | null;
}

const GAP = 4;      // between the face and the list
const EDGE = 8;     // the least the list may sit from the window's edge

let menu: HTMLDivElement | null = null;
let openFace: HTMLButtonElement | null = null;
let openEntries: readonly Entry[] = [];
let openPick: ((value: string | null) => void) | null = null;
let stopListening: (() => void) | null = null;

/** The drop-down a colour property is edited with: the face a person presses. */
export function colourSelect(options: ColourSelectOptions): HTMLButtonElement {
  const entries = entriesOf(options);
  const face = document.createElement('button');
  face.type = 'button';
  face.className = 'colour-select-face';
  face.setAttribute('aria-haspopup', 'listbox');
  face.setAttribute('aria-expanded', 'false');
  face.setAttribute('aria-label', options.label);
  face.disabled = options.disabled === true;
  const value = options.free ? null : options.value;
  face.append(faceOf(entries, value));
  face.addEventListener('click', () => {
    if (openFace === face) { close(); return; }
    open(face, entries, value, options.pick);
  });
  return face;
}

function entriesOf(options: ColourSelectOptions): Entry[] {
  const out: Entry[] = [];
  if (options.free !== undefined) out.push({ value: null, label: t('profile.notFixed'), colour: null });
  for (const choice of options.choices) out.push({ value: choice.value, label: choice.label, colour: choice.value });
  return out;
}

function open(face: HTMLButtonElement, entries: readonly Entry[], value: string | null, pick: (value: string | null) => void): void {
  close();
  const list = listMenu();
  list.replaceChildren(...entries.map(entry => option(entry, value)));
  list.hidden = false;
  face.setAttribute('aria-expanded', 'true');
  openFace = face; openEntries = entries; openPick = pick;

  const box = face.getBoundingClientRect();
  const width = list.offsetWidth;
  const height = list.offsetHeight;
  const below = box.bottom + GAP;
  const top = below + height <= window.innerHeight - EDGE ? below : Math.max(EDGE, box.top - height - GAP);
  const left = Math.max(EDGE, Math.min(box.left, window.innerWidth - width - EDGE));
  list.style.left = `${Math.round(left)}px`;
  list.style.top = `${Math.round(top)}px`;

  const onDocumentClick = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!list.contains(target) && !face.contains(target)) close();
  };
  const onKeyDown = (event: KeyboardEvent): void => { if (event.key === 'Escape') { close(); face.focus(); } };
  const onWindowMove = (): void => close();
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onWindowMove);
  window.addEventListener('scroll', onWindowMove, true);
  stopListening = () => {
    document.removeEventListener('click', onDocumentClick);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onWindowMove);
    window.removeEventListener('scroll', onWindowMove, true);
  };
}

function close(): void {
  if (menu) menu.hidden = true;
  openFace?.setAttribute('aria-expanded', 'false');
  stopListening?.();
  openFace = null; openEntries = []; openPick = null; stopListening = null;
}

function listMenu(): HTMLDivElement {
  if (!menu) {
    menu = document.createElement('div');
    menu.className = 'colour-select-list';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    document.body.append(menu);
  }
  return menu;
}

function option(entry: Entry, current: string | null): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'colour-select-opt';
  button.setAttribute('role', 'option');
  button.dataset.value = entry.value ?? 'free';
  button.setAttribute('aria-selected', String(entry.value === current));
  if (entry.colour) button.append(swatch(entry.colour));
  button.append(nameSpan(entry.label));
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    const face = openFace;
    if (face) face.replaceChildren(faceOf(openEntries, entry.value));
    openPick?.(entry.value);
    close();
  });
  return button;
}

function faceOf(entries: readonly Entry[], value: string | null): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const entry = entries.find(one => one.value === value) ?? null;
  if (entry?.colour) fragment.append(swatch(entry.colour));
  fragment.append(nameSpan(entry?.label ?? ''), caret());
  return fragment;
}

function nameSpan(label: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'colour-select-name';
  span.textContent = label;
  return span;
}

function swatch(colour: string): HTMLSpanElement {
  const dot = document.createElement('span');
  dot.className = 'colour-swatch';
  dot.style.background = colour;
  return dot;
}

function caret(): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'colour-select-caret';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  return span;
}
