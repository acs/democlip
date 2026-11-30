// The encoder adapter: Mediabunny and WebCodecs, offline.
//
// It encodes the plan and draws nothing itself. The annotations, the dissolve and
// the preview come from the FrameRendererPort the composition root injects, so this
// module imports no view.

import {
  AudioBufferSource, BufferSource, BufferTarget, CanvasSource, Input, MP4, Mp4OutputFormat, Output,
  Quality, VideoSampleSink, WEBM, WebMOutputFormat,
} from 'mediabunny';
import type { ExportPlan, ExportStep } from '../domain/clip/ExportPlan.js';
import type { Take } from '../domain/clip/Take.js';
import { ClipSize } from '../domain/clip/ClipSize.js';
import type { Frame } from '../domain/clip/ClipSize.js';
import type { ExportTarget } from '../domain/export/ExportTarget.js';
import type {
  EncodedVideo, EncoderPort, ExportStats, FrameRendererPort, EncodeOptions,
} from '../application/ports/EncoderPort.js';
import { fitsBudget as budgetFits, specFor, videoBitrate } from './export-target.js';
import type { VideoCodecChoice } from './export-target.js';
import { firstPresentedSample } from './first-sample.js';
import { gainOf, measureKept } from './sound-boost.js';
import { stockSounds } from './stock-sounds.js';
import type { Sounding } from '../domain/clip/ExportPlan.js';
import { SOUND_LEVEL } from '../domain/sound/StockSounds.js';
import { CARD_BG_ALPHA, type IntroCard } from '../domain/clip/IntroCard.js';

const AUDIO_BITRATE = 128_000;
const KEYFRAME_S = 2;
const SAMPLE_RATE = 48_000;
const REPORT_EVERY = 8;
/** A card — at the head or the end of a file — is drawn at this rate: a still, so it costs little. */
const CARD_FPS = 30;
/** The rate a sound-only stretch is filled at in a file that has a picture elsewhere. */
const BLACK_FPS = 30;

export class EncoderAdapter implements EncoderPort {
  available(): boolean {
    return typeof VideoEncoder === 'function' && typeof AudioEncoder === 'function';
  }

  fitsBudget(
    target: ExportTarget,
    seconds: number,
    picture: { readonly width: number; readonly height: number },
    maxBytes: number,
  ): boolean {
    // The same picture and the same bitrate the encode below will take, so the answer
    // cannot disagree with what the file would come to.
    const size = specFor(target).picture(picture.width, picture.height);
    return budgetFits(size.width, size.height, { seconds, bytes: maxBytes });
  }

