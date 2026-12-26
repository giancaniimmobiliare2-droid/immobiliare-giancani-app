import { showToast, escapeHtml } from './app_core.js';
import { normalizzaMetriQuadriStr } from './generator_engine.js';

const VP_API_URL =
  'https://script.google.com/macros/s/AKfycbwTAyOTWpm3mNGX-DAWbZ7XOtrog52md5-P_jUEHoEhsoXCrJGj_bLClOiDvo5FKUbpWg/exec';
const DEFAULT_AGENT_SECRET = 'GIANCANI_ADMIN_2026';

let cachedIncarichi = [];
let activeTab = 'IN_VERIFICA_AGENTE';
let selectedId = '';

function getAgentSecret() {
  try {
    return localStorage.getItem('GIANCANI_AGENTE_APP_PIN') || DEFAULT_AGENT_SECRET;
  } catch {
    return DEFAULT_AGENT_SECRET;
  }
}

export function calcolaProvvigioneGarantita(prezzoRaw) {
  const num = parseFloat(String(prezzoRaw || '0').replace(/\./g, '').replace(',', '.')) || 0;
  if (num <= 0) return { imponibile: 0, iva: 0, totale: 0, tipo: '—' };
  const imponibile = Math.max(2500, Math.round(num * 0.03));
  const iva = Math.round(imponibile * 0.22 * 100) / 100;
  const totale = Math.round((imponibile + iva) * 100) / 100;
  const tipo = num <= 83333 ? 'Minimo Garantito (€ 2.500 + IVA)' : 'Percentuale 3% + IVA';
  return { imponibile, iva, totale, tipo };
}

async function callAgenteIncarichi(subAction, extra = {}) {
  const resp = await fetch(VP_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'venditore_agente_incarichi',
      agentSecret: getAgentSecret(),
      subAction,
      ...extra
    })
  });
  return resp.json();
}

function getTabMatches(list, tab) {
  if (tab === 'IN_VERIFICA_AGENTE') {
    return list.filter((x) => x.stato === 'IN_VERIFICA_AGENTE');
  }
  if (tab === 'COMPLETATO_PDF_FIRMATO') {
    return list.filter((x) => x.stato === 'COMPLETATO_PDF_FIRMATO');
  }
  return list.filter((x) =>
    ['DA_FIRMARE_CLIENTE', 'IN_ATTESA_CONTROFIRMA_AGENTE', 'RICHIESTA_MODIFICHE'].includes(x.stato)
  );
}

function renderTabsCounts() {
  const cVer = cachedIncarichi.filter((x) => x.stato === 'IN_VERIFICA_AGENTE').length;
  const cAtt = cachedIncarichi.filter((x) =>
    ['DA_FIRMARE_CLIENTE', 'IN_ATTESA_CONTROFIRMA_AGENTE', 'RICHIESTA_MODIFICHE'].includes(x.stato)
  ).length;
  const cFin = cachedIncarichi.filter((x) => x.stato === 'COMPLETATO_PDF_FIRMATO').length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  setTxt('agIncCntVer', cVer);
  setTxt('agIncCntAtt', cAtt);
  setTxt('agIncCntFin', cFin);
  document.querySelectorAll('#agIncTabs [data-ag-inc-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.agIncTab === activeTab);
  });
}

function initAgentSignatureCanvas() {
  const cvs = document.getElementById('agIncSignCanvas');
  if (!cvs) return { hasDrawn: () => false, toDataUrl: () => '', clear: () => {} };
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  let drawing = false;
  let drawn = false;
  const pos = (e) => {
    const r = cvs.getBoundingClientRect();
    const sx = cvs.width / r.width;
    const sy = cvs.height / r.height;
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - r.left) * sx, y: (cy - r.top) * sy };
  };
  const start = (e) => {
    if (e.cancelable) e.preventDefault();
    drawing = true;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e) => {
    if (!drawing) return;
    if (e.cancelable) e.preventDefault();
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    drawn = true;
  };
  const end = () => { drawing = false; };
  cvs.addEventListener('mousedown', start);
  cvs.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  cvs.addEventListener('touchstart', start, { passive: false });
  cvs.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', end);

  const clear = () => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cvs.width, cvs.height);
    drawn = false;
  };
  document.getElementById('btnAgIncClearSign')?.addEventListener('click', clear);
  return {
    hasDrawn: () => drawn,
    toDataUrl: () => cvs.toDataURL('image/png'),
    clear
  };
}

