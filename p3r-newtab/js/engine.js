import {
  COMMON_QUAD_VS,
  BG_FS,
  RAIL_FS,
  TRAIN_FS,
  HANDLE_FS,
  CHARACTER_FS,
  PARTICLE_VS,
  PARTICLE_FS,
  BLUR_VS,
  BLUR_FS,
} from './shaders.js';
import { createParticleLayers } from './particles.js';

const SCENE_W = 3840;
const SCENE_H = 2160;
const MAX_INSTANCES = 512;

const HANDLE_CONFIGS = [
  { key: 'handle1', x: 122, y: 2008.5, w: 244, h: 337, p0x: -0.02991, p0y: -0.11273, p1x: 1.35394, p1y: 0.00252, center: 0.63202, size: 0.98827, feather: 0.01, aspect: 244 / 337, phase: 1.0 },
  { key: 'handle2', x: 502.5, y: 2088.5, w: 229, h: 177, p0x: 0.25274, p0y: -0.39412, p1x: 0.93302, p1y: -0.20135, center: 0.48105, size: 1.07580, feather: 0.01, aspect: 229 / 177, phase: 200 / 255 },
  { key: 'handle3', x: 3318.5, y: 2069, w: 263, h: 216, p0x: 0.02885, p0y: -0.05290, p1x: 0.78600, p1y: -0.20036, center: 0.50654, size: 0.94178, feather: 0.01, aspect: 263 / 216, phase: 200 / 255 },
  { key: 'handle4', x: 3707.5, y: 1997, w: 261, h: 360, p0x: -0.18985, p0y: -0.02701, p1x: 1.12727, p1y: -0.09204, center: 0.24761, size: 1.03261, feather: 0.1, aspect: 261 / 360, phase: 1.0 },
];

const CHAR_PROTAG_BAG = {
  tex: 'protagBag',
  x: 1611.5, y: 639.5, w: 615, h: 731,
  wave1: { mask: 'pBagWave', dir: 2.3561945, scale: 25, speed: 2.0, str: 0.13 },
  wave2: null,
  shake1: null,
  shake2: null,
  pulseGlow: false,
};

const CHAR_AIGIS_BAG = {
  tex: 'aigisBag',
  x: 1950, y: 559, w: 762, h: 649,
  wave1: null,
  wave2: null,
  shake1: null,
  shake2: null,
  pulseGlow: false,
};

const CHAR_AIGIS = {
  tex: 'aigis',
  x: 1554, y: 829, w: 840, h: 1658,
  wave1: { mask: 'aWave1', dir: -Math.PI / 2, scale: 35, speed: 1.6, str: 0.083 },
  wave2: { mask: 'aWave2', dir: 2.3561945, scale: 25, speed: 2.0, str: 0.1 },
  shake1: { mask: 'aShake1', speed: 0.8, str: 0.1, phase: (80 / 255) * Math.PI * 2 },
  shake2: { mask: 'aShake2', speed: 0.8, str: 0.06 },
  pulseGlow: false,
};

const CHAR_PROTAG = {
  tex: 'protag',
  x: 2012.5, y: 849, w: 1151, h: 1732,
  wave1: { mask: 'pWave1', dir: -Math.PI / 2, scale: 35, speed: 1.6, str: 0.083 },
  wave2: { mask: 'pWave2', dir: 2.3561945, scale: 25, speed: 2.0, str: 0.1 },
  shake1: { mask: 'pShake1', speed: 0.8, str: 0.1, phase: 0 },
  shake2: { mask: 'pShake2', speed: 0.8, str: 0.06 },
  pulseGlow: true,
};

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
      // fallback to standard HTML Image below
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
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

function destroyRenderTarget(gl, rt) {
  if (!rt) return;
  if (rt.fbo) gl.deleteFramebuffer(rt.fbo);
  if (rt.tex) gl.deleteTexture(rt.tex);
}

function smoothStep(edge0, edge1, x) {
  const span = edge1 - edge0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (span === 0 ? 1e-6 : span)));
  return t * t * (3 - 2 * t);
}

