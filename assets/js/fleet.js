// Fleet: an interactive LTT-style 8-act kinetic low-poly diorama film through
// the 34+ Docker containers running on an ASUS VivoBook E410MA home server.
// Scroll / trackpad scrub at your own pace, or hit Play for a seamless loop.

import { DioramaWorld, CHAPTERS } from './fleet/diorama.js?v=20261204b';
import { DioramaAudio } from './fleet/audio.js?v=20261204b';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const FLEET_API = 'https://fleet.shane-whelan.ie/v1/fleet';
const SNAPSHOT_URL = new URL('../data/fleet-snapshot.json?v=20261203', import.meta.url).href;
const CSS_URL = new URL('../css/fleet.css?v=20261204b', import.meta.url).href;

// Chapters whose background is sunlit / light-toned so HUD ink switches to dark editorial ink!
const LIGHT_ACTS = new Set([0, 1, 4, 7]);

const CONTAINER_META = {
  'nginx-proxy-manager': { desc: "Reverse proxy & Let's Encrypt TLS for *.shane-whelan.ie." },
  'ucdfs-live': { desc: 'Live race-car telemetry relay (Teensy -> Android -> dash).', link: 'https://github.com/swhelan123/ucdfs-live', linkText: 'Source' },
  'ucdfs-prod': { desc: 'Team platform in production at ucdfs.shane-whelan.ie.', link: 'https://github.com/swhelan123/ucdfs', linkText: 'Source' },
  'ucdfs-stage': { desc: 'Approval-gated staging environment for UCDFS.' },
  'sharelatex': { desc: 'Self-hosted Overleaf editor and full TeX Live compiler.' },
  'mongo': { desc: 'Document store for Overleaf projects.' },
  'redis': { desc: 'Real-time collaboration state & session cache.' },
  'nextcloud': { desc: 'Private cloud for files, calendar and contacts.' },
  'nextcloud-db': { desc: 'MariaDB backing Nextcloud.' },
  'open-webui': { desc: 'Chat interface for local and API language models.' },
  'odysseus-odysseus-1': { desc: 'Odysseus open-source self-hosted AI workspace.' },
  'odysseus-chromadb-1': { desc: 'Vector memory store for Odysseus.' },
  'odysseus-searxng-1': { desc: 'Private metasearch engine for AI web grounding.' },
  'odysseus-ntfy-1': { desc: 'Push notification broker for reminders.' },
  'gym': { desc: 'SvelteKit PWA for logging strength sessions.' },
  'gym-planner': { desc: 'AI progression & session planner service.' },
  'gym-osrm': { desc: 'Self-hosted OSRM routing engine.' },
  'serverdeck': { desc: 'Root admin console: telemetry, Docker control & alerts.' },
  'serverdeck-docker-gateway': { desc: 'Allowlisted read-only Docker socket proxy.' },
  'pihole': { desc: 'Network-wide DNS sinkhole & ad blocker.' },
  'portainer': { desc: 'Container management dashboard.' },
  'homepage': { desc: 'LAN start dashboard.' },
  'actions-runner': { process: true, desc: 'Self-hosted GitHub Actions runner deploying UCDFS.', link: 'https://github.com/swhelan123/ucdfs/actions', linkText: 'Actions' },
};

let active = null;

export async function openFleet(launchEl) {
  if (active) return;
  active = new DioramaPlayer(launchEl);
  await active.open();
}

/* ------------------------------------------------------------------ */

class DioramaPlayer {
  constructor(launchEl) {
    this.launchEl = launchEl;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.progress = 0;         // continuous smoothed timeline (unbounded, wraps mod 8)
    this.targetProgress = 0;   // scroll / scrub / autoplay target
    this.playing = false;      // starts in interactive scroll-scrub mode; Play button runs film!
    this.inspectorOpen = false;
    this.introOpen = 0;        // 0 -> 1 initial VivoBook lid-opening animation
    this.currentChapter = -1;
    this.mouse = { x: 0, y: 0 };
    this.touchY = null;
    this.scrubbing = false;
    this.listeners = [];
    this.audio = new DioramaAudio();
  }

