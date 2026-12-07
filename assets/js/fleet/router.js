// 45°-Chamfered KiCad PCB Trace Router & 60fps Retina Packet Signal Engine.
// Measures exact DOM pin-pad positions on resize so copper traces always land
// dead-center on IC pins, and animates multi-hop network packets with via
// ripples, Pi-hole GND sinkhole sparks, and live logic-analyzer trace events.

export const LINKS = [
  // Edge Ingress Chain
  { id: 'wan->pihole',       from: 'wan',      to: 'pihole',       bus: 'ingress', kind: 'edge' },
  { id: 'pihole->sinkhole',  from: 'pihole',   to: 'sinkhole',     bus: 'drop',    kind: 'shunt' },
  { id: 'pihole->nginx',     from: 'pihole',   to: 'nginx-proxy-manager', bus: 'ingress', kind: 'edge' },

  // Primary TLS Distribution Bus (nginx -> primary app services)
  { id: 'nginx->ucdfs-live', from: 'nginx-proxy-manager', to: 'ucdfs-live',          bus: 'ucdfs' },
  { id: 'nginx->ucdfs-prod', from: 'nginx-proxy-manager', to: 'ucdfs-prod',          bus: 'ucdfs' },
  { id: 'nginx->ucdfs-stage',from: 'nginx-proxy-manager', to: 'ucdfs-stage',         bus: 'ucdfs' },
  { id: 'nginx->sharelatex', from: 'nginx-proxy-manager', to: 'sharelatex',          bus: 'overleaf' },
  { id: 'nginx->nextcloud',  from: 'nginx-proxy-manager', to: 'nextcloud',           bus: 'cloud' },
  { id: 'nginx->gym',        from: 'nginx-proxy-manager', to: 'gym',                 bus: 'gym' },
  { id: 'nginx->open-webui', from: 'nginx-proxy-manager', to: 'open-webui',          bus: 'ai' },
  { id: 'nginx->odysseus',   from: 'nginx-proxy-manager', to: 'odysseus-odysseus-1', bus: 'ai' },
  { id: 'nginx->serverdeck', from: 'nginx-proxy-manager', to: 'serverdeck',          bus: 'ops' },
  { id: 'nginx->homepage',   from: 'nginx-proxy-manager', to: 'homepage',            bus: 'ops' },

  // Internal Container Dependency Traces (eastbound / intra-cluster)
  { id: 'sharelatex->mongo', from: 'sharelatex',          to: 'mongo',                     bus: 'overleaf', internal: true },
  { id: 'sharelatex->redis', from: 'sharelatex',          to: 'redis',                     bus: 'overleaf', internal: true },
  { id: 'nextcloud->db',     from: 'nextcloud',           to: 'nextcloud-db',              bus: 'cloud',    internal: true },
  { id: 'gym->planner',      from: 'gym',                 to: 'gym-planner',               bus: 'gym',      internal: true },
  { id: 'gym->osrm',         from: 'gym',                 to: 'gym-osrm',                  bus: 'gym',      internal: true },
  { id: 'odysseus->chroma',  from: 'odysseus-odysseus-1', to: 'odysseus-chromadb-1',       bus: 'ai',       internal: true },
  { id: 'odysseus->searxng', from: 'odysseus-odysseus-1', to: 'odysseus-searxng-1',        bus: 'ai',       internal: true },
  { id: 'odysseus->ntfy',    from: 'odysseus-odysseus-1', to: 'odysseus-ntfy-1',           bus: 'ai',       internal: true },
  { id: 'serverdeck->gw',    from: 'serverdeck',          to: 'serverdeck-docker-gateway', bus: 'ops',      internal: true },
  { id: 'gw->portainer',     from: 'serverdeck-docker-gateway', to: 'portainer',           bus: 'ops',      internal: true },

  // CI/CD Self-Hosted Runner Deploy Trace
  { id: 'wan->runner',       from: 'wan',                 to: 'actions-runner',            bus: 'cicd',     kind: 'underpass' },
  { id: 'runner->stage',     from: 'actions-runner',      to: 'ucdfs-stage',               bus: 'cicd' },
  { id: 'stage->prod',       from: 'ucdfs-stage',         to: 'ucdfs-prod',                bus: 'cicd',     internal: true },
];

