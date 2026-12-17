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

  /** Rektangelet slik det ville vært uten vår forskyvning. */
  function originalRect(el) {
    const r = el.getBoundingClientRect();
    const s = shifted.get(el);
    const dx = s ? s.offset : 0;
    return { left: r.left - dx, right: r.right - dx, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  }

  /** Klatre opp til hele knappegruppen, så den flyttes samlet. */
  function clusterFor(el, zone) {
    const W = document.documentElement.clientWidth || window.innerWidth;
    let target = el;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const r = originalRect(p);
      if (r.width === 0 || r.height === 0) continue;
      if (r.width > W * 0.5 || r.height > ZONE_HEIGHT * 1.5) break;
      if (zone.side === 'right' && r.left < W * 0.45) break;
      if (zone.side === 'left' && r.right > W * 0.55) break;
      target = p;
    }
    return target;
  }

  function neededOffset(el, zone) {
    const r = originalRect(el);
    if (r.width === 0 || r.height === 0) return 0;
    // Faste/klebrige elementer måles mot skjermen, resten mot toppen av siden.
    const dy = isPinned(el) ? 0 : window.scrollY;
    if (r.bottom + dy <= zone.top || r.top + dy >= zone.bottom) return 0;
    if (zone.side === 'right') {
      const over = r.right - zone.left;
      return over > 0 ? -(over + MARGIN) : 0;
    }
    const over = zone.right - r.left;
    return over > 0 ? over + MARGIN : 0;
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

  function scan() {
    scanTimer = null;
    if (!enabled || !document.body) return;
    const ins = readInsets();
    const zs = zones(ins);
    if (zs.length === 0) {
      clearAll();
      return;
    }

    const wanted = new Map();
    const atTop = (r) => r.top + window.scrollY < zs[0].bottom;

    // Gå gjennom alle klikkbare elementer og finn dem som ligger i hjørnet.
    // (Safari svarer ikke på treff-tester under kolonnen, så vi måler i stedet.)
    const minLeft = Math.min(...zs.map((z) => z.left));
    const maxRight = Math.max(...zs.map((z) => z.right));
    const hasLeftZone = zs.some((z) => z.side === 'left');
    const done = new Set();
    for (const el of document.querySelectorAll(INTERACTIVE)) {
      if (done.has(el)) continue;
      const r = originalRect(el);
      if (r.width === 0 || r.height === 0) continue;
      if (!hasLeftZone && r.right <= minLeft) continue;
      if (r.left >= maxRight) continue;
      const pinned = isPinned(el);
      const top = pinned ? r.top : r.top + window.scrollY;
      if (top >= zs[0].bottom || r.bottom + (pinned ? 0 : window.scrollY) <= 0) continue;
      for (const zone of zs) {
        if (r.right <= zone.left || r.left >= zone.right) continue;
        const target = clusterFor(el, zone);
        done.add(target);
        const off = neededOffset(target, zone);
        if (off !== 0) {
          const prev = wanted.get(target) || 0;
          wanted.set(target, Math.abs(off) > Math.abs(prev) ? off : prev);
        }
      }
    }

    // Knapper vi allerede har flyttet havner ikke i området lenger,
    // så de sjekkes for seg.
    for (const el of shifted.keys()) {
      if (!el.isConnected) { shifted.delete(el); continue; }
      if (wanted.has(el)) continue;
      let off = 0;
      for (const zone of zs) {
        const o = neededOffset(el, zone);
        if (o !== 0) off = o;
      }
      const r = originalRect(el);
      if (off !== 0 && (isPinned(el) || atTop(r))) wanted.set(el, off);
      else clearShift(el);
    }

    for (const [el, off] of wanted) applyShift(el, off);
  }

  function scheduleScan(delay = 150) {
    if (!enabled) return;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, delay);
  }

  let scrollQueued = false;
  function onScroll() {
    snapBack();
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      scheduleScan(80);
    });
  }

  function onResize() {
    remeasure();
    scheduleScan();
  }

  function startLayoutWatch() {
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('load', () => scheduleScan(0));
    document.addEventListener('DOMContentLoaded', () => scheduleScan(0), { once: true });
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
    if (domObserver) domObserver.disconnect();
    domObserver = null;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = null;
    clearAll();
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
        'html{touch-action:pan-y pinch-zoom!important;overscroll-behavior-x:none!important;overflow-x:clip!important}' +
        'body{overscroll-behavior-x:none!important;overflow-x:clip!important}';
    }
    if (!lockStyle.isConnected) (document.head || document.documentElement).appendChild(lockStyle);
  }

  function unlockHorizontal() {
    if (lockStyle) lockStyle.remove();
  }

  function snapBack() {
    if (enabled && targetWidth && window.scrollX !== 0 && (!window.visualViewport || window.visualViewport.scale <= 1.01)) {
      window.scrollTo(0, window.scrollY);
    }
  }

  // ---------- av/på ----------

  function enable() {
    if (enabled) return;
    enabled = true;
    startMetaWatch();
    startLayoutWatch();
    if (document.head || document.documentElement) lockHorizontal();
    document.addEventListener('DOMContentLoaded', lockHorizontal, { once: true });
  }

  function disable() {
    if (!enabled) return;
    enabled = false;
    stopLayoutWatch();
    stopMetaWatch();
    unlockHorizontal();
  }

  function applySettings(disabledHosts) {
    const off = Array.isArray(disabledHosts) && disabledHosts.includes(host);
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
      },
    });
  });
})();
