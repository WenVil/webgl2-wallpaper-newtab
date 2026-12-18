// WebGL2 GLSL ES 3.00 shaders faithfully adapted from Persona 3 Reload scene shaders

export const COMMON_QUAD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUV;

// rect = (centerX, centerY, width, height) in 3840x2160 scene coords (Y-up)
uniform vec4 uRect;
// view = (scaleX, scaleY, offsetX, offsetY) mapping 3840x2160 scene to NDC [-1, 1]
uniform vec4 uView;

out vec2 vUV;

void main() {
  vec2 world = uRect.xy + aPos * uRect.zw;
  vec2 ndc = world * uView.xy + uView.zw;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vUV = aUV;
}
`;

export const LUT_HELPER_GLSL = `
uniform sampler2D uLutNight;
uniform sampler2D uLutSunset;
uniform float uNightMix;
uniform float uSunsetMix;

vec3 sampleLut64(sampler2D lut, vec3 col) {
  vec3 c = clamp(col, 0.0, 1.0);
  float blueColor = c.b * 63.0;
  float b0 = floor(blueColor);
  float b1 = ceil(blueColor);
  float q1y = floor(b0 * 0.125);
  float q2y = floor(b1 * 0.125);

  const float texel = 1.0 / 512.0;
  const float halfTexel = 0.5 / 512.0;
  float span = 0.125 - texel;

  vec2 uv1 = vec2((b0 - q1y * 8.0) * 0.125 + halfTexel + span * c.r,
                  q1y * 0.125 + halfTexel + span * c.g);
  vec2 uv2 = vec2((b1 - q2y * 8.0) * 0.125 + halfTexel + span * c.r,
                  q2y * 0.125 + halfTexel + span * c.g);

  return mix(textureLod(lut, uv1, 0.0).rgb, textureLod(lut, uv2, 0.0).rgb, fract(blueColor));
}

vec3 sampleLut16(sampler2D lut, vec3 col) {
  vec3 c = clamp(col, 0.0, 1.0);
  float blueColor = c.b * 15.0;
  float b0 = floor(blueColor);
  float b1 = ceil(blueColor);
  float q1y = floor(b0 * 0.25);
  float q2y = floor(b1 * 0.25);

  const float texel = 1.0 / 64.0;
  const float halfTexel = 0.5 / 64.0;
  float span = 0.25 - texel;

  vec2 uv1 = vec2((b0 - q1y * 4.0) * 0.25 + halfTexel + span * c.r,
                  q1y * 0.25 + halfTexel + span * c.g);
  vec2 uv2 = vec2((b1 - q2y * 4.0) * 0.25 + halfTexel + span * c.r,
                  q2y * 0.25 + halfTexel + span * c.g);

  return mix(textureLod(lut, uv1, 0.0).rgb, textureLod(lut, uv2, 0.0).rgb, fract(blueColor));
}

