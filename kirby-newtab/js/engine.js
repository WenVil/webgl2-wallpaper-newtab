import {
  COMMON_QUAD_VS,
  FULLSCREEN_VS,
  SIMPLE_TEX_FS,
  BLIPPER_FS,
  RING_RIPPLE_FS,
  RIPPLE_APPLY_FS,
  RIPPLE_SIM_FS,
  WATER_COMPOSITE_FS,
  KIRBY_FS,
  CLOUDS_FS,
  LIGHTSHAFTS_FS,
  PARTICLE_VS,
  PARTICLE_FS,
  BLUR_FS,
} from './shaders.js';
import { createKirbyParticleLayers } from './particles.js';

const SCENE_W = 3840;
const SCENE_H = 2160;
const MAX_INSTANCES = 512;
const SIM_W = 256;
const SIM_H = 144;

// 4 Swimming Blippers matching scene.json [9, 12, 14, 16]:
// 2 swimming from upper-left toward lower-right, 2 mirrored swimming from upper-right toward lower-left
const BLIPPER_ROUTES = [
  { startX: -480, startY: 2560, endX: 4320, endY: 160,  duration: 28, offset: 0.08, flipX: false, scale: 0.64, rot: 0.06,  phase: 0.0 },
  { startX: -320, startY: 1850, endX: 4280, endY: -420, duration: 32, offset: 0.58, flipX: false, scale: 0.58, rot: 0.02,  phase: 1.7 },
  { startX: 4320, startY: 2520, endX: -480, endY: 280,  duration: 30, offset: 0.32, flipX: true,  scale: 0.62, rot: -0.05, phase: 3.1 },
  { startX: 4220, startY: 1750, endX: -420, endY: -360, duration: 35, offset: 0.80, flipX: true,  scale: 0.54, rot: -0.02, phase: 4.5 },
];

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile error: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, uniforms };
}

async function loadTextureSource(url, premultiply) {
  if (typeof createImageBitmap === 'function') {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const bmp = await createImageBitmap(blob, {
        premultiplyAlpha: premultiply ? 'premultiply' : 'none',
        colorSpaceConversion: 'none',
      });
      return { source: bmp, alreadyPremultiplied: premultiply };
    } catch {
      // fallback below
    }
  }
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
    el.src = url;
  });
  return { source: img, alreadyPremultiplied: false };
}

function createTexture(gl, loaded, { premultiply = true, repeat = false, mipmap = false } = {}) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const needUnpackPremul = premultiply && !loaded.alreadyPremultiplied;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, needUnpackPremul ? 1 : 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, loaded.source);
  if (typeof loaded.source.close === 'function') {
    loaded.source.close();
  }

  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  return tex;
}

function createRenderTarget(gl, w, h) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

