// Isolated 8-Scene GLB + Polyhaven HDRI + Zero-Clipping Dual-FBO Portal World.
// Each act lives in its own separate THREE.Scene loaded from real Blender-built
// .glb assets with scanned Polyhaven PBR textures & HDRI lighting — making mesh
// clipping across scenes mathematically impossible.

import { DioramaScreens } from './screens.js?v=20261207a';
import { PortalPostFX, createPortalSurfaceMaterial } from './postfx.js?v=20261207a';

const MODEL_BASE = new URL('../../models/', import.meta.url).href;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export const CHAPTERS = [
  {
    id: 'gateway', act: '01', name: 'The Gateway', color: '#39c97e', accentHex: 0x39c97e,
    lightHud: true,
    caption: 'Every *.shane-whelan.ie request enters through nginx + Let\'s Encrypt on the laptop.',
    containers: ['nginx-proxy-manager'],
  },
  {
    id: 'live', act: '02', name: 'UCDFS Live', color: '#2b9e5a', accentHex: 0x2b9e5a,
    lightHud: true,
    caption: 'E135 on Silverstone tarmac: Teensy -> WebUSB -> home-server relay -> live 293 V dash.',
    containers: ['ucdfs-live'],
  },
  {
    id: 'platform', act: '03', name: 'Team Platform', color: '#3b82f6', accentHex: 0x3b82f6,
    lightHud: false,
    caption: 'Inside the pit-lane bay: laptop running ucdfs.shane-whelan.ie (prod + staging).',
    containers: ['ucdfs-prod', 'ucdfs-stage'],
  },
  {
    id: 'overleaf', act: '04', name: 'Overleaf', color: '#eca644', accentHex: 0xeca644,
    lightHud: false,
    caption: 'Pit bay sweeps into a walnut study — self-hosted Overleaf compiling LaTeX with full TeX Live.',
    containers: ['sharelatex', 'mongo', 'redis'],
  },
  {
    id: 'nextcloud', act: '05', name: 'Nextcloud', color: '#38a3f5', accentHex: 0x38a3f5,
    lightHud: true,
    caption: 'Through the study window into the clouds: self-hosted files, calendar and contacts.',
    containers: ['nextcloud', 'nextcloud-db'],
  },
  {
    id: 'ai', act: '06', name: 'AI Workspaces', color: '#9b7bf0', accentHex: 0x9b7bf0,
    lightHud: false,
    caption: 'Open WebUI & Odysseus conversing with vector memory, private metasearch and push alerts.',
    containers: ['open-webui', 'odysseus-odysseus-1', 'odysseus-chromadb-1', 'odysseus-searxng-1', 'odysseus-ntfy-1'],
  },
  {
    id: 'gym', act: '07', name: 'Gym Engine', color: '#eb5e42', accentHex: 0xeb5e42,
    lightHud: false,
    caption: 'Competition rack & Olympic barbell: SvelteKit session logger, AI planner and OSRM routing.',
    containers: ['gym', 'gym-planner', 'gym-osrm'],
  },
  {
    id: 'control', act: '08', name: 'Control Deck', color: '#4ad688', accentHex: 0x4ad688,
    lightHud: true,
    caption: 'Back out of the screen: Serverdeck, physical Pi-hole DNS sinkhole PCB, and GH Actions.',
    containers: ['serverdeck', 'serverdeck-docker-gateway', 'pihole', 'portainer', 'homepage', 'actions-runner'],
  },
];