  async encode(plan: ExportPlan, renderer: FrameRendererPort, options: EncodeOptions): Promise<EncodedVideo> {
    const target = options.target;
    const spec = specFor(target);
    const started = performance.now();
    const takes = plan.takes;
    if (!plan.pieces.length) throw new Error('nothing to export');

    // A clip of sound-only takes is written as a sound file: no canvas, no video codec,
    // and no title card, which is a picture drawn over another picture.
    if (plan.soundOnly) return encodeSound(plan, target, spec, started, options.onProgress);

    const canvas = document.createElement('canvas');
    const picture = spec.picture(options.width ?? 1280, options.height ?? 720);
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2D context for the export');

    const bitrate = videoBitrate(canvas.width, canvas.height, options.maxBytes
      ? { seconds: plan.total, bytes: options.maxBytes }
      : undefined);
    const codec = await pickVideoCodec(spec, canvas.width, canvas.height, bitrate);
    if (!codec) throw new Error(`this browser cannot encode ${target.toUpperCase()} offline`);
    const audio = await renderAudio(plan);

    const output = new Output({
      format: target === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target: new BufferTarget(),
    });
    const video = new CanvasSource(canvas, {
      codec,
      quality: new Quality({ bitrate }),
      keyFrameInterval: KEYFRAME_S,
    });
    output.addVideoTrack(video);
    const sound = audio
      ? new AudioBufferSource({ codec: spec.audio, quality: new Quality({ bitrate: AUDIO_BITRATE }) })
      : null;
    if (sound) output.addAudioTrack(sound);

    await output.start();
    let frames = 0;

    // The cards the file wears — at its head and at its end: a frame from the middle of the
    // recording, held still, laid down at half strength, with the card drawn over it. The same
    // still answers both, so the file opens and closes over the same backdrop.
    const still = (plan.intro || plan.outro) ? await cardStill(plan, takes, canvas.width, canvas.height) : null;
    if (plan.intro && still) {
      frames += await writeCard(context, video, renderer, still, plan.intro, plan.recordingLength, 0);
    }

    for (const step of plan.steps) {
      if (step.joinAt !== null) renderer.hold(context);

      const input = new Input({
        source: new BufferSource(await takes[step.takeIndex].blob.arrayBuffer()),
        // A recorded take is a WebM; an imported one may be an MP4. Both are read
        // by the same decoder, so both are offered and the container decides.
        formats: [WEBM, MP4],
      });
      try {
        const track = await input.getPrimaryVideoTrack();
        // A sound-only take in a clip that has a picture elsewhere: its stretch is
        // written as black, the way a video player with no frame would show it, and its
        // sound still comes through the audio track.
        if (!track) {
          frames += await addBlackFrames(plan, context, video, renderer, step);
          continue;
        }
        const first = await input.getFirstTimestamp();
        const to = step.localTo + first;

        for await (const frame of new VideoSampleSink(track).samples(first, to)) {
          try {
            const source = plan.startOf(step.takeIndex) + (frame.timestamp - first);
            // A frame inside a cut is not part of the file. It used to be drawn at the time
            // just before the cut — the moment `outputTimeOf` gives a cut — which wrote the cut's
            // own picture into the file as samples of no duration. A cut's frames are skipped.
            if (plan.isCut(source)) continue;
            const at = plan.outputTimeOf(source);
            if (at < -0.001 || at > plan.total + 0.001) continue;

            const alpha = step.joinAt === null ? null : renderer.dissolve(context, at - step.joinAt);
            if (alpha === null) {
              // No dissolve in play: the letterbox around a take of another shape is
              // the clip's background, not the frame the last take left behind.
              context.globalAlpha = 1;
              context.fillStyle = '#000';
              context.fillRect(0, 0, canvas.width, canvas.height);
            }
            const fit = fitIn(canvas.width, canvas.height, { width: frame.displayWidth, height: frame.displayHeight });
            context.globalAlpha = alpha ?? 1;
            frame.draw(context, fit.x, fit.y, fit.width, fit.height);
            context.globalAlpha = 1;
            renderer.draw(context, {
              sourceTime: source, outputTime: at, annotations: plan.annotationsAt(source),
              recordingLength: plan.recordingLength,
            });
            renderer.preview(context);

            await video.add(at, frame.duration);
            frames++;
            if (frames % REPORT_EVERY === 0) options.onProgress?.(source);
          } finally {
            frame.close();
          }
        }
      } finally {
        input.dispose();
      }
    }
    // The card at the end, if the export has one: the same still, laid down after the recording.
    if (plan.outro && still) {
      frames += await writeCard(context, video, renderer, still, plan.outro, plan.recordingLength, plan.outroAt);
    }
    if (!frames) throw new Error('no frames came back from the takes');
    if (sound && audio) await sound.add(audio);
    await output.finalize();

    const buffer = output.target.buffer;
    if (!buffer) throw new Error('the encoder wrote no file');
    const blob = new Blob([buffer], { type: spec.mime });
    const ms = performance.now() - started;
    const stats: ExportStats = {
      bytes: blob.size,
      seconds: plan.total,
      frames,
      realtime: plan.total > 0 ? plan.total * 1000 / ms : 0,
    };
    return { blob, stats };
  }
}

/**
 * A **sound-only** clip written as a sound file: the audio track alone, in the
 * container the target names — WebM's Opus, or MP4's AAC — and no video track at all.
 * The file is what a person hears, which is the whole of the clip.
 */
