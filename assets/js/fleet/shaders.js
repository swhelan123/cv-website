// Bespoke AAA GLSL procedural shaders for Fleet:
// Galactic skybox, solar corona, warp tunnel, multi-biome planets with
// analytical normal mapping, clouds, Rayleigh/Mie atmosphere, shadowed rings,
// aurorae, and gravitational-lens jump-gate event horizon.

const NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm5(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
      s += a * snoise(p);
      p = p * 2.04 + vec3(13.7, 7.1, 19.3);
      a *= 0.5;
    }
    return s;
  }

  float fbm3(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) {
      s += a * snoise(p);
      p = p * 2.06 + vec3(5.3, 11.7, 3.1);
      a *= 0.5;
    }
    return s;
  }

  float ridged(vec3 p) {
    float s = 0.0, a = 0.52;
    for (int i = 0; i < 4; i++) {
      float n = 1.0 - abs(snoise(p));
      s += a * n * n;
      p = p * 2.12 + vec3(9.1, 4.7, 15.2);
      a *= 0.48;
    }
    return s;
  }
`;

/* ==========================================================================
   1. Deep-Space Galactic Skybox (Milky Way, Dark Dust Lanes, Dynamic Nebula)
   ========================================================================== */
export function createSkyboxMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: new THREE.Vector3(-0.65, 0.36, 0.66).normalize() },
      uTint: { value: new THREE.Color(0x2d7a64) },
      uAccent: { value: new THREE.Color(0x7fa86b) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uLightDir;
      uniform vec3 uTint;
      uniform vec3 uAccent;
      varying vec3 vDir;
      ${NOISE_GLSL}

      void main() {
        vec3 d = normalize(vDir);

        // Tilted galactic coordinate frame
        float ct = cos(0.58), st = sin(0.58);
        vec3 g = vec3(d.x, d.y * ct - d.z * st, d.y * st + d.z * ct);
        float band = exp(-abs(g.y) * 5.2);
        float core = exp(-length(g.xy - vec2(0.35, 0.0)) * 2.6) * band;

        // Multi-scale cosmic dust & emission nebulae
        vec3 p = g * 2.6;
        float warp = fbm3(p * 0.85 + vec3(0.0, uTime * 0.002, 0.0));
        float neb1 = smoothstep(-0.15, 0.72, fbm5(p + warp * 0.85));
        float neb2 = smoothstep(0.05, 0.85, fbm3(p * 1.9 - warp * 1.1 + vec3(4.2)));
        float dustLane = smoothstep(-0.08, 0.42, fbm5(g * 4.5 + vec3(1.2, 0.0, 2.7))) * exp(-abs(g.y) * 9.5);

        // Deep cosmic obsidian base
        vec3 col = vec3(0.004, 0.006, 0.011);

        // Galactic plane star-cloud glow (warm pale ivory + deep sapphire)
        vec3 mwCore = vec3(0.42, 0.36, 0.28) * core * (0.45 + 0.55 * neb1);
        vec3 mwBand = mix(vec3(0.05, 0.10, 0.18), vec3(0.18, 0.22, 0.30), neb1) * band * 0.55;
        col += mwBand + mwCore;

        // Sector-tinted volumetric nebula wisps
        vec3 nebColorA = mix(vec3(0.06, 0.16, 0.28), uTint * 0.55, 0.65);
        vec3 nebColorB = mix(vec3(0.18, 0.09, 0.26), uAccent * 0.48, 0.6);
        col += nebColorA * neb1 * (0.20 + 0.45 * band);
        col += nebColorB * neb2 * (0.14 + 0.32 * band);

        // Dark interstellar absorption rift along galactic equator
        col *= 1.0 - dustLane * 0.72;

        // Subtle wide solar scatter halo around hero star direction
        float sunDot = max(dot(d, normalize(uLightDir)), 0.0);
        col += vec3(0.55, 0.46, 0.34) * pow(sunDot, 22.0) * 0.28;
        col += mix(vec3(0.35, 0.50, 0.72), uAccent, 0.4) * pow(sunDot, 5.0) * 0.065;

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
}

/* ==========================================================================
   2. Soft Physically-Colored Twinkling Starfield Shader
   ========================================================================== */
export function createStarfieldMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDpr: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vSpike;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float twinkle = 0.78 + 0.22 * sin(uTime * (1.2 + fract(aPhase) * 2.4) + aPhase * 6.2831);
        vColor = aColor;
        vAlpha = twinkle;
        vSpike = step(4.5, aSize);
        gl_PointSize = clamp(aSize * uDpr * (420.0 / max(-mv.z, 1.0)), 1.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vSpike;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv) * 2.0;
        if (r > 1.0) discard;
        // Crisp bright core + airy Gaussian halo
        float core = exp(-r * r * 14.0);
        float halo = exp(-r * r * 3.6) * 0.45;
        float spike = 0.0;
        if (vSpike > 0.5) {
          float sx = exp(-abs(uv.y) * 42.0) * exp(-abs(uv.x) * 4.5);
          float sy = exp(-abs(uv.x) * 42.0) * exp(-abs(uv.y) * 4.5);
          spike = (sx + sy) * 0.65;
        }
        float intensity = (core * 1.45 + halo + spike) * vAlpha;
        // Push brightest hero stars slightly above 1.0 HDR so they trigger silky bloom
        vec3 col = mix(vColor, vec3(1.0), core * 0.55) * intensity * (1.0 + vSpike * 0.85);
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
      }
    `,
  });
}

