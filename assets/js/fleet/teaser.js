// Live KiCad PCB Switchboard Teaser for the Featured Home Server Card.
// Pure Retina Canvas2D: 45°-mitered copper traces, gold ENIG pads, glowing request
// packets routed WAN -> pihole (ads grounded to ⏚ GND) -> nginx -> services, plus a
// miniature DDR4 SODIMM bar. Animates only while on-screen; static frame under
// prefers-reduced-motion.

const C = {
  mask: '#071712',
  maskHi: '#0c241b',
  silk: 'rgba(244, 240, 230, 0.86)',
  silkDim: 'rgba(244, 240, 230, 0.5)',
  gold: '#e8a33d',
  trace: 'rgba(127, 178, 145, 0.26)',
  chip: '#0f1a16',
  emerald: '#3ce88e',
  crimson: '#f25f4c',
};

const SERVICES = [
  { id: 'live',  label: 'ucdfs-live', ref: 'U4',  color: '#3ce88e', mib: 9.8 },
  { id: 'tex',   label: 'sharelatex', ref: 'U7',  color: '#f0ad42', mib: 248 },
  { id: 'cloud', label: 'nextcloud',  ref: 'U8',  color: '#4db8ff', mib: 5.7 },
  { id: 'ai',    label: 'odysseus',   ref: 'U10', color: '#b18cfa', mib: 22.1 },
  { id: 'gym',   label: 'gym',        ref: 'U11', color: '#ff8266', mib: 31.9 },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function miter(x0, y0, x1, y1, bias = 0.4) {
  const pts = [[x0, y0]];
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dy) < 1.5) { pts.push([x1, y1]); return pts; }
  const bendX = clamp(x0 + dx * bias, x0 + 6, x1 - 10);
  const diag = Math.min(Math.abs(dy), Math.max(6, (x1 - bendX) * 0.7));
  const sy = Math.sign(dy);
  pts.push([bendX, y0], [bendX + diag, y0 + sy * diag]);
  if (Math.abs(y0 + sy * diag - y1) > 1) pts.push([bendX + diag, y1]);
  pts.push([x1, y1]);
  return pts;
}

function toPath(pts) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len > 0.3) { segs.push({ ax, ay, bx, by, len, start: total }); total += len; }
  }
  return { pts, segs, total: Math.max(1, total) };
}

function sample(path, u) {
  const t = clamp(u, 0, 1) * path.total;
  for (let i = 0; i < path.segs.length; i++) {
    const s = path.segs[i];
    if (t <= s.start + s.len || i === path.segs.length - 1) {
      const k = clamp((t - s.start) / s.len, 0, 1);
      return [s.ax + (s.bx - s.ax) * k, s.ay + (s.by - s.ay) * k];
    }
  }
  return path.pts[0];
}

