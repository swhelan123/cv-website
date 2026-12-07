(() => {
  'use strict';

  // ——— Nav scrolled border ———
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 20);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ——— Mobile menu ———
  const menuBtn = document.getElementById('menuBtn');
  const navLinks = document.getElementById('navLinks');
  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.textContent = open ? 'Close' : 'Menu';
    });
    navLinks.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => {
        navLinks.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.textContent = 'Menu';
      })
    );
  }

  // ——— Announcement bar (dismissal remembered per release) ———
  const announce = document.getElementById('announce');
  const ANNOUNCE_KEY = 'announce-dismissed:soundconnect-0.2.0';
  if (announce) {
    let dismissed = false;
    try { dismissed = localStorage.getItem(ANNOUNCE_KEY) === '1'; } catch (_) {}
    if (dismissed) announce.hidden = true;
    document.getElementById('announceClose')?.addEventListener('click', () => {
      announce.hidden = true;
      try { localStorage.setItem(ANNOUNCE_KEY, '1'); } catch (_) {}
    });
  }

  // ——— Project filters ———
  const chips = document.querySelectorAll('.project-filters .chip');
  const cards = document.querySelectorAll('.projects-grid .project-card');
  chips.forEach(chip => chip.addEventListener('click', () => {
    const f = chip.dataset.filter;
    chips.forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    cards.forEach(card => {
      card.hidden = f !== 'all' && !card.dataset.cat.split(' ').includes(f);
    });
  }));

  // ——— Home server: live card teaser + interactive 3D diorama tour ———
  const launch = document.querySelector('[data-fleet-launch]');
  if (launch) {
    import('./fleet/teaser.js?v=20261207a')
      .then(m => m.mountHomeServerTeaser(launch))
      .catch(() => {});
    let mod = null;
    const load = () => (mod ||= import('./fleet.js?v=20261207a').catch(err => { mod = null; throw err; }));
    const go = () => load()
      .then(m => m.openFleet(launch))
      .catch(err => console.warn('fleet tour failed to load', err));
    ['pointerenter', 'focus'].forEach(ev => launch.addEventListener(ev, load, { once: true }));
    launch.addEventListener('click', go);
    launch.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
  }

  // ——— FSUK 2027 countdown (date is provisional) ———
  const countdown = document.getElementById('fsukCountdown');
  if (countdown) {
    const fsuk = new Date(2027, 6, 13);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((fsuk - today) / 86400000);
    if (days > 0) countdown.textContent = `${days} days to go · 13 July (provisional)`;
    else countdown.closest('div')?.remove();
  }

  // ——— Scroll reveal ———
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        revealObserver.unobserve(e.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

  // ——— Active nav link on scroll ———
  const navAnchors = document.querySelectorAll('.nav-links a[href^="#"]');
  const sectionEls = [...navAnchors]
    .map(a => document.getElementById(a.getAttribute('href').slice(1)))
    .filter(Boolean);

  const navObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navAnchors.forEach(a => {
          a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`);
        });
      }
    });
  }, { rootMargin: '-15% 0px -75% 0px' });

  sectionEls.forEach(s => navObserver.observe(s));

  // ——— GitHub stats (public API, no token required) ———
  const setEl = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  const hideStatItem = (id) => {
    const el = document.getElementById(id);
    if (el) el.closest('.stat-item')?.remove();
  };
  const year = new Date().getFullYear();

  // Public repo count
  fetch('https://api.github.com/users/swhelan123')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => setEl('stat-repos', d.public_repos))
    .catch(() => hideStatItem('stat-repos'));

  // Total PRs authored
  fetch('https://api.github.com/search/issues?q=author:swhelan123+type:pr&per_page=1')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => setEl('stat-prs', d.total_count + '+'))
    .catch(() => hideStatItem('stat-prs'));

  // Contributions this year (via public contributions API)
  fetch(`https://github-contributions-api.jogruber.de/v4/swhelan123?y=${year}`)
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => {
      const count = d.total[year] ?? d.total[year - 1];
      if (count != null) setEl('stat-contributions', count);
      else hideStatItem('stat-contributions');
    })
    .catch(() => hideStatItem('stat-contributions'));

  // PR reviews this year
  fetch(`https://api.github.com/search/issues?q=type:pr+reviewed-by:swhelan123+updated:>=${year}-01-01&per_page=1`)
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => setEl('stat-reviews', d.total_count + '+'))
    .catch(() => hideStatItem('stat-reviews'));

})();
