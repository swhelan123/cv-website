// Sculpted AAA 3D models, space environment, PMREM metallic reflections,
// multi-layer starfield, and bespoke geometry for all 7 home-server systems.

import {
  createSkyboxMaterial,
  createStarfieldMaterial,
  createSunCoronaMaterial,
  createWarpTunnelMaterial,
  createPlanetMaterial,
  createCloudMaterial,
  createAtmosphereMaterial,
  createRingMaterial,
  createAuroraMaterial,
  createPortalMaterial,
} from './shaders.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ==========================================================================
   Procedural PMREM Space Environment Map (gives titanium/gold/glass PBR sheen)
   ========================================================================== */
export function createSpaceEnvMap(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  // Soft studio-in-space lighting dome: bright warm key sun, cool cyan-indigo nebula fill, subtle emerald bounce
  const addLightPanel = (color, intensity, pos, size) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(size, 12, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) })
    );
    m.position.set(...pos);
    envScene.add(m);
  };
  addLightPanel(0xfff2dc, 6.5, [-22, 14, 22], 5.5);   // Hero Sun key reflection
  addLightPanel(0x3a88c8, 2.2, [24, -8, -18], 12);    // Cool galactic fill
  addLightPanel(0x52c48a, 1.4, [0, 26, -12], 10);     // Overhead nebula rim
  addLightPanel(0xd88844, 1.1, [-16, -20, -10], 8);   // Warm under-bounce

  const envRT = pmrem.fromScene(envScene, 0.04);
  envScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  return envRT;
}

/* ==========================================================================
   Deep Space Environment: Skybox, Hero Sun, Multi-layer Stars, Dust, Warp Tunnel
   ========================================================================== */
