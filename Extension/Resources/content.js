// Kantløs: lar nettsider bruke hele bredden i Safari på brettbar iPhone,
// og flytter knapper øverst i hjørnet vekk fra kamera og statuslinje.
(() => {
  if (window.top !== window) return;
  if (window.__kantlos) return;
  window.__kantlos = true;

  const api = globalThis.browser || globalThis.chrome;
  const host = location.hostname;

  // Hvor høyt (CSS-piksler) området med klokke, kamera og statusikoner er.
  const ZONE_HEIGHT = 170;
  // Luft mellom flyttet knapp og kanten av området.
  const MARGIN = 10;

  const INTERACTIVE =
    'a[href],button,[role="button"],[role="link"],[role="menuitem"],input:not([type="hidden"]),' +
    'select,textarea,summary,label[for],[onclick],[tabindex]:not([tabindex="-1"])';

  let enabled = false;
  let metaObserver = null;
  let domObserver = null;
  let scanTimer = null;
  let lastInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  /** element -> { offset, originalTranslate } */
  const shifted = new Map();

  // ---------- viewport ----------
  //
  // Når Safari viser knappekolonnen ved siden av siden, legger den ut siden
  // med en smalere bredde enn skjermen. Vi ber om full skjermbredde i
  // viewport-taggen, så siden tegnes helt ut under kolonnen.

  let baseWidth = 0;     // bredden Safari ga siden selv (CSS-piksler)
  let targetWidth = 0;   // bredden vi ber om (hele skjermen)
  let lastScreen = 0;

  function screenWidth() {
    const a = screen.width, b = screen.height;
    const landscape = window.matchMedia && window.matchMedia('(orientation: landscape)').matches;
    return landscape ? Math.max(a, b) : Math.min(a, b);
  }

  function buildContent(original, width) {
    const parts = original
      .split(/[,;]/)
      .map((p) => p.trim())
      .filter((p) => p && !/^(width|viewport-fit)\s*=/i.test(p));
    if (width) parts.unshift(`width=${width}`);
    parts.push('viewport-fit=cover');
    return parts.join(', ');
  }

  function patchMeta(meta) {
    if (meta.dataset.kantlosPatched === '1') {
      // Siden kan ha skrevet over taggen; legg vår versjon tilbake.
      const want = buildContent(meta.dataset.kantlosOriginal || '', targetWidth);
      if (meta.getAttribute('content') !== want) meta.setAttribute('content', want);
      return;
    }
    const original = meta.getAttribute('content') || '';
    // Siden er ikke laget for mobil: la den være.
    if (!/width\s*=\s*device-width/i.test(original) && !/initial-scale/i.test(original)) return;
    meta.dataset.kantlosOriginal = original;
    // Mål bredden Safari selv ga siden, før vi endrer noe.
    baseWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    lastScreen = screenWidth();
    targetWidth = lastScreen - baseWidth >= 20 ? lastScreen : 0;
    meta.dataset.kantlosPatched = '1';
    meta.setAttribute('content', buildContent(original, targetWidth));
  }

  function unpatchMeta(meta) {
    if (meta.dataset.kantlosPatched !== '1') return;
    meta.setAttribute('content', meta.dataset.kantlosOriginal || '');
    delete meta.dataset.kantlosPatched;
    delete meta.dataset.kantlosOriginal;
  }

  function viewportMetas() {
    return document.querySelectorAll('meta[name="viewport" i]');
  }

  /** Skjermen er rotert eller brettet: mål på nytt. */
  function remeasure() {
    if (!enabled) return;
    if (screenWidth() === lastScreen) return;
    const metas = viewportMetas();
    if (metas.length === 0) return;
    if (metaObserver) metaObserver.disconnect();
    metas.forEach(unpatchMeta);
    requestAnimationFrame(() => {
      metas.forEach(patchMeta);
      observeHead();
      scheduleScan(50);
    });
  }

  function handleMetaRecords(records) {
    for (const r of records) {
      if (r.type === 'attributes') {
        const m = r.target;
        if (m.matches && m.matches('meta[name="viewport" i]')) patchMeta(m);
        continue;
      }
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1) continue;
        if ((n.tagName === 'STYLE' || n.tagName === 'LINK') && !(n.id || '').startsWith('kantlos-')) scheduleVw(300);
        if (n.matches('meta[name="viewport" i]')) patchMeta(n);
        else if (n.querySelectorAll) n.querySelectorAll('meta[name="viewport" i]').forEach(patchMeta);
      }
    }
  }

  const OBSERVE = { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] };

  function observeHead() {
    if (!metaObserver) return;
    metaObserver.observe(document.head || document.documentElement || document, OBSERVE);
  }

  function startMetaWatch() {
    viewportMetas().forEach(patchMeta);
    if (metaObserver) return;
    metaObserver = new MutationObserver(handleMetaRecords);
    metaObserver.observe(document.documentElement || document, OBSERVE);
    // Etter at siden er lastet holder det å følge med på <head>.
    const narrow = () => {
      if (!metaObserver) return;
      handleMetaRecords(metaObserver.takeRecords());
      metaObserver.disconnect();
      viewportMetas().forEach(patchMeta);
      observeHead();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', narrow, { once: true });
    else narrow();
  }

  function stopMetaWatch() {
    if (metaObserver) metaObserver.disconnect();
    metaObserver = null;
    viewportMetas().forEach(unpatchMeta);
    baseWidth = 0;
    targetWidth = 0;
  }

  // ---------- måling ----------

  function readInsets() {
    const root = document.body || document.documentElement;
    if (!root) return lastInsets;
    const p = document.createElement('div');
    p.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
    root.appendChild(p);
    const cs = getComputedStyle(p);
    const r = {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
    };
    p.remove();
    lastInsets = r;
    return r;
  }

  /** Områdene øverst i hjørnet som dekkes av klokke, kamera og statusikoner. */
  function zones(ins) {
    const W = document.documentElement.clientWidth || window.innerWidth;
    const h = ZONE_HEIGHT + ins.top;
    // Kolonnen: det vi la til av bredde, eller safe-area hvis Safari bruker det.
    const column = Math.max(targetWidth ? targetWidth - baseWidth : 0, ins.right);
    const z = [];
    if (column > 0) z.push({ side: 'right', left: W - column, right: W, top: 0, bottom: h });
    if (ins.left > 0) z.push({ side: 'left', left: 0, right: ins.left, top: 0, bottom: h });
    return z;
  }

  function isPinned(el) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos === 'fixed' || pos === 'sticky') return true;
    }
    return false;
  }

  /** Rektangelet slik det ville vært uten vår forskyvning (også fra foreldre). */
  function originalRect(el) {
    const r = el.getBoundingClientRect();
    let dx = 0;
    for (const [node, s] of shifted) if (node === el || node.contains(el)) dx += s.offset;
    return { left: r.left - dx, right: r.right - dx, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  }

  function applyShift(el, offset) {
    const s = shifted.get(el);
    if (s && Math.abs(s.offset - offset) < 0.5) return;
    if (!s) shifted.set(el, { offset, originalTranslate: el.style.getPropertyValue('translate'), originalPriority: el.style.getPropertyPriority('translate') });
    else s.offset = offset;
    el.style.setProperty('translate', `${offset}px 0`, 'important');
  }

  function clearShift(el) {
    const s = shifted.get(el);
    if (!s) return;
    if (s.originalTranslate) el.style.setProperty('translate', s.originalTranslate, s.originalPriority);
    else el.style.removeProperty('translate');
    shifted.delete(el);
  }

  function clearAll() {
    for (const el of [...shifted.keys()]) clearShift(el);
  }

  function clearDialogs() {
    for (const el of [...narrowed.keys()]) restoreNarrowed(el);
  }

  /** Ligger elementet inne i en karusell eller annen sidelengs-rulleliste? */
  function insideScroller(el) {
    const W = document.documentElement.clientWidth || window.innerWidth;
    for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') {
        if (n.scrollWidth > n.clientWidth + 2 && n.getBoundingClientRect().width > W * 0.5) return true;
      }
    }
    return false;
  }

  function isClickable(el) {
    if (el.matches(INTERACTIVE)) return true;
    const r = el.getBoundingClientRect();
    if (r.width > 90 || r.height > 90) return false;
    return getComputedStyle(el).cursor === 'pointer';
  }

  // Kandidater: klikkbare ting øverst til høyre som står fast eller ligger
  // øverst på siden. Finnes ved full gjennomgang, og måles på nytt ved scrolling.
  let candidates = [];

  function collectCandidates(W, zoneBottom) {
    const out = [];
    const all = document.body.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.id === 'kantlos-lock') continue;
      const r = originalRect(el);
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= W * 0.5) continue;
      if (r.width > W * 0.6) continue;
      // Billig sjekk først: verken øverst på siden eller øverst på skjermen.
      if (r.top + window.scrollY >= zoneBottom && r.top >= zoneBottom) continue;
      if (!isClickable(el)) continue;
      const pinned = isPinned(el);
      const top = pinned ? r.top : r.top + window.scrollY;
      if (top >= zoneBottom) continue;
      if (insideScroller(el)) continue;
      out.push(el);
    }
    return out;
  }

  function scan(full = true) {
    scanTimer = null;
    if (!enabled || !document.body) return;
    const ins = readInsets();
    const zs = zones(ins).filter((z) => z.side === 'right');
    if (zs.length === 0) {
      candidates = [];
      clearAll();
      fitDialogs();
      return;
    }
    const zone = zs[0];
    const W = document.documentElement.clientWidth || window.innerWidth;

    if (full) fitDialogs();
    if (full || candidates.length === 0) candidates = collectCandidates(W, zone.bottom);
    candidates = candidates.filter((el) => el.isConnected);

    // Mål hver kandidat slik den ser ut på skjermen nå (uten vår forskyvning).
    const measured = [];
    for (const el of candidates) {
      const r = originalRect(el);
      if (r.width === 0 || r.height === 0) continue;
      const pinned = isPinned(el);
      // Ikke-faste elementer flyttes bare når de er øverst på siden.
      if (!pinned && r.top + window.scrollY >= zone.bottom) continue;
      measured.push({ el, r });
    }

    // Hvilke ligger under kamera/klokke akkurat nå?
    const hits = measured.filter(({ r }) => r.right > zone.left && r.bottom > zone.top && r.top < zone.bottom);
    if (hits.length === 0) {
      clearAll();
      return;
    }

    // Flytt hele gruppen like langt, så knappene beholder avstanden seg imellom.
    let offset = 0;
    let bandTop = Infinity;
    let bandBottom = -Infinity;
    for (const { r } of hits) {
      offset = Math.max(offset, r.right - zone.left + MARGIN);
      bandTop = Math.min(bandTop, r.top);
      bandBottom = Math.max(bandBottom, r.bottom);
    }
    const movers = measured
      .filter(({ r }) => r.bottom > bandTop - 4 && r.top < bandBottom + 4)
      .map(({ el }) => el);
    // Ikke flytt både et element og noe inni det (da flyttes det dobbelt).
    const moverSet = new Set(movers);
    const roots = movers.filter((el) => {
      for (let n = el.parentElement; n; n = n.parentElement) if (moverSet.has(n)) return false;
      return true;
    });
    // Klatre opp til den minste gruppen knappen hører til (f.eks. «Logg på» +
    // meny med skillestrek), så skillestreker og ikoner følger med.
    const groupOf = (el) => {
      let best = el;
      for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        const r = originalRect(n);
        if (r.width === 0 && r.height === 0) continue; // display: contents o.l.
        if (r.width > W * 0.6 || r.left < W * 0.3 || r.height > ZONE_HEIGHT) break;
        best = n;
      }
      return best;
    };
    const grouped = [...new Set(roots.map(groupOf))];
    const groupedSet = new Set(grouped);
    const finalRoots = grouped.filter((el) => {
      for (let n = el.parentElement; n; n = n.parentElement) if (groupedSet.has(n)) return false;
      return true;
    });
    const rootSet = new Set(finalRoots);

    for (const el of [...shifted.keys()]) if (!rootSet.has(el)) clearShift(el);
    for (const el of finalRoots) applyShift(el, -offset);
  }

  let pendingFull = false;
  function scheduleScan(delay = 150, full = true) {
    if (!enabled) return;
    pendingFull = pendingFull || full;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      const f = pendingFull;
      pendingFull = false;
      scan(f);
    }, delay);
  }

  let scrollQueued = false;
  function onScroll() {
    snapBack();
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      scheduleScan(80, false);
    });
  }

  function onResize() {
    remeasure();
    scheduleVw();
    scheduleScan();
  }

  function startLayoutWatch() {
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener('scroll', snapBack, { passive: true });
    window.addEventListener('load', () => { scheduleVw(0); scheduleScan(0); });
    document.addEventListener('DOMContentLoaded', () => { scheduleVw(0); scheduleScan(0); }, { once: true });
    document.addEventListener('load', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'LINK' || t.tagName === 'STYLE')) scheduleVw(100);
    }, true);
    if (!domObserver) {
      domObserver = new MutationObserver(() => scheduleScan(300));
      const attach = () => {
        if (document.body) domObserver.observe(document.body, { childList: true, subtree: true });
      };
      if (document.body) attach();
      else document.addEventListener('DOMContentLoaded', attach, { once: true });
    }
    scheduleScan(0);
  }

  function stopLayoutWatch() {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.removeEventListener('scroll', onScroll);
    if (window.visualViewport) window.visualViewport.removeEventListener('scroll', snapBack);
    if (domObserver) domObserver.disconnect();
    domObserver = null;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = null;
    clearAll();
  }

  // ---------- vw-enheter ----------
  //
  // Safari regner fortsatt «100vw» som den smale bredden, mens siden nå er
  // bredere. Sider som bruker vw (f.eks. «margin: 0 calc(50% - 50vw)» for å
  // gå kant til kant) blir da skjeve. Vi skriver om vw-reglene til piksler
  // basert på den faktiske bredden.

  let vwStyle = null;
  let vwTimer = null;
  const VW_RE = /(-?\d*\.?\d+)vw\b/g;

  function measureVw() {
    const root = document.body || document.documentElement;
    if (!root) return 0;
    const p = document.createElement('div');
    p.style.cssText = 'position:absolute;top:0;left:0;width:100vw;height:0;visibility:hidden;pointer-events:none;';
    root.appendChild(p);
    const w = p.getBoundingClientRect().width;
    p.remove();
    return w;
  }

  function wrapConditions(rule, text) {
    for (let r = rule.parentRule; r; r = r.parentRule) {
      if (typeof CSSMediaRule !== 'undefined' && r instanceof CSSMediaRule) text = `@media ${r.conditionText || r.media.mediaText}{${text}}`;
      else if (typeof CSSSupportsRule !== 'undefined' && r instanceof CSSSupportsRule) text = `@supports ${r.conditionText}{${text}}`;
      else return null; // @layer, @container o.l.: hopp over heller enn å gjette
    }
    return text;
  }

  function rewriteVw() {
    vwTimer = null;
    if (!enabled || !targetWidth) return removeVw();
    const layoutW = document.documentElement.clientWidth;
    const vwW = measureVw();
    if (!vwW || Math.abs(vwW - layoutW) < 1) return removeVw();
    const unit = layoutW / 100;
    const out = [];
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule.selectorText !== undefined && rule.style) {
          if (!rule.cssText.includes('vw')) continue;
          const decls = [];
          for (let i = 0; i < rule.style.length; i++) {
            const prop = rule.style[i];
            const val = rule.style.getPropertyValue(prop);
            if (!val.includes('vw')) continue;
            const nv = val.replace(VW_RE, (_, n) => `${(parseFloat(n) * unit).toFixed(3)}px`);
            const imp = rule.style.getPropertyPriority(prop) ? ' !important' : '';
            decls.push(`${prop}:${nv}${imp}`);
          }
          if (decls.length) {
            const text = wrapConditions(rule, `${rule.selectorText}{${decls.join(';')}}`);
            if (text) out.push(text);
          }
        } else if (rule.cssRules) {
          walk(rule.cssRules);
        }
      }
    };
    for (const sheet of document.styleSheets) {
      if (sheet.ownerNode && sheet.ownerNode.id && sheet.ownerNode.id.startsWith('kantlos-')) continue;
      let rules;
      try { rules = sheet.cssRules; } catch (_) { continue; } // annet domene: kan ikke leses
      if (rules) walk(rules);
    }
    if (!vwStyle) {
      vwStyle = document.createElement('style');
      vwStyle.id = 'kantlos-vw';
    }
    vwStyle.textContent = out.join('\n');
    // Sist i dokumentet, så den vinner over sidens egne regler.
    const parent = document.head || document.documentElement;
    if (vwStyle.parentNode !== parent || vwStyle.nextSibling) parent.appendChild(vwStyle);
  }

  function removeVw() {
    if (vwStyle) vwStyle.remove();
  }

  function scheduleVw(delay = 200) {
    if (!enabled) return;
    if (vwTimer) clearTimeout(vwTimer);
    vwTimer = setTimeout(rewriteVw, delay);
  }

  // ---------- trykk under kolonnen ----------
  //
  // Safari sender ikke trykk i det utvidede området videre til riktig element
  // (treff-testen ser bare den smale delen). Vi fanger opp korte trykk der,
  // finner selv elementet under fingeren og trykker på det.

  const tapStats = { seen: 0, forwarded: 0, last: '-' };
  let tapStart = null;

  function columnLeft() {
    const W = document.documentElement.clientWidth || window.innerWidth;
    return targetWidth ? W - (targetWidth - baseWidth) : Infinity;
  }

  function visibleForHit(el) {
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.pointerEvents !== 'none' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.01;
  }

  /** Vår egen treff-test: øverste synlige element som dekker punktet. */
  function hitTest(x, y) {
    const all = document.body.getElementsByTagName('*');
    let best = null;
    let bestPinned = false;
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      const r = el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || r.width === 0) continue;
      if (!visibleForHit(el)) continue;
      const pinned = isPinned(el);
      // Faste lag (menyer, bannere) ligger over vanlig innhold.
      if (bestPinned && !pinned) continue;
      best = el;
      bestPinned = pinned;
    }
    return best;
  }

  function clickTarget(el) {
    const inter = el.closest(INTERACTIVE);
    if (inter) return inter;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).cursor === 'pointer') return n;
    }
    return el;
  }

  function onTouchStart(e) {
    if (!enabled || !targetWidth || e.touches.length !== 1) { tapStart = null; return; }
    const t = e.touches[0];
    tapStart = { x: t.clientX, y: t.clientY, time: Date.now() };
  }

  function onTouchEnd(e) {
    const start = tapStart;
    tapStart = null;
    if (!start || !enabled || !targetWidth) return;
    const t = e.changedTouches[0];
    if (!t) return;
    if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10 || Date.now() - start.time > 600) return;
    if (t.clientX < columnLeft()) return;
    tapStats.seen++;
    const hit = hitTest(t.clientX, t.clientY);
    if (!hit) { tapStats.last = `${Math.round(t.clientX)},${Math.round(t.clientY)}: ingenting`; return; }
    // Safari fant noe selv? Da lar vi det være.
    const native = e.target && e.target.nodeType === 1 ? e.target : null;
    if (native && native !== document.documentElement && native !== document.body && (native.contains(hit) || hit.contains(native))) {
      tapStats.last = `${Math.round(t.clientX)},${Math.round(t.clientY)}: Safari traff selv`;
      return;
    }
    const target = clickTarget(hit);
    tapStats.forwarded++;
    tapStats.last = `${Math.round(t.clientX)},${Math.round(t.clientY)}: ${target.tagName.toLowerCase()}`;
    e.preventDefault();
    if (target.matches('input,textarea,select,[contenteditable="true"]')) target.focus();
    target.click();
  }

  function startTapForwarding() {
    document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    document.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  }

  function stopTapForwarding() {
    document.removeEventListener('touchstart', onTouchStart, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
  }

  // ---------- dialoger og cookie-vinduer ----------
  //
  // Faste vinduer (cookie-samtykke, påloggingsbokser, bannere nederst) som
  // strekker seg inn under kolonnen kan ikke trykkes der. De gjøres smalere,
  // så hele vinduet ligger i den trykkbare delen. Topplinjer røres ikke.

  /** element -> opprinnelig inline max-width (+ prioritet) */
  const narrowed = new Map();

  function restoreNarrowed(el) {
    const o = narrowed.get(el);
    if (!o) return;
    if (o.value) el.style.setProperty('max-width', o.value, o.priority);
    else el.style.removeProperty('max-width');
    if (o.boxSizing !== undefined) {
      if (o.boxSizing) el.style.setProperty('box-sizing', o.boxSizing);
      else el.style.removeProperty('box-sizing');
    }
    narrowed.delete(el);
  }

  function fitDialogs() {
    const left = columnLeft();
    const W = document.documentElement.clientWidth || window.innerWidth;
    const keep = new Set();
    if (enabled && targetWidth && document.body) {
      const all = document.body.getElementsByTagName('*');
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (getComputedStyle(el).position !== 'fixed') continue;
        if (el.parentElement && el.parentElement.closest && (() => {
          for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (narrowed.has(n) || keep.has(n)) return true;
          return false;
        })()) continue;
        const o = narrowed.get(el);
        // Mål uten vår egen innsnevring.
        if (o) el.style.setProperty('max-width', o.value || 'none', o.priority);
        const r = el.getBoundingClientRect();
        const isTopBar = r.top <= 1 && r.height < 160;
        const clickableInside = el.tagName === 'IFRAME' || el.querySelector(INTERACTIVE);
        if (r.width === 0 || r.right <= left + 1 || isTopBar || !clickableInside) {
          if (o) restoreNarrowed(el);
          continue;
        }
        const centered = Math.abs((r.left + r.right) / 2 - W / 2) < 4 && r.left > 1;
        const max = centered ? 2 * (left - W / 2) : left - Math.max(r.left, 0);
        if (max < 120) { if (o) restoreNarrowed(el); continue; }
        if (!o) narrowed.set(el, { value: el.style.getPropertyValue('max-width'), priority: el.style.getPropertyPriority('max-width') });
        el.style.setProperty('max-width', `${Math.floor(max)}px`, 'important');
        if (getComputedStyle(el).boxSizing !== 'border-box') {
          const rec = narrowed.get(el);
          if (rec.boxSizing === undefined) rec.boxSizing = el.style.getPropertyValue('box-sizing');
          el.style.setProperty('box-sizing', 'border-box', 'important');
        }
        keep.add(el);
      }
    }
    for (const el of [...narrowed.keys()]) if (!keep.has(el)) restoreNarrowed(el);
  }

  // ---------- sidelengs scrolling ----------
  //
  // Siden er nå bredere enn området Safari regner som synlig, så Safari lar
  // deg dra siden sidelengs. Det stopper vi: bare loddrett panorering på
  // selve siden (karuseller inne på siden scroller fortsatt), og hvis siden
  // likevel havner til siden, legges den tilbake.

  let lockStyle = null;

  function lockHorizontal() {
    if (!lockStyle) {
      lockStyle = document.createElement('style');
      lockStyle.id = 'kantlos-lock';
      lockStyle.textContent =
        'html{touch-action:pan-y pinch-zoom!important;overscroll-behavior-x:none!important;overflow-x:hidden!important}' +
        'body{overscroll-behavior-x:none!important;overflow-x:clip!important;touch-action:pan-y pinch-zoom!important}';
    }
    if (!lockStyle.isConnected) (document.head || document.documentElement).appendChild(lockStyle);
  }

  function unlockHorizontal() {
    if (lockStyle) lockStyle.remove();
  }

  function snapBack() {
    if (!enabled || !targetWidth) return;
    const vv = window.visualViewport;
    if (vv && vv.scale > 1.01) return; // brukeren har zoomet inn med vilje
    const sx = document.scrollingElement ? document.scrollingElement.scrollLeft : 0;
    if (window.scrollX !== 0 || sx !== 0 || (vv && vv.offsetLeft > 0.5)) {
      if (document.scrollingElement) document.scrollingElement.scrollLeft = 0;
      window.scrollTo(0, window.scrollY);
    }
  }

  // ---------- av/på ----------

  function enable() {
    if (enabled) return;
    enabled = true;
    startMetaWatch();
    startLayoutWatch();
    startTapForwarding();
    if (document.head || document.documentElement) lockHorizontal();
    document.addEventListener('DOMContentLoaded', lockHorizontal, { once: true });
  }

  function disable() {
    if (!enabled) return;
    enabled = false;
    stopLayoutWatch();
    stopTapForwarding();
    stopMetaWatch();
    clearDialogs();
    unlockHorizontal();
    if (vwTimer) clearTimeout(vwTimer);
    removeVw();
  }

  // Sider med egen tilpasning i Kantløs-appen (Nilex-utvidelsen). Kantløs holder seg unna,
  // ellers kjemper de to om viewport og trykk.
  const OWN_ADAPTATION = ['nilex.lillestrom.kommune.no'];

  function applySettings(disabledHosts) {
    const off = OWN_ADAPTATION.includes(host) || (Array.isArray(disabledHosts) && disabledHosts.includes(host));
    if (off) disable();
    else enable();
  }

  api.storage.local.get('disabledHosts').then(
    (res) => applySettings(res && res.disabledHosts),
    () => applySettings([])
  );

  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.disabledHosts) applySettings(changes.disabledHosts.newValue);
  });

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== 'kantlos:status') return;
    const ins = enabled ? readInsets() : lastInsets;
    const m = viewportMetas()[0];
    sendResponse({
      host,
      enabled,
      insets: ins,
      moved: shifted.size,
      hasViewportMeta: !!m,
      widened: targetWidth > 0,
      debug: {
        screen: `${screen.width}x${screen.height}`,
        inner: `${window.innerWidth}x${window.innerHeight}`,
        client: document.documentElement.clientWidth,
        visual: window.visualViewport ? Math.round(window.visualViewport.width) + '@' + window.visualViewport.scale.toFixed(2) : '-',
        dpr: window.devicePixelRatio,
        base: baseWidth,
        target: targetWidth,
        insets: `${ins.top}/${ins.right}/${ins.bottom}/${ins.left}`,
        meta: m ? m.getAttribute('content') : '-',
        original: m ? m.dataset.kantlosOriginal || '-' : '-',
        taps: `${tapStats.seen} sett, ${tapStats.forwarded} sendt videre`,
        lastTap: tapStats.last,
      },
    });
  });
})();
