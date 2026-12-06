// Playback of the recorded clip, rendered on the preview canvas with sound.
//
// It runs forwards — the element plays, the sound with it — or backwards, for landing on a
// cut's exact edge: a backwards run cannot play the element, so the frames are drawn by
// seeking, at the clock's rate, over kept time — which is what leaves the cuts out.
//
// The cuts are jumped over as they are reached, without pausing,
// so the cut clip plays as one continuous piece. Two pieces of state make
// that work:
//
//   askedSkip   the cut end already seeked to — each jump is asked for once, not
//               once per frame, so the browser is never re-asked mid-seek
//   seenAt/seenTime   watchdog — if the playhead really will not move, stop
//               rather than leave the transport claiming to play
//
// All of it is the playback in progress — a seek in flight, a stall being
// watched, a join the sound is already down for — so it lives on this object
// rather than in module variables. The transport belongs to the view module that
// owns it; what the session does is end its lifetime, by calling `reset`.

import { currentPhase } from '../../state.js';
import { session } from '../../session.js';
import { ctx, el } from '../dom.js';
import { drawClipFrame, drawSoundOnly } from '../recording/preview.js';
import { drawAnnotations, pictureFor } from '../annotating/annotation-layer.js';
import { clampToClip, typingIn } from '../../util.js';
import { cardFrameSource, cardNow, cardSecondsNow, keptLengthNow, keptOf, outroNow, outroSecondsNow, player, reviewFrame, sourceOf } from './clip.js';
import type { Card } from '../../domain/clip/Card.js';
import { drawCard, drawCardBackground } from '../exporting/card-render.js';
import { loadCardMark } from '../exporting/logo-image.js';
import { FADE_S, elementAudio, fadeIn, fadeOut, fadeReset } from './fade.js';
import { boostNow } from './boost.js';
import { resetSounds, tickSounds, unlockSounds } from './sounds.js';
import { DISSOLVE_S, dissolve } from './dissolve.js';

const PLAY_ICON  = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
const REWIND_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5v14L5 12z"/></svg>';

const STALL_MS  = 2500;   // how long the playhead may stand still before we stop
const SEEK_MS   = 12000;  // ...but a seek gets longer: jumping a cut means seeking
const NUDGE_MS  = 600;    // ...and a seek that left the clip paused gets a moment

// The end of the cut the playhead sits in, in seconds, or null when
// it is not inside one. The cuts are stored as fractions of the clip.
function cutEndFor(t: number): number | null {
  if (!(session.clip.total() > 0)) return null;
  // Asked in seconds: the map holds the cuts in the recording's own time, so
  // the fraction-of-the-clip the app stores never reaches this question.
  return session.clip.timeline().endAt(t);
}

export class Playback {
  private askedSkip = 0;       // cut end already seeked to, so it is asked for once
  private seekSince = 0;       // when the seek in flight started (0 = none)
  private nudgedAt  = 0;       // when playback was last re-asked for after a seek
  private seenAt    = 0;       // watchdog: position of the playhead at the last look
  private seenTime  = 0;       // watchdog: when that look happened
  private joinFaded = false;
  private playing = false;
  private playRaf: number | null = null;   // the sound is down for a join that is coming
  private reversing = false;               // the transport is running backwards
  private revRaf: number | null = null;    // the reverse run's own frame loop
  private revFrom = 0;                     // kept time the reverse started from
  private revAt = 0;                       // when the reverse started, in ms
  private revCard = false;                 // the reverse run has reached the card at the head
  private revOutro = false;                // ...or the final card at the end
  private cardRaf: number | null = null;   // the card lead-in's own frame loop
  private cardLeft = 0;                    // seconds of the card still to show
  private cardAt = 0;                      // when the card lead-in started, in ms
  private showingCard = false;             // the preview is holding the card, not a frame
  private outroRaf: number | null = null;  // the final card's own frame loop
  private outroLeft = 0;                   // seconds of the final card still to show
  private outroAt = 0;                     // when the final card started, in ms
  private showingOutro = false;            // the preview is holding the final card
  private keptAt = 0;                      // where the playhead last stood, in kept time
  private atSource = 0;                    // ...and the same moment in the recording's own time
  private cardDraw = 0;                    // the card draw a seek still owes; a stop voids it

  isPlaying(): boolean {
    return this.playing;
  }

  toggle(): void {
    if (currentPhase() !== 'review') return;
    if (this.playing) this.pause();
    else             this.start();
  }

