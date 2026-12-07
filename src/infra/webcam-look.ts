// The webcam look, drawn in the browser.
//
// A **webcam look** is how the camera picture is drawn before it is recorded. The
// plain camera is `none`; `cartoon` draws it as a flat, inked drawing of the person,
// so the face is not shown as itself.
//
// The look is a property of the **capture**, not of the clip or the take: the webcam
// is composited into a take as it records and a take is never re-encoded, so the
// drawing is baked into the recording and the raw frame is never written down. That is
// also why it is the private option — what leaves the browser is the drawing alone.
//
// The drawing is made to **obscure**, not to flatter: the camera is first flattened
// into a small picture — a face becomes a handful of broad patches — and only then is
// the line drawn over it, so the detail that says *which* face is gone before a stroke
// is laid. On the flattened picture a posterised colour is flat regions, the luma is
// Sobel-edged into an outline, and the two are combined. Because the look is applied to
// the pixels of every frame, an expression — a blink, a smile, a turn of the head — is
// carried through with no face model and no tracking.

/** The looks the app draws. A look from a later build is refused, not kept. */
export type WebcamLook = 'none' | 'cartoon';

// The short side, in pixels, of the picture the camera is flattened into before it is
// drawn. This is the obfuscation: at about an eighth of a 720p frame a face is a shape
// and not a likeness, and the drawing that follows can only put back what is in it. A
// larger number keeps more of the face; a smaller one hides more.
const LOOK_SIDE = 96;
// How far the Sobel and the flattening reach, in flattened pixels.
const KERNEL = 2;
// Posterise to this many levels per channel: the flat cel look.
const LEVELS = 3;
// How hard the bilateral filter holds an edge: a small difference in luma is smoothed
// away, a large one is left alone.
const EDGE_KEEP = 9;
// The Sobel response — the luminance change per pixel — that counts as a line, and how
// sharply one is inked. The floor matters more than the gain: without it a *smooth*
// gradient (a cheek, a wall) has a small but constant response, so the whole picture is
// washed with a grey ink and a face comes out shadowed. With the floor, only a jump
// worth drawing is inked, and the rest is left as flat colour.
const EDGE_FLOOR = 0.035;
const EDGE_GAIN = 22;
// The least a line may darken a pixel to. An edge that painted the whole way to the ink
// turns a face into a shading of black — a drawn line reads better light, so the ink is
// laid at four fifths.
const EDGE_INK = 0.8;
// The colour of an ink line — a soft grey-blue, not a black, so it reads as a drawn line
// over the flat colour rather than a shadow.
const INK = 'vec3(0.14, 0.14, 0.18)';
// The flat colour is lifted before it is drawn, so the drawing comes out about as bright
// as the picture it is made from. A little under one lifts the mid-tones and leaves the
// darkest patch — and the ink — alone.
const LIFT = 0.9;

const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uEdgeKeep;
uniform float uLevels;
uniform float uEdge;

const vec3 LUMA = vec3(0.299, 0.587, 0.114);
float luma(vec3 c) { return dot(c, LUMA); }

void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float lc = luma(c);

  // A 3x3 bilateral blur: each neighbour counts by how close its luma is to ours, so a
  // face flattens into patches and an edge — a lash, a lip, a jaw — is left alone.
  vec3 s0 = texture2D(uTex, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 s1 = texture2D(uTex, vUv + vec2( 0.0, -1.0) * uTexel).rgb;
  vec3 s2 = texture2D(uTex, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
  vec3 s3 = texture2D(uTex, vUv + vec2(-1.0,  0.0) * uTexel).rgb;
  vec3 s4 = c;
  vec3 s5 = texture2D(uTex, vUv + vec2( 1.0,  0.0) * uTexel).rgb;
  vec3 s6 = texture2D(uTex, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
  vec3 s7 = texture2D(uTex, vUv + vec2( 0.0,  1.0) * uTexel).rgb;
  vec3 s8 = texture2D(uTex, vUv + vec2( 1.0,  1.0) * uTexel).rgb;

  float l0 = luma(s0); float l1 = luma(s1); float l2 = luma(s2);
  float l3 = luma(s3); float l4 = lc;       float l5 = luma(s5);
  float l6 = luma(s6); float l7 = luma(s7); float l8 = luma(s8);

  float w0 = exp(-abs(l0 - lc) * uEdgeKeep);
  float w1 = exp(-abs(l1 - lc) * uEdgeKeep);
  float w2 = exp(-abs(l2 - lc) * uEdgeKeep);
  float w3 = exp(-abs(l3 - lc) * uEdgeKeep);
  float w4 = 1.0;
  float w5 = exp(-abs(l5 - lc) * uEdgeKeep);
  float w6 = exp(-abs(l6 - lc) * uEdgeKeep);
  float w7 = exp(-abs(l7 - lc) * uEdgeKeep);
  float w8 = exp(-abs(l8 - lc) * uEdgeKeep);
  float wsum = w0 + w1 + w2 + w3 + w4 + w5 + w6 + w7 + w8;
  vec3 smooth = (s0*w0 + s1*w1 + s2*w2 + s3*w3 + s4*w4 + s5*w5 + s6*w6 + s7*w7 + s8*w8) / wsum;

  // Sobel over the samples, a radius apart: the ink line. The response is divided by the
  // spacing the samples were taken at, so it is the luminance change per pixel whatever
  // the radius — and only a change over the floor is a line.
  float gx = -l0 - 2.0 * l3 - l6 + l2 + 2.0 * l5 + l8;
  float gy = -l0 - 2.0 * l1 - l2 + l6 + 2.0 * l7 + l8;
  float e = length(vec2(gx, gy)) / (8.0 * uRadius);
  float edge = clamp((e - ${EDGE_FLOOR}) * uEdge, 0.0, 1.0);

  // Flatten the colour, then let it out a little, so the patches read as paint; lift it
  // so the drawing comes out about as bright as the picture, not a shade of it.
  vec3 cel = floor(smooth * uLevels + 0.5) / uLevels;
  float g = luma(cel);
  cel = mix(vec3(g), cel, 1.35);
  cel = pow(cel, vec3(${LIFT}));

  // ...and the line is a soft grey at four fifths, so an edge is a stroke of ink rather
  // than a hole into black.
  gl_FragColor = vec4(mix(cel, ${INK}, edge * ${EDGE_INK}), 1.0);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('DemoClip: could not create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`DemoClip: the webcam look shader did not compile: ${log ?? ''}`);
  }
  return shader;
}

/** The look's GPU program, or throws when this browser cannot compile one. */
function buildProgram(gl: WebGLRenderingContext): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error('DemoClip: could not create a program');
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`DemoClip: the webcam look program did not link: ${log ?? ''}`);
  }
  return program;
}

