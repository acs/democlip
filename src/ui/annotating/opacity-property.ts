// The one shared **opacity** property: how strongly an annotation is painted over the picture.
//
// Every drawn annotation has it, whatever its kind — the arrow, the picture, the line of
// text, the lens — so it is one descriptor built here rather than a property each kind
// declares, exactly as the shared **duration** is. The value is shown as a percentage and
// written back through `Annotation.withOpacity`, so the range and the clamping live with the
// value object in the domain and announcing, the one undo and keeping it are the clip's.
//
// It is offered only by the kinds that are drawn: a **sound** is heard, not drawn, so its
// plugin declares no opacity and a value no renderer reads is never made.

import type { Annotation } from '../../domain/annotation/Annotation.js';
import {
  MAX_OPACITY, MIN_OPACITY, OPACITY_STEP, isOpacity,
} from '../../domain/annotation/AnnotationOpacity.js';
import type { AnnotationProperty } from './annotation-plugin.js';

/** The shared opacity property, shown as a percentage of full strength. */
export function opacityProperty(): AnnotationProperty {
  return {
    id: 'opacity',
    label: 'Opacity',
    control: 'number',
    min: MIN_OPACITY * 100,
    max: MAX_OPACITY * 100,
    step: OPACITY_STEP * 100,
    suffix: '%',
    value: (annotation: Annotation) => String(Math.round(annotation.opacity * 100)),
    with: (annotation: Annotation, value: string) => {
      const percent = Number(value);
      if (!Number.isFinite(percent)) return null;
      const opacity = percent / 100;
      return isOpacity(opacity) ? annotation.withOpacity(opacity) : null;
    },
  };
}
