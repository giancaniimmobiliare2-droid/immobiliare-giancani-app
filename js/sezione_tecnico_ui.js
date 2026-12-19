// Ufficio Tecnico (Estrattore AI/OCR, Checklist Rogito, Calcolatori) — Immobiliare Giancani
import { detectCaveauNode, apiGetClienti, apiGetCliente, apiUploadChat, apiSalvaTecnico, CATS, CAT_LABEL, esc, metriQuadri } from './caveau_client.js';

const CAMPI = [
  ['codice_fiscale', 'Codice Fiscale proprietario'], ['foglio', 'Foglio'], ['particella', 'Particella / Mappale'],
  ['subalterno', 'Subalterno'], ['categoria', 'Categoria catastale'], ['rendita', 'Rendita catastale (€)'],
  ['classe_energetica', 'Classe energetica APE'], ['superficie_principale', 'Superficie principale (metri quadri)'],
  ['note_tecniche', 'Note tecniche']
];
const CHECKLIST = ['Atto di provenienza', 'Visura catastale storica', 'Planimetria conforme allo stato di fatto', 'Titolo edilizio (CILA/SCIA/Permesso)', 'Certificato di agibilità', 'APE in corso di validità', 'Documenti e codici fiscali proprietari', 'Contratto / Incarico firmato'];
const SUP = [['principale', 'Superficie principale', 1], ['balconi', 'Balconi / Terrazze', 0.25], ['garage', 'Garage / Box', 0.5], ['cantina', 'Cantina / Soffitta', 0.25], ['giardino', 'Giardino', 0.1]];
const T = { clienti: [], attivo: null, scheda: {} };
const $ = (s, r = document) => r.querySelector(s);
const euro = (n) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

const CSS = `
#sezioneTecnicoRoot .tc-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px;margin-bottom:12px}
#sezioneTecnicoRoot .tc-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
#sezioneTecnicoRoot .tc-tab{border:1.5px solid #1e3a8a;background:#fff;color:#1e3a8a;border-radius:18px;padding:7px 12px;font-weight:800;font-size:12.5px}
#sezioneTecnicoRoot .tc-tab.on{background:#1e3a8a;color:#fff}
#sezioneTecnicoRoot .tc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}
#sezioneTecnicoRoot label{font-size:11.5px;font-weight:800;color:#1e293b;display:block}
#sezioneTecnicoRoot input,#sezioneTecnicoRoot select,#sezioneTecnicoRoot textarea{width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:8px;margin-top:3px;font-size:13.5px;box-sizing:border-box}
#sezioneTecnicoRoot .tc-btn{background:#1e3a8a;color:#fff;border:0;border-radius:10px;padding:11px 14px;font-weight:800;width:100%;margin-top:10px}
#sezioneTecnicoRoot .tc-bar{height:12px;background:#e2e8f0;border-radius:8px;overflow:hidden;margin:6px 0}
#sezioneTecnicoRoot .tc-bar div{height:100%;background:linear-gradient(90deg,#f59e0b,#10b981);transition:width .3s}
#sezioneTecnicoRoot .tc-ck{display:flex;gap:8px;align-items:center;padding:8px;border-bottom:1px solid #f1f5f9;font-size:13px;font-weight:600}
#sezioneTecnicoRoot .tc-ck input{width:auto;margin:0}
#sezioneTecnicoRoot .tc-res{background:#eff6ff;border:1.5px solid #3b82f6;border-radius:10px;padding:10px;margin-top:10px;font-size:13px;line-height:1.7}
#sezioneTecnicoRoot .tc-msg{font-size:12px;font-weight:800;color:#059669;min-height:16px}
`;

