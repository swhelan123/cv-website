// Master 8-Act LTT-Style Continuous Match-Cut & Diorama Choreographer.
// Maps any continuous timeline value p in [0, 8) (looping seamlessly 8.0 === 0.0)
// to camera position, lookAt, background studio tint, lighting, and every
// mechanical hinge, origami room flip, and geometric prop morph.

import { DioramaScreens } from './screens.js?v=20261204b';
import {
  createDioramaEnvMap,
  buildDeskAndVivoBook,
  buildSilverstoneAndCar,
  buildGarageAndStudyRoom,
  buildSkyCloudsAndAi,
  buildGymAndMorphBarbell,
} from './props.js?v=20261204b';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutBack = t => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const CHAPTERS = [
  {
    id: 'gateway',
    act: '01',
    name: 'The Gateway',
    color: '#39c97e',
    bg: 0xe8e3d5, // Warm editorial cream-stone studio
    fog: 0xe8e3d5,
    caption: 'Every *.shane-whelan.ie request enters through nginx + Let\'s Encrypt on the VivoBook.',
    containers: ['nginx-proxy-manager'],
  },
  {
    id: 'live',
    act: '02',
    name: 'UCDFS Live',
    color: '#2b9e5a',
    bg: 0x8bc9f7, // Crisp sunlit Silverstone sky
    fog: 0xbbe0fc,
    caption: 'E135 on track: Teensy -> WebUSB -> home-server relay -> live 293 V driver & pit telemetry.',
    containers: ['ucdfs-live'],
  },
  {
    id: 'platform',
    act: '03',
    name: 'Team Platform',
    color: '#3b82f6',
    bg: 0x262e38, // Moody Silverstone pit-garage slate
    fog: 0x262e38,
    caption: 'The dash unfolds into the pit-lane laptop running ucdfs.shane-whelan.ie (prod + staging).',
    containers: ['ucdfs-prod', 'ucdfs-stage'],
  },
  {
    id: 'overleaf',
    act: '04',
    name: 'Overleaf',
    color: '#eca644',
    bg: 0x2b1d14, // Warm walnut & brass study
    fog: 0x2b1d14,
    caption: 'Pit steel flips into walnut bookcases — self-hosted Overleaf compiling LaTeX with full TeX Live.',
    containers: ['sharelatex', 'mongo', 'redis'],
  },
  {
    id: 'nextcloud',
    act: '05',
    name: 'Nextcloud',
    color: '#38a3f5',
    bg: 0x62b4f7, // High-altitude cerulean sky
    fog: 0x9bd2fc,
    caption: 'Out the study window and into the clouds: self-hosted files, calendar and contacts.',
    containers: ['nextcloud', 'nextcloud-db'],
  },
  {
    id: 'ai',
    act: '06',
    name: 'AI Workspaces',
    color: '#9b7bf0',
    bg: 0x1e1b38, // Deep periwinkle-indigo thought space
    fog: 0x1e1b38,
    caption: 'Clouds pinch into talking AI bubbles: Open WebUI & Odysseus with vector memory and search.',
    containers: ['open-webui', 'odysseus-odysseus-1', 'odysseus-chromadb-1', 'odysseus-searxng-1', 'odysseus-ntfy-1'],
  },
  {
    id: 'gym',
    act: '07',
    name: 'Gym Engine',
    color: '#eb5e42',
    bg: 0x241a1d, // Bold charcoal-terracotta training room
    fog: 0x241a1d,
    caption: 'Typing dots extrude into Olympic plates: SvelteKit logger, AI planner, and OSRM route engine.',
    containers: ['gym', 'gym-planner', 'gym-osrm'],
  },
  {
    id: 'control',
    act: '08',
    name: 'Control Deck',
    color: '#4ad688',
    bg: 0xdfd9ca, // Back out of the VivoBook bezel onto the desk!
    fog: 0xdfd9ca,
    caption: 'Pulling back out of the VivoBook: Serverdeck, Pi-hole eating ads on the wire, and GH Actions.',
    containers: ['serverdeck', 'serverdeck-docker-gateway', 'pihole', 'portainer', 'homepage', 'actions-runner'],
  },
];