  start(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    this.stopReverse();
    this.stopCard();
    this.stopOutro();
    // (Re)start from the beginning when the playhead sits at the very end of the timeline —
    // past the recording, in the final card's room or just after it: the head's card first,
    // when the clip wears one, then the recording — the whole timeline from its head. On a
    // card the position is the playback's own; otherwise it is read from the element, which
    // an outside seek may have moved.
    const onCard = this.showingCard || this.showingOutro;
    const atEnd = onCard
      ? this.keptAt >= keptLengthNow() - 0.02
      : player.time() >= session.clip.total() - 0.02;
    if (atEnd) this.toStart();
    this.beginPlayback();
  }

  // Run the frames backwards, as `toggle` runs them forwards: the way to land on a cut's
  // exact edge when a still frame is not enough. The element cannot play backwards, so each
  // frame is drawn by seeking, at the clock's rate — kept time comes down a second a second,
  // the cuts are left out by `sourceOf`, and a frame that falls behind is dropped rather
  // than queued. It is silent, and it stops itself at the start.
  reverse(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    if (this.reversing) { this.pause(); return; }     // it toggles, as ▶ does
    if (!(keptLengthNow() > 0)) return;
    if (this.playing) this.pause();                   // a forward run yields to it
    this.reversing = true;
    this.askedSkip = 0;
    resetSounds();                                    // nothing is heard backwards
    // On a card the position is the playback's own — the element holds the backdrop, not the
    // card's moment — and otherwise it is read from the element, which an outside seek moved.
    this.revFrom = this.showingCard || this.showingOutro ? this.keptAt : keptOf(player.time());
    this.revAt = Date.now();
    this.updateTransport();
    this.reverseLoop();
  }

  // Put the playhead at the very head of the timeline: the card, when the clip has one,
  // and otherwise the recording's first frame.
  private toStart(): void {
    if (cardSecondsNow() > 0) { this.updatePlayheadKept(0); this.showCard(); return; }
    void player.seek(0);
  }

