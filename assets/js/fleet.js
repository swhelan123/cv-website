// Fleet: Interactive Live Request Router, KiCad PCB Switchboard &
// "The 3.7 GiB Miracle" Physical DDR4 SODIMM Wafer Map.
// Zero WebGL / 3D assets — pure Retina 2D vector schematic & real container telemetry.

import { PcbTraceEngine, LINKS } from './fleet/router.js?v=20261207b';
import { SwitchboardAudio } from './fleet/audio.js?v=20261207b';

const FLEET_API = 'https://fleet.shane-whelan.ie/v1/fleet';
const SNAPSHOT_URL = new URL('../data/fleet-snapshot.json?v=20261203', import.meta.url).href;
const CSS_URL = new URL('../css/fleet.css?v=20261207b', import.meta.url).href;

const BUS_META = {
  ingress:  { label: 'EDGE INGRESS',   color: '#e8a33d' },
  drop:     { label: 'DNS SINKHOLE',   color: '#f25f4c' },
  cicd:     { label: 'CI/CD DEPLOY',   color: '#58a6ff' },
  ucdfs:    { label: 'FORMULA STUDENT',color: '#3ce88e' },
  overleaf: { label: 'OVERLEAF TEX',   color: '#f0ad42' },
  cloud:    { label: 'NEXTCLOUD',      color: '#4db8ff' },
  ai:       { label: 'AI WORKSPACE',   color: '#b18cfa' },
  gym:      { label: 'STRENGTH & MAP', color: '#ff8266' },
  ops:      { label: 'CONTROL DECK',   color: '#89c997' },
};

