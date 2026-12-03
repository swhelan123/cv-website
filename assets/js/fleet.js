// Fleet: a guided flight through the containers on my home server.
// Loaded on demand from script.js when the Home Server card is clicked.
// Three.js comes from a pinned CDN build; if it (or WebGL) is unavailable,
// the same tour runs as HUD panels over a CSS starfield.

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
// Read-only, allowlisted stats from fleet-api on the server (~/fleet-api).
// If it's unreachable the tour falls back to the bundled snapshot.
const FLEET_API = 'https://fleet.shane-whelan.ie/v1/fleet';
const SNAPSHOT_URL = new URL('../data/fleet-snapshot.json?v=20261203', import.meta.url).href;
const CSS_URL = new URL('../css/fleet.css?v=20261203h', import.meta.url).href;

const DWELL = 7.5;      // seconds at each system on autopilot
const WARP = 1.6;       // seconds in hyperspace between systems

const SYSTEMS = [
  {
    id: 'gateway', name: 'The Gateway', kind: 'gate', color: 0x7fa86b,
    tagline: 'Every request to *.shane-whelan.ie comes in through here.',
    bodies: [
      { name: 'nginx-proxy-manager', primary: true, label: 'nginx', desc: "Reverse proxy and Let's Encrypt TLS for every public subdomain." },
    ],
  },
  {
    id: 'ucdfs', name: 'UCDFS', kind: 'planet', color: 0x2fae66,
    tagline: "The team platform, and the car's live telemetry.",
    bodies: [
      { name: 'ucdfs-prod', primary: true, desc: 'The team platform in production at ucdfs.shane-whelan.ie.', link: 'https://github.com/swhelan123/ucdfs', linkText: 'Source' },
      { name: 'ucdfs-stage', desc: 'Staging. Tagged builds land here before an approval-gated release.' },
      { name: 'ucdfs-live', desc: 'Live telemetry relay: Teensy to Android bridge to driver dash and trackside.', link: 'https://github.com/swhelan123/ucdfs-live', linkText: 'Source' },
    ],
  },
  {
    id: 'overleaf', name: 'Overleaf', kind: 'ringed', color: 0xe8a33d,
    tagline: 'Self-hosted LaTeX with the full TeX Live distribution.',
    bodies: [
      { name: 'sharelatex', primary: true, label: 'overleaf', desc: 'The editor and compile server.' },
      { name: 'mongo', desc: 'Project database.' },
      { name: 'redis', desc: 'Sessions and cache.' },
    ],
  },
  {
    id: 'nextcloud', name: 'Nextcloud', kind: 'planet', color: 0x3d8fdc,
    tagline: 'My own cloud for files, calendar and contacts.',
    bodies: [
      { name: 'nextcloud', primary: true, desc: 'File sync and sharing.' },
      { name: 'nextcloud-db', desc: 'MariaDB behind it.' },
    ],
  },
  {
    id: 'ai', name: 'AI', kind: 'binary', color: 0x9b7bf0,
    tagline: 'Two self-hosted AI workspaces.',
    bodies: [
      { name: 'open-webui', primary: true, desc: 'Chat UI for local and API models.' },
      { name: 'odysseus-odysseus-1', primary: true, label: 'odysseus', desc: 'Odysseus, an open-source self-hosted AI workspace.' },
      { name: 'odysseus-chromadb-1', label: 'chromadb', desc: 'Vector memory for Odysseus.' },
      { name: 'odysseus-searxng-1', label: 'searxng', desc: 'Private metasearch for its web search.' },
      { name: 'odysseus-ntfy-1', label: 'ntfy', desc: 'Push notifications for reminders.' },
    ],
  },
  {
    id: 'gym', name: 'Gym', kind: 'planet', color: 0xe2604a,
    tagline: 'My strength-training app, self-hosted.',
    bodies: [
      { name: 'gym', primary: true, desc: 'SvelteKit PWA for logging sessions.' },
      { name: 'gym-planner', desc: 'AI session planner service.' },
      { name: 'gym-osrm', desc: 'OSRM routing engine.' },
    ],
  },
  {
    id: 'control', name: 'Control', kind: 'station', color: 0xcfd6de,
    tagline: 'Keeping the rest of it running.',
    bodies: [
      { name: 'serverdeck', primary: true, desc: 'Serverdeck, my root admin console: telemetry, Docker control and alerts.' },
      { name: 'serverdeck-docker-gateway', label: 'docker-gateway', desc: 'Allowlisted Docker API proxy for Serverdeck.' },
      { name: 'pihole', desc: 'Network-wide DNS ad blocking.' },
      { name: 'portainer', desc: 'Docker management UI.' },
      { name: 'homepage', desc: 'LAN start page.' },
      { name: 'actions-runner', process: true, desc: 'Self-hosted GitHub Actions runner that builds and deploys UCDFS.', link: 'https://github.com/swhelan123/ucdfs/actions', linkText: 'Actions' },
    ],
  },
];
let active = null; // one open tour at a time

export async function openFleet(launchEl) {
  if (active) return;
  active = new Fleet(launchEl);
  await active.open();
}

/* ------------------------------------------------------------------ */

