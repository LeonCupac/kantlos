const api = globalThis.browser || globalThis.chrome;
const $ = (id) => document.getElementById(id);

async function getDisabled() {
  const res = await api.storage.local.get('disabledHosts');
  return Array.isArray(res.disabledHosts) ? res.disabledHosts : [];
}

async function setDisabled(list) {
  await api.storage.local.set({ disabledHosts: [...new Set(list)].sort() });
}

async function renderList() {
  const list = await getDisabled();
  const ul = $('disabledList');
  ul.textContent = '';
  $('disabledCard').hidden = list.length === 0;
  for (const h of list) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = h;
    const btn = document.createElement('button');
    btn.textContent = 'Slå på';
    btn.addEventListener('click', async () => {
      await setDisabled((await getDisabled()).filter((x) => x !== h));
      await init();
    });
    li.append(span, btn);
    ul.append(li);
  }
}

function describe(status) {
  if (!status.enabled) return 'Slått av på denne siden.';
  if (!status.hasViewportMeta) return 'Siden er ikke laget for mobil, så den får være som den er.';
  const { left, right } = status.insets || {};
  if (!status.widened && !left && !right) return 'Fant ingen kolonne ved siden av siden akkurat nå (sammenbrettet?).';
  if (status.moved === 0) return 'Fullskjerm i bruk. Ingen knapper trengte å flyttes.';
  return `Fullskjerm i bruk. ${status.moved} ${status.moved === 1 ? 'knappegruppe' : 'knappegrupper'} flyttet vekk fra hjørnet.`;
}

function showDebug(debug) {
  const pre = $('debug');
  if (!pre || !debug) return;
  pre.textContent = Object.entries(debug).map(([k, v]) => `${k}: ${v}`).join('\n');
  $('debugCard').hidden = false;
}

async function init() {
  await renderList();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let status = null;
  try {
    status = await api.tabs.sendMessage(tab.id, { type: 'kantlos:status' });
  } catch (_) {
    status = null;
  }
  const toggle = $('toggle');
  if (!status) {
    $('host').textContent = 'Denne siden';
    $('status').textContent = 'Kantløs har ikke tilgang her. Trykk på utvidelsesknappen i adressefeltet og velg «Tillat alltid på alle nettsteder».';
    toggle.disabled = true;
    return;
  }
  $('host').textContent = status.host;
  toggle.checked = status.enabled;
  toggle.disabled = false;
  $('status').textContent = describe(status);
  showDebug(status.debug);
  toggle.onchange = async () => {
    const list = await getDisabled();
    await setDisabled(toggle.checked ? list.filter((x) => x !== status.host) : [...list, status.host]);
    setTimeout(init, 250);
  };
}

init();