vec3 applyDayNightLUTs(vec3 rgb) {
  vec3 outRgb = clamp(rgb, 0.0, 1.0);
  if (uNightMix > 0.001) {
    outRgb = mix(outRgb, sampleLut64(uLutNight, outRgb), clamp(uNightMix, 0.0, 1.0));
  }
  if (uSunsetMix > 0.001) {
    outRgb = mix(outRgb, sampleLut16(uLutSunset, outRgb), clamp(uSunsetMix, 0.0, 1.0));
  }
  return outRgb;
}
`;

// Layer 1: BG_REDRAW with waterflow + child waterripple + water glint + LUTs
export const BG_FS = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uFlowMask;
uniform sampler2D uFlowPhase;
uniform sampler2D uRippleMask;
uniform sampler2D uRippleNormal;
uniform sampler2D uShineMask;
uniform float uTime;
// uRippleUvRect transforms BG UV -> child waterripple layer UV [0..1]
uniform vec4 uRippleUvRect; // (minU, minV, spanU, spanV)

${LUT_HELPER_GLSL}

vec4 samplePremulBG(vec2 uv) {
  return texture(uTex, clamp(uv, 0.0, 1.0));
}

void main() {
  // 1. WaterFlow (clouds drift) — early-out avoids 4 extra 4K lookups on static sky/buildings
  vec2 flowColors = texture(uFlowMask, vUV).rg;
  vec2 flowMask = (flowColors - vec2(0.498)) * 2.0;
  float flowAmount = length(flowMask);

  vec4 flowed = samplePremulBG(vUV);
  if (flowAmount > 0.008) {
    float flowPhase = texture(uFlowPhase, vUV * 1.2).r;
    float flowSpeed = 0.066;
    float flowAmp = 1.0;
    vec4 cycles = vec4(
      fract(uTime * flowSpeed),
      fract(uTime * flowSpeed + 0.5),
      fract(0.25 + uTime * flowSpeed),
      fract(0.25 + uTime * flowSpeed + 0.5)
    );
    float blend1 = 2.0 * abs(cycles.x - 0.5);
    float blend2 = 2.0 * abs(cycles.z - 0.5);
    cycles -= 0.5;

    vec4 uvOff1 = flowMask.xyxy * (flowAmp * 0.1) * cycles.xxyy;
    vec4 uvOff2 = flowMask.xyxy * (flowAmp * 0.1) * cycles.zzww;

    vec4 flowCol1 = mix(samplePremulBG(vUV + uvOff1.xy), samplePremulBG(vUV + uvOff1.zw), blend1);
    vec4 flowCol2 = mix(samplePremulBG(vUV + uvOff2.xy), samplePremulBG(vUV + uvOff2.zw), blend2);
    flowed = mix(flowed, mix(flowCol1, flowCol2, smoothstep(0.2, 0.8, flowPhase)), clamp(flowAmount, 0.0, 1.0));
  }

  // 2. WaterRipple over ocean window region
  vec2 rUV = (vUV - uRippleUvRect.xy) / uRippleUvRect.zw;
  vec4 col = flowed;
  if (rUV.x >= 0.0 && rUV.x <= 1.0 && rUV.y >= 0.0 && rUV.y <= 1.0) {
    float rMask = texture(uRippleMask, rUV).r;
    if (rMask > 0.002) {
      float animSpeed = 0.09;
      float rScale = 2.0;
      float ratio = 2.0;
      float aspect = 2600.0 / 360.0;
      float shift = uTime * animSpeed * animSpeed;

      vec2 rc1 = (rUV + shift) * rScale;
      vec2 rc2 = (rUV * 1.333 - shift) * rScale;
      rc1.x *= aspect; rc1.y *= ratio;
      rc2.x *= aspect; rc2.y *= ratio;

      vec3 n1 = texture(uRippleNormal, rc1).xyz * 2.0 - 1.0;
      vec3 n2 = texture(uRippleNormal, rc2).xyz * 2.0 - 1.0;
      vec2 normXY = normalize(vec3(n1.xy + n2.xy, max(n1.z, 0.05))).xy;

      vec2 dispUV = vUV + normXY * (0.1 * 0.1) * rMask * uRippleUvRect.zw;
      vec4 ripCol = samplePremulBG(dispUV);
      col = mix(col, ripCol, rMask);
    }
  }

  vec3 straight = col.a > 0.001 ? col.rgb / col.a : vec3(0.0);
  straight = applyDayNightLUTs(straight);

  // Subtle sun/moonlight ocean shimmer matching child [2] shine effect
  if (rUV.x >= 0.0 && rUV.x <= 1.0 && rUV.y >= 0.0 && rUV.y <= 1.0) {
    float shineMask = texture(uShineMask, rUV).r;
    if (shineMask > 0.005) {
      float lum = dot(straight, vec3(0.299, 0.587, 0.114));
      float wave = 0.5 + 0.5 * sin(rUV.x * 46.0 + uTime * 1.45 + sin(rUV.y * 18.0 - uTime * 1.1));
      float glint = smoothstep(0.58, 0.94, lum + 0.12 * wave) * shineMask * 0.14;
      vec3 glintTint = mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.78, 0.62), uSunsetMix);
      glintTint = mix(glintTint, vec3(0.55, 0.86, 1.0), uNightMix);
      straight += glintTint * glint;
    }
  }

  fragColor = vec4(straight * col.a, col.a);
}
`;

// Layer 2: Scrolling RAIL2 with horizontal motion blur + LUTs
export const RAIL_FS = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform float uTime;
uniform float uSpeedX;     // default -1.15 when moving, 0 when stopped
uniform float uMotionBlur; // 0..1

${LUT_HELPER_GLSL}

