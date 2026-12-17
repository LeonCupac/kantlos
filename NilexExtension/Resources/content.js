// Kantløs Nilex: gjør Nilex brukbar på mobil (utbrettet iPhone, 100 % zoom).
// 1) CSS som retter opp saksvisningen (Kendo-splitter) og fjerner Artikler-panelet.
// 2) Saksliste-tabeller: Emne får plassen, ekstremt brede kolonner krympes.
// 3) «Teknisk info»: kopierer sidestruktur uten tekst, navn eller feltverdier.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const isTop = window === window.top;

  // Ekstra spesifisitet: Nilex' egne media queries bruker !important med samme vekt,
  // og lastes etter oss på iPhone.
  const T = 'html body .new-tab-item-toppanel.ticket.ticket';
  const roleCss = (role, body) =>
    Array.from({ length: 60 }, (_, i) => `table.kn-${role}-${i + 1} > tbody > tr > td:nth-child(${i + 1})`).join(',\n') + ` { ${body} }`;

  const CSS = `
/* Saksvisning: skjul Artikler-panelet til høyre og den andre delelinjen */
${T} > .new-tab-item-rightpanel,
${T} > .k-splitbar ~ .k-splitbar { display: none !important; }

@media (min-width: 700px) {
/* Venstre felt-panel fast bredde, midten tar resten */
${T} > .new-tab-item-leftpanel { width: 280px !important; }
${T} > .k-splitbar { left: 280px !important; }
${T} > .midcoontentnew { left: 283px !important; width: calc(100% - 283px) !important; }
/* Nilex' egne media queries skyver midtpanelet 300px ut av syne mellom 768 og 900px */
${T} .new-tab-item-midpanel { margin: 0 !important; width: 100% !important; }
/* Sakshodet: knappene (status/skjema) brytes under i stedet for å havne utenfor */
${T} .form-container { flex: 1 1 auto !important; min-width: 0 !important; flex-wrap: wrap !important; }
${T} .form-inner { flex: 1 1 260px !important; min-width: 0 !important; }
${T} .ticket-header-container, ${T} .ticket-header-container .actions { flex-wrap: wrap !important; }
/* Felt med søkeknapp: plass til knappen på samme linje */
${T} .left-div-create-entity-control-div .deletesearch { width: calc(100% - 44px) !important; }
/* Bunnlinjen (hurtigsteg og status) går 50px for langt til høyre: hold den innenfor skjermen */
${T} .new-tab-item-bottompanel { margin-left: 0 !important; left: 50px !important; right: 0 !important; width: auto !important; box-sizing: border-box !important; padding-right: 8px !important; }
${T} .new-tab-item-bottompanel footer, ${T} .new-tab-item-bottompanel .pane.left { width: auto !important; max-width: 100% !important; }
}

/* Fanene i midten: fullt navn, sveip sideveis i stedet for avkuttet tekst */
${T} .middel-tab-container { white-space: nowrap !important; overflow-x: auto !important; overflow-y: hidden !important; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
${T} .middel-tab-container::-webkit-scrollbar { display: none; }
${T} .middel-tab-container > div { display: inline-block !important; width: auto !important; float: none !important; vertical-align: top; }
${T} .middel-tab-container .toppantab { width: auto !important; min-width: 0 !important; max-width: none !important; float: none !important; display: inline-block !important; }
${T} .middel-tab-container .toppantab span { overflow: visible !important; text-overflow: clip !important; }

/* Sakslister: Emne brytes over flere linjer i stedet for å kuttes */
${roleCss('emne', 'white-space: normal !important; text-overflow: clip !important; overflow: visible !important; word-break: break-word;')}

@media (max-width: 699px) {
/* Sammenbrettet: fanelinjen øverst skal ikke gjøre siden bredere enn skjermen */
html body #divmenu { width: auto !important; right: 0 !important; overflow: hidden !important; }
/* Sammenbrettet: dashbordet under topplinjen og i full bredde, uten statusdiagram */
html body #dashboardContainer { top: var(--kn-top, 71px) !important; left: 0 !important; right: 0 !important; width: auto !important; }
html body #dashboardContainer .right-region-wrapper { left: 0 !important; right: 0 !important; width: auto !important; padding: 0 6px !important; box-sizing: border-box !important; }
html body #dashboardContainer dashboard-status-chart { display: none !important; }
html body #divStatisticsSummary { height: auto !important; }
html body #yourDashboard, html body #yourDashboard > div, html body #yourDashboard .k-grid { width: 100% !important; max-width: 100% !important; box-sizing: border-box !important; }

/* Sakslister som kort: ID og status øverst, emne under, bruker nederst */
html body table.kn-cards { display: block !important; width: 100% !important; table-layout: auto !important; }
html body table.kn-cards > colgroup, html body table.kn-cards > thead { display: none !important; }
html body table.kn-cards > tbody { display: block !important; width: 100% !important; }
html body table.kn-cards > tbody > tr {
  display: grid !important; grid-template-columns: 1fr auto; grid-template-areas: "id status" "emne emne" "bruker bruker";
  column-gap: 8px; row-gap: 2px; padding: 10px 12px !important; border-bottom: 1px solid rgba(128,128,128,.25) !important; height: auto !important;
}
html body table.kn-cards > tbody > tr > td { display: none !important; }
html body table.kn-cards td, html body table.kn-cards td:focus, html body table.kn-cards .k-state-focused { outline: none !important; box-shadow: none !important; }
html body table.kn-cards > tbody { touch-action: pan-y !important; }
${roleCss('id', 'display: block !important; grid-area: id; padding: 0 !important; border: 0 !important; width: auto !important; font-size: 13px; opacity: .75;')}
${roleCss('status', 'display: block !important; grid-area: status; padding: 0 !important; border: 0 !important; width: auto !important; justify-self: end;')}
${roleCss('emne', 'display: block !important; grid-area: emne; padding: 2px 0 !important; border: 0 !important; width: auto !important; font-size: 16px; line-height: 1.3;')}
${roleCss('bruker', 'display: block !important; grid-area: bruker; padding: 0 !important; border: 0 !important; width: auto !important; font-size: 13px; opacity: .75;')}
}
`;

  let styleEl = null;
  let enabled = true;

  function applyCss() {
    if (!enabled) { if (styleEl) styleEl.remove(); return; }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'kantlos-nilex';
      styleEl.textContent = CSS;
    }
    const parent = document.head || document.documentElement;
    // Hold stilarket sist, så det vinner over Nilex-stiler som legges til senere.
    if (!styleEl.isConnected || (parent === document.head && parent.lastElementChild !== styleEl)) parent.append(styleEl);
  }

  // Sakslister (Kendo-grid): én tabell med <colgroup> som følger de synlige kolonnene.
  const EMNE = /^(emne|tittel|subject)$/i;
  const ID = /^id$/i;
  const STATUS = /^(status|fase \(status\))$/i;
  const BRUKER = /^(bruker|sluttbruker|innmelder)$/i;
  const MAX_COL = 200;
  const MIN_EMNE = 260;
  const original = new WeakMap();

  function fitGrid(table) {
    const grid = table.closest('.k-grid');
    if (!grid || !grid.offsetWidth) return;
    const cols = [...table.querySelectorAll(':scope > colgroup > col')];
    const row = table.querySelector('thead tr:last-child');
    if (!row || !cols.length) return;
    const ths = [...row.children].filter((th) => th.style.display !== 'none');
    if (ths.length !== cols.length) return;
    const emneIdx = ths.findIndex((th) => EMNE.test(th.textContent.trim()));
    if (emneIdx < 0) return;
    const all = [...row.children];
    const roles = { emne: emneIdx };
    ths.forEach((th, i) => {
      const t = th.textContent.trim();
      if (ID.test(t)) roles.id = i;
      else if (STATUS.test(t)) roles.status = i;
      else if (BRUKER.test(t)) roles.bruker = i;
    });
    const classes = Object.entries(roles).map(([role, i]) => `kn-${role}-${all.indexOf(ths[i]) + 1}`);
    classes.push('kn-cards');
    const current = [...table.classList].filter((c) => c.startsWith('kn-'));
    if (current.sort().join() !== [...classes].sort().join()) {
      current.forEach((c) => table.classList.remove(c));
      table.classList.add(...classes);
    }
    if (!original.has(table)) original.set(table, { cols: cols.map((c) => c.style.width), table: table.style.width });
    let others = 0;
    cols.forEach((c, i) => {
      if (i === emneIdx) return;
      let w = parseFloat(c.style.width) || c.offsetWidth || 0;
      if (w > MAX_COL) { w = MAX_COL; c.style.width = w + 'px'; }
      others += w;
    });
    const avail = grid.clientWidth - 2;
    const emne = Math.max(MIN_EMNE, avail - others);
    const want = emne + 'px';
    if (cols[emneIdx].style.width !== want) cols[emneIdx].style.width = want;
    const total = (others + emne) + 'px';
    if (table.style.width !== total) table.style.width = total;
  }

  function restoreGrids() {
    document.querySelectorAll('.k-grid table').forEach((table) => {
      const o = original.get(table);
      if (!o) return;
      const cols = [...table.querySelectorAll(':scope > colgroup > col')];
      cols.forEach((c, i) => { if (o.cols[i] !== undefined) c.style.width = o.cols[i]; });
      table.style.width = o.table;
      [...table.classList].filter((c) => c.startsWith('kn-')).forEach((c) => table.classList.remove(c));
      original.delete(table);
    });
  }

  let pending = false;
  function schedule() {
    if (pending || !enabled) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      applyCss();
      const top = document.getElementById('top-pane');
      if (top) {
        const h = Math.round(top.getBoundingClientRect().height) + 1 + 'px';
        if (document.documentElement.style.getPropertyValue('--kn-top') !== h) document.documentElement.style.setProperty('--kn-top', h);
      }
      document.querySelectorAll('.k-grid table').forEach(fitGrid);
    }, 30);
  }

  function setEnabled(on) {
    enabled = on;
    if (on) schedule(); else { applyCss(); restoreGrids(); }
  }

  // Kortvisning (sammenbrettet): Kendo-griden fanger berøring for markering og viser en
  // forhåndsvisning ved «hover», så siden verken scroller eller åpner saken. Vi holder alle
  // berørings- og musehendelser i kortene unna Nilex, lar Safari scrolle selv, og åpner
  // saken ved et rent trykk gjennom Kendo i sidens egen kontekst.
  const PAGE_SCRIPT = `(() => {
    if (window.__knOpen) return; window.__knOpen = true;
    document.addEventListener('kn-open-row', (e) => {
      const tr = e.target;
      const $ = window.jQuery;
      if (!$ || !tr) return;
      const grid = $(tr).closest('.k-grid').data('kendoGrid');
      if (!grid) return;
      // grid.select() utløser normalt «change» selv (som åpner saken). Bare hvis den ikke
      // gjorde det, utløser vi den, ellers åpnes saken to ganger.
      let fired = false;
      const mark = () => { fired = true; };
      grid.one('change', mark);
      grid.clearSelection();
      grid.select(tr);
      if (!fired) { grid.unbind('change', mark); grid.trigger('change'); }
    });
  })();`;

  function injectPageScript() {
    if (document.getElementById('kantlos-nilex-page')) return;
    const el = document.createElement('script');
    el.id = 'kantlos-nilex-page';
    el.textContent = PAGE_SCRIPT;
    (document.head || document.documentElement).append(el);
  }

  // Nilex (Kendo-splitterne) stopper fingerbevegelser på iPhone, så siden ikke
  // scroller. Vi scroller selv: finn nærmeste rullbare boks og flytt den med fingeren,
  // med litt fart etter at fingeren slippes. Trykk på sakskort åpner saken via Kendo.
  const narrowOn = () => enabled && window.innerWidth < 700;

  function findScroller(el) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      if (n.nodeType !== 1) continue;
      const oy = getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
    }
    const se = document.scrollingElement;
    return se && se.scrollHeight > se.clientHeight + 1 ? se : null;
  }

  let lastTouch = 0;
  const touchRecently = () => Date.now() - lastTouch < 1000;

  function guardGridTouch() {
    window.addEventListener('touchstart', () => { lastTouch = Date.now(); }, { capture: true, passive: true });
    window.addEventListener('touchend', () => { lastTouch = Date.now(); }, { capture: true, passive: true });
    let st = null; // { row, scroller, x0, y0, lastY, lastT, v, mode, t0 }
    let glide = 0;

    // Rader i Nilex-lister (kort sammenbrettet, vanlig tabell utbrettet). Avkrysningsbokser får være.
    const cardRow = (t) => {
      if (!t || !t.closest || t.closest('input, a[href], button, .nsp-grid-selection-checkbox')) return null;
      return t.closest('.k-grid table.k-selectable > tbody > tr:not(.k-grouping-row):not(.k-detail-row)');
    };
    const editable = (t) => t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], .k-editor');

    window.addEventListener('touchstart', (e) => {
      cancelAnimationFrame(glide);
      st = null;
      if (!enabled || e.touches.length !== 1 || editable(e.target)) return;
      const p = e.touches[0];
      const row = cardRow(e.target);
      st = { row, scroller: findScroller(e.target), x0: p.clientX, y0: p.clientY, lastY: p.clientY, lastT: Date.now(), t0: Date.now(), v: 0, mode: null };
      if (row) e.stopPropagation();
    }, { capture: true, passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!st) return;
      const p = e.touches[0];
      if (!p) return;
      const dx = p.clientX - st.x0;
      const dy = p.clientY - st.y0;
      if (!st.mode && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        // Sideveis (fanerader) får Safari ta seg av selv.
        st.mode = Math.abs(dy) >= Math.abs(dx) && st.scroller ? 'scroll' : 'native';
      }
      if (st.mode === 'scroll') {
        e.preventDefault();
        e.stopPropagation();
        const now = Date.now();
        const step = p.clientY - st.lastY;
        st.scroller.scrollTop -= step;
        const dt = Math.max(1, now - st.lastT);
        st.v = 0.8 * (step / dt) + 0.2 * st.v;
        st.lastY = p.clientY;
        st.lastT = now;
      } else if (st.row) {
        e.stopPropagation();
      }
    }, { capture: true, passive: false });

    window.addEventListener('touchend', (e) => {
      if (!st) return;
      const s0 = st;
      st = null;
      if (s0.mode === 'scroll') {
        e.stopPropagation();
        let v = Date.now() - s0.lastT > 80 ? 0 : s0.v; // px per ms
        let last = performance.now();
        const el = s0.scroller;
        const tick = (now) => {
          const dt = now - last;
          last = now;
          el.scrollTop -= v * dt;
          v *= Math.pow(0.995, dt);
          if (Math.abs(v) > 0.02) glide = requestAnimationFrame(tick);
        };
        if (Math.abs(v) > 0.1) glide = requestAnimationFrame(tick);
        return;
      }
      if (!s0.row) return;
      e.stopPropagation();
      if (s0.mode || Date.now() - s0.t0 > 700) return;
      // Ikke la Safari lage mus- og klikkhendelser (de utløser forhåndsvisningen).
      e.preventDefault();
      injectPageScript();
      s0.row.dispatchEvent(new CustomEvent('kn-open-row', { bubbles: true }));
    }, { capture: true, passive: false });

    window.addEventListener('touchcancel', (e) => {
      if (st && st.row) e.stopPropagation();
      st = null;
    }, { capture: true, passive: true });

    // Mus/peker-hendelser fra trykk i kortene (forhåndsvisning, markering) stoppes også.
    for (const type of ['mouseover', 'mouseout', 'mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'pointermove', 'pointerover']) {
      window.addEventListener(type, (e) => {
        if (enabled && e.isTrusted && touchRecently() && cardRow(e.target)) e.stopPropagation();
      }, { capture: true });
    }
  }

  function start() {
    guardGridTouch();
    applyCss();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    schedule();
  }

  if (isTop) {
    if (document.documentElement) start();
    else {
      const wait = new MutationObserver(() => {
        if (document.documentElement) { wait.disconnect(); start(); }
      });
      wait.observe(document, { childList: true });
    }
    window.addEventListener('resize', schedule);
    // Ved bretting (smal <-> bred) får Nilex/Kendo regne ut panelene på nytt.
    let wasNarrow = window.innerWidth < 700;
    window.addEventListener('resize', () => {
      const n = window.innerWidth < 700;
      if (n === wasNarrow) return;
      wasNarrow = n;
      setTimeout(() => window.dispatchEvent(new Event('resize')), 350);
    });
    api.storage.local.get('nilexOff').then((r) => setEnabled(!(r && r.nilexOff)), () => {});
    api.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.nilexOff) setEnabled(!ch.nilexOff.newValue);
    });
  }

  // Bare struktur: tagg, id, klasser, rolle, posisjon og størrelse. Aldri tekst eller verdier.
  function label(el) {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    if (cls.length) s += '.' + cls.slice(0, 6).join('.');
    const role = el.getAttribute('role');
    if (role) s += `[role=${role}]`;
    if (el.tagName === 'IFRAME') {
      try { s += ` src=${new URL(el.src, location.href).pathname}`; } catch (_) {}
    }
    return s;
  }

  function box(el) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    let s = ` [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}]`;
    if (cs.position !== 'static') s += ' ' + cs.position;
    if (cs.display === 'flex' || cs.display === 'grid' || cs.display === 'table') s += ' ' + cs.display;
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') s += ` ov:${cs.overflowX}/${cs.overflowY}`;
    return s;
  }

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'BR', 'PATH', 'G', 'USE']);

  function walk(el, depth, out, maxDepth) {
    if (out.length > 4000) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 && r.height < 2 && getComputedStyle(el).display === 'none') return;
    out.push('  '.repeat(depth) + label(el) + box(el));
    if (depth >= maxDepth) return;
    const kids = [...el.children].filter((c) => !SKIP.has(c.tagName.toUpperCase()));
    // Gjentatte søsken (tabellrader, listeelementer): vis tre, tell resten.
    let i = 0;
    while (i < kids.length) {
      const sig = label(kids[i]).replace(/#[^.\[ ]*/, '');
      let j = i;
      while (j < kids.length && label(kids[j]).replace(/#[^.\[ ]*/, '') === sig) j++;
      const run = j - i;
      const show = run > 4 ? 3 : run;
      for (let k = i; k < i + show; k++) walk(kids[k], depth + 1, out, maxDepth);
      if (run > show) out.push('  '.repeat(depth + 1) + `… +${run - show} like`);
      i = j;
    }
  }

  function snapshot() {
    const vv = window.visualViewport;
    const meta = document.querySelector('meta[name=viewport]');
    const head = [
      `url: ${location.pathname}${location.hash.replace(/\d{3,}/g, 'N')}`,
      `ramme: ${isTop ? 'topp' : 'iframe'}`,
      `innerWidth x innerHeight: ${innerWidth} x ${innerHeight}`,
      `screen: ${screen.width} x ${screen.height}, dpr ${devicePixelRatio}`,
      `visualViewport: ${vv ? `${Math.round(vv.width)} x ${Math.round(vv.height)}, scale ${vv.scale.toFixed(2)}` : '-'}`,
      `viewport-meta: ${meta ? meta.content : '(ingen)'}`,
      `stilark: ${[...document.styleSheets].map((s) => { try { return new URL(s.href).pathname.split('/').pop(); } catch (_) { return 'inline'; } }).join(', ')}`,
      `rammeverk: ${[window.angular && 'angularjs', window.ng && 'angular', window.kendo && 'kendo ' + (window.kendo.version || ''), window.jQuery && 'jquery ' + window.jQuery.fn.jquery, window.React && 'react', window.Vue && 'vue'].filter(Boolean).join(', ') || '?'}`,
      ''
    ];
    const out = [];
    walk(document.body, 0, out, 40);
    return head.concat(out).join('\n');
  }

  // Iframes sender sin struktur opp til toppen, så knappen får med alt.
  const frameDumps = new Map();
  if (isTop) {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.kantlosNilexDump) frameDumps.set(e.data.id, e.data.text);
    });
  } else {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.kantlosNilexAsk) {
        window.top.postMessage({ kantlosNilexDump: true, id: location.pathname + Math.random(), text: snapshot() }, '*');
      }
    });
  }

  if (isTop) {
    api.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg && msg.type === 'nilex:status') { reply({ enabled }); return; }
      if (!msg || msg.type !== 'nilex:dump') return;
      frameDumps.clear();
      document.querySelectorAll('iframe').forEach((f) => {
        try { f.contentWindow.postMessage({ kantlosNilexAsk: true }, '*'); } catch (_) {}
      });
      setTimeout(() => {
        let text = snapshot();
        for (const t of frameDumps.values()) text += '\n\n===== IFRAME =====\n' + t;
        reply({ text });
      }, 600);
      return true;
    });
  }
})();
