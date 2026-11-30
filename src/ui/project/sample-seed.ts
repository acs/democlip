// The browser half of the sample clip: fetch the file the app serves and import it, so a
// fresh DemoClip **opens on a clip** — the Graditone recording, ready to reproduce the demo
// video from.
//
// The rule — whether to seed at all — is in `sample.ts`; this is only the sequence. It
// reuses the app's own import and recordings use cases, so the sample is an ordinary take
// in an ordinary recording once it is there, and nothing about it is special.
//
// It runs as the app boots and **before** the session is resumed: it opens its own draft,
// imports the file, writes it whole, and **leaves the session on it** — so `resumeClip`,
// which runs next, finds the pointer and opens the sample into the review. A first-time
// arrival therefore lands on the clip rather than an empty draft; pressing **New** finishes
// it into the Default project as usual. It is best-effort — a file that will not fetch or
// read is a warning, never a boot that stops — and a half-made sample is deleted rather
// than left behind.

import { ImportTake } from '../../application/import-take.js';
import { DEFAULT_PROJECT_ID } from '../../domain/project/Project.js';
import { recordingStore } from '../../infra/recording-store.js';
import { takeFile } from '../../infra/take-file.js';
import { images } from '../../infra/images.js';
import { session } from '../../session.js';
import { t } from '../i18n/index.js';
import { agentAskedFor } from '../agent/surface.js';
import { keep } from '../keeping/keep.js';
import { defaultProfileFor, projects, recordings } from './project-flow.js';
import {
  SAMPLE_FILE,
  SAMPLE_FILE_NAME,
  SAMPLE_RECORDING_ID,
  sampleAskedFor,
  shouldSeedSample,
} from './sample.js';

const importTake = new ImportTake({
  clip: session.clip,
  files: takeFile,
  pictures: images,
});

/** Preload the sample into the Default project when the gate allows it, or do nothing. */
export async function seedSampleIfWanted(): Promise<void> {
  const production = import.meta.env.PROD;
  const requested = sampleAskedFor(window.location.search);
  // An agent's page opens on a clean clip, and a dev page that did not ask does nothing:
  // neither fetches, and neither looks at the store at all.
  if (agentAskedFor(window.location.search) || (!production && !requested)) return;

  const [open, list] = await Promise.all([recordingStore.open(), recordings.list()]);
  const wanted = shouldSeedSample({
    production,
    requested,
    driven: false,           // an agent's page already returned above
    freshInstall: !projects.wasStored && list.length === 0,
    // The app opens an empty draft on every load; it is not a session to protect. Only an
    // open recording that already holds a take is.
    sessionInProgress: open !== null
      && list.some(recording => recording.id === open.recordingId && recording.count > 0),
    samplePresent: list.some(recording => recording.id === SAMPLE_RECORDING_ID),
  });
  if (!wanted) return;

  let opened = false;
  try {
    const response = await fetch(SAMPLE_FILE);
    if (!response.ok) throw new Error(`the sample file could not be read (${response.status})`);
    const blob = await response.blob();

    const project = projects.current.get(DEFAULT_PROJECT_ID) ?? projects.current.current();
    await recordings.startFresh(project.id, defaultProfileFor(project), SAMPLE_RECORDING_ID);
    opened = true;
    images.setRecording(SAMPLE_RECORDING_ID);

    const imported = await importTake.run({ name: SAMPLE_FILE_NAME, type: blob.type, blob });
    if (imported.kind !== 'imported') throw new Error(imported.reason);

    session.clip.setProperty('title', t('sample.title'));
    // Write it whole and leave the session on it. `keep.persist` writes the takes, the meta
    // and the open pointer; `resumeClip` then finds the pointer and opens the sample into
    // the review, so a first-time arrival sees the clip. New finishes it as usual.
    const persisted = await keep.persist();
    if (persisted.kind !== 'saved') throw new Error('the sample could not be written');
  } catch (error) {
    console.warn('DemoClip: the sample clip was not preloaded —', error);
    if (opened) {
      await recordings.finish().catch(() => {});
      await recordings.delete(SAMPLE_RECORDING_ID).catch(() => {});
    }
  }
}