void main() {
  float scrollVel = sign(uSpeedX) * uSpeedX * uSpeedX;
  float offset = scrollVel * uTime;
  vec2 baseUV = vec2(vUV.x + offset, vUV.y);

  vec4 sum = texture(uTex, baseUV);
  if (abs(uSpeedX) > 0.01 && uMotionBlur > 0.01) {
    float blurSpan = abs(scrollVel) * 0.0055 * uMotionBlur;
    sum = sum * 0.32
        + texture(uTex, vec2(baseUV.x - blurSpan * 0.5, baseUV.y)) * 0.22
        + texture(uTex, vec2(baseUV.x + blurSpan * 0.5, baseUV.y)) * 0.22
        + texture(uTex, vec2(baseUV.x - blurSpan, baseUV.y)) * 0.12
        + texture(uTex, vec2(baseUV.x + blurSpan, baseUV.y)) * 0.12;
  }

  if (sum.a < 0.003) discard;
  vec3 straight = sum.rgb / sum.a;
  straight = applyDayNightLUTs(straight);
  fragColor = vec4(straight * sum.a, sum.a);
}
`;

// Layer 3: TRAIN_CLEAN with SODA_CAN subtle shake/twirl + LUTs + subtle MP3/interior light
export const TRAIN_FS = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uSodaMask1;
uniform sampler2D uSodaMask2;
uniform sampler2D uSodaOpacityMask;
uniform float uTime;
uniform float uShakeOn;
uniform vec4 uSodaUvRect; // in TRAIN_CLEAN UV space

${LUT_HELPER_GLSL}

vec2 rot2d(vec2 v, float r) {
  float c = cos(r);
  float s = sin(r);
  return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}

void main() {
  vec2 uv = vUV;
  vec2 sUV = (vUV - uSodaUvRect.xy) / uSodaUvRect.zw;
  if (uShakeOn > 0.5 && sUV.x >= 0.0 && sUV.x <= 1.0 && sUV.y >= 0.0 && sUV.y <= 1.0) {
    vec2 cur = sUV;

    // 1. Exact SODA_CAN elliptical twirl (amount=-0.055, speed=4, center=(0.17773, 0.54297))
    vec2 center = vec2(0.17773, 0.54297);
    vec2 tc = rot2d(cur - center, 0.37493548);
    tc.x *= 2.9784515;
    float rLen = length(tc);
    float feather = smoothstep(0.17868935 + 0.00201, 0.17868935 - 0.002, rLen);
    if (feather > 0.001) {
      float anim = sin(uTime * 4.0) * (-0.055) * (rLen / 0.17868935);
      vec2 tw = rot2d(tc, anim);
      tw.x /= 2.9784515;
      tw = rot2d(tw, -0.37493548) + center;
      cur = mix(cur, tw, feather);
    }

    // 2. Shake rot (DIRECTION=1, strength=0.08, bounds=[0.05, 0.95], flow map shake_mask_698d0034)
    float sWave = clamp((sin(uTime * 4.0) * 0.498 + 0.5 - 0.05) / 0.90, 0.0, 1.0);
    vec2 flow1 = (texture(uSodaMask1, cur).rg - vec2(0.498)) * 2.0;
    cur += sWave * (0.08 * 0.08) * flow1;

    // 3. Secondary shake (DIRECTION=1, strength=0.125, masked strictly by shake_mask_f7a0c7ea)
    vec2 flow2 = (texture(uSodaMask2, cur).rg - vec2(0.498)) * 2.0;
    vec2 disp2 = sWave * (0.125 * 0.125) * flow2;
    float opMask = texture(uSodaOpacityMask, clamp(cur + disp2, 0.0, 1.0)).r;
    cur += disp2 * opMask;

    uv = uSodaUvRect.xy + clamp(cur, 0.0, 1.0) * uSodaUvRect.zw;
  }

  vec4 col = texture(uTex, clamp(uv, 0.0, 1.0));
  if (col.a < 0.004) discard;
  vec3 straight = col.rgb / col.a;
  straight = applyDayNightLUTs(straight);
  fragColor = vec4(straight * col.a, col.a);
}
`;

// Layer 4: Hanging train straps HANDLE1..4 with exact WE swing + shake + LUTs
export const HANDLE_FS = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uShakeFlow;
uniform vec4 uSwingParams; // (amount, speed, size, feather)
uniform vec4 uSwingPivot;  // (point0.x, point0.y, point1.x, point1.y)
uniform float uSwingCenter;
uniform float uAspect;
uniform float uTime;
uniform float uPhase;
uniform float uShakeSpeed;
uniform float uShakeAmp;
uniform float uShakeOn;