async function encodeSound(
  plan: ExportPlan,
  target: ExportTarget,
  spec: ReturnType<typeof specFor>,
  started: number,
  onProgress?: (source: number) => void,
): Promise<EncodedVideo> {
  if (!plan.audio) throw new Error('this clip has no sound to write');
  const audio = await renderAudio(plan);
  if (!audio) throw new Error('the sound could not be read back from the takes');

  const output = new Output({
    format: target === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const sound = new AudioBufferSource({ codec: spec.audio, quality: new Quality({ bitrate: AUDIO_BITRATE }) });
  output.addAudioTrack(sound);
  await output.start();
  await sound.add(audio);
  await output.finalize();
  onProgress?.(plan.to);

  const buffer = output.target.buffer;
  if (!buffer) throw new Error('the encoder wrote no file');
  const blob = new Blob([buffer], { type: target === 'mp4' ? 'audio/mp4' : 'audio/webm' });
  const ms = performance.now() - started;
  return {
    blob,
    stats: {
      bytes: blob.size,
      seconds: plan.total,
      frames: 0,
      realtime: plan.total > 0 ? plan.total * 1000 / ms : 0,
    },
  };
}

/**
 * A stretch of a **sound-only** take, inside a file that has a picture elsewhere: black
 * frames at the take's place on the output timeline, with whatever is drawn over the
 * clip, so the file's picture and sound stay in step across the join.
 */
async function addBlackFrames(
  plan: ExportPlan,
  context: CanvasRenderingContext2D,
  video: CanvasSource,
  renderer: FrameRendererPort,
  step: ExportStep,
): Promise<number> {
  let frames = 0;
  for (const piece of plan.pieces) {
    if (piece.takeIndex !== step.takeIndex) continue;
    const end = piece.at + (piece.to - piece.from);
    for (let at = piece.at; at < end - 0.0001; at += 1 / BLACK_FPS) {
      const duration = Math.min(1 / BLACK_FPS, end - at);
      const source = piece.from + (at - piece.at);
      context.globalAlpha = 1;
      context.fillStyle = '#000';
      context.fillRect(0, 0, context.canvas.width, context.canvas.height);
      renderer.draw(context, {
        sourceTime: source,
        outputTime: at,
        annotations: plan.annotationsAt(source),
        recordingLength: plan.recordingLength,
      });
      renderer.preview(context);
      await video.add(at, duration);
      frames++;
    }
  }
  return frames;
}

/**
 * The rectangle a sample is drawn into for the export's picture: the whole of it,
 * scaled and centred, with the clip's background around it. The picture edge is the
 * one that runs out first, so nothing is cropped and nothing is stretched.
 */
function fitIn(width: number, height: number, picture: { width: number; height: number }): Frame {
  const size = ClipSize.of(width, height);
  return size ? size.frameFor(picture) : { x: 0, y: 0, width, height };
}

/**
 * Write one card — at the head or at the end of the file: the still held on the canvas at half
 * strength, with the card drawn over it, from `from` for the card's own seconds. Returns how many
 * frames were written.
 */
async function writeCard(
  context: CanvasRenderingContext2D,
  video: CanvasSource,
  renderer: FrameRendererPort,
  still: HTMLCanvasElement,
  card: IntroCard,
  recordingLength: number,
  from: number,
): Promise<number> {
  const step = 1 / CARD_FPS;
  let frames = 0;
  for (let at = from; at < from + card.seconds - 0.0001; at += step) {
    const duration = Math.min(step, from + card.seconds - at);
    context.globalAlpha = 1;
    context.fillStyle = '#000';
    context.fillRect(0, 0, context.canvas.width, context.canvas.height);
    context.globalAlpha = CARD_BG_ALPHA;
    context.drawImage(still, 0, 0);
    context.globalAlpha = 1;
    renderer.draw(context, {
      sourceTime: 0,
      outputTime: at,
      annotations: [],
      recordingLength,
      card: { title: card.title, description: card.description, stamp: card.stamp, logo: card.logo },
    });
    renderer.preview(context);
    await video.add(at, duration);
    frames++;
  }
  return frames;
}

/**
 * The frame the card is drawn over: a moment from the **middle** of the kept recording, held
 * on a canvas of the export's own size — past any opening transition, so the branding is not
 * drawn over a fade-in. The stretches are walked to the piece the moment falls in; a piece
 * with no picture falls back to the first kept picture, and a clip with no picture at all
 * returns null. A detached canvas rather than the decoder's own sample, so it stays valid
 * after the input is disposed.
 */
async function cardStill(
  plan: ExportPlan,
  takes: readonly Take[],
  width: number,
  height: number,
): Promise<HTMLCanvasElement | null> {
  const at = plan.cardSource();
  const middle = plan.pieces.find(piece => at >= piece.from && at < piece.to) ?? null;
  if (middle) {
    const local = at - plan.startOf(middle.takeIndex);
    const still = await stillOf(takes[middle.takeIndex], width, height, local);
    if (still) return still;
  }
  return firstStill(plan, takes, width, height);
}

/** The first kept frame that has a picture, for a clip whose middle stretch has none. */
async function firstStill(
  plan: ExportPlan,
  takes: readonly Take[],
  width: number,
  height: number,
): Promise<HTMLCanvasElement | null> {
  for (const piece of plan.pieces) {
    const still = await stillOf(takes[piece.takeIndex], width, height, piece.from - plan.startOf(piece.takeIndex));
    if (still) return still;
  }
  return null;
}

/** One take's frame, `local` seconds into it, drawn into the export's picture. */
async function stillOf(
  take: Take,
  width: number,
  height: number,
  local: number,
): Promise<HTMLCanvasElement | null> {
  const input = new Input({
    source: new BufferSource(await take.blob.arrayBuffer()),
    formats: [WEBM, MP4],
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const first = await input.getFirstTimestamp();
    const sample = await firstPresentedSample(new VideoSampleSink(track), first + Math.max(0, local));
    if (!sample) return null;
    const still = document.createElement('canvas');
    still.width = width;
    still.height = height;
    const stillContext = still.getContext('2d');
    if (!stillContext) { sample.close(); return null; }
    stillContext.fillStyle = '#000';
    stillContext.fillRect(0, 0, width, height);
    const fit = fitIn(width, height, { width: sample.displayWidth, height: sample.displayHeight });
    sample.draw(stillContext, fit.x, fit.y, fit.width, fit.height);
    sample.close();
    return still;
  } finally {
    input.dispose();
  }
}

async function pickVideoCodec(
  spec: ReturnType<typeof specFor>,
  width: number,
  height: number,
  bitrate: number,
): Promise<VideoCodecChoice['name'] | null> {
  for (const choice of spec.video) {
    for (const probe of choice.probes(width, height)) {
      try {
        const support = await VideoEncoder.isConfigSupported({ codec: probe, width, height, bitrate });
        if (support.supported) return choice.name;
      } catch { /* an unknown codec */ }
    }
  }
  return null;
}

async function renderAudio(plan: ExportPlan): Promise<AudioBuffer | null> {
  if (!plan.audio) return null;
  const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(plan.total * SAMPLE_RATE)), SAMPLE_RATE);
  const decoded = new Map<number, AudioBuffer | null>();
  for (let i = 0; i < plan.pieces.length; i++) {
    const piece = plan.pieces[i];
    let buffer = decoded.get(piece.takeIndex);
    if (buffer === undefined) {
      buffer = await decodeOrNull(context, plan.takes[piece.takeIndex].blob);
      decoded.set(piece.takeIndex, buffer);
    }
    // A take with no sound of its own — an imported video — is silence over its
    // stretch, not a reason to fail the whole export.
    if (!buffer) continue;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = 1;
    const length = piece.to - piece.from;
    if (plan.joinsPrev(i)) {
      gain.gain.setValueAtTime(0, piece.at);
      gain.gain.linearRampToValueAtTime(1, piece.at + Math.min(plan.fadeSeconds, length));
    }
    if (plan.joinsNext(i) && length > plan.fadeSeconds) {
      gain.gain.setValueAtTime(1, piece.at + length - plan.fadeSeconds);
      gain.gain.linearRampToValueAtTime(0, piece.at + length);
    }
    source.connect(gain).connect(context.destination);
    source.start(piece.at, piece.from - plan.startOf(piece.takeIndex), length);
  }
  const mixed = await context.startRendering();
  // The clip's own switch: bring the sound to the target with peak safety. It is one gain over
  // the mix, measured from the takes the mix was decoded from, so the export measures exactly
  // what the review does and pays no second decode for it.
  if (plan.soundBoost) {
    const gain = gainOf(measureKept(decoded, plan.localPieces()));
    if (gain !== 1) {
      for (let c = 0; c < mixed.numberOfChannels; c++) {
        const data = mixed.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] *= gain;
      }
    }
  }
  // The **sound annotations**, added over the boosted recording: they are not measured by the
  // boost and not lifted by it, so placing one never changes the recording's loudness. Each is
  // added at the moment the plan answers, in the file's own seconds, a cut already taken out.
  await addSounds(mixed, plan.soundings());
  return mixed;
}

