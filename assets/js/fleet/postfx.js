// Dual-FBO Isolated-Scene Portal & Shader Post-Processing Pipeline.
// - Scene A & Scene B render into completely separate WebGLRenderTargets with
//   hardware DepthTextures — making inter-scene mesh clipping mathematically impossible.
// - Screen-Space Ambient Occlusion (12-tap Golden-Angle Spiral SSAO from depth)
// - Optical Vogel-Disk Bokeh Depth-of-Field (focused on hero subject distance)
// - Soft HDR Highlight Bloom + ACES Filmic Tone Mapping + Dither Grain
// - Custom GLSL In-World Portal Screen Shader & Depth-Aware Architectural Sweep

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// In-world 3D Screen / Window Portal Shader:
// Blends crisp live Docker Canvas2D UI into the live offscreen FBO render of the next 3D scene!
export function createPortalSurfaceMaterial(THREE, uiTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tUi: { value: uiTexture },
      tPortal: { value: null },
      uOpen: { value: 0.0 },        // 0 = pure UI screen, 1 = open 3D portal into next world
      uMode: { value: 0.0 },        // 0 = center shutter split, 1 = iris/dissolve window
      uGlassTint: { value: new THREE.Color(0xffffff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewN;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vViewN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tUi;
      uniform sampler2D tPortal;
      uniform float uOpen;
      uniform float uMode;
      uniform vec3 uGlassTint;
      varying vec2 vUv;
      varying vec3 vViewN;
      varying vec3 vViewDir;

      void main() {
        vec4 uiCol = texture2D(tUi, vUv);

        // glTF UV has v=0 at top, whereas WebGLRenderTarget has v=1 at top
        vec2 flippedUv = vec2(vUv.x, 1.0 - vUv.y);
        vec2 pUv = (flippedUv - 0.5) * mix(0.88, 1.0, uOpen) + 0.5;
        vec3 portalCol = texture2D(tPortal, clamp(pUv, 0.002, 0.998)).rgb;

        float mask = 0.0;
        float edgeGlow = 0.0;
        if (uMode < 0.5) {
          // Mechanical sliding shutters parting from center X = 0.5
          float distCenter = abs(vUv.x - 0.5) * 2.0;
          mask = 1.0 - smoothstep(uOpen - 0.03, uOpen + 0.01, distCenter);
          edgeGlow = exp(-abs(distCenter - uOpen) * 55.0) * step(0.01, uOpen) * step(uOpen, 0.99);
        } else {
          // Window / glass portal reveal
          mask = smoothstep(0.0, 1.0, uOpen);
        }

        // Subtle inner bezel shadow inside the portal opening
        vec2 b = abs(vUv - 0.5) * 2.0;
        float bezelVig = smoothstep(1.04, 0.78, max(b.x, b.y));
        portalCol *= mix(0.65, 1.0, bezelVig);

        vec3 col = mix(uiCol.rgb, portalCol * uGlassTint, mask);
        col += vec3(0.28, 0.95, 0.62) * edgeGlow * 0.9;

        // Subtle physical screen glass Fresnel sheen
        float fres = pow(1.0 - max(dot(normalize(vViewN), normalize(vViewDir)), 0.0), 4.0);
        col += vec3(0.10, 0.13, 0.16) * fres * (1.0 - mask * 0.6);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// Half-res Bloom Extract + Blur Pass
const BLOOM_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uThreshold;
  varying vec2 vUv;

  vec3 tap(vec2 off) {
    vec3 c = max(texture2D(tDiffuse, vUv + off * uTexel).rgb, vec3(0.0));
    float br = max(c.r, max(c.g, c.b));
    float w = max(0.0, br - uThreshold) / max(br, 0.0001);
    return c * w;
  }

  void main() {
    vec3 s = tap(vec2(0.0)) * 0.22;
    s += (tap(vec2(-2.0, -2.0)) + tap(vec2(2.0, -2.0)) + tap(vec2(-2.0, 2.0)) + tap(vec2(2.0, 2.0))) * 0.095;
    s += (tap(vec2(-4.5, 0.0)) + tap(vec2(4.5, 0.0)) + tap(vec2(0.0, -4.5)) + tap(vec2(0.0, 4.5))) * 0.10;
    gl_FragColor = vec4(s, 1.0);
  }
`;

// Master Cinema Shader Pass:
// - Golden-Angle 12-tap Screen-Space Ambient Occlusion (SSAO) from hardware depth
// - Vogel-Disk Optical Bokeh Depth-of-Field
// - Dual-FBO Seamless Transition (Portal Zoom Handoff OR Depth-Aware 3D Architectural Wave)
// - Soft Highlight Bloom + ACES Filmic Tone Mapping + Dither Grain
const MASTER_COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tColorA;
  uniform sampler2D tDepthA;
  uniform sampler2D tColorB;
  uniform sampler2D tDepthB;
  uniform sampler2D tBloom;
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocalDist;
  uniform float uDofStrength;
  uniform float uSsaoStrength;
  uniform float uMix;          // 0 = Scene A, 1 = Scene B
  uniform float uTransMode;    // 0 = portal zoom handoff, 1 = 3D architectural wave sweep
  uniform vec3 uAccent;
  uniform float uExposure;
  uniform float uTime;
  varying vec2 vUv;

  float linearizeDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // 12-tap Golden-Angle Spiral Screen-Space Ambient Occlusion
  float computeSSAO(sampler2D depthTex, vec2 uv, float centerZ) {
    if (centerZ > uFar * 0.92) return 1.0;
    float rot = hash12(gl_FragCoord.xy) * 6.2831853;
    float occ = 0.0;
    float radiusPx = clamp(26.0 / max(centerZ, 0.6), 3.0, 28.0);

    for (int i = 0; i < 12; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / 12.0) * radiusPx;
      float ang = fi * 2.39996323 + rot;
      vec2 sampleUv = uv + vec2(cos(ang), sin(ang)) * uTexel * r;
      float sampleZ = linearizeDepth(texture2D(depthTex, sampleUv).r);
      float diff = centerZ - sampleZ;
      float rangeCheck = smoothstep(0.0, 1.0, 0.55 / (abs(diff) + 0.08));
      occ += (diff > 0.018 ? 1.0 : 0.0) * rangeCheck;
    }
    return clamp(1.0 - (occ / 12.0) * uSsaoStrength, 0.32, 1.0);
  }

  // 8-tap Golden-Angle Vogel Disk Bokeh Depth-of-Field + SSAO shaded fetch
  vec3 sampleSceneWithBokehAndAO(sampler2D colTex, sampler2D depthTex, vec2 uv, float focalDist) {
    float centerZ = linearizeDepth(texture2D(depthTex, uv).r);
    float ao = computeSSAO(depthTex, uv, centerZ);

    // Circle of Confusion (tight sharp focus zone around hero focalDist, silky falloff behind)
    float coc = clamp((abs(centerZ - focalDist) - 0.85) * 0.32, 0.0, 1.0) * uDofStrength;
    if (coc < 0.04) {
      return texture2D(colTex, uv).rgb * ao;
    }

    vec3 acc = texture2D(colTex, uv).rgb;
    float totalW = 1.0;
    float blurPx = coc * 8.5;
    for (int i = 0; i < 8; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / 8.0) * blurPx;
      float a = fi * 2.39996323;
      vec2 suv = clamp(uv + vec2(cos(a), sin(a)) * uTexel * r, 0.001, 0.999);
      float sz = linearizeDepth(texture2D(depthTex, suv).r);
      // Prevent foreground sharp pixels bleeding onto blurred background
      float w = sz >= centerZ - 0.35 ? 1.0 : 0.25;
      acc += texture2D(colTex, suv).rgb * w;
      totalW += w;
    }
    return (acc / totalW) * ao;
  }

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

  void main() {
    vec3 hdr;

    if (uMix <= 0.001) {
      hdr = sampleSceneWithBokehAndAO(tColorA, tDepthA, vUv, uFocalDist);
    } else if (uMix >= 0.999) {
      hdr = sampleSceneWithBokehAndAO(tColorB, tDepthB, vUv, uFocalDist);
    } else if (uTransMode < 0.5) {
      // MODE 0: Seamless Portal Frame Zoom Handoff (Zero camera near-plane clipping!)
      // Zooms Scene A smoothly outward while Scene B locks cleanly into 1:1 viewport framing
      vec2 uvA = (vUv - 0.5) / mix(1.0, 1.38, uMix) + 0.5;
      vec2 uvB = (vUv - 0.5) * mix(1.16, 1.0, uMix) + 0.5;
      vec3 colA = sampleSceneWithBokehAndAO(tColorA, tDepthA, clamp(uvA, 0.001, 0.999), uFocalDist);
      vec3 colB = sampleSceneWithBokehAndAO(tColorB, tDepthB, clamp(uvB, 0.001, 0.999), uFocalDist);
      float k = smoothstep(0.0, 1.0, uMix);
      hdr = mix(colA, colB, k);
    } else {
      // MODE 1: 3D Depth-Aware Architectural Origami Sweep (LTT Room Flip without mesh collisions!)
      float zA = linearizeDepth(texture2D(tDepthA, vUv).r);
      float zB = linearizeDepth(texture2D(tDepthB, vUv).r);
      float depthNorm = clamp(min(zA, zB) / 14.0, 0.0, 1.0);

      // Diagonal + depth-staggered sweep front across the 3D room!
      float wavePos = vUv.x * 0.72 + (1.0 - vUv.y) * 0.16 + depthNorm * 0.24;
      float front = uMix * 1.32 - 0.10;
      float k = smoothstep(front - 0.045, front + 0.045, wavePos);
      // k == 0 -> Scene B revealed, k == 1 -> Scene A still visible
      float revealB = 1.0 - k;

      // Subtle architectural fold perspective compression right along the moving seam
      float seam = exp(-pow((wavePos - front) * 26.0, 2.0));
      vec2 off = vec2(seam * 0.014, 0.0);

      vec3 colA = sampleSceneWithBokehAndAO(tColorA, tDepthA, clamp(vUv - off, 0.001, 0.999), uFocalDist);
      vec3 colB = sampleSceneWithBokehAndAO(tColorB, tDepthB, clamp(vUv + off, 0.001, 0.999), uFocalDist);
      hdr = mix(colA, colB, revealB);
      // Crisp sunlit architectural seam highlight
      hdr += mix(vec3(1.0, 0.92, 0.76), uAccent, 0.45) * seam * 0.45;
    }

    // Add subtle warm HDR highlight bloom
    hdr += texture2D(tBloom, vUv).rgb * 0.28;

    // ACES Filmic Tone Mapping
    vec3 col = acesFilm(hdr * uExposure);

    // Gentle optical lens vignette
    float dist = length(vUv - 0.5);
    col *= mix(0.82, 1.0, smoothstep(0.95, 0.25, dist));

    // Linear -> sRGB + micro film grain dither
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 13.7) * 100.0) - 0.5) * 0.012;
    gl_FragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
  }
`;

export class PortalPostFX {
  constructor(THREE, renderer) {
    this.THREE = THREE;
    this.renderer = renderer;
    const gl = renderer.getContext();
    const canHalf = renderer.capabilities.isWebGL2 || !!gl.getExtension('EXT_color_buffer_half_float');
    this.texType = canHalf ? THREE.HalfFloatType : THREE.UnsignedByteType;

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

    this.bloomPass = makePass(BLOOM_FRAG, {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uThreshold: { value: 1.05 },
    });

    this.masterPass = makePass(MASTER_COMPOSITE_FRAG, {
      tColorA: { value: null },
      tDepthA: { value: null },
      tColorB: { value: null },
      tDepthB: { value: null },
      tBloom: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.08 },
      uFar: { value: 90.0 },
      uFocalDist: { value: 3.5 },
      uDofStrength: { value: 0.65 },
      uSsaoStrength: { value: 0.72 },
      uMix: { value: 0.0 },
      uTransMode: { value: 0.0 },
      uAccent: { value: new THREE.Color(0x39c97e) },
      uExposure: { value: 1.06 },
      uTime: { value: 0.0 },
    });

    this.rtA = null;
    this.rtB = null;
    this.rtBloom = null;
  }

  createSceneRT(w, h) {
    const T = this.THREE;
    const depthTexture = new T.DepthTexture(w, h);
    depthTexture.type = T.UnsignedIntType;
    depthTexture.minFilter = T.NearestFilter;
    depthTexture.magFilter = T.NearestFilter;

    const rt = new T.WebGLRenderTarget(w, h, {
      type: this.texType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      depthBuffer: true,
      depthTexture,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  setSize(width, height, dpr) {
    this.disposeTargets();
    const w = Math.max(2, Math.floor(width * dpr));
    const h = Math.max(2, Math.floor(height * dpr));
    this.w = w;
    this.h = h;

    this.rtA = this.createSceneRT(w, h);
    this.rtB = this.createSceneRT(w, h);
    this.rtBloom = new this.THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), {
      type: this.texType,
      minFilter: this.THREE.LinearFilter,
      magFilter: this.THREE.LinearFilter,
    });
  }

  render({
    sceneA,
    camA,
    portalMatA = null,
    sceneB = null,
    camB = null,
    mix = 0,
    transMode = 0,
    focalDist = 3.5,
    dofStrength = 0.65,
    accentHex = 0x39c97e,
    time = 0,
  }) {
    if (!this.rtA) return;
    const r = this.renderer;

    // 1. If Scene B is needed (for in-world 3D screen portal preview OR active transition), render Scene B FIRST into rtB!
    const needB = !!sceneB && (mix > 0.001 || (portalMatA && portalMatA.uniforms.uOpen.value > 0.005));
    if (needB) {
      r.setRenderTarget(this.rtB);
      r.clear();
      r.render(sceneB, camB);
      if (portalMatA) {
        portalMatA.uniforms.tPortal.value = this.rtB.texture;
      }
    }

    // 2. Render Scene A into rtA (if mix < 0.999)
    if (mix < 0.999) {
      r.setRenderTarget(this.rtA);
      r.clear();
      r.render(sceneA, camA);
    }

    // 3. Soft quarter-res highlight bloom on whichever target dominates
    const primaryTex = mix > 0.5 && needB ? this.rtB.texture : this.rtA.texture;
    const bp = this.bloomPass;
    bp.mat.uniforms.tDiffuse.value = primaryTex;
    bp.mat.uniforms.uTexel.value.set(1 / this.rtBloom.width, 1 / this.rtBloom.height);
    r.setRenderTarget(this.rtBloom);
    r.render(bp.scene, this.orthoCam);

    // 4. Master SSAO + Bokeh DoF + Dual-FBO Portal/Sweep + ACES Composite to screen
    const mp = this.masterPass;
    mp.mat.uniforms.tColorA.value = this.rtA.texture;
    mp.mat.uniforms.tDepthA.value = this.rtA.depthTexture;
    mp.mat.uniforms.tColorB.value = needB ? this.rtB.texture : this.rtA.texture;
    mp.mat.uniforms.tDepthB.value = needB ? this.rtB.depthTexture : this.rtA.depthTexture;
    mp.mat.uniforms.tBloom.value = this.rtBloom.texture;
    mp.mat.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
    mp.mat.uniforms.uNear.value = camA.near;
    mp.mat.uniforms.uFar.value = camA.far;
    mp.mat.uniforms.uFocalDist.value = focalDist;
    mp.mat.uniforms.uDofStrength.value = dofStrength;
    mp.mat.uniforms.uMix.value = needB ? mix : 0.0;
    mp.mat.uniforms.uTransMode.value = transMode;
    mp.mat.uniforms.uAccent.value.setHex(accentHex);
    mp.mat.uniforms.uTime.value = time;

    r.setRenderTarget(null);
    r.render(mp.scene, this.orthoCam);
  }

  disposeTargets() {
    this.rtA?.depthTexture?.dispose();
    this.rtA?.dispose();
    this.rtB?.depthTexture?.dispose();
    this.rtB?.dispose();
    this.rtBloom?.dispose();
    this.rtA = this.rtB = this.rtBloom = null;
  }

  dispose() {
    this.disposeTargets();
    this.quadGeo.dispose();
    this.bloomPass.mat.dispose();
    this.masterPass.mat.dispose();
  }
}