export function buildSpaceEnvironment(THREE, scene, lightDir, dpr) {
  // 1. Galactic Skybox Sphere
  const skyMat = createSkyboxMaterial(THREE);
  skyMat.uniforms.uLightDir.value.copy(lightDir);
  const skybox = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 32), skyMat);
  skybox.renderOrder = -10;
  scene.add(skybox);

  // 2. Distant Hero Star (Sun) with Volumetric Corona framed cleanly in open sky between title & planet
  const sunGroup = new THREE.Group();
  sunGroup.position.set(-135, 165, -540);
  const sunCoronaMat = createSunCoronaMaterial(THREE);
  const sunSprite = new THREE.Mesh(new THREE.PlaneGeometry(132, 132), sunCoronaMat);
  sunGroup.add(sunSprite);
  scene.add(sunGroup);

  // 3. Physically-Colored Twinkling Background Starfield (3,600 stars on deep shell)
  const starN = 3600;
  const starPos = new Float32Array(starN * 3);
  const starCol = new Float32Array(starN * 3);
  const starSize = new Float32Array(starN);
  const starPhase = new Float32Array(starN);

  // Spectral class palette (O/B blue-white, A white, F ivory, G gold, K amber, M soft coral)
  const spectral = [
    [0.68, 0.84, 1.00],
    [0.85, 0.92, 1.00],
    [1.00, 0.98, 0.94],
    [1.00, 0.90, 0.72],
    [1.00, 0.78, 0.56],
    [0.72, 1.00, 0.88],
  ];

  const tmp = new THREE.Vector3();
  for (let i = 0; i < starN; i++) {
    // Cluster 40% gently near the tilted galactic plane for realistic Milky Way density
    if (i < starN * 0.42) {
      const a = Math.random() * Math.PI * 2;
      const spread = (Math.random() - 0.5) * (Math.random() - 0.5) * 0.72;
      tmp.set(Math.cos(a), spread, Math.sin(a)).normalize();
      // Match skybox 0.58 rad galactic tilt
      const ct = Math.cos(-0.58), st = Math.sin(-0.58);
      const ny = tmp.y * ct - tmp.z * st;
      const nz = tmp.y * st + tmp.z * ct;
      tmp.y = ny; tmp.z = nz;
    } else {
      tmp.randomDirection();
    }
    const radius = 560 + Math.random() * 380;
    starPos[i * 3] = tmp.x * radius;
    starPos[i * 3 + 1] = tmp.y * radius;
    starPos[i * 3 + 2] = tmp.z * radius;

    const sp = spectral[Math.floor(Math.random() * spectral.length)];
    const brightness = 0.45 + Math.pow(Math.random(), 2.6) * 0.85;
    starCol[i * 3] = sp[0] * brightness;
    starCol[i * 3 + 1] = sp[1] * brightness;
    starCol[i * 3 + 2] = sp[2] * brightness;

    // Power-law size distribution with rare bright hero stars (> 4.5 get 4-point diffraction spikes)
    const rSize = Math.random();
    starSize[i] = rSize > 0.985 ? 5.2 + Math.random() * 3.8 : 1.0 + Math.pow(rSize, 3.2) * 3.2;
    starPhase[i] = Math.random();
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starMat = createStarfieldMaterial(THREE);
  starMat.uniforms.uDpr.value = dpr;
  const farStars = new THREE.Points(starGeo, starMat);
  scene.add(farStars);

  // 4. Close-Range Parallax Illuminated Space Dust Motes (420 floating particles)
  const dustN = 420;
  const dustPos = new Float32Array(dustN * 3);
  const dustCol = new Float32Array(dustN * 3);
  const dustSize = new Float32Array(dustN);
  const dustPhase = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 90;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 60;
    dustPos[i * 3 + 2] = -Math.random() * 120 + 18;
    const warm = Math.random() < 0.35;
    dustCol[i * 3] = warm ? 0.55 : 0.35;
    dustCol[i * 3 + 1] = warm ? 0.50 : 0.48;
    dustCol[i * 3 + 2] = warm ? 0.42 : 0.58;
    dustSize[i] = 0.7 + Math.random() * 1.4;
    dustPhase[i] = Math.random();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dustCol, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
  const dustMat = createStarfieldMaterial(THREE);
  dustMat.uniforms.uDpr.value = dpr;
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 5. Hyperspace Star Streaks (1,600 velocity-stretched lines)
  const streakN = 1600;
  const streakPos = new Float32Array(streakN * 6);
  const streakData = new Float32Array(streakN * 3);
  const streakCol = new Float32Array(streakN * 6);

  const respawnStreak = (i, z) => {
    const a = Math.random() * Math.PI * 2;
    const r = 7.5 + Math.pow(Math.random(), 0.62) * 165;
    streakData[i * 3] = Math.cos(a) * r;
    streakData[i * 3 + 1] = Math.sin(a) * r * 0.72;
    streakData[i * 3 + 2] = z;
  };

  for (let i = 0; i < streakN; i++) {
    respawnStreak(i, -Math.random() * 680);
    const tint = Math.random();
    const c = tint < 0.22 ? [0.52, 0.96, 1.0]
            : tint < 0.38 ? [1.0, 0.86, 0.62]
            : tint < 0.52 ? [0.62, 1.0, 0.82]
            : [0.85, 0.92, 1.0];
    // Push head > 1.0 HDR so warp streaks glow softly through bloom
    streakCol.set([c[0] * 1.35, c[1] * 1.35, c[2] * 1.35, c[0] * 0.04, c[1] * 0.04, c[2] * 0.04], i * 6);
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(streakCol, 3));
  const streaks = new THREE.LineSegments(
    streakGeo,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  streaks.frustumCulled = false;
  scene.add(streaks);

  // 6. Volumetric Hyperspace Warp Tunnel Cylinder (attached to camera space dynamically)
  const tunnelGeo = new THREE.CylinderGeometry(28, 14, 240, 48, 1, true);
  tunnelGeo.rotateX(Math.PI / 2);
  const tunnelMat = createWarpTunnelMaterial(THREE);
  const warpTunnel = new THREE.Mesh(tunnelGeo, tunnelMat);
  warpTunnel.position.z = -95;
  warpTunnel.frustumCulled = false;
  scene.add(warpTunnel);

  return {
    skybox,
    skyMat,
    sunGroup,
    sunSprite,
    sunCoronaMat,
    farStars,
    starMat,
    dustPoints,
    dustMat,
    dustPos,
    dustN,
    streaks,
    streakPos,
    streakData,
    streakN,
    respawnStreak,
    warpTunnel,
    tunnelMat,
  };
}

/* ==========================================================================
   Helper: Delicate Orbital Trajectory Ring Line
   ========================================================================== */
function makeOrbitRing(THREE, radius, color, opacity = 0.2) {
  const pts = [];
  const segs = 128;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

/* ==========================================================================
   Helper: Sculpted Orbital Telemetry Satellite / Drone Mesh
   ========================================================================== */
function buildSatelliteMesh(THREE, accentHex, { isRelay = false, isRunner = false } = {}) {
  const sat = new THREE.Group();
  const titanium = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.88, roughness: 0.26 });
  const darkHull = new THREE.MeshStandardMaterial({ color: 0x1e252c, metalness: 0.78, roughness: 0.35 });
  const goldFoil = new THREE.MeshStandardMaterial({ color: 0xe6b048, metalness: 0.92, roughness: 0.22 });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x163864,
    emissive: 0x0a2244,
    emissiveIntensity: 0.45,
    metalness: 0.82,
    roughness: 0.16,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex).multiplyScalar(2.4) });

  if (isRunner) {
    // Gleaming golden geometric autonomous probe (GitHub Actions Runner)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldFoil);
    sat.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 12, 48), glowMat);
    halo.rotation.x = Math.PI / 2.2;
    sat.add(halo);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.03, 12, 48), titanium);
    halo2.rotation.y = Math.PI / 3;
    sat.add(halo2);
    sat.userData.r = 1.0;
    return sat;
  }

  // Hexagonal satellite bus wrapped in gold thermal foil
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.65, 6), isRelay ? goldFoil : darkHull);
  sat.add(bus);

  // Top precision collar & beacon LED
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 8), titanium);
  cap.position.y = 0.38;
  sat.add(cap);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), glowMat);
  beacon.position.y = 0.49;
  sat.add(beacon);

  // Dual solar array wings
  const wingLen = isRelay ? 1.55 : 1.05;
  const wingW = isRelay ? 0.34 : 0.24;
  [-1, 1].forEach(side => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, wingLen + 0.3, 6), titanium);
    strut.rotation.z = Math.PI / 2;
    strut.position.x = side * (wingLen * 0.5 + 0.22);
    sat.add(strut);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(wingLen, 0.025, wingW), solarMat);
    panel.position.x = side * (wingLen * 0.5 + 0.34);
    sat.add(panel);
  });

  if (isRelay) {
    // High-gain telemetry parabolic dish facing planet
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      titanium
    );
    dish.material.side = THREE.DoubleSide;
    dish.position.set(0, -0.45, 0);
    dish.rotation.x = Math.PI;
    sat.add(dish);
  }

  sat.userData.r = isRelay ? 1.1 : 0.85;
  return sat;
}