/** Add the sound annotations' stock sounds over the already-rendered mix. */
async function addSounds(target: AudioBuffer, soundings: readonly Sounding[]): Promise<void> {
  if (!soundings.length) return;
  for (const sounding of soundings) {
    const source = await stockSounds.buffer(sounding.sound);
    if (!source) continue;                       // a sound the app cannot read is silence, not a failure
    addStockSound(target, source, sounding, SOUND_LEVEL);
  }
}

/**
 * One kept part of one sound, added into `target`: `length` seconds of `source` from `from`,
 * at `at`, scaled by `gain`. Both buffers are at the mixing rate and mono or stereo, so a mono
 * sound is heard through both channels, as the review plays it.
 */
function addStockSound(target: AudioBuffer, source: AudioBuffer, sounding: Sounding, gain: number): void {
  const rate = target.sampleRate;
  const start = Math.max(0, Math.round(sounding.at * rate));
  const from = Math.max(0, Math.round(sounding.from * source.sampleRate));
  const count = Math.min(
    Math.round(sounding.length * rate),
    source.length - from,
    target.length - start,
  );
  if (!(count > 0)) return;
  for (let c = 0; c < target.numberOfChannels; c++) {
    const out = target.getChannelData(c);
    const src = source.getChannelData(Math.min(c, source.numberOfChannels - 1));
    for (let i = 0; i < count; i++) out[start + i] += src[from + i] * gain;
  }
}

/** A take's sound, or null when it has none (an imported video, a silent file). */
async function decodeOrNull(context: BaseAudioContext, blob: Blob): Promise<AudioBuffer | null> {
  try {
    return await context.decodeAudioData(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

export const encoder = new EncoderAdapter();