// Build 45°-chamfered KiCad PCB polyline between two pin coordinates
function buildPcbPath(x0, y0, x1, y1, kind = 'bus', laneOffset = 0) {
  const pts = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;

  if (kind === 'shunt' || kind === 'vstack') {
    // Vertical trace straight between stacked pins in the same column
    const midY = (y0 + y1) * 0.5;
    if (Math.abs(dx) > 3) {
      pts.push([x0, midY - 4 * Math.sign(dy || 1)], [x1, midY + 4 * Math.sign(dy || 1)]);
    }
    pts.push([x1, y1]);
  } else if (kind === 'underpass' && dx > 24) {
    // Drops immediately in the first gutter and runs along the lower PCB rail
    const gutterX = x0 + 12;
    const chamfer = Math.min(14, Math.abs(dy) * 0.35, Math.max(6, (x1 - gutterX) * 0.25));
    const sy = Math.sign(dy || 1);
    pts.push([gutterX, y0]);
    pts.push([gutterX + chamfer, y0 + sy * chamfer]);
    pts.push([gutterX + chamfer, y1 - sy * chamfer]);
    pts.push([gutterX + chamfer * 2, y1]);
    pts.push([x1, y1]);
  } else if (Math.abs(dy) < 3 && dx > 0) {
    pts.push([x1, y1]);
  } else if (dx > 20) {
    // Classic 45°-mitered PCB routing: horizontal -> 45° diagonal -> horizontal!
    const bendX = clamp(x0 + dx * 0.34 + laneOffset, x0 + 8, x1 - 12);
    const diag = Math.min(Math.abs(dy), Math.max(6, (x1 - bendX) * 0.68));
    const signY = Math.sign(dy);
    pts.push([bendX, y0]);
    pts.push([bendX + diag, y0 + signY * diag]);
    if (Math.abs(y0 + signY * diag - y1) > 1) {
      pts.push([bendX + diag, y1]);
    }
    pts.push([x1, y1]);
  } else {
    const jog = 12;
    pts.push([x0 + (dx >= 0 ? jog : -jog), y0]);
    pts.push([x0 + (dx >= 0 ? jog : -jog), y1]);
    pts.push([x1, y1]);
  }

  return finalizePath(pts);
}

// Horizontal -> 45° chamfer -> vertical lane -> 45° chamfer -> horizontal
function buildLanePath(x0, y0, x1, y1, laneX) {
  const sy = Math.sign(y1 - y0) || 1;
  const c = Math.max(0, Math.min(7, Math.abs(y1 - y0) / 2, laneX - x0 - 1, x1 - laneX - 1));
  const pts = [
    [x0, y0],
    [laneX - c, y0],
    [laneX, y0 + sy * c],
    [laneX, y1 - sy * c],
    [laneX + c, y1],
    [x1, y1],
  ];
  return finalizePath(pts);
}

function finalizePath(pts) {
  let total = 0;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], ay = pts[i][1];
    const bx = pts[i + 1][0], by = pts[i + 1][1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len > 0.5) {
      segs.push({ ax, ay, bx, by, len, start: total });
      total += len;
    }
  }
  return { pts, segs, total: Math.max(total, 1) };
}

