// Tactile Chamfered Low-Poly Prop & Room Builders for the 8-Act Diorama Film.
// Every box uses beveled ExtrudeGeometry so sunlit edges catch crisp highlights
// (LTT intro / Monument Valley / Polygon Runway craft — zero raw sharp cubes).

/* ==========================================================================
   Geometry & Material Helpers
   ========================================================================== */
export function chamferBox(THREE, w, h, d, radius = 0.05, bevel = 0.022) {
  const r = Math.min(radius, w * 0.45, h * 0.45);
  const bv = Math.min(bevel, d * 0.35, r * 0.8);
  const hw = w * 0.5 - bv;
  const hh = h * 0.5 - bv;
  const rr = Math.max(0.002, r - bv);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rr, -hh);
  shape.lineTo(hw - rr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  shape.lineTo(hw, hh - rr);
  shape.quadraticCurveTo(hw, hh, hw - rr, hh);
  shape.lineTo(-hw + rr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  shape.lineTo(-hw, -hh + rr);
  shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);

  const extrudeDepth = Math.max(0.004, d - bv * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bv,
    bevelThickness: bv,
    curveSegments: 4,
  });
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createDioramaEnvMap(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xdfeaf2);

  const add = (col, intensity, pos, r) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(intensity) })
    );
    m.position.set(...pos);
    s.add(m);
  };
  add(0xfff4de, 3.8, [-18, 26, 20], 9);   // Warm sunlit key
  add(0x9ed0ff, 1.8, [22, 18, -14], 14);  // Crisp sky fill
  add(0xf4e4c8, 1.4, [0, -22, 10], 16);   // Warm floor bounce

  const rt = pmrem.fromScene(s, 0.04);
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  return rt;
}