// All 25 routable PCB nodes across 5 strictly left-to-right schematic stages.
const NODES = {
  // Stage 01 — Edge Connector
  'wan': {
    ref: 'J1', short: 'WAN', port: '*.shane-whelan.ie :443',
    bus: 'ingress', virtual: true,
    route: 'ISP Fiber -> Router NAT -> VivoBook eth0',
    desc: 'External ingress jack carrying HTTPS requests, 47 Hz Formula Student CAN-over-WebSocket frames, LAN DNS queries, and signed GitHub release webhooks.',
  },

  // Stage 02 — DNS Filter & Ground Shunt
  'pihole': {
    ref: 'U1', short: 'pihole', port: ':53 DNS FILTER',
    bus: 'ingress',
    route: 'LAN / WAN DNS :53 -> FTLDNS -> upstream',
    desc: 'Network-wide DNS sinkhole blocking ad & telemetry domains across every home device in <1 ms before traffic ever reaches userland apps.',
  },
  'sinkhole': {
    ref: '⏚', short: 'GND', port: '0.0.0.0 NULL',
    bus: 'drop', virtual: true,
    route: 'pihole blocklist match -> 0.0.0.0 -> ⏚ GND',
    desc: 'Hardware-style ground shunt representing Pi-hole null-routing matched ad trackers and telemetry SDK beacons straight into 0.0.0.0.',
  },

  // Stage 03 — Reverse Proxy & Self-Hosted Runner
  'nginx-proxy-manager': {
    ref: 'U2', short: 'nginx-proxy', port: ':443 TLS 1.3 SNI',
    bus: 'ingress',
    route: ':443 TLS 1.3 -> Docker bridge -> app upstreams',
    desc: "Terminates Let's Encrypt wildcard TLS 1.3 and routes subdomains across isolated Docker bridge networks on the VivoBook.",
  },
  'actions-runner': {
    ref: 'U3', short: 'actions-runner', port: 'HOST CI DAEMON',
    bus: 'cicd', process: true,
    route: 'GitHub Webhook -> systemd runner -> Docker build',
    desc: 'Self-hosted GitHub Actions daemon on bare metal building release tags, verifying staging healthchecks, and promoting UCDFS to production.',
    link: 'https://github.com/swhelan123/ucdfs/actions', linkText: 'Actions',
  },

  // Stage 04 — Primary Application Services (10 containers)
  'ucdfs-live': {
    ref: 'U4', short: 'ucdfs-live', port: '47Hz CAN RELAY',
    bus: 'ucdfs',
    route: 'Teensy 4.1 -> Android USB -> WSS -> Pit Wall',
    desc: 'Real-time race-car telemetry broker streaming 47 Hz inverter, accumulator, and GPS frames from the UCD Formula Student E135 car to pit-wall dashboards.',
    link: 'https://github.com/swhelan123/ucdfs-live', linkText: 'Source',
  },
  'ucdfs-prod': {
    ref: 'U5', short: 'ucdfs-prod', port: 'ucdfs.shane-whelan.ie',
    bus: 'ucdfs',
    route: 'nginx :443 -> ucdfs-prod :3000 (production)',
    desc: 'Production engineering portal and operations platform serving UCD Formula Student members across electrical, mechanical, and operations sub-teams.',
    link: 'https://github.com/swhelan123/ucdfs', linkText: 'Source',
  },
  'ucdfs-stage': {
    ref: 'U6', short: 'ucdfs-stage', port: 'STAGE GATE',
    bus: 'ucdfs',
    route: 'actions-runner -> ucdfs-stage -> smoke tests',
    desc: 'Approval-gated staging replica verifying migrations and smoke checks on the Celeron N4020 before zero-downtime promotion to ucdfs-prod.',
    link: 'https://github.com/swhelan123/ucdfs', linkText: 'Source',
  },
  'sharelatex': {
    ref: 'U7', short: 'sharelatex', port: 'OVERLEAF TEX',
    bus: 'overleaf',
    route: 'tex.shane-whelan.ie -> sharelatex -> pdflatex',
    desc: 'Self-hosted Overleaf collaborative LaTeX studio paired with a full TeX Live scheme for compiling IEEE papers, lab reports, and my final-year thesis.',
  },
  'nextcloud': {
    ref: 'U8', short: 'nextcloud', port: 'WEBDAV CLOUD',
    bus: 'cloud',
    route: 'cloud.shane-whelan.ie -> nextcloud -> MariaDB',
    desc: 'Private cloud handling encrypted file sync, CalDAV calendars, and CardDAV contacts on local flash storage with zero third-party SaaS lock-in.',
  },
  'open-webui': {
    ref: 'U9', short: 'open-webui', port: 'LLM FRONTEND',
    bus: 'ai',
    route: 'chat.shane-whelan.ie -> open-webui :8080',
    desc: 'Unified conversational interface for interacting with local and remote frontier language models over tailnet and HTTPS.',
  },
  'odysseus-odysseus-1': {
    ref: 'U10', short: 'odysseus', port: 'AGENT CORE',
    bus: 'ai',
    route: 'ai.shane-whelan.ie -> odysseus -> RAG + Web + Push',
    desc: 'Self-hosted agentic AI workspace orchestrating vector memory retrieval, private web metasearch grounding, and mobile push reminders.',
  },
  'gym': {
    ref: 'U11', short: 'gym', port: 'SVELTEKIT PWA',
    bus: 'gym',
    route: 'gym.shane-whelan.ie -> gym -> planner + osrm',
    desc: 'Offline-capable SvelteKit progressive web app for logging barbell sets, tracking estimated 1RM progression, and mapping outdoor cardio routes.',
  },
  'serverdeck': {
    ref: 'U12', short: 'serverdeck', port: 'ADMIN CONSOLE',
    bus: 'ops',
    route: 'ops.shane-whelan.ie -> serverdeck -> docker-gw',
    desc: 'Custom root operations dashboard streaming container CPU/RAM telemetry, thermal sensors, and allowlisted lifecycle controls.',
  },
  'homepage': {
    ref: 'U13', short: 'homepage', port: 'LAN START',
    bus: 'ops',
    route: 'home.shane-whelan.ie -> homepage :3000',
    desc: 'Fast LAN start page aggregating service health widgets, bookmarks, and VivoBook uptime at a glance.',
  },

  // Stage 05 — Backing Stores, Search & Socket Proxies (10 containers)
  'mongo': {
    ref: 'D1', short: 'mongo', port: 'TEX DOC STORE',
    bus: 'overleaf',
    route: 'sharelatex -> mongo :27017 (internal bridge)',
    desc: 'MongoDB document store persisting Overleaf LaTeX project trees, version history, and bibliography assets.',
  },
  'redis': {
    ref: 'D2', short: 'redis', port: 'COLLAB CACHE',
    bus: 'overleaf',
    route: 'sharelatex <-> redis :6379 (sub-millisecond)',
    desc: 'In-memory pub/sub and operational-transform cursor cache powering real-time multi-tab Overleaf editing.',
  },
  'nextcloud-db': {
    ref: 'D3', short: 'nextcloud-db', port: 'MARIADB SQL',
    bus: 'cloud',
    route: 'nextcloud -> nextcloud-db :3306 (internal)',
    desc: 'Tuned low-footprint MariaDB relational database indexing Nextcloud file metadata, shares, and CalDAV events.',
  },
  'odysseus-chromadb-1': {
    ref: 'D4', short: 'chromadb', port: 'VECTOR RAG',
    bus: 'ai',
    route: 'odysseus -> chromadb :8000 (embeddings)',
    desc: 'Embedded vector database storing dense document and note embeddings for fast semantic retrieval inside Odysseus.',
  },
  'odysseus-searxng-1': {
    ref: 'D5', short: 'searxng', port: 'METASEARCH',
    bus: 'ai',
    route: 'odysseus -> searxng :8080 -> multi-engine',
    desc: 'Zero-tracking metasearch engine giving Odysseus live web citations without leaking queries or user profiles.',
  },
  'odysseus-ntfy-1': {
    ref: 'D6', short: 'ntfy', port: 'PUSH BROKER',
    bus: 'ai',
    route: 'odysseus -> ntfy :80 -> iOS / macOS push',
    desc: 'Self-hosted pub/sub notification broker delivering scheduled agent alerts and server health pings straight to my phone.',
  },
  'gym-planner': {
    ref: 'D7', short: 'gym-planner', port: 'PROGRESSION',
    bus: 'gym',
    route: 'gym -> gym-planner (mesocycle solver)',
    desc: 'Companion microservice computing weekly volume landmarks, progressive overload targets, and deload recommendations.',
  },
  'gym-osrm': {
    ref: 'D8', short: 'gym-osrm', port: 'OSRM ROUTER',
    bus: 'gym',
    route: 'gym -> gym-osrm :5000 (OpenStreetMap graph)',
    desc: 'Ultra-lean C++ Open Source Routing Machine instance snapping run/cycle waypoints onto Dublin road & park geometry in <1 MiB RAM.',
  },
  'serverdeck-docker-gateway': {
    ref: 'D9', short: 'docker-gw', port: 'SOCKET PROXY',
    bus: 'ops',
    route: 'serverdeck -> docker-gw -> /var/run/docker.sock',
    desc: 'Security-hardened read-only allowlist proxy shielding the raw root Docker daemon socket from web-facing containers.',
  },
  'portainer': {
    ref: 'D10', short: 'portainer', port: 'STACK MGMT',
    bus: 'ops',
    route: 'docker-gw -> portainer :9443',
    desc: 'Container stack inspector used for quick volume audits, image pruning, and compose stack diagnostics.',
  },
};

