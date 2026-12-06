// What a clip property's listed value reads as, where it is chosen.
//
// The one place the **export size** joins a choice's name: the size of a file is decided by the
// resolution it is written at, so it belongs beside the resolution — in the clip's own panel and
// in a profile's sheet alike, which is why both ask here rather than each doing it its own way.
// A value that is not a resolution, or a clip with no length or no picture to size, reads as the
// name alone.

import { session } from '../../session.js';
import { ExportResolution } from '../../domain/clip/ExportResolution.js';
import { clipChoiceLabel } from '../i18n/labels.js';
import { keptLengthNow } from './clip.js';
import { estimatePictureText } from './size-estimate.js';

const EXPORT_RESOLUTION_ID = 'exportResolution';

/** The size of the file a clip would write at this export resolution, or null when there is nothing to size. */
export function exportSizeAt(value: string): string | null {
  const clip = session.clip;
  const clipSize = clip.size();
  if (!clipSize || !clip.hasPicture() || !(clip.total() > 0)) return null;
  const picture = ExportResolution.of(value)?.picture(clipSize) ?? clipSize;
  return estimatePictureText(keptLengthNow(), picture.width, picture.height);
}

/** A listed value's name, with the export size beside an export level. */
export function clipChoiceText(propertyId: string, value: string, fallback: string): string {
  const label = clipChoiceLabel(propertyId, value, fallback);
  const size = propertyId === EXPORT_RESOLUTION_ID ? exportSizeAt(value) : null;
  return size ? `${label} · ${size}` : label;
}
