// WebGL2 GLSL ES 3.00 shaders faithfully adapted from Swimming Kirby [4K] scene.pkg

export const COMMON_QUAD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUV;

uniform vec4 uRect; // (centerX, centerY, width, height) in 3840x2160 scene coords (Y-up)
uniform vec4 uView; // (scaleX, scaleY, offsetX, offsetY)
uniform float uRot; // radians

out vec2 vUV;

void main() {
  vec2 scaled = aPos * uRect.zw;
  float c = cos(uRot);
  float s = sin(uRot);
  vec2 rotated = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec2 world = uRect.xy + rotated;
  gl_Position = vec4(world * uView.xy + uView.zw, 0.0, 1.0);
  vUV = aUV;
}
`;

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUV;
out vec2 vUV;
void main() {
  gl_Position = vec4(aPos * 2.0, 0.0, 1.0);
  vUV = vec2(aUV.x, 1.0 - aUV.y); // FBO texture v=0 bottom, v=1 top
}
`;

// Simple textured layer (BG pool)
export const SIMPLE_TEX_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uAlpha;
void main() {
  vec4 col = texture(uTex, vUV);
  fragColor = vec4(col.rgb * uAlpha, col.a * uAlpha);
}
`;

// Blipper swimming fish with exact WE waterwaves fin motion + subtle underwater tint
export const BLIPPER_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uWaveMask;
uniform float uTime;
uniform float uPhase;
uniform float uAlpha;

void main() {
  float m = texture(uWaveMask, vUV).r;
  vec2 dir = vec2(-sin(-0.2617994), cos(-0.2617994));
  vec2 perp = vec2(dir.y, -dir.x);
  float wave = sin((uTime + uPhase) * 8.0 + dot(vUV, dir) * 10.0);
  vec2 uv = clamp(vUV + wave * perp * (0.15 * 0.15) * m, 0.0, 1.0);

  vec4 col = texture(uTex, uv);
  if (col.a < 0.004) discard;
  // Soft underwater depth blend so Blippers look naturally submerged beneath the caustics
  vec3 straight = col.rgb / col.a;
  straight = mix(straight, vec3(0.18, 0.72, 0.80), 0.22);
  fragColor = vec4(straight * col.a * uAlpha, col.a * uAlpha);
}
`;

// Concentric water ripple rings radiating continuously from beneath Kirby's swim ring
export const RING_RIPPLE_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uFlowMask;
uniform sampler2D uFlowPhase;
uniform sampler2D uRippleNormal;
uniform float uTime;
uniform float uAlpha;

