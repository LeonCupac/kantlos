const api = globalThis.browser || globalThis.chrome;
const $ = (id) => document.getElementById(id);

$('dump').addEventListener('click', async () => {
  $('status').textContent = 'Henter …';
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const res = await api.tabs.sendMessage(tab.id, { type: 'nilex:dump' });
    const text = res && res.text;
    if (!text) throw new Error('tomt svar');
    try {
      await navigator.clipboard.writeText(text);
      $('status').textContent = `Kopiert (${text.length} tegn). Lim inn i tråden.`;
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.rows = 10;
      ta.style.width = '100%';
      document.body.append(ta);
      ta.select();
      $('status').textContent = 'Kunne ikke kopiere automatisk. Marker teksten under og kopier.';
    }
  } catch (e) {
    $('status').textContent = 'Fikk ikke kontakt med siden. Åpne Nilex og gi utvidelsen tilgang til nilex.lillestrom.kommune.no.';
  }
});

(async () => {
  const toggle = $('toggle');
  const res = await api.storage.local.get('nilexOff');
  toggle.checked = !(res && res.nilexOff);
  toggle.addEventListener('change', () => api.storage.local.set({ nilexOff: !toggle.checked }));
})();