function enableShadows(root, { cast = true, receive = true } = {}) {
  root.traverse(o => {
    if (o.isMesh && !o.userData.noShadow) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return root;
}

/* ==========================================================================
   1 & 8. ASUS VivoBook E410MA + Desk + Pi-hole Ethernet Sinkhole Gag
   ========================================================================== */
export function buildDeskAndVivoBook(THREE, vivobookTex) {
  const group = new THREE.Group();

  const matOak = new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.62, metalness: 0.05 });
  const matDeskMat = new THREE.MeshStandardMaterial({ color: 0x1e4738, roughness: 0.78, metalness: 0.02 });
  const matChassis = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.36, metalness: 0.62 });
  const matKey = new THREE.MeshStandardMaterial({ color: 0x12161b, roughness: 0.5, metalness: 0.3 });
  const matEnterYellow = new THREE.MeshStandardMaterial({
    color: 0xe4f538,
    emissive: 0x8ea010,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });

  // Chamfered wooden desk slab + moss-green desk mat
  const desk = new THREE.Mesh(chamferBox(THREE, 9.4, 0.32, 5.6, 0.14, 0.05), matOak);
  desk.position.set(0, -0.22, 0.2);
  group.add(desk);

  const deskPad = new THREE.Mesh(chamferBox(THREE, 6.2, 0.04, 3.6, 0.12, 0.015), matDeskMat);
  deskPad.position.set(0, -0.04, 0.25);
  group.add(deskPad);

  // Laptop Rig centered at (0, 0, 0)
  const laptop = new THREE.Group();

  // Base deck: 3.1w x 0.10h x 2.1d
  const base = new THREE.Mesh(chamferBox(THREE, 3.1, 0.10, 2.12, 0.09, 0.025), matChassis);
  base.position.set(0, 0.05, 0);
  laptop.add(base);

  // Chiclet Keyboard Grid (5 rows x 12 keys) + iconic ASUS VivoBook neon-yellow Enter key!
  const keyGeo = chamferBox(THREE, 0.18, 0.026, 0.15, 0.02, 0.006);
  const keyInst = new THREE.InstancedMesh(keyGeo, matKey, 58);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 12; c++) {
      if (r === 2 && c === 11) continue; // Reserved for yellow-rimmed Enter key!
      if (r === 4 && c >= 4 && c <= 7) continue; // Spacebar slot
      dummy.position.set(-1.21 + c * 0.22, 0.108, -0.68 + r * 0.20);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      keyInst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  // Spacebar
  dummy.position.set(-0.22, 0.108, 0.12);
  dummy.scale.set(4.1, 1, 1);
  dummy.updateMatrix();
  keyInst.setMatrixAt(idx++, dummy.matrix);
  keyInst.count = idx;
  keyInst.instanceMatrix.needsUpdate = true;
  laptop.add(keyInst);

  // Signature ASUS VivoBook E410MA yellow-highlighted Enter key!
  const enterKey = new THREE.Mesh(chamferBox(THREE, 0.21, 0.032, 0.34, 0.025, 0.008), matEnterYellow);
  enterKey.position.set(-1.21 + 11 * 0.22, 0.112, -0.36);
  laptop.add(enterKey);

  // Signature ASUS VivoBook glowing NumberPad trackpad!
  const npCanvas = document.createElement('canvas');
  npCanvas.width = 256;
  npCanvas.height = 160;
  const npCtx = npCanvas.getContext('2d');
  npCtx.fillStyle = '#161b22';
  npCtx.fillRect(0, 0, 256, 160);
  npCtx.strokeStyle = 'rgba(92, 214, 255, 0.55)';
  npCtx.lineWidth = 2;
  for (let gx = 1; gx < 4; gx++) {
    npCtx.beginPath(); npCtx.moveTo(gx * 64, 14); npCtx.lineTo(gx * 64, 146); npCtx.stroke();
  }
  for (let gy = 1; gy < 4; gy++) {
    npCtx.beginPath(); npCtx.moveTo(18, gy * 40); npCtx.lineTo(238, gy * 40); npCtx.stroke();
  }
  npCtx.fillStyle = 'rgba(130, 228, 255, 0.78)';
  npCtx.font = '600 16px ui-monospace, monospace';
  npCtx.textAlign = 'center';
  ['7','8','9','/','4','5','6','*','1','2','3','-'].forEach((ch, k) => {
    npCtx.fillText(ch, 32 + (k % 4) * 64, 30 + Math.floor(k / 4) * 40);
  });
  const npTex = new THREE.CanvasTexture(npCanvas);
  npTex.colorSpace = THREE.SRGBColorSpace;
  const trackpad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.56),
    new THREE.MeshBasicMaterial({ map: npTex })
  );
  trackpad.rotation.x = -Math.PI / 2;
  trackpad.position.set(0, 0.103, 0.62);
  trackpad.userData.noShadow = true;
  laptop.add(trackpad);

  // Hinged Lid Pivot at rear edge of base (0, 0.09, -1.02)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.09, -1.02);

  const lidShell = new THREE.Mesh(chamferBox(THREE, 3.1, 2.02, 0.07, 0.09, 0.02), matChassis);
  lidShell.position.set(0, 1.01, 0);
  lidPivot.add(lidShell);

  // Crisp glowing screen plane inside bezel (2.88 x 1.80 -> exact 16:10 aspect!)
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.88, 1.80),
    new THREE.MeshBasicMaterial({ map: vivobookTex })
  );
  screenMesh.position.set(0, 1.01, 0.038);
  screenMesh.userData.noShadow = true;
  lidPivot.add(screenMesh);

  laptop.add(lidPivot);
  group.add(laptop);

  /* --- Act 8 Control Props on Desk (Pi-hole Ethernet Vortex + Docker Modules) --- */
  const controlProps = new THREE.Group();

  // Braided Ethernet cable from left desk edge -> Pi-hole vortex -> VivoBook RJ45 port
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.9, 0.04, 0.72),
    new THREE.Vector3(-2.85, 0.08, 0.52),
    new THREE.Vector3(-2.12, 0.16, 0.32), // Pi-hole block center (framed cleanly beside laptop!)
    new THREE.Vector3(-1.75, 0.10, 0.02),
    new THREE.Vector3(-1.52, 0.06, -0.22), // Laptop left RJ45 jack
  ]);
  const cableMesh = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 40, 0.042, 10, false),
    new THREE.MeshStandardMaterial({ color: 0x2c6eb8, roughness: 0.55 })
  );
  controlProps.add(cableMesh);

  // Pi-hole Vortex Funnel Block at (-2.12, 0, 0.32)
  const piholeUnit = new THREE.Group();
  piholeUnit.position.set(-2.12, 0, 0.32);
  const phBase = new THREE.Mesh(
    chamferBox(THREE, 0.86, 0.28, 0.86, 0.1, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xc93b32, roughness: 0.45 })
  );
  phBase.position.y = 0.14;
  piholeUnit.add(phBase);

  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.06, 0.26, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.2, side: THREE.DoubleSide })
  );
  funnel.position.y = 0.29;
  piholeUnit.add(funnel);

  const vortexRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.30, 0.032, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0x4ce896 })
  );
  vortexRing.rotation.x = Math.PI / 2;
  vortexRing.position.y = 0.30;
  piholeUnit.add(vortexRing);

  // Green Raspberry leaf on Pi-hole corner
  const leaf = new THREE.Mesh(
    chamferBox(THREE, 0.18, 0.08, 0.18, 0.04, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x38b86d, roughness: 0.4 })
  );
  leaf.position.set(0.28, 0.30, -0.28);
  leaf.rotation.y = 0.5;
  piholeUnit.add(leaf);
  controlProps.add(piholeUnit);

  // Animated traffic cubes along the Ethernet cable (red AD cubes sucked into Pi-hole, green pass!)
  const packetCubes = [];
  const adMat = new THREE.MeshStandardMaterial({ color: 0xff4b3e, emissive: 0x7a140d, roughness: 0.35 });
  const okMat = new THREE.MeshStandardMaterial({ color: 0x3ad688, emissive: 0x0e5e34, roughness: 0.35 });
  const pktGeo = chamferBox(THREE, 0.13, 0.13, 0.13, 0.025, 0.01);
  for (let i = 0; i < 10; i++) {
    const isAd = i % 2 === 0;
    const m = new THREE.Mesh(pktGeo, isAd ? adMat : okMat);
    controlProps.add(m);
    packetCubes.push({ mesh: m, isAd, offset: i / 10 });
  }

  // Right-side tactile desk modules: Portainer blue shipping containers + Golden Actions-Runner gear
  const dockRight = new THREE.Group();
  dockRight.position.set(2.05, 0, 0.32);
  const contColors = [0x3b96e8, 0x2c9e5b, 0xeca644];
  contColors.forEach((hex, i) => {
    const cBox = new THREE.Mesh(
      chamferBox(THREE, 0.58, 0.26, 0.34, 0.03, 0.012),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 })
    );
    cBox.position.set((i % 2) * 0.34 - 0.16, 0.13 + Math.floor(i / 2) * 0.26, -0.2 + (i % 2) * 0.12);
    cBox.rotation.y = -0.22;
    dockRight.add(cBox);
  });

  const runnerGear = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.22, 0.055, 48, 8, 2, 3),
    new THREE.MeshStandardMaterial({ color: 0xf2b949, metalness: 0.72, roughness: 0.25 })
  );
  runnerGear.position.set(0.1, 0.34, 0.52);
  dockRight.add(runnerGear);
  controlProps.add(dockRight);

  group.add(controlProps);
  enableShadows(group);

  return {
    group,
    laptop,
    lidPivot,
    screenMesh,
    controlProps,
    runnerGear,
    vortexRing,
    updatePackets(t) {
      const tmp = new THREE.Vector3();
      packetCubes.forEach(p => {
        const u = (t * 0.36 + p.offset) % 1;
        if (p.isAd) {
          // Travels 0 -> 0.52 (Pi-hole center), then spirals down into the black hole!
          if (u < 0.52) {
            cableCurve.getPointAt(u, tmp);
            p.mesh.position.copy(tmp);
            p.mesh.position.y += 0.09;
            p.mesh.scale.setScalar(1);
          } else {
            const k = Math.min(1, (u - 0.52) / 0.25);
            const ang = k * 9.0;
            const r = (1 - k) * 0.24;
            p.mesh.position.set(-2.12 + Math.cos(ang) * r, 0.34 - k * 0.26, 0.32 + Math.sin(ang) * r);
            p.mesh.scale.setScalar(Math.max(0.001, 1 - k));
          }
        } else {
          // Green valid traffic hops cleanly over the funnel right into the VivoBook!
          cableCurve.getPointAt(u, tmp);
          const hop = Math.exp(-Math.pow((u - 0.52) * 8.5, 2)) * 0.28;
          p.mesh.position.copy(tmp);
          p.mesh.position.y += 0.09 + hop;
          p.mesh.scale.setScalar(u > 0.92 ? (1 - u) / 0.08 : 1);
        }
        p.mesh.rotation.y = t * 2.2;
      });
      runnerGear.rotation.y = t * 1.4;
      runnerGear.rotation.x = Math.sin(t * 0.9) * 0.3;
    },
  };
}

/* ==========================================================================
   2. Silverstone Track & #135 UCDFS Electric Race Car (modeled on vcu.jpg!)
   ========================================================================== */