void main() {
  // Gentle perspective foreshortening + smooth elliptical outer fade (no hard quad edges)
  vec2 centered = vUV - vec2(0.5);
  float edgeFade = 1.0 - smoothstep(0.32, 0.50, length(centered));
  if (edgeFade < 0.003) discard;
  vec2 pUV = vec2(0.5 + centered.x * mix(1.0, 0.86, vUV.y), vUV.y);
  float flowPhase = texture(uFlowPhase, pUV * 10.0).r;
  vec2 flowMask = (texture(uFlowMask, pUV).rg - vec2(0.498)) * 2.0;
  float flowAmount = length(flowMask);

  float flowSpeed = 0.5;
  vec4 cycles = vec4(
    fract(uTime * flowSpeed),
    fract(uTime * flowSpeed + 0.5),
    fract(0.25 + uTime * flowSpeed),
    fract(0.25 + uTime * flowSpeed + 0.5)
  );
  float blend1 = 2.0 * abs(cycles.x - 0.5);
  float blend2 = 2.0 * abs(cycles.z - 0.5);
  cycles -= 0.5;

  // Add subtle ripple normal warp
  float shift = uTime * 0.15 * 0.15;
  vec3 n1 = texture(uRippleNormal, (pUV + shift) * vec2(1.777, 2.0)).xyz * 2.0 - 1.0;
  vec3 n2 = texture(uRippleNormal, (pUV * 1.333 - shift) * vec2(1.777, 2.0)).xyz * 2.0 - 1.0;
  vec2 rOff = normalize(vec3(n1.xy + n2.xy, max(n1.z, 0.05))).xy * 0.008;

  vec2 base = clamp(pUV + rOff, 0.0, 1.0);
  vec4 uvOff1 = flowMask.xyxy * 0.1 * cycles.xxyy;
  vec4 uvOff2 = flowMask.xyxy * 0.1 * cycles.zzww;

  vec4 f1 = mix(texture(uTex, clamp(base + uvOff1.xy, 0.0, 1.0)), texture(uTex, clamp(base + uvOff1.zw, 0.0, 1.0)), blend1);
  vec4 f2 = mix(texture(uTex, clamp(base + uvOff2.xy, 0.0, 1.0)), texture(uTex, clamp(base + uvOff2.zw, 0.0, 1.0)), blend2);
  vec4 col = mix(texture(uTex, base), mix(f1, f2, smoothstep(0.2, 0.8, flowPhase)), clamp(flowAmount, 0.0, 1.0));

  float luma = max(col.r, max(col.g, col.b)) * edgeFade;
  if (luma < 0.008) discard;
  // Soft luminous water ring highlights (additive-like bright foam rings)
  vec3 tint = vec3(0.84, 0.98, 1.0) * luma * uAlpha;
  fragColor = vec4(tint, luma * uAlpha);
}
`;

// Interactive Cursor Ripple Pass 1: Dip cursor stroke & click splash into 2D height-field wave simulation
// Encodes signed wave height h in R (0.5 = flat), previous height hPrev in G (0.5 = flat)
export const RIPPLE_APPLY_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uPrevSim;
uniform vec2 uCurMouse;   // [0..1] FBO UV space (y=0 bottom, y=1 top)
uniform vec2 uPrevMouse;
uniform float uMouseDown; // 0 or 1
uniform float uAspect;    // width / height
uniform float uDt;
uniform float uRippleScale;

void main() {
  vec2 st = texture(uPrevSim, vUV).rg;
  float h = (st.r - 0.5) * 2.0;
  float hp = (st.g - 0.5) * 2.0;

  vec2 lDelta = uCurMouse - uPrevMouse;
  vec2 texDelta = vUV - uPrevMouse;
  float distL = length(lDelta);
  float distSafe = distL + 0.00001;
  vec2 lDir = lDelta / distSafe;
  float proj = clamp(dot(lDir, texDelta), 0.0, distL);
  vec2 posOnLine = uPrevMouse + lDir * proj;

  vec2 d = (vUV - posOnLine) * vec2(uAspect, 1.0) * (17.5 / max(0.1, uRippleScale));
  float r = length(d);
  if (r < 1.0) {
    float bell = cos(r * 1.5707963);
    bell = bell * bell;
    float moveImp = min(0.46, distL * 16.0);
    float clickImp = uMouseDown * 0.74;
    h = clamp(h - (moveImp + clickImp) * bell, -1.0, 1.0);
  }

  fragColor = vec4(h * 0.5 + 0.5, hp * 0.5 + 0.5, 0.0, 1.0);
}
`;

// Interactive Cursor Ripple Pass 2: True 2D damped wave equation (crisp concentric circular rings!)
export const RIPPLE_SIM_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uSimTex;
uniform vec2 uTexelSize; // (1/w, 1/h)
uniform float uDt;
uniform float uRippleSpeed;
uniform float uRippleDecay;

