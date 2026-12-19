// Client Caveau Privato (Xiaomi via Tailscale) — Immobiliare Giancani
export const CAVEAU_PIN = '2026';
export const CATS = ['01_Documenti_Identita', '02_Catasto_Planimetrie', '03_Contratti_Proposte', '04_Tecnico_APE_Urbanistica', '05_Altri_Allegati'];
export const CAT_LABEL = {
  '01_Documenti_Identita': '🪪 Documenti Identità',
  '02_Catasto_Planimetrie': '🗺️ Catasto & Planimetrie',
  '03_Contratti_Proposte': '📄 Contratti & Proposte',
  '04_Tecnico_APE_Urbanistica': '📐 Tecnico, APE & Urbanistica',
  '05_Altri_Allegati': '📎 Altri Allegati'
};
const NODES = ['http://100.82.68.86:8080', 'http://192.168.10.118:8080'];
let activeNode = NODES[0];

function withTimeout(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

export async function detectCaveauNode() {
  for (const u of NODES) {
    try {
      const r = await fetch(u + '/api/ping', { signal: withTimeout(3000) });
      const j = await r.json();
      if (j && j.ok) { activeNode = u; return { ok: true, url: u }; }
    } catch (e) { /* prova nodo successivo */ }
  }
  return { ok: false, url: activeNode };
}

export function getCaveauFileUrl(cliente, cat, file) {
  const q = new URLSearchParams({ pin: CAVEAU_PIN, cliente, cat, file });
  return `${activeNode}/api/file?${q.toString()}`;
}

async function getJson(path) {
  const r = await fetch(`${activeNode}${path}`, { signal: withTimeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function apiGetClienti() {
  const j = await getJson(`/api/clienti?pin=${CAVEAU_PIN}`);
  return j.clienti || [];
}

export async function apiGetCliente(nome) {
  const j = await getJson(`/api/cliente?pin=${CAVEAU_PIN}&nome=${encodeURIComponent(nome)}`);
  return j.pratica;
}

// Invio messaggio/file nella cartella del cliente (l'analisi AI sullo Xiaomi può richiedere qualche minuto)
export async function apiUploadChat({ cliente, nota = '', categoria = '', usaAi = false, file = null }) {
  const fd = new FormData();
  fd.append('pin', CAVEAU_PIN);
  fd.append('cliente', cliente);
  fd.append('nota', nota);
  fd.append('categoria', categoria || '');
  fd.append('usa_ai', usaAi ? '1' : '0');
  if (file) fd.append('file', file, file.name);
  const r = await fetch(`${activeNode}/api/chat_upload`, { method: 'POST', body: fd, signal: withTimeout(300000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return j.pratica;
}

export async function apiSalvaTecnico(cliente, scheda) {
  const r = await fetch(`${activeNode}/api/tecnico_salva`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: CAVEAU_PIN, cliente, scheda }),
    signal: withTimeout(20000)
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return j.pratica;
}

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const metriQuadri = (t) => String(t ?? '').replace(/\bmq\.?(?=\W|$)|\bm²/gi, 'metri quadri');
