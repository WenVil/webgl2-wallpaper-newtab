// Particle simulation systems faithfully matched to P3R scene.pkg (3840x2160 Y-up coords)

const rand = (min, max) => min + Math.random() * (max - min);

function fadeAlpha(age, life, fadeInFrac = 0.2, fadeOutFrac = 0.75) {
  const t = age / life;
  if (t < fadeInFrac) return Math.max(0, t / fadeInFrac);
  if (t > fadeOutFrac) return Math.max(0, (1 - t) / (1 - fadeOutFrac));
  return 1;
}

class ParticleEmitter {
  constructor(cfg) {
    this.textureKey = cfg.textureKey;
    this.additive = cfg.additive ?? true;
    this.cols = cfg.cols || 1;
    this.rows = cfg.rows || 1;
    this.maxCount = cfg.maxCount || 100;
    this.rate = cfg.rate || 10;
    this.enabledFn = cfg.enabledFn;
    this.spawnFn = cfg.spawnFn;
    this.updateFn = cfg.updateFn;
    this.particles = [];
    this.acc = 0;
    this.fadeLevel = 0;
    this.hasPrewarmed = false;
    this.prewarmCount = cfg.prewarm ? Math.min(this.maxCount, Math.floor(cfg.prewarm)) : 0;
  }

  step(dt, state) {
    const mult = Math.max(0, Number(this.enabledFn(state)) || 0);
    const targetFade = mult > 0.001 ? Math.min(1, mult) : 0;
    const lerpSpeed = targetFade > this.fadeLevel ? 6.0 : 4.5;
    this.fadeLevel += (targetFade - this.fadeLevel) * Math.min(1, dt * lerpSpeed);
    if (Math.abs(targetFade - this.fadeLevel) < 0.002) {
      this.fadeLevel = targetFade;
    }

    if (mult <= 0.001) {
      const list = this.particles;
      if (list.length === 0) return 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += dt * 2.5;
        if (p.age >= p.life) {
          const last = list.length - 1;
          if (i !== last) list[i] = list[last];
          list.pop();
        } else {
          this.updateFn(p, dt, state);
        }
      }
      return 0;
    }

    if (!this.hasPrewarmed && this.prewarmCount > 0) {
      this.hasPrewarmed = true;
      const initCount = Math.min(this.maxCount, Math.floor(this.prewarmCount * Math.min(mult, 2)));
      for (let i = 0; i < initCount; i++) {
        const p = this.spawnFn(true, state);
        if (p) {
          this.updateFn(p, 0.001, state);
          this.particles.push(p);
        }
      }
      this.fadeLevel = targetFade;
    }

    const effectiveMax = Math.max(1, Math.floor(this.maxCount * Math.min(mult, 2)));
    this.acc += dt * this.rate * Math.min(mult, 2);
    while (this.acc >= 1 && this.particles.length < effectiveMax) {
      this.acc -= 1;
      const p = this.spawnFn(false, state);
      if (p) this.particles.push(p);
    }
    if (this.particles.length >= effectiveMax) this.acc = 0;

    const list = this.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        const last = list.length - 1;
        if (i !== last) list[i] = list[last];
        list.pop();
        continue;
      }
      this.updateFn(p, dt, state);
    }
    return mult;
  }

  fillBuffers(outA, outB, outC, outD, mult, maxInstances = 512) {
    const uSpan = 1 / this.cols;
    const vSpan = 1 / this.rows;
    const count = Math.min(this.particles.length, maxInstances);
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      const frame = p.frame | 0;
      const col = frame % this.cols;
      const row = Math.floor(frame / this.cols) % this.rows;

      const i4 = i * 4;
      outA[i4] = p.x;
      outA[i4 + 1] = p.y;
      outA[i4 + 2] = p.sx;
      outA[i4 + 3] = p.sy ?? Math.abs(p.sx);

      outB[i4] = p.rot || 0;
      outB[i4 + 1] = p.r ?? 1;
      outB[i4 + 2] = p.g ?? 1;
      outB[i4 + 3] = p.b ?? 1;

      outC[i4] = col * uSpan;
      outC[i4 + 1] = row * vSpan;
      outC[i4 + 2] = uSpan;
      outC[i4 + 3] = vSpan;

      outD[i] = Math.max(0, Math.min(1, (p.renderAlpha ?? p.alpha ?? 1) * mult));
    }
    return count;
  }
}