export class DioramaWorld {
  constructor(THREE, renderer, data) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.data = data;

    this.scene = new THREE.Scene();
    this.bgColor = new THREE.Color(CHAPTERS[0].bg);
    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.Fog(CHAPTERS[0].fog, 16, 46);

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.08, 120);

    // Studio sunlit directional shadows + warm sky/ground hemisphere bounce
    this.envRT = createDioramaEnvMap(THREE, renderer);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;

    this.hemiLight = new THREE.HemisphereLight(0xfff8ec, 0x5c6878, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3dc, 2.2);
    this.sunLight.position.set(7.5, 13.5, 9.0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 42;
    const d = 11;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ed0ff, 0.65);
    this.rimLight.position.set(-9, 6, -8);
    this.scene.add(this.rimLight);

    // Diegetic high-DPI dynamic screen textures
    this.screens = new DioramaScreens(THREE, data);

    // Build all 5 interconnected stages
    this.desk = buildDeskAndVivoBook(THREE, this.screens.get('vivobook'));
    this.track = buildSilverstoneAndCar(THREE, this.screens.get('dash'));
    this.room = buildGarageAndStudyRoom(THREE, this.screens.get('dash'), this.screens.get('overleaf'));
    this.skyAi = buildSkyCloudsAndAi(THREE);
    this.gym = buildGymAndMorphBarbell(THREE, this.screens.get('gymPhone'));

    // Position skyAi directly outside the study window (0, 2.72, -3.9) -> (0, 5.2, -13.8)
    // so flying out the window in Act 4 -> 5 is a single unbroken physical shot!
    this.skyAi.group.position.set(0, 5.2, -13.8);
    // Anchor gym at exact same center as the AI typing dots (0, 5.2 - 0.35, -13.8 + 0.25)!
    this.gym.group.position.set(0, 4.85, -13.55);

    this.scene.add(
      this.desk.group,
      this.track.group,
      this.room.group,
      this.skyAi.group,
      this.gym.group
    );

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this._cA = new THREE.Color();
    this._cB = new THREE.Color();
    this.introOpen = 0; // 0 -> 1 initial lid-opening animation on launch
  }

  update(rawProgress, time, dt, mouse, introOpen = 1) {
    const p = ((rawProgress % 8) + 8) % 8;
    this.introOpen = introOpen;

    // 1. Update dynamic live-telemetry Canvas2D screens
    this.screens.update(p, time);

    // 2. Smoothly blend studio background & fog color across chapters
    const chIdx = Math.floor(p) % 8;
    const nextIdx = (chIdx + 1) % 8;
    const localT = p - Math.floor(p);
    // Hold chapter's signature palette during its dwell, blend smoothly across transition window [0.72..1.0]
    const bgBlend = smoothstep(0.70, 1.0, localT);
    this._cA.setHex(CHAPTERS[chIdx].bg);
    this._cB.setHex(CHAPTERS[nextIdx].bg);
    this.bgColor.copy(this._cA).lerp(this._cB, bgBlend);
    this.scene.fog.color.copy(this.bgColor);

    // 3. Stage Visibility & Exact Match-Cut Choreography
    this.updateDeskStage(p, time, introOpen);
    this.updateTrackStage(p, time);
    this.updateRoomStage(p, time);
    this.updateSkyAiStage(p, time);
    this.updateGymStage(p, time);

    // 4. Continuous Camera Spline & Match-Cuts
    this.computeCamera(p, time, mouse);

    // Keep shadow frustum centered near camera target for crisp shadows in every stage!
    this.sunLight.target.position.copy(this.camLook);
    this.sunLight.position.set(
      this.camLook.x + 7.5,
      this.camLook.y + 12.5,
      this.camLook.z + 8.5
    );
  }

  /* ------------------------------------------------------------------------
     Stage 1 & 8: ASUS VivoBook Desk + Pi-hole Ethernet Gag
     ------------------------------------------------------------------------ */
  updateDeskStage(p, time, introOpen) {
    const visible = p < 1.04 || p >= 7.36;
    this.desk.group.visible = visible;
    if (!visible) return;

    // Lid opens from closed (1.46 rad) -> open (-0.22 rad) on launch; stays open across loop 8.0 -> 0.0!
    const openAngle = lerp(1.46, -0.22, easeOutBack(clamp(introOpen, 0, 1)));
    this.desk.lidPivot.rotation.x = openAngle;

    // Act 8 Control Props (Ethernet cable + Pi-hole sinkhole + Docker blocks):
    // Slide onto desk in Act 8 (7.36 -> 7.58), stay visible, then tuck neatly away (7.86 -> 8.0) for seamless loop!
    let ctrlVis = 0;
    if (p >= 7.36) {
      const enter = smoothstep(7.36, 7.56, p);
      const exit = 1 - smoothstep(7.86, 7.99, p);
      ctrlVis = enter * exit;
    }
    this.desk.controlProps.visible = ctrlVis > 0.005;
    this.desk.controlProps.position.y = (1 - ctrlVis) * -0.85;
    this.desk.controlProps.scale.setScalar(0.85 + 0.15 * ctrlVis);
    if (this.desk.controlProps.visible) {
      this.desk.updatePackets(time);
    }
  }

  /* ------------------------------------------------------------------------
     Stage 2: Sunlit Silverstone & #135 UCDFS E135 Electric Race Car
     ------------------------------------------------------------------------ */
  updateTrackStage(p, time) {
    const visible = p >= 0.88 && p < 2.26;
    this.track.group.visible = visible;
    if (!visible) return;

    // Portal scale-in behind VivoBook bezel (0.88 -> 1.06)
    const portalIn = smoothstep(0.88, 1.06, p);
    // Drop away beneath dash during Act 2 -> Act 3 match-cut (2.06 -> 2.25)
    const dropOut = smoothstep(2.06, 2.25, p);

    this.track.group.position.set(0, -dropOut * 3.5, lerp(-2.4, 0, portalIn));
    this.track.group.scale.setScalar(lerp(0.25, 1.0, portalIn));

    // Subtle agile apex weave on #135 E135; hide helmet right as camera enters onboard driver POV!
    const racing = 1 - smoothstep(1.75, 2.04, p);
    this.track.car.position.x = Math.sin(time * 2.2) * 0.18 * racing;
    this.track.car.rotation.y = Math.cos(time * 2.2) * 0.04 * racing;
    this.track.helmet.visible = p < 1.84;
    this.track.helmet.rotation.y = Math.sin(time * 1.7) * 0.08 * racing;
    this.track.update(time, 0.35 + 0.85 * racing);
  }

  /* ------------------------------------------------------------------------
     Stage 3 & 4: Pit Garage <-> Grand Walnut Study Origami Flip
     ------------------------------------------------------------------------ */
  updateRoomStage(p, time) {
    const visible = p >= 2.05 && p < 4.52;
    this.room.group.visible = visible;
    if (!visible) return;

    // 1. Entry from Car Dash (p = 2.05 -> 2.42):
    // Pit garage walls & bench rise around the centered screen while laptop keyboard hinges down!
    const garageReveal = smoothstep(2.08, 2.42, p);
    this.room.pitProps.position.y = (1 - garageReveal) * -2.2;
    this.room.floorPivot.position.y = (1 - garageReveal) * -1.5;

    // 2. LTT Room-Origami Flip: Pit Garage (Act 3) -> Grand Walnut Study (Act 4) at p = 3.00 -> 3.48!
    const studyMorph = smoothstep(3.00, 3.48, p);

    // Cascade-rotate all 5 dual-sided wall panels 0 -> PI with staggered wave!
    this.room.wallPanels.forEach((panel, i) => {
      const local = clamp((p - (2.98 + i * 0.055)) / 0.38, 0, 1);
      const eased = local < 1 ? smoothstep(0, 1, local) : 1;
      panel.rotation.y = eased * Math.PI;
      panel.position.y = (1 - garageReveal) * -4.5;
    });

    // Staggered domino-flip of the 6 narrow floor strips (pit concrete -> walnut parquet + emerald rug!)
    this.room.floorPivot.userData.strips.forEach((strip, sIdx) => {
      const sl = clamp((p - (3.00 + sIdx * 0.045)) / 0.34, 0, 1);
      strip.rotation.x = smoothstep(0, 1, sl) * Math.PI;
    });

    // Swap pit tool chest & spare tires <-> walnut executive desk & brass banker's lamp!
    this.room.pitProps.visible = studyMorph < 0.65;
    if (this.room.pitProps.visible) {
      this.room.pitProps.scale.setScalar(1 - smoothstep(0.0, 0.6, studyMorph));
    }
    this.room.studyProps.visible = studyMorph > 0.25;
    if (this.room.studyProps.visible) {
      const sPop = easeOutBack(clamp((studyMorph - 0.25) / 0.75, 0, 1));
      this.room.studyProps.scale.setScalar(Math.max(0.001, sPop));
    }

    // Morph Pit Laptop -> Ultrawide Overleaf Monitor!
    const kbFold = smoothstep(2.08, 2.34, p) * (1 - smoothstep(3.02, 3.28, p));
    this.room.laptopKeyboard.visible = kbFold > 0.02;
    this.room.laptopKeyboard.scale.setScalar(Math.max(0.001, kbFold));

    this.room.monitorStand.visible = studyMorph > 0.15;
    this.room.monitorStand.scale.setScalar(Math.max(0.001, studyMorph));

    // Widen & elevate bezel smoothly into ultrawide Overleaf monitor
    this.room.displayHead.position.y = lerp(0.64, 0.88, studyMorph);
    this.room.displayHead.scale.set(lerp(1.0, 1.34, studyMorph), lerp(1.0, 1.12, studyMorph), 1);
    this.room.overleafPlane.material.opacity = smoothstep(3.12, 3.40, p);

    // Hide garage shutter once flipped to study so window glass looks straight out to sky!
    this.room.garageShutter.visible = studyMorph < 0.5;

    // 3. Act 4 -> Act 5: Swing the wooden mullioned window casements wide open (p = 3.92 -> 4.22)!
    const winOpen = smoothstep(3.92, 4.22, p);
    this.room.winLeft.rotation.y = -winOpen * 1.95;
    this.room.winRight.rotation.y = winOpen * 1.95;
  }

  /* ------------------------------------------------------------------------
     Stage 5 & 6: Sky Cumulus Clouds (Nextcloud) -> Talking AI Bubbles
     ------------------------------------------------------------------------ */
  updateSkyAiStage(p, time) {
    // Visible already through the study window starting at p = 3.35!
    const visible = p >= 3.35 && p < 6.32;
    this.skyAi.group.visible = visible;
    if (!visible) return;

    this.skyAi.update(time);

    // Hills visible out the window & in early sky climb, fade gently down as we enter AI space
    const hillDrop = smoothstep(5.0, 5.45, p);
    this.skyAi.hills.visible = hillDrop < 0.98;
    this.skyAi.hills.position.y = -8.5 - hillDrop * 12;

    // Clouds pinch & morph into 3D AI Speech Bubbles (p = 5.02 -> 5.42)
    const aiMorph = smoothstep(5.02, 5.42, p);
    const aiExit = smoothstep(6.02, 6.28, p);

    this.skyAi.nextcloudGroup.visible = aiMorph < 0.96;
    if (this.skyAi.nextcloudGroup.visible) {
      const cScale = Math.max(0.001, 1 - aiMorph);
      this.skyAi.ncHub.scale.setScalar(cScale);
      this.skyAi.cloudBack.scale.setScalar(cScale);
      // Left & right clouds slide inward into the speech bubble positions as they shrink!
      this.skyAi.cloudLeft.position.set(lerp(-2.9, -2.65, aiMorph), 0.2 + Math.sin(time * 1.3) * 0.12, 0);
      this.skyAi.cloudLeft.scale.setScalar(cScale);
      this.skyAi.cloudRight.position.set(lerp(2.9, 2.65, aiMorph), 0.1 + Math.cos(time * 1.2) * 0.12, 0);
      this.skyAi.cloudRight.scale.setScalar(cScale);
    }

    this.skyAi.aiGroup.visible = aiMorph > 0.05 && aiExit < 0.99;
    if (this.skyAi.aiGroup.visible) {
      const bScale = Math.max(0.001, easeOutBack(aiMorph) * (1 - aiExit));
      this.skyAi.bubbleWebUi.scale.setScalar(bScale);
      this.skyAi.bubbleWebUi.position.y = 0.45 + Math.sin(time * 2.1) * 0.11;
      this.skyAi.bubbleOdysseus.scale.setScalar(bScale);
      this.skyAi.bubbleOdysseus.position.y = 0.35 + Math.cos(time * 2.1 + 1.0) * 0.11;
      this.skyAi.centerShell.scale.setScalar(Math.max(0.001, smoothstep(0.15, 0.85, aiMorph) * (1 - smoothstep(5.98, 6.16, p))));
    }
  }

  /* ------------------------------------------------------------------------
     Stage 7: [ ● ● ● ] Typing Dots -> Loaded Barbell & Power-Rack Bench Press
     ------------------------------------------------------------------------ */
  updateGymStage(p, time) {
    const visible = p >= 5.25 && p < 7.46;
    this.gym.group.visible = visible;
    if (!visible) return;

    const enterDots = smoothstep(5.25, 5.55, p);
    const gymMorph = smoothstep(6.02, 6.45, p);      // Typing dots -> Olympic barbell + rack!
    const toBars = smoothstep(7.08, 7.36, p);        // Gym -> 4 Serverdeck telemetry bars!

    // Typing dots wave in Act 6, then slide apart to ±1.68 and morph into barbell & plates!
    const waveL = Math.sin(time * 5.0) * 0.12 * (1 - gymMorph);
    const waveC = Math.sin(time * 5.0 - 0.9) * 0.12 * (1 - gymMorph);
    const waveR = Math.sin(time * 5.0 - 1.8) * 0.12 * (1 - gymMorph);

    const dotZ = 0.22 * (1 - gymMorph);
    this.gym.dotL.position.set(lerp(-0.52, -1.68, gymMorph), waveL, dotZ);
    this.gym.dotC.position.set(0, waveC, dotZ);
    this.gym.dotR.position.set(lerp(0.52, 1.68, gymMorph), waveR, dotZ);

    const dotScale = Math.max(0.001, enterDots * (1 - smoothstep(0.35, 0.85, gymMorph)));
    this.gym.dotL.scale.setScalar(dotScale);
    this.gym.dotC.scale.setScalar(dotScale);
    this.gym.dotR.scale.setScalar(dotScale);
    this.gym.dotL.visible = this.gym.dotC.visible = this.gym.dotR.visible = gymMorph < 0.88;

    // Chrome shaft shoots horizontally out of center dot; red/blue bumper plates extrude on ends!
    const barScale = smoothstep(0.15, 0.88, gymMorph) * (1 - toBars);
    this.gym.shaft.visible = barScale > 0.005;
    this.gym.shaft.scale.set(1, Math.max(0.001, barScale), 1);

    const platePop = easeOutBack(clamp((gymMorph - 0.25) / 0.75, 0, 1)) * (1 - toBars);
    this.gym.stackL.visible = this.gym.stackR.visible = platePop > 0.005;
    this.gym.stackL.position.x = -1.62;
    this.gym.stackR.position.x = 1.62;
    this.gym.stackL.scale.setScalar(Math.max(0.001, platePop));
    this.gym.stackR.scale.setScalar(Math.max(0.001, platePop));

    // Self-animating rhythmic Bench-Press Reps once barbell is formed!
    const repCycle = (0.5 - 0.5 * Math.cos(time * 3.1)) * smoothstep(6.35, 6.55, p) * (1 - toBars);
    this.gym.barbellRig.position.set(0, lerp(0.0, -0.32, gymMorph) + repCycle * 0.72, lerp(0, -0.15, gymMorph));

    // Unfold Rubber Gym Floor Tiles & Crimson Power Rack!
    const roomVis = gymMorph * (1 - toBars);
    this.gym.gymRoom.visible = roomVis > 0.01;
    if (this.gym.gymRoom.visible) {
      this.gym.floorTiles.forEach(({ mesh, delay }) => {
        const tl = clamp((gymMorph - delay) / (1 - delay), 0, 1) * (1 - toBars);
        mesh.scale.setScalar(Math.max(0.001, tl));
        mesh.rotation.x = (1 - tl) * Math.PI * 0.5;
      });
      const rScale = easeOutBack(clamp((gymMorph - 0.12) / 0.88, 0, 1)) * (1 - toBars);
      this.gym.rack.scale.setScalar(Math.max(0.001, rScale));
      this.gym.osrmRibbon.scale.setScalar(Math.max(0.001, roomVis));
    }

    // 4 Colorful Telemetry Bars rise at end of Act 7 (7.08 -> 7.36) to match-cut onto VivoBook Serverdeck!
    this.gym.bridgeBars.visible = toBars > 0.01 && p < 7.42;
    if (this.gym.bridgeBars.visible) {
      this.gym.bridgeBars.position.set(0, 0.25, 0.65);
      this.gym.barMeshes.forEach((m, i) => {
        const st = clamp((toBars - i * 0.08) / 0.7, 0, 1);
        m.scale.setScalar(Math.max(0.001, easeOutBack(st)));
      });
    }
  }

  /* ------------------------------------------------------------------------
     Continuous 8-Act Camera Spline + Seamless Portal Match-Cuts
     ------------------------------------------------------------------------ */
  computeCamera(p, time, mouse) {
    // Keyframe helper: evaluates smooth Catmull-like / Hermite transitions across acts
    let px = 0, py = 1.85, pz = 3.85;
    let lx = 0, ly = 1.02, lz = -0.95;

    if (p < 1.04) {
      // ACT 1: Hero Desk VivoBook -> Dive straight through the Gateway screen bezel!
      const dive = smoothstep(0.66, 1.04, p);
      const orbitX = Math.sin(p * Math.PI) * 0.32 * (1 - dive);
      px = orbitX;
      py = lerp(1.85, 1.08, dive);
      pz = lerp(3.85, -1.16, dive * dive);
      lx = 0;
      ly = lerp(1.02, 1.08, dive);
      lz = lerp(-0.95, -2.5, dive);

    } else if (p < 2.08) {
      // ACT 2: Wide 3/4 motorsport tracking shot of #135 E135 -> Onboard Driver POV onto Steering-Wheel Dash!
      const u = (p - 1.04) / 1.04; // 0 -> 1
      const swoop = smoothstep(0.48, 0.90, u);
      const trackSweep = smoothstep(0.0, 0.52, u);

      // Sweeps from dramatic 3/4 front-left (-3.35, 1.85, 3.65) around left sidepod into dead-center onboard dash POV!
      const heroX = lerp(-3.35, -1.85, trackSweep);
      const heroY = lerp(1.85, 1.48, trackSweep);
      const heroZ = lerp(3.65, 0.45, trackSweep);

      px = lerp(heroX, 0.0, swoop);
      py = lerp(heroY, 1.00, swoop);
      pz = lerp(heroZ, -0.20, swoop);

      lx = 0.0;
      ly = lerp(0.58, 0.93, swoop);
      lz = lerp(0.05, 0.28, swoop);

    } else if (p < 4.00) {
      // ACT 3 (Pit Garage) -> ACT 4 (Grand Wooden Study):
      const pullOut = smoothstep(2.08, 2.52, p);
      const studyShift = smoothstep(3.00, 3.55, p);

      const garagePos = [lerp(0, -0.35, pullOut), lerp(1.80, 2.22, pullOut), lerp(0.52, 3.78, pullOut)];
      const studyPos = [0.42, 2.22, 3.25];

      px = lerp(garagePos[0], studyPos[0], studyShift);
      py = lerp(garagePos[1], studyPos[1], studyShift);
      pz = lerp(garagePos[2], studyPos[2], studyShift);

      lx = 0;
      ly = lerp(1.80, 2.04, studyShift);
      lz = lerp(-0.61, -0.68, studyShift);

    } else if (p < 6.02) {
      // ACT 4 -> ACT 5 (Fly Out the Open Wooden Study Window Into the Clouds) -> ACT 6 (AI Speech Bubbles)!
      const flyWindow = smoothstep(4.00, 4.48, p);
      const aiShift = smoothstep(5.02, 5.48, p);

      const skyCamZ = lerp(-6.0, -7.4, aiShift);
      px = lerp(0.42, 0.0, flyWindow) + Math.sin((p - 4.5) * 1.8) * 0.22 * flyWindow;
      py = lerp(2.22, 5.25, flyWindow);
      pz = lerp(3.25, skyCamZ, flyWindow);

      lx = 0;
      ly = lerp(2.04, 5.05, flyWindow);
      lz = lerp(-0.68, -13.8, flyWindow);

    } else if (p < 7.36) {
      // ACT 7: Typing Dots Extrude Into Barbell & Power-Rack Bench Press!
      const gymAngle = smoothstep(6.02, 6.52, p);
      const pushBars = smoothstep(7.08, 7.36, p);

      const gx = lerp(0.0, -1.55, gymAngle);
      const gy = lerp(5.25, 5.45, gymAngle);
      const gz = lerp(-7.4, -8.35, gymAngle);

      px = lerp(gx, 0.0, pushBars);
      py = lerp(gy, 5.10, pushBars);
      pz = lerp(gz, -11.4, pushBars);

      lx = 0.0;
      ly = lerp(4.75, 5.10, pushBars);
      lz = -13.55;

    } else {
      // ACT 8: Pull Back Out of the VivoBook Bezel -> Wide Desk View (Pi-hole + Runner) -> Loop to Act 1!
      const pullWide = smoothstep(7.36, 7.62, p);
      const loopIn = smoothstep(7.86, 8.00, p);

      const wideY = lerp(2.42, 1.85, loopIn);
      const wideZ = lerp(5.25, 3.85, loopIn);

      px = 0;
      py = lerp(1.08, wideY, pullWide);
      pz = lerp(-0.22, wideZ, pullWide);

      lx = 0;
      ly = lerp(1.08, lerp(0.88, 1.02, loopIn), pullWide);
      lz = -1.22 + pullWide * 0.27;
    }

    // Gentle pointer parallax (fades to zero right at tight screen match-cuts so alignment stays pixel-locked!)
    const nearCut = (p > 0.85 && p < 1.08) || (p > 1.92 && p < 2.22) || (p > 7.25 && p < 7.48);
    const parallax = nearCut ? 0.03 : 0.22;

    this.camPos.set(px + mouse.x * parallax, py - mouse.y * parallax * 0.65, pz);
    this.camLook.set(lx, ly, lz);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    // Slightly widen FOV on narrow portrait viewports so wide props (car, barbell, desk) fit cleanly
    this.camera.fov = w < h ? 58 : 44;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.screens.dispose();
    this.envRT?.dispose();
    this.scene.traverse(o => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => {
        m.map?.dispose();
        m.dispose();
      });
    });
  }
}