export function computeTimeOfDayMix(mode, out, now) {
  if (mode === 'day') {
    out.day = 1; out.sunset = 0; out.night = 0; out.phase = 'day';
    return out;
  }
  if (mode === 'sunset') {
    out.day = 0; out.sunset = 1; out.night = 0; out.phase = 'sunset';
    return out;
  }
  if (mode === 'night') {
    out.day = 0; out.sunset = 0; out.night = 1; out.phase = 'night';
    return out;
  }

  const d = now || new Date();
  const hoursFrac = (d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600) / 24;
  const blend = 0.004;
  const night = Math.max(
    smoothStep((20 - blend) / 24, 20 / 24, hoursFrac),
    smoothStep(5 / 24, (5 - blend) / 24, hoursFrac)
  );
  const sunset = Math.max(
    0,
    smoothStep((17 - blend) / 24, 17 / 24, hoursFrac) *
      smoothStep(20 / 24, (20 - blend) / 24, hoursFrac)
  );
  out.night = night;
  out.sunset = sunset;
  out.day = Math.max(0, 1 - night - sunset);
  out.phase = night >= 0.5 ? 'night' : sunset >= 0.5 ? 'sunset' : 'day';
  return out;
}

export class P3RSceneEngine {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    const powerPref = ['high-performance', 'low-power', 'default'].includes(settings.gpuPreference)
      ? settings.gpuPreference
      : 'default';
    // Keep WebGL on the chosen GPU preference (Windows Edge ultimately routes msedge.exe via OS Graphics settings)
    // and disable unused depth/stencil + preserveDrawingBuffer for zero-copy DXGI Flip presentation.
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

    this.mouseNorm = { x: 0, y: 0 };
    this.smoothMouse = { x: 0, y: 0 };
    this.currentView = new Float32Array([2 / SCENE_W, 2 / SCENE_H, -1, -1]);
    this.particleLayers = createParticleLayers();
    this.allParticleEmitters = [
      ...this.particleLayers.layerA,
      ...this.particleLayers.layerB,
      ...this.particleLayers.layerC,
    ];

    // Pre-allocated hot-loop objects (zero per-frame GC pressure at 144Hz)
    this._pState = {
      time: 0,
      nightMix: 0,
      sunsetMix: 0,
      settings: this.settings,
      mouseSceneX: SCENE_W * 0.5,
      mouseSceneY: SCENE_H * 0.5,
    };
    this._tod = { day: 1, sunset: 0, night: 0, phase: 'day' };
    this._lastTodCheckTs = -1000;
    this._lastTodMode = '';
    this._boundRender = (t) => this.renderFrame(t);

    this.pBufA = new Float32Array(MAX_INSTANCES * 4);
    this.pBufB = new Float32Array(MAX_INSTANCES * 4);
    this.pBufC = new Float32Array(MAX_INSTANCES * 4);
    this.pBufD = new Float32Array(MAX_INSTANCES);

    this.rtA = null;
    this.rtB = null;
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

    this.programs.bg = createProgram(gl, COMMON_QUAD_VS, BG_FS);
    this.programs.rail = createProgram(gl, COMMON_QUAD_VS, RAIL_FS);
    this.programs.train = createProgram(gl, COMMON_QUAD_VS, TRAIN_FS);
    this.programs.handle = createProgram(gl, COMMON_QUAD_VS, HANDLE_FS);
    this.programs.char = createProgram(gl, COMMON_QUAD_VS, CHARACTER_FS);
    this.programs.particle = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
    this.programs.blur = createProgram(gl, BLUR_VS, BLUR_FS);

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
      ['bg', 'assets/layers/BG_REDRAW.png', { premultiply: true, mipmap: true }],
      ['rail', 'assets/layers/RAIL2.png', { premultiply: true, repeat: true, mipmap: true }],
      ['train', 'assets/layers/TRAIN_CLEAN.png', { premultiply: true, mipmap: true }],
      ['protag', 'assets/layers/Protag_clean.png', { premultiply: true, mipmap: true }],
      ['protagBag', 'assets/layers/Protag_bag.png', { premultiply: true, mipmap: true }],
      ['aigis', 'assets/layers/Aigis.png', { premultiply: true, mipmap: true }],
      ['aigisBag', 'assets/layers/Aigis_bag.png', { premultiply: true, mipmap: true }],
      ['handle1', 'assets/layers/HANDLE1.png', { premultiply: true, mipmap: true }],
      ['handle2', 'assets/layers/HANDLE2.png', { premultiply: true, mipmap: true }],
      ['handle3', 'assets/layers/HANDLE3.png', { premultiply: true, mipmap: true }],
      ['handle4', 'assets/layers/HANDLE4.png', { premultiply: true, mipmap: true }],