export function initSezioneTecnicoUI() {
  const root = $('#sezioneTecnicoRoot');
  if (!root) return;
  if (!document.getElementById('tcStyle')) {
    const st = document.createElement('style'); st.id = 'tcStyle'; st.textContent = CSS; document.head.appendChild(st);
  }
  root.innerHTML = `
    <div class="tc-card">
      <h2 style="margin:0;color:#1e3a8a;">📐 Ufficio Tecnico — Immobiliare Giancani</h2>
      <p class="muted" style="margin:2px 0 8px;font-size:12px;">Estrattore dati catastali/APE, checklist per il rogito e calcolatori. Tutto salvato nella cartella del cliente sul Caveau privato.</p>
      <label>👤 Cliente / Pratica<select id="tcCliente"><option value="">Caricamento clienti...</option></select></label>
      <div class="tc-msg" id="tcMsg"></div>
      <div class="tc-tabs">
        <button type="button" class="tc-tab on" data-tc="0">🔍 Estrattore AI/OCR</button>
        <button type="button" class="tc-tab" data-tc="1">✅ Checklist Rogito</button>
        <button type="button" class="tc-tab" data-tc="2">📐 Calcolatori</button>
      </div>
    </div>
    <div class="tc-card tc-pane" data-tp="0">
      <strong style="color:#1e3a8a;">1. Carica visura, planimetria, APE o contratto</strong>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
        <input type="file" id="tcFile" accept=".pdf,image/*" style="flex:1;min-width:180px;">
        <select id="tcCat" style="flex:1;min-width:160px;"><option value="">🧠 Smista automatico</option>${CATS.map((k) => `<option value="${k}">${CAT_LABEL[k]}</option>`).join('')}</select>
      </div>
      <button type="button" class="tc-btn" id="tcEstrai" style="background:#0f766e;">🔍 Carica ed Estrai Dati (OCR sullo Xiaomi)</button>
      <strong style="color:#1e3a8a;display:block;margin-top:14px;">2. Controlla e correggi i dati estratti</strong>
      <div class="tc-grid" style="margin-top:6px;">${CAMPI.map(([k, l]) => `<label>${l}${k === 'note_tecniche' ? `<textarea id="tf_${k}" rows="2"></textarea>` : `<input id="tf_${k}" type="text">`}</label>`).join('')}</div>
      <div id="tcSuperfici" style="font-size:12px;color:#475569;margin-top:6px;"></div>
      <button type="button" class="tc-btn" id="tcSalvaScheda">💾 Salva Scheda Tecnica nella Cartella Cliente</button>
    </div>
    <div class="tc-card tc-pane" data-tp="1" style="display:none;">
      <strong style="color:#1e3a8a;">Documenti necessari per arrivare al rogito</strong>
      <div class="tc-bar"><div id="tcBar" style="width:0%"></div></div>
      <div id="tcPerc" style="font-size:12.5px;font-weight:800;color:#0f172a;"></div>
      <div>${CHECKLIST.map((k, i) => `<label class="tc-ck"><input type="checkbox" id="tck_${i}"> ${esc(k)}</label>`).join('')}</div>
      <button type="button" class="tc-btn" id="tcSalvaCk">💾 Salva Checklist nella Cartella Cliente</button>
    </div>
    <div class="tc-card tc-pane" data-tp="2" style="display:none;">
      <strong style="color:#1e3a8a;">Superficie commerciale (in metri quadri)</strong>
      <div class="tc-grid" style="margin-top:6px;">${SUP.map(([k, l, p]) => `<label>${l} (${Math.round(p * 100)}%)<input id="tcs_${k}" type="number" min="0" step="0.01" placeholder="metri quadri"></label>`).join('')}</div>
      <strong style="color:#1e3a8a;display:block;margin-top:14px;">Imposta di registro da rendita catastale</strong>
      <label style="margin-top:6px;">Rendita catastale (€)<input id="tcs_rendita" type="number" min="0" step="0.01"></label>
      <div class="tc-res" id="tcRis"></div>
      <button type="button" class="tc-btn" id="tcSalvaCalc">💾 Salva Calcolo nella Cartella Cliente</button>
    </div>`;

  root.querySelectorAll('.tc-tab').forEach((b) => {
    b.onclick = () => {
      root.querySelectorAll('.tc-tab').forEach((x) => x.classList.toggle('on', x === b));
      root.querySelectorAll('.tc-pane').forEach((p) => { p.style.display = p.dataset.tp === b.dataset.tc ? 'block' : 'none'; });
    };
  });
  $('#tcCliente').onchange = (e) => apriTecnicoCliente(e.target.value);
  $('#tcEstrai').onclick = estrai;
  $('#tcSalvaScheda').onclick = () => salva(leggiCampi(), 'Scheda tecnica salvata ✔');
  CHECKLIST.forEach((_, i) => { $('#tck_' + i).onchange = aggiornaBarra; });
  $('#tcSalvaCk').onclick = () => salva({ checklist: leggiChecklist() }, 'Checklist salvata ✔');
  root.querySelectorAll('[id^="tcs_"]').forEach((el) => { el.oninput = calcola; });
  $('#tcSalvaCalc').onclick = () => salva({ calcolo: leggiCalcolo() }, 'Calcolo salvato ✔');
  calcola();
  aggiornaBarra();
  caricaClienti();
  window.apriTecnicoPerCliente = (nome) => { window.uiGoStep?.(9); apriTecnicoCliente(nome); };
}

function msg(t, ok = true) { const el = $('#tcMsg'); if (el) { el.style.color = ok ? '#059669' : '#dc2626'; el.textContent = t; } }

async function caricaClienti() {
  const sel = $('#tcCliente');
  const r = await detectCaveauNode();
  if (!r.ok) { sel.innerHTML = '<option value="">🔴 Caveau non raggiungibile (attiva Tailscale)</option>'; return; }
  try { T.clienti = await apiGetClienti(); } catch { T.clienti = []; }
  sel.innerHTML = '<option value="">— Seleziona cliente / pratica —</option>' + T.clienti.map((c) => `<option value="${esc(c.nome)}">${esc(c.nome.replace(/_/g, ' '))}</option>`).join('');
  if (T.attivo) sel.value = T.attivo;
}