${LUT_HELPER_GLSL}

void main() {
  vec2 texCoord = vUV;

  if (uShakeOn > 0.5) {
    // 1. Exact WE swing (combos={}: NOISE=0, DOUBLESIDED=0)
    float anim = sin(uTime * uSwingParams.y) * uSwingParams.x;

    vec2 p0 = vec2(uSwingPivot.x * uAspect, uSwingPivot.y);
    vec2 p1 = vec2(uSwingPivot.z * uAspect, uSwingPivot.w);
    vec2 tc = vec2(texCoord.x * uAspect, texCoord.y);

    vec2 axis = normalize(p1 - p0);
    vec2 center = p0 + (p1 - p0) * uSwingCenter;
    vec2 axisOrtho = vec2(-axis.y, axis.x);
    vec2 uvDelta = tc - center;

    float distAlong = dot(axis, uvDelta);
    float distOrtho = dot(axisOrtho, uvDelta);

    vec2 uvDistort = axis * anim * distOrtho * distAlong + axisOrtho * anim * anim * distOrtho;
    vec2 warped = tc + uvDistort;

    float feather = max(uSwingParams.w, 0.0001);
    float mask = 1.0;
    mask *= smoothstep(feather, 0.0, dot(warped - p1, axis));
    mask *= smoothstep(-feather, 0.0, dot(warped - p0, axis));
    float sizeMod = uSwingParams.z * (1.0 - abs(anim) * uSwingParams.x * 0.5);
    mask *= smoothstep(sizeMod + feather, sizeMod - feather, distOrtho);
    mask *= step(0.0, distOrtho);

    warped.x /= uAspect;
    texCoord = mix(vUV, warped, clamp(mask, 0.0, 1.0));

    // 2. Exact WE shake (DIRECTION=1, NOISE=1, per-handle TIMEOFFSET uPhase)
    vec2 flowColors = texture(uShakeFlow, clamp(texCoord, 0.0, 1.0)).rg;
    vec2 flowMask = (flowColors - vec2(0.498)) * 2.0;
    float flowPhase = uPhase * 6.2831853;
    vec4 sines = flowPhase + fract((uShakeSpeed * uTime / 6.2831853) * vec4(1.0, -0.16161616, 0.0083333, -0.00019841)) * 6.2831853;
    sines = sin(sines) * 0.498 + 0.5;
    float s = clamp(dot(vec4(0.5), sines), 0.0, 1.0);
    texCoord += s * (uShakeAmp * uShakeAmp) * flowMask;
  }

  if (texCoord.x < 0.0 || texCoord.x > 1.0 || texCoord.y < 0.0 || texCoord.y > 1.0) {
    discard;
  }

  vec4 col = texture(uTex, texCoord);
  if (col.a < 0.003) discard;
  vec3 straight = col.rgb / col.a;
  straight = applyDayNightLUTs(straight);
  fragColor = vec4(straight * col.a, col.a);
}
`;

// Layer 5: Characters (Protag_clean, Protag_bag, Aigis, Aigis_bag)
// Up to 2 waterwaves masks + 2 shake masks + MP3 shine pulse + Day/Night LUTs
export const CHARACTER_FS = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform sampler2D uWaveMask1;
uniform sampler2D uWaveMask2;
uniform sampler2D uShakeFlow1; // Breathing or subtle sway
uniform sampler2D uShakeFlow2; // Mouth / subtle micro motion

uniform float uTime;
uniform float uHasWave1;
uniform float uHasWave2;
uniform float uHasShake1;
uniform float uHasShake2;
uniform float uHasPulseGlow;
uniform float uShake1Phase; // TIMEOFFSET phase in radians (Aigis = 80/255 * 2PI)

// wave: (dirRad, scale, speed, strength)
uniform vec4 uWave1;
uniform vec4 uWave2;
// shake: (speed, strength, boundsMin, invSpan)
uniform vec4 uShake1;
uniform vec4 uShake2;

${LUT_HELPER_GLSL}

vec2 evalWaterWave(vec2 uv, float mask, vec4 wp) {
  // Exact WE rotateVec2(vec2(0,1), theta): x = -sin(theta), y = cos(theta)
  vec2 dir = vec2(-sin(wp.x), cos(wp.x));
  float dist = uTime * wp.z + dot(uv, dir) * wp.y;
  float v = sin(dist);
  vec2 perp = vec2(dir.y, -dir.x);
  return v * perp * (wp.w * wp.w) * mask;
}

void main() {
  vec2 uv = vUV;

  if (uHasWave1 > 0.5) {
    float m1 = texture(uWaveMask1, vUV).r;
    uv += evalWaterWave(vUV, m1, uWave1);
  }
  if (uHasWave2 > 0.5) {
    float m2 = texture(uWaveMask2, vUV).r;
    uv += evalWaterWave(vUV, m2, uWave2);
  }
  if (uHasShake1 > 0.5) {
    vec2 f1 = (texture(uShakeFlow1, vUV).rg - vec2(0.498)) * 2.0;
    float s1 = sin(uTime * uShake1.x + uShake1Phase) * 0.498 + 0.5;
    s1 = clamp((s1 - uShake1.z) * uShake1.w, 0.0, 1.0);
    s1 = s1 * 2.0 - 1.0; // DIRECTION == 0
    uv += s1 * (uShake1.y * uShake1.y) * f1;
  }
  if (uHasShake2 > 0.5) {
    vec2 f2 = (texture(uShakeFlow2, vUV).rg - vec2(0.498)) * 2.0;
    float s2 = sin(uTime * uShake2.x) * 0.498 + 0.5;
    s2 = clamp((s2 - uShake2.z) * uShake2.w, 0.0, 1.0); // DIRECTION == 1 (0..1)
    uv += s2 * (uShake2.y * uShake2.y) * f2;
  }

  vec4 col = texture(uTex, clamp(uv, 0.0, 1.0));
  if (col.a < 0.003) discard;

  vec3 straight = col.rgb / col.a;
  straight = applyDayNightLUTs(straight);

  // Subtle glow pulse around Makoto's MP3 player in his hand (matches Solid=Audio Color + PULSE SHINE)
  if (uHasPulseGlow > 0.5) {
    vec2 mp3Pos = vec2(0.511, 0.629);
    float d = length((uv - mp3Pos) * vec2(1.0, 1.45));
    float pulse = 0.55 + 0.45 * sin(uTime * 2.2);
    float glow = exp(-d * d * 460.0) * pulse * (0.22 + 0.42 * uNightMix);
    straight += vec3(0.33, 0.64, 0.74) * glow * 1.15;
  }

  fragColor = vec4(straight * col.a, col.a);
}
`;