function renderDetailBox(item) {
  const detailBox = document.getElementById('agIncDetailBox');
  if (!detailBox) return;
  if (!item) {
    detailBox.style.display = 'none';
    detailBox.innerHTML = '';
    return;
  }
  const stF = item.firmeStats || {};
  const aml = item.aml || {};
  const tuttiOk = Boolean(stF.tuttiFirmati);
  const supTxt = normalizzaMetriQuadriStr(item.dati?.superficie || '');
  const provv = item.provvigione || calcolaProvvigioneGarantita(item.prezzo);

  detailBox.style.display = 'block';
  detailBox.innerHTML = `
    <div style="background:#f8fafc;border:2px solid #881337;border-radius:12px;padding:12px;margin-top:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <strong style="font-size:13.5px;color:#881337;">📄 ${escapeHtml(item.nomeCliente || 'Pratica Incarico')} — ${escapeHtml(item.idIncarico)}</strong>
        <button type="button" id="btnAgIncCloseDetail" class="btn btn-outline btn-sm" style="width:auto;">✕ Chiudi</button>
      </div>
      <div style="font-size:12px;color:#334155;margin-top:6px;line-height:1.45;">
        🏠 <strong>${escapeHtml(item.tipologia || 'Immobile')}</strong> — ${escapeHtml(item.viaIndirizzo || '')}${supTxt ? ` (${escapeHtml(supTxt)})` : ''}<br>
        💰 Prezzo: <strong>${escapeHtml(String(item.prezzo || '—'))} €</strong> • Provvigione: <strong>${Number(provv.imponibile || 0).toLocaleString('it-IT')} € + IVA</strong><br>
        👥 Firme Proprietari: <strong style="color:${tuttiOk ? '#059669' : '#b45309'};">${stF.firmati || 0}/${stF.totale || 0}</strong> (OTP OK: ${stF.otpOk || 0}) • Stato: <strong>${escapeHtml(item.stato)}</strong>
      </div>
      ${item.noteVerifica ? `<div class="info-banner" style="margin-top:6px;font-size:11.5px;">📝 ${escapeHtml(item.noteVerifica)}</div>` : ''}
      ${item.pdfUrl ? `
        <div class="row-actions" style="margin-top:8px;">
          <a href="${escapeHtml(item.pdfUrl)}" target="_blank" class="btn btn-emerald btn-sm" style="text-decoration:none;flex:1;">📄 Apri PDF Definitivo</a>
          ${item.cartellaDriveUrl ? `<a href="${escapeHtml(item.cartellaDriveUrl)}" target="_blank" class="btn btn-cyan btn-sm" style="text-decoration:none;flex:1;">📂 Cartella Drive</a>` : ''}
        </div>
      ` : ''}

      ${item.stato !== 'COMPLETATO_PDF_FIRMATO' ? `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid #cbd5e1;">
          <strong style="font-size:12px;color:#0f172a;">🛡️ Form AML Riservato Ufficio (Antiriciclaggio)</strong>
          <div class="grid-2" style="margin-top:6px;">
            <div>
              <label>Natura Giuridica</label>
              <input id="inc_aml_natura" type="text" value="${escapeHtml(aml.aml_natura_giuridica || document.getElementById('incAmlNatura')?.value || 'Persona fisica/Ditta Individuale (Basso)')}">
            </div>
            <div>
              <label>PEP (Persona Esposta Polit.)</label>
              <select id="inc_aml_pep">
                <option value="no" ${(aml.aml_pep || 'no') === 'no' ? 'selected' : ''}>No</option>
                <option value="si" ${aml.aml_pep === 'si' ? 'selected' : ''}>Sì</option>
              </select>
            </div>
            <div>
              <label>Scopo Operazione</label>
              <input id="inc_aml_scopo" type="text" value="${escapeHtml(aml.aml_scopo_operazione || document.getElementById('incAmlScopo')?.value || 'abitazione_principale')}">
            </div>
            <div>
              <label>Profilo Rischio Finale</label>
              <select id="inc_aml_profilo">
                <option value="BASSO" ${(aml.aml_profilo_finale || 'BASSO') === 'BASSO' ? 'selected' : ''}>BASSO</option>
                <option value="MEDIO" ${aml.aml_profilo_finale === 'MEDIO' ? 'selected' : ''}>MEDIO</option>
                <option value="ALTO" ${aml.aml_profilo_finale === 'ALTO' ? 'selected' : ''}>ALTO</option>
              </select>
            </div>
          </div>
          <label style="margin-top:6px;">Note Motivazione AML / Verifica</label>
          <textarea id="inc_aml_note" style="min-height:56px;">${escapeHtml(aml.aml_note_motivazione || document.getElementById('incAmlNote')?.value || 'Documenti e provenienza fondi verificati in agenzia.')}</textarea>

          <div style="margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <strong style="font-size:12px;color:#0f172a;">✍️ Firma Grafica Agente Immobiliare</strong>
              <button type="button" id="btnAgIncClearSign" class="btn btn-outline btn-sm" style="width:auto;">🧹 Pulisci</button>
            </div>
            <canvas id="agIncSignCanvas" width="520" height="150" class="fv-sign-canvas" style="height:125px;"></canvas>
          </div>

          <div id="agIncActionMsg" style="font-size:11.5px;font-weight:700;margin-top:6px;"></div>
          <div class="row-actions" style="margin-top:8px;flex-wrap:wrap;">
            <button type="button" id="btnAgIncAskChanges" class="btn btn-outline btn-sm" style="flex:1;">✏️ Richiedi Modifiche</button>
            <button type="button" id="btnAgIncFinalSign" class="btn btn-emerald btn-sm" style="flex:1.8;">✅ Accetta, Firma e Genera PDF Definitivo</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('btnAgIncCloseDetail')?.addEventListener('click', () => {
    selectedId = '';
    renderDetailBox(null);
  });

  const sigPad = initAgentSignatureCanvas();

  document.getElementById('btnAgIncAskChanges')?.addEventListener('click', async () => {
    const nota = prompt('Indica al cliente le modifiche necessarie:', item.noteVerifica || 'Verificare i dati catastali prima della firma.');
    if (!nota) return;
    const msgEl = document.getElementById('agIncActionMsg');
    if (msgEl) { msgEl.style.color = '#334155'; msgEl.textContent = '⏳ Invio richiesta modifiche...'; }
    try {
      const res = await callAgenteIncarichi('richiedi_modifiche', { idIncarico: item.idIncarico, noteVerifica: nota });
      if (res && res.ok) {
        showToast('✏️ Richiesta modifiche inviata al cliente!');
        await refreshIncarichiAgenteList();
      } else if (msgEl) {
        msgEl.style.color = '#dc2626';
        msgEl.textContent = '❌ ' + ((res && res.error) || 'Errore');
      }
    } catch (err) {
      if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '❌ ' + err.message; }
    }
  });

  document.getElementById('btnAgIncFinalSign')?.addEventListener('click', async () => {
    const msgEl = document.getElementById('agIncActionMsg');
    if (!tuttiOk) {
      alert(`⚠️ Mancano ancora firme/OTP dei proprietari (${stF.firmati || 0}/${stF.totale || 0}). Attendi che firmino nell'app cliente. — Immobiliare Giancani`);
      return;
    }
    if (!sigPad.hasDrawn()) {
      alert('⚠️ Apponi la firma grafica dell\'Agente Immobiliare prima di chiudere il PDF! — Immobiliare Giancani');
      return;
    }
    const btn = document.getElementById('btnAgIncFinalSign');
    if (btn) btn.disabled = true;
    if (msgEl) { msgEl.style.color = '#0369a1'; msgEl.textContent = '⏳ Generazione PDF Definitivo su Google Drive...'; }
    try {
      const res = await callAgenteIncarichi('firma_accetta_finale', {
        idIncarico: item.idIncarico,
        nomeAgente: 'Antonio Giancani — Immobiliare Giancani',
        luogoFirma: document.getElementById('incLuogoFirma')?.value.trim() || 'Favara (AG)',
        firmaAgenteBase64: sigPad.toDataUrl(),
        aml: {
          aml_natura_giuridica: document.getElementById('inc_aml_natura')?.value.trim() || '',
          aml_pep: document.getElementById('inc_aml_pep')?.value || 'no',
          aml_scopo_operazione: document.getElementById('inc_aml_scopo')?.value.trim() || 'abitazione_principale',
          aml_profilo_finale: document.getElementById('inc_aml_profilo')?.value || 'BASSO',
          aml_note_motivazione: document.getElementById('inc_aml_note')?.value.trim() || ''
        },
        noteVerifica: 'Incarico accettato e firmato. — Immobiliare Giancani'
      });
      if (res && res.ok) {
        showToast('✅ PDF Definitivo generato e archiviato su Drive!');
        await refreshIncarichiAgenteList();
      } else {
        if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '❌ ' + ((res && res.error) || 'Errore chiusura finale'); }
      }
    } catch (err) {
      if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '❌ ' + err.message; }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function renderList() {
  const listEl = document.getElementById('agIncListContainer');
  if (!listEl) return;
  renderTabsCounts();
  const rows = getTabMatches(cachedIncarichi, activeTab);
  if (!rows.length) {
    listEl.innerHTML = '<div class="muted" style="font-size:12px;padding:8px;">Nessun incarico in questa scheda al momento.</div>';
    renderDetailBox(null);
    return;
  }
  listEl.innerHTML = rows.map((it) => {
    const stF = it.firmeStats || {};
    return `
      <div class="fv-saved-card" data-ag-inc-open="${escapeHtml(it.idIncarico)}" style="cursor:pointer;">
        <div class="fv-saved-head">
          <strong>👤 ${escapeHtml(it.nomeCliente || 'Cliente')}</strong>
          <span style="font-size:10.5px;font-weight:800;">${escapeHtml(it.stato)}</span>
        </div>
        <div class="fv-saved-body">
          🏠 ${escapeHtml(it.tipologia || 'Immobile')} — ${escapeHtml(it.viaIndirizzo || '')} • 💰 ${escapeHtml(String(it.prezzo || '-'))} €<br>
          ✍️ Firme: <strong>${stF.firmati || 0}/${stF.totale || 0}</strong> (OTP: ${stF.otpOk || 0}) • Rif: ${escapeHtml(it.idImmobile || it.idIncarico)}
        </div>
        <div class="fv-saved-actions">
          <button type="button" class="btn-mini" data-ag-inc-btn="${escapeHtml(it.idIncarico)}">🔍 Apri Pratica / AML / Firma</button>
          ${it.pdfUrl ? `<a class="btn-mini" href="${escapeHtml(it.pdfUrl)}" target="_blank" style="text-decoration:none;background:#059669;color:#fff;">📄 PDF</a>` : ''}
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-ag-inc-open]').forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest('a')) return;
      selectedId = el.dataset.agIncOpen;
      const found = cachedIncarichi.find((x) => x.idIncarico === selectedId);
      renderDetailBox(found || null);
    };
  });
  if (selectedId) {
    const found = cachedIncarichi.find((x) => x.idIncarico === selectedId);
    if (found) renderDetailBox(found);
  }
}

export async function refreshIncarichiAgenteList() {
  const statusEl = document.getElementById('agIncTopStatus');
  if (statusEl) statusEl.textContent = '⏳ Sincronizzazione pratiche dal cloud...';
  try {
    const res = await callAgenteIncarichi('lista_tutti');
    if (res && res.ok) {
      cachedIncarichi = Array.isArray(res.incarichi) ? res.incarichi : [];
      if (statusEl) statusEl.textContent = `✅ ${cachedIncarichi.length} pratiche caricate`;
      renderList();
    } else if (statusEl) {
      statusEl.textContent = '⚠️ ' + ((res && res.error) || 'Errore caricamento pratiche');
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = '❌ Errore rete: ' + err.message;
  }
}

export async function inviaIncaricoCorrentiAdAppCliente(pkt) {
  if (!pkt || !Array.isArray(pkt.venditori) || !pkt.venditori.some((v) => String(v.nome || '').trim())) {
    alert('Inserisci almeno un Venditore / Proprietario nello Step 2 prima di inviare all\'App Cliente! — Immobiliare Giancani');
    return false;
  }
  const selPrefill = document.getElementById('incPrefillSelect')?.value || '';
  const vend0 = pkt.venditori[0] || {};
  const idImmobile = selPrefill || `IMM-${String(pkt.indirizzo || 'AG').replace(/[^a-z0-9]/gi, '').slice(0, 12).toUpperCase() || Date.now()}`;
  const statusEl = document.getElementById('agIncTopStatus');
  if (statusEl) statusEl.textContent = '⏳ Invio incarico all\'App Venditori in corso...';
  try {
    const cleanPkt = {
      ...pkt,
      superficie: normalizzaMetriQuadriStr(pkt.superficie || ''),
      venditori: pkt.venditori.map((v) => ({
        nome: v.nome || '',
        cf: v.cf || '',
        telefono: v.telefono || '',
        quota: v.quota || '100%'
      }))
    };
    const res = await callAgenteIncarichi('crea_concedi', {
      idImmobile,
      nomeCliente: vend0.nome || 'Proprietario',
      dati: cleanPkt,
      noteVerifica: 'Visiona tutti i dati prima di procedere con OTP e firma. — Immobiliare Giancani'
    });
    if (res && res.ok) {
      showToast('🚀 Incarico inviato all\'App Cliente (Doppia Firma)!');
      activeTab = 'ATTESA_O_CONTROFIRMA';
      await refreshIncarichiAgenteList();
      return true;
    }
    alert('❌ ' + ((res && res.error) || 'Errore invio all\'App Cliente'));
    return false;
  } catch (err) {
    alert('❌ Errore rete: ' + err.message);
    return false;
  }
}

export function initIncarichiAgentePanel(getPacketFn) {
  document.querySelectorAll('#agIncTabs [data-ag-inc-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      activeTab = b.dataset.agIncTab;
      selectedId = '';
      renderDetailBox(null);
      renderList();
    });
  });
  document.getElementById('btnAgIncRefresh')?.addEventListener('click', refreshIncarichiAgenteList);
  document.getElementById('btnAgIncSendCurrent')?.addEventListener('click', () => {
    if (typeof getPacketFn === 'function') inviaIncaricoCorrentiAdAppCliente(getPacketFn());
  });
  refreshIncarichiAgenteList();
}