void main() {
  vec2 c = texture(uSimTex, vUV).rg;
  float h = (c.r - 0.5) * 2.0;
  float hp = (c.g - 0.5) * 2.0;

  float hL = (texture(uSimTex, clamp(vUV - vec2(uTexelSize.x, 0.0), 0.0, 1.0)).r - 0.5) * 2.0;
  float hR = (texture(uSimTex, clamp(vUV + vec2(uTexelSize.x, 0.0), 0.0, 1.0)).r - 0.5) * 2.0;
  float hD = (texture(uSimTex, clamp(vUV - vec2(0.0, uTexelSize.y), 0.0, 1.0)).r - 0.5) * 2.0;
  float hU = (texture(uSimTex, clamp(vUV + vec2(0.0, uTexelSize.y), 0.0, 1.0)).r - 0.5) * 2.0;

  // Classic 2D wave PDE with smooth damping (0.968 -> crisp rings traveling across the lagoon)
  float damping = clamp(1.0 - 0.032 * max(0.3, uRippleDecay * 3.0), 0.90, 0.985);
  float hNext = ((hL + hR + hU + hD) * 0.5 - hp) * damping;
  // Soft edge absorption so waves don't trap energy in corners
  float edge = smoothstep(0.0, 0.03, min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y)));
  hNext = clamp(hNext * mix(0.88, 1.0, edge), -1.0, 1.0);

  fragColor = vec4(hNext * 0.5 + 0.5, h * 0.5 + 0.5, 0.0, 1.0);
}
`;

// Full Underwater Surface Composite:
// Combines exact WE waterwaves + waterripple + cursorripple_combine + watercaustics (BLENDMODE 32)
export const WATER_COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uPoolTex;
uniform sampler2D uSimTex;
uniform sampler2D uWaveMask;
uniform sampler2D uRippleMask;
uniform sampler2D uRippleNormal;
uniform sampler2D uVoronoiLocal;
uniform sampler2D uVoronoiGlow;
uniform sampler2D uUniformNoise;
uniform sampler2D uPerlinNoise;

uniform float uTime;
uniform float uAspect;
uniform float uCausticsOn;
uniform float uCausticsScale;
uniform float uCursorRippleOn;

void main() {
  // Top-down UV for WE masks (v=0 top, v=1 bottom)
  vec2 topUV = vec2(vUV.x, 1.0 - vUV.y);
  vec2 uv = vUV;

  // 1. Exact WE waterwaves on pool (dir=-2.3561945, scale=55, speed=4, str=0.1)
  float wMask = texture(uWaveMask, topUV).r;
  if (wMask > 0.004) {
    vec2 wDir = vec2(-sin(-2.3561945), cos(-2.3561945));
    vec2 wPerp = vec2(wDir.y, -wDir.x);
    float wVal = sin(uTime * 4.0 + dot(topUV, wDir) * 55.0);
    vec2 wOff = wVal * wPerp * (0.1 * 0.1) * wMask;
    uv += vec2(wOff.x, -wOff.y);
  }

  // 2. Exact WE waterripple on pool (anim=0.1, scale=1.5, scrollDir=-2.8798, scrollSpeed=0.12, str=0.12)
  float rMask = texture(uRippleMask, topUV).r;
  if (rMask > 0.004) {
    vec2 scrollDir = vec2(-sin(-2.8797934), cos(-2.8797934));
    vec2 scroll = scrollDir * (0.12 * 0.12) * uTime;
    float shift = uTime * (0.1 * 0.1);
    vec2 rc1 = (topUV + shift + scroll) * 1.5;
    vec2 rc2 = (topUV * 1.333 - shift + scroll) * 1.5;
    rc1.x *= uAspect;
    rc2.x *= uAspect;
    vec3 n1 = texture(uRippleNormal, rc1).xyz * 2.0 - 1.0;
    vec3 n2 = texture(uRippleNormal, rc2).xyz * 2.0 - 1.0;
    vec2 normXY = normalize(vec3(n1.xy + n2.xy, max(n1.z, 0.05))).xy;
    vec2 rOff = normXY * (0.12 * 0.12) * rMask * 0.55;
    uv += vec2(rOff.x, -rOff.y);
  }

  // 3. True 2D wave surface-normal refraction + silky sunlit ring crests
  float rippleSpec = 0.0;
  float rippleShade = 0.0;
  if (uCursorRippleOn > 0.5) {
    vec2 ts = vec2(1.0 / 256.0, 1.0 / 144.0);
    float hL = texture(uSimTex, clamp(vUV - vec2(ts.x, 0.0), 0.0, 1.0)).r;
    float hR = texture(uSimTex, clamp(vUV + vec2(ts.x, 0.0), 0.0, 1.0)).r;
    float hD = texture(uSimTex, clamp(vUV - vec2(0.0, ts.y), 0.0, 1.0)).r;
    float hU = texture(uSimTex, clamp(vUV + vec2(0.0, ts.y), 0.0, 1.0)).r;
    vec2 grad = vec2(hR - hL, hU - hD) * 2.0;
    uv += grad * 0.058;

    float slopeLight = dot(grad, vec2(0.55, 0.835));
    rippleSpec = smoothstep(0.02, 0.28, slopeLight) * 0.34;
    rippleShade = smoothstep(0.02, 0.28, -slopeLight) * 0.11;
  }

  vec2 clampedUV = clamp(uv, 0.0, 1.0);
  vec4 albedo = texture(uPoolTex, clampedUV);

  // 4. Exact WE watercaustics (caustics.frag with BLENDMODE 32: mix(A, A + A*B, opacity))
  if (uCausticsOn > 0.5) {
    vec2 cUV = vec2(clampedUV.x, 1.0 - clampedUV.y);
    // Subtle perspective warp matching scene.json point0..point3
    cUV = (cUV - vec2(0.5)) * vec2(0.92, 0.82) + vec2(0.5);
    cUV.x *= uAspect;
    cUV *= uCausticsScale;

    float t = uTime * 1.25;
    vec2 noiseCoords  = cUV * 0.02 + vec2(t * 0.005, 0.0);
    vec2 noiseCoords2 = cUV * 0.0333 + vec2(0.0, t * 0.004111);
    vec2 blendCoords  = cUV * 0.01333 + vec2(t * 0.003777);
    vec2 shiftCoords  = cUV * 0.05 + vec2(t * 0.01);

    vec4 shiftCol = texture(uPerlinNoise, shiftCoords) * 2.0 - 1.0;
    vec4 noiseCol = texture(uUniformNoise, noiseCoords) * 2.0 - 1.0;
    vec4 noiseCol2 = texture(uUniformNoise, noiseCoords2) * 2.0 - 1.0;

    cUV += noiseCol.xy * 0.025 + noiseCol2.xy * 0.025 + shiftCol.rg;

    float c1 = texture(uVoronoiLocal, cUV - vec2(0.01, 0.0)).r;
    float c2 = texture(uVoronoiLocal, cUV).r;
    float c3 = texture(uVoronoiLocal, cUV + vec2(0.01, 0.0)).r;
    float glowSample = texture(uVoronoiGlow, cUV).r;
    vec4 blendCol = texture(uUniformNoise, blendCoords);

    float causticsSample = (c1 + c2 + c3) * 0.33333;
    causticsSample = smoothstep(blendCol.x * 0.8, 1.0 - blendCol.y * 0.2, causticsSample + glowSample * 0.1);

    vec3 cColor = 0.60 * mix(vec3(0.7, 0.9, 1.0), vec3(0.4, 0.6, 1.0), blendCol.x);
    cColor.r *= c1;
    cColor.g *= c2;
    cColor.b *= c3;

    // BLENDMODE 32: mix(A, A + A * B, opacity)
    albedo.rgb = mix(albedo.rgb, albedo.rgb + albedo.rgb * cColor, causticsSample);
  }

  // Crisp sunlit specular ridges & cool depth troughs on concentric mouse ripples
  albedo.rgb = albedo.rgb * (1.0 - rippleShade) + vec3(0.76, 0.98, 1.0) * rippleSpec;
  fragColor = vec4(albedo.rgb, 1.0);
}
`;