// Instanced / batched particle shader supporting sprite sheets, color, alpha, and additive/translucent blending
export const PARTICLE_VS = `#version 300 es
precision highp float;

// Base quad: aCorner in [-0.5, 0.5], aQuadUV in [0, 1]
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 aQuadUV;

// Per-instance attributes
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
uniform int uAdditive; // 1 = additive, 0 = alpha-blended translucent

void main() {
  vec4 tex = texture(uTex, vUV);
  // Textures are uploaded with PREMULTIPLY_ALPHA = true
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

// Separable Gaussian blur pass for smooth out-of-window scenery bokeh (zero halo/ghosting)
export const BLUR_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUV;
out vec2 vUV;
void main() {
  gl_Position = vec4(aPos * 2.0, 0.0, 1.0);
  vUV = vec2(aUV.x, 1.0 - aUV.y); // framebuffer texture has v=0 bottom, v=1 top
}
`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uStep; // (radiusPx / width, 0) for H-pass, (0, radiusPx / height) for V-pass

void main() {
  // 9-tap Gaussian weights (sigma ~ 2.2 scaled cleanly by uStep)
  vec4 acc = texture(uTex, vUV) * 0.2270270270;
  acc += texture(uTex, clamp(vUV + uStep * 1.3846153846, 0.0, 1.0)) * 0.3162162162;
  acc += texture(uTex, clamp(vUV - uStep * 1.3846153846, 0.0, 1.0)) * 0.3162162162;
  acc += texture(uTex, clamp(vUV + uStep * 3.2307692308, 0.0, 1.0)) * 0.0702702703;
  acc += texture(uTex, clamp(vUV - uStep * 3.2307692308, 0.0, 1.0)) * 0.0702702703;
  fragColor = vec4(acc.rgb, 1.0);
}
`;