/* ==========================================================================
   3. Hero Star (Sun) Volumetric Corona & Lens Flare Billboard
   ========================================================================== */
export function createSunCoronaMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xfff0d4) },
      uOuter: { value: new THREE.Color(0xff9e44) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uOuter;
      varying vec2 vUv;

      float hash(float n) { return fract(sin(n) * 43758.5453123); }
      float noise1(float x) {
        float i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash(i), hash(i + 1.0), f);
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float a = atan(p.y, p.x);

        // Blazing HDR photosphere core
        float core = exp(-r * r * 58.0) * 5.2;
        float innerGlow = exp(-r * 6.5) * 1.6;
        float outerGlow = exp(-r * 2.7) * 0.42;

        // Animated solar corona prominence rays
        float ray1 = noise1(a * 7.0 + uTime * 0.14);
        float ray2 = noise1(a * 17.0 - uTime * 0.22);
        float rays = (0.45 + 0.55 * ray1) * (0.6 + 0.4 * ray2) * exp(-r * 3.8) * 0.55;

        // Subtle horizontal anamorphic sun glint
        float anam = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 2.4) * 1.15;

        vec3 col = uColor * (core + innerGlow)
                 + mix(uColor, uOuter, smoothstep(0.08, 0.55, r)) * (outerGlow + rays)
                 + mix(vec3(0.75, 0.90, 1.0), uColor, 0.45) * anam;

        float edgeFade = smoothstep(1.0, 0.65, r);
        gl_FragColor = vec4(col * edgeFade, edgeFade);
      }
    `,
  });
}

/* ==========================================================================
   4. Volumetric Relativistic Hyperspace Warp Tunnel
   ========================================================================== */
export function createWarpTunnelMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uWarp: { value: 0 },
      uColorA: { value: new THREE.Color(0x4be3c2) },
      uColorB: { value: new THREE.Color(0x5288ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uWarp;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying float vDepth;
      ${NOISE_GLSL}

      void main() {
        if (uWarp < 0.005) discard;
        float angle = vUv.x * 6.2831853;
        vec3 coord = vec3(cos(angle) * 3.4, sin(angle) * 3.4, vUv.y * 5.0 - uTime * 9.5);
        float streak1 = smoothstep(0.05, 0.85, fbm3(coord * vec3(1.8, 1.8, 0.35)));
        float streak2 = smoothstep(0.25, 0.92, snoise(coord * vec3(4.5, 4.5, 0.45) + vec3(0.0, 0.0, -uTime * 14.0)));

        // Fade near camera and far end cleanly; keep deep cosmic contrast with vivid cyan/gold ribbons
        float longitudinal = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
        float w = uWarp * uWarp;
        vec3 col = mix(vec3(0.08, 0.34, 0.95), uColorA * 1.35, streak1) * streak1 * 1.85
                 + vec3(0.75, 0.95, 1.0) * streak2 * 2.45;
        float alpha = (streak1 * 0.38 + streak2 * 0.78) * longitudinal * w;
        gl_FragColor = vec4(col * alpha * 1.45, alpha);
      }
    `,
  });
}