// Kirby floating in swim ring:
// Exact WE ring/eye waterwaves + mouth/grow/breathe/sway/right shakes + iris glance + eye pulse + smooth blinking!
export const KIRBY_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uRingWaveMask;
uniform sampler2D uEyeWaveMask;
uniform sampler2D uIrisMask;
uniform sampler2D uPulseMask;
uniform sampler2D uShakeMouth;
uniform sampler2D uShakeGrow;
uniform sampler2D uShakeGrowMask;
uniform sampler2D uShakeBreathe;
uniform sampler2D uShakeBreatheMask;
uniform sampler2D uShakeSway;

uniform float uTime;
uniform float uBlink; // 0 = open, 1 = closed blink

vec2 evalWave(vec2 uv, float mask, float dirRad, float scale, float speed, float str) {
  vec2 dir = vec2(-sin(dirRad), cos(dirRad));
  vec2 perp = vec2(dir.y, -dir.x);
  return sin(uTime * speed + dot(uv, dir) * scale) * perp * (str * str) * mask;
}

float evalFrictionShake(float speed, float friction, float dirMode) {
  float t = uTime * speed;
  float off = sin(t) * 0.498 + 0.5;
  float base = step(0.0, cos(t));
  off = mix(1.0 - pow(max(0.0001, 1.0 - off), friction), pow(max(0.0001, off), friction), base);
  return dirMode > 0.5 ? off : (off * 2.0 - 1.0);
}