      ['lutNight', 'assets/luts/night_from_day.png', { premultiply: false }],
      ['lutSunset', 'assets/luts/P3R_sunset.png', { premultiply: false }],

      ['flowMask', 'assets/masks/waterflow_mask_c6c2fe1c.png', { premultiply: false }],
      ['flowPhase', 'assets/effects/waterflowphase.png', { premultiply: false, repeat: true }],
      ['rippleMask', 'assets/masks/waterripple_mask_900a4f5c.png', { premultiply: false }],
      ['rippleNormal', 'assets/effects/waterripplenormal.png', { premultiply: false, repeat: true }],
      ['shineMask', 'assets/masks/shine_downsample2_mask_963f734c.png', { premultiply: false }],

      ['sodaMask1', 'assets/masks/shake_mask_698d0034.png', { premultiply: false }],
      ['sodaMask2', 'assets/masks/shake_mask_bd6b0fbf.png', { premultiply: false }],
      ['sodaOpacityMask', 'assets/masks/shake_mask_f7a0c7ea.png', { premultiply: false }],
      ['handleFlow', 'assets/masks/shake_mask_63853cbf.png', { premultiply: false }],

      ['pWave1', 'assets/masks/waterwaves_mask_842f8b04.png', { premultiply: false }],
      ['pWave2', 'assets/masks/waterwaves_mask_dece5130.png', { premultiply: false }],
      ['pShake1', 'assets/masks/shake_mask_33e6da04.png', { premultiply: false }],
      ['pShake2', 'assets/masks/shake_mask_9b0206bc.png', { premultiply: false }],
      ['pBagWave', 'assets/masks/waterwaves_mask_2c7b8832.png', { premultiply: false }],

      ['aWave1', 'assets/masks/waterwaves_mask_2d0a4ee7.png', { premultiply: false }],
      ['aWave2', 'assets/masks/waterwaves_mask_5b8d1564.png', { premultiply: false }],
      ['aShake1', 'assets/masks/shake_mask_305f269b.png', { premultiply: false }],
      ['aShake2', 'assets/masks/shake_mask_23031b36.png', { premultiply: false }],

