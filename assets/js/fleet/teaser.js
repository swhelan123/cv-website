// Live Animated Isometric VivoBook Teaser for the Featured Home Server Card.
// Zero-WebGL lightweight 2D vector isometric renderer (runs at 60fps only while
// scrolled into view; draws one crisp static frame under prefers-reduced-motion).

export function mountHomeServerTeaser(cardEl) {
  const canvas = cardEl.querySelector('.homeserver-teaser');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let w = 0, h = 0, dpr = 1;
  let hovered = false;
  let visible = false;
  let raf = 0;
  let lidOpen = 0.72;
  let t = 0;
  let last = performance.now();

  const resize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = Math.max(300, rect.width);
    h = Math.max(180, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (reduced) draw(0.85, 1.2);
  };

  // Isometric projection helper centered at (cx, cy)
  const iso = (x, y, z, cx, cy, s) => [
    cx + (x - z) * 0.866 * s,
    cy + (x + z) * 0.5 * s - y * s,
  ];

  const poly = (pts, fill, stroke = null, lw = 1) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };

  // Draw a crisp isometric 3D chamfered block
  const isoBox = (bx, by, bz, bw, bh, bd, colTop, colLeft, colRight, cx, cy, s) => {
    const x0 = bx - bw / 2, x1 = bx + bw / 2;
    const y0 = by, y1 = by + bh;
    const z0 = bz - bd / 2, z1 = bz + bd / 2;

    const p001 = iso(x0, y1, z0, cx, cy, s);
    const p101 = iso(x1, y1, z0, cx, cy, s);
    const p111 = iso(x1, y1, z1, cx, cy, s);
    const p011 = iso(x0, y1, z1, cx, cy, s);
    const p010 = iso(x0, y0, z1, cx, cy, s);
    const p110 = iso(x1, y0, z1, cx, cy, s);
    const p100 = iso(x1, y0, z0, cx, cy, s);

    // Top face
    poly([p001, p101, p111, p011], colTop);
    // Front-left face (+Z)
    poly([p011, p111, p110, p010], colLeft);
    // Front-right face (+X)
    poly([p101, p100, p110, p111], colRight);
  };

  const TOKENS = [
    { label: '#135', top: '#44c776', left: '#2b9e5a', right: '#1d7541' },   // E135 race car
    { label: 'UCDFS', top: '#5ea2f7', left: '#3678d4', right: '#2256a3' },  // Platform
    { label: 'TeX', top: '#f5be58', left: '#dc9b32', right: '#ab731c' },    // Overleaf
    { label: 'CLOUD', top: '#5ec2ff', left: '#2b95db', right: '#1b6ca6' },  // Nextcloud
    { label: 'AI', top: '#b292fa', left: '#8b68e0', right: '#6545b5' },     // OpenWebUI / Odysseus
    { label: '85kg', top: '#f2745c', left: '#d94d36', right: '#a33220' },   // Gym barbell
  ];

  function draw(openAmt, time) {
    ctx.save();
    ctx.scale(dpr, dpr);

    // Warm deep moss-slate architectural backdrop that contrasts crisply with cream page!
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#10241d');
    bg.addColorStop(0.55, '#163329');
    bg.addColorStop(1, '#0d1d17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle isometric blueprint dot grid
    ctx.fillStyle = 'rgba(207, 230, 216, 0.11)';
    const step = 22;
    for (let gx = step / 2; gx < w; gx += step) {
      for (let gy = step / 2; gy < h; gy += step) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    // Soft warm golden spotlight behind the laptop
    const glow = ctx.createRadialGradient(w * 0.48, h * 0.52, 8, w * 0.48, h * 0.52, Math.min(w, h) * 0.58);
    glow.addColorStop(0, 'rgba(74, 214, 136, 0.22)');
    glow.addColorStop(0.55, 'rgba(232, 163, 61, 0.08)');
    glow.addColorStop(1, 'rgba(16, 36, 29, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.46;
    const cy = h * 0.64;
    const s = Math.min(w / 11.5, h / 5.4);

    // 1. Desk Plinth Shadow
    poly([
      iso(-2.2, -0.02, -1.5, cx, cy, s),
      iso( 2.2, -0.02, -1.5, cx, cy, s),
      iso( 2.2, -0.02,  1.5, cx, cy, s),
      iso(-2.2, -0.02,  1.5, cx, cy, s),
    ], 'rgba(5, 11, 9, 0.42)');

    // 2. Ethernet Cable + Miniature Red/Green Pi-hole Block on Left!
    ctx.strokeStyle = '#3b82d6';
    ctx.lineWidth = Math.max(2.5, s * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const cStart = iso(-3.8, 0.04, 0.6, cx, cy, s);
    const cMid = iso(-2.45, 0.08, 0.25, cx, cy, s);
    const cEnd = iso(-1.45, 0.08, -0.1, cx, cy, s);
    ctx.moveTo(cStart[0], cStart[1]);
    ctx.quadraticCurveTo(cMid[0], cMid[1], cEnd[0], cEnd[1]);
    ctx.stroke();

    // Pi-hole cube on the wire
    isoBox(-2.55, 0, 0.28, 0.62, 0.24, 0.62, '#e85245', '#c2382d', '#94251d', cx, cy, s);
    // Animated green packet hopping along wire into laptop
    const pktU = (time * 0.65) % 1;
    const pxW = -3.6 + pktU * 2.1;
    const pzW = 0.56 - pktU * 0.64;
    const hop = Math.exp(-Math.pow((pktU - 0.5) * 6, 2)) * 0.34;
    isoBox(pxW, 0.08 + hop, pzW, 0.18, 0.18, 0.18, '#6ef2a8', '#39c97e', '#249459', cx, cy, s);

    // 3. ASUS VivoBook E410MA Base Deck
    isoBox(0, 0, 0, 2.8, 0.12, 1.92, '#283038', '#1b2128', '#13181d', cx, cy, s);

    // Chiclet keyboard dark recess
    poly([
      iso(-1.18, 0.125, -0.74, cx, cy, s),
      iso( 1.18, 0.125, -0.74, cx, cy, s),
      iso( 1.18, 0.125,  0.14, cx, cy, s),
      iso(-1.18, 0.125,  0.14, cx, cy, s),
    ], '#151a20');

    // Signature neon-yellow Enter key on right of keyboard!
    poly([
      iso(0.92, 0.13, -0.42, cx, cy, s),
      iso(1.14, 0.13, -0.42, cx, cy, s),
      iso(1.14, 0.13, -0.14, cx, cy, s),
      iso(0.92, 0.13, -0.14, cx, cy, s),
    ], '#e5f538');

    // Signature glowing cyan ASUS NumberPad trackpad!
    poly([
      iso(-0.42, 0.126, 0.28, cx, cy, s),
      iso( 0.42, 0.126, 0.28, cx, cy, s),
      iso( 0.42, 0.126, 0.78, cx, cy, s),
      iso(-0.42, 0.126, 0.78, cx, cy, s),
    ], '#182630', 'rgba(92, 214, 255, 0.55)', 1);

    // 4. Hinged VivoBook Lid & Glowing Portal Screen!
    // Hinge sits along rear edge z = -0.94, y = 0.12
    const angle = 0.35 + openAmt * 0.92; // rad from horizontal
    const lidH = 1.78;
    const tipY = 0.12 + Math.sin(angle) * lidH;
    const tipZ = -0.94 - Math.cos(angle) * lidH * 0.32;

    const lBL = iso(-1.4, 0.12, -0.94, cx, cy, s);
    const lBR = iso( 1.4, 0.12, -0.94, cx, cy, s);
    const lTR = iso( 1.4, tipY, tipZ, cx, cy, s);
    const lTL = iso(-1.4, tipY, tipZ, cx, cy, s);
    poly([lTL, lTR, lBR, lBL], '#1c232b', '#384654', 1.2);

    // Inner glowing emerald/gold portal screen
    const sBL = iso(-1.28, 0.20, -0.93, cx, cy, s);
    const sBR = iso( 1.28, 0.20, -0.93, cx, cy, s);
    const sTR = iso( 1.28, tipY - 0.09, tipZ + 0.01, cx, cy, s);
    const sTL = iso(-1.28, tipY - 0.09, tipZ + 0.01, cx, cy, s);

    const scrGrad = ctx.createLinearGradient(sTL[0], sTL[1], sBR[0], sBR[1]);
    scrGrad.addColorStop(0, '#133d2d');
    scrGrad.addColorStop(0.5, '#25855a');
    scrGrad.addColorStop(1, '#123026');
    poly([sTL, sTR, sBR, sBL], scrGrad, '#58e89e', 1.2);

    // 5. Playful Stream of 3D Diorama Blocks Floating Out of the VivoBook Screen!
    TOKENS.forEach((tk, idx) => {
      const phase = (time * 0.22 + idx / TOKENS.length) % 1;
      // Arc smoothly out of the screen upward & rightward!
      const arcX = -0.5 + phase * 3.6 + Math.sin(phase * Math.PI * 2 + idx) * 0.28;
      const arcY = 0.65 + Math.sin(phase * Math.PI) * 1.65 + phase * 0.45;
      const arcZ = -0.55 + (1 - phase) * 0.25;
      const scale = Math.sin(phase * Math.PI);
      if (scale < 0.08) return;

      const bs = 0.44 * scale;
      isoBox(arcX, arcY, arcZ, bs, bs * 0.68, bs, tk.top, tk.left, tk.right, cx, cy, s);

      if (scale > 0.55) {
        const lblPos = iso(arcX, arcY + bs * 0.88, arcZ, cx, cy, s);
        ctx.fillStyle = `rgba(244, 240, 230, ${(scale * 0.9).toFixed(2)})`;
        ctx.font = `700 ${Math.round(Math.max(9, s * 0.20))}px ui-monospace, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(tk.label, lblPos[0], lblPos[1]);
      }
    });

    // Subtle top-left act strip preview inside teaser
    ctx.fillStyle = 'rgba(244, 240, 230, 0.62)';
    ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('GATEWAY → E135 → GARAGE → OVERLEAF → CLOUD → AI → GYM → CONTROL', 16, 24);

    ctx.restore();
  }

  function frame(now) {
    if (!visible) { raf = 0; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt * (hovered ? 1.75 : 1.0);
    const targetLid = hovered ? 1.0 : 0.72 + Math.sin(t * 1.4) * 0.08;
    lidOpen += (targetLid - lidOpen) * Math.min(1, dt * 6);

    draw(lidOpen, t);
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  cardEl.addEventListener('pointerenter', () => { hovered = true; });
  cardEl.addEventListener('pointerleave', () => { hovered = false; });

  if (!reduced) {
    const io = new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting ?? false;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }, { threshold: 0.05 });
    io.observe(cardEl);
  }
}