class Fleet {
  constructor(launchEl) {
    this.launchEl = launchEl;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.index = -1;
    this.paused = false;
    this.dwellLeft = DWELL;
    this.tweens = [];
    this.listeners = [];
    this.muted = true;
    this.warp = 0;           // 0 cruise .. 1 hyperspace
    this.mouse = { x: 0, y: 0 };
  }

  /* ---------- lifecycle ---------- */

  async open() {
    await loadCss();
    this.scrollY = window.scrollY;
    this.buildDom();
    this.on(document, 'keydown', e => this.onKey(e));
    this.on(window, 'resize', () => this.resize());
    this.on(this.root, 'pointermove', e => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
    });

    // Dive: dim the page, then grow the black canvas out of the card.
    const r = this.launchEl.getBoundingClientRect();
    const inset = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 2px)`;
    this.root.style.clipPath = inset;
    document.documentElement.classList.add('fleet-open');
    requestAnimationFrame(() => {
      this.dim.classList.add('on');
      this.root.classList.add('opening');
      requestAnimationFrame(() => { this.root.style.clipPath = 'inset(0px 0px 0px 0px round 0px)'; });
    });

    const [data, three] = await Promise.all([loadData(), this.reduced ? Promise.resolve(null) : loadThree()]);
    this.data = data;
    this.THREE = three;
    if (three) {
      try { this.initGL(); } catch (err) { console.warn('fleet: WebGL unavailable', err); this.THREE = null; }
    }
    if (!this.THREE) this.root.classList.add('no-gl');

    this.fillHost();
    this.root.classList.add('ready');
    this.closeBtn.focus({ preventScroll: true });
    this.clock = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    setTimeout(() => this.goTo(0, { first: true }), this.reduced ? 50 : 650);
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    const r = this.launchEl.getBoundingClientRect();
    this.root.classList.remove('ready');
    this.root.style.clipPath = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 2px)`;
    this.dim.classList.remove('on');
    this.stopAudio();
    const done = () => {
      cancelAnimationFrame(this.raf);
      this.listeners.forEach(([t, ev, fn]) => t.removeEventListener(ev, fn));
      if (this.renderer) { this.renderer.dispose(); this.disposeScene(); }
      this.root.remove();
      this.dim.remove();
      document.documentElement.classList.remove('fleet-open');
      window.scrollTo({ top: this.scrollY, behavior: 'instant' });
      this.launchEl.focus({ preventScroll: true });
      active = null;
    };
    setTimeout(done, this.reduced ? 0 : 560);
  }

  on(target, ev, fn) { target.addEventListener(ev, fn); this.listeners.push([target, ev, fn]); }

  onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    else if (e.key === 'ArrowRight') this.goTo(Math.min(this.index + 1, SYSTEMS.length - 1));
    else if (e.key === 'ArrowLeft') this.goTo(Math.max(this.index - 1, 0));
    else if (e.key === ' ' && document.activeElement === this.root) { e.preventDefault(); this.togglePause(); }
    else if (e.key === 'Tab') this.trapFocus(e);
  }

  trapFocus(e) {
    const f = [...this.root.querySelectorAll('button, a[href]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- DOM: cockpit, HUD, panels ---------- */

  buildDom() {
    this.dim = el('div', 'fleet-dim');
    this.root = el('div', 'fleet');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Flight through my home server');
    this.root.tabIndex = -1;
    this.root.innerHTML = `
      <div class="fleet-space" aria-hidden="true"></div>
      <canvas class="fleet-canvas" aria-hidden="true"></canvas>
      <svg class="fleet-cockpit" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="fk-frame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#0b0f0d"/><stop offset="1" stop-color="#151c18"/>
          </linearGradient>
          <linearGradient id="fk-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#9fd3b4" stop-opacity=".05"/><stop offset=".5" stop-color="#9fd3b4" stop-opacity="0"/>
            <stop offset="1" stop-color="#9fd3b4" stop-opacity=".04"/>
          </linearGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#fk-glass)"/>
        <path fill="url(#fk-frame)" d="M0 0H1600V900H0Z M70 64 L1530 64 Q1560 64 1560 94 L1560 640 Q1560 690 1505 712 L1060 770 L540 770 L95 712 Q40 690 40 640 L40 94 Q40 64 70 64Z" fill-rule="evenodd"/>
        <path fill="#0b0f0d" d="M520 64 L548 64 L500 770 L470 770Z M1052 64 L1080 64 L1130 770 L1100 770Z" opacity=".9"/>
        <path fill="none" stroke="#2c4a3b" stroke-width="2" d="M70 64 L1530 64 Q1560 64 1560 94 L1560 640 Q1560 690 1505 712 L1060 770 L540 770 L95 712 Q40 690 40 640 L40 94 Q40 64 70 64Z"/>
        <path fill="#101613" d="M300 900 L380 800 L1220 800 L1300 900Z"/>
        <path fill="none" stroke="#2c4a3b" stroke-width="2" d="M380 800 L1220 800"/>
      </svg>
      <div class="fleet-labels" aria-hidden="true"></div>

      <header class="fleet-hud-top">
        <div class="fleet-ident">
          <span class="fleet-kicker"><span class="fleet-blink"></span>SW-01 · ${escapeHtml('homeserver')}</span>
          <h2 class="fleet-system-name">Spooling up…</h2>
          <p class="fleet-system-tag"></p>
        </div>
        <div class="fleet-controls">
          <span class="fleet-source" title="Where the numbers come from"></span>
          <button type="button" class="fleet-btn fleet-sound" aria-pressed="false" aria-label="Turn sound on">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="mute" d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="fleet-btn fleet-close" aria-label="Exit the tour (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
      </header>

      <aside class="fleet-panel" aria-live="polite"></aside>

      <footer class="fleet-hud-bottom">
        <dl class="fleet-telemetry"></dl>
        <nav class="fleet-map" aria-label="Jump to a system">
          <button type="button" class="fleet-btn fleet-pause" aria-label="Pause autopilot" aria-pressed="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="p" d="M8 6h3v12H8zM13 6h3v12h-3z" fill="currentColor"/><path class="r" d="M8 5l11 7-11 7z" fill="currentColor"/></svg>
          </button>
          <ol>${SYSTEMS.map((s, i) => `<li><button type="button" data-i="${i}" style="--c:#${s.color.toString(16).padStart(6, '0')}"><span>${String(i + 1).padStart(2, '0')}</span>${escapeHtml(s.name)}</button></li>`).join('')}</ol>
          <div class="fleet-progress"><i></i></div>
        </nav>
      </footer>
      <div class="fleet-end" hidden>
        <p class="fleet-kicker">End of tour</p>
        <h2></h2>
        <p class="fleet-end-sub"></p>
        <div><button type="button" class="fleet-cta" data-act="replay">Fly it again</button><button type="button" class="fleet-cta ghost" data-act="close">Back to the site</button></div>
      </div>`;
    document.body.append(this.dim, this.root);

    this.canvas = this.root.querySelector('.fleet-canvas');
    this.labelsEl = this.root.querySelector('.fleet-labels');
    this.panel = this.root.querySelector('.fleet-panel');
    this.nameEl = this.root.querySelector('.fleet-system-name');
    this.tagEl = this.root.querySelector('.fleet-system-tag');
    this.progress = this.root.querySelector('.fleet-progress i');
    this.closeBtn = this.root.querySelector('.fleet-close');
    this.soundBtn = this.root.querySelector('.fleet-sound');
    this.pauseBtn = this.root.querySelector('.fleet-pause');
    this.endEl = this.root.querySelector('.fleet-end');

    this.closeBtn.addEventListener('click', () => this.close());
    this.soundBtn.addEventListener('click', () => this.toggleSound());
    this.pauseBtn.addEventListener('click', () => this.togglePause());
    this.root.querySelectorAll('.fleet-map ol button').forEach(b =>
      b.addEventListener('click', () => { this.endEl.hidden = true; this.goTo(+b.dataset.i); }));
    this.endEl.addEventListener('click', e => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'replay') { this.endEl.hidden = true; this.paused = false; this.syncPause(); this.goTo(0); }
      if (act === 'close') this.close();
    });
  }

  fillHost() {
    const d = this.data, h = d.host;
    const shown = SYSTEMS.flatMap(s => s.bodies).filter(b => !b.process).length;
    const src = this.root.querySelector('.fleet-source');
    if (d.source === 'live') { src.textContent = 'Live'; src.classList.add('live'); }
    else src.textContent = `Snapshot · ${new Date(d.capturedAt).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })}`;
    this.root.querySelector('.fleet-telemetry').innerHTML = `
      <div><dt>Host</dt><dd>${escapeHtml(h.model)}</dd></div>
      <div><dt>Up</dt><dd>${fmtDuration(h.uptimeSeconds)}</dd></div>
      <div><dt>Load</dt><dd>${h.load.map(n => n.toFixed(2)).join(' ')}</dd></div>
      <div><dt>RAM</dt><dd>${(h.memUsedMiB / 1024).toFixed(1)} / ${(h.memTotalMiB / 1024).toFixed(1)} GiB</dd></div>
      <div><dt>Fleet</dt><dd>${h.containersRunning} running · ${shown} on this tour</dd></div>`;
    this.endEl.querySelector('h2').textContent = `${h.containersRunning} containers on one old laptop.`;
    this.endEl.querySelector('.fleet-end-sub').textContent =
      `${h.model}, ${h.cpu}, ${h.cores} cores, ${(h.memTotalMiB / 1024).toFixed(0)} GB of RAM. Up ${fmtDuration(h.uptimeSeconds)}.`;
  }

  renderPanel(sys) {
    const d = this.data;
    const ref = d.source === 'live' ? Date.now() : Date.parse(d.capturedAt);
    const rows = sys.bodies.map(b => {
      const c = d.containers[b.name];
      let state = 'up', meta = '';
      if (b.process) {
        const r = d.host.actionsRunner;
        state = r === 'online' ? 'up' : r === 'offline' ? 'down' : 'unknown';
        meta = `<span>host process</span><span>${r || 'status not reported'}</span>`;
      }
      else if (!c) { state = 'unknown'; meta = '<span>no data</span>'; }
      else {
        state = c.status !== 'running' ? 'down' : (c.health === 'unhealthy' ? 'warn' : 'up');
        const up = c.status === 'running' ? `up ${fmtDuration((ref - Date.parse(c.startedAt)) / 1000)}` : c.status;
        meta = `<span>${up}${c.health ? ` · ${c.health}` : ''}</span><span>CPU ${c.cpu.toFixed(c.cpu < 1 ? 2 : 1)}%</span><span>${fmtMem(c.memMiB)}</span>`;
      }
      const link = b.link ? `<a href="${b.link}" target="_blank" rel="noopener">${escapeHtml(b.linkText || 'Open')} ↗</a>` : '';
      return `<li class="s-${state}"><div class="row"><i class="dot"></i><code>${escapeHtml(b.name)}</code>${link}</div>
        <div class="meta">${meta}</div><p>${escapeHtml(b.desc)}</p></li>`;
    }).join('');
    this.panel.innerHTML = `<p class="fleet-kicker">System ${String(SYSTEMS.indexOf(sys) + 1).padStart(2, '0')} / ${String(SYSTEMS.length).padStart(2, '0')}</p><ul>${rows}</ul>`;
    this.panel.style.setProperty('--c', `#${sys.color.toString(16).padStart(6, '0')}`);
  }

  /* ---------- navigation ---------- */

  goTo(i, { first = false } = {}) {
    if (this.closing || i === this.index && !first) return;
    const prev = this.index;
    this.index = i;
    this.dwellLeft = DWELL;
    const sys = SYSTEMS[i];
    this.root.querySelectorAll('.fleet-map ol button').forEach((b, j) => b.classList.toggle('on', j === i));
    this.root.querySelectorAll('.fleet-map ol button').forEach((b, j) => b.toggleAttribute('aria-current', j === i));

    this.panel.classList.remove('show');
    this.nameEl.classList.add('swap');
    const reveal = () => {
      this.nameEl.textContent = sys.name;
      this.tagEl.textContent = sys.tagline;
      this.nameEl.classList.remove('swap');
      this.renderPanel(sys);
      this.panel.classList.add('show');
      if (this.groups && this.index === i) this.groups[i].userData.labels.forEach(l => l.tag.classList.add('on'));
      this.blip();
    };

    if (!this.THREE) { setTimeout(reveal, 250); return; }

    const travel = first ? 1.2 : WARP;
    if (prev >= 0) this.leave(this.groups[prev], SYSTEMS[prev].kind);
    if (!first) this.warpSound(travel);
    this.tween(travel * 0.35, v => { this.warp = v; }, this.warp, first ? 0.35 : 1, easeInCubic);
    setTimeout(() => this.tween(travel * 0.65, v => { this.warp = v; }, this.warp, 0, easeOutCubic), travel * 350);
    this.arrive(this.groups[i], travel);
    setTimeout(reveal, travel * 750);
  }

  showEnd() {
    this.panel.classList.remove('show');
    this.endEl.hidden = false;
    this.endEl.querySelector('[data-act="replay"]').focus({ preventScroll: true });
  }

  togglePause() { this.paused = !this.paused; this.syncPause(); }
  syncPause() {
    this.pauseBtn.setAttribute('aria-pressed', String(this.paused));
    this.pauseBtn.setAttribute('aria-label', this.paused ? 'Resume autopilot' : 'Pause autopilot');
    this.root.classList.toggle('paused', this.paused);
  }

  /* ---------- main loop ---------- */

  loop(now) {
    const dt = Math.min((now - this.clock) / 1000, 0.05);
    this.clock = now;
    this.t = (this.t || 0) + dt;

    // tweens
    this.tweens = this.tweens.filter(tw => {
      tw.e += dt;
      const k = Math.min(tw.e / tw.d, 1);
      tw.set(tw.from + (tw.to - tw.from) * tw.ease(k));
      return k < 1;
    });

    // autopilot
    if (this.index >= 0 && !this.paused && this.endEl.hidden) {
      this.dwellLeft -= dt;
      this.progress.style.transform = `scaleX(${Math.max(0, 1 - this.dwellLeft / DWELL)})`;
      if (this.dwellLeft <= 0) { this.dwellLeft = DWELL; if (this.index < SYSTEMS.length - 1) this.goTo(this.index + 1); else this.showEnd(); }
    }

    if (this.THREE) this.renderGL(dt);
    this.updateEngine();
    this.raf = requestAnimationFrame(this.loop);
  }

  tween(d, set, from, to, ease = easeInOut) {
    if (this.reduced) { set(to); return; }
    this.tweens.push({ d, set, from, to, ease, e: 0 });
  }

  /* ---------- WebGL scene ---------- */

  initGL() {
    const T = this.THREE;
    const renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setClearColor(0x020403, 1);
    this.renderer = renderer;
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(0x020403, 90, 520);
    this.camera = new T.PerspectiveCamera(58, 1, 0.1, 1400);
    this.lightDir = new T.Vector3(-0.6, 0.45, 0.65).normalize();

    this.scene.add(new T.AmbientLight(0x8899aa, 0.35));
    const sun = new T.DirectionalLight(0xfff2dd, 1.6);
    sun.position.copy(this.lightDir).multiplyScalar(50);
    this.scene.add(sun);

    this.buildStars();
    this.groups = SYSTEMS.map(s => this.buildSystem(s));
    this.groups.forEach(g => { g.visible = false; this.scene.add(g); });
    this.resize();
  }

  buildStars() {
    const T = this.THREE;
    // far dust: static points on a big shell, gives depth when the camera sways
    const farN = 1800, far = new Float32Array(farN * 3);
    for (let i = 0; i < farN; i++) {
      const v = new T.Vector3().randomDirection().multiplyScalar(700 + Math.random() * 300);
      far.set([v.x, v.y, v.z], i * 3);
    }
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.BufferAttribute(far, 3));
    this.farStars = new T.Points(fg, new T.PointsMaterial({ color: 0xbfd2c8, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false }));
    this.scene.add(this.farStars);

    // streaks: each star is a line segment whose tail stretches with speed
    const N = 1400;
    this.streakN = N;
    this.streakPos = new Float32Array(N * 6);
    this.streakData = new Float32Array(N * 3); // x, y, z of head
    const col = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      this.respawn(i, -Math.random() * 700);
      const tint = Math.random();
      const c = tint < 0.15 ? [0.75, 1, 0.82] : tint < 0.3 ? [1, 0.86, 0.6] : [0.85, 0.92, 1];
      col.set([...c, ...c.map(x => x * 0.05)], i * 6);
    }
    const sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.BufferAttribute(this.streakPos, 3));
    sg.setAttribute('color', new T.BufferAttribute(col, 3));
    this.streaks = new T.LineSegments(sg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);
  }

  respawn(i, z) {
    const a = Math.random() * Math.PI * 2;
    const r = 8 + Math.pow(Math.random(), 0.6) * 160;
    this.streakData.set([Math.cos(a) * r, Math.sin(a) * r * 0.75, z], i * 3);
  }

  updateStars(dt) {
    const speed = 10 + this.warp * this.warp * 900;
    const trail = 0.25 + this.warp * this.warp * 55;
    const p = this.streakPos, d = this.streakData;
    for (let i = 0; i < this.streakN; i++) {
      let z = d[i * 3 + 2] + speed * dt;
      if (z > 4) { this.respawn(i, -700 + Math.random() * 60); z = d[i * 3 + 2]; }
      d[i * 3 + 2] = z;
      const x = d[i * 3], y = d[i * 3 + 1];
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
      p[i * 6 + 3] = x; p[i * 6 + 4] = y; p[i * 6 + 5] = z - trail;
    }
    this.streaks.geometry.attributes.position.needsUpdate = true;
  }

  planetMaterial(color, { cpu = 0, bands = 1, seed = 0 } = {}) {
    const T = this.THREE;
    return new T.ShaderMaterial({
      uniforms: {
        uColor: { value: new T.Color(color) },
        uLight: { value: this.lightDir },
        uTime: { value: 0 },
        uCpu: { value: Math.min(cpu / 8, 1) },
        uBands: { value: bands },
        uSeed: { value: seed },
      },
      vertexShader: `
        varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vWN;
        void main(){
          vP = position;
          vN = normalize(normalMatrix * normal);
          vWN = normalize(mat3(modelMatrix) * normal);
          vec4 mv = modelViewMatrix * vec4(position,1.);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform vec3 uLight; uniform float uTime; uniform float uCpu; uniform float uBands; uniform float uSeed;
        varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vWN;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)) + uSeed) * 43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p*=2.03; a*=.5; } return s; }
        void main(){
          vec3 p = normalize(vP);
          float warpN = fbm(p*2.2 + vec3(uTime*.015, 0., 0.));
          float band = sin((p.y*6.*uBands + warpN*3.))*.5+.5;
          float n = mix(fbm(p*3.5 + warpN), band, .45*uBands);
          vec3 base = mix(uColor*.36, uColor*1.3, n);
          base = mix(base, vec3(1.), smoothstep(.78,.95,n)*.18);
          float diff = max(dot(normalize(vWN), uLight), 0.);
          float rim = pow(1. - max(dot(vN, vV), 0.), 3.);
          vec3 col = base*(diff*1.05 + .07) + uColor*rim*(.55 + uCpu*.9);
          col += uColor * uCpu * .12 * (sin(uTime*2.)*.5+.5);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
  }

  atmosphere(radius, color, strength = 1) {
    const T = this.THREE;
    const m = new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(color) }, uK: { value: strength } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      // Back faces: dot(N,V) runs from about -0.53 at the planet's edge to 0 at the
      // halo's edge, so the glow is brightest against the planet and fades outward.
      fragmentShader: `uniform vec3 uColor; uniform float uK; varying vec3 vN; varying vec3 vV; void main(){ float d = clamp(-dot(vN, vV) / .55, 0., 1.); float i = pow(d, 2.6) * .6 * uK; gl_FragColor = vec4(uColor*i, i); }`,
      side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
    });
    return new T.Mesh(new T.SphereGeometry(radius * 1.18, 48, 32), m);
  }

  buildSystem(sys) {
    const T = this.THREE;
    const g = new T.Group();
    g.userData = { spinners: [], orbiters: [], labels: [], mats: [] };
    const metric = name => this.data.containers[name] || { cpu: 0, memMiB: 8 };
    const addLabel = (obj, b) => {
      const tag = el('div', 'fleet-label');
      tag.innerHTML = `<i></i>${escapeHtml(b.label || b.name)}`;
      this.labelsEl.append(tag);
      g.userData.labels.push({ obj, tag, offset: obj.userData.r || 1 });
    };
    const sphere = (r, color, b, opts) => {
      const mat = this.planetMaterial(color, opts);
      g.userData.mats.push(mat);
      const m = new T.Mesh(new T.SphereGeometry(r, 64, 40), mat);
      m.userData.r = r;
      return m;
    };
    const moonsAround = (centre, bodies, startR) => {
      bodies.forEach((b, k) => {
        const c = metric(b.name);
        const r = b.process ? 0.45 : clamp(0.38 + Math.sqrt(c.memMiB) / 22, 0.4, 1.2);
        let moon;
        if (b.process) {
          moon = new T.Mesh(new T.OctahedronGeometry(r), new T.MeshStandardMaterial({ color: 0xe8a33d, emissive: 0x6b4410, metalness: .4, roughness: .4 }));
          moon.userData.r = r;
        } else {
          moon = sphere(r, new T.Color(sys.color).lerp(new T.Color(0xffffff), 0.35 + k * 0.08), b, { cpu: c.cpu, bands: 0.4, seed: k * 3.1 });
        }
        const pivot = new T.Group();
        pivot.rotation.x = 0.35 - k * 0.22;
        pivot.rotation.z = 0.2 + k * 0.15;
        moon.position.x = startR + k * 1.7;
        pivot.add(moon);
        centre.add(pivot);
        g.userData.orbiters.push({ pivot, speed: 0.22 / (1 + k * 0.45), phase: k * 2.1 });
        addLabel(moon, b);
      });
    };

    const primaries = sys.bodies.filter(b => b.primary);
    const moons = sys.bodies.filter(b => !b.primary);

    if (sys.kind === 'gate') {
      const ring = new T.Group();
      const torus = new T.Mesh(new T.TorusGeometry(10, 0.7, 24, 120), new T.MeshStandardMaterial({ color: 0x2a3430, metalness: .8, roughness: .35 }));
      ring.add(torus);
      for (let k = 0; k < 9; k++) {
        const chev = new T.Mesh(new T.BoxGeometry(1.4, 0.9, 1.1), new T.MeshStandardMaterial({ color: 0x1a221e, emissive: sys.color, emissiveIntensity: 1.6 }));
        const a = (k / 9) * Math.PI * 2;
        chev.position.set(Math.cos(a) * 10, Math.sin(a) * 10, 0.2);
        chev.rotation.z = a;
        ring.add(chev);
        g.userData.mats.push(chev.material);
      }
      const veil = new T.Mesh(new T.CircleGeometry(9.3, 64), new T.MeshBasicMaterial({ color: sys.color, transparent: true, opacity: 0.08, blending: T.AdditiveBlending, depthWrite: false }));
      ring.add(veil);
      ring.userData.r = 10;
      g.add(ring);
      g.userData.spinners.push({ obj: ring, axis: 'z', speed: 0.12 });
      g.userData.gate = ring;
      g.userData.veil = veil;
      addLabel(torus, primaries[0]);
      torus.userData.r = 10.5;
    } else if (sys.kind === 'station') {
      const st = new T.Group();
      const metal = new T.MeshStandardMaterial({ color: sys.color, metalness: .75, roughness: .3 });
      const dark = new T.MeshStandardMaterial({ color: 0x2b3236, metalness: .6, roughness: .5 });
      st.add(new T.Mesh(new T.TorusGeometry(5.2, 0.55, 20, 96), metal));
      const hub = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 3.2, 32), dark);
      hub.rotation.x = Math.PI / 2;
      st.add(hub);
      for (let k = 0; k < 4; k++) {
        const sp = new T.Mesh(new T.BoxGeometry(0.25, 5, 0.25), metal);
        sp.rotation.z = (k / 4) * Math.PI;
        st.add(sp);
      }
      for (let k = 0; k < 12; k++) {
        const l = new T.Mesh(new T.SphereGeometry(0.12, 8, 8), new T.MeshBasicMaterial({ color: k % 3 ? 0x7fa86b : 0xe8a33d }));
        const a = (k / 12) * Math.PI * 2;
        l.position.set(Math.cos(a) * 5.2, Math.sin(a) * 5.2, 0.6);
        st.add(l);
        l.userData.blink = k;
      }
      st.rotation.x = -0.55;
      st.userData.r = 5.8;
      g.add(st);
      g.userData.spinners.push({ obj: st, axis: 'z', speed: 0.18 });
      g.userData.station = st;
      addLabel(hub, primaries[0]);
      hub.userData.r = 2.2;
      moonsAround(g, moons, 8.5);
    } else if (sys.kind === 'binary') {
      const pair = new T.Group();
      primaries.forEach((b, k) => {
        const c = metric(b.name);
        const r = k === 0 ? 3.4 : 2.8;
        const p = sphere(r, k === 0 ? sys.color : 0x6fb3e8, b, { cpu: c.cpu, bands: k ? 0.7 : 1, seed: 7 + k });
        p.add(this.atmosphere(r, k === 0 ? sys.color : 0x6fb3e8, 0.8));
        p.position.x = k === 0 ? -4.6 : 4.6;
        pair.add(p);
        g.userData.spinners.push({ obj: p, axis: 'y', speed: 0.12 + k * 0.05 });
        addLabel(p, b);
        if (k === 1) moonsAround(p, moons, 4.6);
      });
      g.add(pair);
      g.userData.orbiters.push({ pivot: pair, speed: 0.05, phase: 0 });
    } else {
      const b = primaries[0];
      const c = metric(b.name);
      const r = clamp(3.2 + Math.log2(1 + c.memMiB) * 0.28, 3.4, 5.6);
      const p = sphere(r, sys.color, b, { cpu: c.cpu, bands: sys.kind === 'ringed' ? 1 : 0.6, seed: SYSTEMS.indexOf(sys) * 1.7 });
      p.add(this.atmosphere(r, sys.color, 1));
      g.add(p);
      g.userData.spinners.push({ obj: p, axis: 'y', speed: 0.1 });
      addLabel(p, b);
      if (sys.kind === 'ringed') {
        const ringGeo = new T.RingGeometry(r * 1.35, r * 2.25, 128, 1);
        const ring = new T.Mesh(ringGeo, new T.ShaderMaterial({
          uniforms: { uColor: { value: new T.Color(sys.color) }, uIn: { value: r * 1.35 }, uOut: { value: r * 2.25 } },
          vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `uniform vec3 uColor; uniform float uIn; uniform float uOut; varying vec3 vP;
            void main(){ float t=(length(vP.xy)-uIn)/(uOut-uIn); float b=sin(t*48.)*.5+.5; float a=smoothstep(0.,.08,t)*smoothstep(1.,.85,t)*(.35+.4*b);
            gl_FragColor=vec4(mix(uColor, vec3(1.), .25)*a, a*.85); }`,
          side: T.DoubleSide, transparent: true, depthWrite: false,
        }));
        ring.rotation.x = Math.PI / 2.35;
        ring.rotation.y = 0.25;
        g.add(ring);
      }
      moonsAround(g, moons, r * (sys.kind === 'ringed' ? 2.7 : 1.9));
    }

    g.userData.homeX = sys.kind === 'gate' ? 0 : -5;
    return g;
  }

  arrive(g, travel) {
    g.visible = true;
    // portrait: centre the system and lift it above the bottom sheet
    g.position.set(this.narrow ? 0 : g.userData.homeX, this.narrow ? 7 : 0, -430);
    g.rotation.set(0.08, -0.5, 0);
    this.tween(travel * 0.95, v => { g.position.z = v; }, -430, -40, easeOutCubic);
    this.tween(travel * 1.3, v => { g.rotation.y = v; }, -0.5, 0, easeOutCubic);
  }

  leave(g, kind) {
    g.userData.labels.forEach(l => l.tag.classList.remove('on'));
    const z0 = g.position.z, x0 = g.position.x;
    if (kind === 'gate') {
      // fly straight through the ring
      this.tween(0.9, v => { g.position.z = v; }, z0, 30, easeInCubic);
    } else {
      this.tween(0.9, v => { g.position.x = v; }, x0, -95, easeInCubic);
      this.tween(0.9, v => { g.position.z = v; }, z0, 10, easeInCubic);
    }
    setTimeout(() => { if (SYSTEMS[this.index] && this.groups[this.index] !== g) g.visible = false; }, 950);
  }

  renderGL(dt) {
    const t = this.t;
    this.updateStars(dt);
    // gentle sway from the pointer, plus a shake in hyperspace
    const shake = this.warp * 0.25;
    this.camera.position.x += ((this.mouse.x * 2.2) - this.camera.position.x) * 0.04 + (Math.random() - .5) * shake;
    this.camera.position.y += ((-this.mouse.y * 1.4) - this.camera.position.y) * 0.04 + (Math.random() - .5) * shake;
    this.camera.lookAt(this.camera.position.x * 0.4, this.camera.position.y * 0.4, -60);
    this.camera.fov = 58 + this.warp * 14;
    this.camera.updateProjectionMatrix();
    this.farStars.rotation.z += dt * 0.004;

    const motion = this.reduced ? 0.2 : 1;
    this.groups.forEach(g => {
      if (!g.visible) return;
      const u = g.userData;
      u.spinners.forEach(s => { s.obj.rotation[s.axis] += s.speed * dt * motion; });
      u.orbiters.forEach(o => { o.pivot.rotation.y = o.phase + t * o.speed * motion; });
      u.mats.forEach(m => { if (m.uniforms) m.uniforms.uTime.value = t; else if (m.emissiveIntensity) m.emissiveIntensity = 1.2 + Math.sin(t * 3) * 0.5; });
      if (u.station) u.station.children.forEach(c => { if (c.userData.blink !== undefined) c.visible = Math.sin(t * 2.4 + c.userData.blink) > -0.2; });
      if (u.veil) u.veil.material.opacity = 0.06 + Math.sin(t * 1.7) * 0.03;
    });

    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  placeLabels() {
    const T = this.THREE, v = new T.Vector3(), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.groups.forEach(g => {
      if (!g.visible) return;
      g.userData.labels.forEach(({ obj, tag }) => {
        obj.getWorldPosition(v);
        const r = obj.userData.r || 1;
        v.y += r * 1.15;
        v.project(this.camera);
        const behind = v.z > 1;
        tag.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
        tag.classList.toggle('hide', behind || g.position.z < -200);
      });
    });
  }

  resize() {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // on narrow screens pull back so the system still fits above the bottom sheet
    this.narrow = w < h;
    this.camera.position.z = this.narrow ? 14 : 0;
    this.camera.updateProjectionMatrix();
  }

  disposeScene() {
    this.scene.traverse(o => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => m.dispose());
    });
  }

  /* ---------- sound (Web Audio, synthesised, starts muted) ---------- */

  toggleSound() {
    this.muted = !this.muted;
    this.soundBtn.setAttribute('aria-pressed', String(!this.muted));
    this.soundBtn.setAttribute('aria-label', this.muted ? 'Turn sound on' : 'Turn sound off');
    this.root.classList.toggle('sound-on', !this.muted);
    if (!this.muted) this.startAudio();
    else if (this.ac) this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.1);
  }

  startAudio() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain();
      this.master.gain.value = 0;
      this.master.connect(ac.destination);
      // engine: two detuned saws through a slow-moving low-pass
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.Q.value = 4;
      const eg = ac.createGain(); eg.gain.value = 0.16;
      [43.6, 44.1, 87.4].forEach((f, i) => {
        const o = ac.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
        o.connect(lp); o.start();
      });
      const lfo = ac.createOscillator(), lfoG = ac.createGain();
      lfo.frequency.value = 0.18; lfoG.gain.value = 40; lfo.connect(lfoG).connect(lp.frequency); lfo.start();
      lp.connect(eg).connect(this.master);
      this.engineFilter = lp;
      this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const ch = this.noise.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    this.ac.resume();
    this.master.gain.setTargetAtTime(0.55, this.ac.currentTime, 0.25);
  }

  stopAudio() {
    this.muted = true; // stop timers that fire after close from scheduling sounds
    if (!this.ac) return;
    this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.08);
    const ac = this.ac;
    setTimeout(() => ac.close(), 400);
  }

  updateEngine() {
    if (!this.ac || this.muted) return;
    this.engineFilter.frequency.setTargetAtTime(160 + this.warp * 900, this.ac.currentTime, 0.1);
  }

  warpSound(d) {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    // rising whine
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(620, t + d * 0.4);
    o.frequency.exponentialRampToValueAtTime(90, t + d);
    const of = ac.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 1800;
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.09, t + d * 0.35);
    og.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(of).connect(og).connect(this.master);
    o.start(t); o.stop(t + d + 0.05);
    // air rushing past
    const n = ac.createBufferSource(); n.buffer = this.noise;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + d * 0.45);
    bp.frequency.exponentialRampToValueAtTime(400, t + d);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.22, t + d * 0.4);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + d * 1.05);
    n.connect(bp).connect(ng).connect(this.master);
    n.start(t); n.stop(t + d * 1.1);
  }

  blip() {
    if (!this.ac || this.muted) return;
    const ac = this.ac, t = ac.currentTime;
    [0, 0.09].forEach((off, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = i ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.06, t + off + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.12);
      o.connect(g).connect(this.master);
      o.start(t + off); o.stop(t + off + 0.14);
    });
  }
}

/* ------------------------------------------------------------------ */

async function loadThree() {
  try { return await import(/* webpackIgnore: true */ THREE_URL); }
  catch (err) { console.warn('fleet: could not load Three.js', err); return null; }
}

async function loadData() {
  const get = async (url, ms) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  };
  if (FLEET_API) {
    try { const d = await get(FLEET_API, 2500); d.source = 'live'; return d; }
    catch (err) { console.info('fleet: live data unavailable, using snapshot'); }
  }
  return get(SNAPSHOT_URL, 8000);
}

function loadCss() {
  if (document.querySelector('link[data-fleet-css]')) return Promise.resolve();
  return new Promise(res => {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = CSS_URL; l.dataset.fleetCss = '';
    l.onload = l.onerror = res;
    document.head.append(l);
  });
}

function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function easeInOut(k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
function easeInCubic(k) { return k * k * k; }
function easeOutCubic(k) { return 1 - Math.pow(1 - k, 3); }
function fmtDuration(s) {
  s = Math.max(0, s);
  const d = s / 86400;
  if (d >= 14) return `${Math.floor(d / 7)} weeks`;
  if (d >= 1.5) return `${Math.round(d)} days`;
  if (s >= 3600) return `${Math.round(s / 3600)} h`;
  return `${Math.max(1, Math.round(s / 60))} min`;
}
function fmtMem(m) { return m >= 1024 ? `${(m / 1024).toFixed(1)} GiB` : m >= 10 ? `${Math.round(m)} MiB` : `${m.toFixed(1)} MiB`; }