export function buildSilverstoneAndCar(THREE, dashTex) {
  const group = new THREE.Group();

  // Grass base + curved asphalt apex + iconic Silverstone red/white chamfered kerbs
  const grass = new THREE.Mesh(
    chamferBox(THREE, 36, 0.4, 34, 0.4, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x4ca654, roughness: 0.85 })
  );
  grass.position.set(0, -0.22, -4);
  group.add(grass);

  const asphalt = new THREE.Mesh(
    chamferBox(THREE, 12.5, 0.08, 32, 0.2, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.78 })
  );
  asphalt.position.set(0, 0.01, -4);
  asphalt.rotation.y = 0.16;
  group.add(asphalt);

  // Red & white Silverstone chamfered kerbs along both edges
  const kerbRed = new THREE.MeshStandardMaterial({ color: 0xd93b30, roughness: 0.55 });
  const kerbWhite = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.55 });
  const kerbGeo = chamferBox(THREE, 0.72, 0.10, 1.15, 0.05, 0.02);
  const kerbGroup = new THREE.Group();
  kerbGroup.rotation.y = 0.16;
  for (let i = -11; i <= 11; i++) {
    const mat = Math.abs(i) % 2 === 0 ? kerbRed : kerbWhite;
    const kl = new THREE.Mesh(kerbGeo, mat);
    kl.position.set(-6.1, 0.05, i * 1.18 - 4);
    const kr = new THREE.Mesh(kerbGeo, mat);
    kr.position.set(6.1, 0.05, i * 1.18 - 4);
    kerbGroup.add(kl, kr);
  }
  group.add(kerbGroup);

  // Silverstone dark-green steel overhead gantry in background
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1d4736, roughness: 0.45, metalness: 0.4 });
  const gantry = new THREE.Group();
  gantry.position.set(-1.5, 0, -14.5);
  gantry.rotation.y = 0.16;
  [-6.8, 6.8].forEach(gx => {
    const post = new THREE.Mesh(chamferBox(THREE, 0.45, 5.8, 0.45, 0.05, 0.02), gantryMat);
    post.position.set(gx, 2.9, 0);
    gantry.add(post);
  });
  const crossBeam = new THREE.Mesh(chamferBox(THREE, 14.4, 0.85, 0.65, 0.08, 0.03), gantryMat);
  crossBeam.position.set(0, 5.6, 0);
  gantry.add(crossBeam);
  group.add(gantry);

  /* --- #135 UCDFS E135 Electric Formula Student Single-Seater --- */
  const car = new THREE.Group();
  const matUcdGreen = new THREE.MeshStandardMaterial({ color: 0x2b9e5a, roughness: 0.32, metalness: 0.15 });
  const matUcdBlue = new THREE.MeshStandardMaterial({ color: 0x1b559e, roughness: 0.36, metalness: 0.15 });
  const matStripe = new THREE.MeshStandardMaterial({ color: 0xf6f5f0, roughness: 0.35 });
  const matCarbon = new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.42, metalness: 0.35 });
  const matRim = new THREE.MeshStandardMaterial({ color: 0xd6dde3, roughness: 0.24, metalness: 0.82 });
  const matTire = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.72 });

  // Lower UCD-blue chassis floorpan & lower nose
  const lowerTub = new THREE.Mesh(chamferBox(THREE, 1.16, 0.30, 3.15, 0.12, 0.04), matUcdBlue);
  lowerTub.position.set(0, 0.34, 0.1);
  car.add(lowerTub);

  // White racing pinstripe dividing green & blue (just like vcu.jpg!)
  const stripe = new THREE.Mesh(chamferBox(THREE, 1.19, 0.055, 3.12, 0.04, 0.01), matStripe);
  stripe.position.set(0, 0.50, 0.08);
  car.add(stripe);

  // Sloped UCDFS green upper nosecone
  const noseUpper = new THREE.Mesh(chamferBox(THREE, 0.96, 0.28, 1.65, 0.16, 0.05), matUcdGreen);
  noseUpper.position.set(0, 0.58, 0.88);
  noseUpper.rotation.x = 0.19;
  car.add(noseUpper);

  // #135 Nosecone Number Decal (transparent background so PBR green nosecone shines cleanly!)
  const numCanvas = document.createElement('canvas');
  numCanvas.width = 256; numCanvas.height = 256;
  const nCtx = numCanvas.getContext('2d');
  nCtx.clearRect(0, 0, 256, 256);
  nCtx.fillStyle = '#f6f5f0';
  nCtx.beginPath(); nCtx.arc(128, 128, 86, 0, Math.PI * 2); nCtx.fill();
  nCtx.lineWidth = 6;
  nCtx.strokeStyle = '#1b559e';
  nCtx.stroke();
  nCtx.fillStyle = '#112e1f';
  nCtx.textAlign = 'center';
  nCtx.font = '900 66px -apple-system, system-ui, sans-serif';
  nCtx.fillText('135', 128, 136);
  nCtx.font = '800 22px -apple-system, system-ui, sans-serif';
  nCtx.fillText('UCDFS', 128, 172);
  const numTex = new THREE.CanvasTexture(numCanvas);
  numTex.colorSpace = THREE.SRGBColorSpace;
  const noseDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.58),
    new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false })
  );
  noseDecal.rotation.x = -Math.PI / 2 + 0.19;
  noseDecal.position.set(0, 0.738, 0.90);
  noseDecal.userData.noShadow = true;
  car.add(noseDecal);

  // Sidepods (UCDFS green upper + radiator intake ducts)
  [-0.74, 0.74].forEach(sx => {
    const podLow = new THREE.Mesh(chamferBox(THREE, 0.42, 0.26, 1.35, 0.06, 0.025), matUcdBlue);
    podLow.position.set(sx, 0.33, -0.35);
    const podTop = new THREE.Mesh(chamferBox(THREE, 0.42, 0.24, 1.35, 0.06, 0.025), matUcdGreen);
    podTop.position.set(sx, 0.56, -0.35);
    car.add(podLow, podTop);
  });

  // Rear green engine/accumulator cowling behind driver
  const rearCowl = new THREE.Mesh(chamferBox(THREE, 0.88, 0.56, 1.05, 0.1, 0.04), matUcdGreen);
  rearCowl.position.set(0, 0.72, -0.95);
  car.add(rearCowl);

  // Black Main Roll Hoop + Glowing Green TSAL Safety Light at the top (from vcu.jpg!)
  const hoop = new THREE.Group();
  hoop.position.set(0, 0.82, -0.52);
  [-0.34, 0.34].forEach(hx => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.96, 12), matCarbon);
    leg.position.set(hx, 0.42, 0);
    leg.rotation.z = hx > 0 ? 0.14 : -0.14;
    hoop.add(leg);
  });
  const topBar = new THREE.Mesh(chamferBox(THREE, 0.54, 0.09, 0.09, 0.03, 0.015), matCarbon);
  topBar.position.set(0, 0.90, 0);
  hoop.add(topBar);

  // Iconic green TSAL indicator!
  const tsal = new THREE.Mesh(
    chamferBox(THREE, 0.24, 0.075, 0.10, 0.02, 0.01),
    new THREE.MeshBasicMaterial({ color: 0x3eff8b })
  );
  tsal.position.set(0, 0.90, 0.02);
  hoop.add(tsal);
  car.add(hoop);

  // Stylized Full-Face Driver Helmet in cockpit (crisp wrap-around visor, zero z-fighting!)
  const helmet = new THREE.Group();
  helmet.position.set(0, 0.92, -0.26);
  const shell = new THREE.Mesh(
    chamferBox(THREE, 0.42, 0.44, 0.48, 0.18, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xf5f6f8, roughness: 0.24, metalness: 0.08 })
  );
  helmet.add(shell);
  const hStripe = new THREE.Mesh(chamferBox(THREE, 0.11, 0.06, 0.49, 0.02, 0.01), matUcdGreen);
  hStripe.position.set(0, 0.20, 0);
  helmet.add(hStripe);
  const visor = new THREE.Mesh(
    chamferBox(THREE, 0.38, 0.14, 0.16, 0.06, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.08, metalness: 0.88 })
  );
  visor.position.set(0, 0.03, 0.19);
  helmet.add(visor);
  car.add(helmet);

  // Blue racing harness shoulder straps
  const matHarness = new THREE.MeshStandardMaterial({ color: 0x2255cc, roughness: 0.6 });
  [-0.14, 0.14].forEach(bx => {
    const strap = new THREE.Mesh(chamferBox(THREE, 0.07, 0.36, 0.04, 0.01, 0.005), matHarness);
    strap.position.set(bx, 0.72, -0.14);
    strap.rotation.x = -0.35;
    car.add(strap);
  });

  // Carbon Formula Steering Wheel + Glowing ucdfs-live Dash Screen (facing the driver -Z!)
  const wheelRig = new THREE.Group();
  wheelRig.position.set(0, 0.93, 0.28);
  wheelRig.rotation.y = Math.PI; // Faces driver (-Z) so onboard cockpit swoop reads cleanly!
  wheelRig.rotation.x = -0.14;

  const gripL = new THREE.Mesh(chamferBox(THREE, 0.06, 0.24, 0.05, 0.02, 0.01), matCarbon);
  gripL.position.x = -0.22;
  const gripR = gripL.clone();
  gripR.position.x = 0.22;
  const wheelBridge = new THREE.Mesh(chamferBox(THREE, 0.46, 0.18, 0.04, 0.03, 0.01), matCarbon);
  wheelRig.add(gripL, gripR, wheelBridge);

  const carDashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.225),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  carDashScreen.position.z = 0.024;
  carDashScreen.userData.noShadow = true;
  wheelRig.add(carDashScreen);
  car.add(wheelRig);

  // 4 Wide Slick Wheels + Exposed Wishbones & Yellow Coilovers
  const wheels = [];
  const wheelPositions = [
    [-0.96, 0.36, 1.05], [0.96, 0.36, 1.05],
    [-1.00, 0.38, -0.95], [1.00, 0.38, -0.95],
  ];
  const coilMat = new THREE.MeshStandardMaterial({ color: 0xeca644, metalness: 0.6, roughness: 0.3 });
  wheelPositions.forEach(([wx, wy, wz], idx) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    const r = idx < 2 ? 0.36 : 0.38;
    const width = idx < 2 ? 0.32 : 0.36;

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 28), matTire);
    tire.rotation.z = Math.PI / 2;
    wGroup.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, width + 0.015, 16), matRim);
    rim.rotation.z = Math.PI / 2;
    wGroup.add(rim);

    // Spoke cross so wheel rotation is visibly dramatic!
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Mesh(chamferBox(THREE, width + 0.028, r * 1.05, 0.045, 0.01, 0.005), matCarbon);
      sp.rotation.x = (s / 3) * Math.PI;
      wGroup.add(sp);
    }
    car.add(wGroup);
    wheels.push(wGroup);

    // Double wishbone + angled coilover strut connecting wheel to chassis
    const sign = Math.sign(wx);
    const arm = new THREE.Mesh(chamferBox(THREE, 0.52, 0.03, 0.04, 0.01, 0.005), matCarbon);
    arm.position.set(wx - sign * 0.32, wy - 0.04, wz);
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.46, 8), coilMat);
    shock.position.set(wx - sign * 0.36, wy + 0.16, wz);
    shock.rotation.z = sign * 0.68;
    car.add(arm, shock);
  });

  // Stylized low-poly speed/smoke puffs behind rear tires
  const puffs = [];
  const puffMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.9, transparent: true, opacity: 0.7 });
  const puffGeo = new THREE.IcosahedronGeometry(0.18, 0);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(puffGeo, puffMat);
    car.add(p);
    puffs.push({ mesh: p, side: i % 2 === 0 ? -1.0 : 1.0, phase: i / 8 });
  }

  group.add(car);
  enableShadows(group);

  return {
    group,
    car,
    wheelRig,
    carDashScreen,
    helmet,
    update(t, speedFactor = 1) {
      wheels.forEach(w => { w.rotation.x += 0.32 * speedFactor; });
      puffs.forEach(pf => {
        const u = (t * 1.6 + pf.phase) % 1;
        pf.mesh.position.set(pf.side + (Math.sin(u * 6) * 0.12), 0.18 + u * 0.42, -1.25 - u * 2.4);
        pf.mesh.scale.setScalar(Math.sin(u * Math.PI) * 1.15 + 0.01);
      });
    },
  };
}

