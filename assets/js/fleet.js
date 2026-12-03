// Fleet: a cinematic AAA 3D flight through the Docker containers on my home server.
// Loaded on demand from script.js when the Home Server card is clicked.
// Zero-dependency HDR post-processing (Karis mipmap bloom, anamorphic flare, ACES,
// warp radial blur) built directly on pinned Three.js 0.160.0.

import { CinemaPostFX } from './fleet/postfx.js?v=20261204a';
import { createSpaceEnvMap, buildSpaceEnvironment, buildSystemGroup } from './fleet/systems.js?v=20261204a';
import { FleetAudio } from './fleet/audio.js?v=20261204a';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const FLEET_API = 'https://fleet.shane-whelan.ie/v1/fleet';
const SNAPSHOT_URL = new URL('../data/fleet-snapshot.json?v=20261203', import.meta.url).href;
const CSS_URL = new URL('../css/fleet.css?v=20261204a', import.meta.url).href;

const DWELL = 9.0;      // seconds at each system on autopilot
const WARP = 1.75;      // seconds in hyperspace between systems

const SYSTEMS = [
  {
    id: 'gateway', name: 'The Gateway', kind: 'gate', color: 0x56d99c, nebula: 0x164a3a,
    sector: 'INGRESS · EDGE PROXY',
    tagline: 'Every request to *.shane-whelan.ie enters through this aperture.',
    camDist: 36,
    bodies: [
      { name: 'nginx-proxy-manager', primary: true, label: 'nginx', desc: "Reverse proxy and Let's Encrypt TLS for every public subdomain." },
    ],
  },
  {
    id: 'ucdfs', name: 'UCDFS', kind: 'planet', color: 0x32cf82, nebula: 0x0f4c3c,
    sector: 'SECTOR 02 · FORMULA STUDENT',
    tagline: "The team platform, and the race car's live telemetry relay.",
    camDist: 26,
    bodies: [
      { name: 'ucdfs-prod', primary: true, desc: 'The team platform in production at ucdfs.shane-whelan.ie.', link: 'https://github.com/swhelan123/ucdfs', linkText: 'Source' },
      { name: 'ucdfs-stage', desc: 'Staging. Tagged builds land here before an approval-gated release.' },
      { name: 'ucdfs-live', desc: 'Live telemetry relay: Teensy to Android bridge to driver dash and trackside.', link: 'https://github.com/swhelan123/ucdfs-live', linkText: 'Source' },
    ],
  },
  {
    id: 'overleaf', name: 'Overleaf', kind: 'ringed', color: 0xeca644, nebula: 0x4f2c12,
    sector: 'SECTOR 03 · TYPESETTING',
    tagline: 'Self-hosted LaTeX with the full TeX Live distribution.',
    camDist: 33,
    bodies: [
      { name: 'sharelatex', primary: true, label: 'overleaf', desc: 'The editor and compile server.' },
      { name: 'mongo', desc: 'Project database.' },
      { name: 'redis', desc: 'Sessions and cache.' },
    ],
  },
  {
    id: 'nextcloud', name: 'Nextcloud', kind: 'planet', color: 0x45a6f5, nebula: 0x0e335c,
    sector: 'SECTOR 04 · PRIVATE CLOUD',
    tagline: 'My own sovereign cloud for files, calendar and contacts.',
    camDist: 25,
    bodies: [
      { name: 'nextcloud', primary: true, desc: 'File sync and sharing.' },
      { name: 'nextcloud-db', desc: 'MariaDB behind it.' },
    ],
  },
  {
    id: 'ai', name: 'AI', kind: 'binary', color: 0xa27ef7, nebula: 0x2b165c,
    sector: 'SECTOR 05 · INFERENCE CLUSTER',
    tagline: 'Two self-hosted AI workspaces locked in binary orbit.',
    camDist: 34,
    bodies: [
      { name: 'open-webui', primary: true, desc: 'Chat UI for local and API models.' },
      { name: 'odysseus-odysseus-1', primary: true, label: 'odysseus', desc: 'Odysseus, an open-source self-hosted AI workspace.' },
      { name: 'odysseus-chromadb-1', label: 'chromadb', desc: 'Vector memory for Odysseus.' },
      { name: 'odysseus-searxng-1', label: 'searxng', desc: 'Private metasearch for its web search.' },
      { name: 'odysseus-ntfy-1', label: 'ntfy', desc: 'Push notifications for reminders.' },
    ],
  },
  {
    id: 'gym', name: 'Gym', kind: 'planet', color: 0xeb5e42, nebula: 0x521810,
    sector: 'SECTOR 06 · TRAINING ENGINE',
    tagline: 'My strength-training PWA, AI planner and routing engine.',
    camDist: 26,
    bodies: [
      { name: 'gym', primary: true, desc: 'SvelteKit PWA for logging sessions.' },
      { name: 'gym-planner', desc: 'AI session planner service.' },
      { name: 'gym-osrm', desc: 'OSRM routing engine.' },
    ],
  },
  {
    id: 'control', name: 'Control', kind: 'station', color: 0x8fd6e8, nebula: 0x16384a,
    sector: 'SECTOR 07 · COMMAND CITADEL',
    tagline: 'Root telemetry, DNS, container control and CI/CD.',
    camDist: 39,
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
    this.hudHidden = false;
    this.dwellLeft = DWELL;
    this.tweens = [];
    this.timers = [];
    this.listeners = [];
    this.audio = new FleetAudio();

    // Cinema & interactive orbit state
    this.warp = 0;           // 0 cruise .. 1 hyperspace
    this.flash = 0;          // arrival light flash
    this.mouse = { x: 0, y: 0 };
    this.orbit = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, zoom: 0, targetZoom: 0 };
    this.dragging = false;
    this.dragLast = { x: 0, y: 0 };
    this.hoveredContainer = null;
    this.targetNebula = null;
    this.targetAccent = null;
  }

  /* ---------- lifecycle ---------- */

  async open() {
    await loadCss();
    this.scrollY = window.scrollY;
    this.buildDom();
    this.bindEvents();

    // Dive transition: expand black cinema viewport smoothly out of the card
    const r = this.launchEl.getBoundingClientRect();
    const inset = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 4px)`;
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
      try { this.initGL(); }
      catch (err) { console.warn('fleet: WebGL unavailable', err); this.THREE = null; }
    }
    if (!this.THREE) this.root.classList.add('no-gl');

    this.fillHost();
    this.root.classList.add('ready');
    this.closeBtn.focus({ preventScroll: true });
    this.clock = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.later(() => this.goTo(0, { first: true }), this.reduced ? 50 : 600);
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const r = this.launchEl.getBoundingClientRect();
    this.root.classList.remove('ready');
    this.root.style.clipPath = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 4px)`;
    this.dim.classList.remove('on');
    this.audio.dispose();

    const done = () => {
      cancelAnimationFrame(this.raf);
      this.listeners.forEach(([t, ev, fn, opts]) => t.removeEventListener(ev, fn, opts));
      if (this.postfx) this.postfx.dispose();
      if (this.envRT) this.envRT.dispose();
      if (this.renderer) { this.disposeScene(); this.renderer.dispose(); }
      this.root.remove();
      this.dim.remove();
      document.documentElement.classList.remove('fleet-open');
      window.scrollTo({ top: this.scrollY, behavior: 'instant' });
      this.launchEl.focus({ preventScroll: true });
      active = null;
    };
    setTimeout(done, this.reduced ? 0 : 540);
  }

  later(fn, ms) {
    const id = setTimeout(() => { if (!this.closing) fn(); }, ms);
    this.timers.push(id);
    return id;
  }

  on(target, ev, fn, opts) {
    target.addEventListener(ev, fn, opts);
    this.listeners.push([target, ev, fn, opts]);
  }

  bindEvents() {
    this.on(document, 'keydown', e => this.onKey(e));
    this.on(window, 'resize', () => this.resize());

    // Pointer parallax & drag-to-orbit on space canvas
    this.on(this.root, 'pointermove', e => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
      if (this.dragging) {
        const dx = e.clientX - this.dragLast.x;
        const dy = e.clientY - this.dragLast.y;
        this.dragLast.x = e.clientX;
        this.dragLast.y = e.clientY;
        this.orbit.targetYaw = clamp(this.orbit.targetYaw - dx * 0.0055, -1.35, 1.35);
        this.orbit.targetPitch = clamp(this.orbit.targetPitch - dy * 0.0042, -0.68, 0.68);
        this.dwellLeft = Math.max(this.dwellLeft, 4.5); // don't jump away while user is inspecting!
      }
    });

    this.on(this.canvas, 'pointerdown', e => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragLast.x = e.clientX;
      this.dragLast.y = e.clientY;
      this.root.classList.add('dragging');
      this.canvas.setPointerCapture?.(e.pointerId);
    });

    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.root.classList.remove('dragging');
    };
    this.on(window, 'pointerup', endDrag);
    this.on(window, 'pointercancel', endDrag);

    this.on(this.canvas, 'dblclick', () => {
      this.orbit.targetYaw = 0;
      this.orbit.targetPitch = 0;
      this.orbit.targetZoom = 0;
    });

    this.on(this.root, 'wheel', e => {
      if (e.target.closest('.fleet-panel')) return;
      e.preventDefault();
      this.orbit.targetZoom = clamp(this.orbit.targetZoom + e.deltaY * 0.015, -9, 12);
      this.dwellLeft = Math.max(this.dwellLeft, 4.0);
    }, { passive: false });
  }

  onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    else if (e.key === 'ArrowRight') { this.endEl.hidden = true; this.goTo((this.index + 1) % SYSTEMS.length); }
    else if (e.key === 'ArrowLeft') { this.endEl.hidden = true; this.goTo((this.index - 1 + SYSTEMS.length) % SYSTEMS.length); }
    else if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); this.togglePause(); }
    else if (e.key === 'h' || e.key === 'H') { this.toggleHud(); }
    else if (e.key === 'm' || e.key === 'M') { this.toggleSound(); }
    else if (e.key >= '1' && e.key <= String(SYSTEMS.length)) {
      this.endEl.hidden = true;
      this.goTo(Number(e.key) - 1);
    }
    else if (e.key === 'Tab') this.trapFocus(e);
  }

  trapFocus(e) {
    const f = [...this.root.querySelectorAll('button, a[href]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- DOM: full-bleed cinema viewport + glassmorphic HUD ---------- */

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
      <div class="fleet-frame" aria-hidden="true">
        <i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>
      </div>
      <div class="fleet-labels" aria-hidden="true"></div>

      <header class="fleet-hud-top">
        <div class="fleet-ident">
          <div class="fleet-eyebrow">
            <span class="fleet-kicker"><span class="fleet-blink"></span>SW-01 · <span class="fleet-sector">INITIALISING</span></span>
            <span class="fleet-source" title="Where the metrics come from"></span>
          </div>
          <h2 class="fleet-system-name">Spooling up…</h2>
          <p class="fleet-system-tag"></p>
        </div>
        <div class="fleet-controls">
          <button type="button" class="fleet-btn fleet-hud-toggle" aria-pressed="false" aria-label="Hide interface for pure cinema view (H)" title="Cinema mode (H)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
          </button>
          <button type="button" class="fleet-btn fleet-sound" aria-pressed="false" aria-label="Turn sound on (M)" title="Toggle audio (M)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/><path class="mute" d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="fleet-btn fleet-close" aria-label="Exit the tour (Esc)" title="Exit (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
        </div>
      </header>

      <aside class="fleet-panel" aria-live="polite"></aside>

      <footer class="fleet-hud-bottom">
        <div class="fleet-meta-row">
          <dl class="fleet-telemetry"></dl>
          <span class="fleet-hint">Drag to orbit · Scroll to zoom · H cinema</span>
        </div>
        <nav class="fleet-map" aria-label="Jump to a system">
          <button type="button" class="fleet-btn fleet-pause" aria-label="Pause autopilot (Space)" aria-pressed="false" title="Pause / Resume (Space)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="p" d="M8 6h3v12H8zM13 6h3v12h-3z" fill="currentColor"/><path class="r" d="M8 5l11 7-11 7z" fill="currentColor"/></svg>
          </button>
          <button type="button" class="fleet-btn fleet-nav-step" data-step="-1" aria-label="Previous system" title="Previous (←)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <ol>${SYSTEMS.map((s, i) => `<li><button type="button" data-i="${i}" style="--c:#${s.color.toString(16).padStart(6, '0')}"><span>${String(i + 1).padStart(2, '0')}</span>${escapeHtml(s.name)}</button></li>`).join('')}</ol>
          <button type="button" class="fleet-btn fleet-nav-step" data-step="1" aria-label="Next system" title="Next (→)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <div class="fleet-progress"><i></i></div>
        </nav>
      </footer>

      <div class="fleet-end" hidden>
        <p class="fleet-kicker">End of Tour · SW-01</p>
        <h2></h2>
        <p class="fleet-end-sub"></p>
        <div class="fleet-end-actions">
          <button type="button" class="fleet-cta" data-act="replay">Fly it again</button>
          <button type="button" class="fleet-cta ghost" data-act="close">Back to portfolio</button>
        </div>
      </div>`;

    document.body.append(this.dim, this.root);

    this.canvas = this.root.querySelector('.fleet-canvas');
    this.labelsEl = this.root.querySelector('.fleet-labels');
    this.panel = this.root.querySelector('.fleet-panel');
    this.sectorEl = this.root.querySelector('.fleet-sector');
    this.nameEl = this.root.querySelector('.fleet-system-name');
    this.tagEl = this.root.querySelector('.fleet-system-tag');
    this.progress = this.root.querySelector('.fleet-progress i');
    this.closeBtn = this.root.querySelector('.fleet-close');
    this.soundBtn = this.root.querySelector('.fleet-sound');
    this.hudBtn = this.root.querySelector('.fleet-hud-toggle');
    this.pauseBtn = this.root.querySelector('.fleet-pause');
    this.endEl = this.root.querySelector('.fleet-end');

    this.closeBtn.addEventListener('click', () => this.close());
    this.soundBtn.addEventListener('click', () => this.toggleSound());
    this.hudBtn.addEventListener('click', () => this.toggleHud());
    this.pauseBtn.addEventListener('click', () => this.togglePause());

    this.root.querySelectorAll('.fleet-nav-step').forEach(b =>
      b.addEventListener('click', () => {
        this.endEl.hidden = true;
        this.audio.playTick();
        const step = Number(b.dataset.step);
        this.goTo((this.index + step + SYSTEMS.length) % SYSTEMS.length);
      })
    );

    this.root.querySelectorAll('.fleet-map ol button').forEach(b =>
      b.addEventListener('click', () => {
        this.endEl.hidden = true;
        this.audio.playTick();
        this.goTo(+b.dataset.i);
      })
    );

    this.endEl.addEventListener('click', e => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'replay') {
        this.endEl.hidden = true;
        this.paused = false;
        this.syncPause();
        this.goTo(0);
      }
      if (act === 'close') this.close();
    });
  }

  fillHost() {
    const d = this.data, h = d.host;
    const shown = SYSTEMS.flatMap(s => s.bodies).filter(b => !b.process).length;
    const src = this.root.querySelector('.fleet-source');
    if (d.source === 'live') {
      src.textContent = 'Live Telemetry';
      src.classList.add('live');
    } else {
      src.textContent = `Snapshot · ${new Date(d.capturedAt).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })}`;
    }

    this.root.querySelector('.fleet-telemetry').innerHTML = `
      <div><dt>Host</dt><dd>${escapeHtml(h.model)}</dd></div>
      <div><dt>Uptime</dt><dd>${fmtDuration(h.uptimeSeconds)}</dd></div>
      <div><dt>Load</dt><dd>${h.load.map(n => n.toFixed(2)).join(' · ')}</dd></div>
      <div><dt>RAM</dt><dd>${(h.memUsedMiB / 1024).toFixed(1)} / ${(h.memTotalMiB / 1024).toFixed(1)} GiB</dd></div>
      <div><dt>Fleet</dt><dd>${h.containersRunning} running · ${shown} charted</dd></div>`;

    this.endEl.querySelector('h2').textContent = `${h.containersRunning} containers on one old laptop.`;
    this.endEl.querySelector('.fleet-end-sub').textContent =
      `${h.model} · ${h.cpu} (${h.cores} cores) · ${(h.memTotalMiB / 1024).toFixed(0)} GB RAM · Up ${fmtDuration(h.uptimeSeconds)}.`;
  }

  renderPanel(sys) {
    const d = this.data;
    const ref = d.source === 'live' ? Date.now() : Date.parse(d.capturedAt);
    const accentHex = `#${sys.color.toString(16).padStart(6, '0')}`;

    const rows = sys.bodies.map(b => {
      const c = d.containers[b.name];
      let state = 'up', meta = '', cpuPct = 0;
      if (b.process) {
        const r = d.host.actionsRunner;
        state = r === 'online' ? 'up' : r === 'offline' ? 'down' : 'unknown';
        meta = `<span>host process</span><span>${escapeHtml(r || 'status not reported')}</span>`;
      } else if (!c) {
        state = 'unknown';
        meta = '<span>no data</span>';
      } else {
        state = c.status !== 'running' ? 'down' : (c.health === 'unhealthy' ? 'warn' : 'up');
        const up = c.status === 'running' ? `up ${fmtDuration((ref - Date.parse(c.startedAt)) / 1000)}` : c.status;
        cpuPct = clamp(c.cpu * 8, 2, 100);
        meta = `<span>${up}${c.health ? ` · ${escapeHtml(c.health)}` : ''}</span><span>CPU ${c.cpu.toFixed(c.cpu < 1 ? 2 : 1)}%</span><span>${fmtMem(c.memMiB)}</span>`;
      }
      const link = b.link ? `<a href="${b.link}" target="_blank" rel="noopener">${escapeHtml(b.linkText || 'Open')} ↗</a>` : '';
      const bar = !b.process && c ? `<div class="cpu-bar" aria-hidden="true"><i style="width:${cpuPct.toFixed(0)}%"></i></div>` : '';
      return `<li class="s-${state}" data-body="${escapeHtml(b.name)}">
        <div class="row"><i class="dot"></i><code>${escapeHtml(b.name)}</code>${link}</div>
        <div class="meta">${meta}</div>
        ${bar}
        <p>${escapeHtml(b.desc)}</p>
      </li>`;
    }).join('');

    this.panel.innerHTML = `
      <div class="fleet-panel-head">
        <p class="fleet-kicker">System ${String(SYSTEMS.indexOf(sys) + 1).padStart(2, '0')} / ${String(SYSTEMS.length).padStart(2, '0')}</p>
        <span class="fleet-count">${sys.bodies.length} ${sys.bodies.length === 1 ? 'node' : 'nodes'}</span>
      </div>
      <ul>${rows}</ul>`;

    this.panel.style.setProperty('--c', accentHex);
    this.root.style.setProperty('--accent', accentHex);

    // Wire hover-to-highlight between telemetry rows and 3D space callouts
    this.panel.querySelectorAll('li[data-body]').forEach(li => {
      li.addEventListener('pointerenter', () => this.setHighlight(li.dataset.body));
      li.addEventListener('pointerleave', () => this.setHighlight(null));
    });
  }

  setHighlight(bodyName) {
    this.hoveredContainer = bodyName;
    if (!this.groups || this.index < 0) return;
    const labels = this.groups[this.index].userData.labels;
    labels.forEach(l => {
      l.tag.classList.toggle('hi', bodyName !== null && l.name === bodyName);
      l.tag.classList.toggle('dim', bodyName !== null && l.name !== bodyName);
    });
  }

  /* ---------- navigation ---------- */

  goTo(i, { first = false } = {}) {
    if (this.closing || (i === this.index && !first)) return;
    const prev = this.index;
    this.index = i;
    this.dwellLeft = DWELL;
    const sys = SYSTEMS[i];

    // Smoothly reset manual orbit offset on jump so the new system frames heroically
    this.orbit.targetYaw = 0;
    this.orbit.targetPitch = 0;
    this.orbit.targetZoom = 0;

    this.root.querySelectorAll('.fleet-map ol button').forEach((b, j) => {
      b.classList.toggle('on', j === i);
      b.toggleAttribute('aria-current', j === i);
    });

    this.panel.classList.remove('show');
    this.nameEl.classList.add('swap');
    this.tagEl.classList.add('swap');

    const reveal = () => {
      if (this.index !== i) return;
      this.sectorEl.textContent = sys.sector;
      this.nameEl.textContent = sys.name;
      this.tagEl.textContent = sys.tagline;
      this.nameEl.classList.remove('swap');
      this.tagEl.classList.remove('swap');
      this.renderPanel(sys);
      this.panel.classList.add('show');
      if (this.groups) this.groups[i].userData.labels.forEach(l => l.tag.classList.add('on'));
      this.audio.playArrival(i);
    };

    if (!this.THREE) { this.later(reveal, 220); return; }

    // Smoothly shift skybox nebula tint & post-FX accent color toward new sector
    this.targetNebula.setHex(sys.nebula);
    this.targetAccent.setHex(sys.color);

    const travel = first ? 1.25 : WARP;
    if (prev >= 0) this.leave(this.groups[prev], SYSTEMS[prev].kind);
    if (!first) this.audio.playWarp(travel);

    // Hyperspace ramp-up -> peak -> crisp exit with subtle focused arrival burst
    this.tween(travel * 0.36, v => { this.warp = v; }, this.warp, first ? 0.35 : 1.0, easeInCubic);
    this.later(() => {
      this.tween(travel * 0.64, v => { this.warp = v; }, this.warp, 0, easeOutCubic);
    }, travel * 360);
    if (!first) {
      this.later(() => {
        this.tween(0.16, v => { this.flash = v; }, 0, 0.34, easeOutCubic);
        this.later(() => this.tween(0.65, v => { this.flash = v; }, this.flash, 0, easeOutCubic), 160);
      }, travel * 660);
    }

    this.arrive(this.groups[i], sys, travel);
    this.later(reveal, travel * 740);
  }

  showEnd() {
    this.panel.classList.remove('show');
    this.endEl.hidden = false;
    this.endEl.querySelector('[data-act="replay"]').focus({ preventScroll: true });
  }

  togglePause() {
    this.paused = !this.paused;
    this.syncPause();
    this.audio.playTick();
  }

  syncPause() {
    this.pauseBtn.setAttribute('aria-pressed', String(this.paused));
    this.pauseBtn.setAttribute('aria-label', this.paused ? 'Resume autopilot' : 'Pause autopilot');
    this.root.classList.toggle('paused', this.paused);
  }

  toggleHud() {
    this.hudHidden = !this.hudHidden;
    this.root.classList.toggle('hud-hidden', this.hudHidden);
    this.hudBtn.setAttribute('aria-pressed', String(this.hudHidden));
    this.audio.playTick();
  }

  toggleSound() {
    const nextMuted = !this.audio.muted;
    this.audio.setMuted(nextMuted);
    this.soundBtn.setAttribute('aria-pressed', String(!nextMuted));
    this.soundBtn.setAttribute('aria-label', nextMuted ? 'Turn sound on (M)' : 'Turn sound off (M)');
    this.root.classList.toggle('sound-on', !nextMuted);
  }

  /* ---------- main loop ---------- */

  loop(now) {
    const dt = Math.min((now - this.clock) / 1000, 0.05);
    this.clock = now;
    this.t = (this.t || 0) + dt;

    // Active tweens
    this.tweens = this.tweens.filter(tw => {
      tw.e += dt;
      const k = Math.min(tw.e / tw.d, 1);
      tw.set(tw.from + (tw.to - tw.from) * tw.ease(k));
      return k < 1;
    });

    // Autopilot dwell progression
    if (this.index >= 0 && !this.paused && !this.dragging && this.endEl.hidden) {
      this.dwellLeft -= dt;
      this.progress.style.transform = `scaleX(${Math.max(0, 1 - this.dwellLeft / DWELL)})`;
      if (this.dwellLeft <= 0) {
        this.dwellLeft = DWELL;
        if (this.index < SYSTEMS.length - 1) this.goTo(this.index + 1);
        else this.showEnd();
      }
    }

    if (this.THREE) this.renderGL(dt);
    this.audio.updateWarp(this.warp);
    this.raf = requestAnimationFrame(this.loop);
  }

  tween(d, set, from, to, ease = easeInOut) {
    if (this.reduced) { set(to); return; }
    this.tweens.push({ d, set, from, to, ease, e: 0 });
  }

  /* ---------- WebGL HDR Cinema Scene ---------- */

  initGL() {
    const T = this.THREE;
    const renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: false, // MSAA handled inside HDR WebGLRenderTarget in CinemaPostFX
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.dpr = Math.min(devicePixelRatio || 1, 1.85);
    renderer.setPixelRatio(this.dpr);
    renderer.setClearColor(0x010205, 1);
    renderer.outputColorSpace = T.LinearSRGBColorSpace; // PostFX outputs exact ACES + sRGB
    renderer.toneMapping = T.NoToneMapping;
    this.renderer = renderer;

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(50, 1, 0.2, 2200);
    this.lightDir = new T.Vector3(-0.68, 0.34, 0.65).normalize();

    // Procedural space PMREM reflections for gleaming metallic hulls, solar arrays & gold foil
    this.envRT = createSpaceEnvMap(T, renderer);
    this.scene.environment = this.envRT.texture;

    // Physically balanced 3-point space lighting for PBR structures (Gateway, Citadel, Satellites)
    const sunLight = new T.DirectionalLight(0xfff1dc, 3.2);
    sunLight.position.copy(this.lightDir).multiplyScalar(120);
    this.scene.add(sunLight);

    const rimLight = new T.DirectionalLight(0x52a6e8, 0.85);
    rimLight.position.set(80, -35, -90);
    this.scene.add(rimLight);

    const hemiLight = new T.HemisphereLight(0x4c789c, 0x101822, 0.42);
    this.scene.add(hemiLight);

    // Space environment (skybox, sun corona, twinkling stars, parallax dust, streaks, warp tunnel)
    this.env = buildSpaceEnvironment(T, this.scene, this.lightDir, this.dpr);
    this.targetNebula = new T.Color(SYSTEMS[0].nebula);
    this.targetAccent = new T.Color(SYSTEMS[0].color);
    this.currentAccent = new T.Color(SYSTEMS[0].color);

    // Build all 7 bespoke sculpted systems
    const addLabel = (group, obj, body) => {
      const tag = el('button', 'fleet-label');
      tag.type = 'button';
      tag.innerHTML = `<span class="dot"></span><span class="lbl">${escapeHtml(body.label || body.name)}</span>`;
      tag.addEventListener('pointerenter', () => this.setHighlight(body.name));
      tag.addEventListener('pointerleave', () => this.setHighlight(null));
      this.labelsEl.append(tag);
      group.userData.labels.push({ obj, tag, name: body.name });
    };

    this.groups = SYSTEMS.map((s, idx) => buildSystemGroup(T, s, idx, this.data, this.lightDir, addLabel));
    this.groups.forEach(g => { g.visible = false; this.scene.add(g); });

    // Custom zero-dependency HDR Bloom + Anamorphic + ACES PostFX pipeline
    this.postfx = new CinemaPostFX(T, renderer);
    this.resize();
  }

  arrive(g, sys, travel) {
    g.visible = true;
    const targetZ = -(sys.camDist || 28);
    const targetX = this.narrow ? 0 : g.userData.homeX;
    const targetY = this.narrow ? 4.5 : 0.2;
    g.position.set(targetX, targetY, -390);
    g.rotation.set(0.06, -0.45, 0);
    this.tween(travel * 0.96, v => { g.position.z = v; }, -390, targetZ, easeOutQuart);
    this.tween(travel * 1.35, v => { g.rotation.y = v; }, -0.45, 0, easeOutCubic);
  }

  leave(g, kind) {
    g.userData.labels.forEach(l => l.tag.classList.remove('on', 'hi', 'dim'));
    const z0 = g.position.z;
    const x0 = g.position.x;
    if (kind === 'gate') {
      // Fly straight through the shimmering jump-gate event horizon!
      this.tween(0.85, v => { g.position.z = v; }, z0, 32, easeInCubic);
    } else {
      this.tween(0.85, v => { g.position.x = v; }, x0, x0 - 72, easeInCubic);
      this.tween(0.85, v => { g.position.z = v; }, z0, 14, easeInCubic);
    }
    this.later(() => {
      if (SYSTEMS[this.index] && this.groups[this.index] !== g) g.visible = false;
    }, 920);
  }

  updateSpaceEnv(dt) {
    const e = this.env;
    const t = this.t;
    const w2 = this.warp * this.warp;

    // Smoothly blend galactic skybox nebula palette toward active sector
    e.skyMat.uniforms.uTime.value = t;
    e.skyMat.uniforms.uTint.value.lerp(this.targetNebula, Math.min(dt * 1.8, 1));
    this.currentAccent.lerp(this.targetAccent, Math.min(dt * 2.2, 1));
    e.skyMat.uniforms.uAccent.value.copy(this.currentAccent);

    // Sun corona faces camera & shimmers
    e.sunCoronaMat.uniforms.uTime.value = t;
    e.sunSprite.lookAt(this.camera.position);

    // Background stars twinkle & slowly drift
    e.starMat.uniforms.uTime.value = t;
    e.farStars.rotation.y += dt * 0.0025;
    e.farStars.rotation.z += dt * 0.0018;

    // Close-range illuminated space dust motes drift softly past camera
    e.dustMat.uniforms.uTime.value = t;
    const dustSpeed = 2.4 + w2 * 140;
    const dp = e.dustPos;
    for (let i = 0; i < e.dustN; i++) {
      dp[i * 3 + 2] += dustSpeed * dt;
      if (dp[i * 3 + 2] > 18) {
        dp[i * 3] = (Math.random() - 0.5) * 90;
        dp[i * 3 + 1] = (Math.random() - 0.5) * 60;
        dp[i * 3 + 2] = -102;
      }
    }
    e.dustPoints.geometry.attributes.position.needsUpdate = true;

    // Hyperspace velocity star streaks
    const speed = 14 + w2 * 1050;
    const trail = 0.2 + w2 * 64;
    const p = e.streakPos, d = e.streakData;
    for (let i = 0; i < e.streakN; i++) {
      let z = d[i * 3 + 2] + speed * dt;
      if (z > 10) { e.respawnStreak(i, -680 + Math.random() * 60); z = d[i * 3 + 2]; }
      d[i * 3 + 2] = z;
      const x = d[i * 3], y = d[i * 3 + 1];
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
      p[i * 6 + 3] = x; p[i * 6 + 4] = y; p[i * 6 + 5] = z - trail;
    }
    e.streaks.geometry.attributes.position.needsUpdate = true;

    // Volumetric relativistic warp tunnel aligns with camera look direction
    e.tunnelMat.uniforms.uTime.value = t;
    e.tunnelMat.uniforms.uWarp.value = this.warp;
    e.tunnelMat.uniforms.uColorA.value.copy(this.currentAccent);
    e.warpTunnel.visible = this.warp > 0.008;
    if (e.warpTunnel.visible) {
      e.warpTunnel.position.copy(this.camera.position);
      e.warpTunnel.quaternion.copy(this.camera.quaternion);
      e.warpTunnel.translateZ(-95);
    }
  }

  renderGL(dt) {
    const t = this.t;
    const activeSys = SYSTEMS[this.index] || SYSTEMS[0];
    const activeGroup = this.groups[this.index];

    // Silky damped interactive orbit + subtle automatic cinematic flyby drift
    const damp = 1 - Math.exp(-dt * 5.5);
    this.orbit.yaw += (this.orbit.targetYaw - this.orbit.yaw) * damp;
    this.orbit.pitch += (this.orbit.targetPitch - this.orbit.pitch) * damp;
    this.orbit.zoom += (this.orbit.targetZoom - this.orbit.zoom) * damp;

    const autoYaw = Math.sin(t * 0.16) * 0.14;
    const autoPitch = Math.cos(t * 0.11) * 0.06;
    const totalYaw = this.orbit.yaw + autoYaw + this.mouse.x * 0.075;
    const totalPitch = clamp(this.orbit.pitch + autoPitch - this.mouse.y * 0.055, -0.75, 0.75);

    const pivotX = this.narrow ? 0 : (activeGroup ? activeGroup.userData.homeX : -4.2);
    const pivotY = this.narrow ? 4.5 : 0.2;
    const pivotZ = -(activeSys.camDist || 28);
    const baseDist = (activeSys.camDist || 28) + (this.narrow ? 12 : 0) + this.orbit.zoom;

    // Orbit camera cleanly around the active system pivot so sunlight sweeps across features!
    const shake = this.warp * this.warp * 0.28;
    const camX = pivotX + Math.sin(totalYaw) * Math.cos(totalPitch) * baseDist + (Math.random() - 0.5) * shake;
    const camY = pivotY + Math.sin(totalPitch) * baseDist + (Math.random() - 0.5) * shake;
    const camZ = pivotZ + Math.cos(totalYaw) * Math.cos(totalPitch) * baseDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(pivotX * 0.45, pivotY * 0.65, pivotZ);

    // Dynamic hyperspace FOV rush
    const targetFov = 50 + this.warp * this.warp * 34;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.updateSpaceEnv(dt);

    // Animate visible systems
    const motion = this.reduced ? 0.2 : 1;
    this.groups.forEach(g => {
      if (!g.visible) return;
      const u = g.userData;
      u.spinners.forEach(s => { s.obj.rotation[s.axis] += s.speed * dt * motion; });
      u.orbiters.forEach(o => { o.pivot.rotation.y = o.phase + t * o.speed * motion; });
      u.mats.forEach(m => { if (m.uniforms?.uTime) m.uniforms.uTime.value = t; });
      u.updaters.forEach(fn => fn(t, dt * motion));
    });

    // Render full HDR + Karis Bloom + Anamorphic Flare + ACES Filmic composite
    this.postfx.render(this.scene, this.camera, {
      warp: this.warp,
      flash: this.flash,
      time: t,
      accent: this.currentAccent,
    });

    this.placeLabels();
  }

  placeLabels() {
    if (this.hudHidden) return;
    const T = this.THREE;
    const v = this._tmpVec || (this._tmpVec = new T.Vector3());
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.groups.forEach(g => {
      if (!g.visible) return;
      g.userData.labels.forEach(({ obj, tag }) => {
        obj.getWorldPosition(v);
        const r = obj.userData.r || 1;
        v.y += r * 1.12;
        v.project(this.camera);
        const behind = v.z > 1 || v.z < -1;
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        tag.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        tag.classList.toggle('hide', behind || g.position.z < -180 || this.warp > 0.35);
      });
    });
  }

  resize() {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 1.85);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.narrow = w < h;
    this.camera.updateProjectionMatrix();
    if (this.postfx) this.postfx.setSize(w, h, this.dpr);
    if (this.env) {
      this.env.starMat.uniforms.uDpr.value = this.dpr;
      this.env.dustMat.uniforms.uDpr.value = this.dpr;
    }
  }

  disposeScene() {
    this.scene.traverse(o => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => m.dispose());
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
    catch (_) { console.info('fleet: live data unavailable, using snapshot'); }
  }
  return get(SNAPSHOT_URL, 8000);
}

function loadCss() {
  if (document.querySelector('link[data-fleet-css]')) return Promise.resolve();
  return new Promise(res => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = CSS_URL;
    l.dataset.fleetCss = '';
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
function easeOutQuart(k) { return 1 - Math.pow(1 - k, 4); }
function fmtDuration(s) {
  s = Math.max(0, s);
  const d = s / 86400;
  if (d >= 14) return `${Math.floor(d / 7)} weeks`;
  if (d >= 1.5) return `${Math.round(d)} days`;
  if (s >= 3600) return `${Math.round(s / 3600)} h`;
  return `${Math.max(1, Math.round(s / 60))} min`;
}
function fmtMem(m) { return m >= 1024 ? `${(m / 1024).toFixed(1)} GiB` : m >= 10 ? `${Math.round(m)} MiB` : `${m.toFixed(1)} MiB`; }