const STAGE_COLUMNS = [
  {
    num: '01', title: 'EDGE IN',
    groups: [{ nodes: ['wan'] }],
  },
  {
    num: '02', title: 'DNS SINK',
    groups: [{ shuntPair: true, nodes: ['pihole', 'sinkhole'] }],
  },
  {
    num: '03', title: 'TLS & CI',
    groups: [
      { nodes: ['nginx-proxy-manager'] },
      { lowerRail: true, nodes: ['actions-runner'] },
    ],
  },
  {
    num: '04', title: 'PRIMARY SERVICES',
    dense: true,
    groups: [{
      nodes: [
        'ucdfs-live', 'ucdfs-prod', 'ucdfs-stage',
        'sharelatex', 'nextcloud',
        'open-webui', 'odysseus-odysseus-1',
        'gym', 'serverdeck', 'homepage',
      ],
    }],
  },
  {
    num: '05', title: 'STORES & ENGINES',
    dense: true,
    groups: [{
      nodes: [
        'mongo', 'redis', 'nextcloud-db',
        'odysseus-chromadb-1', 'odysseus-searxng-1', 'odysseus-ntfy-1',
        'gym-planner', 'gym-osrm',
        'serverdeck-docker-gateway', 'portainer',
      ],
    }],
  },
];

const WAFER_ORDER = [
  'sharelatex', 'mongo', 'redis',
  'open-webui', 'odysseus-searxng-1', 'odysseus-odysseus-1', 'odysseus-ntfy-1', 'odysseus-chromadb-1',
  'nginx-proxy-manager', 'pihole',
  'homepage', 'serverdeck', 'portainer', 'serverdeck-docker-gateway',
  'gym', 'gym-planner', 'gym-osrm',
  'ucdfs-prod', 'ucdfs-stage', 'ucdfs-live',
  'nextcloud', 'nextcloud-db',
];

const SCENARIOS = [
  { key: '1', id: 'telemetry', label: '47Hz Car Telemetry', color: '#3ce88e' },
  { key: '2', id: 'deploy',    label: 'Deploy git tag',     color: '#58a6ff' },
  { key: '3', id: 'latex',     label: 'Compile LaTeX',      color: '#f0ad42' },
  { key: '4', id: 'ai',        label: 'Ask Odysseus AI',    color: '#b18cfa' },
  { key: '5', id: 'ads',       label: 'Ad-Tracker Burst',   color: '#f25f4c' },
];

let active = null;

export async function openFleet(launchEl) {
  if (active) return;
  active = new SwitchboardModal(launchEl);
  await active.open();
}

class SwitchboardModal {
  constructor(launchEl) {
    this.launchEl = launchEl;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.listeners = [];
    this.audio = new SwitchboardAudio();
    this.router = null;
    this.selectedNode = 'ucdfs-live';
    this.hoveredNode = null;
    this.pulseTimers = new Map();
    this.nodeEls = new Map();
    this.waferEls = new Map();
  }

  async open() {
    await loadCss();
    this.scrollY = window.scrollY;
    this.data = await loadData();

    this.buildDom();
    this.bindEvents();

    const r = this.launchEl.getBoundingClientRect();
    const inset = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 6px)`;
    this.root.style.clipPath = inset;
    document.documentElement.classList.add('fleet-open');

    requestAnimationFrame(() => {
      this.dim.classList.add('on');
      requestAnimationFrame(() => {
        this.root.style.clipPath = 'inset(0px 0px 0px 0px round 0px)';
      });
    });

    this.initRouter();
    this.renderInspector(this.selectedNode);
    this.syncHighlight();
    this.seedInitialLogs();

    this.root.classList.add('ready');
    this.closeBtn.focus({ preventScroll: true });

    // Measure once immediately and once after clip-path transition settles
    this.router.measure();
    setTimeout(() => {
      if (!this.closing && this.router) {
        this.router.measure();
        if (!this.reduced) {
          this.router.triggerScenario('telemetry', { silent: true });
        }
      }
    }, 180);

    this.clock = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    const r = this.launchEl.getBoundingClientRect();
    this.root.classList.remove('ready');
    this.root.style.clipPath = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 6px)`;
    this.dim.classList.remove('on');
    this.audio.dispose();
    this.resizeObs?.disconnect();