/* ==========================================================================
   3 & 4. Dual-Sided Origami Room: Pit Garage (Act 3) <-> Grand Wooden Study (Act 4)
          + Morphing Screen (Dash -> Garage Laptop -> Ultrawide Overleaf Monitor)
          + Hinged Study Window to the Sky!
   ========================================================================== */
export function buildGarageAndStudyRoom(THREE, dashTex, overleafTex) {
  const group = new THREE.Group();

  const matPitFloor = new THREE.MeshStandardMaterial({ color: 0x343b44, roughness: 0.72 });
  const matPitWall = new THREE.MeshStandardMaterial({ color: 0x4b5663, roughness: 0.55, metalness: 0.25 });
  const matPitStripe = new THREE.MeshStandardMaterial({ color: 0xf2b949, roughness: 0.5 });
  const matToolRed = new THREE.MeshStandardMaterial({ color: 0xd94336, roughness: 0.42, metalness: 0.2 });

  const matWalnut = new THREE.MeshStandardMaterial({ color: 0x5c3822, roughness: 0.52, metalness: 0.06 });
  const matWalnutDark = new THREE.MeshStandardMaterial({ color: 0x3e2414, roughness: 0.58 });
  const matParquet = new THREE.MeshStandardMaterial({ color: 0x8f5b38, roughness: 0.55 });
  const matRug = new THREE.MeshStandardMaterial({ color: 0x184d39, roughness: 0.85 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xe6b44c, roughness: 0.26, metalness: 0.82 });
  const matAluminum = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.28, metalness: 0.72 });
  const matBezel = new THREE.MeshStandardMaterial({ color: 0x181d24, roughness: 0.35, metalness: 0.5 });

  // 1. Staggered Domino-Flipping Floor Strips (6 narrow strips so flipping 180° stays low & mechanical!)
  const floorPivot = new THREE.Group();
  const floorStrips = [];
  for (let sIdx = 0; sIdx < 6; sIdx++) {
    const strip = new THREE.Group();
    const sz = -3.75 + sIdx * 1.5;
    strip.position.set(0, -0.08, sz);

    const pitS = new THREE.Mesh(chamferBox(THREE, 12.6, 0.10, 1.48, 0.05, 0.015), matPitFloor);
    pitS.position.y = 0.04;
    strip.add(pitS);
    if (sIdx === 4) {
      const safetyLine = new THREE.Mesh(chamferBox(THREE, 11.4, 0.02, 0.22, 0.02, 0.005), matPitStripe);
      safetyLine.position.set(0, 0.10, 0.2);
      strip.add(safetyLine);
    }

    const studyS = new THREE.Mesh(chamferBox(THREE, 12.6, 0.10, 1.48, 0.05, 0.015), matParquet);
    studyS.position.y = -0.04;
    strip.add(studyS);
    if (sIdx >= 1 && sIdx <= 4) {
      const rugS = new THREE.Mesh(chamferBox(THREE, 7.6, 0.025, 1.46, 0.04, 0.01), matRug);
      rugS.position.y = -0.10;
      strip.add(rugS);
    }

    floorPivot.add(strip);
    floorStrips.push(strip);
  }
  floorPivot.userData.strips = floorStrips;
  group.add(floorPivot);

  // 2. 5 Hinged Vertical Wall Panels along the back/sides (0 rad = Pit Garage, PI rad = Grand Walnut Study!)
  // Center panel (#2) contains the Grand Mullioned Window so Act 5 flies straight out through it!
  const wallPanels = [];
  const bookPalette = [0xc94236, 0x26734d, 0x2b5c8f, 0xdba03b, 0xe8dfd1, 0x6e4582];
  const panelConfigs = [
    { x: -5.0, z: -2.5, ry: 0.42 },
    { x: -2.6, z: -3.6, ry: 0.14 },
    { x:  0.0, z: -3.9, ry: 0.00, isWindow: true },
    { x:  2.6, z: -3.6, ry: -0.14 },
    { x:  5.0, z: -2.5, ry: -0.42 },
  ];

  panelConfigs.forEach((cfg, pIdx) => {
    const base = new THREE.Group();
    base.position.set(cfg.x, 0, cfg.z);
    base.rotation.y = cfg.ry;

    const flip = new THREE.Group(); // Rotates 0 -> Math.PI around Y!

    if (!cfg.isWindow) {
      // Front (+Z): Corrugated Pit Garage Steel Panel
      const steel = new THREE.Mesh(chamferBox(THREE, 2.35, 5.4, 0.16, 0.05, 0.02), matPitWall);
      steel.position.set(0, 2.7, 0.08);
      flip.add(steel);

      const stripe = new THREE.Mesh(chamferBox(THREE, 2.37, 0.26, 0.18, 0.02, 0.01), pIdx % 2 === 0 ? matToolRed : matPitStripe);
      stripe.position.set(0, 1.35, 0.09);
      flip.add(stripe);

      // Back (-Z, visible when flip.rotation.y === PI): Grand Walnut Bookcase!
      const woodBack = new THREE.Mesh(chamferBox(THREE, 2.35, 5.4, 0.18, 0.05, 0.02), matWalnutDark);
      woodBack.position.set(0, 2.7, -0.09);
      flip.add(woodBack);

      for (let sh = 0; sh < 4; sh++) {
        const sy = 1.0 + sh * 1.15;
        const shelf = new THREE.Mesh(chamferBox(THREE, 2.2, 0.09, 0.46, 0.02, 0.01), matWalnut);
        shelf.position.set(0, sy, -0.26);
        flip.add(shelf);

        // Row of colorful chamfered hardcover books!
        let bx = -0.92;
        for (let b = 0; b < 8; b++) {
          const bw = 0.14 + ((b + sh) % 3) * 0.04;
          const bh = 0.62 + ((b * 3 + sh) % 4) * 0.09;
          const book = new THREE.Mesh(
            chamferBox(THREE, bw, bh, 0.34, 0.02, 0.008),
            new THREE.MeshStandardMaterial({
              color: bookPalette[(b + sh * 2 + pIdx) % bookPalette.length],
              roughness: 0.55,
            })
          );
          book.position.set(bx + bw * 0.5, sy + 0.05 + bh * 0.5, -0.26);
          if (b === 6 && sh % 2 === 1) book.rotation.z = 0.18; // Playful leaning book!
          flip.add(book);
          bx += bw + 0.035;
          if (bx > 0.88) break;
        }
      }
    } else {
      // Center Panel (#2): Pit Garage Gantry Sign on Front, Grand Mullioned Openable Window on Back!
      const pitSignTop = new THREE.Mesh(chamferBox(THREE, 2.5, 1.3, 0.18, 0.04, 0.02), matPitWall);
      pitSignTop.position.set(0, 4.75, 0.09);
      const pitSignBot = new THREE.Mesh(chamferBox(THREE, 2.5, 1.35, 0.18, 0.04, 0.02), matPitWall);
      pitSignBot.position.set(0, 0.68, 0.09);
      // Garage shutter door covering window in Act 3
      const shutter = new THREE.Mesh(chamferBox(THREE, 2.45, 2.8, 0.12, 0.03, 0.01), matPitWall);
      shutter.position.set(0, 2.72, 0.12);
      flip.add(pitSignTop, pitSignBot, shutter);
      group.userData.garageShutter = shutter;

      // Study Walnut Window Frame (around open portal y: 1.35..4.10, x: -1.05..1.05)
      const frameTop = new THREE.Mesh(chamferBox(THREE, 2.55, 1.3, 0.26, 0.05, 0.02), matWalnut);
      frameTop.position.set(0, 4.75, -0.12);
      const frameBot = new THREE.Mesh(chamferBox(THREE, 2.55, 1.35, 0.28, 0.05, 0.02), matWalnut);
      frameBot.position.set(0, 0.68, -0.12);
      const frameL = new THREE.Mesh(chamferBox(THREE, 0.26, 2.8, 0.26, 0.03, 0.015), matWalnut);
      frameL.position.set(-1.14, 2.72, -0.12);
      const frameR = frameL.clone();
      frameR.position.x = 1.14;
      flip.add(frameTop, frameBot, frameL, frameR);

      // Two Hinged Wooden Window Casements that swing open in Act 5!
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xbfe6ff,
        transparent: true,
        opacity: 0.32,
        roughness: 0.1,
        metalness: 0.2,
      });
      const makeCasement = side => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.01, 2.72, -0.14);
        const sash = new THREE.Mesh(
          new THREE.PlaneGeometry(0.98, 2.66),
          glassMat
        );
        sash.position.x = -side * 0.50;
        pivot.add(sash);
        const mullionH = new THREE.Mesh(chamferBox(THREE, 1.0, 0.06, 0.07, 0.01, 0.005), matWalnut);
        mullionH.position.x = -side * 0.50;
        const mullionV = new THREE.Mesh(chamferBox(THREE, 0.06, 2.7, 0.07, 0.01, 0.005), matWalnut);
        mullionV.position.x = -side * 0.50;
        const outerEdge = mullionV.clone();
        outerEdge.position.x = -side * 0.98;
        pivot.add(mullionH, mullionV, outerEdge);
        flip.add(pivot);
        return pivot;
      };
      group.userData.winLeft = makeCasement(-1);
      group.userData.winRight = makeCasement(1);
    }

    base.add(flip);
    group.add(base);
    wallPanels.push(flip);
  });

  // 3. Pit Garage Props (Red Tool Chest + Tire Stack) vs. Grand Walnut Study Desk + Banker's Lamp!
  const pitProps = new THREE.Group();
  const toolChest = new THREE.Mesh(chamferBox(THREE, 1.55, 1.25, 0.95, 0.06, 0.025), matToolRed);
  toolChest.position.set(-2.7, 0.63, -0.8);
  toolChest.rotation.y = 0.28;
  pitProps.add(toolChest);

  // Stacked spare race tires on right of pit garage
  const spareMat = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.75 });
  for (let t = 0; t < 3; t++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 24), spareMat);
    sp.position.set(2.85 + (t === 2 ? -0.06 : 0), 0.17 + t * 0.35, -0.85);
    pitProps.add(sp);
  }
  // Workbench under the pit laptop
  const pitBench = new THREE.Mesh(chamferBox(THREE, 4.4, 0.12, 2.0, 0.06, 0.02), matPitWall);
  pitBench.position.set(0, 1.08, -0.5);
  pitProps.add(pitBench);
  group.add(pitProps);

  // Study Desk + Brass Banker's Lamp + Mongo/Redis Blocks
  const studyProps = new THREE.Group();
  const walnutTop = new THREE.Mesh(chamferBox(THREE, 5.2, 0.16, 2.35, 0.09, 0.03), matWalnut);
  walnutTop.position.set(0, 1.08, -0.55);
  const pedestalL = new THREE.Mesh(chamferBox(THREE, 0.95, 1.06, 2.0, 0.06, 0.02), matWalnutDark);
  pedestalL.position.set(-1.95, 0.53, -0.55);
  const pedestalR = pedestalL.clone();
  pedestalR.position.x = 1.95;
  studyProps.add(walnutTop, pedestalL, pedestalR);

  // Iconic Emerald-Glass & Brass Banker's Lamp on left of study desk!
  const lamp = new THREE.Group();
  lamp.position.set(-1.85, 1.16, -0.85);
  lamp.rotation.y = 0.35;
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.07, 20), matBrass);
  const lStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.62, 12), matBrass);
  lStem.position.y = 0.32;
  const lShade = new THREE.Mesh(
    chamferBox(THREE, 0.48, 0.18, 0.28, 0.06, 0.025),
    new THREE.MeshStandardMaterial({
      color: 0x168a4a,
      emissive: 0x0d592e,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    })
  );
  lShade.position.set(0.08, 0.62, 0.04);
  lShade.rotation.z = -0.18;
  lamp.add(lBase, lStem, lShade);
  studyProps.add(lamp);

  // Tactile Mongo (emerald cylinder) + Redis (stacked crimson star-cubes) on right of study desk
  const mongoBlock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.38, 20),
    new THREE.MeshStandardMaterial({ color: 0x2ca85a, roughness: 0.4 })
  );
  mongoBlock.position.set(1.78, 1.35, -0.65);
  studyProps.add(mongoBlock);

  for (let r = 0; r < 3; r++) {
    const rCube = new THREE.Mesh(
      chamferBox(THREE, 0.32, 0.11, 0.32, 0.04, 0.015),
      new THREE.MeshStandardMaterial({ color: 0xd93b30, roughness: 0.4 })
    );
    rCube.position.set(2.18, 1.22 + r * 0.125, -0.45);
    rCube.rotation.y = r * 0.15;
    studyProps.add(rCube);
  }
  group.add(studyProps);

  // 4. Morphing Hero Screen Rig (Pit Laptop in Act 3 -> Ultrawide Overleaf Monitor in Act 4!)
  const screenRig = new THREE.Group();
  screenRig.position.set(0, 1.16, -0.55);

  // Hinged aluminum laptop base (visible in Act 3, folds away into stand in Act 4!)
  const laptopKeyboard = new THREE.Mesh(chamferBox(THREE, 1.95, 0.06, 1.32, 0.05, 0.015), matAluminum);
  laptopKeyboard.position.set(0, 0.03, 0.58);
  screenRig.add(laptopKeyboard);

  // Monitor vertical neck & foot (grows in Act 4!)
  const monitorStand = new THREE.Group();
  const neck = new THREE.Mesh(chamferBox(THREE, 0.22, 0.62, 0.10, 0.03, 0.01), matAluminum);
  neck.position.set(0, 0.30, -0.14);
  const foot = new THREE.Mesh(chamferBox(THREE, 0.85, 0.04, 0.52, 0.04, 0.01), matAluminum);
  foot.position.set(0, 0.02, -0.10);
  monitorStand.add(neck, foot);
  screenRig.add(monitorStand);

  // Morphable Bezel + Dual Screen Planes (Platform vs Overleaf)
  const displayHead = new THREE.Group();
  displayHead.position.set(0, 0.72, -0.06);

  const bezel = new THREE.Mesh(chamferBox(THREE, 2.02, 1.28, 0.07, 0.06, 0.02), matBezel);
  displayHead.add(bezel);

  const platformPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.88, 1.16),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  platformPlane.position.z = 0.038;
  platformPlane.userData.noShadow = true;
  displayHead.add(platformPlane);

  const overleafPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.88, 1.16),
    new THREE.MeshBasicMaterial({ map: overleafTex, transparent: true, opacity: 0 })
  );
  overleafPlane.position.z = 0.041;
  overleafPlane.userData.noShadow = true;
  displayHead.add(overleafPlane);

  screenRig.add(displayHead);
  group.add(screenRig);

  enableShadows(group);

  return {
    group,
    floorPivot,
    wallPanels,
    pitProps,
    studyProps,
    screenRig,
    laptopKeyboard,
    monitorStand,
    displayHead,
    platformPlane,
    overleafPlane,
    winLeft: group.userData.winLeft,
    winRight: group.userData.winRight,
    garageShutter: group.userData.garageShutter,
  };
}

