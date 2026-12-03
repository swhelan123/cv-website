// Physically-based HDR post-processing pipeline for Fleet (zero external deps).
// Multi-scale Karis-averaged mipmap bloom + horizontal anamorphic lens flare +
// hyperspace radial blur & chromatic aberration + ACES Filmic tone mapping + grain.

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Pass 1: Bright extraction + Karis-averaged 13-tap downsample (prevents HDR fireflies)
const PREFILTER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  vec3 prefilter(vec3 c) {
    c = max(c, vec3(0.0));
    float br = max(c.r, max(c.g, c.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / (4.0 * uKnee + 0.00001);
    float contrib = max(soft, br - uThreshold) / max(br, 0.00001);
    return c * contrib;
  }

  float karisWeight(vec3 c) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return 1.0 / (1.0 + l);
  }

  void main() {
    vec2 t = uTexel;
    vec3 a = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0,  2.0) * t).rgb);
    vec3 b = prefilter(texture2D(tDiffuse, vUv + vec2( 0.0,  2.0) * t).rgb);
    vec3 c = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0,  2.0) * t).rgb);
    vec3 d = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0,  0.0) * t).rgb);
    vec3 e = prefilter(texture2D(tDiffuse, vUv).rgb);
    vec3 f = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0,  0.0) * t).rgb);
    vec3 g = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0, -2.0) * t).rgb);
    vec3 h = prefilter(texture2D(tDiffuse, vUv + vec2( 0.0, -2.0) * t).rgb);
    vec3 i = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0, -2.0) * t).rgb);
    vec3 j = prefilter(texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * t).rgb);
    vec3 k = prefilter(texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * t).rgb);
    vec3 l = prefilter(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * t).rgb);
    vec3 m = prefilter(texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * t).rgb);

    vec3 g0 = (a + b + d + e) * 0.25;
    vec3 g1 = (b + c + e + f) * 0.25;
    vec3 g2 = (d + e + g + h) * 0.25;
    vec3 g3 = (e + f + h + i) * 0.25;
    vec3 g4 = (j + k + l + m) * 0.25;

    float w0 = karisWeight(g0) * 0.125;
    float w1 = karisWeight(g1) * 0.125;
    float w2 = karisWeight(g2) * 0.125;
    float w3 = karisWeight(g3) * 0.125;
    float w4 = karisWeight(g4) * 0.500;
    vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 0.0001);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// 13-tap smooth Jimenez downsample
const DOWNSAMPLE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  varying vec2 vUv;

  void main() {
    vec2 t = uTexel;
    vec3 a = texture2D(tDiffuse, vUv + vec2(-2.0,  2.0) * t).rgb;
    vec3 b = texture2D(tDiffuse, vUv + vec2( 0.0,  2.0) * t).rgb;
    vec3 c = texture2D(tDiffuse, vUv + vec2( 2.0,  2.0) * t).rgb;
    vec3 d = texture2D(tDiffuse, vUv + vec2(-2.0,  0.0) * t).rgb;
    vec3 e = texture2D(tDiffuse, vUv).rgb;
    vec3 f = texture2D(tDiffuse, vUv + vec2( 2.0,  0.0) * t).rgb;
    vec3 g = texture2D(tDiffuse, vUv + vec2(-2.0, -2.0) * t).rgb;
    vec3 h = texture2D(tDiffuse, vUv + vec2( 0.0, -2.0) * t).rgb;
    vec3 i = texture2D(tDiffuse, vUv + vec2( 2.0, -2.0) * t).rgb;
    vec3 j = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * t).rgb;
    vec3 k = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * t).rgb;
    vec3 l = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * t).rgb;
    vec3 m = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * t).rgb;

    vec3 col = e * 0.125;
    col += (a + c + g + i) * 0.03125;
    col += (b + d + f + h) * 0.0625;
    col += (j + k + l + m) * 0.125;
    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