void main() {
  vec2 uv = vUV;

  // 1. Swim ring ripple waves + gentle eye waves
  float mRing = texture(uRingWaveMask, vUV).r;
  if (mRing > 0.003) {
    uv += evalWave(vUV, mRing, -2.3561945, 25.0, 3.0, 0.066);
  }
  float mEye = texture(uEyeWaveMask, vUV).r;
  if (mEye > 0.003) {
    uv += evalWave(vUV, mEye, 1.5707963, 1.0, 15.0, 0.02);
  }

  // 2. Mouth, grow, breathe, sway & right micro-shakes (exact WE masks & params)
  vec2 fMouth = (texture(uShakeMouth, vUV).rg - vec2(0.498)) * 2.0;
  uv += (sin(uTime * 1.2) * 0.996) * (0.133 * 0.133) * fMouth;

  float growMask = texture(uShakeGrowMask, vUV).r;
  if (growMask > 0.003) {
    vec2 fGrow = (texture(uShakeGrow, vUV).rg - vec2(0.498)) * 2.0;
    float sGrow = sin(uTime * 1.0) * 0.498 + 0.5;
    uv += sGrow * (0.12 * 0.12) * fGrow * growMask;
  }

  float breatheMask = texture(uShakeBreatheMask, vUV).r;
  if (breatheMask > 0.003) {
    vec2 fBreathe = (texture(uShakeBreathe, vUV).rg - vec2(0.498)) * 2.0;
    float sBreathe = sin(uTime * 1.0) * 0.498 + 0.5;
    uv += sBreathe * (0.05 * 0.05) * fBreathe * breatheMask;
  }

  float sSway = evalFrictionShake(1.0, 1.2, 1.0) - 0.5;
  vec2 fSway = (texture(uShakeSway, vUV).rg - vec2(0.498)) * 2.0;
  uv += sSway * (0.07 * 0.07) * fSway * 0.55;

  // 3. Exact WE iris glance (speed=0.7, rough=0.2, noiseAmount=0.5)
  float irisMask = texture(uIrisMask, uv).r;
  if (irisMask > 0.005) {
    float it = uTime * 0.7;
    float lowDt = floor(it);
    vec2 m2 = sin(1.9 * (lowDt + vec2(0.0, 1.0)));
    vec4 m4 = sin(2.5 * (lowDt + vec4(0.0, 0.0, 1.0, 1.0)) + vec4(1.0, 2.0, 1.0, 2.0));
    vec2 ms = m2.xx + m4.xy;
    vec2 me = m2.yy + m4.zw;
    vec2 da = mix(ms, me, smoothstep(0.8, 1.0, cos(fract(it) * 3.14159265) * -0.5 + 0.5));
    da += vec2(sin(it), cos(it)) * 0.5;
    uv += da * 0.001 * irisMask;
  }

  vec4 col = texture(uTex, clamp(uv, 0.0, 1.0));
  if (col.a < 0.004) discard;
  vec3 straight = col.rgb / col.a;

  // 4. Seamless Kirby blinking (pixel-aligned -9 deg eyelids + pure skin gradient + cute curved lash)
  if (uBlink > 0.004) {
    // Exact -9.0 degree eye axis measured from Kirby.png
    const float c = 0.987688;
    const float s = -0.156434;

    for (int e = 0; e < 2; e++) {
      vec2 ec = (e == 0) ? vec2(0.3325, 0.5958) : vec2(0.4429, 0.6302);
      vec2 er = (e == 0) ? vec2(0.0325, 0.0675) : vec2(0.0330, 0.0650);

      vec2 d = uv - ec;
      vec2 r = vec2(d.x * c + d.y * s, -d.x * s + d.y * c);
      vec2 n = r / er;
      float rLen = length(n);
      float eyeArea = 1.0 - smoothstep(0.88, 1.12, rLen);

      if (eyeArea > 0.001) {
        // Sample Kirby's own clean pink forehead & cheek skin just outside the eye outline
        vec2 topOff = vec2(s * (1.24 * er.y), -c * (1.24 * er.y));
        vec2 botOff = vec2(-s * (1.24 * er.y), c * (1.24 * er.y));
        vec4 tSample = texture(uTex, ec + topOff);
        vec4 bSample = texture(uTex, ec + botOff);
        vec3 skinTop = tSample.rgb / max(0.01, tSample.a);
        vec3 skinBot = bSample.rgb / max(0.01, bSample.a);
        vec3 lidSkin = mix(skinTop, skinBot, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));

        // Gentle upward happy arch along closing seam
        float arch = -0.18 * (1.0 - min(1.0, n.x * n.x)) * uBlink;
        float ny = n.y - arch;
        float upperEdge = mix(-1.12, 0.14, uBlink);
        float lowerEdge = mix(1.12, 0.14, uBlink);

        float upperLid = smoothstep(upperEdge + 0.10, upperEdge - 0.10, ny);
        float lowerLid = smoothstep(lowerEdge - 0.10, lowerEdge + 0.10, ny);
        float lidCover = max(upperLid, lowerLid);

        straight = mix(straight, lidSkin, eyeArea * lidCover);

        // Cute clean anti-aliased curved closed-eye crease
        float seamDist = abs(ny - upperEdge);
        float xFade = smoothstep(0.95, 0.62, abs(n.x));
        float lashAlpha = smoothstep(0.11, 0.035, seamDist) * xFade * smoothstep(0.25, 0.72, uBlink) * eyeArea;
        straight = mix(straight, vec3(0.16, 0.10, 0.15), lashAlpha * 0.90);
      }
    }
  }

  // 5. Exact WE eye highlight shimmer pulse (speed=2, amount=0.3)
  float pMask = texture(uPulseMask, vUV).r;
  if (pMask > 0.005) {
    float p = (sin(uTime * 2.0) * 0.5 + 0.5) * 0.16 * pMask * (1.0 - uBlink);
    straight += vec3(0.95, 0.98, 1.0) * p;
  }

  fragColor = vec4(straight * col.a, col.a);
}
`;

// Drifting soft cloud shadows passing across the sunlit lagoon
export const CLOUDS_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform float uTime;
uniform float uAlpha;

void main() {
  // Softly blurred cloud shadows matching original WE 2-pass blur (eliminates sharp texture grain on Kirby)
  vec2 uv = vec2(vUV.x - uTime * 0.022, vUV.y);
  const float radX = 0.012;
  const float radY = 0.020;
  float aAcc = textureLod(uTex, uv, 3.0).a * 0.24;
  aAcc += textureLod(uTex, uv + vec2( radX,  0.0), 3.0).a * 0.11;
  aAcc += textureLod(uTex, uv + vec2(-radX,  0.0), 3.0).a * 0.11;
  aAcc += textureLod(uTex, uv + vec2( 0.0,  radY), 3.0).a * 0.11;
  aAcc += textureLod(uTex, uv + vec2( 0.0, -radY), 3.0).a * 0.11;
  aAcc += textureLod(uTex, uv + vec2( radX * 0.72,  radY * 0.72), 3.0).a * 0.08;
  aAcc += textureLod(uTex, uv + vec2(-radX * 0.72,  radY * 0.72), 3.0).a * 0.08;
  aAcc += textureLod(uTex, uv + vec2( radX * 0.72, -radY * 0.72), 3.0).a * 0.08;
  aAcc += textureLod(uTex, uv + vec2(-radX * 0.72, -radY * 0.72), 3.0).a * 0.08;
  if (aAcc < 0.004) discard;
  vec3 shadowCol = vec3(0.06, 0.25, 0.34);
  float a = aAcc * uAlpha;
  fragColor = vec4(shadowCol * a, a);
}
`;