/* ==========================================================================
   5 & 6. Sky Landscape, Nextcloud Cumulus Islands & Talking AI Bubbles
   ========================================================================== */
export function buildSkyCloudsAndAi(THREE) {
  const group = new THREE.Group();

  // Miniature patchwork low-poly Irish hills receding far below the window
  const hills = new THREE.Group();
  hills.position.set(0, -8.5, -16);
  const hillColors = [0x3d9952, 0x52b562, 0x2d7a42, 0x7ac46c];
  for (let i = 0; i < 9; i++) {
    const hMesh = new THREE.Mesh(
      chamferBox(THREE, 5.8 + (i % 3) * 2.2, 1.6 + (i % 2) * 1.1, 5.2, 0.8, 0.25),
      new THREE.MeshStandardMaterial({ color: hillColors[i % hillColors.length], roughness: 0.82 })
    );
    hMesh.position.set((i % 3 - 1) * 6.2, (i % 2) * 0.4, -Math.floor(i / 3) * 5.4);
    hMesh.rotation.y = i * 0.35;
    hills.add(hMesh);
  }
  group.add(hills);

  // Sculpted White Cumulus Clouds + Nextcloud Hub (Act 5)
  const nextcloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.65, metalness: 0.02 });

  const makeCloud = (scale = 1) => {
    const c = new THREE.Group();
    const puffs = [
      [0, 0, 0, 1.05], [-0.95, -0.15, 0.1, 0.78], [0.98, -0.12, -0.08, 0.82],
      [-0.42, 0.48, -0.1, 0.72], [0.46, 0.42, 0.12, 0.68], [0, -0.25, 0.52, 0.65],
    ];
    puffs.forEach(([x, y, z, r]) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), cloudMat);
      m.material.flatShading = true;
      m.position.set(x * scale, y * scale, z * scale);
      c.add(m);
    });
    return c;
  };

  const cloudLeft = makeCloud(1.25);
  cloudLeft.position.set(-2.9, 0.2, 0);
  const cloudRight = makeCloud(1.2);
  cloudRight.position.set(2.9, 0.1, 0);
  const cloudBack = makeCloud(0.85);
  cloudBack.position.set(0, -1.1, -2.2);
  nextcloudGroup.add(cloudLeft, cloudRight, cloudBack);

  // Nextcloud Cerulean Hub + Floating File/Calendar/Photo Tiles!
  const ncHub = new THREE.Group();
  const ncRingC = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.20, 16, 36),
    new THREE.MeshStandardMaterial({ color: 0x0082c9, roughness: 0.28, metalness: 0.2 })
  );
  const ncRingL = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.16, 16, 32),
    new THREE.MeshStandardMaterial({ color: 0x2da8f8, roughness: 0.28, metalness: 0.2 })
  );
  ncRingL.position.x = -0.95;
  const ncRingR = ncRingL.clone();
  ncRingR.position.x = 0.95;
  ncHub.add(ncRingC, ncRingL, ncRingR);

  // MariaDB companion cylinder tucked under Nextcloud
  const mariaDb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.55, 20),
    new THREE.MeshStandardMaterial({ color: 0xc47e35, roughness: 0.38, metalness: 0.35 })
  );
  mariaDb.position.set(0, -1.15, 0.2);
  ncHub.add(mariaDb);

  // Orbiting colorful file/calendar/contact cards
  const fileCards = [];
  const cardCols = [0x46c978, 0xf2b949, 0xeb5e42, 0xa27ef7];
  for (let i = 0; i < 6; i++) {
    const card = new THREE.Mesh(
      chamferBox(THREE, 0.42, 0.52, 0.08, 0.06, 0.02),
      new THREE.MeshStandardMaterial({ color: cardCols[i % cardCols.length], roughness: 0.35 })
    );
    ncHub.add(card);
    fileCards.push({ mesh: card, idx: i });
  }
  nextcloudGroup.add(ncHub);
  group.add(nextcloudGroup);

  // Talking 3D AI Speech Bubbles (Act 6: open-webui + odysseus + chromadb/searxng/ntfy)
  const aiGroup = new THREE.Group();

  const makeSpeechBubble = (colorHex, tailSide = -1) => {
    const b = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.1 });
    const body = new THREE.Mesh(chamferBox(THREE, 2.35, 1.52, 0.58, 0.52, 0.09), mat);
    b.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), mat);
    tail.position.set(tailSide * 0.72, -0.90, 0);
    tail.rotation.z = tailSide * 0.42 + Math.PI;
    b.add(tail);
    return b;
  };

  // Left Bubble: open-webui (warm violet-plum) with glowing reply lines
  const bubbleWebUi = makeSpeechBubble(0x7c56e6, -1);
  bubbleWebUi.position.set(-2.65, 0.45, -0.4);
  bubbleWebUi.rotation.y = 0.24;
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f0ff });
  [0.24, -0.04, -0.32].forEach((ly, i) => {
    const ln = new THREE.Mesh(chamferBox(THREE, i === 2 ? 1.05 : 1.55, 0.12, 0.06, 0.04, 0.01), lineMat);
    ln.position.set(i === 2 ? -0.25 : 0, ly, 0.30);
    bubbleWebUi.add(ln);
  });
  aiGroup.add(bubbleWebUi);

  // Right Bubble: Odysseus (electric sapphire) + orbiting chromadb, searxng, ntfy mini-totems!
  const bubbleOdysseus = makeSpeechBubble(0x2878e8, 1);
  bubbleOdysseus.position.set(2.65, 0.35, -0.4);
  bubbleOdysseus.rotation.y = -0.24;
  [0.18, -0.16].forEach((ly, i) => {
    const ln = new THREE.Mesh(chamferBox(THREE, i === 1 ? 1.15 : 1.6, 0.12, 0.06, 0.04, 0.01), lineMat);
    ln.position.set(0, ly, 0.30);
    bubbleOdysseus.add(ln);
  });

  // Mini-totem 1: ChromaDB rainbow vector stack
  const chroma = new THREE.Group();
  [0xeb5e42, 0xf2c14e, 0x3ad688].forEach((c, i) => {
    const slab = new THREE.Mesh(
      chamferBox(THREE, 0.34, 0.12, 0.34, 0.04, 0.015),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 })
    );
    slab.position.y = (i - 1) * 0.14;
    chroma.add(slab);
  });
  // Mini-totem 2: SearXNG magnifying lens
  const searx = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.055, 12, 24),
    new THREE.MeshStandardMaterial({ color: 0x52e3c2, roughness: 0.3, metalness: 0.4 })
  );
  // Mini-totem 3: ntfy golden notification bell
  const ntfy = new THREE.Mesh(
    new THREE.ConeGeometry(0.20, 0.34, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2b949, roughness: 0.28, metalness: 0.65 })
  );
  const aiSatellites = [chroma, searx, ntfy];
  aiSatellites.forEach(s => bubbleOdysseus.add(s));
  aiGroup.add(bubbleOdysseus);

  // Center White Prompt Bubble housing the 3 Hero Typing Dots [ ●  ●  ● ]!
  const centerShell = new THREE.Mesh(
    chamferBox(THREE, 2.15, 0.95, 0.32, 0.42, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xf6f8fc, roughness: 0.4 })
  );
  centerShell.position.set(0, -0.35, 0.02);
  aiGroup.add(centerShell);

  group.add(aiGroup);
  enableShadows(group);

  return {
    group,
    hills,
    nextcloudGroup,
    cloudLeft,
    cloudRight,
    cloudBack,
    ncHub,
    aiGroup,
    bubbleWebUi,
    bubbleOdysseus,
    centerShell,
    update(t) {
      fileCards.forEach(({ mesh, idx }) => {
        const a = t * 0.75 + (idx / 6) * Math.PI * 2;
        mesh.position.set(Math.cos(a) * 2.15, Math.sin(a * 2) * 0.42 + 0.15, Math.sin(a) * 0.95);
        mesh.rotation.y = -a * 0.4;
      });
      aiSatellites.forEach((s, i) => {
        const a = t * 0.9 + (i / 3) * Math.PI * 2;
        s.position.set(Math.cos(a) * 1.65, 0.95 + Math.sin(a * 2) * 0.22, Math.sin(a) * 0.65);
        s.rotation.y = t * 1.2;
      });
    },
  };
}

