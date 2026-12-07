// Diegetic High-DPI 2D Screen Renderers for the 8-Act Home Server Diorama.
// Paints real live container telemetry (from fleet-api / snapshot) onto the
// in-world 3D VivoBook, E135 steering dash, pit laptop, Overleaf monitor,
// gym rack phone, and closing Serverdeck console.

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fmtUp(data, name) {
  const c = data?.containers?.[name];
  if (!c || c.status !== 'running') return 'offline';
  const ref = data.source === 'live' ? Date.now() : Date.parse(data.capturedAt);
  const s = Math.max(60, (ref - Date.parse(c.startedAt)) / 1000);
  const d = s / 86400;
  if (d >= 14) return `${Math.floor(d / 7)}w up`;
  if (d >= 1.5) return `${Math.round(d)}d up`;
  return `${Math.max(1, Math.round(s / 3600))}h up`;
}

export class DioramaScreens {
  constructor(THREE, data) {
    this.THREE = THREE;
    this.data = data;
    this.screens = {};

    const make = (key, w = 1024, h = 640) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.flipY = false; // glTF UV (0,0) is top-left!
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.screens[key] = { canvas, ctx, tex, w, h };
      return tex;
    };

    make('gateway', 1024, 640);    // Act 1 VivoBook Gateway
    make('dash', 1024, 640);       // Act 2 E135 Steering-Wheel Dash (ucdfs-live)
    make('platform', 1024, 640);   // Act 3 Pit-Garage Laptop (ucdfs.shane-whelan.ie)
    make('overleaf', 1152, 640);   // Act 4 Walnut Study Ultrawide Monitor
    make('gymPhone', 512, 960);    // Act 7 Power-Rack Smartphone
    make('serverdeck', 1024, 640); // Act 8 Control VivoBook (Serverdeck)
    make('windowGlass', 256, 256); // Act 4 Mullioned Window subtle warm glass reflection

