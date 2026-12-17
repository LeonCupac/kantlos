// Kantløs Nilex: gjør Nilex brukbar på mobil.
// Versjon 0: bare innsamling av sidestruktur (ingen tekst, navn eller feltverdier),
// så vi vet hva som skal tilpasses.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const isTop = window === window.top;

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