/* ==========================================================================
   5. AAA Multi-Biome Planet Surface Shader (with analytical normal mapping)
   biome: 0 = terrestrial (UCDFS), 1 = gas giant (Overleaf), 2 = cryo-ocean (Nextcloud),
          3 = volcanic forge (Gym), 4 = quantum/neural (AI), 5 = cratered moon
   ========================================================================== */
export function createPlanetMaterial(THREE, {
  biome = 0,
  colorA = 0x1e6b4f,
  colorB = 0x52c48a,
  colorC = 0x0b2029,
  accent = 0x7fa86b,
  cpu = 0,
  seed = 1,
  ringShadow = false,
  ringInner = 1.35,
  ringOuter = 2.35,
  ringNormal = new THREE.Vector3(0, 1, 0),
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBiome: { value: biome },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uColorC: { value: new THREE.Color(colorC) },
      uAccent: { value: new THREE.Color(accent) },
      uLightDir: { value: new THREE.Vector3(-0.65, 0.36, 0.66).normalize() },
      uTime: { value: 0 },
      uCpu: { value: Math.min(cpu / 8, 1) },
      uSeed: { value: seed },
      uRingShadow: { value: ringShadow ? 1.0 : 0.0 },
      uRingInner: { value: ringInner },
      uRingOuter: { value: ringOuter },
      uRingNormal: { value: ringNormal.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldCenter;
      void main() {
        vObjPos = position;
        vec3 p = normalize(position);
        vec3 up = abs(p.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 oT = normalize(cross(up, p));
        vec3 oB = cross(p, oT);
        mat3 m3 = mat3(modelMatrix);
        vWorldNormal = normalize(m3 * normal);
        vWorldT = normalize(m3 * oT);
        vWorldB = normalize(m3 * oB);
        vWorldCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uBiome;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;
      uniform vec3 uAccent;
      uniform vec3 uLightDir;
      uniform float uTime;
      uniform float uCpu;
      uniform float uSeed;
      uniform float uRingShadow;
      uniform float uRingInner;
      uniform float uRingOuter;
      uniform vec3 uRingNormal;

      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldCenter;
      ${NOISE_GLSL}

      float planetHeight(vec3 p) {
        vec3 sp = p + vec3(uSeed * 3.7, uSeed * 1.9, uSeed * 2.3);
        if (uBiome < 0.5) {
          // Terrestrial continents + mountain ridges
          float cont = fbm5(sp * 2.1);
          float mtns = ridged(sp * 4.8) * smoothstep(0.02, 0.38, cont);
          return cont * 0.72 + mtns * 0.42;
        } else if (uBiome < 1.5) {
          // Gas giant swirling zonal bands + vortex eddies
          float swirl = fbm3(sp * 2.5 + vec3(uTime * 0.014, 0.0, 0.0));
          float band = sin((p.y * 11.5 + swirl * 2.8)) * 0.5 + 0.5;
          float turb = fbm5(vec3(sp.x * 3.8 + swirl * 1.4, sp.y * 8.5, sp.z * 3.8));
          return mix(band, turb * 0.5 + 0.5, 0.45);
        } else if (uBiome < 2.5) {
          // Cryo-oceanic: fractured ice continents + deep ocean basins
          float ice = fbm5(sp * 2.4);
          float cracks = ridged(sp * 5.6);
          return ice * 0.75 + cracks * 0.25;
        } else if (uBiome < 3.5) {
          // Volcanic basalt plates + deep tectonic lava rifts
          float plates = fbm5(sp * 2.6);
          float rifts = ridged(sp * 4.2);
          return plates * 0.5 + rifts * 0.5;
        } else if (uBiome < 4.5) {
          // Quantum neural plasma world
          float flow = fbm3(sp * 2.2 + vec3(uTime * 0.035, -uTime * 0.02, 0.0));
          return ridged(sp * 3.8 + flow * 1.5);
        } else {
          // Cratered rocky moon
          float base = fbm5(sp * 3.4);
          float craters = ridged(sp * 7.2);
          return base * 0.65 - craters * 0.35;
        }
      }

      void main() {
        vec3 p = normalize(vObjPos);
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        // Analytical finite-difference normal perturbation in tangent space
        float eps = 0.008;
        vec3 up = abs(p.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(up, p));
        vec3 B = cross(p, T);
        float hC = planetHeight(p);
        float hT = planetHeight(normalize(p + T * eps));
        float hB = planetHeight(normalize(p + B * eps));

        float bumpScale = (uBiome > 0.5 && uBiome < 1.5) ? 0.32 : (uBiome > 4.5 ? 1.85 : 1.35);
        float dT = (hT - hC) * (bumpScale / eps) * 0.015;
        float dB = (hB - hC) * (bumpScale / eps) * 0.015;
        vec3 worldN = normalize(N - normalize(vWorldT) * dT - normalize(vWorldB) * dB);

        // Base albedo + roughness + specular mask + emissive per biome
        vec3 albedo = uColorA;
        float specMask = 0.1;
        float specPow = 28.0;
        vec3 emissive = vec3(0.0);
        float polar = smoothstep(0.68, 0.94, abs(p.y) + fbm3(p * 4.5) * 0.14);

        if (uBiome < 0.5) {
          // Terrestrial emerald/teal world (UCDFS)
          float seaLevel = 0.03;
          float isLand = smoothstep(seaLevel - 0.025, seaLevel + 0.035, hC);
          vec3 ocean = mix(uColorC * 0.72, uColorC * 1.45, smoothstep(-0.45, seaLevel, hC));
          vec3 lowland = mix(uColorA, uColorB, smoothstep(seaLevel, 0.45, hC));
          vec3 peak = mix(lowland, vec3(0.76, 0.84, 0.80), smoothstep(0.42, 0.72, hC));
          albedo = mix(ocean, peak, isLand);
          albedo = mix(albedo, vec3(0.82, 0.92, 0.95), polar * 0.72);
          specMask = mix(0.85, 0.08, isLand) * (1.0 - polar * 0.5);
          specPow = 54.0;

          // Subtle night-side illuminated city / circuit networks on continents!
          float cityNoise = snoise(p * 32.0 + uSeed) * snoise(p * 13.0 - uSeed);
          float city = smoothstep(0.28, 0.58, cityNoise) * isLand * (1.0 - polar);
          float nightMask = smoothstep(0.08, -0.22, dot(N, L));
          emissive = mix(vec3(0.35, 1.0, 0.68), vec3(1.0, 0.84, 0.45), fract(hC * 9.0))
                   * city * nightMask * (1.25 + uCpu * 0.85);
        } else if (uBiome < 1.5) {
          // Golden Gas Giant (Overleaf) — silky Cassini-grade multi-band turbulence
          vec3 sp = p + vec3(uSeed * 3.7);
          float swirl = fbm3(sp * 3.2 + vec3(uTime * 0.014, 0.0, 0.0));
          float micro = fbm5(vec3(sp.x * 5.2 + swirl * 1.6, sp.y * 14.0, sp.z * 5.2));
          float lat = p.y * 15.5 + swirl * 1.75 + micro * 0.55;
          float b1 = sin(lat) * 0.5 + 0.5;
          float b2 = sin(lat * 2.4 + 1.1) * 0.5 + 0.5;
          float b3 = sin(lat * 5.2 - 0.6) * 0.5 + 0.5;
          albedo = mix(uColorC * 1.25, uColorA, 0.25 + 0.75 * b1);
          albedo = mix(albedo, uColorB, b2 * 0.55 + b3 * 0.22);
          // Anticyclonic golden storm eye
          float eyeDist = length((p - normalize(vec3(0.35, -0.22, 0.9))) * vec3(1.0, 2.2, 1.0));
          float eye = exp(-eyeDist * eyeDist * 42.0);
          albedo = mix(albedo, vec3(1.08, 0.74, 0.42), eye * 0.65);
          // Subtle high-altitude storm lightning on dark hemisphere
          float nightMask = smoothstep(0.02, -0.25, dot(N, L));
          float stormCell = smoothstep(0.72, 0.94, snoise(p * 20.0 + vec3(floor(uTime * 1.4))));
          emissive = vec3(1.2, 0.86, 0.48) * stormCell * nightMask * (0.35 + uCpu * 1.1);
          specMask = 0.14;
          specPow = 18.0;
        } else if (uBiome < 2.5) {
          // Cryo-Oceanic Sapphire World (Nextcloud)
          float isIce = smoothstep(0.08, 0.24, hC + polar * 0.45);
          vec3 deepSea = mix(uColorC * 0.55, uColorA * 1.1, smoothstep(-0.4, 0.12, hC));
          vec3 glacier = mix(uColorB * 0.85, vec3(0.92, 0.98, 1.0), smoothstep(0.18, 0.58, hC));
          albedo = mix(deepSea, glacier, isIce);
          specMask = mix(1.0, 0.48, isIce);
          specPow = mix(68.0, 26.0, isIce);
          // Subtle bioluminescent / polar aurora reflection on ice
          float nightMask = smoothstep(0.12, -0.2, dot(N, L));
          float auroraBand = smoothstep(0.58, 0.76, abs(p.y)) * smoothstep(0.92, 0.78, abs(p.y));
          float shimmer = 0.5 + 0.5 * sin(p.x * 16.0 + p.z * 12.0 + uTime * 1.4);
          emissive = vec3(0.18, 0.92, 1.05) * auroraBand * shimmer * nightMask * 0.55;
        } else if (uBiome < 3.5) {
          // Volcanic Obsidian Forge World (Gym)
          vec3 sp = p + vec3(uSeed * 2.1);
          float crack = smoothstep(0.66, 0.90, ridged(sp * 4.6 + vec3(0.0, uTime * 0.006, 0.0)));
          float hotCore = smoothstep(0.79, 0.95, ridged(sp * 4.6 + vec3(0.0, uTime * 0.006, 0.0)));
          albedo = mix(vec3(0.06, 0.045, 0.045), vec3(0.24, 0.12, 0.10), smoothstep(-0.2, 0.5, hC));
          float pulse = 0.82 + 0.18 * sin(uTime * (2.2 + uCpu * 2.0) + p.y * 8.0);
          emissive = (vec3(1.85, 0.34, 0.06) * crack + vec3(2.8, 1.45, 0.35) * hotCore) * pulse * (1.0 + uCpu * 0.65);
          specMask = 0.22 * (1.0 - crack);
          specPow = 32.0;
        } else if (uBiome < 4.5) {
          // Quantum / Neural Plasma World (AI binary)
          vec3 sp = p + vec3(uSeed * 2.7);
          float flow = fbm3(sp * 2.6 + vec3(uTime * 0.05, -uTime * 0.03, 0.0));
          float veins = smoothstep(0.62, 0.90, ridged(sp * 4.4 + flow * 1.4));
          albedo = mix(uColorC, uColorA, smoothstep(-0.3, 0.5, hC));
          albedo = mix(albedo, uColorB, veins * 0.6);
          float pulse = 0.78 + 0.22 * sin(uTime * 2.4 + flow * 5.0);
          emissive = mix(uColorB, vec3(0.95, 0.92, 1.0), veins) * veins * pulse * (1.35 + uCpu * 0.75);
          specMask = 0.62;
          specPow = 48.0;
        } else {
          // Cratered rocky moon
          albedo = mix(uColorC, uColorA, smoothstep(-0.45, 0.35, hC));
          albedo = mix(albedo, uColorB, smoothstep(0.28, 0.65, hC));
          specMask = 0.08;
          specPow = 16.0;
        }

        // Diffuse + realistic sunset terminator scattering band
        float NdotL = dot(worldN, L);
        float macroNdotL = dot(N, L);
        float diff = max(NdotL, 0.0);

        // Optional planetary ring shadow cast onto gas giant
        float shadow = 1.0;
        if (uRingShadow > 0.5) {
          float denom = dot(L, uRingNormal);
          if (abs(denom) > 0.001) {
            // Compute in world space relative to planet center
            vec3 relPos = vWorldPos - vWorldCenter;
            float planetR = length(relPos);
            float tHit = -dot(relPos, uRingNormal) / denom;
            if (tHit > 0.0) {
              float hitDist = length(relPos + L * tHit) / max(planetR, 0.001);
              if (hitDist > uRingInner && hitDist < uRingOuter) {
                float rt = (hitDist - uRingInner) / (uRingOuter - uRingInner);
                float ringDensity = smoothstep(0.0, 0.06, rt) * smoothstep(1.0, 0.90, rt);
                float gap = 1.0 - smoothstep(0.035, 0.01, abs(rt - 0.58));
                shadow = 1.0 - ringDensity * gap * 0.62;
              }
            }
          }
        }

        // Warm twilight/sunset band right across the day-night terminator
        float terminator = exp(-pow(macroNdotL * 4.8, 2.0)) * smoothstep(-0.35, 0.15, macroNdotL);
        vec3 sunsetCol = (uBiome > 2.5 && uBiome < 3.5)
          ? vec3(1.15, 0.35, 0.14)
          : mix(vec3(1.0, 0.46, 0.22), uAccent, 0.35);

        // Blinn-Phong sun specular glint
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(worldN, H), 0.0), specPow) * specMask * smoothstep(-0.05, 0.22, macroNdotL) * shadow;

        // Atmospheric Fresnel rim scattering (brightest on the sun-lit limb!)
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        float sunLimb = smoothstep(-0.35, 0.65, macroNdotL);
        vec3 rimCol = mix(uColorB, uAccent, 0.5) * fres * (0.14 + 0.92 * sunLimb);

        // Soft cool deep-space fill light so dark hemisphere still reads sculpturally
        vec3 ambient = albedo * vec3(0.032, 0.044, 0.062);

        vec3 sunColor = vec3(1.18, 1.11, 1.0);
        vec3 col = ambient
                 + albedo * sunColor * diff * 1.18 * shadow
                 + sunsetCol * albedo * terminator * 0.36
                 + sunColor * spec * 1.35
                 + rimCol
                 + emissive;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ==========================================================================
   6. Volumetric Swirling Cloud Layer Shader
   ========================================================================== */
export function createCloudMaterial(THREE, { color = 0xeef8f4, density = 0.52, seed = 2.0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uLightDir: { value: new THREE.Vector3(-0.65, 0.36, 0.66).normalize() },
      uTime: { value: 0 },
      uDensity: { value: density },
      uSeed: { value: seed },
    },
    vertexShader: /* glsl */ `
      varying vec3 vObjPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vObjPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform vec3 uLightDir;
      uniform float uTime;
      uniform float uDensity;
      uniform float uSeed;
      varying vec3 vObjPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}

      void main() {
        vec3 p = normalize(vObjPos) + vec3(uSeed * 2.1);
        float drift = uTime * 0.018;
        vec3 q = p * 2.8 + vec3(drift, 0.0, -drift * 0.5);
        float w = fbm3(q);
        float c = fbm5(q * 1.35 + vec3(w * 1.15));
        float alpha = smoothstep(1.0 - uDensity, 1.0 - uDensity + 0.45, c * 0.5 + 0.5);
        if (alpha < 0.01) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotL = dot(N, L);
        float diff = smoothstep(-0.22, 0.72, NdotL);
        float sunset = exp(-pow(NdotL * 4.5, 2.0));
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5) * smoothstep(-0.2, 0.5, NdotL);

        vec3 col = uColor * (0.04 + diff * 1.15)
                 + vec3(1.0, 0.52, 0.26) * sunset * 0.32
                 + uColor * rim * 0.45;
        gl_FragColor = vec4(col, alpha * (0.14 + 0.82 * diff));
      }
    `,
  });
}

/* ==========================================================================
   7. Physically-Inspired Rayleigh / Mie Atmosphere Scattering Halo
   ========================================================================== */
export function createAtmosphereMaterial(THREE, { color = 0x52c48a, sunset = 0xffa652, strength = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSunset: { value: new THREE.Color(sunset) },
      uLightDir: { value: new THREE.Vector3(-0.65, 0.36, 0.66).normalize() },
      uStrength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewNormal = normalize(normalMatrix * normal);
        vec4 mv = viewMatrix * wp;
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform vec3 uSunset;
      uniform vec3 uLightDir;
      uniform float uStrength;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Back-face limb thickness: brightest hugging the planet, silky exponential falloff outward
        float rim = clamp(-dot(normalize(vViewNormal), normalize(vViewDir)) / 0.62, 0.0, 1.0);
        float halo = pow(rim, 3.1);

        // Sun-side illumination + Mie forward scattering crescent
        float sunFacing = smoothstep(-0.38, 0.55, dot(N, L));
        float mie = pow(max(dot(-V, L), 0.0), 6.0) * 0.55;
        float terminator = exp(-pow(dot(N, L) * 3.8, 2.0));

        vec3 col = mix(uColor, uSunset, terminator * 0.42);
        // Push peak sun limb slightly HDR so bloom wraps cleanly around the horizon
        float intensity = halo * (0.07 + sunFacing * 1.15 + mie) * uStrength;
        gl_FragColor = vec4(col * intensity * 1.45, clamp(intensity, 0.0, 1.0));
      }
    `,
  });
}

/* ==========================================================================
   8. Saturn-Grade Planetary Ring Shader (Analytical Planet Shadow + Gaps)
   ========================================================================== */
export function createRingMaterial(THREE, {
  color = 0xe8a33d,
  inner = 1.35,
  outer = 2.38,
  planetRadius = 1.0,
} = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uInner: { value: inner },
      uOuter: { value: outer },
      uPlanetRadius: { value: planetRadius },
      uLightDir: { value: new THREE.Vector3(-0.65, 0.36, 0.66).normalize() },
      uPlanetCenter: { value: new THREE.Vector3() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uInner;
      uniform float uOuter;
      uniform float uPlanetRadius;
      uniform vec3 uLightDir;
      uniform vec3 uPlanetCenter;
      uniform float uTime;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      float hash(float n) { return fract(sin(n) * 43758.5453); }

      void main() {
        float r = length(vLocalPos.xy);
        float t = (r - uInner) / (uOuter - uInner);
        if (t < 0.0 || t > 1.0) discard;

        // Multi-frequency fine ice ringlets + major Cassini & Encke divisions
        float fine = 0.55
          + 0.22 * sin(t * 95.0)
          + 0.14 * sin(t * 230.0 + 1.3)
          + 0.09 * sin(t * 480.0);
        float cassini = 1.0 - smoothstep(0.032, 0.008, abs(t - 0.58)) * 0.94;
        float encke   = 1.0 - smoothstep(0.012, 0.003, abs(t - 0.84)) * 0.82;
        float innerFade = smoothstep(0.0, 0.09, t);
        float outerFade = smoothstep(1.0, 0.88, t);

        // Subtle icy sparkle variation around azimuth
        float ang = atan(vLocalPos.y, vLocalPos.x);
        float glitter = 0.88 + 0.12 * sin(ang * 42.0 + t * 180.0 - uTime * 0.4);

        // Exact analytical ray-sphere shadow cast by the planet onto the ring!
        vec3 rel = vWorldPos - uPlanetCenter;
        vec3 L = normalize(uLightDir);
        float proj = dot(rel, L);
        float shadow = 1.0;
        if (proj < 0.0) {
          float perpDist = length(rel - L * proj);
          shadow = smoothstep(uPlanetRadius * 0.97, uPlanetRadius * 1.04, perpDist);
        }

        // Warm-to-ivory spectral ring banding
        vec3 bandCol = mix(uColor * 0.78, mix(uColor, vec3(1.0, 0.96, 0.88), 0.55), clamp(fine, 0.0, 1.0));
        bandCol *= (0.08 + 1.05 * shadow) * glitter;

        // Forward scatter glow when looking toward light
        vec3 V = normalize(cameraPosition - vWorldPos);
        float scatter = pow(max(dot(-V, L), 0.0), 3.0) * 0.45 * shadow;
        bandCol += vec3(1.0, 0.9, 0.75) * scatter;

        float alpha = clamp(fine * cassini * encke * innerFade * outerFade * 0.86, 0.0, 0.92);
        gl_FragColor = vec4(bandCol, alpha);
      }
    `,
  });
}