export class DioramaWorld {
  constructor(THREE, renderer, data) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.data = data;
    this.screens = new DioramaScreens(THREE, data);
    this.postfx = new PortalPostFX(THREE, renderer);
    this.acts = [];
    this.envMaps = [];
    this.ready = false;
  }

  async load(onProgress) {
    const T = this.THREE;
    const [{ GLTFLoader }, { RGBELoader }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/RGBELoader.js'),
    ]);

    const gltfLoader = new GLTFLoader();
    const rgbeLoader = new RGBELoader();
    const pmrem = new T.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const files = [
      'env_studio.hdr',
      'env_sky.hdr',
      'desk_laptop.glb',
      'formula_track.glb',
      'pit_garage.glb',
      'walnut_study.glb',
      'sky_nextcloud.glb',
      'ai_studio.glb',
      'gym_rack.glb',
    ];
    let doneCount = 0;
    const bump = () => { doneCount++; onProgress?.(doneCount / files.length); };

    const loadHdr = async name => {
      const tex = await rgbeLoader.loadAsync(MODEL_BASE + name);
      tex.mapping = T.EquirectangularReflectionMapping;
      const env = pmrem.fromEquirectangular(tex).texture;
      this.envMaps.push(tex, env);
      bump();
      return { raw: tex, env };
    };

    const loadGlb = async name => {
      const gltf = await gltfLoader.loadAsync(MODEL_BASE + name);
      bump();
      return gltf.scene;
    };

    const [
      hdrStudio,
      hdrSky,
      glbDesk,
      glbTrack,
      glbGarage,
      glbStudy,
      glbSky,
      glbAi,
      glbGym,
    ] = await Promise.all([
      loadHdr('env_studio.hdr'),
      loadHdr('env_sky.hdr'),
      loadGlb('desk_laptop.glb'),
      loadGlb('formula_track.glb'),
      loadGlb('pit_garage.glb'),
      loadGlb('walnut_study.glb'),
      loadGlb('sky_nextcloud.glb'),
      loadGlb('ai_studio.glb'),
      loadGlb('gym_rack.glb'),
    ]);

    pmrem.dispose();

    // Assemble 8 completely isolated THREE.Scene worlds!
    this.acts = [
      this.buildAct0Gateway(glbDesk.clone(true), hdrStudio.env),
      this.buildAct1Track(glbTrack, hdrSky),
      this.buildAct2Garage(glbGarage, hdrStudio.env),
      this.buildAct3Study(glbStudy, hdrStudio.env),
      this.buildAct4Sky(glbSky, hdrSky),
      this.buildAct5Ai(glbAi, hdrStudio.env),
      this.buildAct6Gym(glbGym, hdrStudio.env),
      this.buildAct7Control(glbDesk, hdrStudio.env),
    ];

    this.ready = true;
  }

  makeBaseScene(envTex, bgHex, { sunPos = [5, 9, 6], sunInt = 2.4, sunCol = 0xfff4e0, fogNear = 12, fogFar = 38 } = {}) {
    const T = this.THREE;
    const scene = new T.Scene();
    if (bgHex !== null) {
      scene.background = new T.Color(bgHex);
      scene.fog = new T.Fog(bgHex, fogNear, fogFar);
    }
    scene.environment = envTex;
    scene.environmentIntensity = 0.85;

    const sun = new T.DirectionalLight(sunCol, sunInt);
    sun.position.set(...sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 28;
    const s = 4.5;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.018;
    scene.add(sun);

    const cam = new T.PerspectiveCamera(40, 16 / 9, 0.08, 90);
    return { scene, cam, sun };
  }

  prepRoot(root, portalScreenKey = null, portalMode = 0) {
    let portalMat = null;
    root.traverse(o => {
      if (o.isMesh) {
        if (o.name === 'PORTAL_SCREEN' && portalScreenKey) {
          portalMat = createPortalSurfaceMaterial(this.THREE, this.screens.get(portalScreenKey));
          portalMat.uniforms.uMode.value = portalMode;
          o.material = portalMat;
          o.castShadow = false;
          o.receiveShadow = false;
        } else if (o.name === 'OVERLEAF_SCREEN') {
          o.material = new this.THREE.MeshBasicMaterial({ map: this.screens.get('overleaf') });
          o.castShadow = false;
          o.receiveShadow = false;
        } else {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
    });
    return portalMat;
  }

  /* --- ACT 01: VivoBook Desk -> Screen Portal into Silverstone --- */
  buildAct0Gateway(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0xe7e1d3, { sunPos: [3.5, 6.5, 4.5], sunInt: 2.2 });
    const portalMat = this.prepRoot(root, 'gateway', 0);
    const ctrl = root.getObjectByName('CONTROL_RIG');
    if (ctrl) ctrl.visible = false;
    const lid = root.getObjectByName('LAPTOP_LID');
    scene.add(root);

    return {
      scene, cam, portalMat, transMode: 0, // Portal dive!
      update(u, t, mouse, introOpen) {
        // Lid hinges smoothly open on initial launch; stays open -0.14 rad across loop!
        if (lid) lid.rotation.x = lerp(1.52, -0.14, smoothstep(0, 1, introOpen));

        // Open portal shutters on VivoBook screen across u = 0.42 -> 0.88!
        const pOpen = smoothstep(0.42, 0.88, u);
        portalMat.uniforms.uOpen.value = pOpen;

        // Collision-free camera rail: starts at (0, 1.25, 1.05), stops cleanly at z = +0.24 (0.49m clear of glass at z = -0.25!)
        const dive = smoothstep(0.48, 1.0, u);
        const px = Math.sin(u * Math.PI) * 0.14 * (1 - dive) + mouse.x * 0.06 * (1 - dive);
        const py = lerp(1.25, 1.095, dive) - mouse.y * 0.04 * (1 - dive);
        const pz = lerp(1.05, 0.24, dive);
        cam.position.set(px, py, pz);
        cam.lookAt(0.001, lerp(1.02, 1.095, dive), -0.25);
        return { focalDist: pz + 0.25, dof: 0.55 * (1 - dive) };
      },
    };
  }

  /* --- ACT 02: Silverstone Tarmac & Subsurf #135 E135 -> Steering Dash Portal --- */
  buildAct1Track(root, hdrSky) {
    const { scene, cam, sun } = this.makeBaseScene(hdrSky.env, 0x8dc6f5, {
      sunPos: [-6, 11, -4], sunInt: 3.0, fogNear: 18, fogFar: 52,
    });
    scene.background = hdrSky.raw;
    scene.backgroundIntensity = 0.92;
    sun.shadow.camera.left = -7; sun.shadow.camera.right = 7;
    sun.shadow.camera.top = 7; sun.shadow.camera.bottom = -7;

    const portalMat = this.prepRoot(root, 'dash', 0);
    const car = root.getObjectByName('CAR_RIG');
    const wheels = ['WHEEL_FL', 'WHEEL_FR', 'WHEEL_RL', 'WHEEL_RR']
      .map(n => root.getObjectByName(n)).filter(Boolean);
    scene.add(root);

    return {
      scene, cam, portalMat, transMode: 0, // Steering-wheel dash portal!
      update(u, t, mouse) {
        // Spin machined 5-spoke slick wheels & subtle track vibration
        wheels.forEach(w => { w.rotation.x -= 0.35; });
        const racing = 1 - smoothstep(0.55, 0.92, u);
        if (car) {
          car.position.x = Math.sin(t * 2.4) * 0.06 * racing;
        }

        // Open pit-garage portal inside steering-wheel dash at u = 0.68 -> 0.96!
        portalMat.uniforms.uOpen.value = smoothstep(0.68, 0.96, u);

        // Collision-free exterior motorsport arc -> onboard cockpit POV!
        // Car drives toward -Z! Nose tip at z=-1.48, wheels at x=±0.80, helmet at z=+0.22, dash at (0, 0.62, -0.222).
        // Arc sweeps wide left (x = -2.1 -> -1.65 -> 0) and drops into cockpit at z = +0.01 (in front of helmet at z=+0.22, 0.23m clear of dash at z=-0.222!)
        let cx, cy, cz, lx, ly, lz;
        if (u < 0.48) {
          const k = smoothstep(0.0, 0.48, u);
          const ang = lerp(-2.35, -1.35, k);
          cx = Math.sin(ang) * 2.45 + mouse.x * 0.08;
          cz = Math.cos(ang) * 2.45 - 0.15;
          cy = lerp(0.92, 1.18, k) - mouse.y * 0.05;
          lx = 0; ly = 0.54; lz = -0.15;
        } else {
          // Locks dead-center on the steering-wheel screen by u = 0.78 before portal opens!
          const k = smoothstep(0.48, 0.78, u);
          const zoom = smoothstep(0.76, 1.0, u);
          cx = lerp(-2.38, 0.0, k);
          cy = lerp(1.18, 0.625, k);
          cz = lerp(0.38, lerp(0.04, -0.01, zoom), k); // Strictly clear of helmet (+0.22) & dash (-0.222)!
          lx = 0;
          ly = lerp(0.54, 0.62, k);
          lz = lerp(-0.15, -0.222, k);
        }
        cam.position.set(cx, cy, cz);
        cam.lookAt(lx, ly, lz);
        const dist = cam.position.distanceTo(new cam.position.constructor(lx, ly, lz));
        return { focalDist: dist, dof: 0.65 * (1 - smoothstep(0.6, 1.0, u)) };
      },
    };
  }

  /* --- ACT 03: Silverstone Pit-Lane Garage -> 3D Architectural Wave into Study --- */
  buildAct2Garage(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0x1b2128, {
      sunPos: [2.5, 5.5, 3.5], sunInt: 1.9, sunCol: 0xEEF4FF,
    });
    const portalMat = this.prepRoot(root, 'platform', 0);
    portalMat.uniforms.uOpen.value = 0;

    // Warm overhead pit-bay point lights
    const pl1 = new this.THREE.PointLight(0xfff6e8, 2.2, 7.5);
    pl1.position.set(-1.2, 2.7, 0.2);
    const pl2 = new this.THREE.PointLight(0xfff6e8, 2.2, 7.5);
    pl2.position.set(1.2, 2.7, 0.2);
    scene.add(pl1, pl2, root);

    return {
      scene, cam, portalMat, transMode: 1, // 3D Depth-Aware Architectural Wave into Walnut Study!
      update(u, t, mouse) {
        // Starts framed on pit laptop (matching steering dash handoff!), pulls smoothly back to reveal tool chest, tyres & shelves!
        const pull = smoothstep(0.0, 0.42, u);
        const align = smoothstep(0.72, 1.0, u);
        const cx = lerp(0.0, lerp(-0.22, 0.16, align), pull) + mouse.x * 0.08;
        const cy = lerp(1.13, 1.38, pull) - mouse.y * 0.04;
        const cz = lerp(0.32, 1.88, pull);
        cam.position.set(cx, cy, cz);
        cam.lookAt(0.0, lerp(1.12, 1.06, pull), -0.32);
        return { focalDist: cz + 0.32, dof: 0.6 };
      },
    };
  }

  /* --- ACT 04: Grand Walnut Study (Overleaf) -> Open Mullioned Window Portal to Sky --- */
  buildAct3Study(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0x1d140e, {
      sunPos: [1.5, 5.0, -4.5], sunInt: 2.2, sunCol: 0xffe6c2,
    });
    // Window PORTAL_SCREEN shows live 3D Nextcloud Sky right through the window mullions!
    const portalMat = this.prepRoot(root, 'windowGlass', 1);
    const winL = root.getObjectByName('WIN_LEFT');
    const winR = root.getObjectByName('WIN_RIGHT');

    // Warm golden desk lamp pool light + interior fill
    const lampLight = new this.THREE.PointLight(0xffb45c, 2.6, 4.5);
    lampLight.position.set(-0.62, 1.28, 0.12);
    const roomFill = new this.THREE.PointLight(0xffdfba, 1.5, 7.0);
    roomFill.position.set(0.5, 2.3, 1.4);
    scene.add(lampLight, roomFill, root);

    return {
      scene, cam, portalMat, transMode: 0, // Window portal flight!
      update(u, t, mouse) {
        // Window always shows live 3D Sky outside (uOpen = 1.0)!
        portalMat.uniforms.uOpen.value = 1.0;

        // Swing wooden casement doors wide open as we rise toward the window (u = 0.52 -> 0.88)!
        const wOpen = smoothstep(0.50, 0.86, u);
        if (winL) winL.rotation.y = -wOpen * 1.65;
        if (winR) winR.rotation.y = wOpen * 1.65;

        // Collision-free 2-stage camera path:
        // 0..0.55: Framed on Overleaf monitor + walnut desk + bookshelves (z = 1.72 -> 1.42, y = 1.36)
        // 0.55..1.0: Elevates to y = 1.80 (clearing monitor top y = 1.38 by 42cm!) and glides to z = -0.62 (1.46m clear of window at z = -2.08!)
        const fly = smoothstep(0.54, 1.0, u);
        const cx = lerp(0.16, 0.0, fly) + mouse.x * 0.07 * (1 - fly);
        const cy = lerp(1.36, 1.80, smoothstep(0.48, 0.78, u)) - mouse.y * 0.04 * (1 - fly);
        const cz = lerp(1.68, -0.58, fly);
        const ly = lerp(1.18, 1.80, fly);
        const lz = lerp(-0.35, -2.08, fly);

        cam.position.set(cx, cy, cz);
        cam.lookAt(0, ly, lz);
        return { focalDist: lerp(1.9, 1.5, fly), dof: 0.55 * (1 - fly) };
      },
    };
  }

  /* --- ACT 05: High-Altitude Cumulus Clouds & Nextcloud Vault --- */
  buildAct4Sky(root, hdrSky) {
    const { scene, cam } = this.makeBaseScene(hdrSky.env, 0x6cb6f5, {
      sunPos: [6, 10, 5], sunInt: 2.8, fogNear: 14, fogFar: 42,
    });
    scene.background = hdrSky.raw;
    this.prepRoot(root, null);
    const vault = root.getObjectByName('NEXTCLOUD_VAULT');
    const cards = root.getObjectByName('CLOUD_CARDS');
    scene.add(root);

    return {
      scene, cam, portalMat: null, transMode: 1, // Spatial wave into AI Studio!
      update(u, t, mouse) {
        if (vault) vault.position.y = 0.25 + Math.sin(t * 1.4) * 0.06;
        if (cards) cards.rotation.y = t * 0.45;

        const cx = Math.sin(u * 2.2) * 0.28 + mouse.x * 0.12;
        const cy = lerp(0.45, 0.28, u) - mouse.y * 0.08;
        const cz = lerp(4.35, 3.75, u);
        cam.position.set(cx, cy, cz);
        cam.lookAt(0, 0.12, 0);
        return { focalDist: cz, dof: 0.45 };
      },
    };
  }

  /* --- ACT 06: Satin/Clearcoat AI Dialogue Capsules & Titanium Typing Spheres --- */
  buildAct5Ai(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0x131126, {
      sunPos: [4, 7, 6], sunInt: 2.2, sunCol: 0xe6e0ff,
    });
    this.prepRoot(root, null);
    const bL = root.getObjectByName('BUBBLE_LEFT');
    const bR = root.getObjectByName('BUBBLE_RIGHT');
    const orb = root.getObjectByName('AI_ORBITERS');
    const dots = [0, 1, 2].map(i => root.getObjectByName(`DOT_${i}`)).filter(Boolean);
    scene.add(root);

    return {
      scene, cam, portalMat: null, transMode: 1, // Spatial wave into Olympic Barbell & Rack!
      update(u, t, mouse) {
        if (bL) bL.position.y = 0.28 + Math.sin(t * 1.8) * 0.06;
        if (bR) bR.position.y = 0.22 + Math.cos(t * 1.8 + 0.8) * 0.06;
        if (orb) { orb.rotation.y = t * 1.3; orb.rotation.x = Math.sin(t * 0.9) * 0.4; }

        // Typing dots bounce rhythmically, then spread wide at end of act to align with Olympic barbell plates!
        const spread = smoothstep(0.72, 1.0, u);
        const baseX = [-0.34, 0, 0.34];
        const targetX = [-1.15, 0, 1.15];
        dots.forEach((d, i) => {
          const wave = Math.sin(t * 4.8 - i * 0.9) * 0.07 * (1 - spread);
          d.position.x = lerp(baseX[i], targetX[i], spread);
          d.position.y = -0.32 + wave + spread * 0.25;
        });

        const cx = lerp(-0.18, 0.18, u) + mouse.x * 0.12;
        const cy = 0.14 - mouse.y * 0.07;
        const cz = lerp(4.15, 3.75, u);
        cam.position.set(cx, cy, cz);
        cam.lookAt(0, 0.0, 0);
        return { focalDist: cz, dof: 0.45 };
      },
    };
  }

  /* --- ACT 07: Competition Power Rack, Leather Bench, Barbell & Phone Portal --- */
  buildAct6Gym(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0x191518, {
      sunPos: [3.5, 6.5, 4.5], sunInt: 2.5, sunCol: 0xfff0e4,
    });
    const portalMat = this.prepRoot(root, 'gymPhone', 1);
    const barbell = root.getObjectByName('BARBELL_RIG');
    scene.add(root);

    return {
      scene, cam, portalMat, transMode: 0, // Rack phone portal back to Control VivoBook!
      update(u, t, mouse) {
        // Smooth, powerful bench-press reps on the competition barbell!
        if (barbell) {
          const rep = 0.5 - 0.5 * Math.cos(t * 2.8);
          barbell.position.y = 0.64 + rep * 0.44;
        }

        // Open portal to Control VivoBook on smartphone screen across u = 0.68 -> 0.96!
        portalMat.uniforms.uOpen.value = smoothstep(0.68, 0.96, u);

        // Collision-free camera path:
        // Phone PORTAL_SCREEN is at (0.723, 1.18, +0.571) rotated +0.24 rad toward right-front.
        // Camera stays strictly at z >= +1.05 (well in front of rack uprights at z=+0.52 & barbell at z=+0.36!)
        const zoomPhone = smoothstep(0.58, 1.0, u);
        const heroX = lerp(-0.82, 0.25, smoothstep(0.0, 0.58, u));
        const cx = lerp(heroX, 0.83, zoomPhone) + mouse.x * 0.07 * (1 - zoomPhone);
        const cy = lerp(1.34, 1.18, zoomPhone) - mouse.y * 0.04 * (1 - zoomPhone);
        const cz = lerp(2.95, 1.02, zoomPhone);

        const lx = lerp(0.05, 0.723, zoomPhone);
        const ly = lerp(0.96, 1.18, zoomPhone);
        const lz = lerp(0.15, 0.571, zoomPhone);

        cam.position.set(cx, cy, cz);
        cam.lookAt(lx, ly, lz);
        const dist = cam.position.distanceTo(new cam.position.constructor(lx, ly, lz));
        return { focalDist: dist, dof: 0.6 * (1 - zoomPhone) };
      },
    };
  }

  /* --- ACT 08: Control Desk (Serverdeck + Scanned Pi-hole PCB + Loop to Act 01) --- */
  buildAct7Control(root, env) {
    const { scene, cam } = this.makeBaseScene(env, 0xe7e1d3, { sunPos: [3.5, 6.5, 4.5], sunInt: 2.2 });
    const portalMat = this.prepRoot(root, 'serverdeck', 0);
    const ctrl = root.getObjectByName('CONTROL_RIG');
    if (ctrl) ctrl.visible = true;
    const lid = root.getObjectByName('LAPTOP_LID');
    if (lid) lid.rotation.x = -0.14;
    scene.add(root);

    return {
      scene, cam, portalMat, transMode: 1, // Smooth wave/match back to clean Act 1 desk!
      update(u, t, mouse) {
        portalMat.uniforms.uOpen.value = 0;
        // Pull smoothly back out of laptop screen (z = 0.36 -> 1.48 wide desk showing Pi-hole PCB & Server Blades -> 1.05 Act 1 loop pose!)
        const pullOut = smoothstep(0.0, 0.36, u);
        const settleLoop = smoothstep(0.76, 1.0, u);

        const wideZ = lerp(1.48, 1.05, settleLoop);
        const wideY = lerp(1.42, 1.25, settleLoop);

        const cx = mouse.x * 0.06;
        const cy = lerp(1.095, wideY, pullOut) - mouse.y * 0.04;
        const cz = lerp(0.36, wideZ, pullOut);

        cam.position.set(cx, cy, cz);
        cam.lookAt(0.0, lerp(1.095, lerp(0.96, 1.02, settleLoop), pullOut), -0.22);
        return { focalDist: cz + 0.22, dof: 0.5 };
      },
    };
  }

  /* ---------- Master Per-Frame Render ---------- */

  setSize(w, h, dpr) {
    this.acts.forEach(a => {
      a.cam.aspect = w / h;
      a.cam.fov = w < h ? 52 : 40;
      a.cam.updateProjectionMatrix();
    });
    this.postfx.setSize(w, h, dpr);
  }

  render(rawProgress, time, dt, mouse, introOpen = 1) {
    if (!this.ready) return;
    const p = ((rawProgress % 8) + 8) % 8;
    const idxA = Math.floor(p) % 8;
    const idxB = (idxA + 1) % 8;
    const localU = p - Math.floor(p);

    // Update live 2D Docker screens
    this.screens.update(p, time);

    const actA = this.acts[idxA];
    const actB = this.acts[idxB];

    const camMetaA = actA.update(localU, time, mouse, introOpen);

    // Transition window occupies the final 18% of each act [0.82 .. 1.0]
    const mix = smoothstep(0.82, 1.0, localU);
    const portalPreviewActive = actA.portalMat && actA.portalMat.uniforms.uOpen.value > 0.005;

    let camMetaB = camMetaA;
    if (mix > 0.001 || portalPreviewActive) {
      // Advance Scene B gently near its entry pose (u = 0 -> 0.08) so portal interior is alive!
      camMetaB = actB.update(mix * 0.08, time, mouse, 1);
    }

    const focalDist = lerp(camMetaA.focalDist, camMetaB.focalDist, mix);
    const dofStrength = lerp(camMetaA.dof, camMetaB.dof, mix);

    this.postfx.render({
      sceneA: actA.scene,
      camA: actA.cam,
      portalMatA: actA.portalMat,
      sceneB: actB.scene,
      camB: actB.cam,
      mix,
      transMode: actA.transMode,
      focalDist,
      dofStrength,
      accentHex: CHAPTERS[idxA].accentHex,
      time,
    });
  }

  dispose() {
    this.screens.dispose();
    this.postfx.dispose();
    this.envMaps.forEach(t => t?.dispose());
    this.acts.forEach(({ scene }) => {
      scene.traverse(o => {
        o.geometry?.dispose();
        [].concat(o.material || []).forEach(m => {
          m.map?.dispose();
          m.normalMap?.dispose();
          m.roughnessMap?.dispose();
          m.metalnessMap?.dispose();
          m.aoMap?.dispose();
          m.dispose();
        });
      });
    });
  }
}
