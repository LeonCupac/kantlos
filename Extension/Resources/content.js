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
  // Hvor tett vi prøver punkter i området når vi leter etter knapper.
  const STEP = 10;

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

  function patchMeta(meta) {
    const content = meta.getAttribute('content') || '';
    if (meta.dataset.kantlosPatched === '1' && /viewport-fit\s*=\s*cover/i.test(content)) return;
    if (meta.dataset.kantlosPatched !== '1') meta.dataset.kantlosOriginal = content;
    const cleaned = content
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && !/^viewport-fit\s*=/i.test(p));
    cleaned.push('viewport-fit=cover');
    meta.dataset.kantlosPatched = '1';
    meta.setAttribute('content', cleaned.join(', '));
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

  function startMetaWatch() {
    viewportMetas().forEach(patchMeta);
    if (metaObserver) return;
    metaObserver = new MutationObserver(handleMetaRecords);
    metaObserver.observe(document.documentElement || document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['content'],
    });
    // Bare hode-endringer trengs etter at siden er lastet.
    document.addEventListener('DOMContentLoaded', () => {
      if (!metaObserver) return;
      handleMetaRecords(metaObserver.takeRecords());
      metaObserver.disconnect();
      viewportMetas().forEach(patchMeta);
      metaObserver.observe(document.head || document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['content'],
      });
    }, { once: true });
  }

  function stopMetaWatch() {
    if (metaObserver) metaObserver.disconnect();
    metaObserver = null;
    viewportMetas().forEach(unpatchMeta);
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

  /** Områdene øverst i hjørnene som dekkes av kamera/statuskolonnen. */
  function zones(ins) {
    const W = document.documentElement.clientWidth || window.innerWidth;
    const h = ZONE_HEIGHT + ins.top;
    const z = [];
    if (ins.right > 0) z.push({ side: 'right', left: W - ins.right, right: W, top: 0, bottom: h });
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

    for (const zone of zs) {
      const seen = new Set();
      const done = new Set();
      for (let y = zone.top + STEP / 2; y < zone.bottom; y += STEP) {
        for (let x = zone.left + 1; x < zone.right; x += STEP) {
          for (const hit of document.elementsFromPoint(x, y)) {
            if (seen.has(hit)) continue;
            seen.add(hit);
            const el = hit.closest(INTERACTIVE);
            if (!el || done.has(el)) continue;
            done.add(el);
            const r = originalRect(el);
            if (!isPinned(el) && !atTop(r)) continue;
            const target = clusterFor(el, zone);
            const off = neededOffset(target, zone);
            if (off !== 0) {
              const prev = wanted.get(target) || 0;
              wanted.set(target, Math.abs(off) > Math.abs(prev) ? off : prev);
            }
          }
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
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      scheduleScan(80);
    });
  }

  function startLayoutWatch() {
    window.addEventListener('resize', scheduleScan, { passive: true });
    window.addEventListener('orientationchange', scheduleScan, { passive: true });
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
    window.removeEventListener('resize', scheduleScan);
    window.removeEventListener('orientationchange', scheduleScan);
    window.removeEventListener('scroll', onScroll);
    if (domObserver) domObserver.disconnect();
    domObserver = null;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = null;
    clearAll();
  }

  // ---------- av/på ----------

  function enable() {
    if (enabled) return;
    enabled = true;
    startMetaWatch();
    startLayoutWatch();
  }

  function disable() {
    if (!enabled) return;
    enabled = false;
    stopLayoutWatch();
    stopMetaWatch();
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
    sendResponse({
      host,
      enabled,
      insets: ins,
      moved: shifted.size,
      hasViewportMeta: viewportMetas().length > 0,
    });
  });
})();
