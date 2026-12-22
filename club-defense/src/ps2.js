import * as THREE from "../vendor/three.module.min.js";

/**
 * MGS2-era (PS2 Sons of Liberty) post-processing pipeline:
 * 854px bilinear-filtered internal framebuffer (smooth PS2 Tanker/Big Shell look
 * instead of crunchy PS1 nearest-neighbor), cheap bright-pass highlight bloom,
 * iconic cool slate-teal shadow grading, subtle film grain & light CRT scanlines,
 * gentle dithered quantization, vignette, strobe flash, and breach edge pulse.
 */

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uFlash;
  uniform float uChroma;
  uniform float uRedPulse;
  uniform float uZoom;
  uniform float uLaserGlare;
  uniform float uAirGust;
  varying vec2 vUv;

  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = x + y * 4;
    if (idx == 0) return 0.0/16.0;
    if (idx == 1) return 8.0/16.0;
    if (idx == 2) return 2.0/16.0;
    if (idx == 3) return 10.0/16.0;
    if (idx == 4) return 12.0/16.0;
    if (idx == 5) return 4.0/16.0;
    if (idx == 6) return 14.0/16.0;
    if (idx == 7) return 6.0/16.0;
    if (idx == 8) return 3.0/16.0;
    if (idx == 9) return 11.0/16.0;
    if (idx == 10) return 1.0/16.0;
    if (idx == 11) return 9.0/16.0;
    if (idx == 12) return 15.0/16.0;
    if (idx == 13) return 7.0/16.0;
    if (idx == 14) return 13.0/16.0;
    return 5.0/16.0;
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec3 bloomTap(vec2 uv) {
    vec3 s = texture2D(tScene, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
    float l = dot(s, vec3(0.299, 0.587, 0.114));
    return s * smoothstep(0.68, 1.0, l);
  }

  void main() {
    vec2 uv = vUv;
    vec2 center = uv - 0.5;
    float dist = length(center);
    vec2 texel = 1.0 / max(uResolution, vec2(1.0));

    // Subtle chromatic kick on strobe discharge / bass drop
    vec2 shift = center * uChroma * 0.011;
    float r = texture2D(tScene, uv + shift).r;
    float g = texture2D(tScene, uv).g;
    float b = texture2D(tScene, uv - shift).b;
    vec3 col = vec3(r, g, b);

    // Lightweight MGS2 Tanker soft specular / light bloom halo (9-tap cross+diag)
    vec3 bloom = vec3(0.0);
    float rad = 3.2;
    bloom += bloomTap(uv + texel * vec2(rad, 0.0)) * 0.14;
    bloom += bloomTap(uv + texel * vec2(-rad, 0.0)) * 0.14;
    bloom += bloomTap(uv + texel * vec2(0.0, rad)) * 0.14;
    bloom += bloomTap(uv + texel * vec2(0.0, -rad)) * 0.14;
    float dRad = rad * 0.85;
    bloom += bloomTap(uv + texel * vec2(dRad, dRad)) * 0.11;
    bloom += bloomTap(uv + texel * vec2(-dRad, dRad)) * 0.11;
    bloom += bloomTap(uv + texel * vec2(dRad, -dRad)) * 0.11;
    bloom += bloomTap(uv + texel * vec2(-dRad, -dRad)) * 0.11;
    col += bloom * 0.42;

    // Darker MGS2 underground club shadow grading (deep moody shadows, dramatic light hits!)
    col = pow(max(col, vec3(0.0)), vec3(0.84));
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, 0.88);
    vec3 shadowTint = vec3(0.012, 0.022, 0.028);
    vec3 highlightTint = vec3(0.012, 0.008, 0.002);
    col += (1.0 - smoothstep(0.0, 0.36, luma)) * shadowTint;
    col += smoothstep(0.58, 1.0, luma) * highlightTint;

    // Very subtle ordered Bayer dither + PS2 smoothness (64 levels instead of crunchy PS1 30)
    vec2 px = uv * uResolution;
    float dither = (bayer4(px) - 0.5) * 0.016;
    col = floor((col + dither) * 64.0) / 64.0;

    // Fine film grain & barely-there interlaced CRT sheen
    float grain = (hash(px + floor(uTime * 18.0)) - 0.5) * 0.016;
    float scan = sin(px.y * 3.14159) * 0.007;
    col += grain - scan;

    // Vignette (tightens when ADS scope is active; gentle during wide overview)
    float vigOuter = mix(1.18, 0.58, uZoom);
    float vig = smoothstep(vigOuter, 0.22, dist);
    col *= mix(0.72, 1.0, vig);

    // Transient strobe flash bloom
    col = mix(col, vec3(0.96, 0.95, 0.92), clamp(uFlash, 0.0, 0.72));

    // Pressurized CO2 Air Cannon cool-white mist sweep on activation
    if (uAirGust > 0.005) {
      float gustEdge = smoothstep(0.18, 0.78, dist);
      float streak = 0.5 + 0.5 * sin(uv.y * 42.0 - uTime * 34.0);
      col = mix(col, vec3(0.84, 0.93, 0.98), clamp(uAirGust * (0.28 + gustEdge * 0.24 + streak * 0.08), 0.0, 0.55));
    }

    // Laser pointer blinding emerald anamorphic lens glare + dazzle!
    if (uLaserGlare > 0.005) {
      float core = exp(-dist * 4.2);
      float anamorphic = exp(-abs(center.y) * 18.0) * exp(-abs(center.x) * 1.4);
      float diag = exp(-abs(center.x * 0.7 - center.y * 0.7) * 16.0) * 0.45;
      float flicker = 0.85 + 0.15 * sin(uTime * 54.0);
      float glare = clamp((core * 1.35 + anamorphic * 0.95 + diag) * uLaserGlare * flicker, 0.0, 0.96);
      vec3 laserCol = mix(vec3(0.12, 1.0, 0.36), vec3(0.88, 1.0, 0.92), clamp(core * 1.2, 0.0, 1.0));
      col = mix(col, laserCol, glare);
      col += vec3(0.06, 0.38, 0.14) * uLaserGlare * 0.55;
    }

    // Friendly fire / deck breach warning edge pulse
    float edgeMask = smoothstep(0.28, 0.72, dist);
    col = mix(col, vec3(0.92, 0.18, 0.06), edgeMask * uRedPulse * 0.62);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export function createPS2Pipeline(renderer, targetWidth = 854) {
  let rt = null;
  let rtW = targetWidth;
  let rtH = 480;

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    tScene: { value: null },
    uResolution: { value: new THREE.Vector2(rtW, rtH) },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uChroma: { value: 0 },
    uRedPulse: { value: 0 },
    uZoom: { value: 0 },
    uLaserGlare: { value: 0 },
    uAirGust: { value: 0 },
  };

  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    })
  );
  postScene.add(quad);

  function resize(width, height) {
    renderer.setSize(width, height, false);
    const aspect = Math.max(0.4, width / Math.max(1, height));
    rtW = Math.max(480, Math.min(targetWidth, Math.floor(width)));
    rtH = Math.max(270, Math.round(rtW / aspect));
    if (rt) rt.dispose();
    rt = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });
    uniforms.tScene.value = rt.texture;
    uniforms.uResolution.value.set(rtW, rtH);
  }

  function render(scene, camera, opts = {}) {
    uniforms.uTime.value = opts.time || 0;
    uniforms.uFlash.value = opts.flash || 0;
    uniforms.uChroma.value = opts.chroma || 0;
    uniforms.uRedPulse.value = opts.redPulse || 0;
    uniforms.uZoom.value = opts.zoom || 0;
    uniforms.uLaserGlare.value = opts.laserGlare || 0;
    uniforms.uAirGust.value = opts.airGust || 0;

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  return { resize, render, getSize: () => ({ width: rtW, height: rtH }) };
}