export async function apriTecnicoCliente(nome) {
  if (!nome) return;
  if (!T.clienti.length) await caricaClienti();
  try {
    const p = await apiGetCliente(nome);
    T.attivo = p.nome;
    T.scheda = p.scheda_tecnica || {};
  } catch (e) { msg('Errore caricamento pratica: ' + e.message, false); return; }
  const sel = $('#tcCliente');
  if (sel && ![...sel.options].some((o) => o.value === T.attivo)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(T.attivo)}">${esc(T.attivo)}</option>`);
  if (sel) sel.value = T.attivo;
  riempi();
  msg('📂 Pratica aperta: ' + T.attivo.replace(/_/g, ' '));
}

function riempi() {
  const s = T.scheda;
  CAMPI.forEach(([k]) => { const el = $('#tf_' + k); if (el) el.value = s[k] ?? ''; });
  const sup = Array.isArray(s.superfici_rilevate) ? s.superfici_rilevate : [];
  $('#tcSuperfici').textContent = sup.length ? '📏 Superfici trovate nei documenti: ' + metriQuadri(sup.join(' · ')) : '';
  if (!s.superficie_principale && sup.length) $('#tf_superficie_principale').value = String(sup[0]).replace(/[^\d.,]/g, '');
  CHECKLIST.forEach((k, i) => { $('#tck_' + i).checked = !!(s.checklist || {})[k]; });
  const c = s.calcolo || {};
  SUP.forEach(([k]) => { $('#tcs_' + k).value = c[k] ?? (k === 'principale' ? ($('#tf_superficie_principale').value || '') : ''); });
  $('#tcs_rendita').value = c.rendita ?? String(s.rendita || '').replace(/\./g, '').replace(',', '.');
  aggiornaBarra();
  calcola();
}

const leggiCampi = () => Object.fromEntries(CAMPI.map(([k]) => [k, metriQuadri($('#tf_' + k).value.trim())]));
const leggiChecklist = () => Object.fromEntries(CHECKLIST.map((k, i) => [k, $('#tck_' + i).checked]));
const leggiCalcolo = () => ({ ...Object.fromEntries(SUP.map(([k]) => [k, $('#tcs_' + k).value])), rendita: $('#tcs_rendita').value, risultato: $('#tcRis').innerText });

function aggiornaBarra() {
  const ok = CHECKLIST.filter((_, i) => $('#tck_' + i)?.checked).length;
  const pct = Math.round((ok / CHECKLIST.length) * 100);
  $('#tcBar').style.width = pct + '%';
  $('#tcPerc').textContent = `${ok} su ${CHECKLIST.length} documenti pronti — pratica al ${pct}%${pct === 100 ? ' 🎉 Pronta per il rogito!' : ''}`;
}

function calcola() {
  const n = (id) => parseFloat(String($('#' + id)?.value || '0').replace(',', '.')) || 0;
  const tot = SUP.reduce((s, [k, , p]) => s + n('tcs_' + k) * p, 0);
  const r = n('tcs_rendita');
  const base1 = r * 115.5, base2 = r * 126;
  const imp1 = r ? Math.max(1000, base1 * 0.02) : 0, imp2 = r ? Math.max(1000, base2 * 0.09) : 0;
  $('#tcRis').innerHTML = `📏 <b>Superficie commerciale: ${tot.toLocaleString('it-IT', { maximumFractionDigits: 2 })} metri quadri</b><br>
    🏠 Prima casa — valore catastale ${euro(base1)} · imposta di registro 2%: <b>${euro(imp1)}</b><br>
    🏢 Seconda casa — valore catastale ${euro(base2)} · imposta di registro 9%: <b>${euro(imp2)}</b><br>
    <span style="font-size:11px;color:#475569;">Stima indicativa (minimo 1.000 €, più imposte fisse ipotecaria e catastale da 50 € ciascuna). Da verificare con il notaio.</span><br>
    <b style="color:#1e3a8a;">— Immobiliare Giancani</b>`;
}

async function estrai() {
  if (!T.attivo) { msg('Seleziona prima un cliente', false); return; }
  const file = $('#tcFile').files[0];
  if (!file) { msg('Scegli prima un PDF o una foto', false); return; }
  msg('⏳ Caricamento e lettura OCR sullo Xiaomi in corso...');
  try {
    const p = await apiUploadChat({ cliente: T.attivo, nota: 'Documento caricato dall\'Ufficio Tecnico', categoria: $('#tcCat').value, usaAi: false, file });
    T.scheda = p.scheda_tecnica || {};
    riempi();
    const last = (p.chat || []).slice(-1)[0] || {};
    const n = Object.keys(last.dati_estratti || {}).length;
    msg(n ? `✔ Archiviato in ${CAT_LABEL[last.cat] || last.cat}: ${n} dati tecnici estratti` : `✔ Archiviato in ${CAT_LABEL[last.cat] || last.cat}: nessun dato catastale riconosciuto, compila a mano`);
    $('#tcFile').value = '';
  } catch (e) { msg('Errore invio: ' + e.message, false); }
}

async function salva(payload, okMsg) {
  if (!T.attivo) { msg('Seleziona prima un cliente', false); return; }
  try {
    const p = await apiSalvaTecnico(T.attivo, payload);
    T.scheda = p.scheda_tecnica || T.scheda;
    msg(okMsg);
  } catch (e) { msg('Errore salvataggio: ' + e.message, false); }
}
