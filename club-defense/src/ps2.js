import * as THREE from "../vendor/three.module.min.js";

/**
 * Silent Hill 2 PS2 Film-Grain Post-Processing Pipeline:
 *   - 900px bilinear framebuffer with desaturated sickly-industrial dark horror
 *     grading, rich multi-octave 24fps Silent Hill 2 Noise Filter grain, soft
 *     highlight bloom, and subtle vignette.
 *   - Depth-aware silhouette outlines using a WebGL2 DepthTexture Laplacian
 *     discontinuity, kept faint so distant NPCs remain readable through fog.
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
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform vec2 uScreenRes;
  uniform float uTime;
  uniform float uFlash;
  uniform float uChroma;
  uniform float uRedPulse;
  uniform float uZoom;
  uniform float uLaserGlare;
  uniform float uAirGust;
  uniform float uHasDepth;
  uniform float uCameraNear;
  uniform float uCameraFar;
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

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Authentic Silent Hill 2 "Noise Filter" — multi-octave 24fps organic 35mm analog film grain
  float filmGrain(vec2 coord, float t) {
    float frame = floor(t * 24.0);
    vec2 seed1 = coord + vec2(frame * 37.13, frame * 17.89);
    vec2 seed2 = floor(coord * 0.5) + vec2(frame * 19.31, frame * 53.71);
    float fine = (hash12(seed1) + hash12(seed1 + vec2(11.3, 29.7))) * 0.5 - 0.5;
    float clump = hash12(seed2) - 0.5;
    // Slight vertical film emulsion streakiness (classic PS2 SH2 / darkroom print feel)
    float streak = (hash12(vec2(floor(coord.x), floor(coord.y * 0.35) + frame * 7.1)) - 0.5) * 0.28;
    return fine * 0.72 + clump * 0.38 + streak;
  }

  float linDepth(vec2 uv) {
    float z = texture2D(tDepth, clamp(uv, vec2(0.0), vec2(1.0))).x;
    float zNdc = z * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear)));
  }

  vec3 bloomTap(vec2 uv) {
    vec3 s = texture2D(tScene, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
    float l = dot(s, vec3(0.299, 0.587, 0.114));
    return s * smoothstep(0.64, 1.0, l);
  }

  void main() {
    vec2 texel = 1.0 / max(uResolution, vec2(1.0));
    vec2 uv = vUv;
    vec2 px = floor(vUv * uResolution);
    vec2 center = uv - 0.5;
    float dist = length(center);

    // Chromatic punch on strobe discharge / bass drop
    vec2 shift = center * uChroma * 0.011;
    float r = texture2D(tScene, clamp(uv + shift, vec2(0.0), vec2(1.0))).r;
    float g = texture2D(tScene, uv).g;
    float b = texture2D(tScene, clamp(uv - shift, vec2(0.0), vec2(1.0))).b;
    vec3 col = vec3(r, g, b);

    // Highlight bloom halo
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

    // Depth silhouette cue for faint fogged-NPC readability.
    float depthOutline = 0.0;
    if (uHasDepth > 0.5) {
      float dC = linDepth(uv);
      float dL = linDepth(uv + vec2(-texel.x, 0.0));
      float dR = linDepth(uv + vec2(texel.x, 0.0));
      float dU = linDepth(uv + vec2(0.0, texel.y));
      float dD = linDepth(uv + vec2(0.0, -texel.y));
      float lapH = max(0.0, (dL + dR) * 0.5 - dC);
      float lapV = max(0.0, (dU + dD) * 0.5 - dC);
      float edgeMetric = max(lapH, lapV) / (dC * 0.042 + 0.14);
      float fogAtten = 1.0 - smoothstep(9.0, 24.0, dC);
      depthOutline = smoothstep(0.75, 2.0, edgeMetric) * fogAtten;
    }

    // --- SILENT HILL 2 PS2 GRITTY HORROR FILM-GRAIN MODE ---
    col = pow(max(col, vec3(0.0)), vec3(0.83));
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    // Desaturated oppressive Silent Hill 2 dark warehouse palette
    col = mix(vec3(luma), col, 0.76);
    // Sickly cold ash-olive shadows & dim sodium-bone highlights
    vec3 shadowTint = vec3(0.009, 0.013, 0.011);
    vec3 midTint = vec3(0.012, 0.010, 0.005);
    vec3 highlightTint = vec3(0.022, 0.014, 0.004);
    col += (1.0 - smoothstep(0.0, 0.36, luma)) * shadowTint;
    col += smoothstep(0.18, 0.60, luma) * (1.0 - smoothstep(0.60, 0.92, luma)) * midTint;
    col += smoothstep(0.56, 1.0, luma) * highlightTint;

    // Gentle PS2 48-level ordered Bayer dither
    float dither = (bayer4(px) - 0.5) * 0.020;
    col = floor(clamp(col + dither, 0.0, 1.0) * 48.0 + 0.5) / 48.0;

    // Rich signature Silent Hill 2 "Noise Filter" 24fps 35mm film grain (strong in shadows & fog, cleaner in scope!)
    float gVal = filmGrain(vUv * min(uScreenRes, vec2(960.0, 540.0)), uTime);
    float grainWeight = mix(0.108, 0.044, smoothstep(0.05, 0.72, luma)) * mix(1.0, 0.72, uZoom);
    col += vec3(gVal * grainWeight, gVal * grainWeight * 0.99, gVal * grainWeight * 0.94);

    // Barely-there interlaced PS2 CRT sheen
    float scan = sin(px.y * 3.14159265) * 0.007;
    col -= scan;

    // Keep the depth cue quiet and cool rather than turning it into a heavy ink pass.
    if (depthOutline > 0.001) {
      vec3 fogEdgeCol = mix(col * vec3(0.42, 0.46, 0.52), vec3(0.018, 0.024, 0.030), 0.36);
      col = mix(col, fogEdgeCol, depthOutline * 0.24);
    }

    // Oppressive dark warehouse vignette (stays clean inside ADS Threat Optics!)
    float vigOuter = mix(1.08, 0.86, uZoom);
    float vig = smoothstep(vigOuter, 0.20, dist);
    col *= mix(0.66, 1.0, vig);

    // Transient strobe flash bloom
    col = mix(col, vec3(0.95, 0.93, 0.89), clamp(uFlash, 0.0, 0.72));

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

export function createPS2Pipeline(renderer, targetWidth = 880) {
  let rt = null;
  let lastViewW = window.innerWidth || 1280;
  let lastViewH = window.innerHeight || 720;
  let rtW = targetWidth;
  let rtH = 288;

  const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
  const supportsDepthTex = isWebGL2 || Boolean(renderer.extensions?.get?.("WEBGL_depth_texture"));

  // Safe 1x1 dummy texture so tDepth is always bound cleanly even if depth textures aren't supported
  const fallbackDepthTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  fallbackDepthTex.needsUpdate = true;

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    tScene: { value: null },
    tDepth: { value: fallbackDepthTex },
    uResolution: { value: new THREE.Vector2(rtW, rtH) },
    uScreenRes: { value: new THREE.Vector2(lastViewW, lastViewH) },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uChroma: { value: 0 },
    uRedPulse: { value: 0 },
    uZoom: { value: 0 },
    uLaserGlare: { value: 0 },
    uAirGust: { value: 0 },
    uHasDepth: { value: 0.0 },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 110.0 },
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

  function rebuildTarget() {
    const width = Math.max(1, lastViewW);
    const height = Math.max(1, lastViewH);
    const aspect = Math.max(0.4, width / height);
    const desiredW = targetWidth;
    const minW = 480;
    const minH = 270;
    rtW = Math.max(minW, Math.min(desiredW, Math.floor(width)));
    rtH = Math.max(minH, Math.round(rtW / aspect));

    if (rt) {
      if (rt.depthTexture) rt.depthTexture.dispose();
      rt.dispose();
    }

    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    };
    if (supportsDepthTex) {
      const depthTex = new THREE.DepthTexture(rtW, rtH);
      depthTex.type = isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      rtOpts.depthTexture = depthTex;
    }

    rt = new THREE.WebGLRenderTarget(rtW, rtH, rtOpts);
    uniforms.tScene.value = rt.texture;
    uniforms.tDepth.value = rt.depthTexture || fallbackDepthTex;
    uniforms.uHasDepth.value = rt.depthTexture ? 1.0 : 0.0;
    uniforms.uResolution.value.set(rtW, rtH);
    uniforms.uScreenRes.value.set(width, height);
  }

  function resize(width, height) {
    lastViewW = Math.max(1, width);
    lastViewH = Math.max(1, height);
    renderer.setSize(lastViewW, lastViewH, false);
    rebuildTarget();
  }

  function render(scene, camera, opts = {}) {
    uniforms.uTime.value = opts.time || 0;
    uniforms.uFlash.value = opts.flash || 0;
    uniforms.uChroma.value = opts.chroma || 0;
    uniforms.uRedPulse.value = opts.redPulse || 0;
    uniforms.uZoom.value = opts.zoom || 0;
    uniforms.uLaserGlare.value = opts.laserGlare || 0;
    uniforms.uAirGust.value = opts.airGust || 0;
    if (camera) {
      uniforms.uCameraNear.value = camera.near || 0.1;
      uniforms.uCameraFar.value = camera.far || 110.0;
    }

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  return {
    resize,
    render,
    getSize: () => ({ width: rtW, height: rtH }),
  };
}