/* ==========================================================================
   Build Individual System (All 7 Bespoke Hero Scenes)
   ========================================================================== */
export function buildSystemGroup(THREE, sys, sysIndex, data, lightDir, addLabel) {
  const g = new THREE.Group();
  g.userData = {
    spinners: [],
    orbiters: [],
    labels: [],
    mats: [],
    updaters: [],
    bodyMap: new Map(), // container name -> { obj, r }
  };

  const metric = name => data.containers[name] || { cpu: 0, memMiB: 12 };
  const registerBody = (obj, body) => {
    g.userData.bodyMap.set(body.name, { obj, body });
    addLabel(g, obj, body);
  };

  const makePlanet = (r, opts) => {
    const mat = createPlanetMaterial(THREE, opts);
    mat.uniforms.uLightDir.value.copy(lightDir);
    g.userData.mats.push(mat);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 80, 56), mat);
    mesh.userData.r = r;
    return { mesh, mat };
  };

  const addClouds = (parent, r, opts) => {
    const mat = createCloudMaterial(THREE, opts);
    mat.uniforms.uLightDir.value.copy(lightDir);
    g.userData.mats.push(mat);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r * 1.018, 64, 44), mat);
    parent.add(mesh);
    g.userData.spinners.push({ obj: mesh, axis: 'y', speed: 0.025 });
    return mesh;
  };

  const addAtmosphere = (parent, r, opts) => {
    const mat = createAtmosphereMaterial(THREE, opts);
    mat.uniforms.uLightDir.value.copy(lightDir);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r * 1.19, 64, 44), mat);
    parent.add(mesh);
    return mesh;
  };

  const addMoons = (centre, bodies, startR, stepR = 2.4, { satellites = false } = {}) => {
    bodies.forEach((b, k) => {
      const c = metric(b.name);
      const orbitR = startR + k * stepR;
      const pivot = new THREE.Group();
      pivot.rotation.x = 0.24 - k * 0.16;
      pivot.rotation.z = 0.14 + (k % 2 ? -0.18 : 0.15);

      // Subtle hairline orbital trajectory ring
      const track = makeOrbitRing(THREE, orbitR, sys.color, 0.14);
      pivot.add(track);

      let obj;
      if (b.process) {
        obj = buildSatelliteMesh(THREE, 0xf2b950, { isRunner: true });
        g.userData.spinners.push({ obj, axis: 'y', speed: 0.7 });
      } else if (satellites || b.name === 'ucdfs-live') {
        const isRelay = b.name === 'ucdfs-live';
        obj = buildSatelliteMesh(THREE, sys.color, { isRelay });
        obj.rotation.z = 0.45;
        g.userData.spinners.push({ obj, axis: 'y', speed: 0.35 });

        if (isRelay) {
          // Animated glowing telemetry laser beam from satellite down to planet
          const beamGeo = new THREE.CylinderGeometry(0.025, 0.075, orbitR * 0.65, 10, 1, true);
          beamGeo.rotateZ(Math.PI / 2);
          const beamMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(0x38ffaa).multiplyScalar(2.0),
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.x = -orbitR * 0.34;
          obj.add(beam);
          g.userData.updaters.push(t => {
            beamMat.opacity = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 5.2));
          });
        }
      } else {
        const r = clamp(0.46 + Math.sqrt(c.memMiB) / 20, 0.48, 1.15);
        const tint = new THREE.Color(sys.color).lerp(new THREE.Color(0xdbe4ec), 0.55);
        const dark = tint.clone().multiplyScalar(0.32);
        const { mesh } = makePlanet(r, {
          biome: 5,
          colorA: tint,
          colorB: 0xeaf0f5,
          colorC: dark,
          accent: sys.color,
          cpu: c.cpu,
          seed: sysIndex * 4.1 + k * 2.7,
        });
        obj = mesh;
        g.userData.spinners.push({ obj, axis: 'y', speed: 0.22 });
      }

      obj.position.x = orbitR;
      pivot.add(obj);
      centre.add(pivot);
      g.userData.orbiters.push({ pivot, speed: 0.14 / (1 + k * 0.38), phase: k * 2.15 + 0.7 });
      registerBody(obj, b);
    });
  };

  const primaries = sys.bodies.filter(b => b.primary);
  const moons = sys.bodies.filter(b => !b.primary);

  /* ------------------------------------------------------------------------
     1. THE GATEWAY — Monumental Multi-Ring Orbital Jump Gate
     ------------------------------------------------------------------------ */
  if (sys.kind === 'gate') {
    const gate = new THREE.Group();
    const hullDark = new THREE.MeshStandardMaterial({ color: 0x1a2220, metalness: 0.88, roughness: 0.28 });
    const titanium = new THREE.MeshStandardMaterial({ color: 0x7e948c, metalness: 0.92, roughness: 0.22 });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x52f2a8).multiplyScalar(2.6) });
    const warmBeacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb452).multiplyScalar(2.4) });

    // Primary structural ring chassis + beveled outer rail
    const mainRing = new THREE.Mesh(new THREE.TorusGeometry(10.6, 0.68, 28, 144), hullDark);
    gate.add(mainRing);

    const outerRail = new THREE.Mesh(new THREE.TorusGeometry(11.45, 0.18, 16, 144), titanium);
    gate.add(outerRail);

    const innerConduit = new THREE.Mesh(new THREE.TorusGeometry(9.65, 0.14, 16, 144), glowMat);
    gate.add(innerConduit);

    // 36 machined armor hull segments around perimeter
    const segGeo = new THREE.BoxGeometry(1.15, 0.88, 1.55);
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const seg = new THREE.Mesh(segGeo, k % 3 === 0 ? titanium : hullDark);
      seg.position.set(Math.cos(a) * 10.75, Math.sin(a) * 10.75, 0);
      seg.rotation.z = a;
      gate.add(seg);
    }

    // 12 sculpted emitter pylons with HDR energy tips & convergence arcs
    const pylonGroup = new THREE.Group();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const pylon = new THREE.Group();
      pylon.position.set(Math.cos(a) * 10.2, Math.sin(a) * 10.2, 0);
      pylon.rotation.z = a;

      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 1.9), titanium);
      pylon.add(housing);

      const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.55), glowMat);
      emitter.position.set(-1.1, 0, 0);
      pylon.add(emitter);

      // Subtle aviation beacon on outer shoulder
      const nav = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), k % 2 === 0 ? warmBeacon : glowMat);
      nav.position.set(1.25, 0, 0.92);
      pylon.add(nav);

      // Delicate inward energy filament from emitter toward portal aperture
      const rayGeo = new THREE.CylinderGeometry(0.02, 0.055, 2.2, 8);
      rayGeo.rotateZ(Math.PI / 2);
      const rayMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x6effc8).multiplyScalar(2.2),
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(-2.2, 0, 0);
      pylon.add(ray);

      pylonGroup.add(pylon);
    }
    gate.add(pylonGroup);

    // Counter-rotating inner magnetic accelerator rings
    const accelA = new THREE.Mesh(new THREE.TorusGeometry(9.9, 0.11, 12, 96), titanium);
    accelA.position.z = 0.85;
    gate.add(accelA);
    const accelB = new THREE.Mesh(new THREE.TorusGeometry(9.9, 0.11, 12, 96), titanium);
    accelB.position.z = -0.85;
    gate.add(accelB);

    // Gravitational lensing / Event-horizon portal disc
    const portalMat = createPortalMaterial(THREE, sys.color);
    g.userData.mats.push(portalMat);
    const portal = new THREE.Mesh(new THREE.CircleGeometry(9.55, 96), portalMat);
    gate.add(portal);

    // Streaming HTTPS/TLS packet light-probes flying into the gateway!
    const probeN = 64;
    const probePos = new Float32Array(probeN * 3);
    const probeCol = new Float32Array(probeN * 3);
    const probeSize = new Float32Array(probeN);
    const probePhase = new Float32Array(probeN);
    const probeMeta = [];
    for (let i = 0; i < probeN; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.2 + Math.random() * 6.5;
      const z = (Math.random() - 0.5) * 44;
      probeMeta.push({ ang, rad, speed: 6 + Math.random() * 11, z });
      probePos.set([Math.cos(ang) * rad, Math.sin(ang) * rad, z], i * 3);
      const bright = i % 3 === 0 ? [1.2, 0.9, 0.45] : [0.45, 1.35, 0.95];
      probeCol.set(bright, i * 3);
      probeSize[i] = 2.4 + Math.random() * 2.2;
      probePhase[i] = Math.random();
    }
    const probeGeo = new THREE.BufferGeometry();
    probeGeo.setAttribute('position', new THREE.BufferAttribute(probePos, 3));
    probeGeo.setAttribute('aColor', new THREE.BufferAttribute(probeCol, 3));
    probeGeo.setAttribute('aSize', new THREE.BufferAttribute(probeSize, 1));
    probeGeo.setAttribute('aPhase', new THREE.BufferAttribute(probePhase, 1));
    const probeMat = createStarfieldMaterial(THREE);
    probeMat.uniforms.uDpr.value = Math.min(devicePixelRatio, 2);
    g.userData.mats.push(probeMat);
    const probes = new THREE.Points(probeGeo, probeMat);
    gate.add(probes);

    g.userData.updaters.push((t, dt) => {
      accelA.rotation.z += dt * 0.32;
      accelB.rotation.z -= dt * 0.26;
      portalMat.uniforms.uPulse.value = 0.5 + 0.5 * Math.sin(t * 1.9);
      for (let i = 0; i < probeN; i++) {
        const pm = probeMeta[i];
        pm.z -= pm.speed * dt;
        if (pm.z < -22) pm.z = 22;
        // Funnel inward slightly as packets cross the event horizon
        const funnel = 0.42 + 0.58 * Math.min(Math.abs(pm.z) / 14, 1);
        const twist = pm.ang + pm.z * 0.04;
        probePos[i * 3] = Math.cos(twist) * pm.rad * funnel;
        probePos[i * 3 + 1] = Math.sin(twist) * pm.rad * funnel;
        probePos[i * 3 + 2] = pm.z;
      }
      probeGeo.attributes.position.needsUpdate = true;
    });

    gate.userData.r = 10.8;
    gate.rotation.set(0.08, 0.28, 0);
    mainRing.userData.r = 11.4;
    g.add(gate);
    g.userData.spinners.push({ obj: gate, axis: 'z', speed: 0.045 });
    g.userData.gate = gate;
    registerBody(mainRing, primaries[0]);

  /* ------------------------------------------------------------------------
     2. UCDFS — Emerald Terrestrial Planet + Cloud Deck + Telemetry Relay
     ------------------------------------------------------------------------ */
  } else if (sys.id === 'ucdfs') {
    const b = primaries[0];
    const c = metric(b.name);
    const r = 5.4;
    const { mesh: planet } = makePlanet(r, {
      biome: 0,
      colorA: 0x165e41,
      colorB: 0x45c47f,
      colorC: 0x072638,
      accent: 0x38e296,
      cpu: c.cpu,
      seed: 1.8,
    });
    addClouds(planet, r, { color: 0xe6f6f0, density: 0.50, seed: 3.1 });
    addAtmosphere(planet, r, { color: 0x2de08e, sunset: 0xff9b48, strength: 1.05 });
    g.add(planet);
    g.userData.spinners.push({ obj: planet, axis: 'y', speed: 0.055 });
    registerBody(planet, b);
    addMoons(g, moons, r * 1.72, 2.3);

  /* ------------------------------------------------------------------------
     3. OVERLEAF — Golden Gas Giant + Analytical-Shadowed Rings + Ice Belt
     ------------------------------------------------------------------------ */
  } else if (sys.kind === 'ringed') {
    const b = primaries[0];
    const c = metric(b.name);
    const r = 5.2;
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.x = 0.24;
    tiltGroup.rotation.z = -0.32;

    // Ring plane normal in world space (approximated from tilt for planet shadow)
    const ringNormal = new THREE.Vector3(0, 1, 0).applyEuler(tiltGroup.rotation).normalize();

    const { mesh: planet } = makePlanet(r, {
      biome: 1,
      colorA: 0xd99238,
      colorB: 0xf4d292,
      colorC: 0x6e3a18,
      accent: 0xf0aa42,
      cpu: c.cpu,
      seed: 4.3,
      ringShadow: true,
      ringInner: 1.38,
      ringOuter: 2.52,
      ringNormal,
    });
    addAtmosphere(planet, r, { color: 0xf2b254, sunset: 0xff6e32, strength: 0.95 });
    tiltGroup.add(planet);
    g.userData.spinners.push({ obj: planet, axis: 'y', speed: 0.08 });
    registerBody(planet, b);

    // High-resolution planetary ring with analytical ray-sphere planet shadow
    const ringInner = r * 1.38;
    const ringOuter = r * 2.52;
    const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 192, 1);
    const ringMat = createRingMaterial(THREE, {
      color: 0xe8b264,
      inner: ringInner,
      outer: ringOuter,
      planetRadius: r,
    });
    ringMat.uniforms.uLightDir.value.copy(lightDir);
    g.userData.mats.push(ringMat);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    tiltGroup.add(ringMesh);

    // Instanced tumbling ice-rock belt (420 glistening chunks inside the ring plane!)
    const rockN = 420;
    const rockGeo = new THREE.IcosahedronGeometry(0.07, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xe8d5b8,
      metalness: 0.35,
      roughness: 0.62,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockN);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockN; i++) {
      const a = Math.random() * Math.PI * 2;
      // Avoid Cassini gap around t=0.58
      let t = Math.random();
      if (Math.abs(t - 0.58) < 0.045) t += 0.09;
      const rad = ringInner + t * (ringOuter - ringInner);
      dummy.position.set(Math.cos(a) * rad, (Math.random() - 0.5) * 0.22, Math.sin(a) * rad);
      dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const s = 0.45 + Math.pow(Math.random(), 2.2) * 1.7;
      dummy.scale.set(s * 1.2, s * 0.75, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    tiltGroup.add(rocks);
    g.userData.spinners.push({ obj: rocks, axis: 'y', speed: 0.035 });

    // Keep ring's uPlanetCenter synced with world position every frame so shadow is 100% exact!
    const tmpCenter = new THREE.Vector3();
    g.userData.updaters.push(() => {
      planet.getWorldPosition(tmpCenter);
      ringMat.uniforms.uPlanetCenter.value.copy(tmpCenter);
    });

    g.add(tiltGroup);
    addMoons(g, moons, ringOuter + 1.8, 2.3);

  /* ------------------------------------------------------------------------
     4. NEXTCLOUD — Cryo-Oceanic Sapphire World + Polar Aurorae
     ------------------------------------------------------------------------ */
  } else if (sys.id === 'nextcloud') {
    const b = primaries[0];
    const c = metric(b.name);
    const r = 5.3;
    const { mesh: planet } = makePlanet(r, {
      biome: 2,
      colorA: 0x165e9e,
      colorB: 0x8ad8ff,
      colorC: 0x061b36,
      accent: 0x45b4ff,
      cpu: c.cpu,
      seed: 6.4,
    });
    addClouds(planet, r, { color: 0xedf7ff, density: 0.56, seed: 8.1 });
    addAtmosphere(planet, r, { color: 0x3ea4ff, sunset: 0x62e8d4, strength: 1.15 });

    // Shimmering polar aurora curtains at North & South magnetic poles
    const auroraMat = createAuroraMaterial(THREE);
    g.userData.mats.push(auroraMat);
    [-1, 1].forEach(pole => {
      const cyl = new THREE.CylinderGeometry(r * 0.42, r * 0.52, r * 0.26, 64, 1, true);
      const aur = new THREE.Mesh(cyl, auroraMat);
      aur.position.y = pole * r * 0.90;
      if (pole < 0) aur.rotation.x = Math.PI;
      planet.add(aur);
    });

    g.add(planet);
    g.userData.spinners.push({ obj: planet, axis: 'y', speed: 0.05 });
    registerBody(planet, b);
    addMoons(g, moons, r * 1.9, 2.2);

  /* ------------------------------------------------------------------------
     5. AI — Gravitationally Locked Binary Worlds + Accretion Energy Bridge
     ------------------------------------------------------------------------ */
  } else if (sys.kind === 'binary') {
    const pair = new THREE.Group();
    const pObjs = [];

    primaries.forEach((b, k) => {
      const c = metric(b.name);
      const r = k === 0 ? 3.85 : 3.15;
      const isA = k === 0;
      const { mesh: p } = makePlanet(r, {
        biome: 4,
        colorA: isA ? 0x5632b8 : 0x1e6ca8,
        colorB: isA ? 0xc28cff : 0x5ef0ff,
        colorC: isA ? 0x14082c : 0x061628,
        accent: isA ? 0xa57cff : 0x4be8ff,
        cpu: c.cpu,
        seed: 11.2 + k * 4.5,
      });
      addAtmosphere(p, r, {
        color: isA ? 0x9b70ff : 0x45d8ff,
        sunset: isA ? 0xff6ad5 : 0x7b96ff,
        strength: 1.15,
      });
      p.position.x = isA ? -5.6 : 5.6;
      pair.add(p);
      pObjs.push(p);
      g.userData.spinners.push({ obj: p, axis: 'y', speed: 0.09 + k * 0.04 });
      registerBody(p, b);
    });

    // Curved 3D Roche-lobe plasma/data transfer stream spiraling between the binary pair!
    const streamN = 360;
    const streamPos = new Float32Array(streamN * 3);
    const streamCol = new Float32Array(streamN * 3);
    const streamSize = new Float32Array(streamN);
    const streamPhase = new Float32Array(streamN);
    const streamMeta = [];
    for (let i = 0; i < streamN; i++) {
      const u = Math.random();
      const spread = (Math.random() - 0.5) * 1.3;
      const phi = Math.random() * Math.PI * 2;
      streamMeta.push({ u, spread, phi, speed: 0.16 + Math.random() * 0.22 });
      const cMix = u;
      streamCol[i * 3] = 0.72 * (1 - cMix) + 0.30 * cMix;
      streamCol[i * 3 + 1] = 0.45 * (1 - cMix) + 0.96 * cMix;
      streamCol[i * 3 + 2] = 1.25;
      streamSize[i] = 1.6 + Math.random() * 2.4;
      streamPhase[i] = Math.random();
    }
    const streamGeo = new THREE.BufferGeometry();
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
    streamGeo.setAttribute('aColor', new THREE.BufferAttribute(streamCol, 3));
    streamGeo.setAttribute('aSize', new THREE.BufferAttribute(streamSize, 1));
    streamGeo.setAttribute('aPhase', new THREE.BufferAttribute(streamPhase, 1));
    const streamMat = createStarfieldMaterial(THREE);
    streamMat.uniforms.uDpr.value = Math.min(devicePixelRatio, 2);
    g.userData.mats.push(streamMat);
    const streamPts = new THREE.Points(streamGeo, streamMat);
    pair.add(streamPts);

    // Subtle orbital resonance ring around the binary barycenter
    pair.add(makeOrbitRing(THREE, 5.6, 0x9b7bf0, 0.16));

    g.userData.updaters.push((t, dt) => {
      for (let i = 0; i < streamN; i++) {
        const m = streamMeta[i];
        m.u = (m.u + m.speed * dt) % 1;
        const x = -5.6 + m.u * 11.2;
        const arc = Math.sin(m.u * Math.PI);
        const helix = m.phi + m.u * 9.0 - t * 2.2;
        const rad = (0.18 + arc * 0.95) * (0.55 + Math.abs(m.spread) * 0.65);
        streamPos[i * 3] = x;
        streamPos[i * 3 + 1] = Math.sin(helix) * rad + arc * 1.15;
        streamPos[i * 3 + 2] = Math.cos(helix) * rad + Math.sin(m.u * Math.PI * 2) * 0.9;
      }
      streamGeo.attributes.position.needsUpdate = true;
    });

    // Orbit Odysseus's 3 companion services around Odysseus
    addMoons(pObjs[1], moons, 4.9, 1.85, { satellites: true });

    pair.rotation.z = 0.14;
    g.add(pair);
    g.userData.orbiters.push({ pivot: pair, speed: 0.042, phase: 0.3 });

  /* ------------------------------------------------------------------------
     6. GYM — Volcanic Obsidian Forge World + Incandescent Magma + Embers
     ------------------------------------------------------------------------ */
  } else if (sys.id === 'gym') {
    const b = primaries[0];
    const c = metric(b.name);
    const r = 5.3;
    const { mesh: planet } = makePlanet(r, {
      biome: 3,
      colorA: 0x3b1814,
      colorB: 0xff5a26,
      colorC: 0x100808,
      accent: 0xff6230,
      cpu: c.cpu,
      seed: 9.2,
    });
    addAtmosphere(planet, r, { color: 0xe84d2c, sunset: 0xffa638, strength: 1.1 });
    g.add(planet);
    g.userData.spinners.push({ obj: planet, axis: 'y', speed: 0.055 });
    registerBody(planet, b);

    // Orbiting volcanic glowing embers & ash ring
    const emberN = 240;
    const emberPos = new Float32Array(emberN * 3);
    const emberCol = new Float32Array(emberN * 3);
    const emberSize = new Float32Array(emberN);
    const emberPhase = new Float32Array(emberN);
    for (let i = 0; i < emberN; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = r * (1.22 + Math.random() * 0.65);
      emberPos[i * 3] = Math.cos(a) * rad;
      emberPos[i * 3 + 1] = (Math.random() - 0.5) * r * 1.1;
      emberPos[i * 3 + 2] = Math.sin(a) * rad;
      emberCol[i * 3] = 1.4;
      emberCol[i * 3 + 1] = 0.42 + Math.random() * 0.45;
      emberCol[i * 3 + 2] = 0.12;
      emberSize[i] = 1.4 + Math.random() * 2.2;
      emberPhase[i] = Math.random();
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    emberGeo.setAttribute('aColor', new THREE.BufferAttribute(emberCol, 3));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1));
    emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(emberPhase, 1));
    const emberMat = createStarfieldMaterial(THREE);
    emberMat.uniforms.uDpr.value = Math.min(devicePixelRatio, 2);
    g.userData.mats.push(emberMat);
    const embers = new THREE.Points(emberGeo, emberMat);
    g.add(embers);
    g.userData.spinners.push({ obj: embers, axis: 'y', speed: 0.085 });

    addMoons(g, moons, r * 1.85, 2.5);

  /* ------------------------------------------------------------------------
     7. CONTROL — Colossal AAA Orbital Command Citadel
     ------------------------------------------------------------------------ */
  } else if (sys.kind === 'station') {
    const st = new THREE.Group();
    const titanium = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, metalness: 0.90, roughness: 0.24 });
    const armorDark = new THREE.MeshStandardMaterial({ color: 0x222930, metalness: 0.82, roughness: 0.34 });
    const goldFoil = new THREE.MeshStandardMaterial({ color: 0xdca442, metalness: 0.92, roughness: 0.22 });
    const solarPanel = new THREE.MeshStandardMaterial({
      color: 0x163a66,
      emissive: 0x0b203c,
      emissiveIntensity: 0.4,
      metalness: 0.85,
      roughness: 0.16,
    });
    const reactorGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4ef5b8).multiplyScalar(2.6) });
    const winWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdfa6).multiplyScalar(1.8) });
    const winCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x88e4ff).multiplyScalar(1.9) });
    const strobeRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4238).multiplyScalar(3.2) });
    const strobeCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4cf2ff).multiplyScalar(2.8) });

    // Dual-tiered sculpted habitat torus ring
    const habRing = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.56, 28, 128), titanium);
    st.add(habRing);
    const outerKeel = new THREE.Mesh(new THREE.TorusGeometry(6.85, 0.16, 16, 128), armorDark);
    st.add(outerKeel);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 14, 96), armorDark);
    st.add(innerRing);

    // 24 structural hull ribs + glowing HDR habitat window strips!
    const ribGeo = new THREE.BoxGeometry(0.95, 0.24, 1.32);
    const winGeo = new THREE.BoxGeometry(0.18, 0.44, 0.12);
    const strobes = [];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, k % 4 === 0 ? goldFoil : armorDark);
      rib.position.set(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0);
      rib.rotation.z = a;
      st.add(rib);

      // Glowing deck window strips on front & back faces of habitat ring
      for (let side of [-1, 1]) {
        const w = new THREE.Mesh(winGeo, k % 3 === 0 ? winCool : winWarm);
        w.position.set(Math.cos(a + 0.08) * 6.2, Math.sin(a + 0.08) * 6.2, side * 0.57);
        w.rotation.z = a + 0.08;
        st.add(w);
      }

      // Navigation strobes every 4th rib
      if (k % 4 === 0) {
        const sMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), k % 8 === 0 ? strobeRed : strobeCyan);
        sMesh.position.set(Math.cos(a) * 7.05, Math.sin(a) * 7.05, 0.35);
        sMesh.userData.phase = k;
        st.add(sMesh);
        strobes.push(sMesh);
      }
    }

    // 6 heavy radial docking spokes connecting hub to habitat ring
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 12.2, 0.36), titanium);
      spoke.rotation.z = a;
      st.add(spoke);
    }

    // Central vertical Command Spire & Fusion Reactor Core
    const spire = new THREE.Group();
    const coreCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 4.4, 24), armorDark);
    coreCyl.rotation.x = Math.PI / 2;
    spire.add(coreCyl);

    const bridgeDome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), titanium);
    bridgeDome.rotation.x = Math.PI / 2;
    bridgeDome.position.z = 2.15;
    spire.add(bridgeDome);

    // Blazing HDR Fusion Reactor Core rings
    const reactorRingA = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.13, 14, 64), reactorGlow);
    reactorRingA.position.z = 0.8;
    spire.add(reactorRingA);
    const reactorRingB = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.13, 14, 64), reactorGlow);
    reactorRingB.position.z = -0.8;
    spire.add(reactorRingB);

    // Deep-space antenna mast extending aft & fore
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 9.2, 12), titanium);
    mast.rotation.x = Math.PI / 2;
    spire.add(mast);

    // 4 Radial Solar / Thermal Radiator Fin Arrays mounted on the aft spine
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const vane = new THREE.Group();
      vane.position.z = -2.6;
      vane.rotation.z = a;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, 1.45), goldFoil);
      frame.position.y = 2.6;
      vane.add(frame);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.3, 1.25), solarPanel);
      cell.position.y = 2.6;
      vane.add(cell);
      spire.add(vane);
    }

    // Translucent rotating holographic tactical rings floating above bridge
    const holoMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x52f2c8).multiplyScalar(1.5),
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.03, 8, 96), holoMat);
    holoRing.position.z = 3.2;
    spire.add(holoRing);

    st.add(spire);
    st.rotation.x = -0.58;
    st.rotation.y = 0.22;
    st.userData.r = 7.2;
    coreCyl.userData.r = 2.6;
    g.add(st);

    g.userData.spinners.push({ obj: st, axis: 'z', speed: 0.09 });
    g.userData.updaters.push((t, dt) => {
      holoRing.rotation.z -= dt * 0.45;
      holoMat.opacity = 0.28 + 0.16 * Math.sin(t * 2.5);
      strobes.forEach(s => {
        s.visible = Math.sin(t * 3.2 + s.userData.phase) > 0.15;
      });
    });

    registerBody(coreCyl, primaries[0]);
    addMoons(g, moons, 8.6, 1.35, { satellites: true });
  }

  g.userData.homeX = sys.kind === 'gate' ? -3.4 : -4.2;
  return g;
}