      ['halo', 'assets/particles/halo.png', { premultiply: true }],
      ['Star_04', 'assets/particles/Star_04.png', { premultiply: true, mipmap: true }],
      ['light_shafts_6', 'assets/particles/light_shafts_6.png', { premultiply: true, mipmap: true }],
      ['birds', 'assets/particles/birds.png', { premultiply: true, mipmap: true }],
      ['rosepetals', 'assets/particles/rosepetals.png', { premultiply: true, mipmap: true }],
      ['drop', 'assets/particles/drop.png', { premultiply: true }],
      ['snow', 'assets/particles/snow.png', { premultiply: true, mipmap: true }],
      ['smoke2', 'assets/particles/smoke2.png', { premultiply: true, mipmap: true }],
      ['Boke_hex', 'assets/particles/Boke_hex.png', { premultiply: true, mipmap: true }],
      ['Bokeh_cir', 'assets/particles/Bokeh_cir.png', { premultiply: true, mipmap: true }],
      ['notesSheet', 'assets/particles/notes_sheet.png', { premultiply: true, mipmap: true }],
      ['sleepZ', 'assets/particles/sleep_z.png', { premultiply: true }],
    ];

    const loaded = await Promise.all(
      texSpecs.map(async ([key, url, opts]) => [key, await loadTextureSource(url, opts.premultiply !== false), opts])
    );
    for (const [key, src, opts] of loaded) {
      this.textures[key] = createTexture(gl, src, opts);
    }

    // Initialize static sampler indices & constant geometry uniforms once
    for (const p of [this.programs.bg, this.programs.rail, this.programs.train, this.programs.handle, this.programs.char]) {
      gl.useProgram(p.prog);
      if (p.uniforms.uLutNight !== undefined) gl.uniform1i(p.uniforms.uLutNight, 6);
      if (p.uniforms.uLutSunset !== undefined) gl.uniform1i(p.uniforms.uLutSunset, 7);
    }

    {
      const u = this.programs.bg.uniforms;
      gl.useProgram(this.programs.bg.prog);
      gl.uniform4f(u.uRect, 1920, 1567.5, 3840, 1219);
      gl.uniform4f(u.uRippleUvRect, 715 / 3840, (2177 - 1430) / 1219, 2600 / 3840, 360 / 1219);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uFlowMask, 1);
      gl.uniform1i(u.uFlowPhase, 2);
      gl.uniform1i(u.uRippleMask, 3);
      gl.uniform1i(u.uRippleNormal, 4);
      gl.uniform1i(u.uShineMask, 5);
    }
    {
      const u = this.programs.rail.uniforms;
      gl.useProgram(this.programs.rail.prog);
      gl.uniform4f(u.uRect, 1920, 1552, 3840, 1250);
      gl.uniform1i(u.uTex, 0);
    }
    {
      const u = this.programs.train.uniforms;
      gl.useProgram(this.programs.train.prog);
      gl.uniform4f(u.uRect, 1920, 1080, 3840, 2194);
      gl.uniform4f(u.uSodaUvRect, 32 / 3840, (2177 - 208) / 2194, 256 / 3840, 256 / 2194);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uSodaMask1, 1);
      gl.uniform1i(u.uSodaMask2, 2);
      gl.uniform1i(u.uSodaOpacityMask, 3);
    }
    {
      const u = this.programs.handle.uniforms;
      gl.useProgram(this.programs.handle.prog);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uShakeFlow, 1);
      gl.uniform1f(u.uShakeSpeed, 1.33);
      gl.uniform1f(u.uShakeAmp, 0.12);
    }
    {
      const u = this.programs.char.uniforms;
      gl.useProgram(this.programs.char.prog);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uWaveMask1, 1);
      gl.uniform1i(u.uWaveMask2, 2);
      gl.uniform1i(u.uShakeFlow1, 3);
      gl.uniform1i(u.uShakeFlow2, 4);
    }
    {
      gl.useProgram(this.programs.particle.prog);
      gl.uniform1i(this.programs.particle.uniforms.uTex, 0);
      gl.useProgram(this.programs.blur.prog);
      gl.uniform1i(this.programs.blur.uniforms.uTex, 0);
    }

    gl.useProgram(null);
    gl.activeTexture(gl.TEXTURE0);

    this.resize();
    if (onReady) onReady();
    this.start();
  }

  resize() {
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (cw <= 0 || ch <= 0) return; // minimized window guard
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
    this.ensureBlurTargets(w, h);
  }

  ensureBlurTargets(w, h) {
    const gl = this.gl;
    const bw = Math.max(2, Math.floor(w * 0.6));
    const bh = Math.max(2, Math.floor(h * 0.6));
    const uw = Math.max(2, Math.floor(w * 0.35));
    const uh = Math.max(2, Math.floor(h * 0.35));
    if (
      this.rtA && this.rtA.w === bw && this.rtA.h === bh &&
      this.rtUiA && this.rtUiA.w === uw && this.rtUiA.h === uh
    ) {
      return;
    }
    destroyRenderTarget(gl, this.rtA);
    destroyRenderTarget(gl, this.rtB);
    destroyRenderTarget(gl, this.rtUiA);
    destroyRenderTarget(gl, this.rtUiB);
    this.rtA = createRenderTarget(gl, bw, bh);
    this.rtB = createRenderTarget(gl, bw, bh);
    this.rtUiA = createRenderTarget(gl, uw, uh);
    this.rtUiB = createRenderTarget(gl, uw, uh);
  }

  setUiExpanded(open) {
    this.uiBlurTarget = open ? 1 : 0;
  }

  setMouseNorm(nx, ny) {
    this.mouseNorm.x = Math.max(-1, Math.min(1, nx));
    this.mouseNorm.y = Math.max(-1, Math.min(1, ny));
  }

  computeViewTransform() {
    const cw = this.canvas.width || 1920;
    const ch = this.canvas.height || 1080;
    const sceneAspect = SCENE_W / SCENE_H;
    const canvasAspect = cw / ch;

    const zoom = (this.settings.trainShake ? 1.01 : 1.0) * (this.settings.parallax ? 1.016 : 1.0);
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
    if (this.settings.trainShake) {
      const t = this.time * 2.5;
      cx += (Math.sin(t) * 0.65 + Math.sin(t * 2.3 + 1.1) * 0.35) * 4.5;
      cy += (Math.cos(t * 1.15) * 0.6 + Math.sin(t * 2.7 + 0.5) * 0.4) * 5.0;
    }
    if (this.settings.parallax) {
      cx += this.smoothMouse.x * 26;
      cy -= this.smoothMouse.y * 16;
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

  applyCommonUniforms(pInfo, view, nightMix, sunsetMix) {
    const gl = this.gl;
    const u = pInfo.uniforms;
    if (u.uView) gl.uniform4fv(u.uView, view);
    if (u.uTime) gl.uniform1f(u.uTime, this.time);
    if (u.uNightMix) gl.uniform1f(u.uNightMix, nightMix);
    if (u.uSunsetMix) gl.uniform1f(u.uSunsetMix, sunsetMix);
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

  drawChar(cfg) {
    const gl = this.gl;
    const u = this.programs.char.uniforms;
    gl.uniform4f(u.uRect, cfg.x, cfg.y, cfg.w, cfg.h);
    this.bindTexUnit(0, cfg.tex);
    gl.uniform1f(u.uHasWave1, cfg.wave1 ? 1 : 0);
    gl.uniform1f(u.uHasWave2, cfg.wave2 ? 1 : 0);
    gl.uniform1f(u.uHasShake1, cfg.shake1 ? 1 : 0);
    gl.uniform1f(u.uHasShake2, cfg.shake2 ? 1 : 0);
    gl.uniform1f(u.uHasPulseGlow, cfg.pulseGlow ? 1 : 0);
    gl.uniform1f(u.uShake1Phase, cfg.shake1 ? cfg.shake1.phase : 0);

    if (cfg.wave1) {
      this.bindTexUnit(1, cfg.wave1.mask);
      gl.uniform4f(u.uWave1, cfg.wave1.dir, cfg.wave1.scale, cfg.wave1.speed, cfg.wave1.str);
    }
    if (cfg.wave2) {
      this.bindTexUnit(2, cfg.wave2.mask);
      gl.uniform4f(u.uWave2, cfg.wave2.dir, cfg.wave2.scale, cfg.wave2.speed, cfg.wave2.str);
    }
    if (cfg.shake1) {
      this.bindTexUnit(3, cfg.shake1.mask);
      gl.uniform4f(u.uShake1, cfg.shake1.speed, cfg.shake1.str, 0.02, 1 / 0.96);
    }
    if (cfg.shake2) {
      this.bindTexUnit(4, cfg.shake2.mask);
      gl.uniform4f(u.uShake2, cfg.shake2.speed, cfg.shake2.str, 0.0, 1.0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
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

      // WebGL2 direct offset+length upload (0 TypedArray view allocations)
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

  renderFrame(ts) {
    if (!this.running || this.contextLost) return;
    if (!this.lastTs) this.lastTs = ts;

    const expandBlurAmt = Math.max(0, Math.min(1, Number(this.settings.expandBlur) || 0));
    const isBlurAnimating = expandBlurAmt > 0.004 && Math.abs(this.uiBlurTarget - this.uiBlurMix) > 0.005;
    const isBlurredDrawerSettled = expandBlurAmt > 0.004 && this.uiBlurTarget === 1 && !isBlurAnimating;

    // Frame pacing: NEVER drop FPS when typing; stay silky smooth at chosen FPS (or 144Hz during transitions).
    // When bookmark drawer is fully settled open behind heavy blur, yield GPU cleanly to 144Hz DOM scrolling.
    const fpsSetting = this.settings.wallpaperFps || '60';
    let targetInterval = 0;
    if (!isBlurAnimating) {
      if (isBlurredDrawerSettled || fpsSetting === '30') {
        targetInterval = 27.5; // 36fps on 144Hz, 30fps on 60Hz
      } else if (fpsSetting === '60') {
        targetInterval = 13.2; // 72fps on 144Hz, 60fps on 60Hz (zero 3:2 judder)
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

    // Update Time-of-Day mix immediately on mode switch, or every 250ms in 'cycle' mode (zero per-frame Date alloc)
    const todMode = this.settings.timeOfDay;
    if (todMode !== this._lastTodMode || (todMode === 'cycle' && ts - this._lastTodCheckTs >= 250)) {
      this._lastTodMode = todMode;
      this._lastTodCheckTs = ts;
      computeTimeOfDayMix(todMode, this._tod);
    }
    const night = this._tod.night;
    const sunset = this._tod.sunset;

    // Pure math mouse->scene conversion using cached cssW/cssH (ZERO DOM layout reads in rAF!)
    const pState = this._pState;
    pState.time = this.time;
    pState.nightMix = night;
    pState.sunsetMix = sunset;
    pState.mouseSceneX = (this.smoothMouse.x - view[2]) / view[0];
    pState.mouseSceneY = (-this.smoothMouse.y - view[3]) / view[1];

    const emitters = this.allParticleEmitters;
    for (let i = 0; i < emitters.length; i++) {
      emitters[i].step(dt, pState);
    }

    const gl = this.gl;
    // Defensively bind LUT units every frame so resize/FBO churn can never clobber Sunset/Night LUTs
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.lutNight);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.lutSunset);
    gl.activeTexture(gl.TEXTURE0);

    // 144Hz smooth exponential blend for UI expansion background blur
    const uiLerp = 1 - Math.exp(-dt * 12);
    this.uiBlurMix += (this.uiBlurTarget - this.uiBlurMix) * uiLerp;
    if (Math.abs(this.uiBlurTarget - this.uiBlurMix) < 0.002) {
      this.uiBlurMix = this.uiBlurTarget;
    }

    const uiActiveBlur = this.uiBlurMix * expandBlurAmt;
    const useUiBlur = uiActiveBlur > 0.004 && this.rtUiA && this.rtUiB;

    const blurAmt = Math.max(0, Math.min(1, Number(this.settings.bokehBlur) || 0));
    const useWindowBlur = blurAmt > 0.01 && this.rtA && this.rtB;

    const interiorTargetFbo = useUiBlur ? this.rtUiA.fbo : null;
    const interiorW = useUiBlur ? this.rtUiA.w : this.canvas.width;
    const interiorH = useUiBlur ? this.rtUiA.h : this.canvas.height;

    if (useWindowBlur) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtA.fbo);
      gl.viewport(0, 0, this.rtA.w, this.rtA.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, interiorTargetFbo);
      gl.viewport(0, 0, interiorW, interiorH);
    }

    const dayW = this._tod.day;
    gl.clearColor(
      dayW * 0.36 + sunset * 0.86 + night * 0.04,
      dayW * 0.70 + sunset * 0.60 + night * 0.14,
      dayW * 0.86 + sunset * 0.68 + night * 0.31,
      1.0
    );
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // 1. BG_REDRAW (clouds waterflow + ocean waterripple + glints + LUT)
    {
      const p = this.programs.bg;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      this.applyCommonUniforms(p, view, night, sunset);
      this.bindTexUnit(0, 'bg');
      this.bindTexUnit(1, 'flowMask');
      this.bindTexUnit(2, 'flowPhase');
      this.bindTexUnit(3, 'rippleMask');
      this.bindTexUnit(4, 'rippleNormal');
      this.bindTexUnit(5, 'shineMask');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 2. Background sky particles
    this.drawParticles(this.particleLayers.layerA, view);

    // 3. RAIL2 scrolling window bridge railing + 5-tap motion blur + LUT
    {
      const p = this.programs.rail;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      this.applyCommonUniforms(p, view, night, sunset);
      gl.uniform1f(p.uniforms.uSpeedX, this.settings.trainMoving ? this.settings.railingSpeed : 0);
      gl.uniform1f(p.uniforms.uMotionBlur, this.settings.trainMoving ? 1.0 : 0.0);
      this.bindTexUnit(0, 'rail');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 4. Window weather particles
    this.drawParticles(this.particleLayers.layerB, view);

    // If out-of-window bokeh blur is enabled: smooth separable Gaussian blur -> interiorTargetFbo
    if (useWindowBlur) {
      this.runGaussianBlur(this.rtA, this.rtB, interiorTargetFbo, interiorW, interiorH, blurAmt);
    }

    // 5. Crisp Interior: TRAIN_CLEAN + Soda can twirl/rattle + LUT
    {
      const p = this.programs.train;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      this.applyCommonUniforms(p, view, night, sunset);
      gl.uniform1f(p.uniforms.uShakeOn, this.settings.trainShake ? 1.0 : 0.0);
      this.bindTexUnit(0, 'train');
      this.bindTexUnit(1, 'sodaMask1');
      this.bindTexUnit(2, 'sodaMask2');
      this.bindTexUnit(3, 'sodaOpacityMask');
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 6. HANDLE1..4 swinging train straps
    {
      const p = this.programs.handle;
      const u = p.uniforms;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      this.applyCommonUniforms(p, view, night, sunset);
      this.bindTexUnit(1, 'handleFlow');
      gl.uniform1f(u.uShakeOn, this.settings.trainShake ? 1.0 : 0.0);

      for (let i = 0; i < HANDLE_CONFIGS.length; i++) {
        const h = HANDLE_CONFIGS[i];
        this.bindTexUnit(0, h.key);
        gl.uniform4f(u.uRect, h.x, h.y, h.w, h.h);
        gl.uniform4f(u.uSwingParams, 0.22, 1.33, h.size, h.feather);
        gl.uniform4f(u.uSwingPivot, h.p0x, h.p0y, h.p1x, h.p1y);
        gl.uniform1f(u.uSwingCenter, h.center);
        gl.uniform1f(u.uAspect, h.aspect);
        gl.uniform1f(u.uPhase, h.phase);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }

    // 7. Characters
    {
      const p = this.programs.char;
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.quadVao);
      this.applyCommonUniforms(p, view, night, sunset);

      const charMode = this.settings.character;
      if (charMode === 'protag') {
        this.drawChar(CHAR_PROTAG_BAG);
      } else if (charMode === 'aigis') {
        this.drawChar(CHAR_AIGIS_BAG);
      }
      if (charMode === 'both' || charMode === 'aigis') {
        this.drawChar(CHAR_AIGIS);
      }
      if (charMode === 'both' || charMode === 'protag') {
        this.drawChar(CHAR_PROTAG);
      }
    }

    // 8. Cabin foreground particles
    this.drawParticles(this.particleLayers.layerC, view);

    // 9. 144Hz GPU full-scene blur when bookmarks drawer is expanding / expanded
    if (useUiBlur) {
      this.runGaussianBlur(this.rtUiA, this.rtUiB, null, this.canvas.width, this.canvas.height, uiActiveBlur * 1.35);
    }

    this.rafId = requestAnimationFrame(this._boundRender);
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