// Corner sunlight rays (exact WE lightshafts.frag RAYMODE=2 RAYCORNER=1 top-right corner)
export const LIGHTSHAFTS_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uNoiseTex;
uniform float uTime;
uniform float uAlpha;

void main() {
  vec2 fxCoord = vec2(vUV.x, 1.0 - vUV.y);
  vec2 rayDelta = vec2(1.0 - fxCoord.x, fxCoord.y);

  float ang = atan(rayDelta.y, rayDelta.x) / 6.2831853 * 4.0;
  float dist = max(rayDelta.x, rayDelta.y);
  dist += texture(uNoiseTex, vec2(ang * 0.054111 * 0.85, 0.0)).r * 0.33 - 0.165;
  dist = smoothstep(0.15, 1.0, dist);

  float mask = smoothstep(0.5001, 0.28, abs(ang - 0.5));
  mask *= smoothstep(0.5001, 0.40, abs(dist - 0.5));
  mask *= (1.0 - dist);

  vec2 c1 = vec2(ang * 0.054111 * 1.6, dist * 0.003111 * 1.01) + uTime * 0.39 * vec2(0.003, 0.000375);
  vec2 c2 = vec2(ang * 0.07333 * 1.6, dist * 0.005967 * 1.01) - uTime * 0.39 * vec2(0.004711, 0.00074);

  float fx = texture(uNoiseTex, c1).r * texture(uNoiseTex, c2).r;
  fx = smoothstep(0.138, 0.678, fx) * mask * uAlpha;
  if (fx < 0.003) discard;

  vec3 col = mix(vec3(1.0, 1.0, 1.0), vec3(0.435, 0.886, 1.0), dist);
  fragColor = vec4(col * fx, 1.0);
}
`;

// Instanced particle shader (zero overdraw on transparent quad margins)
export const PARTICLE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 aQuadUV;

layout(location = 2) in vec4 iPosSizeRot;  // (x, y, sizeX, sizeY)
layout(location = 3) in vec4 iRotColor;    // (rotRad, r, g, b)
layout(location = 4) in vec4 iUvRectAlpha; // (u0, v0, uSpan, vSpan)
layout(location = 5) in float iAlpha;

uniform vec4 uView;

out vec2 vUV;
out vec4 vColor;

void main() {
  float c = cos(iRotColor.x);
  float s = sin(iRotColor.x);
  vec2 scaled = aCorner * iPosSizeRot.zw;
  vec2 rot = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec2 world = iPosSizeRot.xy + rot;
  gl_Position = vec4(world * uView.xy + uView.zw, 0.0, 1.0);
  vUV = iUvRectAlpha.xy + aQuadUV * iUvRectAlpha.zw;
  vColor = vec4(iRotColor.yzw, iAlpha);
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;

in vec2 vUV;
in vec4 vColor;
out vec4 fragColor;

uniform sampler2D uTex;
uniform int uAdditive;

void main() {
  vec4 tex = texture(uTex, vUV);
  vec4 outCol = vec4(tex.rgb * vColor.rgb * vColor.a, tex.a * vColor.a);
  if (uAdditive == 1) {
    if (outCol.r + outCol.g + outCol.b < 0.004) discard;
    fragColor = vec4(outCol.rgb, 1.0);
  } else {
    if (outCol.a < 0.003) discard;
    fragColor = outCol;
  }
}
`;

// Separable 9-tap Gaussian blur for 144Hz GPU expand blur
export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uStep;

void main() {
  vec4 acc = texture(uTex, vUV) * 0.2270270270;
  acc += texture(uTex, clamp(vUV + uStep * 1.3846153846, 0.0, 1.0)) * 0.3162162162;
  acc += texture(uTex, clamp(vUV - uStep * 1.3846153846, 0.0, 1.0)) * 0.3162162162;
  acc += texture(uTex, clamp(vUV + uStep * 3.2307692308, 0.0, 1.0)) * 0.0702702703;
  acc += texture(uTex, clamp(vUV - uStep * 3.2307692308, 0.0, 1.0)) * 0.0702702703;
  fragColor = vec4(acc.rgb, 1.0);
}
`;