// 9-tap tent upsample + additive combine with higher mip
const UPSAMPLE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tLow;
  uniform sampler2D tHigh;
  uniform vec2 uTexel;
  uniform float uRadius;
  varying vec2 vUv;

  void main() {
    vec2 d = uTexel * uRadius;
    vec3 s = texture2D(tLow, vUv + vec2(-d.x,  d.y)).rgb * 1.0;
    s += texture2D(tLow, vUv + vec2( 0.0,  d.y)).rgb * 2.0;
    s += texture2D(tLow, vUv + vec2( d.x,  d.y)).rgb * 1.0;
    s += texture2D(tLow, vUv + vec2(-d.x,  0.0)).rgb * 2.0;
    s += texture2D(tLow, vUv).rgb * 4.0;
    s += texture2D(tLow, vUv + vec2( d.x,  0.0)).rgb * 2.0;
    s += texture2D(tLow, vUv + vec2(-d.x, -d.y)).rgb * 1.0;
    s += texture2D(tLow, vUv + vec2( 0.0, -d.y)).rgb * 2.0;
    s += texture2D(tLow, vUv + vec2( d.x, -d.y)).rgb * 1.0;
    vec3 high = texture2D(tHigh, vUv).rgb;
    gl_FragColor = vec4(high + s * (1.0 / 16.0), 1.0);
  }
`;

// Anamorphic horizontal streak flare (Panavision cinema look)
const STREAK_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uStep;
  varying vec2 vUv;

  void main() {
    vec3 acc = vec3(0.0);
    float weights[7];
    weights[0] = 0.22; weights[1] = 0.17; weights[2] = 0.125;
    weights[3] = 0.08; weights[4] = 0.048; weights[5] = 0.026; weights[6] = 0.012;

    acc += texture2D(tDiffuse, vUv).rgb * weights[0];
    for (int i = 1; i < 7; i++) {
      float off = float(i) * uTexel.x * uStep;
      vec3 l = texture2D(tDiffuse, vUv - vec2(off, 0.0)).rgb;
      vec3 r = texture2D(tDiffuse, vUv + vec2(off, 0.0)).rgb;
      acc += (l + r) * weights[i];
    }
    gl_FragColor = vec4(acc, 1.0);
  }
`;