function createSimRenderTarget(gl, w, h) {
  // Prefer RGBA16F when supported so gentle ripples decay smoothly without 8-bit truncation
  const hasHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  if (hasHalfFloat) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (complete) {
      // 0.5 = neutral flat water height (R = current height, G = previous height)
      gl.clearColor(0.5, 0.5, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fbo, tex, w, h };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
  }
  const rt = createRenderTarget(gl, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
  gl.clearColor(0.5, 0.5, 0.0, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return rt;
}

function destroyRenderTarget(gl, rt) {
  if (!rt) return;
  if (rt.fbo) gl.deleteFramebuffer(rt.fbo);
  if (rt.tex) gl.deleteTexture(rt.tex);
}

export class KirbySceneEngine {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    const powerPref = ['high-performance', 'low-power', 'default'].includes(settings.gpuPreference)
      ? settings.gpuPreference
      : 'default';
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: powerPref,
    });
    if (!this.gl) {
      throw new Error('WebGL2 is required but unavailable in this browser.');
    }

    this.textures = {};
    this.programs = {};
    this.time = 0;
    this.lastTs = 0;
    this.lastDrawTs = 0;
    this.rafId = 0;
    this.running = false;
    this.contextLost = false;
    this.cssW = 1920;
    this.cssH = 1080;

    // Cursor tracking for interactive water ripples & subtle parallax
    this.mouseNorm = { x: 0, y: 0 };
    this.smoothMouse = { x: 0, y: 0 };
    this.curMouseUV = { x: 0.5, y: 0.5 };
    this.simPrevMouseUV = { x: 0.5, y: 0.5 };
    this.mouseHasInput = false;
    this.mouseDown = false;
    this.pendingClickSplash = false;
    this.simAcc = 0;
    this.rippleWasEnabled = Boolean(settings.cursorRipple);

    // Kirby natural blinking timer
    this.nextBlinkAt = 2.6;
    this.blinkAge = -1;

    this.currentView = new Float32Array([2 / SCENE_W, 2 / SCENE_H, -1, -1]);
    this.particleLayers = createKirbyParticleLayers();
    this.allParticleEmitters = [
      ...this.particleLayers.underwater,
      ...this.particleLayers.surface,
    ];
    this.blipperPositions = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    this._pState = {
      time: 0,
      settings: this.settings,
      mouseSceneX: SCENE_W * 0.5,
      mouseSceneY: SCENE_H * 0.5,
      blipperPositions: this.blipperPositions,
    };
    this._boundRender = (t) => this.renderFrame(t);

    this.pBufA = new Float32Array(MAX_INSTANCES * 4);
    this.pBufB = new Float32Array(MAX_INSTANCES * 4);
    this.pBufC = new Float32Array(MAX_INSTANCES * 4);
    this.pBufD = new Float32Array(MAX_INSTANCES);

    this.rtPool = null;
    this.rtSimA = null;
    this.rtSimB = null;
    this.rtUiA = null;
    this.rtUiB = null;
    this.uiBlurTarget = 0;
    this.uiBlurMix = 0;

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.pause();
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      window.location.reload();
    });
  }

  async init(onReady) {
    const gl = this.gl;

    this.programs.simple = createProgram(gl, COMMON_QUAD_VS, SIMPLE_TEX_FS);
    this.programs.blipper = createProgram(gl, COMMON_QUAD_VS, BLIPPER_FS);
    this.programs.ringRipple = createProgram(gl, COMMON_QUAD_VS, RING_RIPPLE_FS);
    this.programs.rippleApply = createProgram(gl, FULLSCREEN_VS, RIPPLE_APPLY_FS);
    this.programs.rippleSim = createProgram(gl, FULLSCREEN_VS, RIPPLE_SIM_FS);
    this.programs.waterComp = createProgram(gl, FULLSCREEN_VS, WATER_COMPOSITE_FS);
    this.programs.kirby = createProgram(gl, COMMON_QUAD_VS, KIRBY_FS);
    this.programs.clouds = createProgram(gl, COMMON_QUAD_VS, CLOUDS_FS);
    this.programs.lightshafts = createProgram(gl, FULLSCREEN_VS, LIGHTSHAFTS_FS);
    this.programs.particle = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
    this.programs.blur = createProgram(gl, FULLSCREEN_VS, BLUR_FS);

    const quadData = new Float32Array([
      -0.5, -0.5, 0, 1,
       0.5, -0.5, 1, 1,
       0.5,  0.5, 1, 0,
      -0.5, -0.5, 0, 1,
       0.5,  0.5, 1, 0,
      -0.5,  0.5, 0, 0,
    ]);
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    this.quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

    this.pVao = gl.createVertexArray();
    gl.bindVertexArray(this.pVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

    const makeInstBuf = (loc, size, bufData) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, bufData.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
      return b;
    };
    this.pInstA = makeInstBuf(2, 4, this.pBufA);
    this.pInstB = makeInstBuf(3, 4, this.pBufB);
    this.pInstC = makeInstBuf(4, 4, this.pBufC);
    this.pInstD = makeInstBuf(5, 1, this.pBufD);
    gl.bindVertexArray(null);

    const texSpecs = [
      ['bg', 'assets/layers/BG.png', { premultiply: true, mipmap: true }],
      ['kirby', 'assets/layers/Kirby.png', { premultiply: true, mipmap: true }],
      ['blipper', 'assets/layers/blipper.png', { premultiply: true, mipmap: true }],
      ['ripple360', 'assets/layers/ripple360p.png', { premultiply: true, mipmap: true }],
      ['clouds', 'assets/layers/clouds2.png', { premultiply: true, repeat: true, mipmap: true }],

      ['voronoiLocal', 'assets/effects/voronoi_local.png', { premultiply: false, repeat: true }],
      ['voronoiGlow', 'assets/effects/voronoi.png', { premultiply: false, repeat: true }],
      ['uniformNoise', 'assets/effects/uniform_256.png', { premultiply: false, repeat: true }],
      ['perlinNoise', 'assets/effects/perlin_256.png', { premultiply: false, repeat: true }],
      ['flowPhase', 'assets/effects/waterflowphase.png', { premultiply: false, repeat: true }],
      ['rippleNormal', 'assets/effects/waterripplenormal.png', { premultiply: false, repeat: true }],
      ['rippleFlow', 'assets/effects/ripple_flow.png', { premultiply: false }],

      ['bgWaveMask', 'assets/masks/waterwaves_bg.png', { premultiply: false }],
      ['bgRippleMask', 'assets/masks/waterripple_bg.png', { premultiply: false }],
      ['blipperWave', 'assets/masks/blipper_wave.png', { premultiply: false }],

      ['kRingWave', 'assets/masks/kirby_ring_wave.png', { premultiply: false }],
      ['kEyeWave', 'assets/masks/kirby_eye_wave.png', { premultiply: false }],
      ['kIris', 'assets/masks/kirby_iris.png', { premultiply: false }],
      ['kPulse', 'assets/masks/kirby_pulse.png', { premultiply: false }],
      ['kShakeMouth', 'assets/masks/kirby_shake_mouth.png', { premultiply: false }],
      ['kShakeGrow', 'assets/masks/kirby_shake_grow.png', { premultiply: false }],
      ['kShakeGrowMask', 'assets/masks/kirby_shake_grow_mask.png', { premultiply: false }],
      ['kShakeBreathe', 'assets/masks/kirby_shake_breathe.png', { premultiply: false }],
      ['kShakeBreatheMask', 'assets/masks/kirby_shake_breathe_mask.png', { premultiply: false }],
      ['kShakeSway', 'assets/masks/kirby_shake_sway.png', { premultiply: false }],
      ['kShakeRight', 'assets/masks/kirby_shake_right.png', { premultiply: false }],

      ['halo', 'assets/particles/halo.png', { premultiply: true }],
      ['bubble1', 'assets/particles/bubble1.png', { premultiply: true, mipmap: true }],
      ['bubble3', 'assets/particles/bubble3.png', { premultiply: true, mipmap: true }],
      ['notesSheet', 'assets/particles/notes_sheet.png', { premultiply: true, mipmap: true }],
      ['sleepZ', 'assets/particles/sleep_z.png', { premultiply: true }],
    ];

    const loaded = await Promise.all(
      texSpecs.map(async ([key, url, opts]) => [key, await loadTextureSource(url, opts.premultiply !== false), opts])
    );
    for (const [key, src, opts] of loaded) {
      this.textures[key] = createTexture(gl, src, opts);
    }

    // Bind static sampler units once
    {
      gl.useProgram(this.programs.simple.prog);
      gl.uniform1i(this.programs.simple.uniforms.uTex, 0);

      gl.useProgram(this.programs.blipper.prog);
      gl.uniform1i(this.programs.blipper.uniforms.uTex, 0);
      gl.uniform1i(this.programs.blipper.uniforms.uWaveMask, 1);

      gl.useProgram(this.programs.ringRipple.prog);
      gl.uniform1i(this.programs.ringRipple.uniforms.uTex, 0);
      gl.uniform1i(this.programs.ringRipple.uniforms.uFlowMask, 1);
      gl.uniform1i(this.programs.ringRipple.uniforms.uFlowPhase, 2);
      gl.uniform1i(this.programs.ringRipple.uniforms.uRippleNormal, 3);

      gl.useProgram(this.programs.rippleApply.prog);
      gl.uniform1i(this.programs.rippleApply.uniforms.uPrevSim, 0);

      gl.useProgram(this.programs.rippleSim.prog);
      gl.uniform1i(this.programs.rippleSim.uniforms.uSimTex, 0);
      gl.uniform2f(this.programs.rippleSim.uniforms.uTexelSize, 1 / SIM_W, 1 / SIM_H);
      gl.uniform1f(this.programs.rippleSim.uniforms.uRippleSpeed, 0.94);
      gl.uniform1f(this.programs.rippleSim.uniforms.uRippleDecay, 0.28);

      const wu = this.programs.waterComp.uniforms;
      gl.useProgram(this.programs.waterComp.prog);
      gl.uniform1i(wu.uPoolTex, 0);
      gl.uniform1i(wu.uSimTex, 1);
      gl.uniform1i(wu.uWaveMask, 2);
      gl.uniform1i(wu.uRippleMask, 3);
      gl.uniform1i(wu.uRippleNormal, 4);
      gl.uniform1i(wu.uVoronoiLocal, 5);
      gl.uniform1i(wu.uVoronoiGlow, 6);
      gl.uniform1i(wu.uUniformNoise, 7);
      gl.uniform1i(wu.uPerlinNoise, 8);

      const ku = this.programs.kirby.uniforms;
      gl.useProgram(this.programs.kirby.prog);
      gl.uniform1i(ku.uTex, 0);
      gl.uniform1i(ku.uRingWaveMask, 1);
      gl.uniform1i(ku.uEyeWaveMask, 2);
      gl.uniform1i(ku.uIrisMask, 3);
      gl.uniform1i(ku.uPulseMask, 4);
      gl.uniform1i(ku.uShakeMouth, 5);
      gl.uniform1i(ku.uShakeGrow, 6);
      gl.uniform1i(ku.uShakeGrowMask, 7);
      gl.uniform1i(ku.uShakeBreathe, 8);
      gl.uniform1i(ku.uShakeBreatheMask, 9);
      gl.uniform1i(ku.uShakeSway, 10);
      gl.uniform1i(ku.uShakeRight, 11);

      gl.useProgram(this.programs.clouds.prog);
      gl.uniform1i(this.programs.clouds.uniforms.uTex, 0);

      gl.useProgram(this.programs.lightshafts.prog);
      gl.uniform1i(this.programs.lightshafts.uniforms.uNoiseTex, 0);

      gl.useProgram(this.programs.particle.prog);
      gl.uniform1i(this.programs.particle.uniforms.uTex, 0);

      gl.useProgram(this.programs.blur.prog);
      gl.uniform1i(this.programs.blur.uniforms.uTex, 0);
    }
    gl.useProgram(null);

    this.rtSimA = createSimRenderTarget(gl, SIM_W, SIM_H);
    this.rtSimB = createSimRenderTarget(gl, SIM_W, SIM_H);

    this.resize();
    if (onReady) onReady();
    this.start();
  }

  resize() {
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    this.cssW = cw;
    this.cssH = ch;

    const rawDpr = window.devicePixelRatio || 1;
    const mode = this.settings.renderScale || 'balanced';
    const cap = mode === 'performance' ? 1.0 : mode === 'native' ? rawDpr : 1.25;
    const dpr = Math.min(rawDpr, cap);
    const w = Math.max(1, Math.floor(cw * dpr));
    const h = Math.max(1, Math.floor(ch * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ensureTargets(w, h);
  }

  ensureTargets(w, h) {
    const gl = this.gl;
    const uw = Math.max(2, Math.floor(w * 0.35));
    const uh = Math.max(2, Math.floor(h * 0.35));
    if (
      this.rtPool && this.rtPool.w === w && this.rtPool.h === h &&
      this.rtUiA && this.rtUiA.w === uw && this.rtUiA.h === uh
    ) {
      return;
    }
    destroyRenderTarget(gl, this.rtPool);
    destroyRenderTarget(gl, this.rtUiA);
    destroyRenderTarget(gl, this.rtUiB);
    this.rtPool = createRenderTarget(gl, w, h);
    this.rtUiA = createRenderTarget(gl, uw, uh);
    this.rtUiB = createRenderTarget(gl, uw, uh);
  }

  setUiExpanded(open) {
    this.uiBlurTarget = open ? 1 : 0;
  }

  getGpuInfo() {
    const gl = this.gl;
    if (!gl) return 'Unavailable';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return String(raw || 'WebGL2 Default');
    } catch {
      return 'WebGL2 Default';
    }
  }

  setMouseNorm(nx, ny) {
    const clampedX = Math.max(-1, Math.min(1, nx));
    const clampedY = Math.max(-1, Math.min(1, ny));
    this.mouseNorm.x = clampedX;
    this.mouseNorm.y = clampedY;
    this.curMouseUV.x = clampedX * 0.5 + 0.5;
    this.curMouseUV.y = 0.5 - clampedY * 0.5; // WebGL FBO Y-up
    if (!this.mouseHasInput) {
      this.simPrevMouseUV.x = this.curMouseUV.x;
      this.simPrevMouseUV.y = this.curMouseUV.y;
      this.mouseHasInput = true;
    }
  }

  setMouseDown(down) {
    this.mouseDown = Boolean(down);
    if (down) this.pendingClickSplash = true;
  }

  computeViewTransform() {
    const cw = this.canvas.width || 1920;
    const ch = this.canvas.height || 1080;
    const sceneAspect = SCENE_W / SCENE_H;
    const canvasAspect = cw / ch;

    const zoom = this.settings.parallax ? 1.016 : 1.0;
    let visW = SCENE_W;
    let visH = SCENE_H;
    if (canvasAspect > sceneAspect) {
      visH = SCENE_W / canvasAspect;
    } else {
      visW = SCENE_H * canvasAspect;
    }
    visW /= zoom;
    visH /= zoom;

    let cx = SCENE_W * 0.5;
    let cy = SCENE_H * 0.5;
    if (this.settings.parallax) {
      cx += this.smoothMouse.x * 24;
      cy -= this.smoothMouse.y * 15;
    }

    const sx = 2 / visW;
    const sy = 2 / visH;
    const v = this.currentView;
    v[0] = sx;
    v[1] = sy;
    v[2] = -cx * sx;
    v[3] = -cy * sy;
    return v;
  }

  bindTexUnit(unit, key) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[key]);
  }

  blurPass(srcTex, outFbo, w, h, dx, dy) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform2f(this.programs.blur.uniforms.uStep, dx, dy);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  runGaussianBlur(srcRt, tmpRt, dstFbo, dstW, dstH, amt) {
    const gl = this.gl;
    gl.useProgram(this.programs.blur.prog);
    gl.bindVertexArray(this.quadVao);
    gl.disable(gl.BLEND);

    const r1 = amt * 1.5;
    this.blurPass(srcRt.tex, tmpRt.fbo, tmpRt.w, tmpRt.h, r1 / srcRt.w, 0);
    if (amt > 0.45) {
      const r2 = (amt - 0.45) * 2.6;
      this.blurPass(tmpRt.tex, srcRt.fbo, srcRt.w, srcRt.h, 0, r1 / tmpRt.h);
      this.blurPass(srcRt.tex, tmpRt.fbo, tmpRt.w, tmpRt.h, r2 / srcRt.w, 0);
      this.blurPass(tmpRt.tex, dstFbo, dstW, dstH, 0, r2 / tmpRt.h);
    } else {
      this.blurPass(tmpRt.tex, dstFbo, dstW, dstH, 0, r1 / tmpRt.h);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  drawParticles(emitters, view) {
    const gl = this.gl;
    const pInfo = this.programs.particle;
    let boundProg = false;
    let lastAdditive = -1;

    for (let i = 0; i < emitters.length; i++) {
      const em = emitters[i];
      if (em.particles.length === 0) continue;
      const alphaScale = em.fadeLevel ?? 1.0;
      if (alphaScale <= 0.002) continue;
      const count = em.fillBuffers(this.pBufA, this.pBufB, this.pBufC, this.pBufD, alphaScale, MAX_INSTANCES);
      if (count <= 0) continue;

      if (!boundProg) {
        boundProg = true;
        gl.useProgram(pInfo.prog);
        gl.uniform4fv(pInfo.uniforms.uView, view);
        gl.bindVertexArray(this.pVao);
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, this.pInstA);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pBufA, 0, count * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pInstB);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pBufB, 0, count * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pInstC);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pBufC, 0, count * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pInstD);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pBufD, 0, count);

      this.bindTexUnit(0, em.textureKey);
      const addFlag = em.additive ? 1 : 0;
      if (addFlag !== lastAdditive) {
        lastAdditive = addFlag;
        gl.uniform1i(pInfo.uniforms.uAdditive, addFlag);
        gl.blendFunc(gl.ONE, addFlag ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    }

    if (lastAdditive === 1) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  stepKirbyBlink(dt) {
    if (!this.settings.kirbyBlinking) {
      this.blinkAge = -1;
      return 0;
    }
    if (this.blinkAge < 0) {
      if (this.time >= this.nextBlinkAt) {
        this.blinkAge = 0;
      }
      return 0;
    }
    const dur = 0.21;
    this.blinkAge += dt;
    if (this.blinkAge >= dur) {
      this.blinkAge = -1;
      // Occasional adorable double-blink!
      this.nextBlinkAt = this.time + (Math.random() < 0.2 ? 0.24 : 3.2 + Math.random() * 3.0);
      return 0;
    }
    const u = this.blinkAge / dur;
    return Math.sin(u * Math.PI);
  }

  renderFrame(ts) {
    if (!this.running || this.contextLost) return;
    if (!this.lastTs) this.lastTs = ts;

    const expandBlurAmt = Math.max(0, Math.min(1, Number(this.settings.expandBlur) || 0));
    const isBlurAnimating = expandBlurAmt > 0.004 && Math.abs(this.uiBlurTarget - this.uiBlurMix) > 0.005;
    const isBlurredDrawerSettled = expandBlurAmt > 0.004 && this.uiBlurTarget === 1 && !isBlurAnimating;

    const fpsSetting = this.settings.wallpaperFps || '60';
    let targetInterval = 0;
    if (!isBlurAnimating) {
      if (isBlurredDrawerSettled || fpsSetting === '30') {
        targetInterval = 27.5;
      } else if (fpsSetting === '60') {
        targetInterval = 13.2;
      }
    }

    if (targetInterval > 0 && ts - this.lastDrawTs < targetInterval) {
      this.rafId = requestAnimationFrame(this._boundRender);
      return;
    }
    this.lastDrawTs = ts;

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.time += dt;

    const mouseLerp = Math.min(1, dt * 6);
    this.smoothMouse.x += (this.mouseNorm.x - this.smoothMouse.x) * mouseLerp;
    this.smoothMouse.y += (this.mouseNorm.y - this.smoothMouse.y) * mouseLerp;

    const view = this.computeViewTransform();

    // Update Blipper swim positions
    for (let i = 0; i < BLIPPER_ROUTES.length; i++) {
      const r = BLIPPER_ROUTES[i];
      const u = ((this.time / r.duration) + r.offset) % 1;
      const sway = Math.sin(this.time * 1.4 + r.phase) * 52;
      const bx = r.startX + (r.endX - r.startX) * u;
      const by = r.startY + (r.endY - r.startY) * u + sway;
      this.blipperPositions[i].x = bx;
      this.blipperPositions[i].y = by;
    }

    const pState = this._pState;
    pState.time = this.time;
    pState.mouseSceneX = (this.smoothMouse.x - view[2]) / view[0];
    pState.mouseSceneY = (-this.smoothMouse.y - view[3]) / view[1];

    const emitters = this.allParticleEmitters;
    for (let i = 0; i < emitters.length; i++) {
      emitters[i].step(dt, pState);
    }

    const blinkVal = this.stepKirbyBlink(dt);

    const gl = this.gl;
    const aspect = (this.canvas.width || 1920) / Math.max(1, this.canvas.height || 1080);

    // 0. Interactive Cursor Ripple 2D Wave Simulation (fixed 60Hz timestep -> identical ripples at 60Hz/144Hz/240Hz!)
    const rippleEnabled = Boolean(this.settings.cursorRipple);
    if (!rippleEnabled && this.rippleWasEnabled) {
      // Clear stale wave buffer back to flat neutral water (0.5) when disabled
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtSimA.fbo);
      gl.clearColor(0.5, 0.5, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtSimB.fbo);
      gl.clearColor(0.5, 0.5, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.simAcc = 0;
    }
    this.rippleWasEnabled = rippleEnabled;

    if (rippleEnabled) {
      const FIXED_SIM_DT = 1 / 60;
      this.simAcc = Math.min(FIXED_SIM_DT * 2.5, this.simAcc + dt);
      let steps = 0;
      while (this.simAcc >= FIXED_SIM_DT && steps < 2) {
        this.simAcc -= FIXED_SIM_DT;
        steps++;

        gl.disable(gl.BLEND);
        gl.bindVertexArray(this.quadVao);

        // Apply force from accumulated cursor segment -> rtSimB
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtSimB.fbo);
        gl.viewport(0, 0, SIM_W, SIM_H);
        const ap = this.programs.rippleApply;
        gl.useProgram(ap.prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.rtSimA.tex);
        gl.uniform2f(ap.uniforms.uCurMouse, this.curMouseUV.x, this.curMouseUV.y);
        gl.uniform2f(
          ap.uniforms.uPrevMouse,
          steps === 1 ? this.simPrevMouseUV.x : this.curMouseUV.x,
          steps === 1 ? this.simPrevMouseUV.y : this.curMouseUV.y
        );
        const splashNow = (this.mouseDown || this.pendingClickSplash) ? 1.0 : 0.0;
        this.pendingClickSplash = false;
        gl.uniform1f(ap.uniforms.uMouseDown, splashNow);
        gl.uniform1f(ap.uniforms.uAspect, aspect);
        gl.uniform1f(ap.uniforms.uDt, FIXED_SIM_DT);
        gl.uniform1f(ap.uniforms.uRippleScale, 0.56);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // Simulate propagation & decay -> rtSimA
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtSimA.fbo);
        const sp = this.programs.rippleSim;
        gl.useProgram(sp.prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.rtSimB.tex);
        gl.uniform1f(sp.uniforms.uDt, FIXED_SIM_DT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        this.simPrevMouseUV.x = this.curMouseUV.x;
        this.simPrevMouseUV.y = this.curMouseUV.y;
      }
    } else {
      this.simPrevMouseUV.x = this.curMouseUV.x;
      this.simPrevMouseUV.y = this.curMouseUV.y;
      this.pendingClickSplash = false;
    }

    // 144Hz smooth exponential blend for UI expansion background blur
    const uiLerp = 1 - Math.exp(-dt * 12);
    this.uiBlurMix += (this.uiBlurTarget - this.uiBlurMix) * uiLerp;
    if (Math.abs(this.uiBlurTarget - this.uiBlurMix) < 0.002) {
      this.uiBlurMix = this.uiBlurTarget;
    }
    const uiActiveBlur = this.uiBlurMix * expandBlurAmt;
    const useUiBlur = uiActiveBlur > 0.004 && this.rtUiA && this.rtUiB;

    // === Stage 1: Render underwater pool scene into rtPool ===
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtPool.fbo);
    gl.viewport(0, 0, this.rtPool.w, this.rtPool.h);
    gl.clearColor(0.416, 0.718, 0.753, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // 1a. BG pool floor
    {
      const p = this.programs.simple;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform4fv(p.uniforms.uView, view);
      gl.uniform4f(p.uniforms.uRect, 1920, 1080, 3840, 2160);
      gl.uniform1f(p.uniforms.uRot, 0);
      gl.uniform1f(p.uniforms.uAlpha, 1.0);
      this.bindTexUnit(0, 'bg');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 1b. Fish schools, starfish bubbles, Blipper trails, cartoon bubbles
    this.drawParticles(this.particleLayers.underwater, view);

    // 1c. Swimming Blippers
    if (this.settings.blippers) {
      const p = this.programs.blipper;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform4fv(u.uView, view);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, 0.92);
      this.bindTexUnit(0, 'blipper');
      this.bindTexUnit(1, 'blipperWave');

      for (let i = 0; i < BLIPPER_ROUTES.length; i++) {
        const r = BLIPPER_ROUTES[i];
        const bp = this.blipperPositions[i];
        const w = 957 * r.scale * (r.flipX ? -1 : 1);
        const h = 997 * r.scale;
        gl.uniform4f(u.uRect, bp.x, bp.y, w, h);
        gl.uniform1f(u.uRot, r.rot + Math.cos(this.time * 1.4 + r.phase) * 0.05);
        gl.uniform1f(u.uPhase, r.phase);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }

    // 1d. Concentric water ripple rings radiating out from beneath Kirby's swim ring
    {
      const p = this.programs.ringRipple;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform4fv(u.uView, view);
      gl.uniform4f(u.uRect, 2445, 1185, 3100, 1750);
      gl.uniform1f(u.uRot, 0);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, 0.36);
      this.bindTexUnit(0, 'ripple360');
      this.bindTexUnit(1, 'rippleFlow');
      this.bindTexUnit(2, 'flowPhase');
      this.bindTexUnit(3, 'rippleNormal');
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    // === Stage 2: Composite water surface (waterwaves + waterripple + cursorripple + caustics) ===
    const targetFbo = useUiBlur ? this.rtUiA.fbo : null;
    const targetW = useUiBlur ? this.rtUiA.w : this.canvas.width;
    const targetH = useUiBlur ? this.rtUiA.h : this.canvas.height;

    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, targetW, targetH);
    gl.disable(gl.BLEND);
    {
      const p = this.programs.waterComp;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform1f(u.uCausticsOn, this.settings.waterCaustics ? 1.0 : 0.0);
      gl.uniform1f(u.uCausticsScale, Number(this.settings.causticsGranularity) || 1.5);
      gl.uniform1f(u.uCursorRippleOn, this.settings.cursorRipple ? 1.0 : 0.0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rtPool.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.rtSimA.tex);
      this.bindTexUnit(2, 'bgWaveMask');
      this.bindTexUnit(3, 'bgRippleMask');
      this.bindTexUnit(4, 'rippleNormal');
      this.bindTexUnit(5, 'voronoiLocal');
      this.bindTexUnit(6, 'voronoiGlow');
      this.bindTexUnit(7, 'uniformNoise');
      this.bindTexUnit(8, 'perlinNoise');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // === Stage 3: Surface Kirby (crisp on top of water ripples & caustics!) ===
    {
      const p = this.programs.kirby;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform4fv(u.uView, view);
      const bobX = Math.sin(this.time * 0.95) * 8;
      const bobY = Math.cos(this.time * 1.15) * 10;
      const bobRot = Math.sin(this.time * 0.72) * 0.014;
      gl.uniform4f(u.uRect, 2467 + bobX, 1290.5 + bobY, 1484, 1391);
      gl.uniform1f(u.uRot, bobRot);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uBlink, blinkVal);

      this.bindTexUnit(0, 'kirby');
      this.bindTexUnit(1, 'kRingWave');
      this.bindTexUnit(2, 'kEyeWave');
      this.bindTexUnit(3, 'kIris');
      this.bindTexUnit(4, 'kPulse');
      this.bindTexUnit(5, 'kShakeMouth');
      this.bindTexUnit(6, 'kShakeGrow');
      this.bindTexUnit(7, 'kShakeGrowMask');
      this.bindTexUnit(8, 'kShakeBreathe');
      this.bindTexUnit(9, 'kShakeBreatheMask');
      this.bindTexUnit(10, 'kShakeSway');
      this.bindTexUnit(11, 'kShakeRight');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // === Stage 4: Surface particles (Music Notes / Sleeping zzZ / Aqua Dust Motes) ===
    this.drawParticles(this.particleLayers.surface, view);

    // === Stage 5: Drifting Cloud Shadows ===
    if (this.settings.cloudShadows) {
      const p = this.programs.clouds;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform4fv(u.uView, view);
      gl.uniform4f(u.uRect, 2005, 920, 4420, 2480);
      gl.uniform1f(u.uRot, 0.369);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, 0.24);
      this.bindTexUnit(0, 'clouds');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // === Stage 6: Optional Corner Sunlight Shafts ===
    if (this.settings.lightShaft) {
      const p = this.programs.lightshafts;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, 0.55);
      this.bindTexUnit(0, 'perlinNoise');
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    // === Stage 7: 144Hz GPU full-scene blur when bookmarks drawer is expanding / expanded ===
    if (useUiBlur) {
      this.runGaussianBlur(this.rtUiA, this.rtUiB, null, this.canvas.width, this.canvas.height, uiActiveBlur * 1.35);
    }

    this.rafId = requestAnimationFrame(this._boundRender);
  }

  start() {
    if (this.running || this.contextLost) return;
    this.running = true;
    this.lastTs = 0;
    this.rafId = requestAnimationFrame(this._boundRender);
  }

  pause() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }
}