    // Paint initial static screens immediately
    this.drawVivoBookScreen('gateway', 0, 0, 0);
    this.drawDashOrPlatform('dash', 0, 0);
    this.drawDashOrPlatform('platform', 0, 1);
    this.drawOverleaf(0);
    this.drawGymPhone(0, 6.2);
    this.drawVivoBookScreen('serverdeck', 0, 1, 0);
    this.drawWindowGlass();
  }

  drawWindowGlass() {
    const { ctx, w, h, tex } = this.screens.windowGlass;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#78bef7');
    g.addColorStop(0.65, '#bfe2ff');
    g.addColorStop(1, '#8bc79a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    tex.needsUpdate = true;
  }

  get(key) {
    return this.screens[key].tex;
  }

  update(progress, time) {
    const p = ((progress % 8) + 8) % 8;
    const act = Math.floor(p);
    // Redraw active act & next act so dual-FBO portals stay live simultaneously!
    const active = new Set([act, (act + 1) % 8]);
    if (active.has(0)) this.drawVivoBookScreen('gateway', time, 0, 0);
    if (active.has(1)) this.drawDashOrPlatform('dash', time, 0);
    if (active.has(2)) this.drawDashOrPlatform('platform', time, 1);
    if (active.has(3)) this.drawOverleaf(time);
    if (active.has(6)) this.drawGymPhone(time, p);
    if (active.has(7)) this.drawVivoBookScreen('serverdeck', time, 1, 0);
  }

  /* ------------------------------------------------------------------------
     1 & 8. VivoBook Screen: Gateway (key='gateway') vs Serverdeck (key='serverdeck')
     ------------------------------------------------------------------------ */
  drawVivoBookScreen(key, t, serverdeckMix, gateOpen) {
    const { ctx, w, h, tex } = this.screens[key];
    const d = this.data;
    const hInfo = d.host;
    const npm = d.containers['nginx-proxy-manager'] || { cpu: 0.02, memMiB: 102 };

    ctx.save();
    // Base dark terminal slate
    ctx.fillStyle = '#0c1411';
    ctx.fillRect(0, 0, w, h);

    if (serverdeckMix < 0.999) {
      // --- ACT 1: THE GATEWAY (nginx-proxy-manager) + Portal Window to Silverstone ---
      ctx.save();
      ctx.globalAlpha = 1 - serverdeckMix;

      // Sunlit Silverstone track preview visible INSIDE the opening portal shutters!
      const skyGrad = ctx.createLinearGradient(0, 60, 0, h);
      skyGrad.addColorStop(0, '#7cc6f8');
      skyGrad.addColorStop(0.52, '#cbe9ff');
      skyGrad.addColorStop(0.53, '#4ea854');
      skyGrad.addColorStop(1, '#2f7a38');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 56, w, h - 56);

      // Stylized perspective asphalt road + red/white kerbs inside portal
      ctx.fillStyle = '#2d3339';
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h * 0.53);
      ctx.lineTo(w * 0.58, h * 0.53);
      ctx.lineTo(w * 0.88, h);
      ctx.lineTo(w * 0.12, h);
      ctx.closePath();
      ctx.fill();

      // Red & white kerbs
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#e04235' : '#f4f0e6';
        const y0 = h * 0.55 + i * 48;
        ctx.fillRect(w * 0.25 - i * 22, y0, 22, 34);
        ctx.fillRect(w * 0.73 + i * 22, y0, 22, 34);
      }

      // Sliding mechanical Gateway shutters that part left & right as gateOpen -> 1!
      const slide = gateOpen * (w * 0.52);
      ctx.fillStyle = '#0e1915';
      ctx.fillRect(-slide, 56, w * 0.5 + 2, h - 56);
      ctx.fillRect(w * 0.5 + slide - 2, 56, w * 0.5 + 2, h - 56);

      // Emerald edge glow on parting shutters
      ctx.fillStyle = '#4ad688';
      ctx.fillRect(w * 0.5 - slide - 4, 56, 4, h - 56);
      ctx.fillRect(w * 0.5 + slide, 56, 4, h - 56);

      // Gateway routing cards on the closed shutters
      if (gateOpen < 0.92) {
        ctx.save();
        ctx.globalAlpha *= (1 - gateOpen);
        // Center TLS Lock emblem
        roundRect(ctx, w * 0.5 - 210, 175, 420, 240, 18);
        ctx.fillStyle = '#13241d';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#39b875';
        ctx.stroke();

        ctx.fillStyle = '#4ce896';
        ctx.font = '700 18px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('● TLS 1.3 · LET\'S ENCRYPT', w * 0.5, 225);

        ctx.fillStyle = '#f4f0e6';
        ctx.font = '700 38px -apple-system, system-ui, sans-serif';
        ctx.fillText('*.shane-whelan.ie', w * 0.5, 282);

        ctx.fillStyle = '#8fb5a0';
        ctx.font = '500 20px ui-monospace, Menlo, monospace';
        ctx.fillText(`nginx-proxy-manager · ${Math.round(npm.memMiB)} MiB · ${fmtUp(d, 'nginx-proxy-manager')}`, w * 0.5, 330);

        // Route pills
        const routes = ['ucdfs', 'overleaf', 'cloud', 'ai', 'gym'];
        routes.forEach((rt, idx) => {
          const rx = w * 0.5 - 200 + idx * 82;
          roundRect(ctx, rx, 358, 74, 30, 8);
          ctx.fillStyle = '#1b362b';
          ctx.fill();
          ctx.fillStyle = '#7fe3ad';
          ctx.font = '600 13px ui-monospace, monospace';
          ctx.fillText(rt, rx + 37, 378);
        });
        ctx.restore();
      }

      // Top window bar
      ctx.fillStyle = '#16241e';
      ctx.fillRect(0, 0, w, 56);
      ['#eb5e55', '#f2b84b', '#46c978'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(28 + i * 22, 28, 7, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#9ec2ae';
      ctx.font = '600 17px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`INGRESS GATEWAY · ${hInfo.containersRunning} CONTAINERS LIVE`, w * 0.5, 34);
      ctx.restore();
    }

    if (serverdeckMix > 0.001) {
      // --- ACT 8: SERVERDECK ROOT CONSOLE + PI-HOLE + LIVE HOST TELEMETRY ---
      ctx.save();
      ctx.globalAlpha = serverdeckMix;
      ctx.fillStyle = '#0d1317';
      ctx.fillRect(0, 0, w, h);

      // Header bar
      ctx.fillStyle = '#141e24';
      ctx.fillRect(0, 0, w, 58);
      ctx.fillStyle = '#4ad688';
      ctx.beginPath();
      ctx.arc(32, 29, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f0e6';
      ctx.textAlign = 'left';
      ctx.font = '700 20px ui-monospace, Menlo, monospace';
      ctx.fillText('SERVERDECK · ASUS VivoBook E410MA', 50, 35);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#6fe3a5';
      ctx.font = '600 16px ui-monospace, Menlo, monospace';
      ctx.fillText(`UP ${Math.round(hInfo.uptimeSeconds / 86400)} DAYS · ${hInfo.containersRunning} RUNNING`, w - 28, 35);

      // 4 Hero Metric Bars (aligned cleanly with the Act 7->8 morphing bars!)
      const ramRatio = hInfo.memUsedMiB / hInfo.memTotalMiB;
      const loadRatio = Math.min(1, hInfo.load[0] / hInfo.cores);
      const metrics = [
        { label: 'CPU LOAD', val: `${hInfo.load[0].toFixed(2)}`, pct: Math.max(0.28, loadRatio), col: '#eb5e42' },
        { label: 'RAM USED', val: `${(hInfo.memUsedMiB / 1024).toFixed(1)}/${(hInfo.memTotalMiB / 1024).toFixed(1)}G`, pct: ramRatio, col: '#eca644' },
        { label: 'FLEET UP', val: `${hInfo.containersRunning}/34`, pct: 0.96, col: '#39c97e' },
        { label: 'PI-HOLE', val: '28.4% BLK', pct: 0.68, col: '#45a6f5' },
      ];

      metrics.forEach((m, i) => {
        const bx = 38 + i * 242;
        const by = 82;
        const bw = 220;
        const bh = 188;
        roundRect(ctx, bx, by, bw, bh, 14);
        ctx.fillStyle = '#152028';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#8fa4b3';
        ctx.textAlign = 'left';
        ctx.font = '600 14px ui-monospace, monospace';
        ctx.fillText(m.label, bx + 18, by + 32);

        ctx.fillStyle = '#f4f7f9';
        ctx.font = '700 30px ui-monospace, monospace';
        ctx.fillText(m.val, bx + 18, by + 74);

        // Animated progress bar
        roundRect(ctx, bx + 18, by + 138, bw - 36, 22, 8);
        ctx.fillStyle = '#0b1116';
        ctx.fill();
        const pulse = 0.96 + 0.04 * Math.sin(t * 3 + i);
        roundRect(ctx, bx + 18, by + 138, (bw - 36) * Math.min(1, m.pct * pulse), 22, 8);
        ctx.fillStyle = m.col;
        ctx.fill();
      });

      // Control Containers Grid
      const nodes = [
        { k: 'serverdeck', desc: 'Root telemetry & alerts', col: '#4ad688' },
        { k: 'pihole', desc: 'DNS sinkhole · active', col: '#eb5e42' },
        { k: 'portainer', desc: 'Container engine UI', col: '#45a6f5' },
        { k: 'serverdeck-docker-gateway', label: 'docker-gateway', desc: 'Read-only socket proxy', col: '#eca644' },
        { k: 'homepage', desc: 'LAN start dashboard', col: '#a27ef7' },
        { k: 'actions-runner', desc: `GH Actions · ${hInfo.actionsRunner || 'online'}`, col: '#f2c94c', proc: true },
      ];

      nodes.forEach((n, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = 38 + col * 322;
        const cy = 296 + row * 150;
        roundRect(ctx, cx, cy, 302, 132, 14);
        ctx.fillStyle = '#141d24';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.07)';
        ctx.stroke();

        ctx.fillStyle = n.col;
        ctx.beginPath();
        ctx.arc(cx + 22, cy + 30, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f4f7f9';
        ctx.textAlign = 'left';
        ctx.font = '700 18px ui-monospace, monospace';
        ctx.fillText(n.label || n.k, cx + 38, cy + 36);

        const cStat = d.containers[n.k];
        const statLine = n.proc
          ? 'systemd host runner'
          : cStat ? `CPU ${cStat.cpu.toFixed(2)}% · ${Math.round(cStat.memMiB)} MiB · ${fmtUp(d, n.k)}` : 'running';

        ctx.fillStyle = '#6fe3a5';
        ctx.font = '500 14px ui-monospace, monospace';
        ctx.fillText(statLine, cx + 22, cy + 72);

        ctx.fillStyle = '#92a6b5';
        ctx.font = '400 15px -apple-system, system-ui, sans-serif';
        ctx.fillText(n.desc, cx + 22, cy + 104);
      });

      ctx.restore();
    }

    ctx.restore();
    tex.needsUpdate = true;
  }

  /* ------------------------------------------------------------------------
     2 & 3. E135 Driver Dash (key='dash') vs Pit Laptop (key='platform')
     ------------------------------------------------------------------------ */
  drawDashOrPlatform(key, t, platformMix) {
    const { ctx, w, h, tex } = this.screens[key];
    const d = this.data;

    ctx.save();
    if (platformMix < 0.999) {
      // --- UCDFS-LIVE DARK DRIVER & TRACKSIDE TELEMETRY (modeled on ucdfs-live.jpg!) ---
      ctx.fillStyle = '#080b0a';
      ctx.fillRect(0, 0, w, h);

      // Top status pills
      const pills = [
        { txt: 'LIVE', bg: '#15472a', fg: '#4ce896' },
        { txt: 'SERVER UP · 2 ms · 47 Hz', bg: '#123322', fg: '#7ae3a8' },
        { txt: 'HV ON 293 V', bg: '#4a1818', fg: '#ff7a70' },
        { txt: 'DRIVE ON', bg: '#15472a', fg: '#4ce896' },
        { txt: `ucdfs-live · ${fmtUp(d, 'ucdfs-live')}`, bg: '#1a2634', fg: '#7cc4ff' },
      ];
      let px = 24;
      ctx.font = '700 14px ui-monospace, monospace';
      ctx.textAlign = 'left';
      pills.forEach(p => {
        const pw = ctx.measureText(p.txt).width + 24;
        roundRect(ctx, px, 18, pw, 30, 15);
        ctx.fillStyle = p.bg;
        ctx.fill();
        ctx.fillStyle = p.fg;
        ctx.fillText(p.txt, px + 12, 38);
        px += pw + 10;
      });

      // Telemetry metric cards row
      const speed = (94 + Math.sin(t * 2.3) * 14).toFixed(1);
      const packV = (292.6 + Math.cos(t * 1.5) * 0.4).toFixed(1);
      const tiles = [
        ['MIN CELL V', '3.893 V', false],
        ['TRACTIVE SYS', 'HV ON 293 V', true],
        ['PACK V', `${packV} V`, false],
        ['SPEED KM/H', speed, false],
        ['MOTOR / INV', '40 / 33 °C', false],
        ['BMS STATE', 'DISCHARGE', false],
      ];
      tiles.forEach(([k, val, hot], i) => {
        const tx = 24 + i * 164;
        roundRect(ctx, tx, 68, 154, 102, 12);
        ctx.fillStyle = '#111615';
        ctx.fill();
        ctx.strokeStyle = hot ? '#a8322d' : 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#7e8f88';
        ctx.font = '600 13px ui-monospace, monospace';
        ctx.fillText(k, tx + 14, 96);

        ctx.fillStyle = '#f4f7f5';
        ctx.font = '800 24px -apple-system, system-ui, sans-serif';
        ctx.fillText(val, tx + 14, 142);
      });

      // Left bottom: Track circuit speed-heatmap loop with live moving E135 marker!
      roundRect(ctx, 24, 190, 580, 424, 16);
      ctx.fillStyle = '#0d1211';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.fillStyle = '#7e8f88';
      ctx.font = '600 14px ui-monospace, monospace';
      ctx.fillText('SILVERSTONE · LIVE GPS TRACE', 46, 224);

      // Draw closed racing loop
      ctx.save();
      ctx.translate(314, 412);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      for (let i = 0; i < 64; i++) {
        const a0 = (i / 64) * Math.PI * 2;
        const a1 = ((i + 1) / 64) * Math.PI * 2;
        const r0 = 155 + Math.sin(a0 * 2) * 32 + Math.cos(a0 * 3) * 18;
        const r1 = 155 + Math.sin(a1 * 2) * 32 + Math.cos(a1 * 3) * 18;
        ctx.strokeStyle = Math.sin(a0 * 2) > 0.2 ? '#eb5e42' : '#3ad688';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * r0 * 1.32, Math.sin(a0) * r0 * 0.76);
        ctx.lineTo(Math.cos(a1) * r1 * 1.32, Math.sin(a1) * r1 * 0.76);
        ctx.stroke();
      }
      // Live car dot on loop
      const carAng = (t * 0.85) % (Math.PI * 2);
      const carR = 155 + Math.sin(carAng * 2) * 32 + Math.cos(carAng * 3) * 18;
      const cx = Math.cos(carAng) * carR * 1.32;
      const cy = Math.sin(carAng) * carR * 0.76;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c9e5b';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Right bottom: Lap delta & purple sectors (modeled on ucdfs-live.jpg!)
      roundRect(ctx, 622, 190, 378, 424, 16);
      ctx.fillStyle = '#0d1211';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.fillStyle = '#f4f7f5';
      ctx.font = '700 26px -apple-system, system-ui, sans-serif';
      ctx.fillText('Lap 4 · 42.61s', 648, 244);

      ctx.fillStyle = '#3ad688';
      ctx.font = '800 58px -apple-system, system-ui, sans-serif';
      ctx.fillText('-0.18', 648, 312);

      const laps = [
        ['L3', '42.73', '15.63', '11.33', '15.77'],
        ['L2', '43.63', '16.65', '11.28', '15.70'],
        ['L1', '44.10', '16.92', '11.41', '15.77'],
      ];
      laps.forEach((row, rIdx) => {
        const ly = 375 + rIdx * 52;
        ctx.fillStyle = '#92a39b';
        ctx.font = '600 17px ui-monospace, monospace';
        ctx.fillText(row[0], 648, ly);
        ctx.fillStyle = '#f4f7f5';
        ctx.fillText(row[1], 706, ly);
        ctx.fillStyle = '#b48ef7';
        ctx.fillText(row[2], 796, ly);
        ctx.fillStyle = '#4ce896';
        ctx.fillText(row[3], 874, ly);
      });
    }

    if (platformMix > 0.001) {
      // --- UCDFS TEAM PLATFORM (modeled directly on platform.jpg!) ---
      ctx.save();
      // Smooth iris/wipe reveal across the screen during match-cut
      ctx.beginPath();
      ctx.rect(0, 0, w * platformMix, h);
      ctx.clip();

      ctx.fillStyle = '#f4f6f9';
      ctx.fillRect(0, 0, w, h);

      // Browser chrome
      ctx.fillStyle = '#e7ebf0';
      ctx.fillRect(0, 0, w, 52);
      ['#eb5e55', '#f2b84b', '#46c978'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(28 + i * 20, 26, 6.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#36414d';
      ctx.textAlign = 'center';
      ctx.font = '600 16px -apple-system, system-ui, sans-serif';
      ctx.fillText('ucdfs.shane-whelan.ie · prod + stage healthy', w * 0.5, 32);

      // Greeting + Navy FSUK 2027 Banner!
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111822';
      ctx.font = '800 34px -apple-system, system-ui, sans-serif';
      ctx.fillText('Morning, Shane', 42, 108);

      roundRect(ctx, 42, 128, 610, 76, 14);
      ctx.fillStyle = '#18345e';
      ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.font = '800 34px -apple-system, system-ui, sans-serif';
      ctx.fillText('222', 64, 178);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px -apple-system, system-ui, sans-serif';
      ctx.fillText('days to FSUK 2027 · Silverstone', 142, 162);
      ctx.fillStyle = '#9cb6db';
      ctx.font = '500 14px ui-monospace, monospace';
      ctx.fillText(`ucdfs-prod (${fmtUp(d, 'ucdfs-prod')}) · ucdfs-stage (${fmtUp(d, 'ucdfs-stage')})`, 142, 186);

      // App Cards Grid
      const apps = [
        ['VCU Firmware ↗', 'Teensy 4.1 CAN control', '#e8d8ff'],
        ['HarnessHive ↗', 'LV & HV wiring diagrams', '#fff0c2'],
        ['Purchase Requests', '8 waiting on approval', '#ffdcc8'],
        ['Attendance', '14 in workshop today', '#d2f4e0'],
        ['Team Profiles', '19 electrical engineers', '#d8ecff'],
        ['Work Tracker', 'Powertrain build · 91%', '#e2f5d5'],
      ];
      apps.forEach(([title, sub, tint], idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const ax = 42 + col * 310;
        const ay = 224 + row * 124;
        roundRect(ctx, ax, ay, 294, 108, 12);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#dde3ec';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        roundRect(ctx, ax + 16, ay + 20, 36, 36, 9);
        ctx.fillStyle = tint;
        ctx.fill();

        ctx.fillStyle = '#141c26';
        ctx.font = '700 17px -apple-system, system-ui, sans-serif';
        ctx.fillText(title, ax + 64, ay + 40);
        ctx.fillStyle = '#627080';
        ctx.font = '500 14px -apple-system, system-ui, sans-serif';
        ctx.fillText(sub, ax + 64, ay + 66);
      });

      // Right column: Real-time green build Flowchart panel (from platform.jpg!)
      roundRect(ctx, 676, 82, 312, 514, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#dde3ec';
      ctx.stroke();

      ctx.fillStyle = '#141c26';
      ctx.font = '700 16px ui-monospace, monospace';
      ctx.fillText('ucdfs · flowcharts (91%)', 698, 116);

      const flowNodes = [
        [780, 150, 'LV Harness'],
        [720, 235, 'BMS PCB'],
        [840, 235, 'isoSPI'],
        [780, 325, 'TSAC Pack'],
        [780, 415, 'CAN Check'],
        [780, 505, 'Ready to Drive ✓'],
      ];
      ctx.strokeStyle = '#8fa3b8';
      ctx.lineWidth = 2.5;
      [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]].forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(flowNodes[a][0] + 45, flowNodes[a][1] + 22);
        ctx.lineTo(flowNodes[b][0] + 45, flowNodes[b][1] + 22);
        ctx.stroke();
      });
      flowNodes.forEach(([nx, ny, lbl], i) => {
        const wBox = i === 5 ? 156 : 104;
        const xOff = i === 5 ? nx - 26 : nx;
        roundRect(ctx, xOff, ny, wBox, 42, 9);
        ctx.fillStyle = i === 3 ? '#eb5e42' : '#2ea866';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '700 13px -apple-system, system-ui, sans-serif';
        ctx.fillText(lbl, xOff + wBox * 0.5, ny + 26);
      });

      ctx.restore();
    }
    ctx.restore();
    tex.needsUpdate = true;
  }

  /* ------------------------------------------------------------------------
     4. Grand Wooden Study Monitor: Overleaf LaTeX + Hybrid SSSP Paper
     ------------------------------------------------------------------------ */
  drawOverleaf(t) {
    const { ctx, w, h, tex } = this.screens.overleaf;
    const d = this.data;
    const texC = d.containers.sharelatex || { cpu: 9.7, memMiB: 248 };

    ctx.save();
    // Overleaf signature forest-green top bar
    ctx.fillStyle = '#1e252b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#138a36';
    ctx.fillRect(0, 0, w, 50);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '700 18px -apple-system, system-ui, sans-serif';
    ctx.fillText('Overleaf  ·  Hybrid_CPU_GPU_SSSP_FYP.tex', 26, 32);

    ctx.textAlign = 'right';
    ctx.font = '600 14px ui-monospace, monospace';
    ctx.fillText(`sharelatex CPU ${texC.cpu.toFixed(1)}% · ${Math.round(texC.memMiB)} MiB · mongo + redis healthy`, w - 24, 31);

    // Left Pane: Dark LaTeX code editor
    ctx.fillStyle = '#1c2127';
    ctx.fillRect(0, 50, w * 0.46, h - 50);
    const lines = [
      ['#f07178', '\\documentclass[conference]{IEEEtran}'],
      ['#82aaff', '\\usepackage{amsmath, tikz, algorithm2e}'],
      ['#c3e88d', '\\title{Hybrid CPU--GPU Shortest Paths}'],
      ['#d4dce4', '\\author{Shane Whelan \\cdot UCD CS}'],
      ['#89ddff', '\\begin{document} \\maketitle'],
      ['#f78c6c', '\\section{Heterogeneous Partitioning}'],
      ['#d4dce4', 'We split frontier $F_k$ across OpenMP'],
      ['#d4dce4', 'cores and CUDA SMs by measured'],
      ['#d4dce4', 'throughput $\\eta_{\\text{gpu}} / \\eta_{\\text{cpu}}$:'],
      ['#ffcb6b', '\\[ E_{\\text{gpu}} = \\alpha^* |E|, \\quad \\alpha^* \\in (0,1) \\]'],
      ['#c3e88d', '% Benchmarked on GAP Suite:'],
      ['#89ddff', '\\includegraphics{figs/sssp_partition.pdf}'],
      ['#89ddff', '\\end{document}'],
    ];
    ctx.textAlign = 'left';
    ctx.font = '500 16px ui-monospace, Menlo, monospace';
    lines.forEach(([col, txt], i) => {
      const ly = 92 + i * 38;
      ctx.fillStyle = '#4e5966';
      ctx.fillText(String(i + 1).padStart(2, ' '), 16, ly);
      ctx.fillStyle = col;
      ctx.fillText(txt, 54, ly);
    });
    // Blinking cursor
    if (Math.sin(t * 5) > 0) {
      ctx.fillStyle = '#4ce896';
      ctx.fillRect(216, 532, 9, 20);
    }

    // Right Pane: Crisp two-column compiled IEEE academic paper!
    ctx.fillStyle = '#e4e7ec';
    ctx.fillRect(w * 0.46, 50, w * 0.54, h - 50);

    const px = w * 0.46 + 34;
    const py = 74;
    const pw = w * 0.54 - 68;
    const ph = h - 94;
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(px, py, pw, ph);

    // Recompile pill
    roundRect(ctx, px + pw - 134, py + 14, 120, 26, 13);
    ctx.fillStyle = '#138a36';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 12px -apple-system, sans-serif';
    ctx.fillText('Recompile ✓', px + pw - 74, py + 31);

    // Paper Title & Author in Serif
    ctx.fillStyle = '#11161b';
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText('Hybrid CPU–GPU Shortest Paths', px + pw * 0.5, py + 72);
    ctx.fillStyle = '#4a545e';
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText('Shane Whelan · School of Computer Science, UCD', px + pw * 0.5, py + 96);

    // Left column text lines
    ctx.fillStyle = '#7c8691';
    for (let r = 0; r < 15; r++) {
      const rw = (r % 5 === 4 ? 0.7 : 0.94) * (pw * 0.44);
      ctx.fillRect(px + 28, py + 128 + r * 20, rw, 6);
    }

    // Right column: Partitioned CPU/GPU Shortest-Path Graph Figure!
    const gx = px + pw * 0.53;
    const gy = py + 128;
    const gw = pw * 0.41;
    const gh = 175;
    roundRect(ctx, gx, gy, gw, gh, 8);
    ctx.fillStyle = '#f0f3f7';
    ctx.fill();
    ctx.strokeStyle = '#cfd6e0';
    ctx.stroke();

    const gNodes = [
      [0.2, 0.3, '#2e9e5b'], [0.38, 0.2, '#2e9e5b'], [0.32, 0.68, '#2e9e5b'],
      [0.64, 0.28, '#4589f5'], [0.82, 0.52, '#4589f5'], [0.66, 0.76, '#4589f5'],
    ];
    ctx.strokeStyle = '#eb5e42';
    ctx.lineWidth = 3;
    [[0, 1], [0, 2], [1, 3], [3, 4], [2, 5], [3, 5]].forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(gx + gNodes[a][0] * gw, gy + gNodes[a][1] * gh);
      ctx.lineTo(gx + gNodes[b][0] * gw, gy + gNodes[b][1] * gh);
      ctx.stroke();
    });
    gNodes.forEach(([nx, ny, c]) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(gx + nx * gw, gy + ny * gh, 8, 0, Math.PI * 2);
      ctx.fill();
    });

    for (let r = 0; r < 6; r++) {
      ctx.fillStyle = '#7c8691';
      ctx.fillRect(gx, gy + gh + 18 + r * 20, gw * (r === 5 ? 0.6 : 0.95), 6);
    }

    ctx.restore();
    tex.needsUpdate = true;
  }

  /* ------------------------------------------------------------------------
     7. Power-Rack Smartphone: SvelteKit Gym Logger + Planner + OSRM Route
     ------------------------------------------------------------------------ */
  drawGymPhone(t, p) {
    const { ctx, w, h, tex } = this.screens.gymPhone;
    const d = this.data;
    const rep = Math.min(8, Math.max(1, Math.floor(((p - 6.0) * 4) % 8) + 1));

    ctx.save();
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, w, h);

    // Header
    ctx.fillStyle = '#eb5e42';
    ctx.textAlign = 'left';
    ctx.font = '800 22px ui-monospace, monospace';
    ctx.fillText('● GYM · LIVE SESSION', 34, 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px -apple-system, system-ui, sans-serif';
    ctx.fillText('Bench Press', 34, 118);

    ctx.fillStyle = '#94a0b0';
    ctx.font = '600 18px ui-monospace, monospace';
    ctx.fillText(`gym (${fmtUp(d, 'gym')}) · SvelteKit PWA`, 34, 152);

    // Sets cards
    const sets = [
      ['SET 1', '80.0 kg × 8', true],
      ['SET 2', '85.0 kg × 8', true],
      ['SET 3', `85.0 kg × ${rep}`, false],
    ];
    sets.forEach(([s, desc, done], i) => {
      const sy = 188 + i * 112;
      roundRect(ctx, 34, sy, w - 68, 94, 18);
      ctx.fillStyle = done ? '#18241e' : '#261818';
      ctx.fill();
      ctx.strokeStyle = done ? '#3ad688' : '#eb5e42';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = done ? '#4ce896' : '#ff866e';
      ctx.font = '700 18px ui-monospace, monospace';
      ctx.fillText(s, 58, sy + 38);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px -apple-system, sans-serif';
      ctx.fillText(desc, 58, sy + 74);

      ctx.textAlign = 'right';
      ctx.fillStyle = done ? '#4ce896' : '#f2c14e';
      ctx.fillText(done ? '✓' : 'ACTIVE', w - 58, sy + 58);
      ctx.textAlign = 'left';
    });

    // gym-planner AI card
    roundRect(ctx, 34, 540, w - 68, 150, 18);
    ctx.fillStyle = '#191d28';
    ctx.fill();
    ctx.fillStyle = '#a27ef7';
    ctx.font = '700 17px ui-monospace, monospace';
    ctx.fillText('✦ GYM-PLANNER', 56, 578);
    ctx.fillStyle = '#eef2f7';
    ctx.font = '600 22px -apple-system, sans-serif';
    ctx.fillText('Target RPE 8.0 · +2.5 kg', 56, 618);
    ctx.fillStyle = '#8b96a8';
    ctx.font = '500 17px -apple-system, sans-serif';
    ctx.fillText('Rest timer: 02:15 remaining', 56, 654);

    // gym-osrm Route mini-map card
    roundRect(ctx, 34, 714, w - 68, 206, 18);
    ctx.fillStyle = '#131d24';
    ctx.fill();
    ctx.fillStyle = '#45a6f5';
    ctx.font = '700 17px ui-monospace, monospace';
    ctx.fillText('◈ GYM-OSRM · 8.2 KM RUN ROUTE', 56, 752);

    ctx.strokeStyle = '#3ad688';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(66, 868);
    ctx.bezierCurveTo(150, 780, 260, 895, 340, 810);
    ctx.quadraticCurveTo(395, 775, 442, 835);
    ctx.stroke();

    ctx.restore();
    tex.needsUpdate = true;
  }

  dispose() {
    Object.values(this.screens).forEach(s => s.tex.dispose());
  }
}
