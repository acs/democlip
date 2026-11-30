// A card's mark, and the watermark's, put into the picture store to be drawn by the image kind.
//
// A logo is a file the app serves itself (`ui/logos.ts`), so it is loaded **by name** from the
// app's own folder: nothing is uploaded, and nothing comes from anywhere else. Its bytes go to the
// **picture store** under `logoPictureId(name)` — the same place a placed image annotation's picture
// lives — so the image kind draws the mark rather than a kind fitted to it, and the card's mark and
// the watermark share one copy of the file.
//
// It is decoded before the first frame that needs it, the way an image annotation's picture is, so
// a card's very first frame wears its mark. A mark that will not load draws nothing and the export
// goes on: a missing file is the same outcome as a clip with no logo, which is the ordinary case.

import { images } from '../../infra/images.js';
import type { Card } from '../../domain/clip/Card.js';
import { ImageAnnotation } from '../../domain/annotation/ImageAnnotation.js';
import { logoFile, logoNameOf, logoPictureId } from '../logos.js';

// One load per picture id, shared by everyone who asks while it runs.
const loading = new Map<string, Promise<void>>();

/**
 * Put the mark a picture id means into the picture store, decoded. Nothing for an id already
 * there, or for a name the app does not serve.
 */
export async function loadLogoPicture(pictureId: string): Promise<void> {
  if (!pictureId || images.get(pictureId)) return;
  const running = loading.get(pictureId);
  if (running) return running;
  const name = logoNameOf(pictureId);
  const file = name ? logoFile(name) : null;
  if (!file) return;

  const run = (async () => {
    try {
      await images.put(pictureId, await (await fetch(file)).blob());
    } catch {
      // Nothing to do and nothing to say: the card is drawn without it.
    } finally {
      loading.delete(pictureId);
    }
  })();
  loading.set(pictureId, run);
  return run;
}

/** Load and decode the logo a name means. Nothing at all for '', or a name with no file. */
export async function loadLogo(name: string): Promise<void> {
  if (!name) return;
  await loadLogoPicture(logoPictureId(name));
}

/** Load the mark a card wears, if it wears one. */
export async function loadCardMark(card: Card | null | undefined): Promise<void> {
  const mark = card?.annotations.find(
    (annotation): annotation is ImageAnnotation => annotation instanceof ImageAnnotation,
  );
  if (mark) await loadLogoPicture(mark.geometry.imageId);
}