  // Bring the playhead to a moment and hold it there: the frame at that moment,
  // paused. Placing a mark or moving one is a still frame's business — a clip
  // running under the bar is what makes the exact point hard to find.
  hold(time: number): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    this.stopReverse();
    this.stopCard();
    this.stopOutro();
    if (this.playing) this.pause();
    resetSounds();
    const t = clampToClip(time, 0, session.clip.total());
    this.askedSkip = 0;
    this.showingCard = false;
    this.showingOutro = false;
    this.updatePlayhead(t);
    void player.seekAndDraw(t);
  }

  // Hold the card at the head of the timeline: the clip's first frame, with its logo and
  // words drawn over it, and the playhead at the very start. What a click on the card's own
  // room asks for — a moment of the timeline that no recording frame answers.
  holdCard(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    this.stopCard();
    this.stopOutro();
    if (this.playing) this.pause();
    resetSounds();
    this.askedSkip = 0;
    this.showingOutro = false;
    this.updatePlayheadKept(0);
    this.showCard();
  }

  // Hold the final card at the end of the timeline: the same frame, with the clip's logo and
  // the day line over it, and the playhead at the very end. What a click on its own room asks
  // for — a moment of the timeline that no recording frame answers.
  holdOutro(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    this.stopCard();
    this.stopOutro();
    if (this.playing) this.pause();
    resetSounds();
    this.askedSkip = 0;
    this.showingCard = false;
    this.updatePlayheadKept(keptLengthNow());
    this.showOutro();
  }

  /** Bring the card's backdrop in — a seek to the middle of the recording — and draw it. */
  private showCard(): void {
    const draw = ++this.cardDraw;
    void player.seek(cardFrameSource()).then(() => {
      // The seek is a moment of its own: a hold, a play or the other card may have taken the
      // preview since. Only the card still asked for is drawn, so a stale one — the review's
      // own opening card, say — cannot land over the frame a later hold put there.
      if (draw === this.cardDraw) this.drawCardFrame();
    });
  }

  /** The same backdrop for the final card at the end. */
  private showOutro(): void {
    const draw = ++this.cardDraw;
    void player.seek(cardFrameSource()).then(() => {
      if (draw === this.cardDraw) this.drawOutroFrame();
    });
  }

  // Move the playhead marker to a moment, without moving the picture. Drawing the
  // frame means seeking the element, which costs; the marker does not. So while a
  // bar is dragged the marker can follow the pointer on every move and the frame
  // can be drawn at the throttle's rate.
  showHead(time: number): void {
    if (currentPhase() !== 'review') return;
    this.updatePlayhead(clampToClip(time, 0, session.clip.total()));
  }

  private beginPlayback(): void {
    this.playing = true;
    this.askedSkip = 0;
    this.joinFaded = false;
    fadeReset();               // starting again at full, whatever a pause left behind
    dissolve.clear();              // ...and with no dissolve owed from an earlier join
    resetSounds();                 // ...and no sound owed from before the pause
    unlockSounds();                // the sounds' own context is awoken on this press
    // The element's sound is routed through the boost's gain node to be boosted, and that
    // graph is otherwise made lazily by the fades — which a clip with no join never reaches.
    // So it is made here, on the press that started playback, whenever a boost is in force.
    if (boostNow() !== 1) elementAudio();
    this.seenAt = player.time();
    this.seenTime = Date.now();
    this.updateTransport();
    // The card at the head of the timeline holds no video: it is drawn for its seconds, and
    // the recording starts when it is done — the same lead-in the file opens with.
    const card = cardSecondsNow();
    const kept = keptOf(player.time());
    if (card > 0 && kept < card - 0.001) {
      void el.rv.pause();
      this.cardLeft = card - kept;
      this.updatePlayheadKept(kept);
      // The card's backdrop is the middle of the recording: brought in before the card runs.
      void player.seek(cardFrameSource()).then(() => {
        if (!this.playing) return;
        this.cardAt = Date.now();
        this.drawCardFrame();
        this.cardRaf = requestAnimationFrame(() => this.cardLoop());
      });
      return;
    }
    // The playhead in the final card's own room at the end: run the card again from its start.
    if (outroSecondsNow() > 0 && this.keptAt >= card + session.clip.keptLength() - 0.001) {
      this.startOutro();
      return;
    }
    el.rv.play().then(() => this.loop()).catch(() => {
      this.playing = false;
      this.updateTransport();
    });
  }

  // The card's own frames: held for its seconds, then the recording starts. Silent, and
  // nothing is sought while it runs — there is no video to seek.
  private cardLoop(): void {
    if (!this.playing) return;
    const card = cardSecondsNow();
    const kept = card - this.cardLeft + (Date.now() - this.cardAt) / 1000;
    if (kept >= card - 0.001) {
      this.stopCard();
      void player.seek(0).then(() => {
        if (!this.playing) return;
        el.rv.play().then(() => this.loop()).catch(() => { this.playing = false; this.updateTransport(); });
      });
      return;
    }
    this.drawCardFrame();
    this.updatePlayheadKept(kept);
    this.cardRaf = requestAnimationFrame(() => this.cardLoop());
  }

  // The final card's own frames: brought in when the recording has run out, held for its
  // seconds, and then the timeline stops at its very end. Silent, as the head's card is.
  private startOutro(): void {
    const outro = outroSecondsNow();
    if (!(outro > 0)) { this.pause(); return; }
    void el.rv.pause();
    this.outroLeft = outro;
    this.updatePlayheadKept(keptLengthNow() - outro);
    // The final card's backdrop is the middle of the recording, brought in once and held.
    void player.seek(cardFrameSource()).then(() => {
      if (!this.playing) return;
      this.outroAt = Date.now();
      this.drawOutroFrame();
      this.outroRaf = requestAnimationFrame(() => this.outroLoop());
    });
  }

  private outroLoop(): void {
    if (!this.playing) return;
    const total = keptLengthNow();
    const kept = total - this.outroLeft + (Date.now() - this.outroAt) / 1000;
    if (kept >= total - 0.001) {
      this.pause();
      this.updatePlayheadKept(total);   // pause() re-reads the element; the timeline rests at its end
      return;
    }
    this.drawOutroFrame();
    this.updatePlayheadKept(kept);
    this.outroRaf = requestAnimationFrame(() => this.outroLoop());
  }

  // Draw the card on the preview: the clip's first frame held, with its logo and words over
  // it — the same `drawCard` the export renderer draws through, so the two cannot differ.
  private drawCardFrame(): void {
    const card = cardNow();
    if (!card) { this.showingCard = false; this.drawFrame(); return; }
    this.showingCard = true;
    this.showingOutro = false;
    this.paintCard(card);
  }

  // The final card: the same backdrop, its logo and the day line over it.
  private drawOutroFrame(): void {
    const card = outroNow();
    if (!card) { this.showingOutro = false; this.drawFrame(); return; }
    this.showingOutro = true;
    this.showingCard = false;
    this.paintCard(card);
  }

  /** Draw a card over the recording's middle frame, brought down to the card's own strength. */
  private paintCard(card: Card): void {
    void loadCardMark(card);                        // decoded once; the first frames draw bare
    drawCardBackground(ctx, el.cv.width, el.cv.height, card, () => {
      try { drawClipFrame(el.rv, reviewFrame(el.rv)); } catch { /* a frame still decoding */ }
    });
    drawCard(ctx, card, el.cv.width, el.cv.height);
  }

  // The recording's frame at the playhead, drawn again — the preview's other half.
  private drawFrame(): void {
    if (session.clip.hasPicture()) {
      try { drawClipFrame(el.rv, reviewFrame(el.rv)); } catch { /* a frame still decoding */ }
      const at = player.time();
      const shown = session.clip.annotationsAt(at);
      drawAnnotations(ctx, el.cv.width, el.cv.height, shown, null, {
        at, total: session.clip.total(), seconds: DISSOLVE_S,
      }, undefined, pictureFor(ctx, shown));
    } else {
      drawSoundOnly();
    }
  }

  /**
   * Draw what the playhead holds again — the card, when the preview is on it, or the frame —
   * after something behind it moved: a word, a logo or the switch to add the card changes the
   * timeline's head, and the picture has to follow without seeking.
   */
  repaint(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    if (this.showingCard) this.drawCardFrame();
    else if (this.showingOutro) this.drawOutroFrame();
    else this.drawFrame();
  }

  /**
   * Put the element back where the playhead stands, when something moved it behind the
   * playhead's back — the timeline's thumbnail strip seeks the element through the clip to take
   * its frames, and the last seek leaves it at the end, so a press of play would start there and
   * stop at once. Called once a build is over, so play starts where the playhead is. Nothing to
   * do while the element is itself the clock — a run, either way — or while the preview is on a
   * card, which the element does not hold.
   */
  restore(): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    if (this.playing || this.reversing || this.showingCard || this.showingOutro) return;
    void player.seekAndDraw(this.atSource);
  }

  private stopCard(): void {
    this.cardLeft = 0;
    this.cardDraw++;                         // a card draw a seek still owes is now stale
    if (this.cardRaf !== null) { cancelAnimationFrame(this.cardRaf); this.cardRaf = null; }
  }

  private stopOutro(): void {
    this.outroLeft = 0;
    this.cardDraw++;
    if (this.outroRaf !== null) { cancelAnimationFrame(this.outroRaf); this.outroRaf = null; }
  }

  pause(): void {
    this.stopReverse();
    this.stopCard();
    this.stopOutro();
    this.playing = false;
    this.askedSkip = 0;
    this.seekSince = 0;
    this.joinFaded = false;
    if (!el.rv.paused) el.rv.pause();
    fadeReset();               // a fade must never be left half-applied
    dissolve.clear();              // ...nor a dissolve
    resetSounds();                 // ...nor a sound playing
    this.cancelLoop();
    this.updateTransport();
    this.updatePlayhead();
  }

  reset(): void {
    this.stopReverse();
    this.stopCard();
    this.stopOutro();
    this.showingCard = false;
    this.showingOutro = false;
    this.playing = false;
    this.askedSkip = 0;
    this.joinFaded = false;
    this.cancelLoop();
    fadeReset();
    dissolve.clear();
    resetSounds();
    this.updateTransport();
    this.updatePlayhead(0);
  }

  // Jump the playhead to an absolute time (thumbnail scrub), keeping transport state.
  seek(time: number): void {
    if (currentPhase() !== 'review' || el.rv.readyState < 1) return;
    this.stopReverse();
    this.stopCard();
    this.stopOutro();
    const t = clampToClip(time, 0, session.clip.total());
    this.askedSkip = 0;
    resetSounds();
    this.showingCard = false;
    this.showingOutro = false;
    this.updatePlayhead(t);
    if (this.playing) void player.seek(t);
    else             void player.seekAndDraw(t);
  }

  // The playhead is shown in timeline time: the card at the head, then the recording with
  // its cuts closed up, so the head sits where the timeline draws it.
  private updatePlayhead(time?: number): void {
    const at = time ?? player.time();
    this.atSource = at;                      // the playhead's own moment, not just its kept one
    this.updatePlayheadKept(keptOf(at));
  }

  // The playhead at a moment of the timeline in its own seconds — card included — which is
  // how the card region, with no recording frame under it, is shown.
  private updatePlayheadKept(kept: number): void {
    this.keptAt = kept;
    const total = keptLengthNow();
    const pct = total > 0 ? (kept / total) * 100 : 0;
    el.playhead.style.left = Math.max(0, Math.min(pct, 100)).toFixed(2) + '%';
    el.tNow.textContent = kept.toFixed(2) + 's';
  }

  private loop(): void {
    if (!this.playing) return;
    const now = Date.now();

    // A seek is not a stall. Jumping over a cut stretch means seeking, and a
    // MediaRecorder file can take a while over one, so it is allowed its own,
    // longer time before being given up on.
    if (el.rv.seeking) {
      if (!this.seekSince) this.seekSince = now;
      if (now - this.seekSince > SEEK_MS) { this.pause(); return; }
      this.playRaf = requestAnimationFrame(() => this.loop());
      return;
    }
    if (this.seekSince) {
      this.seekSince = 0;
      if (el.rv.paused && !el.rv.ended) {
        // A seek can leave the clip paused; it was playing, so ask it again.
        this.nudgedAt = now;
        void el.rv.play().catch(() => {});
        this.playRaf = requestAnimationFrame(() => this.loop());
        return;
      }
      this.seenAt = player.time(); this.seenTime = now;      // the stall clock starts fresh
    }

    // Watchdog: a playhead that stops moving means a stalled decode, so stop rather
    // than leaving the transport claiming to play.
    if (player.time() !== this.seenAt) { this.seenAt = player.time(); this.seenTime = now; }
    else if (this.seenTime && now - this.seenTime > STALL_MS) { this.pause(); return; }

    if (el.rv.paused && !el.rv.ended) {
      if (now - this.nudgedAt < NUDGE_MS) { this.playRaf = requestAnimationFrame(() => this.loop()); return; }
      this.pause();
      return;
    }

    // A cut stretch is jumped over without pausing, so playback carries straight
    // on. The seek is asked for once and the playhead is left alone until the
    // element comes out of the seek, so the browser is not re-asked every frame.
    const cutEnd = cutEndFor(player.time());
    if (cutEnd !== null) {
      const to = Math.min(cutEnd, session.clip.total());
      if (!el.rv.seeking && this.askedSkip !== to) { this.askedSkip = to; void player.seek(to); }
      this.updatePlayhead(to);
      this.playRaf = requestAnimationFrame(() => this.loop());
      return;
    }
    this.askedSkip = 0;

    if (player.time() >= session.clip.total()) {
      void player.seek(session.clip.total());
      this.startOutro();        // the final card, then stop; pauses at once when there is none
      return;
    }

    // Another recording follows this one, and the video is nearly at its end:
    // bring the sound down over the last FADE_S, so the join is not abrupt. The
    // sound comes back up as the next recording starts.
    if (player.hasNext() && player.takeLeft() <= FADE_S) {
      if (!this.joinFaded) { this.joinFaded = true; fadeOut(); }
    } else {
      this.joinFaded = false;
    }

    // The recording in the video has run out: carry on into the next one, so the
    // joined clip plays as a whole. Its last frame is held, to dissolve away from.
    // The sound annotations keep playing across the join: kept time is continuous there.
    if (player.ended()) {
      dissolve.holdFrame();
      void player.next(this.playing).then(joined => {
        if (!this.playing) return;
        if (!joined) { this.pause(); return; }
        fadeIn(); this.joinFaded = false;      // up from the join's silence
        this.playRaf = requestAnimationFrame(() => this.loop());
      });
      return;
    }

    const hasPicture = session.clip.hasPicture();
    this.showingCard = false;              // the recording is what is on the preview now
    try {
      // A sound-only clip has no picture to play: the preview keeps saying what the file
      // holds while its sound comes from the element.
      if (hasPicture) drawClipFrame(el.rv, reviewFrame(el.rv));
      else drawSoundOnly();
    } catch { /* a frame still decoding — keep the loop alive */ }
    // What is drawn over the picture, at the moment the playhead holds. An annotation
    // comes in and goes out over DISSOLVE_S of its stretch, as a take does at a join.
    // A sound-only clip has no picture for one to be drawn on, and its export holds none.
    if (hasPicture) {
      const at = player.time();
      const shown = session.clip.annotationsAt(at);
      drawAnnotations(ctx, el.cv.width, el.cv.height, shown, null, {
        at, total: session.clip.total(), seconds: DISSOLVE_S,
      }, undefined, pictureFor(ctx, shown));
    }
    this.updatePlayhead();          // video frames on the preview canvas
    tickSounds(keptOf(player.time()));   // and the sound annotations, at the moment they fall
    this.playRaf = requestAnimationFrame(() => this.loop());   // audio comes from the (unmuted) element
  }

  private cancelLoop(): void {
    if (this.playRaf !== null) { cancelAnimationFrame(this.playRaf); this.playRaf = null; }
  }

  // One step of the reverse run: the kept time the clock says has gone by, drawn as the
  // frame it falls on. Through either card — the head's or the end's, which hold no video —
  // the card is drawn instead, and the run carries on to the very start. A seek that fails
  // still schedules the next, so a run is never left stuck mid-way.
  private reverseLoop(): void {
    if (!this.reversing) return;
    const kept = this.revFrom - (Date.now() - this.revAt) / 1000;
    if (kept <= 0) { this.finishReverse(); return; }
    const card = cardSecondsNow();
    // In the final card's own room at the end: the same backdrop, brought in once and held.
    if (kept >= card + session.clip.keptLength() && outroSecondsNow() > 0) {
      if (this.revOutro) {
        this.drawOutroFrame();
        this.updatePlayheadKept(kept);
        this.revRaf = requestAnimationFrame(() => this.reverseLoop());
        return;
      }
      this.revOutro = true;
      void player.seek(cardFrameSource()).then(() => {
        if (!this.reversing) return;
        this.drawOutroFrame();
        this.updatePlayheadKept(kept);
        this.revRaf = requestAnimationFrame(() => this.reverseLoop());
      });
      return;
    }
    this.revOutro = false;
    if (card > 0 && kept < card) {
      // The card's backdrop is brought in once, then held; seeking it every frame would ask
      // the element for the position it already has.
      if (this.revCard) {
        this.drawCardFrame();
        this.updatePlayheadKept(kept);
        this.revRaf = requestAnimationFrame(() => this.reverseLoop());
        return;
      }
      this.revCard = true;
      void player.seek(cardFrameSource()).then(() => {
        if (!this.reversing) return;
        this.drawCardFrame();
        this.updatePlayheadKept(kept);
        this.revRaf = requestAnimationFrame(() => this.reverseLoop());
      });
      return;
    }
    this.revCard = false;
    const source = sourceOf(kept);
    const next = (): void => {
      if (!this.reversing) return;
      this.updatePlayhead(source);
      this.revRaf = requestAnimationFrame(() => this.reverseLoop());
    };
    void player.seekAndDraw(source).then(next, next);
  }

  private finishReverse(): void {
    this.stopReverse();
    this.askedSkip = 0;
    // Rewound to the very head: the card, when the clip wears one, and otherwise the frame.
    if (cardSecondsNow() > 0) {
      this.updatePlayheadKept(0);
      this.showCard();
      this.updateTransport();
      return;
    }
    this.updatePlayhead(0);
    void player.seekAndDraw(0);
    this.updateTransport();
  }

  private stopReverse(): void {
    this.reversing = false;
    this.revCard = false;
    this.revOutro = false;
    if (this.revRaf !== null) { cancelAnimationFrame(this.revRaf); this.revRaf = null; }
  }

  private updateTransport(): void {
    el.playBtn.innerHTML = this.playing ? PAUSE_ICON : PLAY_ICON;
    el.playBtn.classList.toggle('playing', this.playing);
    el.playBtn.setAttribute('aria-label', this.playing ? 'Pause' : 'Play');
    // The other direction, before the play button: it offers the pause it means while the
    // frames run backwards, and the rewind it means while they do not.
    el.rewBtn.innerHTML = this.reversing ? PAUSE_ICON : REWIND_ICON;
    el.rewBtn.classList.toggle('rewinding', this.reversing);
    el.rewBtn.setAttribute('aria-label', this.reversing ? 'Pause' : 'Rewind');
  }
}

export const playback = new Playback();

// The transport from the keyboard: `P` plays and pauses, as the ▶ button does, and `R`
// runs the same frames backwards — the two directions of a jog wheel, which is how a cut
// is found exactly. They are offered only where the transport means something — a clip in
// review, and not while a field has the keys — and a held key does not repeat, since each
// press toggles.
export function initPlaybackKeys(): void {
  window.addEventListener('keydown', evt => {
    if (evt.altKey || evt.ctrlKey || evt.metaKey) return;     // leave the browser's own
    if (evt.repeat || typingIn(evt.target) || currentPhase() !== 'review') return;
    const key = evt.key.toLowerCase();
    if (key === 'p') { evt.preventDefault(); playback.toggle(); }
    else if (key === 'r') { evt.preventDefault(); playback.reverse(); }
  });
}