  async open() {
    await loadCss();
    this.scrollY = window.scrollY;
    this.buildDom();
    this.bindEvents();

    // Expand cleanly from the Home Server card
    const r = this.launchEl.getBoundingClientRect();
    const inset = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 4px)`;
    this.root.style.clipPath = inset;
    document.documentElement.classList.add('fleet-open');
    requestAnimationFrame(() => {
      this.dim.classList.add('on');
      requestAnimationFrame(() => { this.root.style.clipPath = 'inset(0px 0px 0px 0px round 0px)'; });
    });

    const [data, three] = await Promise.all([loadData(), loadThree()]);
    this.data = data;
    this.THREE = three;

    if (three) {
      try { this.initGL(); }
      catch (err) { console.warn('fleet: WebGL unavailable', err); this.THREE = null; }
    }
    if (!this.THREE) this.root.classList.add('no-gl');

    this.fillHostBadge();
    this.syncChapterUI(0, true);
    this.root.classList.add('ready');
    this.closeBtn.focus({ preventScroll: true });

    this.clock = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    const r = this.launchEl.getBoundingClientRect();
    this.root.classList.remove('ready');
    this.root.style.clipPath = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 4px)`;
    this.dim.classList.remove('on');
    this.audio.dispose();

    setTimeout(() => {
      cancelAnimationFrame(this.raf);
      this.listeners.forEach(([t, ev, fn, opts]) => t.removeEventListener(ev, fn, opts));
      if (this.world) this.world.dispose();
      if (this.renderer) this.renderer.dispose();
      this.root.remove();
      this.dim.remove();
      document.documentElement.classList.remove('fleet-open');
      window.scrollTo({ top: this.scrollY, behavior: 'instant' });
      this.launchEl.focus({ preventScroll: true });
      active = null;
    }, this.reduced ? 0 : 520);
  }

  on(target, ev, fn, opts) {
    target.addEventListener(ev, fn, opts);
    this.listeners.push([target, ev, fn, opts]);
  }

  /* ---------- DOM ---------- */

  buildDom() {
    this.dim = el('div', 'fleet-dim');
    this.root = el('div', 'fleet is-light');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Interactive 3D journey through my home server');
    this.root.tabIndex = -1;

    this.root.innerHTML = `
      <canvas class="fleet-canvas" aria-hidden="true"></canvas>

      <header class="fleet-top">
        <div class="fleet-ident">
          <div class="fleet-eyebrow">
            <span class="fleet-kicker"><i class="fleet-dot"></i>ACT <span class="fleet-act-num">01</span> / 08 · VIVOBOOK E410MA</span>
            <span class="fleet-source"></span>
          </div>
          <h2 class="fleet-title">The Gateway</h2>
          <p class="fleet-caption"></p>
        </div>

        <div class="fleet-actions">
          <button type="button" class="fleet-inspect-btn" aria-expanded="false">
            <i class="live-led"></i>
            <span class="fleet-inspect-label">1 container</span>
          </button>
          <button type="button" class="fleet-icon-btn fleet-sound" aria-pressed="false" aria-label="Turn foley sound on (M)" title="Toggle foley sound (M)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="mute" d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="fleet-icon-btn fleet-close" aria-label="Exit (Esc)" title="Exit (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
          </button>
        </div>
      </header>

      <aside class="fleet-drawer" hidden aria-live="polite"></aside>

      <footer class="fleet-bottom">
        <div class="fleet-Cue">
          <span class="fleet-scroll-cue">↕ Scroll or drag timeline to morph scenes · Space to autoplay</span>
          <span class="fleet-host-summary"></span>
        </div>

        <div class="fleet-dock">
          <button type="button" class="fleet-play-btn" aria-pressed="false" aria-label="Play continuous film (Space)" title="Play / Pause film (Space)">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path class="play-ic" d="M8 5.5l11 6.5-11 6.5z" fill="currentColor"/>
              <path class="pause-ic" d="M7.5 6h3.2v12H7.5zM13.3 6h3.2v12h-3.2z" fill="currentColor"/>
            </svg>
            <span class="fleet-play-txt">Play</span>
          </button>

          <div class="fleet-timeline-wrap">
            <ol class="fleet-chapters" aria-label="Jump to an act">
              ${CHAPTERS.map((c, i) => `
                <li>
                  <button type="button" data-i="${i}" style="--c:${c.color}">
                    <span class="num">${c.act}</span>
                    <span class="lbl">${escapeHtml(c.name)}</span>
                  </button>
                </li>`).join('')}
            </ol>
            <div class="fleet-scrubber" role="slider" aria-label="Scene timeline" aria-valuemin="1" aria-valuemax="8" aria-valuenow="1" tabindex="0">
              <div class="fleet-scrubber-track"><i class="fleet-scrubber-fill"></i></div>
            </div>
          </div>
        </div>
      </footer>`;

    document.body.append(this.dim, this.root);

    this.canvas = this.root.querySelector('.fleet-canvas');
    this.actNumEl = this.root.querySelector('.fleet-act-num');
    this.titleEl = this.root.querySelector('.fleet-title');
    this.captionEl = this.root.querySelector('.fleet-caption');
    this.inspectBtn = this.root.querySelector('.fleet-inspect-btn');
    this.inspectLabel = this.root.querySelector('.fleet-inspect-label');
    this.drawer = this.root.querySelector('.fleet-drawer');
    this.playBtn = this.root.querySelector('.fleet-play-btn');
    this.playTxt = this.root.querySelector('.fleet-play-txt');
    this.soundBtn = this.root.querySelector('.fleet-sound');
    this.closeBtn = this.root.querySelector('.fleet-close');
    this.scrubber = this.root.querySelector('.fleet-scrubber');
    this.scrubberFill = this.root.querySelector('.fleet-scrubber-fill');
  }

  bindEvents() {
    this.on(document, 'keydown', e => this.onKey(e));
    this.on(window, 'resize', () => this.resize());

    this.on(this.root, 'pointermove', e => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
      if (this.scrubbing) this.scrubToClientX(e.clientX);
    });

    // Apple-style smooth wheel / trackpad scrubbing!
    this.on(this.root, 'wheel', e => {
      if (e.target.closest('.fleet-drawer')) return;
      e.preventDefault();
      // Pause autoplay when user grabs the wheel so they have direct physical control
      if (this.playing) this.setPlaying(false);
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      this.targetProgress += clamp(delta * 0.0018, -0.45, 0.45);
    }, { passive: false });

    // Touch swipe vertical/horizontal scrubbing on mobile
    this.on(this.canvas, 'touchstart', e => {
      if (e.touches.length === 1) {
        this.touchY = e.touches[0].clientY;
        if (this.playing) this.setPlaying(false);
      }
    }, { passive: true });

    this.on(this.canvas, 'touchmove', e => {
      if (this.touchY === null || !e.touches.length) return;
      const y = e.touches[0].clientY;
      const dy = this.touchY - y;
      this.touchY = y;
      this.targetProgress += clamp(dy * 0.006, -0.35, 0.35);
    }, { passive: true });

    this.on(this.canvas, 'touchend', () => { this.touchY = null; }, { passive: true });

    // Scrubber bar click & drag
    this.on(this.scrubber, 'pointerdown', e => {
      this.scrubbing = true;
      if (this.playing) this.setPlaying(false);
      this.scrubToClientX(e.clientX);
      this.scrubber.setPointerCapture?.(e.pointerId);
    });
    const endScrub = () => { this.scrubbing = false; };
    this.on(window, 'pointerup', endScrub);
    this.on(window, 'pointercancel', endScrub);

    // Chapter pills jump smoothlyalong shortest forward/backward path
    this.root.querySelectorAll('.fleet-chapters button').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audio.playTick();
        this.jumpToChapter(Number(btn.dataset.i) + 0.52);
      });
    });

    this.playBtn.addEventListener('click', () => {
      this.audio.playTick();
      this.setPlaying(!this.playing);
    });

    this.inspectBtn.addEventListener('click', () => {
      this.audio.playTick();
      this.inspectorOpen = !this.inspectorOpen;
      this.inspectBtn.setAttribute('aria-expanded', String(this.inspectorOpen));
      this.drawer.hidden = !this.inspectorOpen;
    });

    this.soundBtn.addEventListener('click', () => this.toggleSound());
    this.closeBtn.addEventListener('click', () => this.close());
  }

  scrubToClientX(clientX) {
    const rect = this.scrubber.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 0.999);
    const baseCycle = Math.floor(this.targetProgress / 8) * 8;
    this.targetProgress = baseCycle + ratio * 8;
  }

  jumpToChapter(targetMod8) {
    const curMod = ((this.targetProgress % 8) + 8) % 8;
    let diff = targetMod8 - curMod;
    if (diff > 4) diff -= 8;
    if (diff < -4) diff += 8;
    this.targetProgress += diff;
  }

  setPlaying(play) {
    this.playing = play;
    this.playBtn.setAttribute('aria-pressed', String(play));
    this.playTxt.textContent = play ? 'Pause' : 'Play';
    this.root.classList.toggle('is-playing', play);
  }

  toggleSound() {
    const nextMuted = !this.audio.muted;
    this.audio.setMuted(nextMuted);
    this.soundBtn.setAttribute('aria-pressed', String(!nextMuted));
    this.root.classList.toggle('sound-on', !nextMuted);
  }

  onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    else if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); this.setPlaying(!this.playing); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); this.setPlaying(false); this.targetProgress += 0.5; }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); this.setPlaying(false); this.targetProgress -= 0.5; }
    else if (e.key === 'm' || e.key === 'M') { this.toggleSound(); }
    else if (e.key === 'i' || e.key === 'I') { this.inspectBtn.click(); }
    else if (e.key >= '1' && e.key <= '8') {
      this.setPlaying(false);
      this.jumpToChapter(Number(e.key) - 1 + 0.52);
    }
    else if (e.key === 'Tab') this.trapFocus(e);
  }

  trapFocus(e) {
    const f = [...this.root.querySelectorAll('button, a[href], [tabindex="0"]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- HUD & Expandable Telemetry Inspector ---------- */

  fillHostBadge() {
    const d = this.data, h = d.host;
    const src = this.root.querySelector('.fleet-source');
    if (d.source === 'live') {
      src.textContent = '● Live API';
      src.classList.add('live');
    } else {
      src.textContent = `Snapshot · ${new Date(d.capturedAt).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })}`;
    }

    const sum = this.root.querySelector('.fleet-host-summary');
    sum.textContent = `${h.containersRunning} running · ${(h.memUsedMiB / 1024).toFixed(1)}/${(h.memTotalMiB / 1024).toFixed(1)} GiB RAM · Load ${h.load[0].toFixed(2)}`;
  }

  syncChapterUI(chIdx, force = false) {
    if (chIdx === this.currentChapter && !force) return;
    this.currentChapter = chIdx;
    const ch = CHAPTERS[chIdx];

    // Switch HUD theme smoothly between crisp dark ink (on cream/sky acts) & crisp light ink (on dark rooms)!
    this.root.classList.toggle('is-light', LIGHT_ACTS.has(chIdx));
    this.root.style.setProperty('--accent', ch.color);

    this.actNumEl.textContent = ch.act;
    this.titleEl.textContent = ch.name;
    this.captionEl.textContent = ch.caption;

    const count = ch.containers.length;
    this.inspectLabel.textContent = `${count} ${count === 1 ? 'container' : 'containers'} · Stats`;

    this.root.querySelectorAll('.fleet-chapters button').forEach((b, i) => {
      b.classList.toggle('on', i === chIdx);
      b.toggleAttribute('aria-current', i === chIdx);
    });

    this.renderDrawer(ch);
  }

  renderDrawer(ch) {
    const d = this.data;
    const ref = d.source === 'live' ? Date.now() : Date.parse(d.capturedAt);
    const rows = ch.containers.map(name => {
      const meta = CONTAINER_META[name] || { desc: '' };
      const c = d.containers[name];
      let badge = '';
      let state = 'up';
      if (meta.process) {
        const st = d.host.actionsRunner || 'online';
        state = st === 'offline' ? 'down' : 'up';
        badge = `host process · ${escapeHtml(st)}`;
      } else if (c) {
        state = c.status !== 'running' ? 'down' : 'up';
        const up = fmtDuration((ref - Date.parse(c.startedAt)) / 1000);
        badge = `up ${up} · CPU ${c.cpu.toFixed(c.cpu < 1 ? 2 : 1)}% · ${Math.round(c.memMiB)} MiB`;
      } else {
        state = 'unknown';
        badge = 'not reported';
      }
      const link = meta.link ? `<a href="${meta.link}" target="_blank" rel="noopener">${escapeHtml(meta.linkText)} ↗</a>` : '';
      return `<li class="s-${state}">
        <div class="row"><i></i><code>${escapeHtml(name)}</code>${link}</div>
        <div class="meta">${badge}</div>
        <p>${escapeHtml(meta.desc)}</p>
      </li>`;
    }).join('');

    this.drawer.innerHTML = `<p class="drawer-head">Live Telemetry · Act ${ch.act}</p><ul>${rows}</ul>`;
  }

  /* ---------- WebGL Initialisation & Loop ---------- */

  initGL() {
    const T = this.THREE;
    const renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(this.dpr);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer = renderer;

    this.world = new DioramaWorld(T, renderer, this.data);
    this.resize();
  }

  resize() {
    if (!this.renderer || !this.world) return;
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.world.resize(w, h);
  }

  loop(now) {
    const dt = Math.min((now - this.clock) / 1000, 0.05);
    this.clock = now;
    this.t = (this.t || 0) + dt;

    // Initial VivoBook lid hinge-open intro over first 1.05s
    if (this.introOpen < 1) {
      this.introOpen = Math.min(1, this.introOpen + (this.reduced ? 2 : dt * 0.95));
    }

    // Continuous film playback advances ~0.24 acts/sec (~33s per full 8-act loop!)
    if (this.playing && this.introOpen >= 0.85) {
      this.targetProgress += dt * 0.25;
    }

    // Silky critically-damped timeline smoothing
    const prev = this.progress;
    const smoothK = this.reduced ? 1 : (1 - Math.exp(-dt * 8.5));
    this.progress += (this.targetProgress - this.progress) * smoothK;
    const velocity = (this.progress - prev) / Math.max(dt, 0.001);

    const modP = ((this.progress % 8) + 8) % 8;
    const chIdx = Math.floor(modP) % 8;
    this.syncChapterUI(chIdx);

    // Update timeline scrubber bar
    this.scrubberFill.style.transform = `scaleX(${(modP / 8).toFixed(4)})`;
    this.scrubber.setAttribute('aria-valuenow', String(chIdx + 1));

    // Update mechanical foley audio & render 3D diorama
    this.audio.update(modP, velocity);
    if (this.world && this.renderer) {
      this.world.update(modP, this.t, dt, this.mouse, this.introOpen);
      this.renderer.render(this.world.scene, this.world.camera);
    }

    this.raf = requestAnimationFrame(this.loop);
  }

  // Expose helper for automated visual verification / jumping directly in tests
  setActForTest(p) {
    this.introOpen = 1;
    this.playing = false;
    this.targetProgress = p;
    this.progress = p;
  }
}

// Allow clean test hook on window when open
if (typeof window !== 'undefined') {
  window.__fleetJump = p => active?.setActForTest(p);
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
function fmtDuration(s) {
  s = Math.max(0, s);
  const d = s / 86400;
  if (d >= 14) return `${Math.floor(d / 7)}w`;
  if (d >= 1.5) return `${Math.round(d)}d`;
  return `${Math.max(1, Math.round(s / 3600))}h`;
}