    setTimeout(() => {
      cancelAnimationFrame(this.raf);
      this.listeners.forEach(([t, ev, fn, opts]) => t.removeEventListener(ev, fn, opts));
      this.root.remove();
      this.dim.remove();
      document.documentElement.classList.remove('fleet-open');
      window.scrollTo({ top: this.scrollY, behavior: 'instant' });
      this.launchEl.focus({ preventScroll: true });
      active = null;
    }, this.reduced ? 0 : 480);
  }

  on(target, ev, fn, opts) {
    target.addEventListener(ev, fn, opts);
    this.listeners.push([target, ev, fn, opts]);
  }

  buildDom() {
    const d = this.data;
    const h = d.host;
    const isLive = d.source === 'live';
    const srcText = isLive
      ? '● LIVE TELEMETRY'
      : `SNAPSHOT · ${new Date(d.capturedAt).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' }).toUpperCase()}`;

    this.dim = el('div', 'fleet-dim');
    this.root = el('div', 'fleet');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Home Server Live Packet Switchboard and 3.7 GiB RAM Map');
    this.root.tabIndex = -1;

    this.root.innerHTML = `
      <header class="pcb-top">
        <div class="pcb-brand">
          <div class="pcb-kicker-row">
            <span class="pcb-rev">SW-01 // ${escapeHtml(h.model).toUpperCase()} · ${escapeHtml(h.cpu).toUpperCase()} (${h.cores}C)</span>
            <span class="pcb-source ${isLive ? 'is-live' : ''}">${escapeHtml(srcText)}</span>
          </div>
          <h2 class="pcb-title">Live Request Switchboard</h2>
        </div>

        <div class="pcb-triggers" role="toolbar" aria-label="Inject live traffic scenarios">
          ${SCENARIOS.map(s => `
            <button type="button" class="pcb-trig-btn" data-scenario="${s.id}" style="--sc:${s.color}" title="Trigger ${escapeHtml(s.label)} (Key ${s.key})">
              <kbd>${s.key}</kbd>
              <span>${escapeHtml(s.label)}</span>
            </button>
          `).join('')}
          <button type="button" class="pcb-auto-btn" aria-pressed="${!this.reduced}" title="Toggle ambient background traffic (Space)">
            <i class="auto-led"></i>
            <span>AUTO</span>
          </button>
        </div>

        <div class="pcb-util">
          <button type="button" class="pcb-icon-btn pcb-sound" aria-pressed="false" aria-label="Toggle hardware relay audio (M)" title="Toggle relay sound (M)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="mute" d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="pcb-icon-btn pcb-close" aria-label="Close switchboard (Esc)" title="Close switchboard (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
          </button>
        </div>
      </header>

      <div class="pcb-workspace">
        <p class="pcb-pan-hint" aria-hidden="true">⟷ Swipe to pan the board · tap a chip to ping it</p>
        <section class="pcb-board" aria-label="KiCad PCB Container Routing Schematic">
          <canvas class="pcb-canvas" aria-hidden="true"></canvas>
          <span class="pcb-fid pcb-fid-tl" aria-hidden="true">⊕ F.Cu // 1.6mm FR-4</span>
          <span class="pcb-fid pcb-fid-tr" aria-hidden="true">ENIG AU // 45° MITER ⊕</span>
          <span class="pcb-fid pcb-fid-bl" aria-hidden="true">⊕ NET: *.SHANE-WHELAN.IE</span>
          <span class="pcb-fid pcb-fid-br" aria-hidden="true">UPTIME ${fmtDuration(h.uptimeSeconds).toUpperCase()} // LOAD ${h.load[0].toFixed(2)} ⊕</span>

          <div class="pcb-columns">
            ${STAGE_COLUMNS.map(col => this.renderStageColumn(col)).join('')}
          </div>
        </section>

        <aside class="pcb-sidebar" aria-label="IC Datasheet Inspector and Packet Logic Analyzer">
          <section class="ic-sheet" aria-live="polite"></section>

          <section class="logic-panel">
            <div class="logic-head">
              <span class="logic-title">LOGIC ANALYZER // BUS</span>
              <div class="logic-counters">
                <span class="cnt-pass" title="Clean packets routed">PASS <b data-cnt-routed>1,428</b></span>
                <span class="cnt-drop" title="Ad/tracker queries sinkholed to GND">⏚ DROP <b data-cnt-dropped>569</b></span>
              </div>
            </div>
            <ul class="logic-list" aria-label="Live packet trace log"></ul>
          </section>
        </aside>
      </div>

      <footer class="ram-wafer" aria-label="The 3.7 GiB Miracle Physical DDR4 SODIMM Memory Map">
        ${this.renderRamWafer()}
      </footer>
    `;

    document.body.append(this.dim, this.root);

    this.boardEl = this.root.querySelector('.pcb-board');
    this.canvasEl = this.root.querySelector('.pcb-canvas');
    this.sheetEl = this.root.querySelector('.ic-sheet');
    this.logListEl = this.root.querySelector('.logic-list');
    this.routedEl = this.root.querySelector('[data-cnt-routed]');
    this.droppedEl = this.root.querySelector('[data-cnt-dropped]');
    this.waferReadoutEl = this.root.querySelector('[data-wafer-readout]');
    this.autoBtn = this.root.querySelector('.pcb-auto-btn');
    this.soundBtn = this.root.querySelector('.pcb-sound');
    this.closeBtn = this.root.querySelector('.pcb-close');

    this.root.querySelectorAll('[data-node]').forEach(nodeEl => {
      this.nodeEls.set(nodeEl.dataset.node, nodeEl);
    });
    this.root.querySelectorAll('[data-ram-node]').forEach(segEl => {
      this.waferEls.set(segEl.dataset.ramNode, segEl);
    });
  }

  renderStageColumn(col) {
    const groupsHtml = col.groups.map(grp => {
      const cls = [
        'pcb-group',
        grp.shuntPair ? 'is-shunt-pair' : '',
        grp.lowerRail ? 'is-lower-rail' : '',
      ].filter(Boolean).join(' ');
      return `<div class="${cls}">${grp.nodes.map(id => this.renderChip(id)).join('')}</div>`;
    }).join('');

    return `
      <div class="pcb-col ${col.dense ? 'is-dense' : ''}">
        <div class="pcb-col-head"><span>${col.num}</span> ${escapeHtml(col.title)}</div>
        <div class="pcb-col-body">${groupsHtml}</div>
      </div>
    `;
  }

  renderChip(id) {
    const meta = NODES[id];
    const bus = BUS_META[meta.bus] || BUS_META.ops;
    const c = this.data.containers[id];
    let metric = meta.port;
    let ledClass = 'is-up';

    if (id === 'sinkhole') {
      ledClass = 'is-gnd';
      metric = '0.0.0.0';
    } else if (id === 'wan') {
      ledClass = 'is-gold';
      metric = ':443';
    } else if (meta.process) {
      const online = (this.data.host.actionsRunner || 'online') !== 'offline';
      ledClass = online ? 'is-up' : 'is-down';
      metric = online ? 'CI' : 'OFF';
    } else if (c) {
      ledClass = c.status === 'running' ? 'is-up' : 'is-down';
      const mib = c.memMiB >= 10 ? `${Math.round(c.memMiB)}M` : `${c.memMiB.toFixed(1)}M`;
      metric = mib;
    }

    const extraCls = [
      'ic-chip',
      id === 'sinkhole' ? 'is-sinkhole' : '',
      id === 'wan' ? 'is-jack' : '',
    ].filter(Boolean).join(' ');

    return `
      <button type="button" class="${extraCls}" data-node="${escapeHtml(id)}" style="--bus:${bus.color}">
        <span class="ic-pin ic-pin-l" aria-hidden="true"></span>
        <span class="ic-ref">${escapeHtml(meta.ref)}</span>
        <i class="ic-led ${ledClass}" aria-hidden="true"></i>
        <span class="ic-name">${escapeHtml(meta.short)}</span>
        <span class="ic-mib">${escapeHtml(metric)}</span>
        <span class="ic-pin ic-pin-r" aria-hidden="true"></span>
      </button>
    `;
  }

  renderRamWafer() {
    const d = this.data;
    const h = d.host;
    const total = h.memTotalMiB || 3744;
    const used = h.memUsedMiB || 2771;
    const free = Math.max(0, total - used);

    let chartedSum = 0;
    const slices = WAFER_ORDER.map(id => {
      const c = d.containers[id];
      const mib = c ? c.memMiB : 1;
      chartedSum += mib;
      const meta = NODES[id];
      const bus = BUS_META[meta.bus] || BUS_META.ops;
      // Perceptual weight keeps 0.8 MiB slices clickable while 248 MiB sharelatex clearly dominates
      const weight = Math.max(2.4, Math.pow(mib, 0.66) * 2.1);
      return { id, mib, short: meta.short, color: bus.color, weight };
    });

    const kernelAndAux = Math.max(0, used - chartedSum);
    const slicesWeightSum = slices.reduce((acc, s) => acc + s.weight, 0);
    // Give the 22 interactive container dies ~60% of the visual SODIMM width, scaling aux & free cleanly
    const auxWeight = slicesWeightSum * 0.23;
    const freeWeight = slicesWeightSum * Math.max(0.14, (free / total) * 0.68);

    const usedPct = ((used / total) * 100).toFixed(1);

    return `
      <div class="wafer-head">
        <div class="wafer-title-group">
          <span class="wafer-kicker">SODIMM DDR4 // THE 3.7 GiB MIRACLE</span>
          <span class="wafer-summary">${h.containersRunning} CONTAINERS · ${used.toLocaleString()} / ${total.toLocaleString()} MiB (${usedPct}%) · ${free.toLocaleString()} MiB FREE</span>
        </div>
        <div class="wafer-readout" data-wafer-readout>
          HOVER ANY DIE OR IC CHIP TO INSPECT FOOTPRINT
        </div>
      </div>

      <div class="wafer-stick">
        <span class="wafer-notch" aria-hidden="true"></span>
        <div class="wafer-track">
          ${slices.map(s => `
            <button
              type="button"
              class="wafer-seg"
              data-ram-node="${escapeHtml(s.id)}"
              style="flex-grow:${s.weight.toFixed(2)};--seg:${s.color}"
              aria-label="${escapeHtml(s.short)}: ${s.mib.toFixed(1)} MiB"
            >
              ${s.mib >= 35 ? `<span>${escapeHtml(s.short)}</span>` : ''}
            </button>
          `).join('')}
          <div
            class="wafer-seg is-system"
            data-wafer-info="Debian 12 Kernel + 12 Aux Containers + Page Cache · ${Math.round(kernelAndAux).toLocaleString()} MiB (${((kernelAndAux / total) * 100).toFixed(1)}%)"
            style="flex-grow:${auxWeight.toFixed(2)}"
          >
            <span>kernel + 12 aux (${Math.round(kernelAndAux)}M)</span>
          </div>
          <div
            class="wafer-seg is-free"
            data-wafer-info="Unallocated Physical DDR4 Headroom · ${Math.round(free).toLocaleString()} MiB (${((free / total) * 100).toFixed(1)}% free)"
            style="flex-grow:${freeWeight.toFixed(2)}"
          >
            <span>${Math.round(free)}M free</span>
          </div>
        </div>
        <span class="wafer-notch" aria-hidden="true"></span>
      </div>
    `;
  }

  initRouter() {
    this.router = new PcbTraceEngine(this.boardEl, this.canvasEl, {
      audio: this.audio,
      onNodePulse: (nodeId, color) => this.pulseChip(nodeId, color),
      onLog: entry => this.appendLog(entry),
      onRouted: n => { if (this.routedEl) this.routedEl.textContent = n.toLocaleString(); },
      onDrop: n => { if (this.droppedEl) this.droppedEl.textContent = n.toLocaleString(); },
    });
    this.router.autoTraffic = !this.reduced;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.router.measure());
      this.resizeObs.observe(this.boardEl);
    }
  }

  bindEvents() {
    this.on(document, 'keydown', e => this.onKey(e));
    this.on(window, 'resize', () => this.router?.measure());

    // Scenario hardware push-buttons
    this.root.querySelectorAll('[data-scenario]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.fireScenarioButton(btn.dataset.scenario, btn);
      });
    });

    // Ambient AUTO toggle
    this.autoBtn.addEventListener('click', () => {
      this.audio.relayClick(1180);
      const next = !this.router.autoTraffic;
      this.router.autoTraffic = next;
      this.autoBtn.setAttribute('aria-pressed', String(next));
      if (next) this.router.ambientTimer = 0.25;
    });

    // PCB IC chips: hover + click
    this.nodeEls.forEach((chipEl, id) => {
      chipEl.addEventListener('pointerenter', () => {
        this.hoveredNode = id;
        this.syncHighlight();
        this.updateWaferReadout(id);
      });
      chipEl.addEventListener('pointerleave', () => {
        if (this.hoveredNode === id) this.hoveredNode = null;
        this.syncHighlight();
        this.updateWaferReadout(null);
      });
      chipEl.addEventListener('click', () => {
        this.selectedNode = id;
        this.audio.relayClick(1420);
        this.renderInspector(id);
        this.syncHighlight();
        if (id !== 'wan' && id !== 'sinkhole') {
          const bus = BUS_META[NODES[id]?.bus] || BUS_META.ops;
          this.router.pingContainer(id, bus.color);
        } else if (id === 'sinkhole') {
          this.router.triggerScenario('ads');
        }
      });
    });

    // RAM Wafer slices: bi-directional hover + click sync with PCB chips!
    this.waferEls.forEach((segEl, id) => {
      segEl.addEventListener('pointerenter', () => {
        this.hoveredNode = id;
        this.syncHighlight();
        this.updateWaferReadout(id);
      });
      segEl.addEventListener('pointerleave', () => {
        if (this.hoveredNode === id) this.hoveredNode = null;
        this.syncHighlight();
        this.updateWaferReadout(null);
      });
      segEl.addEventListener('click', () => {
        this.selectedNode = id;
        this.audio.relayClick(1480);
        this.renderInspector(id);
        this.syncHighlight();
        const bus = BUS_META[NODES[id]?.bus] || BUS_META.ops;
        this.router.pingContainer(id, bus.color);
      });
    });

    // Non-container system/free wafer segments hover readout
    this.root.querySelectorAll('[data-wafer-info]').forEach(seg => {
      seg.addEventListener('pointerenter', () => {
        if (this.waferReadoutEl) this.waferReadoutEl.textContent = seg.dataset.waferInfo;
      });
      seg.addEventListener('pointerleave', () => this.updateWaferReadout(null));
    });

    this.soundBtn.addEventListener('click', () => this.toggleSound());
    this.closeBtn.addEventListener('click', () => this.close());
  }

  fireScenarioButton(scenarioId, btnEl = null) {
    const btn = btnEl || this.root.querySelector(`[data-scenario="${scenarioId}"]`);
    if (btn) {
      btn.classList.remove('is-firing');
      void btn.offsetWidth;
      btn.classList.add('is-firing');
    }
    this.router?.triggerScenario(scenarioId);

    // Focus the primary target node in the datasheet so the user sees live context
    const focusTarget = {
      telemetry: 'ucdfs-live',
      deploy: 'actions-runner',
      latex: 'sharelatex',
      ai: 'odysseus-odysseus-1',
      ads: 'pihole',
    }[scenarioId];
    if (focusTarget) {
      this.selectedNode = focusTarget;
      this.renderInspector(focusTarget);
      this.syncHighlight();
    }
  }

  pulseChip(nodeId, color) {
    const chip = this.nodeEls.get(nodeId);
    if (!chip) return;
    chip.style.setProperty('--pulse', color || '#4ce896');
    chip.classList.add('is-pulsing');
    clearTimeout(this.pulseTimers.get(nodeId));
    this.pulseTimers.set(nodeId, setTimeout(() => {
      chip.classList.remove('is-pulsing');
    }, 340));
  }

  syncHighlight() {
    const activeId = this.hoveredNode || this.selectedNode;
    this.router?.setHighlight(this.hoveredNode || null);

    // Find connected neighbor nodes when hovering so the entire active signal path glows
    const related = new Set();
    if (this.hoveredNode) {
      related.add(this.hoveredNode);
      LINKS.forEach(l => {
        if (l.from === this.hoveredNode) related.add(l.to);
        if (l.to === this.hoveredNode) related.add(l.from);
      });
    }

    this.nodeEls.forEach((el, id) => {
      el.classList.toggle('is-selected', id === this.selectedNode);
      el.classList.toggle('is-related', this.hoveredNode ? related.has(id) : false);
      el.classList.toggle('is-dimmed', this.hoveredNode ? !related.has(id) : false);
    });

    this.waferEls.forEach((seg, id) => {
      seg.classList.toggle('is-hi', id === activeId);
    });

    if (this.hoveredNode && this.hoveredNode !== this.selectedNode) {
      this.renderInspector(this.hoveredNode);
    } else if (!this.hoveredNode) {
      this.renderInspector(this.selectedNode);
    }
  }

  updateWaferReadout(nodeId) {
    if (!this.waferReadoutEl) return;
    const id = nodeId || this.selectedNode;
    const meta = NODES[id];
    const c = this.data.containers[id];
    const total = this.data.host.memTotalMiB || 3744;
    if (c && meta) {
      const pct = ((c.memMiB / total) * 100).toFixed(2);
      this.waferReadoutEl.textContent = `${meta.ref} · ${id} — ${c.memMiB.toFixed(1)} MiB (${pct}% of ${total.toLocaleString()} MiB) · CPU ${c.cpu.toFixed(2)}%`;
    } else if (meta) {
      this.waferReadoutEl.textContent = `${meta.ref} · ${meta.short} — ${meta.port}`;
    } else {
      this.waferReadoutEl.textContent = 'HOVER ANY DIE OR IC CHIP TO INSPECT FOOTPRINT';
    }
  }

  renderInspector(nodeId) {
    const meta = NODES[nodeId] || NODES['ucdfs-live'];
    const bus = BUS_META[meta.bus] || BUS_META.ops;
    const d = this.data;
    const c = d.containers[nodeId];
    const total = d.host.memTotalMiB || 3744;
    const refTime = d.source === 'live' ? Date.now() : Date.parse(d.capturedAt);

    let statusTxt = 'ONLINE';
    let statusCls = 'st-ok';
    let ramVal = '—';
    let ramSub = 'host / edge';
    let cpuVal = '—';
    let upVal = fmtDuration(d.host.uptimeSeconds);

    if (nodeId === 'sinkhole') {
      statusTxt = '0.0.0.0 GND';
      statusCls = 'st-drop';
      ramVal = '0.0 MiB';
      ramSub = 'null shunt';
      cpuVal = '0.00%';
    } else if (nodeId === 'wan') {
      statusTxt = 'TLS 1.3 / WSS';
      statusCls = 'st-gold';
      ramVal = 'NIC DMA';
      ramSub = '1000BASE-T';
      cpuVal = 'IRQ';
    } else if (meta.process) {
      const st = d.host.actionsRunner || 'online';
      statusTxt = st === 'offline' ? 'OFFLINE' : 'SYSTEMD ON';
      statusCls = st === 'offline' ? 'st-down' : 'st-ok';
      ramVal = 'systemd';
      ramSub = 'host userland';
      cpuVal = 'idle';
    } else if (c) {
      const healthy = c.health === 'healthy';
      statusTxt = c.status !== 'running' ? 'STOPPED' : (healthy ? 'HEALTHY' : 'RUNNING');
      statusCls = c.status !== 'running' ? 'st-down' : 'st-ok';
      ramVal = `${c.memMiB.toFixed(1)} MiB`;
      ramSub = `${((c.memMiB / total) * 100).toFixed(2)}% of 3.7G`;
      cpuVal = `${c.cpu.toFixed(c.cpu < 1 ? 2 : 1)}%`;
      upVal = fmtDuration((refTime - Date.parse(c.startedAt)) / 1000);
    }

    const canPing = nodeId !== 'wan' && nodeId !== 'sinkhole';
    const pingBtn = canPing
      ? `<button type="button" class="ic-act-btn" data-ping="${escapeHtml(nodeId)}" style="--bus:${bus.color}">⚡ Ping Node</button>`
      : `<button type="button" class="ic-act-btn" data-burst-ads style="--bus:#f25f4c">⚡ Test DNS Shunt</button>`;

    const repoLink = meta.link
      ? `<a class="ic-repo-link" href="${meta.link}" target="_blank" rel="noopener">${escapeHtml(meta.linkText)} ↗</a>`
      : '';

    this.sheetEl.innerHTML = `
      <div class="ic-sheet-top" style="--bus:${bus.color}">
        <span class="ic-sheet-bus">${escapeHtml(meta.ref)} // ${escapeHtml(bus.label)}</span>
        <span class="ic-sheet-status ${statusCls}">${escapeHtml(statusTxt)}</span>
      </div>
      <h3 class="ic-sheet-name"><code>${escapeHtml(nodeId)}</code></h3>
      <div class="ic-specs">
        <div><span>RAM DIE</span><strong>${escapeHtml(ramVal)}</strong><small>${escapeHtml(ramSub)}</small></div>
        <div><span>CPU LOAD</span><strong>${escapeHtml(cpuVal)}</strong><small>Celeron N4020</small></div>
        <div><span>UPTIME</span><strong>${escapeHtml(upVal)}</strong><small>continuous</small></div>
      </div>
      <div class="ic-route"><span>BUS</span><code>${escapeHtml(meta.route)}</code></div>
      <p class="ic-desc">${escapeHtml(meta.desc)}</p>
      <div class="ic-actions">${pingBtn}${repoLink}</div>
    `;

    this.sheetEl.querySelector('[data-ping]')?.addEventListener('click', () => {
      this.router?.pingContainer(nodeId, bus.color);
    });
    this.sheetEl.querySelector('[data-burst-ads]')?.addEventListener('click', () => {
      this.fireScenarioButton('ads');
    });
  }

  seedInitialLogs() {
    const seeds = [
      { tag: 'BOOT', col: '#e8a33d', msg: `ASUS VivoBook E410MA · ${this.data.host.containersRunning} containers nominal` },
      { tag: 'TLS',  col: '#89c997', msg: 'nginx-proxy-manager [wildcard *.shane-whelan.ie TLS 1.3 ready]' },
      { tag: 'DROP', col: '#f25f4c', msg: 'DNS telemetry.sdk.io -> pihole ⏚ GND [0.0.0.0 sinkholed]' },
      { tag: '47Hz', col: '#3ce88e', msg: 'wss://live.shane-whelan.ie -> ucdfs-live [E135 stream armed]' },
    ];
    seeds.forEach(s => this.appendLog(s));
  }

  appendLog({ tag, col, msg }) {
    if (!this.logListEl) return;
    const now = new Date();
    const ts = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(Math.floor(now.getMilliseconds() / 100))}`;
    const li = document.createElement('li');
    li.innerHTML = `<time>${ts}</time><span class="l-tag" style="--tc:${col || '#4ce896'}">${escapeHtml(tag)}</span><span class="l-msg">${escapeHtml(msg)}</span>`;
    this.logListEl.prepend(li);
    while (this.logListEl.children.length > 26) {
      this.logListEl.lastElementChild.remove();
    }
  }

  toggleSound() {
    const nextMuted = !this.audio.muted;
    this.audio.setMuted(nextMuted);
    this.soundBtn.setAttribute('aria-pressed', String(!nextMuted));
    this.root.classList.toggle('sound-on', !nextMuted);
  }

  onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    } else if (e.key >= '1' && e.key <= '5' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const sc = SCENARIOS[Number(e.key) - 1];
      if (sc) {
        e.preventDefault();
        this.fireScenarioButton(sc.id);
      }
    } else if (e.key === ' ' && !e.target.closest('button, a')) {
      e.preventDefault();
      this.autoBtn.click();
    } else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) {
      this.toggleSound();
    } else if (e.key === 'Tab') {
      this.trapFocus(e);
    }
  }

  trapFocus(e) {
    const f = [...this.root.querySelectorAll('button, a[href], [tabindex="0"]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  loop(now) {
    if (this.closing) return;
    const dt = Math.min((now - this.clock) / 1000, 0.05);
    this.clock = now;
    this.router?.step(dt);
    this.raf = requestAnimationFrame(this.loop);
  }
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
    catch (_) { console.info('fleet: live API unreachable, using local snapshot'); }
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
function fmtDuration(s) {
  s = Math.max(0, s || 0);
  const d = s / 86400;
  if (d >= 14) return `${Math.floor(d / 7)}w`;
  if (d >= 1.5) return `${Math.round(d)}d`;
  return `${Math.max(1, Math.round(s / 3600))}h`;
}