/* ==========================================================================
   6 -> 7 -> 8. Typing Dots [ ● ● ● ] Morph Into Loaded Olympic Barbell
                + Power Rack Bench Press + OSRM Route + Morphing Serverdeck Bars
   ========================================================================== */
export function buildGymAndMorphBarbell(THREE, gymPhoneTex) {
  const group = new THREE.Group();

  const matRubber = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.86 });
  const matRackBlack = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.45, metalness: 0.55 });
  const matCrimson = new THREE.MeshStandardMaterial({ color: 0xd94432, roughness: 0.38, metalness: 0.25 });
  const matChrome = new THREE.MeshStandardMaterial({ color: 0xdce3eb, roughness: 0.18, metalness: 0.90 });
  const matPlateRed = new THREE.MeshStandardMaterial({ color: 0xd9382e, roughness: 0.38, metalness: 0.2 });
  const matPlateBlue = new THREE.MeshStandardMaterial({ color: 0x2568c9, roughness: 0.38, metalness: 0.2 });
  const matIron = new THREE.MeshStandardMaterial({ color: 0x242930, roughness: 0.52, metalness: 0.45 });

  // 1. The Morphing Barbell / Typing-Dots Assembly (`barbellRig`)!
  // At morph = 0: 3 cute dark-indigo typing dots [ ●  ●  ● ] at (-0.48, 0, 0), (0, 0, 0), (+0.48, 0, 0)!
  // At morph = 1: Full Olympic barbell shaft + competition 25kg red & 20kg blue bumper plates!
  const barbellRig = new THREE.Group();

  const dotMat = new THREE.MeshStandardMaterial({ color: 0x28324a, roughness: 0.35, metalness: 0.3 });
  const dotGeo = new THREE.SphereGeometry(0.18, 24, 18);
  const dotL = new THREE.Mesh(dotGeo, dotMat);
  const dotC = new THREE.Mesh(dotGeo, dotMat);
  const dotR = new THREE.Mesh(dotGeo, dotMat);
  barbellRig.add(dotL, dotC, dotR);

  // Olympic Chrome Shaft (scales X from 0.01 -> 1.0 during morph!)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 4.35, 20), matChrome);
  shaft.rotation.z = Math.PI / 2;
  barbellRig.add(shaft);

  // Left & Right Olympic Plate Stacks
  const buildPlateStack = side => {
    const st = new THREE.Group();
    const p25 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 32), matPlateRed);
    p25.rotation.z = Math.PI / 2;
    const p20 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 32), matPlateBlue);
    p20.rotation.z = Math.PI / 2;
    p20.position.x = side * 0.15;
    const p10 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 28), matIron);
    p10.rotation.z = Math.PI / 2;
    p10.position.x = side * 0.28;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.10, 16), matChrome);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = side * 0.38;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.15, 20), matChrome);
    hub.rotation.z = Math.PI / 2;
    st.add(p25, p20, p10, collar, hub);
    return st;
  };
  const stackL = buildPlateStack(-1);
  const stackR = buildPlateStack(1);
  barbellRig.add(stackL, stackR);
  group.add(barbellRig);

  // 2. Unfolding Power Rack, Flat Bench, Rubber Floor & Mounted SvelteKit Smartphone!
  const gymRoom = new THREE.Group();

  // Rubber Gym Floor Tiles (flip up cleanly)
  const floorTiles = [];
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 1; gz++) {
      const tile = new THREE.Mesh(
        chamferBox(THREE, 1.85, 0.10, 1.85, 0.06, 0.02),
        (gx + gz) % 2 === 0 ? matRubber : new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.85 })
      );
      tile.position.set(gx * 1.88, -1.65, gz * 1.88 - 0.3);
      gymRoom.add(tile);
      floorTiles.push({ mesh: tile, delay: (Math.abs(gx) + Math.abs(gz)) * 0.08 });
    }
  }

  // Crimson & Matte-Black Power Rack
  const rack = new THREE.Group();
  rack.position.set(0, -1.60, -0.5);
  const uprights = [
    [-1.18, -0.75], [1.18, -0.75],
    [-1.18,  0.75], [1.18,  0.75],
  ];
  uprights.forEach(([ux, uz]) => {
    const post = new THREE.Mesh(chamferBox(THREE, 0.12, 3.35, 0.12, 0.02, 0.01), matCrimson);
    post.position.set(ux, 1.68, uz);
    rack.add(post);
  });
  // Crossmembers & pull-up bar
  [-1.18, 1.18].forEach(ux => {
    const topSide = new THREE.Mesh(chamferBox(THREE, 0.12, 0.12, 1.62, 0.02, 0.01), matRackBlack);
    topSide.position.set(ux, 3.32, 0);
    const botSide = topSide.clone();
    botSide.position.y = 0.08;
    rack.add(topSide, botSide);
  });
  const pullupBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.36, 16), matChrome);
  pullupBar.rotation.z = Math.PI / 2;
  pullupBar.position.set(0, 3.28, 0.75);
  rack.add(pullupBar);

  // J-hooks & Spotter Arms
  [-1.18, 1.18].forEach(ux => {
    const safety = new THREE.Mesh(chamferBox(THREE, 0.10, 0.08, 1.52, 0.02, 0.01), matRackBlack);
    safety.position.set(ux, 1.05, 0);
    rack.add(safety);
  });

  // Upholstered Flat Bench Press Bench!
  const bench = new THREE.Group();
  const pad = new THREE.Mesh(chamferBox(THREE, 0.64, 0.14, 2.25, 0.08, 0.03), matRackBlack);
  pad.position.set(0, 0.72, 0.35);
  const legF = new THREE.Mesh(chamferBox(THREE, 0.55, 0.68, 0.12, 0.02, 0.01), matCrimson);
  legF.position.set(0, 0.34, 1.25);
  const legB = legF.clone();
  legB.position.z = -0.52;
  bench.add(pad, legF, legB);
  rack.add(bench);

  // Magnetic Smartphone Mount on Front-Right Upright displaying live Gym PWA!
  const phoneMount = new THREE.Group();
  phoneMount.position.set(1.36, 1.72, 0.85);
  phoneMount.rotation.y = -0.34;
  const phoneBody = new THREE.Mesh(chamferBox(THREE, 0.52, 0.96, 0.05, 0.07, 0.015), matRackBlack);
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.88),
    new THREE.MeshBasicMaterial({ map: gymPhoneTex })
  );
  phoneScreen.position.z = 0.028;
  phoneScreen.userData.noShadow = true;
  phoneMount.add(phoneBody, phoneScreen);
  rack.add(phoneMount);

  gymRoom.add(rack);

  // Glowing 3D gym-osrm Running/Cycling Route Ribbon along the front of the gym floor!
  const osrmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.6, -1.52, 2.25),
    new THREE.Vector3(-1.9, -1.36, 1.95),
    new THREE.Vector3(-0.3, -1.48, 2.35),
    new THREE.Vector3( 1.4, -1.28, 1.88),
    new THREE.Vector3( 3.5, -1.50, 2.18),
  ]);
  const osrmRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(osrmCurve, 48, 0.048, 10, false),
    new THREE.MeshStandardMaterial({
      color: 0x3ad688,
      emissive: 0x168049,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    })
  );
  gymRoom.add(osrmRibbon);
  group.add(gymRoom);

  // 3. 4 Morphing Telemetry Bars that bridge Gym (Act 7) -> VivoBook Serverdeck (Act 8)!
  const bridgeBars = new THREE.Group();
  const barColors = [0xeb5e42, 0xeca644, 0x39c97e, 0x45a6f5];
  const barMeshes = barColors.map((c, i) => {
    const m = new THREE.Mesh(
      chamferBox(THREE, 0.52, 0.16, 0.12, 0.04, 0.015),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, roughness: 0.35 })
    );
    m.position.x = (i - 1.5) * 0.68;
    bridgeBars.add(m);
    return m;
  });
  group.add(bridgeBars);

  enableShadows(group);

  return {
    group,
    barbellRig,
    dotL,
    dotC,
    dotR,
    shaft,
    stackL,
    stackR,
    gymRoom,
    floorTiles,
    rack,
    phoneMount,
    osrmRibbon,
    bridgeBars,
    barMeshes,
  };
}