export function createParticleLayers() {
  // === Layer A: Outside train sky (behind RAIL2 & TRAIN_CLEAN) ===

  // [5] Blinking Stars_01: origin (1920, 1810), box (1920, 360) -> strictly above ocean horizon
  const starsSmall = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 165,
    rate: 30,
    prewarm: 115,
    enabledFn: (s) => (s.nightMix > 0.01 ? s.nightMix : 0),
    spawnFn: (prewarm) => {
      const life = rand(4, 8);
      return {
        x: rand(80, 3760),
        y: rand(1470, 2145),
        sx: rand(13, 22),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        alpha: rand(0.45, 0.95),
        freq: rand(1.4, 3.0),
        phase: rand(0, Math.PI * 2),
        r: rand(0.88, 1.0),
        g: rand(0.94, 1.0),
        b: 1.0,
      };
    },
    updateFn: (p, dt, s) => {
      const f = fadeAlpha(p.age, p.life, 0.1, 0.9);
      const osc = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * f * osc;
    },
  });

  // [7] Glowing Stars_01 (Star_04): larger 4-point night stars above horizon
  const starsGlow = new ParticleEmitter({
    textureKey: 'Star_04',
    additive: true,
    maxCount: 24,
    rate: 5,
    prewarm: 16,
    enabledFn: (s) => (s.nightMix > 0.01 ? s.nightMix : 0),
    spawnFn: (prewarm) => {
      const life = rand(4, 8);
      return {
        x: rand(180, 3660),
        y: rand(1510, 2120),
        sx: rand(110, 175),
        rot: rand(-0.18, 0.18),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        alpha: rand(0.38, 0.72),
        freq: rand(1.2, 2.8),
        phase: rand(0, Math.PI * 2),
        r: 0.88,
        g: 0.95,
        b: 1.0,
      };
    },
    updateFn: (p, dt, s) => {
      const f = fadeAlpha(p.age, p.life, 0.1, 0.9);
      const osc = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * f * osc;
    },
  });

  // [3] Light shafts 1 (Sunset only): origin (1920, 720), scale (-6, 3.4), alpha 0.66
  // Golden-amber diagonal twilight shafts shining cleanly through the train windows
  const lightShafts = new ParticleEmitter({
    textureKey: 'light_shafts_6',
    additive: true,
    maxCount: 14,
    rate: 1.1,
    prewarm: 9,
    enabledFn: (s) => (s.sunsetMix > 0.01 ? s.sunsetMix : 0),
    spawnFn: (prewarm) => {
      const life = rand(9, 18);
      const base = rand(360, 720);
      return {
        x: rand(260, 3580),
        y: rand(1340, 1780),
        sx: base * 1.15,
        sy: base * 3.1,
        vx: rand(25, 95), // negative scale.x in scene.json flips vx (-20..-5) -> gentle rightward drift
        vy: rand(-10, 22),
        rot: rand(0.3, 0.42), // negative scale.x flips (-0.4..-0.3) -> sunbeams slanting diagonally
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        alpha: rand(0.28, 0.46),
        r: rand(110, 170) / 255,
        g: rand(92, 110) / 255,
        b: rand(20, 40) / 255,
      };
    },
    updateFn: (p, dt) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.8);
    },
  });

  // [13, 15] Birds: original white seagulls (Day/Sunset) & Persona blue birds (Night)
  // birds.png faces RIGHT -> negative sx flips sprite horizontally to fly HEAD-FIRST left
  const birds = new ParticleEmitter({
    textureKey: 'birds',
    additive: false,
    cols: 8,
    rows: 2,
    maxCount: 18,
    rate: 1.6,
    prewarm: 9,
    enabledFn: (s) => {
      if (s.nightMix > 0.5) return s.settings.birdsNight ? 1 : 0;
      return s.settings.birdsDaySunset ? 1 : 0;
    },
    spawnFn: (prewarm) => {
      const life = rand(15, 22);
      const sz = rand(76, 112);
      return {
        x: prewarm ? rand(300, 3550) : rand(3750, 4150),
        y: rand(1440, 2040),
        sx: -sz, // flipped horizontally so right-facing sprite flies head-first left
        sy: sz * (120 / 128),
        vx: rand(-175, -105),
        vy: rand(-8, 12),
        age: prewarm ? rand(0, life * 0.75) : 0,
        life,
        frame: Math.floor(rand(0, 16)),
        animFps: rand(12, 16),
        phase: rand(0, Math.PI * 2),
        r: 1.0,
        g: 1.0,
        b: 1.0,
        alpha: 0.92,
      };
    },
    updateFn: (p, dt, s) => {
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(s.time * 1.4 + p.phase) * 9) * dt;
      p.frame = Math.floor(p.age * p.animFps) % 16;
      if (s.nightMix > 0.5) {
        // [15] birds-night colorn = (0.0, 0.34902, 0.61569)
        p.r = 0.0;
        p.g = 0.35;
        p.b = 0.62;
      } else if (s.sunsetMix > 0.1) {
        // Soft warm tint against pastel sunset sky
        p.r = 1.0;
        p.g = 1.0 - s.sunsetMix * 0.12;
        p.b = 1.0 - s.sunsetMix * 0.10;
      } else {
        // [13] birds Day: crisp white seagulls
        p.r = 1.0;
        p.g = 1.0;
        p.b = 1.0;
      }
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.08, 0.92);
    },
  });

  // [17] Dust motes wind (outside train window, rushing with train speed)
  const dustMotesWind = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 38,
    rate: 7,
    prewarm: 22,
    enabledFn: (s) => (s.settings.trainMoving ? s.settings.dustMotes * 0.75 : 0),
    spawnFn: (prewarm) => {
      const life = rand(3, 7);
      return {
        x: prewarm ? rand(0, 3840) : rand(-200, 600),
        y: rand(1100, 2100),
        sx: rand(9, 18),
        vx: rand(260, 480),
        vy: rand(-20, 20),
        phase: rand(0, Math.PI * 2),
        freq: rand(3, 6.5),
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 1.0,
        g: 0.96,
        b: 0.74,
        alpha: rand(0.28, 0.58),
      };
    },
    updateFn: (p, dt, s) => {
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(s.time * 1.1 + p.phase) * 14) * dt;
      const osc = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.25, 0.72) * osc;
    },
  });

  // [19, 21, 24, 26] Sakura BG & FG petals
  const makeSakuraEmitter = (maxCount, rate, scaleMult, isBg) =>
    new ParticleEmitter({
      textureKey: 'rosepetals',
      additive: false,
      cols: 5,
      rows: 1,
      maxCount,
      rate,
      prewarm: maxCount * 0.6,
      enabledFn: (s) => {
        if (s.nightMix > 0.5) return s.settings.sakuraNight ? 1 : 0;
        return s.settings.sakuraDaySunset ? 1 : 0;
      },
      spawnFn: (prewarm) => {
        const life = rand(9, 13);
        const size = rand(24, 52) * scaleMult;
        return {
          x: prewarm ? rand(0, 3840) : rand(300, 4150),
          y: prewarm ? rand(200, 2160) : rand(1920, 2240),
          sx: size,
          sy: size * rand(0.76, 1.0),
          vx: rand(-230, -110),
          vy: rand(-130, -50),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-2.4, 2.4),
          phase: rand(0, Math.PI * 2),
          frame: Math.floor(rand(0, 5)),
          age: prewarm ? rand(0, life * 0.75) : 0,
          life,
          r: 1.0,
          g: 0.875,
          b: 0.984,
          alpha: isBg ? 0.84 : 0.94,
        };
      },
      updateFn: (p, dt, s) => {
        p.x += (p.vx + Math.sin(s.time * 1.5 + p.phase) * 38) * dt;
        p.y += (p.vy + Math.cos(s.time * 1.1 + p.phase) * 18) * dt;
        p.rot += p.vrot * dt;
        if (s.nightMix > 0.5) {
          // Exact scene.json night sakura colorn = (0.667, 0.0, 0.584) blended softly so petals remain legible
          p.r = 0.76;
          p.g = 0.24;
          p.b = 0.72;
        } else {
          p.r = 1.0;
          p.g = 0.875;
          p.b = 0.984;
        }
        p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.1, 0.88);
      },
    });

  const sakuraBg = makeSakuraEmitter(40, 4.8, 0.95, true);
  const sakuraFg = makeSakuraEmitter(30, 3.4, 1.25, false);

  // === Layer B: Window Weather (Rain + Glass drops OR Snow + Mist) ===
  const rainWindow = new ParticleEmitter({
    textureKey: 'drop',
    additive: true,
    maxCount: 280,
    rate: 170,
    prewarm: 130,
    enabledFn: (s) => (s.settings.weather === 'rain' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(0.6, 1.1);
      return {
        x: rand(-200, 4150),
        y: prewarm ? rand(950, 2200) : rand(2180, 2400),
        sx: rand(4, 9),
        sy: rand(95, 190),
        vx: -390,
        vy: -1850,
        rot: 0.21,
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 0.75,
        g: 0.9,
        b: 1.0,
        alpha: rand(0.22, 0.48),
      };
    },
    updateFn: (p, dt) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.08, 0.88);
    },
  });

  const glassDrops = new ParticleEmitter({
    textureKey: 'drop',
    additive: false,
    maxCount: 95,
    rate: 22,
    prewarm: 45,
    enabledFn: (s) => (s.settings.weather === 'rain' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(2.2, 4.2);
      return {
        x: rand(120, 3720),
        y: prewarm ? rand(980, 2120) : rand(1400, 2140),
        sx: rand(10, 22),
        sy: rand(26, 58),
        vy: rand(-240, -90),
        vx: rand(-25, -5),
        rot: 0.08,
        age: prewarm ? rand(0, life * 0.7) : 0,
        life,
        r: 0.85,
        g: 0.94,
        b: 1.0,
        alpha: rand(0.3, 0.65),
      };
    },
    updateFn: (p, dt) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.78);
    },
  });

  const snowWindow = new ParticleEmitter({
    textureKey: 'snow',
    additive: true,
    cols: 2,
    rows: 2,
    maxCount: 200,
    rate: 34,
    prewarm: 110,
    enabledFn: (s) => (s.settings.weather === 'snow' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(5, 9.5);
      const sz = rand(14, 42);
      return {
        x: prewarm ? rand(0, 3840) : rand(-100, 4250),
        y: prewarm ? rand(950, 2160) : rand(2140, 2260),
        sx: sz,
        sy: sz,
        vx: rand(-210, -90),
        vy: rand(-260, -120),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-1.5, 1.5),
        phase: rand(0, Math.PI * 2),
        frame: Math.floor(rand(0, 4)),
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 0.92,
        g: 0.97,
        b: 1.0,
        alpha: rand(0.48, 0.88),
      };
    },
    updateFn: (p, dt, s) => {
      p.x += (p.vx + Math.sin(s.time * 1.3 + p.phase) * 38) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.12, 0.85);
    },
  });

  const snowMist = new ParticleEmitter({
    textureKey: 'smoke2',
    additive: true,
    cols: 8,
    rows: 8,
    maxCount: 16,
    rate: 2.2,
    prewarm: 8,
    enabledFn: (s) => (s.settings.weather === 'snow' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(5, 9);
      return {
        x: prewarm ? rand(200, 3600) : rand(3500, 4150),
        y: rand(1200, 2000),
        sx: rand(800, 1400),
        vx: rand(-300, -160),
        vy: rand(-30, 10),
        rot: rand(0, 6.28),
        frame: Math.floor(rand(0, 64)),
        age: prewarm ? rand(0, life * 0.7) : 0,
        life,
        r: 0.72,
        g: 0.85,
        b: 1.0,
        alpha: rand(0.06, 0.13),
      };
    },
    updateFn: (p, dt) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.25, 0.7);
    },
  });

  // === Layer C: Foreground Cabin Atmosphere (Music Notes / Zzz, MP3 Ember, Dust Motes, Bokeh) ===

  // [55, 59] Iconic floating musical notes rising from headphones (notes_sprite_sheet_130x258_41)
  const makeMusicNotesEmitter = (originX, originY, charCheckFn) =>
    new ParticleEmitter({
      textureKey: 'notesSheet',
      additive: false,
      cols: 13,
      rows: 4,
      maxCount: 10,
      rate: 1.15,
      prewarm: 5,
      enabledFn: (s) => ((s.settings.musicNotes || 'notes') === 'notes' && charCheckFn(s.settings.character) ? 1 : 0),
      spawnFn: (prewarm) => {
        const life = rand(5.2, 8.8);
        const baseH = rand(82, 128);
        const noteIdx = Math.floor(rand(0, 41));
        return {
          x: originX + rand(-18, 18),
          y: originY + rand(-14, 14),
          baseH,
          sx: baseH * (130 / 258) * 0.35,
          sy: baseH * 0.35,
          vx: rand(-14, 18),
          vy: rand(26, 44),
          rot: rand(-0.35, 0.35),
          vrot: rand(-0.35, 0.35),
          phase: rand(0, Math.PI * 2),
          oscAmp: rand(12, 26),
          oscFreq: rand(1.1, 2.0),
          frame: noteIdx,
          age: prewarm ? rand(0, life * 0.85) : 0,
          life,
          r: 0.04,
          g: 0.06,
          b: 0.1,
          alpha: 0.86,
        };
      },
      updateFn: (p, dt, s) => {
        const t = Math.min(1, p.age / p.life);
        const scale = 0.32 + 0.68 * Math.min(1, t * 1.4);
        p.sy = p.baseH * scale;
        p.sx = p.sy * (130 / 258);
        p.vy = Math.min(82, p.vy + 14 * dt);
        p.x += (p.vx + Math.sin(s.time * p.oscFreq + p.phase) * p.oscAmp) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        // Mouse gentle repulsion matching controlpointattract (-500, threshold 64)
        const dx = p.x - s.mouseSceneX;
        const dy = p.y - s.mouseSceneY;
        const dSq = dx * dx + dy * dy;
        if (dSq > 16 && dSq < 190 * 190) {
          const d = Math.sqrt(dSq);
          const push = (1 - d / 190) * 240 * dt;
          p.x += (dx / d) * push;
          p.y += (dy / d) * push;
        }
        p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.18, 0.72);
      },
    });

  const notesMakoto = makeMusicNotesEmitter(2275, 1454, (c) => c === 'both' || c === 'protag');
  const notesAigis = makeMusicNotesEmitter(1730, 1418, (c) => c === 'both' || c === 'aigis');

  // [57, 62] Sleeping Zzz mode (sleep_arial-black.json: rate 0.66, scale 4, color black)
  const makeSleepEmitter = (originX, originY, charCheckFn) =>
    new ParticleEmitter({
      textureKey: 'sleepZ',
      additive: false,
      maxCount: 4,
      rate: 0.66,
      prewarm: 2,
      enabledFn: (s) => (s.settings.musicNotes === 'sleep' && charCheckFn(s.settings.character) ? 1 : 0),
      spawnFn: (prewarm) => {
        const life = 3.2;
        return {
          x: originX + rand(-8, 8),
          y: originY + rand(-6, 6),
          vx: rand(-10, 10),
          vy: rand(35, 55),
          sx: 26,
          sy: 26,
          rot: rand(-0.14, 0.14),
          phase: rand(0, Math.PI * 2),
          age: prewarm ? rand(0, life * 0.8) : 0,
          life,
          r: 0.0,
          g: 0.0,
          b: 0.0,
          alpha: 0.92,
        };
      },
      updateFn: (p, dt, s) => {
        const t = Math.min(1, p.age / p.life);
        const sz = 26 + t * 88;
        p.sx = sz;
        p.sy = sz;
        p.vy += 45 * dt;
        p.x += (p.vx + Math.sin(s.time * 4.5 + p.phase) * 26) * dt;
        p.y += p.vy * dt;
        p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.72);
      },
    });

  const sleepMakoto = makeSleepEmitter(2101, 1316, (c) => c === 'both' || c === 'protag');
  const sleepAigis = makeSleepEmitter(1579, 1284, (c) => c === 'both' || c === 'aigis');

  // [58] Ember small at Night on Makoto's MP3 player (2027.6, 646.4)
  const mp3Ember = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 6,
    rate: 1.0,
    prewarm: 3,
    enabledFn: (s) => {
      const hasMakoto = s.settings.character === 'both' || s.settings.character === 'protag';
      return hasMakoto && s.nightMix > 0.01 ? s.nightMix : 0;
    },
    spawnFn: (prewarm) => {
      const life = rand(3.0, 5.0);
      const sz = rand(260, 540);
      return {
        x: 2027.6 + rand(-6, 6),
        y: 646.4 + rand(-6, 6),
        sx: sz,
        sy: sz,
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 183 / 255,
        g: 1.0,
        b: 1.0,
        alpha: rand(0.08, 0.17),
      };
    },
    updateFn: (p) => {
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.3, 0.7);
    },
  });

  // [63] Dust motes (fine P3R cyan-white motes in Day/Night; warm-mint tint in Sunset)
  const dustMotes = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 72,
    rate: 13,
    prewarm: 48,
    enabledFn: (s) => s.settings.dustMotes,
    spawnFn: (prewarm) => {
      const life = rand(4, 10);
      return {
        x: rand(60, 3780),
        y: rand(60, 2100),
        sx: rand(10, 20),
        vx: rand(-18, 18),
        vy: rand(-16, 20),
        phase: rand(0, Math.PI * 2),
        freq: rand(3.0, 6.8),
        age: prewarm ? rand(0, life * 0.75) : 0,
        life,
        r: 0.788,
        g: 1.0,
        b: 1.0,
        alpha: rand(0.42, 0.78),
      };
    },
    updateFn: (p, dt, s) => {
      const dx = p.x - s.mouseSceneX;
      const dy = p.y - s.mouseSceneY;
      const distSq = dx * dx + dy * dy;
      if (distSq > 16 && distSq < 260 * 260) {
        const dist = Math.sqrt(distSq);
        const push = (1 - dist / 260) * 320 * dt;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }

      p.x += (p.vx + Math.sin(s.time * 0.8 + p.phase) * 14) * dt;
      p.y += (p.vy + Math.cos(s.time * 0.7 + p.phase) * 14) * dt;
      const sun = s.sunsetMix;
      // Match [63] script: Day/Night=(0.788, 1, 1), Sunset warm-gold/mint blend
      p.r = 0.788 * (1 - sun) + 1.0 * sun;
      p.g = 1.0 * (1 - sun) + 0.86 * sun;
      p.b = 1.0 * (1 - sun) + 0.56 * sun;
      const osc = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.3, 0.7) * osc;
    },
  });

  // [64] Dust motes_big (2.5x glowing P3R cyan orbs in Day/Night -> golden-orange in Sunset!)
  const dustMotesBig = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 34,
    rate: 6,
    prewarm: 22,
    enabledFn: (s) => s.settings.dustMotes,
    spawnFn: (prewarm) => {
      const life = rand(5, 10);
      return {
        x: rand(80, 3760),
        y: rand(80, 2080),
        sx: rand(26, 48),
        vx: rand(-14, 14),
        vy: rand(-12, 16),
        phase: rand(0, Math.PI * 2),
        freq: rand(2.6, 5.4),
        age: prewarm ? rand(0, life * 0.75) : 0,
        life,
        r: 0.455,
        g: 1.0,
        b: 1.0,
        alpha: rand(0.32, 0.62),
      };
    },
    updateFn: (p, dt, s) => {
      const dx = p.x - s.mouseSceneX;
      const dy = p.y - s.mouseSceneY;
      const distSq = dx * dx + dy * dy;
      if (distSq > 16 && distSq < 260 * 260) {
        const dist = Math.sqrt(distSq);
        const push = (1 - dist / 260) * 280 * dt;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }

      p.x += (p.vx + Math.sin(s.time * 0.7 + p.phase) * 12) * dt;
      p.y += (p.vy + Math.cos(s.time * 0.6 + p.phase) * 12) * dt;
      const sun = s.sunsetMix;
      // Exact [64] script: Day/Night=(0.455, 1, 1), Sunset=(1, 0.647, 0)
      p.r = 0.455 * (1 - sun) + 1.0 * sun;
      p.g = 1.0 * (1 - sun) + 0.647 * sun;
      p.b = 1.0 * (1 - sun) + 0.0 * sun;
      const osc = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.3, 0.7) * osc;
    },
  });

  // [65, 66] Bokeh Hex & Cir: dreamy large translucent bokeh discs matching original colors & overbright 0.25
  const makeBokeh = (textureKey, isHex) =>
    new ParticleEmitter({
      textureKey,
      additive: true,
      maxCount: 7,
      rate: 1.1,
      prewarm: 4,
      enabledFn: (s) => (s.settings.bokehParticles ? 1 : 0),
      spawnFn: (prewarm) => {
        const life = rand(3.5, 5.8);
        const sz = rand(320, 680);
        const mixT = Math.random();
        // Hex: (255,200,0) -> (0,255,163); Cir: (125,0,255) -> (0,190,255)
        const r = isHex ? (1 - mixT) * 1.0 : (1 - mixT) * 0.49;
        const g = isHex ? 0.78 + mixT * 0.22 : mixT * 0.75;
        const b = isHex ? mixT * 0.64 : 1.0;
        return {
          x: rand(120, 3720),
          y: rand(120, 2040),
          sx: sz,
          vx: rand(-10, 10),
          vy: rand(-10, 10),
          rot: rand(0, Math.PI * 2),
          age: prewarm ? rand(0, life * 0.75) : 0,
          life,
          r,
          g,
          b,
          alpha: rand(0.11, 0.22),
        };
      },
      updateFn: (p, dt) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.28, 0.72);
      },
    });

  const bokehHex = makeBokeh('Boke_hex', true);
  const bokehCir = makeBokeh('Bokeh_cir', false);

  return {
    layerA: [starsSmall, starsGlow, lightShafts, birds, dustMotesWind, sakuraBg],
    layerB: [rainWindow, glassDrops, snowMist, snowWindow],
    layerC: [
      mp3Ember,
      notesAigis,
      notesMakoto,
      sleepAigis,
      sleepMakoto,
      dustMotes,
      dustMotesBig,
      sakuraFg,
      bokehHex,
      bokehCir,
    ],
  };
}
