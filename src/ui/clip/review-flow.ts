// Opening the review: the player, the strip, the waveform, the marks and the lane.
//
// A take just finished or a clip was restored. The review opens on the whole joined
// clip. A restore announces nothing, so this flow sets every view up.

import { el } from '../dom.js';
import { session } from '../../session.js';
import { player, resizeReview, cardSecondsNow } from './clip.js';
import { playback } from './playback.js';
import { waveform } from './waveform.js';
import { strip } from './timeline-ui.js';
import { renderMarks } from '../cutting/marks.js';
import { renderLane } from '../annotating/annotation-lane.js';
import { renderRuler, updateTimeUI } from './timeline-ui.js';
import { stopMirror } from '../recording/preview.js';
import { refreshBoost } from './boost.js';

export async function openReview(loadIndex: number, park: number): Promise<void> {
  // The preview belongs to the clip from here, so the live source has to let go of
  // it: the mirror runs on its own animation frame, and while it is going it paints
  // the screen or the webcam over every frame the review draws — the recording stops
  // and the picture carries on showing what the camera sees.
  stopMirror();
  playback.reset();
  await player.load(loadIndex);
  resizeReview();       // the canvas is the clip size, not the take's own
  updateTimeUI();
  renderMarks();
  renderLane();
  el.idleOv.classList.add('gone');
  // A sound-only clip has no pictures to take for the strip: the timeline shows its sound
  // instead, filling the room the strip would have taken.
  const hasPicture = session.clip.hasPicture();
  el.timeline.classList.toggle('sound-only', !hasPicture);
  void waveform.build(session.clip.takes.all());
  // The review opens on the head of the timeline: the card, when the clip wears one, and
  // otherwise the moment it was asked to open on.
  const openAt = (): void => {
    if (cardSecondsNow() > 0 && park <= 0) playback.holdCard();
    else playback.seek(park);
  };
  if (hasPicture) {
    void strip.build().then(openAt);
  } else {
    el.thumbs.replaceChildren();
    openAt();
  }
  el.timeline.classList.add('on');
  renderRuler();               // the ruler needs the room it has only now the clip room is open
  el.expStack.style.display = '';
  el.propsBtn.style.display = '';
  // The sound the review will play is the sound the file will carry: take the boost's gain
  // for this clip, in the background, so a play finds it ready.
  refreshBoost();
}