export function mountHomeServerTeaser(cardEl) {
  const canvas = cardEl.querySelector('.homeserver-teaser');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let w = 0, h = 0, dpr = 1;
  let visible = false, hovered = false, raf = 0;
  let last = performance.now();
  let spawnT = 0;
  let layout = null;
  let packets = [];
  let rings = [];
  let sparks = [];
  const pulse = new Map();
  let routed = 1428, dropped = 569;

  function computeLayout() {
    const top = 46;
    const bottom = h - 54;
    const midY = top + (bottom - top) * 0.42;
    const chipH = clamp((bottom - top) / 7.4, 16, 26);
    const chipW = clamp(w * 0.2, 96, 168);

    const wan = { x: w * 0.035, y: midY - chipH * 0.6, w: clamp(w * 0.09, 48, 76), h: chipH * 1.2, label: 'J1 WAN', color: C.gold };
    const pih = { x: w * 0.20, y: midY - chipH / 2, w: clamp(w * 0.11, 58, 96), h: chipH, label: 'pihole', ref: 'U1', color: C.crimson };
    const gnd = { x: pih.x, y: Math.min(bottom - chipH, midY + chipH * 2.0), w: pih.w, h: chipH, label: '⏚ GND', color: C.crimson, gnd: true };
    const ngx = { x: w * 0.39, y: midY - chipH / 2, w: clamp(w * 0.13, 66, 110), h: chipH, label: 'nginx TLS', ref: 'U2', color: C.gold };

    const svcX = w * 0.6;
    const span = bottom - top - chipH;
    const svcs = SERVICES.map((s, i) => ({
      ...s, x: svcX, y: top + (span * i) / (SERVICES.length - 1), w: chipW, h: chipH,
    }));

    const R = n => n.x + n.w, CY = n => n.y + n.h / 2, CX = n => n.x + n.w / 2;
    const wanPih = toPath(miter(R(wan), CY(wan), pih.x, CY(pih)));
    const pihGnd = toPath([[CX(pih), pih.y + pih.h], [CX(gnd), gnd.y]]);
    const pihNgx = toPath(miter(R(pih), CY(pih), ngx.x, CY(ngx)));
    // Lane-allocated fan-out: farthest targets turn first so traces nest, never cross
    const gx0 = R(ngx), gx1 = svcX, y0 = CY(ngx);
    const up = svcs.filter(s => CY(s) < y0 - 1).sort((a, b) => CY(a) - CY(b));
    const down = svcs.filter(s => CY(s) > y0 + 1).sort((a, b) => CY(b) - CY(a));
    const nL = Math.max(up.length, down.length, 1);
    const sp = Math.min(9, (gx1 - gx0 - 40) / Math.max(1, nL));
    const laneStart = gx0 + (gx1 - gx0) * 0.38;
    const laneOf = new Map();
    [up, down].forEach(side => side.forEach((s, i) => laneOf.set(s.id, laneStart + i * sp)));
    const ngxSvc = svcs.map(s => {
      const lx = laneOf.get(s.id);
      const y1 = CY(s);
      if (lx == null) return toPath([[gx0, y0], [s.x, y1]]);
      const sy = Math.sign(y1 - y0);
      const c = Math.min(8, Math.abs(y1 - y0) / 2);
      return toPath([[gx0, y0], [lx - c, y0], [lx, y0 + sy * c], [lx, y1 - sy * c], [lx + c, y1], [s.x, y1]]);
    });

    // Backing-store stubs to the right of services (decorative internal bus)
    const stubs = svcs.map(s => {
      const x0 = R(s), y0 = CY(s);
      return { x0, y0, x1: Math.min(w - 18, x0 + w * 0.08) };
    });

    return { top, bottom, chipH, wan, pih, gnd, ngx, svcs, wanPih, pihGnd, pihNgx, ngxSvc, stubs };
  }

  const resize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = Math.max(300, rect.width);
    h = Math.max(160, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    layout = computeLayout();
    packets = [];
    if (reduced) {
      seedStatic();
      draw();
    }
  };

  function spawn() {
    const L = layout;
    if (Math.random() < 0.26) {
      packets.push({ hops: [L.wanPih, L.pihGnd], hop: 0, u: 0, color: C.crimson, speed: 210, drop: true, dest: 'gnd' });
    } else {
      const i = Math.floor(Math.random() * SERVICES.length);
      packets.push({ hops: [L.wanPih, L.pihNgx, L.ngxSvc[i]], hop: 0, u: 0, color: SERVICES[i].color, speed: 230, dest: SERVICES[i].id });
    }
  }

  function seedStatic() {
    const L = layout;
    packets = [
      { hops: [L.wanPih, L.pihGnd], hop: 1, u: 0.6, color: C.crimson, speed: 0, drop: true },
      { hops: [L.wanPih, L.pihNgx, L.ngxSvc[0]], hop: 2, u: 0.55, color: SERVICES[0].color, speed: 0 },
      { hops: [L.wanPih, L.pihNgx, L.ngxSvc[3]], hop: 2, u: 0.3, color: SERVICES[3].color, speed: 0 },
      { hops: [L.wanPih, L.pihNgx], hop: 1, u: 0.5, color: SERVICES[1].color, speed: 0 },
      { hops: [L.wanPih], hop: 0, u: 0.4, color: SERVICES[4].color, speed: 0 },
    ];
  }

  function step(dt) {
    spawnT -= dt;
    if (spawnT <= 0) {
      spawn();
      spawnT = (hovered ? 0.18 : 0.42) + Math.random() * 0.25;
    }
    const next = [];
    for (const p of packets) {
      const path = p.hops[p.hop];
      p.u += (p.speed * (hovered ? 1.5 : 1) * dt) / path.total;
      if (p.u < 1) { next.push(p); continue; }
      const end = path.pts[path.pts.length - 1];
      if (p.hop < p.hops.length - 1) {
        p.hop++; p.u = 0; next.push(p);
        rings.push({ x: end[0], y: end[1], life: 1, color: p.color });
      } else if (p.drop) {
        dropped++;
        pulse.set('gnd', 1);
        for (let s = 0; s < 6; s++) {
          const a = Math.PI * 0.5 + (Math.random() - 0.5) * 2.6;
          const v = 18 + Math.random() * 36;
          sparks.push({ x: end[0], y: end[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, life: 1 });
        }
      } else {
        routed++;
        pulse.set(p.dest, 1);
        rings.push({ x: end[0], y: end[1], life: 1, color: p.color });
      }
    }
    packets = next;
    rings = rings.filter(r => (r.life -= dt * 2.6) > 0);
    sparks = sparks.filter(s => { s.x += s.vx * dt; s.y += s.vy * dt; return (s.life -= dt * 2.4) > 0; });
    pulse.forEach((v, k) => { const n = v - dt * 3; if (n <= 0) pulse.delete(k); else pulse.set(k, n); });
  }

  function strokePath(pts, color, lw, dash) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function pad(x, y, r = 2.3) {
    ctx.fillStyle = 'rgba(232, 163, 61, 0.75)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.mask;
    ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fill();
  }

  function roundRect(x, y, rw, rh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  }

  function chip(n, key, sub) {
    const glow = pulse.get(key) || 0;
    const accent = n.color;
    if (glow > 0) {
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16 * glow;
      roundRect(n.x, n.y, n.w, n.h, 3);
      ctx.fillStyle = C.chip;
      ctx.fill();
      ctx.restore();
    }
    roundRect(n.x, n.y, n.w, n.h, 3);
    const g = ctx.createLinearGradient(0, n.y, 0, n.y + n.h);
    g.addColorStop(0, n.gnd ? '#221212' : '#14211c');
    g.addColorStop(1, n.gnd ? '#140a0a' : '#0b1411');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.setLineDash(n.gnd ? [3, 2] : []);
    ctx.strokeStyle = glow > 0 ? accent : (n.gnd ? 'rgba(242,95,76,0.6)' : 'rgba(244,240,230,0.2)');
    ctx.stroke();
    ctx.setLineDash([]);

    // gold pins
    if (!n.gnd) {
      ctx.fillStyle = '#d99a3a';
      const ph = Math.min(8, n.h * 0.38);
      ctx.fillRect(n.x - 2, n.y + n.h / 2 - ph / 2, 2.5, ph);
      ctx.fillRect(n.x + n.w - 0.5, n.y + n.h / 2 - ph / 2, 2.5, ph);
    }

    const fs = clamp(n.h * 0.42, 8, 11);
    let tx = n.x + 6;
    if (n.ref) {
      ctx.font = `700 ${fs * 0.82}px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.ref, tx, n.y + n.h / 2 + 0.5);
      tx += ctx.measureText(n.ref).width + 4;
    }
    // LED
    ctx.fillStyle = n.gnd ? C.crimson : (key === 'wan' ? C.gold : C.emerald);
    ctx.beginPath(); ctx.arc(tx + 2, n.y + n.h / 2, 2.2, 0, Math.PI * 2); ctx.fill();
    tx += 8;
    ctx.font = `600 ${fs}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = C.silk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.label, tx, n.y + n.h / 2 + 0.5);
    const labelEnd = tx + ctx.measureText(n.label).width;
    ctx.font = `600 ${fs * 0.78}px ui-monospace, Menlo, monospace`;
    if (sub && labelEnd + ctx.measureText(sub).width + 12 > n.x + n.w) sub = null;
    if (sub) {
      ctx.fillStyle = C.silkDim;
      ctx.textAlign = 'right';
      ctx.fillText(sub, n.x + n.w - 6, n.y + n.h / 2 + 0.5);
    }
  }

  function draw() {
    if (!layout) return;
    const L = layout;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Soldermask + via grid
    const bg = ctx.createRadialGradient(w * 0.42, h * 0.5, 10, w * 0.42, h * 0.5, Math.max(w, h) * 0.7);
    bg.addColorStop(0, C.maskHi);
    bg.addColorStop(1, C.mask);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(214, 184, 112, 0.10)';
    for (let gx = 9; gx < w; gx += 18) for (let gy = 9; gy < h; gy += 18) ctx.fillRect(gx, gy, 1.2, 1.2);

    // Board edge
    ctx.strokeStyle = 'rgba(232, 163, 61, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(6.5, 6.5, w - 13, h - 13);

    // Header silkscreen
    ctx.font = '700 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.gold;
    ctx.fillText('SW-01', 18, 28);
    ctx.fillStyle = C.silkDim;
    ctx.fillText(w > 520 ? '// VIVOBOOK E410MA · LIVE REQUEST ROUTER' : '// LIVE ROUTER', 58, 28);

    // Mini SODIMM bar (top-right)
    const barW = clamp(w * 0.3, 110, 240);
    const bx = w - barW - 18, by = 19, bh = 10;
    ctx.fillStyle = '#04100c';
    ctx.fillRect(bx, by, barW, bh);
    ctx.strokeStyle = 'rgba(232,163,61,0.45)';
    ctx.strokeRect(bx + 0.5, by + 0.5, barW - 1, bh - 1);
    const usedFrac = 2771 / 3744;
    const segs = [
      ['#f0ad42', 0.16], ['#b18cfa', 0.13], ['#e8a33d', 0.08], ['#89c997', 0.09],
      ['#ff8266', 0.05], ['#3ce88e', 0.04], ['#4db8ff', 0.03], ['rgba(127,168,135,0.42)', 0.42],
    ];
    let sx = bx + 2;
    const inner = (barW - 4) * usedFrac;
    segs.forEach(([col, f]) => {
      const sw = inner * f;
      ctx.fillStyle = col;
      ctx.fillRect(sx, by + 2, Math.max(1, sw - 1), bh - 4);
      sx += sw;
    });
    ctx.font = '700 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = C.silk;
    ctx.fillText('2.7 / 3.7 GiB', bx - 8, 28);

    // Copper traces
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    strokePath(L.wanPih.pts, C.trace, 1.6);
    strokePath(L.pihNgx.pts, C.trace, 1.6);
    strokePath(L.pihGnd.pts, 'rgba(242,95,76,0.38)', 1.5);
    L.ngxSvc.forEach(p => strokePath(p.pts, C.trace, 1.4));
    L.stubs.forEach(s => {
      strokePath([[s.x0, s.y0], [s.x1, s.y0]], 'rgba(127,178,145,0.16)', 1.2, [3, 3]);
      pad(s.x1, s.y0, 2);
    });
    [L.wanPih, L.pihNgx, ...L.ngxSvc].forEach(p => {
      const a = p.pts[0], b = p.pts[p.pts.length - 1];
      pad(a[0], a[1]); pad(b[0], b[1]);
    });

    // Chips
    chip(L.wan, 'wan', null);
    chip(L.pih, 'pih', null);
    chip(L.gnd, 'gnd', w > 520 ? `${dropped}` : null);
    chip(L.ngx, 'ngx', null);
    L.svcs.forEach(s => chip({ ...s, label: s.label }, s.id, w > 560 ? `${s.mib >= 10 ? Math.round(s.mib) : s.mib.toFixed(1)}M` : null));

    // Packets
    for (const p of packets) {
      const path = p.hops[p.hop];
      const [hx, hy] = sample(path, p.u);
      const [tx, ty] = sample(path, Math.max(0, p.u - 22 / path.total));
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, p.color);
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(hx, hy, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of rings) {
      ctx.globalAlpha = r.life;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(r.x, r.y, 3 + (1 - r.life) * 10, 0, Math.PI * 2); ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = C.crimson;
      ctx.beginPath(); ctx.arc(s.x, s.y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Counter silkscreen (above ribbon/badge zone)
    ctx.font = '600 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(60,232,142,0.8)';
    ctx.fillText(`PASS ${routed.toLocaleString()}`, L.ngx.x, L.bottom + 4);
    ctx.fillStyle = 'rgba(242,95,76,0.85)';
    ctx.fillText(`⏚ DROP ${dropped.toLocaleString()}`, L.ngx.x + 78, L.bottom + 4);

    ctx.restore();
  }

  function frame(now) {
    if (!visible) { raf = 0; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas.parentElement);
  else window.addEventListener('resize', resize, { passive: true });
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
