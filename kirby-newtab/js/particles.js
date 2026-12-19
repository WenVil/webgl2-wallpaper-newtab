// Particle simulation systems for Swimming Kirby [4K] (3840x2160 Y-up coords)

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
    this.maxCount = cfg.maxCount || 80;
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

    const list = this.particles;
    if (mult <= 0.001) {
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
          list.push(p);
        }
      }
      this.fadeLevel = targetFade;
    }

    const effectiveMax = Math.max(1, Math.floor(this.maxCount * Math.min(mult, 2)));
    this.acc += dt * this.rate * Math.min(mult, 2);
    while (this.acc >= 1 && list.length < effectiveMax) {
      this.acc -= 1;
      const p = this.spawnFn(false, state);
      if (p) list.push(p);
    }
    if (list.length >= effectiveMax) this.acc = 0;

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
    const list = this.particles;
    const count = Math.min(list.length, maxInstances);
    for (let i = 0; i < count; i++) {
      const p = list[i];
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

export function createKirbyParticleLayers() {
  // === Underwater Layer (rendered beneath water caustics & cursor ripples) ===

  // [2, 3] Tiny schooling fish shadows drifting smoothly across the turquoise lagoon
  const fishSchoolA = new ParticleEmitter({
    textureKey: 'halo',
    additive: false,
    maxCount: 34,
    rate: 2.8,
    prewarm: 22,
    enabledFn: (s) => (s.settings.fish ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(12, 16);
      const sz = rand(22, 36);
      return {
        x: prewarm ? rand(0, 3840) : rand(-260, 500),
        y: prewarm ? rand(0, 2160) : rand(-200, 900),
        sx: sz * 1.9,
        sy: sz * 0.72,
        vx: rand(220, 320),
        vy: rand(130, 210),
        rot: 0.56,
        phase: rand(0, Math.PI * 2),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        r: 0.08,
        g: 0.28,
        b: 0.34,
        alpha: rand(0.28, 0.46),
      };
    },
    updateFn: (p, dt, s) => {
      const sway = Math.sin(s.time * 2.2 + p.phase) * 28;
      p.x += (p.vx + sway * 0.4) * dt;
      p.y += (p.vy - sway * 0.6) * dt;
      p.rot = Math.atan2(p.vy - sway * 0.6, p.vx + sway * 0.4);
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.12, 0.85);
    },
  });

  const fishSchoolB = new ParticleEmitter({
    textureKey: 'halo',
    additive: false,
    maxCount: 30,
    rate: 2.4,
    prewarm: 20,
    enabledFn: (s) => (s.settings.fish ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(12, 16);
      const sz = rand(24, 38);
      return {
        x: prewarm ? rand(0, 3840) : rand(3300, 4100),
        y: prewarm ? rand(0, 2160) : rand(1400, 2350),
        sx: sz * 1.9,
        sy: sz * 0.72,
        vx: rand(-310, -210),
        vy: rand(-180, -100),
        rot: -2.6,
        phase: rand(0, Math.PI * 2),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        r: 0.06,
        g: 0.25,
        b: 0.32,
        alpha: rand(0.32, 0.52),
      };
    },
    updateFn: (p, dt, s) => {
      const sway = Math.sin(s.time * 2.4 + p.phase) * 26;
      p.x += (p.vx + sway * 0.35) * dt;
      p.y += (p.vy + sway * 0.55) * dt;
      p.rot = Math.atan2(p.vy + sway * 0.55, p.vx + sway * 0.35);
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.12, 0.85);
    },
  });

  // [5..8] Ocean bubbles rising gently from the 4 green starfish on the pool floor
  const starfishOrigins = [
    [1600, 780],
    [2659, 230],
    [2937, 450],
    [626, 1476],
  ];
  const starfishBubbles = new ParticleEmitter({
    textureKey: 'bubble3',
    additive: true,
    cols: 8,
    rows: 8,
    maxCount: 22,
    rate: 3.4,
    prewarm: 12,
    enabledFn: () => 1,
    spawnFn: (prewarm) => {
      const org = starfishOrigins[Math.floor(Math.random() * starfishOrigins.length)];
      const life = rand(3.2, 6.0);
      const sz = rand(60, 145);
      return {
        x: org[0] + rand(-24, 24),
        y: org[1] + rand(-24, 24),
        sx: sz,
        sy: sz,
        vx: rand(-22, 22),
        vy: rand(45, 95),
        phase: rand(0, Math.PI * 2),
        frame: Math.floor(rand(0, 64)),
        animFps: rand(12, 20),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        r: 0.88,
        g: 0.98,
        b: 1.0,
        alpha: rand(0.36, 0.65),
      };
    },
    updateFn: (p, dt, s) => {
      p.x += (p.vx + Math.sin(s.time * 1.8 + p.phase) * 24) * dt;
      p.y += p.vy * dt;
      p.frame = Math.floor(p.age * p.animFps) % 64;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.8);
    },
  });

  // [11, 13, 15, 17] Ocean bubble trails emitted dynamically behind active swimming Blippers
  const blipperBubbles = new ParticleEmitter({
    textureKey: 'bubble3',
    additive: true,
    cols: 8,
    rows: 8,
    maxCount: 28,
    rate: 5.5,
    prewarm: 0,
    enabledFn: (s) => (s.settings.blippers && s.blipperPositions && s.blipperPositions.length > 0 ? 1 : 0),
    spawnFn: (prewarm, s) => {
      if (!s || !s.blipperPositions || s.blipperPositions.length === 0) return null;
      const visible = s.blipperPositions.filter((bp) => bp.x > -120 && bp.x < 3960 && bp.y > -120 && bp.y < 2280);
      if (visible.length === 0) return null;
      const b = visible[Math.floor(Math.random() * visible.length)];
      const life = rand(2.5, 4.5);
      const sz = rand(55, 125);
      return {
        x: b.x + rand(-40, 40),
        y: b.y + rand(-40, 40),
        sx: sz,
        sy: sz,
        vx: rand(-20, 20),
        vy: rand(35, 80),
        phase: rand(0, Math.PI * 2),
        frame: Math.floor(rand(0, 64)),
        animFps: rand(14, 22),
        age: 0,
        life,
        r: 0.9,
        g: 0.99,
        b: 1.0,
        alpha: rand(0.35, 0.62),
      };
    },
    updateFn: (p, dt, s) => {
      p.x += (p.vx + Math.sin(s.time * 2.0 + p.phase) * 22) * dt;
      p.y += p.vy * dt;
      p.frame = Math.floor(p.age * p.animFps) % 64;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.12, 0.78);
    },
  });

  // [18, 19] Cartoon bubbles drifting smoothly past Kirby's swim ring
  const cartoonOrigins = [
    [2777, 1483],
    [3171, 220],
  ];
  const cartoonBubbles = new ParticleEmitter({
    textureKey: 'bubble1',
    additive: true,
    cols: 6,
    rows: 5,
    maxCount: 32,
    rate: 5.5,
    prewarm: 16,
    enabledFn: () => 1,
    spawnFn: (prewarm) => {
      const org = cartoonOrigins[Math.floor(Math.random() * cartoonOrigins.length)];
      const life = rand(3.0, 5.2);
      const baseSz = rand(46, 94);
      return {
        x: org[0] + rand(-42, 42),
        y: org[1] + rand(-42, 42),
        baseSz,
        sx: baseSz * 0.25,
        sy: baseSz * 0.25,
        vx: rand(-55, 25),
        vy: rand(45, 95),
        phase: rand(0, Math.PI * 2),
        frame: Math.floor(rand(0, 30)),
        animFps: rand(12, 18),
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 0.94,
        g: 1.0,
        b: 1.0,
        alpha: rand(0.45, 0.75),
      };
    },
    updateFn: (p, dt, s) => {
      const t = Math.min(1, p.age / p.life);
      const sz = p.baseSz * (0.2 + 0.8 * Math.min(1, t * 2.0));
      p.sx = sz;
      p.sy = sz;
      p.x += (p.vx + Math.sin(s.time * 1.6 + p.phase) * 28) * dt;
      p.y += p.vy * dt;
      // Gentle cursor repulsion matching controlpointattract(-300)
      const dx = p.x - s.mouseSceneX;
      const dy = p.y - s.mouseSceneY;
      const dSq = dx * dx + dy * dy;
      if (dSq > 16 && dSq < 240 * 240) {
        const d = Math.sqrt(dSq);
        const push = (1 - d / 240) * 260 * dt;
        p.x += (dx / d) * push;
        p.y += (dy / d) * push;
      }
      p.frame = Math.floor(p.age * p.animFps) % 30;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.78);
    },
  });

  // === Surface Foreground Layer (above Kirby & water) ===

  // [26] Floating Music Notes above Kirby (2004, 1168)
  const kirbyNotes = new ParticleEmitter({
    textureKey: 'notesSheet',
    additive: false,
    cols: 13,
    rows: 4,
    maxCount: 10,
    rate: 1.1,
    prewarm: 4,
    enabledFn: (s) => (s.settings.musicNote === 'notes' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(5.2, 8.8);
      const baseH = rand(105, 165);
      return {
        x: 2060 + rand(-25, 25),
        y: 1345 + rand(-20, 20),
        baseH,
        sx: baseH * (130 / 258) * 0.35,
        sy: baseH * 0.35,
        vx: rand(-20, 18),
        vy: rand(30, 52),
        rot: rand(-0.35, 0.35),
        vrot: rand(-0.35, 0.35),
        phase: rand(0, Math.PI * 2),
        oscAmp: rand(14, 28),
        oscFreq: rand(1.1, 2.0),
        frame: Math.floor(rand(0, 41)),
        age: prewarm ? rand(0, life * 0.85) : 0,
        life,
        r: 0.08,
        g: 0.18,
        b: 0.24,
        alpha: 0.82,
      };
    },
    updateFn: (p, dt, s) => {
      const t = Math.min(1, p.age / p.life);
      const scale = 0.32 + 0.68 * Math.min(1, t * 1.4);
      p.sy = p.baseH * scale;
      p.sx = p.sy * (130 / 258);
      p.vy = Math.min(90, p.vy + 14 * dt);
      p.x += (p.vx + Math.sin(s.time * p.oscFreq + p.phase) * p.oscAmp) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.18, 0.72);
    },
  });

  // [25] Sleeping zzZ above Kirby (2204, 1170)
  const kirbySleep = new ParticleEmitter({
    textureKey: 'sleepZ',
    additive: false,
    maxCount: 4,
    rate: 0.75,
    prewarm: 2,
    enabledFn: (s) => (s.settings.musicNote === 'sleep' ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = 3.2;
      return {
        x: 2165 + rand(-14, 14),
        y: 1370 + rand(-12, 12),
        vx: rand(-12, 12),
        vy: rand(42, 62),
        sx: 32,
        sy: 32,
        rot: rand(-0.14, 0.14),
        phase: rand(0, Math.PI * 2),
        age: prewarm ? rand(0, life * 0.8) : 0,
        life,
        r: 1.0,
        g: 1.0,
        b: 1.0,
        alpha: 0.92,
      };
    },
    updateFn: (p, dt, s) => {
      const t = Math.min(1, p.age / p.life);
      const sz = 32 + t * 98;
      p.sx = sz;
      p.sy = sz;
      p.vy += 45 * dt;
      p.x += (p.vx + Math.sin(s.time * 4.5 + p.phase) * 28) * dt;
      p.y += p.vy * dt;
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.15, 0.72);
    },
  });

  // [27] Aqua sunlit dust motes (colorn: 0.42745, 1.0, 1.0, alpha: 0.6)
  const dustMotes = new ParticleEmitter({
    textureKey: 'halo',
    additive: true,
    maxCount: 84,
    rate: 15,
    prewarm: 54,
    enabledFn: (s) => (s.settings.dustMotes ? 1 : 0),
    spawnFn: (prewarm) => {
      const life = rand(4, 9.5);
      return {
        x: rand(60, 3780),
        y: rand(60, 2100),
        sx: rand(12, 26),
        vx: rand(-18, 18),
        vy: rand(-16, 20),
        phase: rand(0, Math.PI * 2),
        freq: rand(3.0, 6.5),
        age: prewarm ? rand(0, life * 0.75) : 0,
        life,
        r: 0.427,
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
        const push = (1 - dist / 260) * 320 * dt;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }
      p.x += (p.vx + Math.sin(s.time * 0.8 + p.phase) * 14) * dt;
      p.y += (p.vy + Math.cos(s.time * 0.7 + p.phase) * 14) * dt;
      const osc = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(s.time * p.freq + p.phase));
      p.renderAlpha = p.alpha * fadeAlpha(p.age, p.life, 0.3, 0.7) * osc;
    },
  });

  return {
    underwater: [fishSchoolA, fishSchoolB, starfishBubbles, blipperBubbles, cartoonBubbles],
    surface: [kirbyNotes, kirbySleep, dustMotes],
  };
}