/**
 * One looked webcam stream: the raw camera flattened into a small canvas and drawn from
 * it through the shader into the output canvas, and that canvas as a stream. The app
 * reads the looked stream everywhere — the preview, the live strip and the compositor —
 * so what is recorded is what is shown, and the raw frame exists only between the camera
 * and this canvas.
 */
export class WebcamLookStream {
  private readonly canvas: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement;
  private readonly smallCtx: CanvasRenderingContext2D | null;
  private readonly video: HTMLVideoElement;
  private readonly output: MediaStream;
  private readonly gl: WebGLRenderingContext | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly program: WebGLProgram | null = null;
  private readonly texture: WebGLTexture | null = null;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private frame = 0;

  constructor(raw: MediaStream, width: number, height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.max(2, Math.round(width));
    this.canvas.height = Math.max(2, Math.round(height));

    // The picture the shader draws from is a small one, so a face reaches it as a few
    // broad patches and the likeness is already gone. The output stays the camera's own
    // size, so the take keeps its size and the flattening is the drawing, not the frame.
    this.small = document.createElement('canvas');
    this.small.width = 2;
    this.small.height = 2;
    this.smallCtx = this.small.getContext('2d');
    if (this.smallCtx) this.smallCtx.imageSmoothingQuality = 'high';

    // WebGL draws the look; a browser without it gets a flat, high-contrast pass from
    // the 2D context instead, so the look is never a silent no-op.
    const gl = this.canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    this.gl = gl;
    this.ctx = gl ? null : this.canvas.getContext('2d');
    if (gl) {
      this.program = buildProgram(gl);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(this.program, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      this.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // The picture's rows run top to bottom; flipping at upload makes v=0 its own
      // bottom, so the drawn frame is upright.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

      for (const name of ['uTex', 'uTexel', 'uRadius', 'uEdgeKeep', 'uLevels', 'uEdge']) {
        this.uniforms.set(name, gl.getUniformLocation(this.program, name));
      }
      gl.useProgram(this.program);
      gl.uniform1i(this.uniforms.get('uTex') ?? null, 0);
      gl.uniform1f(this.uniforms.get('uEdgeKeep') ?? null, EDGE_KEEP);
      gl.uniform1f(this.uniforms.get('uLevels') ?? null, LEVELS);
      gl.uniform1f(this.uniforms.get('uEdge') ?? null, EDGE_GAIN);
    }

    this.output = this.canvas.captureStream(30);

    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = raw;
    // The camera's true size only arrives with its first frame; until then the size the
    // caller named is the picture's.
    this.video.addEventListener('loadedmetadata', () => this.fitTo(this.video.videoWidth, this.video.videoHeight));
    void this.video.play().catch(() => {});

    const loop = (): void => {
      this.draw();
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** The looked stream: what the app previews, strips and records. */
  get stream(): MediaStream {
    return this.output;
  }

  stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.video.pause();
    this.video.srcObject = null;
    this.output.getTracks().forEach(track => track.stop());
    if (this.gl && this.program) this.gl.deleteProgram(this.program);
  }

  /** The output is the camera's size; the picture drawn from is the small, flattened one. */
  private fitTo(width: number, height: number): void {
    if (!(width > 0) || !(height > 0)) return;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const scale = Math.min(1, LOOK_SIDE / Math.min(width, height));
    const smallWidth = Math.max(2, Math.round(width * scale));
    const smallHeight = Math.max(2, Math.round(height * scale));
    if (this.small.width !== smallWidth || this.small.height !== smallHeight) {
      this.small.width = smallWidth;
      this.small.height = smallHeight;
    }
  }

  private draw(): void {
    const { videoWidth: width, videoHeight: height } = this.video;
    if (this.video.readyState < 2 || !(width > 0) || !(height > 0)) return;
    this.fitTo(width, height);
    // Flatten first: the small picture is all the shader — and so the drawing — will
    // ever see, and the browser's own downscale is the blur that hides the likeness.
    this.smallCtx?.drawImage(this.video, 0, 0, this.small.width, this.small.height);
    if (this.gl && this.program && this.texture) this.drawGl();
    else if (this.ctx) this.draw2d();
  }

  private drawGl(): void {
    const gl = this.gl as WebGLRenderingContext;
    gl.useProgram(this.program);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.small);
    gl.uniform2f(this.uniforms.get('uTexel') ?? null, KERNEL / this.small.width, KERNEL / this.small.height);
    gl.uniform1f(this.uniforms.get('uRadius') ?? null, KERNEL);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  private draw2d(): void {
    const ctx = this.ctx as CanvasRenderingContext2D;
    ctx.save();
    ctx.filter = 'saturate(1.4) contrast(1.25) brightness(1.04)';
    ctx.drawImage(this.small, 0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }
}