function samplePath(path, u) {
  const target = clamp(u, 0, 1) * path.total;
  for (let i = 0; i < path.segs.length; i++) {
    const s = path.segs[i];
    if (target <= s.start + s.len || i === path.segs.length - 1) {
      const k = clamp((target - s.start) / s.len, 0, 1);
      return [s.ax + (s.bx - s.ax) * k, s.ay + (s.by - s.ay) * k];
    }
  }
  return path.pts[0];
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class PcbTraceEngine {
  constructor(boardEl, canvasEl, callbacks = {}) {
    this.boardEl = boardEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.cb = callbacks; // { onNodePulse, onLog, onDrop, onRouted, audio }

    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.routes = new Map();     // link.id -> { link, path }
    this.packets = [];           // active moving packets
    this.sparks = [];            // GND sinkhole & arrival ring ripples
    this.highlightNode = null;   // hovered / selected container id
    this.autoTraffic = true;
    this.ambientTimer = 0;
    this.routedCount = 1428;
    this.blockedCount = 569;
  }

  measure() {
    const rect = this.boardEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);

    const nodeRects = new Map();
    this.boardEl.querySelectorAll('[data-node]').forEach(el => {
      const r = el.getBoundingClientRect();
      nodeRects.set(el.dataset.node, {
        left: r.left - rect.left,
        right: r.right - rect.left,
        top: r.top - rect.top,
        bottom: r.bottom - rect.top,
        cx: (r.left + r.right) * 0.5 - rect.left,
        cy: (r.top + r.bottom) * 0.5 - rect.top,
      });
    });

    this.routes.clear();
    const specs = [];
    LINKS.forEach(link => {
      const a = nodeRects.get(link.from);
      const b = nodeRects.get(link.to);
      if (!a || !b) return;

      let x0, y0, x1, y1;
      let pathKind = link.kind || 'bus';
      if (link.kind === 'shunt') {
        x0 = a.cx; y0 = a.bottom;
        x1 = b.cx; y1 = b.top;
      } else if (link.reverse) {
        x0 = a.left; y0 = a.cy;
        x1 = b.right; y1 = b.cy;
      } else if (Math.abs(a.cx - b.cx) < 40 && b.top >= a.bottom - 6) {
        // Downward vertical stack connection inside same column
        x0 = a.cx; y0 = a.bottom;
        x1 = b.cx; y1 = b.top;
        pathKind = 'vstack';
      } else if (Math.abs(a.cx - b.cx) < 40 && a.top >= b.bottom - 6) {
        // Upward vertical stack connection inside same column (e.g. ucdfs-stage -> ucdfs-prod)
        x0 = a.cx; y0 = a.top;
        x1 = b.cx; y1 = b.bottom;
        pathKind = 'vstack';
      } else {
        x0 = a.right; y0 = a.cy;
        x1 = b.left;  y1 = b.cy;
      }
      specs.push({ link, x0, y0, x1, y1, pathKind });
    });

    // KiCad-style lane allocation: every left-to-right bus trace sharing a gutter gets
    // its own vertical lane. Upward runs are ordered by target y (farthest turns first),
    // downward runs mirror that, so traces nest instead of crossing.
    const gutters = new Map();
    specs.forEach(s => {
      if (s.pathKind !== 'bus' && s.pathKind !== 'edge') return;
      if (s.x1 - s.x0 <= 20 || Math.abs(s.y1 - s.y0) < 3) return;
      const key = Math.round(s.x0 / 24);
      if (!gutters.has(key)) gutters.set(key, []);
      gutters.get(key).push(s);
    });
    gutters.forEach(group => {
      const gx0 = Math.max(...group.map(s => s.x0));
      const gx1 = Math.min(...group.map(s => s.x1));
      const up = group.filter(s => s.y1 < s.y0).sort((p, q) => p.y1 - q.y1);
      const down = group.filter(s => s.y1 > s.y0).sort((p, q) => q.y1 - p.y1);
      const n = Math.max(up.length, down.length);
      const margin = 7;
      const avail = Math.max(0, gx1 - gx0 - margin * 2 - 12);
      const spacing = n > 1 ? Math.min(7, avail / (n - 1)) : 0;
      const start = gx0 + margin + 6 + (avail - spacing * (n - 1)) * 0.5;
      [up, down].forEach(side => side.forEach((s, i) => { s.laneX = start + i * spacing; }));
    });

    specs.forEach(s => {
      const path = s.laneX != null
        ? buildLanePath(s.x0, s.y0, s.x1, s.y1, s.laneX)
        : buildPcbPath(s.x0, s.y0, s.x1, s.y1, s.pathKind, 0);
      this.routes.set(s.link.id, { link: s.link, path });
    });
  }

  setHighlight(nodeId) {
    this.highlightNode = nodeId;
  }

  // Spawn a multi-hop chain of packets!
  // hops: [ { linkId, color, speed, onArriveLog, drop, fanout: [ ...subChains ] } ]
  dispatchChain(hops, delayMs = 0) {
    if (!hops || !hops.length) return;
    const launch = () => {
      const head = hops[0];
      const route = this.routes.get(head.linkId);
      if (!route) return;
      this.packets.push({
        route,
        u: 0,
        speed: head.speed || 260, // pixels per second!
        color: head.color || '#4ce896',
        size: head.size || 3.4,
        drop: !!head.drop,
        log: head.log || null,
        nextHops: hops.slice(1),
        fanout: head.fanout || null,
      });
      this.cb.onNodePulse?.(route.link.from, head.color);
    };
    if (delayMs > 0) setTimeout(launch, delayMs);
    else launch();
  }

  /* ---------- 5 Interactive Traffic Scenarios ---------- */

  triggerScenario(id, { silent = false } = {}) {
    const audio = this.cb.audio;
    if (!silent) audio?.relayClick(1320);

    if (id === 'telemetry') {
      // 47 Hz burst of 6 rapid E135 CAN-over-WebSocket frames!
      for (let i = 0; i < 6; i++) {
        const speedKmh = (94 + i * 2.3).toFixed(1);
        const packV = (292.8 - i * 0.1).toFixed(1);
        this.dispatchChain([
          { linkId: 'wan->pihole', color: '#3ce88e', speed: 460, size: 3.5 },
          { linkId: 'pihole->nginx', color: '#3ce88e', speed: 460, size: 3.5 },
          {
            linkId: 'nginx->ucdfs-live', color: '#3ce88e', speed: 480, size: 4.0,
            log: i === 0 || i === 5
              ? { tag: '47Hz', col: '#3ce88e', msg: `wss://live.shane-whelan.ie -> ucdfs-live [PACK ${packV}V · ${speedKmh} km/h · 2ms]` }
              : null,
          },
        ], i * 95);
      }
    } else if (id === 'deploy') {
      // GitHub webhook -> actions-runner -> ucdfs-stage -> approval -> ucdfs-prod!
      this.dispatchChain([
        {
          linkId: 'wan->runner', color: '#58a6ff', speed: 310, size: 4.2,
          log: { tag: 'HOOK', col: '#58a6ff', msg: 'github.com/swhelan123/ucdfs [tag v2.4.1] -> actions-runner' },
        },
        {
          linkId: 'runner->stage', color: '#f0ad42', speed: 270, size: 4.2,
          log: { tag: 'STAGE', col: '#f0ad42', msg: 'actions-runner -> ucdfs-stage [build OK · healthcheck PASS]' },
        },
        {
          linkId: 'stage->prod', color: '#3ce88e', speed: 240, size: 4.5,
          log: { tag: 'PROD', col: '#3ce88e', msg: 'ucdfs-stage -> ucdfs-prod [promoted to ucdfs.shane-whelan.ie · 200 OK]' },
        },
      ]);
    } else if (id === 'latex') {
      // Overleaf compile fanout into Mongo + Redis!
      this.dispatchChain([
        { linkId: 'wan->pihole', color: '#f0ad42', speed: 360 },
        { linkId: 'pihole->nginx', color: '#f0ad42', speed: 360 },
        {
          linkId: 'nginx->sharelatex', color: '#f0ad42', speed: 360, size: 4.2,
          log: { tag: 'TeX', col: '#f0ad42', msg: 'tex.shane-whelan.ie -> sharelatex [pdflatex Hybrid_SSSP_FYP.tex]' },
          fanout: [
            [{ linkId: 'sharelatex->redis', color: '#ff7b6b', speed: 320, log: { tag: 'SYNC', col: '#f0ad42', msg: 'sharelatex <-> redis [collab cursor state · 0.3ms]' } }],
            [{ linkId: 'sharelatex->mongo', color: '#4ce896', speed: 300, log: { tag: 'PDF', col: '#3ce88e', msg: 'sharelatex -> mongo [compiled 14pp IEEE PDF · 0 errors]' } }],
          ],
        },
      ]);
    } else if (id === 'ai') {
      // Open WebUI + Odysseus tool fanout (ChromaDB + SearXNG + ntfy)!
      this.dispatchChain([
        { linkId: 'wan->pihole', color: '#b18cfa', speed: 360 },
        { linkId: 'pihole->nginx', color: '#b18cfa', speed: 360,
          fanout: [
            [{ linkId: 'nginx->open-webui', color: '#b18cfa', speed: 340 }],
          ],
        },
        {
          linkId: 'nginx->odysseus', color: '#b18cfa', speed: 350, size: 4.2,
          log: { tag: 'LLM', col: '#b18cfa', msg: 'ai.shane-whelan.ie -> odysseus [agent tool-use fanout]' },
          fanout: [
            [{ linkId: 'odysseus->chroma', color: '#d4b8ff', speed: 300, log: { tag: 'RAG', col: '#b18cfa', msg: 'odysseus -> chromadb [top-6 vector chunks · 4.1ms]' } }],
            [{ linkId: 'odysseus->searxng', color: '#58d5ff', speed: 290, log: { tag: 'WEB', col: '#58d5ff', msg: 'odysseus -> searxng [private metasearch · 12 results]' } }],
            [{ linkId: 'odysseus->ntfy', color: '#f0ad42', speed: 280 }],
          ],
        },
      ]);
    } else if (id === 'ads') {
      // Mixed burst: 4 crimson ad-tracker DNS queries grounded by Pi-hole + clean Nextcloud & Gym sync!
      const trackers = ['ads.doubleclick.net', 'pixel.adsystem.com', 'telemetry.sdk.io', 'metrics.track.net'];
      trackers.forEach((dom, i) => {
        this.dispatchChain([
          { linkId: 'wan->pihole', color: '#f25f4c', speed: 380, size: 3.8 },
          {
            linkId: 'pihole->sinkhole', color: '#f25f4c', speed: 340, size: 4.0, drop: true,
            log: i % 2 === 0 ? { tag: 'DROP', col: '#f25f4c', msg: `DNS ${dom} -> pihole ⏚ GND [0.0.0.0 sinkholed]` } : null,
          },
        ], i * 115);
      });
      // Clean traffic passing right alongside the blocked ads!
      this.dispatchChain([
        { linkId: 'wan->pihole', color: '#4da6ff', speed: 360 },
        { linkId: 'pihole->nginx', color: '#4da6ff', speed: 360 },
        {
          linkId: 'nginx->nextcloud', color: '#4da6ff', speed: 350,
          fanout: [[{ linkId: 'nextcloud->db', color: '#4da6ff', speed: 300, log: { tag: 'SYNC', col: '#4da6ff', msg: 'cloud.shane-whelan.ie -> nextcloud -> mariadb [WebDAV 200 OK]' } }]],
        },
      ], 160);
      this.dispatchChain([
        { linkId: 'wan->pihole', color: '#ff8266', speed: 360 },
        { linkId: 'pihole->nginx', color: '#ff8266', speed: 360 },
        {
          linkId: 'nginx->gym', color: '#ff8266', speed: 350,
          fanout: [
            [{ linkId: 'gym->planner', color: '#ff8266', speed: 300 }],
            [{ linkId: 'gym->osrm', color: '#3ce88e', speed: 310, log: { tag: 'GYM', col: '#ff8266', msg: 'gym.shane-whelan.ie -> gym + osrm [85kg×8 logged · 6.4km route]' } }],
          ],
        },
      ], 280);
    }
  }

  // Ping any individual clicked container directly from J1!
  pingContainer(targetId, color = '#4ce896') {
    this.cb.audio?.relayClick(1500);
    const routeMap = {
      'pihole': [['wan->pihole']],
      'nginx-proxy-manager': [['wan->pihole'], ['pihole->nginx']],
      'ucdfs-live': [['wan->pihole'], ['pihole->nginx'], ['nginx->ucdfs-live']],
      'ucdfs-prod': [['wan->pihole'], ['pihole->nginx'], ['nginx->ucdfs-prod']],
      'ucdfs-stage': [['wan->pihole'], ['pihole->nginx'], ['nginx->ucdfs-stage']],
      'sharelatex': [['wan->pihole'], ['pihole->nginx'], ['nginx->sharelatex']],
      'mongo': [['wan->pihole'], ['pihole->nginx'], ['nginx->sharelatex'], ['sharelatex->mongo']],
      'redis': [['wan->pihole'], ['pihole->nginx'], ['nginx->sharelatex'], ['sharelatex->redis']],
      'nextcloud': [['wan->pihole'], ['pihole->nginx'], ['nginx->nextcloud']],
      'nextcloud-db': [['wan->pihole'], ['pihole->nginx'], ['nginx->nextcloud'], ['nextcloud->db']],
      'open-webui': [['wan->pihole'], ['pihole->nginx'], ['nginx->open-webui']],
      'odysseus-odysseus-1': [['wan->pihole'], ['pihole->nginx'], ['nginx->odysseus']],
      'odysseus-chromadb-1': [['wan->pihole'], ['pihole->nginx'], ['nginx->odysseus'], ['odysseus->chroma']],
      'odysseus-searxng-1': [['wan->pihole'], ['pihole->nginx'], ['nginx->odysseus'], ['odysseus->searxng']],
      'odysseus-ntfy-1': [['wan->pihole'], ['pihole->nginx'], ['nginx->odysseus'], ['odysseus->ntfy']],
      'gym': [['wan->pihole'], ['pihole->nginx'], ['nginx->gym']],
      'gym-planner': [['wan->pihole'], ['pihole->nginx'], ['nginx->gym'], ['gym->planner']],
      'gym-osrm': [['wan->pihole'], ['pihole->nginx'], ['nginx->gym'], ['gym->osrm']],
      'serverdeck': [['wan->pihole'], ['pihole->nginx'], ['nginx->serverdeck']],
      'serverdeck-docker-gateway': [['wan->pihole'], ['pihole->nginx'], ['nginx->serverdeck'], ['serverdeck->gw']],
      'portainer': [['wan->pihole'], ['pihole->nginx'], ['nginx->serverdeck'], ['serverdeck->gw'], ['gw->portainer']],
      'homepage': [['wan->pihole'], ['pihole->nginx'], ['nginx->homepage']],
      'actions-runner': [['wan->runner']],
    };
    const seq = routeMap[targetId];
    if (!seq) return;
    const hops = seq.map(([linkId], idx) => ({
      linkId,
      color,
      speed: 420,
      size: 4.0,
      log: idx === seq.length - 1
        ? { tag: 'PING', col: color, msg: `ICMP/HTTP probe -> ${targetId} [200 OK · healthy]` }
        : null,
    }));
    this.dispatchChain(hops);
  }

  /* ---------- Update & Draw PCB Copper Traces + Glowing Signals ---------- */

  step(dt) {
    // Ambient realistic server traffic when Auto-Traffic is enabled
    if (this.autoTraffic) {
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        const pool = ['telemetry', 'ads', 'latex', 'ai', 'deploy'];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        this.triggerScenario(pick, { silent: true });
        this.ambientTimer = 1.65 + Math.random() * 1.2;
      }
    }

    // Advance packets along 45° PCB polylines
    const nextPackets = [];
    for (const pkt of this.packets) {
      pkt.u += (pkt.speed * dt) / pkt.route.path.total;
      if (pkt.u < 1) {
        nextPackets.push(pkt);
      } else {
        // Packet reached destination IC pin!
        const endPt = pkt.route.path.pts[pkt.route.path.pts.length - 1];
        const destNode = pkt.route.link.to;
        this.cb.onNodePulse?.(destNode, pkt.color);

        if (pkt.log) this.cb.onLog?.(pkt.log);

        if (pkt.drop) {
          this.blockedCount++;
          this.cb.onDrop?.(this.blockedCount);
          this.cb.audio?.sinkholeZap();
          // Burst of crimson grounding sparks at ⏚ GND!
          for (let s = 0; s < 7; s++) {
            const a = Math.PI + (Math.random() - 0.5) * 2.4;
            const v = 25 + Math.random() * 55;
            this.sparks.push({
              x: endPt[0], y: endPt[1],
              vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7,
              life: 1, decay: 2.6 + Math.random(), color: '#f25f4c', kind: 'spark',
            });
          }
        } else {
          this.routedCount++;
          this.cb.onRouted?.(this.routedCount);
          this.sparks.push({ x: endPt[0], y: endPt[1], life: 1, decay: 2.8, color: pkt.color, kind: 'ring' });
          if (!pkt.nextHops?.length && !pkt.fanout) {
            this.cb.audio?.ackChord();
          }
        }

        if (pkt.nextHops?.length) {
          this.dispatchChain(pkt.nextHops);
        }
        if (pkt.fanout) {
          pkt.fanout.forEach(sub => this.dispatchChain(sub));
        }
      }
    }
    this.packets = nextPackets;

    // Step sparks & via rings
    this.sparks = this.sparks.filter(sp => {
      sp.life -= sp.decay * dt;
      if (sp.kind === 'spark') {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      return sp.life > 0;
    });

    this.draw();
  }

  draw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    const hi = this.highlightNode;

    // 1. Draw Etched PCB Copper Traces & Plated Vias
    for (const { link, path } of this.routes.values()) {
      const isRelated = hi && (link.from === hi || link.to === hi);
      const isDimmed = hi && !isRelated;

      ctx.beginPath();
      path.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));

      if (isRelated) {
        ctx.strokeStyle = link.kind === 'shunt' ? 'rgba(242, 95, 76, 0.9)' : 'rgba(232, 173, 68, 0.92)';
        ctx.lineWidth = 2.2;
      } else if (link.kind === 'shunt') {
        ctx.strokeStyle = isDimmed ? 'rgba(242, 95, 76, 0.12)' : 'rgba(242, 95, 76, 0.34)';
        ctx.lineWidth = 1.5;
      } else if (link.bus === 'cicd') {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isDimmed ? 'rgba(88, 166, 255, 0.10)' : 'rgba(88, 166, 255, 0.28)';
        ctx.lineWidth = 1.35;
      } else {
        ctx.strokeStyle = isDimmed ? 'rgba(127, 178, 145, 0.08)' : 'rgba(127, 178, 145, 0.24)';
        ctx.lineWidth = link.internal ? 1.25 : 1.5;
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.setLineDash([]);

      // Plated gold ENIG PCB pin pads / vias at trace endpoints
      const pStart = path.pts[0];
      const pEnd = path.pts[path.pts.length - 1];
      [pStart, pEnd].forEach(([vx, vy]) => {
        ctx.fillStyle = isRelated ? '#f0b84c' : 'rgba(216, 172, 92, 0.45)';
        ctx.beginPath();
        ctx.arc(vx, vy, isRelated ? 3.1 : 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#071712';
        ctx.beginPath();
        ctx.arc(vx, vy, 1.0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 2. Draw Glowing Signal Packets & Comet Tails
    for (const pkt of this.packets) {
      const path = pkt.route.path;
      const [hx, hy] = samplePath(path, pkt.u);
      const [tx, ty] = samplePath(path, Math.max(0, pkt.u - 26 / path.total));

      // Comet tail gradient
      const grad = ctx.createLinearGradient(tx, ty, hx, hy);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, pkt.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = pkt.size * 0.95;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      // Soft outer halo + crisp white-hot signal core
      ctx.fillStyle = pkt.color;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(hx, hy, pkt.size * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, pkt.size * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Draw Via Ripples & Pi-hole GND Sinkhole Sparks
    for (const sp of this.sparks) {
      ctx.save();
      ctx.globalAlpha = clamp(sp.life, 0, 1);
      if (sp.kind === 'ring') {
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3 + (1 - sp.life) * 11, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