/* ==========================================================================
   9. Polar Aurora Curtain Shader (for Nextcloud Ice-Ocean World)
   ========================================================================== */
export function createAuroraMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x2ef2b8) },
      uColorB: { value: new THREE.Color(0x4c8dff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;

      void main() {
        float a = vUv.x * 6.2831853;
        float wave = sin(a * 5.0 + uTime * 0.8) * 0.5 + 0.5;
        float curtains = sin(a * 17.0 - uTime * 1.3 + wave * 2.5) * 0.5 + 0.5;
        // Smooth safe vertical fade (never pow(0.0, y) on Apple Metal GPUs!)
        float vertical = smoothstep(0.0, 0.22, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.55);
        vec3 col = mix(uColorA, uColorB, vUv.y);
        float intensity = (0.35 + 0.65 * curtains) * (0.45 + 0.55 * wave) * vertical * 1.45;
        gl_FragColor = vec4(col * intensity, clamp(intensity * 0.8, 0.0, 1.0));
      }
    `,
  });
}

/* ==========================================================================
   10. Jump-Gate Gravitational Lensing / Event Horizon Portal Shader
   ========================================================================== */
export function createPortalMaterial(THREE, color = 0x7fa86b) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      ${NOISE_GLSL}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float a = atan(p.y, p.x);
        // Swirling relativistic event-horizon caustics
        float swirl = a + 2.8 * (1.0 - r) - uTime * 0.75;
        vec3 np = vec3(cos(swirl) * r * 2.4, sin(swirl) * r * 2.4, uTime * 0.28);
        float f = fbm3(np);
        float caustic = smoothstep(-0.15, 0.75, fbm3(np * 1.9 + f * 1.2));

        // Harmonic standing-wave ripples radiating from center
        float ripples = sin(r * 24.0 - uTime * 3.4 + f * 3.0) * 0.5 + 0.5;
        float rimGlow = pow(smoothstep(0.45, 0.98, r), 2.2);
        float coreGlow = exp(-r * r * 12.0);

        vec3 colA = mix(uColor, vec3(0.28, 0.92, 0.85), 0.45);
        vec3 colB = vec3(0.85, 0.98, 1.0);
        vec3 col = colA * (0.28 + caustic * 0.95 + ripples * 0.35)
                 + colB * (rimGlow * 1.55 + coreGlow * (0.85 + uPulse * 1.4));

        // Clean edge feathering into ring housing
        float edge = smoothstep(1.0, 0.92, r);
        float alpha = clamp((0.16 + caustic * 0.32 + rimGlow * 0.65 + coreGlow * 0.55) * edge, 0.0, 0.95);
        gl_FragColor = vec4(col * alpha * 1.25, alpha);
      }
    `,
  });
}