// Final cinema composite: HDR + Bloom + Anamorphic Flare + Warp Radial Blur +
// Chromatic Aberration + ACES Filmic Tone Mapping + Vignette + Film Grain
const COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform sampler2D tStreak;
  uniform float uBloomStrength;
  uniform float uStreakStrength;
  uniform float uExposure;
  uniform float uWarp;
  uniform float uFlash;
  uniform float uTime;
  uniform vec3 uAccent;
  varying vec2 vUv;

  // Fitted ACES Filmic tone mapping (Narkowicz/Hill inspired high-contrast curve)
  vec3 acesFilm(vec3 x) {
    const mat3 m1 = mat3(
      0.59719, 0.07600, 0.02840,
      0.35458, 0.90834, 0.13383,
      0.04823, 0.01566, 0.83777
    );
    const mat3 m2 = mat3(
      1.60475, -0.10208, -0.00327,
     -0.53108,  1.10813, -0.07276,
     -0.07367, -0.00605,  1.07602
    );
    vec3 v = m1 * x;
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return clamp(m2 * (a / b), 0.0, 1.0);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);

    // Subtle lens edge chromatic aberration, amplified dramatically during hyperspace warp
    float ca = 0.0009 + uWarp * 0.0095;
    vec2 caOff = centered * dist * ca;

    vec3 sceneCol;
    if (uWarp > 0.01) {
      // 6-tap radial velocity zoom blur during hyperspace jump
      vec3 acc = vec3(0.0);
      float blurAmp = uWarp * 0.032 * dist;
      for (int i = 0; i < 6; i++) {
        float k = float(i) / 5.0;
        vec2 uvSample = vUv - centered * (k * blurAmp);
        acc.r += texture2D(tScene, uvSample + caOff).r;
        acc.g += texture2D(tScene, uvSample).g;
        acc.b += texture2D(tScene, uvSample - caOff).b;
      }
      sceneCol = acc / 6.0;
    } else {
      sceneCol.r = texture2D(tScene, vUv + caOff).r;
      sceneCol.g = texture2D(tScene, vUv).g;
      sceneCol.b = texture2D(tScene, vUv - caOff).b;
    }

    vec3 bloom = texture2D(tBloom, vUv).rgb;
    vec3 streak = texture2D(tStreak, vUv).rgb;

    // Subtle cool-gold anamorphic tint
    vec3 anamorphicTint = mix(vec3(0.72, 0.90, 1.15), uAccent * 1.15 + 0.35, 0.35);

    vec3 hdr = sceneCol
      + bloom * (uBloomStrength + uWarp * 0.28)
      + streak * anamorphicTint * (uStreakStrength + uWarp * 0.22);

    // Warp arrival flash (focused luminous radial burst — never washes out deep-space blacks!)
    float flashRadial = exp(-dist * dist * 7.5);
    hdr += (vec3(0.75, 0.94, 1.0) * 0.55 + uAccent * 0.45) * uFlash * flashRadial * 0.85;

    // Exposure & ACES Filmic Tone Mapping
    vec3 col = acesFilm(hdr * uExposure);

    // Subtle cinematic color grading: deep cool-obsidian shadows, crisp warm highlights
    col = mix(col, col * vec3(0.97, 0.99, 1.03), 0.25 * (1.0 - dot(col, vec3(0.333))));

    // Gentle optical vignette (never crushes center, frames the 3D viewport)
    float vig = smoothstep(1.18, 0.34, dist * 1.15);
    col *= mix(0.62, 1.0, vig);

    // Linear to sRGB
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

    // Ultra-fine organic 35mm film grain (eliminates 8-bit gradient banding in dark space)
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.018;
    col = clamp(col + grain, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class CinemaPostFX {
  constructor(THREE, renderer) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.isWebGL2 = renderer.capabilities.isWebGL2;

    // Pick HDR buffer type safely
    const gl = renderer.getContext();
    const canHalfFloat = this.isWebGL2 || !!gl.getExtension('EXT_color_buffer_half_float');
    this.texType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quadGeo = geo;

    const makePass = (fragmentShader, uniforms) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: FULLSCREEN_VERT,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      });
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(geo, mat));
      return { scene, mat };
    };

    this.prefilterPass = makePass(PREFILTER_FRAG, {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uThreshold: { value: 0.72 },
      uKnee: { value: 0.45 },
    });

    this.downsamplePass = makePass(DOWNSAMPLE_FRAG, {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
    });

    this.upsamplePass = makePass(UPSAMPLE_FRAG, {
      tLow: { value: null },
      tHigh: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uRadius: { value: 1.35 },
    });

    this.streakPass = makePass(STREAK_FRAG, {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uStep: { value: 2.0 },
    });

    this.compositePass = makePass(COMPOSITE_FRAG, {
      tScene: { value: null },
      tBloom: { value: null },
      tStreak: { value: null },
      uBloomStrength: { value: 0.48 },
      uStreakStrength: { value: 0.24 },
      uExposure: { value: 1.08 },
      uWarp: { value: 0 },
      uFlash: { value: 0 },
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(0x7fa86b) },
    });

    this.mips = [];
    this.upMips = [];
    this.streakA = null;
    this.streakB = null;
    this.sceneRT = null;
  }

  createRT(w, h, { samples = 0, depth = false } = {}) {
    const T = this.THREE;
    const rt = new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: this.texType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      depthBuffer: depth,
      stencilBuffer: false,
    });
    if (samples > 0 && this.isWebGL2) rt.samples = samples;
    rt.texture.generateMipmaps = false;
    return rt;
  }

  setSize(width, height, dpr) {
    this.disposeTargets();
    const w = Math.max(2, Math.floor(width * dpr));
    const h = Math.max(2, Math.floor(height * dpr));
    this.w = w;
    this.h = h;

    // Main HDR scene target with 4x MSAA on WebGL2
    this.sceneRT = this.createRT(w, h, { samples: 4, depth: true });

    // 5-level bloom mip pyramid
    const levels = 5;
    let mw = Math.max(2, w >> 1);
    let mh = Math.max(2, h >> 1);
    for (let i = 0; i < levels; i++) {
      this.mips.push(this.createRT(mw, mh));
      if (i < levels - 1) this.upMips.push(this.createRT(mw, mh));
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
    }

    // Quarter-res anamorphic horizontal streak ping-pong buffers
    const sw = Math.max(2, w >> 2);
    const sh = Math.max(2, h >> 3);
    this.streakA = this.createRT(sw, sh);
    this.streakB = this.createRT(sw, sh);
  }

  render(scene, camera, { warp = 0, flash = 0, time = 0, accent = null } = {}) {
    if (!this.sceneRT) return;
    const r = this.renderer;

    // 1. Render 3D scene into HDR MSAA buffer
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // 2. Bright-pass prefilter + Karis downsample -> mip[0]
    const pf = this.prefilterPass;
    pf.mat.uniforms.tDiffuse.value = this.sceneRT.texture;
    pf.mat.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
    r.setRenderTarget(this.mips[0]);
    r.render(pf.scene, this.orthoCam);

    // 3. Downsample pyramid mip[0] -> mip[4]
    const ds = this.downsamplePass;
    for (let i = 1; i < this.mips.length; i++) {
      const prev = this.mips[i - 1];
      ds.mat.uniforms.tDiffuse.value = prev.texture;
      ds.mat.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
      r.setRenderTarget(this.mips[i]);
      r.render(ds.scene, this.orthoCam);
    }

    // 4. Upsample & blend back up to mip[0] resolution
    const us = this.upsamplePass;
    let currentLow = this.mips[this.mips.length - 1];
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const high = this.mips[i];
      const out = this.upMips[i];
      us.mat.uniforms.tLow.value = currentLow.texture;
      us.mat.uniforms.tHigh.value = high.texture;
      us.mat.uniforms.uTexel.value.set(1 / currentLow.width, 1 / currentLow.height);
      r.setRenderTarget(out);
      r.render(us.scene, this.orthoCam);
      currentLow = out;
    }

    // 5. Horizontal anamorphic lens flare (3 wide streak passes from mip[1])
    const st = this.streakPass;
    const srcStreak = this.mips[1];
    st.mat.uniforms.tDiffuse.value = srcStreak.texture;
    st.mat.uniforms.uTexel.value.set(1 / this.streakA.width, 1 / this.streakA.height);
    st.mat.uniforms.uStep.value = 1.6;
    r.setRenderTarget(this.streakA);
    r.render(st.scene, this.orthoCam);

    st.mat.uniforms.tDiffuse.value = this.streakA.texture;
    st.mat.uniforms.uStep.value = 3.8;
    r.setRenderTarget(this.streakB);
    r.render(st.scene, this.orthoCam);

    st.mat.uniforms.tDiffuse.value = this.streakB.texture;
    st.mat.uniforms.uStep.value = 7.5;
    r.setRenderTarget(this.streakA);
    r.render(st.scene, this.orthoCam);

    // 6. Final Cinema Composite to screen
    const cp = this.compositePass;
    cp.mat.uniforms.tScene.value = this.sceneRT.texture;
    cp.mat.uniforms.tBloom.value = currentLow.texture;
    cp.mat.uniforms.tStreak.value = this.streakA.texture;
    cp.mat.uniforms.uWarp.value = warp;
    cp.mat.uniforms.uFlash.value = flash;
    cp.mat.uniforms.uTime.value = time;
    if (accent) cp.mat.uniforms.uAccent.value.copy(accent);

    r.setRenderTarget(null);
    r.render(cp.scene, this.orthoCam);
  }

  disposeTargets() {
    this.sceneRT?.dispose();
    this.mips.forEach(m => m.dispose());
    this.upMips.forEach(m => m.dispose());
    this.streakA?.dispose();
    this.streakB?.dispose();
    this.mips = [];
    this.upMips = [];
    this.sceneRT = this.streakA = this.streakB = null;
  }

  dispose() {
    this.disposeTargets();
    this.quadGeo.dispose();
    [this.prefilterPass, this.downsamplePass, this.upsamplePass, this.streakPass, this.compositePass]
      .forEach(p => p.mat.dispose());
  }
}
