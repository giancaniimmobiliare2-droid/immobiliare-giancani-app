import { state, uiHooks, $, $$, showToast, escapeHtml } from './app_core.js';
import { forzaBrandingChiusura, normalizzaMetriQuadriStr, estraiTipoImmobileDaNomeCartella, TIPO_IMMOBILE_LIST } from './generator_engine.js';
import {
  WEBHOOK_CACCIATORI, DEFAULT_YT_PRESENTAZIONE, DEFAULT_TEMPLATE_PRESENTAZIONE_WA, TEMPLATES_BREVI_WA, MSG_PRESENTAZIONE_STORAGE_KEY,
  INDICE_PORTALI_MINORI, caricaMemoria30Giorni, getStatoMemoriaItem, getStatoScaduto15gg,
  registraInvioInMemoria30Giorni, sbloccaContattoMemoria, sincronizzaMemoriaCloud, sincronizzaLinkNumeriCloud, normalizzaTelefonoChiave,
  caricaVisti, segnaComeVistoStorage, rimuoviDaVistiStorage, salvaNumeroManualeVenditore,
  caricaRegistroLinkNumeri, salvaRecordLinkNumero, rimuoviRecordLinkNumero,
  isAutoRubricaAttiva, setAutoRubricaAttiva, salvaContattoInRubricaAndroid,
  promuoviSospettoAVeroPrivatoStorage, segnaComeAgenziaStorage,
  getIndiceOrdineComune, compilaMessaggioPresentazione, estraiNomeCaldoInserzionista, loadCacciatoriDataset,
  aggiungiVenditoreCustom, parseMqNumerico,
  pulisciDescrizioneAnnuncioInApp, estraiTelefonoDaTesto, valutaPrezzoMetroQuadro, renderBadgeValutazioneMqHtml
} from './crm_venditori_acquirenti.js';
import {
  normalizzaUrlChiave, cercaLinkNumeri, costruisciCsvLinkNumeri, formattaRiepilogoContatto, costruisciVcardContatti
} from './trova_contatti_helper.js';

const contactNameCache = new Map();
const LS_VND_DEFERRED_KEY = 'GIANCANI_VND_DEFERRED_V1';

function caricaRimandiFineCodaMap() {
  if (state.vndDeferredMap && typeof state.vndDeferredMap === 'object') return state.vndDeferredMap;
  let loaded = {};
  try { loaded = JSON.parse(localStorage.getItem(LS_VND_DEFERRED_KEY) || '{}') || {}; } catch {}
  state.vndDeferredMap = (loaded && typeof loaded === 'object') ? loaded : {};
  const vals = Object.values(state.vndDeferredMap).map(Number).filter(Number.isFinite);
  state.vndDeferredSeq = vals.length ? Math.max(...vals) : 0;
  return state.vndDeferredMap;
}

function registraRimandoFineCoda(stateObj, itemId) {
  if (!itemId) return false;
  caricaRimandiFineCodaMap();
  stateObj.vndDeferredSeq = (stateObj.vndDeferredSeq || 0) + 1;
  stateObj.vndDeferredMap[itemId] = stateObj.vndDeferredSeq;
  try { localStorage.setItem(LS_VND_DEFERRED_KEY, JSON.stringify(stateObj.vndDeferredMap)); } catch {}
  return true;
}

function ordinaConRimandatiInFondo(lista, deferredMap = {}) {
  if (!Array.isArray(lista)) return [];
  const map = deferredMap || {};
  const normali = lista.filter((item) => !map[item.id]);
  const rimandati = lista.filter((item) => Boolean(map[item.id])).sort((a, b) => map[a.id] - map[b.id]);
  return [...normali, ...rimandati];
}

function getNomeRubricaTelefono(tel) {
  const key = normalizzaTelefonoChiave(tel || '');
  if (!key || key.length < 7) return '';
  if (contactNameCache.has(key)) return contactNameCache.get(key);
  let found = '';
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.lookupContactNameByPhone === 'function') {
      found = String(window.GiancaniNative.lookupContactNameByPhone(String(tel || '')) || '').trim();
    }
  } catch {}
  contactNameCache.set(key, found);
  return found;
}

const goStep = (n) => uiHooks.goStep(n);
const aggiornaGlobalKpiStrip = () => uiHooks.aggiornaGlobalKpiStrip();
const ponteImmobileAMontaVideo = (imm) => uiHooks.ponteImmobileAMontaVideo(imm);
const ponteImmobileAAcquirenti = (imm) => uiHooks.ponteImmobileAAcquirenti(imm);

function filtraListaVenditori(list) {
  const q = ($('#vndSearchInput')?.value || '').trim().toLowerCase();
  const com = state.vndComune;
  return list.filter((it) => {
    if (com !== 'TUTTI' && !(it.comune || '').toLowerCase().includes(com.toLowerCase())) return false;
    if (!q) return true;
    const blob = `${it.comune} ${it.titolo} ${it.via_zona} ${it.nome_privato} ${it.nome_agenzia} ${it.telefono} ${it.email_contatto} ${it.descrizione} ${it.prezzo}`.toLowerCase();
    return blob.includes(q);
  });
}

function segnaContattatoEBlocca30gg(item, canale) {
  registraInvioInMemoria30Giorni(item, canale, state.cacciatoriMemCloud);
  showToast(`✅ Contatto salvato in Memoria 30gg (${canale}) e nascosto!`);
  renderVenditoriAll();
  aggiornaGlobalKpiStrip();
}

function avviaWhatsAppVenditore(item) {
  let telClean = String(item.telefono || '').replace(/\D/g, '');
  if (!telClean || telClean.length < 8) {
    const inp = prompt('Inserisci il cellulare WhatsApp del proprietario:', '');
    if (!inp) return;
    telClean = inp.replace(/\D/g, '');
    if (telClean.length < 8) return;
    item.telefono = telClean;
    salvaNumeroManualeVenditore(item.id, telClean, state.cacciatoriList, { item, canale: 'WHATSAPP' });
  }
  if (telClean.startsWith('0')) telClean = '39' + telClean;
  else if (!telClean.startsWith('39')) telClean = '39' + telClean;

  const msg = compilaMessaggioPresentazione(item);
  segnaContattatoEBlocca30gg(item, 'WHATSAPP');
  window.open(`https://api.whatsapp.com/send?phone=${telClean}&text=${encodeURIComponent(msg)}`, '_blank');
}

function avviaEmailVenditore(item, openMailto = true) {
  let email = String(item.email_contatto || '').trim();
  if (!email || !email.includes('@')) {
    const inp = prompt('Inserisci l\'indirizzo Email del proprietario:', '');
    if (!inp || !inp.includes('@')) return;
    email = inp.trim();
    item.email_contatto = email;
  }
  const msg = compilaMessaggioPresentazione(item);
  const oggetto = `Proposta di collaborazione per la vendita del Suo immobile a ${item.comune} — Immobiliare Giancani`;

  try {
    fetch(WEBHOOK_CACCIATORI, {
      method: 'POST', mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'invia_email_presentazione',
        id: item.id, telefono: item.telefono, email_contatto: email,
        nome: item.nome_privato, comune: item.comune, oggetto, messaggio: msg
      })
    }).catch(() => {});
  } catch {}

  segnaContattatoEBlocca30gg(item, 'EMAIL');
  if (openMailto) {
    window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(msg)}`;
  }
}

// PONTI 1-CLICK DALLA SCHEDA VENDITORE / INSERZIONE
function ponteVenditoreAInserzione(item) {
  $('#drvUploadFolderName').value = `${item.tipologia || 'Immobile'} ${item.comune || ''} ${item.via_zona || ''}`.replace(/\s+/g, ' ').trim().slice(0, 60);
  const detectedType = estraiTipoImmobileDaNomeCartella($('#drvUploadFolderName').value);
  if ($('#drvTipo')) $('#drvTipo').value = TIPO_IMMOBILE_LIST.find((t) => t.toLowerCase().includes((item.tipologia || detectedType).toLowerCase())) || detectedType;
  const mqN = parseMqNumerico(item.superficie);
  $('#drvMq').value = mqN || 120;
  $('#drvPrezzo').value = item.prezzo || '';
  $('#drvZona').value = item.comune ? `${item.comune}${item.via_zona ? ` - ${item.via_zona}` : ''}` : 'Favara';
  $('#drvDescGenerale').value = forzaBrandingChiusura(item.descrizione || item.titolo || '');
  selezionaInsSubTab('upload');
  goStep(3);
  showToast('🏠 Dati del Venditore portati in Gestione Inserzioni (Colonna F)!');
}


function renderCardVenditoreHtml(it, mode, mem) {
  const statoMem = getStatoMemoriaItem(it, mem);
  const statoScaduto = getStatoScaduto15gg(it, mem);
  const visti = caricaVisti();
  const isVisto = visti.includes(it.id);
  const isAgenzia = it.cat === 'agenzia';
  const isSospetto = it.cat === 'sospetto_agenzia';
  const badgeClass = isAgenzia ? 'agenzia' : (isSospetto ? 'sospetto' : '');
  const badgeText = isAgenzia ? `🏢 ${(it.nome_agenzia || 'Agenzia').slice(0, 22)}` : (isSospetto ? '🕵️ Sospetto Agenzia' : `👤 ${(it.nome_privato || 'Privato').slice(0, 22)}`);
  const telEffective = (it.telefono && normalizzaTelefonoChiave(it.telefono).length >= 8)
    ? it.telefono
    : estraiTelefonoDaTesto(`${it.descrizione || ''} ${it.titolo || ''}`);
  if (telEffective && telEffective !== it.telefono) it.telefono = telEffective;
  const hasWa = Boolean(it.telefono && normalizzaTelefonoChiave(it.telefono).length >= 8);
  const hasEm = Boolean(it.email_contatto && it.email_contatto.includes('@'));
  const nomeRubrica = hasWa ? getNomeRubricaTelefono(it.telefono) : '';
  const descClean = pulisciDescrizioneAnnuncioInApp(it.descrizione || '');
  const evalMq = valutaPrezzoMetroQuadro(it);
  const badgeMqHtml = renderBadgeValutazioneMqHtml(it);
  const cardLowCls = evalMq && evalMq.status === 'basso' ? ' mq-card-low-blink' : '';
  let sitoFonte = it.portale || it.fonte || '';
  if (!sitoFonte && it.url) {
    try { sitoFonte = new URL(it.url).hostname.replace(/^www\./i, ''); } catch { sitoFonte = 'Web'; }
  }
  const dataInserzione = it.timestamp || it.data_inserzione || '';

  return `
    <div class="crm-card${cardLowCls}" data-vid="${escapeHtml(it.id)}">
      <div>
        <div class="crm-hero-img">
          <img src="${escapeHtml(it.foto_url || '')}" alt="${escapeHtml(it.titolo)}" loading="lazy" onerror="this.src='./assets/icon-192.png'">
          <span class="crm-badge-top ${badgeClass}">${escapeHtml(badgeText)}</span>
          ${(sitoFonte || dataInserzione) ? `
            <div style="position:absolute; top:8px; right:8px; background:rgba(255,255,255,0.94); border:1px solid #cbd5e1; border-radius:9px; padding:3px 8px; text-align:right; box-shadow:0 2px 8px rgba(15,23,42,0.16); max-width:48%;">
              ${sitoFonte ? `<div style="font-size:10.5px; font-weight:800; color:#0369a1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">🌐 ${escapeHtml(sitoFonte)}</div>` : ''}
              ${dataInserzione ? `<div style="font-size:9.5px; font-weight:700; color:#475569;">📅 ${escapeHtml(dataInserzione)}</div>` : ''}
            </div>
          ` : ''}
          <span class="crm-price-tag">${escapeHtml(it.prezzo || 'Su richiesta')}</span>
        </div>
        <div style="padding:8px 12px 0; display:flex; gap:6px;">
          ${statoMem
            ? `<button type="button" class="btn btn-outline btn-sm" style="width:100%;" data-act="unvisto">↩️ Ripristina (togli blocco 15 giorni)</button>`
            : `<button type="button" class="btn btn-gold btn-sm" style="width:100%;" data-act="visto">⏰ Ricorda tra 15 giorni</button>`}
        </div>
        <div class="crm-body">
          <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--cyan); font-weight:700;">
            <span>📍 ${escapeHtml(it.comune)}</span>
            <span>${escapeHtml(it.timestamp || '')}</span>
          </div>
          <div class="crm-title">${escapeHtml(it.titolo)}</div>
          <div class="crm-meta-row">
            <span class="crm-tag">📐 ${escapeHtml(normalizzaMetriQuadriStr(it.superficie))}</span>
            <span class="crm-tag">🏠 ${escapeHtml(it.tipologia || 'Immobile')}</span>
            ${hasWa ? `<span class="crm-tag" style="${statoMem ? 'color:#14532d; background:#cbd5c0; border-color:#6b8e78; opacity:0.65; font-weight:700;' : 'color:#047857; background:#ecfdf5; border-color:#6ee7b7; font-weight:800;'}">📞 ${escapeHtml(it.telefono)}</span>` : ''}
            ${nomeRubrica ? `<span class="crm-tag" style="background:#fef3c7; color:#92400e; border-color:#f59e0b; font-weight:900;">📒 In Rubrica: ${escapeHtml(nomeRubrica)}</span>` : ''}
          </div>
          ${(it.ha_ribasso || it.ribasso_importo < 0) ? `<div class="info-banner" style="border-color:#fb7185; margin:4px 0;">📉 Ribasso: ${it.ribasso_importo} € (${it.ribasso_percentuale}%)</div>` : ''}
          ${isSospetto && it.motivo_sospetto ? `<div class="info-banner gold-banner" style="margin:4px 0;">⚠️ ${escapeHtml(it.motivo_sospetto)}</div>` : ''}
          ${badgeMqHtml}
          ${caricaRimandiFineCodaMap()[it.id] ? `<div class="info-banner gold-banner" style="margin:4px 0;">🔁 Rimandato a fine coda • Valuta ora</div>` : ''}
          <div class="crm-colf-box">📄 ${escapeHtml(descClean)}</div>
          ${statoMem ? `<div class="info-banner gold-banner" style="margin-top:6px;">✅ Contattato (${escapeHtml(statoMem.canale)}) • Nascosto per ${statoMem.giorni_rimanenti} gg</div>` : ''}
          ${statoScaduto ? `<div class="info-banner" style="margin-top:6px; background:#fef3c7; border-color:#d97706; color:#92400e;">⏰ <strong>Riaffiorato dopo 15 giorni</strong> (contattato il ${escapeHtml(statoScaduto.data_ora || '')} via ${escapeHtml(statoScaduto.canale || '')}) • Pronto per ricontatto — Immobiliare Giancani</div>` : ''}
        </div>
      </div>
      <div>
        <div class="crm-actions">
          ${!isAgenzia ? `
            <button type="button" class="btn ${hasWa ? (statoMem ? 'btn-outline' : 'btn-emerald') : 'btn-outline'} btn-sm" style="flex:1;${statoMem ? ' background:#cbd5c0; color:#14532d; border-color:#6b8e78; opacity:0.65;' : ''}" data-act="wa">📲 ${hasWa ? (statoMem ? 'Già Contattato' : 'WhatsApp') : 'Wa?'}</button>
            ${!hasWa ? `<button type="button" class="btn btn-gold btn-sm" style="width:auto;" data-act="addphone">➕ Inserisci Numero</button>` : ''}
            <button type="button" class="btn ${hasEm ? 'btn-cyan' : 'btn-outline'} btn-sm" data-act="email">✉️ Email</button>
            ${!statoMem ? `<button type="button" class="btn btn-gold btn-sm" style="width:auto;" data-act="done30" title="Nascondi per 15 giorni">✅ 15gg</button>` : `<button type="button" class="btn btn-outline btn-sm" data-act="unlock30">🔓 Sblocca 15gg</button>`}
          ` : ''}
          ${isSospetto ? `<button type="button" class="btn btn-emerald btn-sm" data-act="promuovi">✅ È Vero Privato</button>` : ''}
          ${!isAgenzia ? `<button type="button" class="btn btn-danger btn-sm" data-act="agenzia">🏢 Agenzia</button>` : ''}
          <button type="button" class="btn btn-gold btn-sm" data-act="later">🤔 Fine Coda</button>
          <button type="button" class="btn btn-outline btn-sm" data-act="link15">🌐 Link (15gg)</button>
        </div>
        <div class="bridge-row">
          <button type="button" class="btn-bridge" data-act="to_ins">🏠 Crea Inserzione</button>
          <button type="button" class="btn-bridge" data-act="to_vid">🎬 Monta Video</button>
          <button type="button" class="btn-bridge" data-act="to_acq">🤝 Acquirenti</button>
        </div>
      </div>
    </div>
  `;
}

function bindCardVenditoreEvents(containerEl, list) {
  if (!containerEl) return;
  containerEl.querySelectorAll('.crm-card[data-vid]').forEach((card) => {
    const id = card.dataset.vid;
    const item = list.find((x) => x.id === id);
    if (!item) return;
    card.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.act;
        if (act === 'wa') avviaWhatsAppVenditore(item);
        else if (act === 'addphone') {
          const inp = prompt('Inserisci il numero preso di presenza (es. da Subito.it):', item.telefono || '');
          if (inp && salvaNumeroManualeVenditore(item.id, inp, state.cacciatoriList, { item, canale: 'SALVA_COLLEGA_WA' })) {
            showToast('✅ Numero salvato e collegato al link in Trova Contatti!');
            renderVenditoriAll();
          }
        }
        else if (act === 'email') avviaEmailVenditore(item, true);
        else if (act === 'done30') segnaContattatoEBlocca30gg(item, 'CONTATTO_DIRETTO');
        else if (act === 'unlock30') {
          sbloccaContattoMemoria(item.id, item.telefono, item.email_contatto, state.cacciatoriMemCloud);
          showToast('🔓 Contatto sbloccato (tornerà visibile subito)!');
          renderVenditoriAll();
        } else if (act === 'promuovi') {
          promuoviSospettoAVeroPrivatoStorage(item.id, state.cacciatoriList);
          showToast('✅ Spostato tra i Privati Verificati!');
          renderVenditoriAll();
        } else if (act === 'agenzia') {
          const nomeAg = prompt('Nome dell\'agenzia immobiliare? (Lascia vuoto per "Agenzia non nominata")', '');
          if (nomeAg === null) return;
          const savedName = segnaComeAgenziaStorage(item.id, item.telefono, state.cacciatoriList, nomeAg);
          showToast(`🏢 Rimosso e spostato in Agenzie → ${savedName}!`);
          renderVenditoriAll();
        } else if (act === 'visto') {
          segnaComeVistoStorage(item, 'VISTO', state.cacciatoriMemCloud);
          showToast('👁️ Segnato Visto: riaffiorerà tra 15 giorni!');
          renderVenditoriAll();
        } else if (act === 'link15') {
          if (item.url) window.open(item.url, '_blank');
          segnaComeVistoStorage(item, 'LINK', state.cacciatoriMemCloud);
          showToast('🌐 Link aperto: riaffiorerà tra 15 giorni!');
          renderVenditoriAll();
        } else if (act === 'later') {
          registraRimandoFineCoda(state, item.id);
          showToast('🤔 Rimandato a fine coda! Lo rivedrai alla fine degli annunci.');
          renderVenditoriAll();
        } else if (act === 'unvisto') {
          rimuoviDaVistiStorage(item.id, item.telefono, item.email_contatto, state.cacciatoriMemCloud);
          showToast('↩️ Ripristinato tra i Nuovi!');
          renderVenditoriAll();
        } else if (act === 'to_ins') ponteVenditoreAInserzione(item);
        else if (act === 'to_vid') ponteImmobileAMontaVideo(item);
        else if (act === 'to_acq') ponteImmobileAAcquirenti(item);
      };
    });
  });
}

function deduplicaAnnunciAntiSpam(list, mem) {
  const seenTel = new Set();
  const seenUrl = new Set();
  const seenSig = new Set();
  const out = [];
  for (const it of (list || [])) {
    const telRaw = (it.telefono && normalizzaTelefonoChiave(it.telefono).length >= 8)
      ? it.telefono
      : estraiTelefonoDaTesto(`${it.descrizione || ''} ${it.titolo || ''}`);
    const telKey = normalizzaTelefonoChiave(telRaw || '').slice(-9);
    const urlKey = String(it.url || '').split('?')[0].trim().toLowerCase();
    const sigKey = `${String(it.comune || '').trim().toLowerCase()}|${String(it.prezzo || '').replace(/\D/g, '')}|${String(it.titolo || '').trim().toLowerCase().slice(0, 38)}`;

    // Anti-spam: se questo numero di telefono è già stato contattato in MEMORIA_30GG, salta!
    if (telKey.length >= 8 && mem && typeof mem === 'object') {
      const memHit = Object.keys(mem).some((k) => k.includes(telKey) || String(mem[k]?.telefono || '').replace(/\D/g, '').endsWith(telKey));
      if (memHit) continue;
    }
    if (telKey.length >= 8 && seenTel.has(telKey)) continue;
    if (urlKey && seenUrl.has(urlKey)) continue;
    if (sigKey.length > 6 && seenSig.has(sigKey)) continue;

    if (telKey.length >= 8) seenTel.add(telKey);
    if (urlKey) seenUrl.add(urlKey);
    if (sigKey.length > 6) seenSig.add(sigKey);
    out.push(it);
  }
  return out;
}

function renderVenditoriAll() {
  const mem = caricaMemoria30Giorni(state.cacciatoriMemCloud);
  const visti = caricaVisti();

  const privatiAll = deduplicaAnnunciAntiSpam(
    filtraListaVenditori(state.cacciatoriList.filter((x) => x.cat === 'privato' && !visti.includes(x.id) && (!state.vndSoloRibassi || x.ha_ribasso || x.ribasso_importo < 0))),
    mem
  );
  privatiAll.sort((a, b) => {
    const aW = (a.telefono && a.telefono.trim().length >= 8) ? 1 : 0;
    const bW = (b.telefono && b.telefono.trim().length >= 8) ? 1 : 0;
    if (bW !== aW) return bW - aW;
    const aE = (a.email_contatto && a.email_contatto.includes('@')) ? 1 : 0;
    const bE = (b.email_contatto && b.email_contatto.includes('@')) ? 1 : 0;
    if (bE !== aE) return bE - aE;
    const oA = getIndiceOrdineComune(a.comune);
    const oB = getIndiceOrdineComune(b.comune);
    if (oA !== oB) return oA - oB;
    return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
  });

  const hasRecapitoFn = (x) => Boolean((x.telefono && String(x.telefono).replace(/\D/g, '').length >= 8) || (x.email_contatto && String(x.email_contatto).includes('@')));
  const defMap = caricaRimandiFineCodaMap();
  const prontiConRecapito = ordinaConRimandatiInFondo(privatiAll.filter((x) => hasRecapitoFn(x) && !getStatoMemoriaItem(x, mem)), defMap);
  const senzaRecapitiList = ordinaConRimandatiInFondo(
    deduplicaAnnunciAntiSpam(
      filtraListaVenditori(
        state.cacciatoriList.filter((x) => (x.cat === 'privato' || x.cat === 'sospetto_agenzia') && !visti.includes(x.id) && !getStatoMemoriaItem(x, mem) && !hasRecapitoFn(x))
      ),
      mem
    ),
    defMap
  );
  const inMemoriaList = privatiAll.filter((x) => Boolean(getStatoMemoriaItem(x, mem)));
  const privVisibili = ordinaConRimandatiInFondo(privatiAll.filter((x) => hasRecapitoFn(x) && !getStatoMemoriaItem(x, mem)), defMap);
  const sospettiVisibili = ordinaConRimandatiInFondo(filtraListaVenditori(state.cacciatoriList.filter((x) => x.cat === 'sospetto_agenzia' && hasRecapitoFn(x) && !visti.includes(x.id) && !getStatoMemoriaItem(x, mem))), defMap);

  const selCittaSwipe = $('#selVndCittaSwipe');
  const btnResetCitta = $('#btnResetVndCittaSwipe');
  const btnRibGlobal = $('#btnToggleRibassiGlobalSwipe');
  if (btnRibGlobal) {
    btnRibGlobal.classList.toggle('btn-gold', Boolean(state.vndSoloRibassi));
    btnRibGlobal.textContent = state.vndSoloRibassi ? '📉 Solo Ribassi (ON)' : '📉 Solo Ribassi';
    if (!btnRibGlobal.dataset.wired) {
      btnRibGlobal.dataset.wired = '1';
      btnRibGlobal.onclick = () => {
        state.vndSoloRibassi = !state.vndSoloRibassi;
        state.vndSwipeIdx = 0;
        renderVenditoriAll();
      };
    }
  }
  if (selCittaSwipe) {
    const counts = {};
    state.cacciatoriList.forEach((x) => {
      const c = String(x.comune || '').trim();
      if (!c) return;
      const norm = c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
      counts[norm] = (counts[norm] || 0) + 1;
    });
    const sortedCities = Object.keys(counts).sort((a, b) => a.localeCompare(b));
    const sig = sortedCities.map((c) => c + ':' + counts[c]).join('|');
    if (selCittaSwipe.dataset.sig !== sig) {
      selCittaSwipe.dataset.sig = sig;
      selCittaSwipe.innerHTML = `<option value="TUTTI">📍 Tutte le Città (${state.cacciatoriList.length})</option>` +
        sortedCities.map((c) => `<option value="${escapeHtml(c)}">📍 ${escapeHtml(c)} (${counts[c]})</option>`).join('');
    }
    if (!selCittaSwipe.dataset.wired) {
      selCittaSwipe.dataset.wired = '1';
      selCittaSwipe.onchange = () => {
        state.vndComune = selCittaSwipe.value || 'TUTTI';
        state.vndSwipeIdx = 0;
        if ($('#selVndComune')) $('#selVndComune').value = state.vndComune;
        renderVenditoriAll();
      };
      if (btnResetCitta) {
        btnResetCitta.onclick = () => {
          state.vndComune = 'TUTTI';
          state.vndSwipeIdx = 0;
          selCittaSwipe.value = 'TUTTI';
          if ($('#selVndComune')) $('#selVndComune').value = 'TUTTI';
          renderVenditoriAll();
        };
      }
    }
    const curVal = state.vndComune || 'TUTTI';
    const hasOpt = Array.from(selCittaSwipe.options).some((o) => o.value.toLowerCase() === curVal.toLowerCase());
    if (hasOpt) {
      const exact = Array.from(selCittaSwipe.options).find((o) => o.value.toLowerCase() === curVal.toLowerCase());
      if (exact) selCittaSwipe.value = exact.value;
    } else {
      selCittaSwipe.value = 'TUTTI';
    }
    if (btnResetCitta) btnResetCitta.style.display = (state.vndComune && state.vndComune !== 'TUTTI') ? 'inline-flex' : 'none';
  }

  let agenzieVisibili = filtraListaVenditori(state.cacciatoriList.filter((x) => x.cat === 'agenzia'));
  const selAg = $('#selVndAgenziaNome');
  const selAgSwipe = $('#selVndAgenziaNomeSwipe');
  if (selAg && selAg.options.length <= 1) {
    const nomi = Array.from(new Set(state.cacciatoriList.filter((x) => x.cat === 'agenzia').map((x) => x.nome_agenzia).filter(Boolean))).sort();
    const optsHtml = '<option value="TUTTE">🏢 Tutte le Agenzie Concorrenti</option>' + nomi.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    selAg.innerHTML = optsHtml;
    if (selAgSwipe) selAgSwipe.innerHTML = optsHtml;
  }
  if (selAg && selAg.value !== 'TUTTE') agenzieVisibili = agenzieVisibili.filter((x) => x.nome_agenzia === selAg.value);
  if (state.vndSoloRibassi) agenzieVisibili = agenzieVisibili.filter((x) => x.ha_ribasso || x.ribasso_importo < 0);
  agenzieVisibili = ordinaConRimandatiInFondo(agenzieVisibili, defMap);

  let immobiliareItVisibili = filtraListaVenditori(state.cacciatoriList.filter((x) => String(x.fonte || '').toLowerCase().includes('immobiliare.it') || String(x.url || '').toLowerCase().includes('immobiliare.it')));
  if (state.vndSoloRibassi) immobiliareItVisibili = immobiliareItVisibili.filter((x) => x.ha_ribasso || x.ribasso_importo < 0);
  immobiliareItVisibili = ordinaConRimandatiInFondo(immobiliareItVisibili, defMap);

  let casaItVisibili = filtraListaVenditori(state.cacciatoriList.filter((x) => String(x.fonte || '').toLowerCase().includes('casa.it') || String(x.url || '').toLowerCase().includes('casa.it')));
  if (state.vndSoloRibassi) casaItVisibili = casaItVisibili.filter((x) => x.ha_ribasso || x.ribasso_importo < 0);
  casaItVisibili = ordinaConRimandatiInFondo(casaItVisibili, defMap);

  let idealistaItVisibili = filtraListaVenditori(state.cacciatoriList.filter((x) => String(x.fonte || '').toLowerCase().includes('idealista.it') || String(x.url || '').toLowerCase().includes('idealista.it')));
  if (state.vndSoloRibassi) idealistaItVisibili = idealistaItVisibili.filter((x) => x.ha_ribasso || x.ribasso_importo < 0);
  idealistaItVisibili = ordinaConRimandatiInFondo(idealistaItVisibili, defMap);

  const vistiList = filtraListaVenditori(state.cacciatoriList.filter((x) => visti.includes(x.id) || Boolean(getStatoMemoriaItem(x, mem))));
  const contattatiRecords = collectContattatiRecords(mem);
  const trovaRecords = collectTrovaContattiRecords(mem);

  if ($('#badgeVndCoda')) $('#badgeVndCoda').textContent = String(prontiConRecapito.length);
  if ($('#badgeVndPrivati')) $('#badgeVndPrivati').textContent = String(privVisibili.length);
  if ($('#badgeVndPrivatiSwipe')) $('#badgeVndPrivatiSwipe').textContent = String(privVisibili.length);
  if ($('#badgeVndAgenzieSwipe')) $('#badgeVndAgenzieSwipe').textContent = String(agenzieVisibili.length);
  if ($('#badgeVndImmobiliareItSwipe')) $('#badgeVndImmobiliareItSwipe').textContent = String(immobiliareItVisibili.length);
  if ($('#badgeVndCasaItSwipe')) $('#badgeVndCasaItSwipe').textContent = String(casaItVisibili.length);
  if ($('#badgeVndIdealistaItSwipe')) $('#badgeVndIdealistaItSwipe').textContent = String(idealistaItVisibili.length);
  if ($('#badgeVndSenzaSwipe')) $('#badgeVndSenzaSwipe').textContent = String(senzaRecapitiList.length);
  if ($('#badgeVndContattatiSwipe')) $('#badgeVndContattatiSwipe').textContent = String(contattatiRecords.length);
  if ($('#badgeVndTrovaSwipe')) $('#badgeVndTrovaSwipe').textContent = String(trovaRecords.length);
  if ($('#badgeVndSenzaRecapiti')) $('#badgeVndSenzaRecapiti').textContent = String(senzaRecapitiList.length);
  if ($('#badgeVndSospetti')) $('#badgeVndSospetti').textContent = String(sospettiVisibili.length);
  if ($('#badgeVndAgenzie')) $('#badgeVndAgenzie').textContent = String(agenzieVisibili.length);
  if ($('#badgeVndVisti')) $('#badgeVndVisti').textContent = String(vistiList.length);
  if ($('#lblVndCountReady')) $('#lblVndCountReady').textContent = String(prontiConRecapito.length);
  if ($('#lblVndCountMem')) $('#lblVndCountMem').textContent = String(inMemoriaList.length);
  if ($('#lblVndCountAll')) $('#lblVndCountAll').textContent = String(privatiAll.length);

  renderSwipeDeckVenditori(privVisibili, agenzieVisibili, senzaRecapitiList, mem, contattatiRecords, immobiliareItVisibili, trovaRecords, casaItVisibili, idealistaItVisibili);
  if ($('#btnVndAskRubrica') && window.GiancaniNative && typeof window.GiancaniNative.hasContactsPermission === 'function') {
    $('#btnVndAskRubrica').style.display = window.GiancaniNative.hasContactsPermission() ? 'none' : 'inline-flex';
  }
  aggiornaGlobalKpiStrip();

  const emailReady = privatiAll.filter((x) => x.email_contatto && x.email_contatto.includes('@') && !getStatoMemoriaItem(x, mem));
  if ($('#btnVndEmailAll')) {
    $('#btnVndEmailAll').textContent = `✉️ Invia Email a Tutti (${emailReady.length})`;
    $('#btnVndEmailAll').onclick = () => {
      if (!emailReady.length) { showToast('Nessuna email pronta da inviare al momento.'); return; }
      if (!confirm(`Inviare la presentazione a ${emailReady.length} proprietari con Email e bloccare per 30 giorni?`)) return;
      emailReady.forEach((it) => avviaEmailVenditore(it, false));
      showToast(`✅ ${emailReady.length} Email inviate e registrate in Memoria 30gg!`);
    };
  }

  // Highlight Card Coda 1-Click
  const hlBox = $('#vndHighlightCard');
  if (hlBox && state.vndSub === 'coda') {
    const coda = prontiConRecapito.filter((x) =>
      !state.vndSaltatiIds.includes(x.id) &&
      !state.vndSaltatiComuni.includes((x.comune || '').toLowerCase())
    );
    if (coda.length > 0) {
      const cur = coda[0];
      const msgPrev = pulisciDescrizioneAnnuncioInApp(cur.descrizione || compilaMessaggioPresentazione(cur));
      const hlBadgeMqHtml = renderBadgeValutazioneMqHtml(cur);
      hlBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
          <span class="score-pill" style="background:var(--gold); color:#0b1120;">📍 ${(cur.comune || '').toUpperCase()} • ${coda.length} in coda</span>
          <span class="muted">${escapeHtml(normalizzaMetriQuadriStr(cur.superficie))} • ${escapeHtml(cur.prezzo)}</span>
        </div>
        <h3 style="margin:0 0 4px;">👤 ${escapeHtml(cur.nome_privato)} ${cur.telefono ? `• <span style="color:var(--emerald);">📞 ${escapeHtml(cur.telefono)}</span>` : `• ✉️ ${escapeHtml(cur.email_contatto)}`}</h3>
        <div style="font-size:13px; font-weight:700; margin-bottom:8px;">🏠 ${escapeHtml(cur.titolo)} (${escapeHtml(cur.via_zona)})</div>
        ${hlBadgeMqHtml}
        <div class="crm-colf-box" style="max-height:none; overflow:visible; white-space:pre-line; word-break:break-word;">${escapeHtml(msgPrev)}</div>
        <div class="row-actions">
          ${cur.telefono ? `<button type="button" class="btn btn-emerald" style="flex:2;" id="btnCurWa1Click">📲 INVIA SU WHATSAPP (1-CLICK • Mem 30gg)</button>` : ''}
          ${cur.email_contatto ? `<button type="button" class="btn btn-cyan" style="flex:1;" id="btnCurEm1Click">✉️ Email 1-Click</button>` : ''}
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-gold btn-sm" style="flex:2;" id="btnCurDone30">✅ Già Contattato (Qualsiasi Canale • 30gg)</button>
          <button type="button" class="btn btn-cyan btn-sm" id="btnCurLater">🤔 Forse (Fine Coda)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnCurVisto">👁️ Visto</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnCurSkip">⏭️ Salta</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnCurSkipCom">⏭️ Paese</button>
        </div>
        <div class="bridge-row" style="margin-top:8px; border-radius:10px;">
          <button type="button" class="btn-bridge" id="btnCurBridgeIns">🏠 Crea Inserzione</button>
          <button type="button" class="btn-bridge" id="btnCurBridgeVid">🎬 Monta Video</button>
          <button type="button" class="btn-bridge" id="btnCurBridgeAcq">🤝 Incrocia Acquirenti</button>
        </div>
      `;
      if ($('#btnCurWa1Click')) $('#btnCurWa1Click').onclick = () => avviaWhatsAppVenditore(cur);
      if ($('#btnCurEm1Click')) $('#btnCurEm1Click').onclick = () => avviaEmailVenditore(cur, true);
      if ($('#btnCurDone30')) $('#btnCurDone30').onclick = () => segnaContattatoEBlocca30gg(cur, 'CONTATTO_DIRETTO');
      if ($('#btnCurLater')) $('#btnCurLater').onclick = () => { registraRimandoFineCoda(state, cur.id); showToast('🤔 Rimandato a fine coda!'); renderVenditoriAll(); };
      if ($('#btnCurVisto')) $('#btnCurVisto').onclick = () => { segnaComeVistoStorage(cur, 'VISTO', state.cacciatoriMemCloud); renderVenditoriAll(); };
      if ($('#btnCurSkip')) $('#btnCurSkip').onclick = () => { state.vndSaltatiIds.push(cur.id); renderVenditoriAll(); };
      if ($('#btnCurSkipCom')) $('#btnCurSkipCom').onclick = () => { state.vndSaltatiComuni.push((cur.comune || '').toLowerCase()); renderVenditoriAll(); };
      if ($('#btnCurBridgeIns')) $('#btnCurBridgeIns').onclick = () => ponteVenditoreAInserzione(cur);
      if ($('#btnCurBridgeVid')) $('#btnCurBridgeVid').onclick = () => ponteImmobileAMontaVideo(cur);
      if ($('#btnCurBridgeAcq')) $('#btnCurBridgeAcq').onclick = () => ponteImmobileAAcquirenti(cur);
    } else {
      hlBox.innerHTML = `<div class="muted" style="text-align:center; padding:12px;">✅ Coda completata per questo filtro! ${(state.vndSaltatiIds.length || state.vndSaltatiComuni.length) ? '<button type="button" id="btnResetVndSkip" class="btn btn-outline btn-sm" style="margin-left:8px;">↺ Ripristina Saltati</button>' : ''}</div>`;
      if ($('#btnResetVndSkip')) $('#btnResetVndSkip').onclick = () => { state.vndSaltatiIds = []; state.vndSaltatiComuni = []; renderVenditoriAll(); };
    }
  }

  // Toggle sottoviste
  $('#vndPanelCoda').style.display = state.vndSub === 'coda' ? 'block' : 'none';
  $('#vndPanelCards').style.display = ['privati', 'senza_recapiti', 'sospetti', 'agenzie', 'visti'].includes(state.vndSub) ? 'block' : 'none';
  $('#vndPanelPortali').style.display = state.vndSub === 'portali' ? 'block' : 'none';
  if ($('#vndPanelFogliVisita')) $('#vndPanelFogliVisita').style.display = state.vndSub === 'fogli_visita' ? 'block' : 'none';
  if ($('#vndPanelIncarico')) $('#vndPanelIncarico').style.display = state.vndSub === 'incarico' ? 'block' : 'none';
  if ($('#vndPanelDocClienti')) $('#vndPanelDocClienti').style.display = state.vndSub === 'documenti_clienti' ? 'block' : 'none';
  if ($('#vndPanelAnalisiAg')) $('#vndPanelAnalisiAg').style.display = state.vndSub === 'analisi_ag' ? 'block' : 'none';
  if ($('#vndPanelSuitePro')) $('#vndPanelSuitePro').style.display = state.vndSub === 'suite_pro' ? 'block' : 'none';
  if (state.vndSub === 'documenti_clienti' && typeof window.initDocClientiChecklist === 'function') {
    window.initDocClientiChecklist();
  }
  if (state.vndSub === 'analisi_ag' && typeof window.initAnalisiAgrigento === 'function') {
    window.initAnalisiAgrigento();
  }
  if (state.vndSub === 'suite_pro' && typeof window.initSuiteProGiancani === 'function') {
    window.initSuiteProGiancani();
  }
  $('#vndAgenzieToolbar').style.display = state.vndSub === 'agenzie' ? 'block' : 'none';

  if (state.vndSub === 'coda') {
    let listCoda = ordinaConRimandatiInFondo(privatiAll, defMap);
    if (state.vndCodaFilter === 'DA_CONTATTARE') listCoda = privatiAll.filter((x) => !getStatoMemoriaItem(x, mem));
    else if (state.vndCodaFilter === 'IN_MEMORIA_30GG') listCoda = inMemoriaList;
    const shown = listCoda.slice(0, 60);
    $('#vndCodaList').innerHTML = shown.length
      ? shown.map((it) => renderCardVenditoreHtml(it, 'coda', mem)).join('')
      : '<div class="muted">Nessun contatto in questa vista per il filtro selezionato. — Immobiliare Giancani</div>';
    bindCardVenditoreEvents($('#vndCodaList'), shown);
  } else if (['privati', 'senza_recapiti', 'sospetti', 'agenzie', 'visti'].includes(state.vndSub)) {
    const map = { privati: privVisibili, senza_recapiti: senzaRecapitiList, sospetti: sospettiVisibili, agenzie: agenzieVisibili, visti: vistiList };
    const targetList = (map[state.vndSub] || []).slice(0, 80);
    $('#vndCardsGrid').innerHTML = targetList.length
      ? targetList.map((it) => renderCardVenditoreHtml(it, state.vndSub, mem)).join('')
      : '<div class="card muted" style="grid-column:1/-1; text-align:center;">Nessun annuncio trovato per questo filtro. — Immobiliare Giancani</div>';
    bindCardVenditoreEvents($('#vndCardsGrid'), targetList);
  } else if (state.vndSub === 'portali') {
    $('#vndPortaliGrid').innerHTML = INDICE_PORTALI_MINORI.map((p) => `
      <div class="crm-card" style="padding:12px;">
        <strong style="color:var(--gold); font-size:13px;">🌐 ${escapeHtml(p.nome)}</strong>
        <div class="muted" style="margin:4px 0 8px;">${escapeHtml(p.tipo)}</div>
        <a href="${escapeHtml(p.url)}" target="_blank" class="btn btn-cyan btn-sm">Apri Portale ↗</a>
      </div>
    `).join('');
  }
}

function collectContattatiRecords(mem) {
  const seen = new Set();
  const list = [];
  const allAds = Array.isArray(state.cacciatoriList) ? state.cacciatoriList : [];
  for (const rec of Object.values(mem || {})) {
    if (!rec || typeof rec !== 'object') continue;
    const key = String(rec.id || rec.telefono || rec.email_contatto || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const telKey = normalizzaTelefonoChiave(rec.telefono || '');
    const emKey = String(rec.email_contatto || '').toLowerCase().trim();
    const matched = allAds.find((x) =>
      (rec.id && x.id === rec.id)
      || (telKey && normalizzaTelefonoChiave(x.telefono || '') === telKey)
      || (emKey && String(x.email_contatto || '').toLowerCase().trim() === emKey)
    ) || null;
    const rubricaNome = getNomeRubricaTelefono(rec.telefono || matched?.telefono || '');
    list.push({
      id: rec.id || matched?.id || key,
      telefono: rec.telefono || matched?.telefono || '',
      email_contatto: rec.email_contatto || matched?.email_contatto || '',
      nome: rec.nome || matched?.nome_privato || 'Proprietario Privato',
      rubricaNome,
      comune: rec.comune || matched?.comune || 'Agrigento',
      canale: rec.canale || 'CONTATTO_DIRETTO',
      data_invio: rec.data_invio || '',
      timestamp_ms: Number(rec.timestamp_ms || 0),
      giorni_rimanenti: Number(rec.giorni_rimanenti || 0),
      scaduto_15gg: Boolean(rec.scaduto_15gg),
      titolo: rec.titolo || matched?.titolo || '',
      prezzo: rec.prezzo || matched?.prezzo || '',
      link_portale: rec.url || matched?.url || matched?.link_portale || ''
    });
  }
  list.sort((a, b) => b.timestamp_ms - a.timestamp_ms);
  return list;
}

function collectTrovaContattiRecords(mem) {
  const linkMap = caricaRegistroLinkNumeri();
  const allAds = Array.isArray(state.cacciatoriList) ? state.cacciatoriList : [];
  const seen = new Set();
  const list = [];

  const buildCronologia = (id, urlKey, telKey, email) => {
    const events = [];
    const seenEv = new Set();
    const pushEv = (data, canale, nota, ts) => {
      const k = `${data}|${canale}`;
      if (!data && !canale) return;
      if (seenEv.has(k)) return;
      seenEv.add(k);
      events.push({ data: data || 'Data n/d', canale: canale || 'EVENTO', nota: nota || '', ts: Number(ts || 0) });
    };
    Object.values(linkMap).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      const rTel = normalizzaTelefonoChiave(r.telefono || r.tel_key || '');
      const rUrl = normalizzaUrlChiave(r.url || r.url_key || '');
      if ((id && r.id === id) || (urlKey && rUrl === urlKey) || (telKey.length >= 8 && rTel === telKey)) {
        pushEv(r.data_salvataggio, r.canale || 'SALVA_COLLEGA_WA', 'Salvato in Registro Link ↔ Numero', r.timestamp_ms);
      }
    });
    Object.values(mem || {}).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      const rTel = normalizzaTelefonoChiave(r.telefono || '');
      const rUrl = normalizzaUrlChiave(r.url || r.url_key || '');
      const rEm = String(r.email_contatto || '').toLowerCase().trim();
      if ((id && r.id === id) || (urlKey && rUrl === urlKey) || (telKey.length >= 8 && rTel === telKey) || (email && rEm === email)) {
        const notaSt = r.scaduto_15gg ? 'Scaduti 15 gg — pronto al richiamo' : (r.giorni_rimanenti ? `Bloccato ancora ${r.giorni_rimanenti} gg` : 'In memoria contatti');
        pushEv(r.data_invio, r.canale || 'CONTATTO', notaSt, r.timestamp_ms);
      }
    });
    events.sort((a, b) => b.ts - a.ts);
    return events;
  };

  const pushEntry = (raw, fallbackCanale) => {
    if (!raw || typeof raw !== 'object') return;
    const tel = String(raw.telefono || '').trim();
    const telKey = normalizzaTelefonoChiave(tel);
    const email = String(raw.email_contatto || '').toLowerCase().trim();
    const id = String(raw.id || '').trim();
    const rawUrl = String(raw.url || raw.link_annuncio || '').trim();
    const urlKey = normalizzaUrlChiave(rawUrl);
    if (telKey.length < 8 && !email && !rawUrl) return;

    const matched = allAds.find((x) =>
      (id && x.id === id)
      || (urlKey && normalizzaUrlChiave(x.url || '') === urlKey)
      || (telKey.length >= 8 && normalizzaTelefonoChiave(x.telefono || '') === telKey)
      || (email && String(x.email_contatto || '').toLowerCase().trim() === email)
    ) || null;

    const finalUrl = rawUrl || matched?.url || '';
    const finalUrlKey = normalizzaUrlChiave(finalUrl);
    const finalTel = tel || matched?.telefono || '';
    const finalTelKey = normalizzaTelefonoChiave(finalTel);
    const dedupKey = `${finalUrlKey || id}|${finalTelKey || email}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const rubricaNome = getNomeRubricaTelefono(finalTel);
    const cronologia = buildCronologia(id || matched?.id || '', finalUrlKey, finalTelKey, email || String(matched?.email_contatto || '').toLowerCase().trim());
    const statoMem = matched ? getStatoMemoriaItem(matched, mem) : (raw.timestamp_ms && !raw.scaduto_15gg && raw.__fromMem ? raw : null);
    const statoScad = matched ? getStatoScaduto15gg(matched, mem) : (raw.scaduto_15gg && raw.__fromMem ? raw : null);

    list.push({
      id: id || matched?.id || `TEL_${finalTelKey || Date.now()}`,
      url: finalUrl,
      url_key: finalUrlKey,
      telefono: finalTel,
      tel_key: finalTelKey,
      email_contatto: email || matched?.email_contatto || '',
      nome: raw.nome || matched?.nome_privato || 'Proprietario Privato',
      nome_privato: raw.nome || matched?.nome_privato || 'Proprietario Privato',
      rubricaNome,
      comune: raw.comune || matched?.comune || '',
      via_zona: raw.via_zona || matched?.via_zona || '',
      tipologia: raw.tipologia || matched?.tipologia || '',
      superficie: raw.superficie || matched?.superficie || '',
      titolo: raw.titolo || matched?.titolo || '',
      prezzo: raw.prezzo || matched?.prezzo || '',
      prezzo_iniziale: matched?.prezzo_iniziale || '',
      ha_ribasso: Boolean(matched?.ha_ribasso || (matched?.ribasso_importo < 0)),
      ribasso_importo: Number(matched?.ribasso_importo || 0),
      ribasso_percentuale: Number(matched?.ribasso_percentuale || 0),
      fonte: raw.fonte || matched?.fonte || '',
      foto_url: matched?.foto_url || '',
      descrizione: raw.descrizione || matched?.descrizione || '',
      canale: raw.canale || fallbackCanale || 'SALVA_COLLEGA_WA',
      data_salvataggio: cronologia[0]?.data || raw.data_salvataggio || raw.data_invio || '',
      timestamp_ms: Math.max(Number(raw.timestamp_ms || 0), Number(cronologia[0]?.ts || 0)),
      cronologia,
      statoMem,
      statoScad,
      inLinkMap: Boolean(raw.__fromLinkMap),
      saved: true
    });
  };

  Object.values(linkMap).forEach((rec) => {
    if (rec && typeof rec === 'object') pushEntry({ ...rec, __fromLinkMap: true }, 'SALVA_COLLEGA_WA');
  });
  Object.values(mem || {}).forEach((rec) => {
    if (rec && typeof rec === 'object') pushEntry({ ...rec, __fromMem: true }, rec.canale || 'WHATSAPP');
  });

  list.sort((a, b) => b.timestamp_ms - a.timestamp_ms);
  return list;
}

function collectAltriAnnunciSearch(query, savedRecords) {
  const rawQ = String(query || '').trim();
  if (rawQ.length < 2) return [];
  const allAds = Array.isArray(state.cacciatoriList) ? state.cacciatoriList : [];
  const savedKeys = new Set();
  savedRecords.forEach((r) => {
    if (r.id) savedKeys.add(r.id);
    if (r.url_key) savedKeys.add(r.url_key);
  });
  const candidates = allAds
    .filter((x) => !savedKeys.has(x.id) && !(x.url && savedKeys.has(normalizzaUrlChiave(x.url))))
    .map((x) => ({
      id: x.id,
      url: x.url || '',
      url_key: normalizzaUrlChiave(x.url || ''),
      telefono: x.telefono || '',
      tel_key: normalizzaTelefonoChiave(x.telefono || ''),
      email_contatto: x.email_contatto || '',
      nome: x.nome_privato || 'Proprietario Privato',
      nome_privato: x.nome_privato || 'Proprietario Privato',
      rubricaNome: getNomeRubricaTelefono(x.telefono || ''),
      comune: x.comune || '',
      via_zona: x.via_zona || '',
      tipologia: x.tipologia || '',
      superficie: x.superficie || '',
      titolo: x.titolo || '',
      prezzo: x.prezzo || '',
      prezzo_iniziale: x.prezzo_iniziale || '',
      ha_ribasso: Boolean(x.ha_ribasso || x.ribasso_importo < 0),
      ribasso_importo: Number(x.ribasso_importo || 0),
      ribasso_percentuale: Number(x.ribasso_percentuale || 0),
      fonte: x.fonte || '',
      foto_url: x.foto_url || '',
      descrizione: x.descrizione || '',
      canale: 'NON_CONTATTATO',
      data_salvataggio: x.timestamp || '',
      timestamp_ms: 0,
      cronologia: [],
      statoMem: null,
      statoScad: null,
      saved: false
    }));
  return cercaLinkNumeri(candidates, rawQ).slice(0, 30);
}

function openSchedaContattoModal(rec) {
  if (!rec) return;
  document.getElementById('tcDetailOverlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'tcDetailOverlay';
  overlay.className = 'tc-detail-overlay';

  let telWa = String(rec.tel_key || normalizzaTelefonoChiave(rec.telefono || ''));
  if (telWa.startsWith('0')) telWa = '39' + telWa;
  else if (telWa && !telWa.startsWith('39')) telWa = '39' + telWa;

  const waMsg = compilaMessaggioPresentazione({
    ...rec,
    nome_privato: rec.nome_privato || rec.nome || 'Proprietario Privato'
  });

  const statoHtml = rec.statoMem
    ? `<span class="badge-canale-mem is-manual">⏳ Contattato • nascosto ${rec.statoMem.giorni_rimanenti || 1} gg</span>`
    : (rec.statoScad
      ? `<span class="badge-canale-mem is-wa">🔄 Scaduti i 15 gg — Pronto al richiamo</span>`
      : (rec.saved ? `<span class="badge-canale-mem">💾 Salvato nel registro</span>` : `<span class="badge-canale-mem">ℹ️ Non ancora contattato</span>`));

  const cronHtml = (Array.isArray(rec.cronologia) && rec.cronologia.length)
    ? rec.cronologia.map((ev) => `
      <div class="tc-timeline-item">
        <strong>${escapeHtml(ev.data)}</strong> — <span style="font-weight:700; color:#b45309;">${escapeHtml(ev.canale)}</span>
        ${ev.nota ? `<div style="font-size:11px; color:#475569;">${escapeHtml(ev.nota)}</div>` : ''}
      </div>
    `).join('')
    : '<div style="font-size:12px; color:#64748b;">Nessun contatto registrato finora.</div>';

  overlay.innerHTML = `
    <div class="tc-detail-sheet" role="dialog" aria-modal="true">
      <div class="tc-detail-head">
        <div style="min-width:0;">
          <div style="font-size:11px; font-weight:800; opacity:.9; text-transform:uppercase;">Scheda Contatto Completa</div>
          <h3 style="margin:2px 0 0; font-size:17px; line-height:1.2;">👤 ${escapeHtml(rec.rubricaNome || rec.nome || 'Proprietario Privato')}</h3>
          ${rec.rubricaNome && rec.rubricaNome !== rec.nome ? `<div style="font-size:11.5px; opacity:.9;">Nome annuncio: ${escapeHtml(rec.nome)}</div>` : ''}
        </div>
        <button type="button" id="btnCloseTcDetail" class="btn btn-sm" style="width:auto; background:rgba(255,255,255,.22); border-color:rgba(255,255,255,.5); color:#fff;">✕</button>
      </div>
      <div class="tc-detail-body">
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          ${statoHtml}
          ${rec.fonte ? `<span class="badge-canale-mem">🌐 ${escapeHtml(rec.fonte)}</span>` : ''}
          ${rec.id ? `<span class="badge-canale-mem" style="background:#f1f5f9; color:#334155; border-color:#cbd5e1;">ID: ${escapeHtml(rec.id)}</span>` : ''}
        </div>

        ${rec.foto_url ? `<img src="${escapeHtml(rec.foto_url)}" alt="${escapeHtml(rec.titolo)}" style="width:100%; max-height:180px; object-fit:cover; border-radius:12px; border:1px solid #e2e8f0;" onerror="this.style.display='none'">` : ''}

        <div class="tc-detail-box">
          <div style="font-weight:800; margin-bottom:5px; color:#92400e;">📞 Recapiti &amp; Link Annuncio</div>
          <div>Telefono: ${rec.telefono ? `<strong style="color:#047857;">${escapeHtml(rec.telefono)}</strong>` : '<span style="color:#64748b;">Non presente</span>'}</div>
          ${rec.email_contatto ? `<div>Email: <strong>${escapeHtml(rec.email_contatto)}</strong></div>` : ''}
          ${rec.url ? `<div style="margin-top:4px;"><a href="${escapeHtml(rec.url)}" target="_blank" rel="noopener noreferrer" class="trova-link-pill">🔗 ${escapeHtml(rec.url)}</a></div>` : ''}
        </div>

        <div class="tc-detail-box">
          <div style="font-weight:800; margin-bottom:5px; color:#92400e;">🕒 Quando l'ho contattato (Cronologia)</div>
          ${cronHtml}
        </div>

        <div class="tc-detail-box">
          <div style="font-weight:800; margin-bottom:5px; color:#92400e;">🏠 Informazioni Complete Immobile</div>
          ${rec.titolo ? `<div><strong>${escapeHtml(rec.titolo)}</strong></div>` : ''}
          ${(rec.comune || rec.via_zona) ? `<div>📍 Zona: ${escapeHtml([rec.comune, rec.via_zona].filter(Boolean).join(' — '))}</div>` : ''}
          ${rec.tipologia ? `<div>🏷️ Tipologia: ${escapeHtml(rec.tipologia)}</div>` : ''}
          ${rec.superficie ? `<div>📐 Superficie: ${escapeHtml(normalizzaMetriQuadriStr(rec.superficie))}</div>` : ''}
          ${rec.prezzo ? `<div>💶 Prezzo: <strong>${escapeHtml(rec.prezzo)}</strong>${rec.ha_ribasso ? ` <span style="color:#dc2626;">(Ribasso ${rec.ribasso_importo} € / ${rec.ribasso_percentuale}%)</span>` : ''}</div>` : ''}
          ${rec.descrizione ? `<div style="margin-top:6px; padding-top:6px; border-top:1px dashed #cbd5e1; white-space:pre-line; font-size:12px;">${escapeHtml(pulisciDescrizioneAnnuncioInApp(rec.descrizione))}</div>` : ''}
        </div>

        <div class="tc-detail-box">
          <div style="font-weight:800; margin-bottom:5px; color:#047857;">💬 Anteprima Messaggio WhatsApp (con Riassunto Immobile)</div>
          <div class="tc-detail-msg">${escapeHtml(waMsg)}</div>
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${rec.telefono ? `<a href="tel:${escapeHtml(rec.tel_key || rec.telefono)}" class="btn btn-outline btn-sm" style="width:auto; text-decoration:none;">📞 Chiama</a>` : ''}
          ${rec.telefono ? `<button type="button" id="btnTcModalSaveRubrica" class="btn btn-gold btn-sm" style="width:auto;">📇 Salva in Rubrica</button>` : ''}
          <button type="button" id="btnTcModalSendWa" class="btn btn-emerald btn-sm" style="width:auto;">💬 Invia WA (nuovo msg)</button>
          ${rec.email_contatto ? `<button type="button" id="btnTcModalSendEmail" class="btn btn-cyan btn-sm" style="width:auto;">✉️ Email</button>` : ''}
          <button type="button" id="btnTcModalCopyCard" class="btn btn-gold btn-sm" style="width:auto;">📋 Copia Scheda</button>
          ${rec.statoMem ? `<button type="button" id="btnTcModalUnlock" class="btn btn-outline btn-sm" style="width:auto;">🔓 Sblocca 15gg</button>` : ''}
          ${rec.saved ? `<button type="button" id="btnTcModalDelete" class="btn btn-outline btn-sm" style="width:auto; color:#b91c1c; border-color:#fca5a5;">🗑️ Elimina</button>` : ''}
        </div>
        <div class="muted" style="text-align:center; font-size:10.5px;">— <strong>Immobiliare Giancani</strong></div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) close(); };
  overlay.querySelector('#btnCloseTcDetail').onclick = close;
  overlay.querySelector('#btnTcModalCopyCard').onclick = () => {
    navigator.clipboard?.writeText(formattaRiepilogoContatto(rec)).catch(() => {});
    showToast('📋 Scheda completa copiata! — Immobiliare Giancani');
  };
  if (overlay.querySelector('#btnTcModalSaveRubrica')) {
    overlay.querySelector('#btnTcModalSaveRubrica').onclick = () => {
      if (salvaContattoInRubricaAndroid(rec, { silent: false })) {
        showToast('📇 Salvataggio in Rubrica Google avviato (con foto e note)...');
      } else {
        esportaVcardContatti([rec]);
      }
    };
  }
  overlay.querySelector('#btnTcModalSendWa').onclick = () => {
    avviaWhatsAppVenditore({ ...rec, nome_privato: rec.nome_privato || rec.nome || 'Proprietario Privato' });
    close();
  };
  if (overlay.querySelector('#btnTcModalSendEmail')) {
    overlay.querySelector('#btnTcModalSendEmail').onclick = () => {
      avviaEmailVenditore({ ...rec, nome_privato: rec.nome_privato || rec.nome || 'Proprietario Privato' }, true);
      close();
    };
  }
  if (overlay.querySelector('#btnTcModalUnlock')) {
    overlay.querySelector('#btnTcModalUnlock').onclick = () => {
      sbloccaContattoMemoria(rec.id, rec.telefono, rec.email_contatto, state.cacciatoriMemCloud);
      showToast('🔓 Contatto sbloccato!');
      close();
      renderVenditoriAll();
    };
  }
  if (overlay.querySelector('#btnTcModalDelete')) {
    overlay.querySelector('#btnTcModalDelete').onclick = () => {
      if (!confirm(`Eliminare il collegamento ${rec.telefono || rec.nome}?`)) return;
      rimuoviRecordLinkNumero(rec.id);
      if (rec.url_key) rimuoviRecordLinkNumero(rec.url_key);
      showToast('🗑️ Collegamento rimosso dal registro e dal Cloud!');
      close();
      renderVenditoriAll();
    };
  }
}

function esportaVcardContatti(records) {
  const vcf = costruisciVcardContatti(records);
  if (!vcf) { showToast('⚠️ Nessun contatto con numero valido da esportare.'); return; }
  const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rubrica_immobiliare_giancani_${new Date().toISOString().slice(0, 10)}.vcf`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
  showToast(`📇 Esportati ${records.length} contatti in formato Rubrica (.vcf)! — Immobiliare Giancani`);
}

function esportaTrovaContattiCsv(records) {
  const csvContent = costruisciCsvLinkNumeri(records);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `trova_contatti_link_numeri_giancani_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
  showToast(`📥 Esportati ${records.length} collegamenti Link ↔ Numero in CSV! — Immobiliare Giancani`);
}

function renderTrovaContattiRows(records, isOther = false) {
  if (!records.length) {
    if (isOther) return '';
    return '<div class="card muted" style="text-align:center; padding:18px; color:#475569;">Nessun contatto salvato trovato per questa ricerca.<br>Cerca per <strong>numero</strong>, <strong>link annuncio</strong>, <strong>nome</strong> o <strong>cognome</strong>. — Immobiliare Giancani</div>';
  }
  return records.slice(0, 180).map((r, idx) => {
    const isManual = String(r.canale || '').toUpperCase().includes('SALVA_COLLEGA') || String(r.canale || '').toUpperCase().includes('MANUAL');
    const isWa = String(r.canale || '').toUpperCase() === 'WHATSAPP';
    const badgeCls = isWa ? 'is-wa' : (isManual ? 'is-manual' : '');
    const badgeLbl = isOther ? 'NON SALVATO' : (isWa ? 'WA INVIATO' : (isManual ? 'SALVA & COLLEGA WA' : r.canale));
    let telWa = String(r.tel_key || normalizzaTelefonoChiave(r.telefono || ''));
    if (telWa.startsWith('0')) telWa = '39' + telWa;
    else if (telWa && !telWa.startsWith('39')) telWa = '39' + telWa;
    const prefix = isOther ? 'tco' : 'tc';

    return `
      <div class="contattato-row-card" style="margin-bottom:8px;${isOther ? ' border-style:dashed; background:#f8fafc;' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <div style="min-width:0;">
            <strong style="font-size:14.5px; color:#0f172a;">👤 ${escapeHtml(r.rubricaNome || r.nome || 'Proprietario Privato')}</strong>
            ${r.rubricaNome && r.rubricaNome !== r.nome ? `<span class="badge-rubrica" style="margin-left:4px;">📒 Rubrica</span>` : ''}
            <span class="badge-canale-mem ${badgeCls}" style="margin-left:4px;">${escapeHtml(badgeLbl)}</span>
          </div>
          <span class="muted" style="font-size:11px;">🕒 ${escapeHtml(r.data_salvataggio || 'n/d')}</span>
        </div>
        <div style="font-size:12.5px; color:#047857; font-weight:800;">
          ${r.telefono ? `📞 ${escapeHtml(r.telefono)}` : '<span style="color:#64748b; font-weight:600;">📵 Senza numero</span>'}
          ${r.email_contatto ? ` • <span style="color:#0369a1; font-weight:600;">✉️ ${escapeHtml(r.email_contatto)}</span>` : ''}
        </div>
        <div style="font-size:12px; color:#0f172a; font-weight:700;">
          ${escapeHtml(r.titolo || 'Immobile')}
          ${r.prezzo ? `<span style="color:#b45309;"> • ${escapeHtml(r.prezzo)}</span>` : ''}
        </div>
        <div style="font-size:11.5px; color:#475569;">
          ${r.comune ? `📍 <strong>${escapeHtml(r.comune)}</strong>` : ''}
          ${r.superficie ? ` • 📐 ${escapeHtml(normalizzaMetriQuadriStr(r.superficie))}` : ''}
          ${r.fonte ? ` • 🌐 ${escapeHtml(r.fonte)}` : ''}
        </div>
        ${r.url ? `<a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer" class="trova-link-pill" title="${escapeHtml(r.url)}">🔗 ${escapeHtml(r.url)}</a>` : ''}
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
          <button type="button" class="btn btn-gold btn-sm" style="width:auto;" data-${prefix}-open="${idx}">📋 Scheda Completa</button>
          ${r.telefono ? `<a href="tel:${escapeHtml(r.tel_key || r.telefono)}" class="btn btn-outline btn-sm" style="width:auto; text-decoration:none;">📞 Chiama</a>` : ''}
          ${telWa ? `<a href="https://api.whatsapp.com/send?phone=${encodeURIComponent(telWa)}" target="_blank" rel="noopener noreferrer" class="btn btn-emerald btn-sm" style="width:auto; text-decoration:none;">💬 WA</a>` : ''}
          ${!isOther ? `<button type="button" class="btn btn-outline btn-sm" style="width:auto; color:#b91c1c; border-color:#fca5a5;" data-tc-del="${idx}">🗑️</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderTrovaContattiSection(deckWrap, allRecords) {
  const currentQuery = state.vndTrovaQuery || '';
  const filtered = cercaLinkNumeri(allRecords, currentQuery);
  const others = collectAltriAnnunciSearch(currentQuery, allRecords);

  deckWrap.innerHTML = `
    <div class="card" style="padding:14px; border:1.5px solid #f59e0b; background:#fffbeb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div style="font-weight:900; font-size:14.5px; color:#92400e;">🔍 Trova Contatti — Scheda &amp; Registro Cloud</div>
        <span class="badge-canale-mem is-manual">${allRecords.length} salvati</span>
      </div>
      <div style="font-size:11.5px; color:#475569; margin-top:4px; line-height:1.4;">
        Cerca per <strong>numero</strong>, <strong>link annuncio</strong> (anche con <code>?utm=…</code>), <strong>nome o cognome</strong> dell'inserzionista per aprire la <strong>scheda completa</strong> con data del contatto e tutti i dettagli. Ogni salvataggio si <strong>auto-invia al Cloud</strong> (Google Sheet).
      </div>
      <div class="trova-search-bar">
        <input id="inpTrovaContattiSearch" type="search" value="${escapeHtml(currentQuery)}" placeholder="Numero, link annuncio, nome o cognome…" autocomplete="off">
        <button type="button" id="btnTrovaContattiClear" class="btn btn-outline btn-sm" style="width:auto;${currentQuery ? '' : 'display:none;'}">✕</button>
      </div>
      <div class="row-actions" style="margin-top:8px;">
        <button type="button" class="btn btn-emerald btn-sm" id="btnExportTrovaCsv" ${allRecords.length ? '' : 'disabled'}>📥 CSV (${filtered.length})</button>
        <button type="button" class="btn btn-outline btn-sm" id="btnExportTrovaVcf" ${allRecords.length ? '' : 'disabled'}>📇 Rubrica (.vcf)</button>
        <button type="button" class="btn btn-cyan btn-sm" id="btnSyncTrovaCloud">☁️ Sync Cloud</button>
        <button type="button" class="btn btn-gold btn-sm" id="btnToggleAddManualLink">➕ Collega Link</button>
      </div>
      <label style="display:flex; align-items:center; gap:8px; margin-top:8px; font-size:11.5px; font-weight:700; color:#78350f; cursor:pointer;">
        <input type="checkbox" id="chkAutoRubrica" ${isAutoRubricaAttiva() ? 'checked' : ''} style="width:auto; margin:0;">
        📇 Salva automaticamente in Rubrica Google (nome, dettagli, link e foto)
      </label>
      <div id="boxAddManualLink" style="display:none; margin-top:10px; padding:10px; background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px;">
        <div style="font-size:12px; font-weight:800; color:#0f172a; margin-bottom:6px;">Collega manualmente un annuncio al numero (auto-sync Cloud)</div>
        <input id="inpManualLinkUrl" type="url" placeholder="Link annuncio (es. https://www.subito.it/...)" style="margin-bottom:6px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <input id="inpManualLinkTel" type="tel" placeholder="Telefono (es. 320 123 4567)" style="flex:1; min-width:140px; margin:0;">
          <input id="inpManualLinkNome" type="text" placeholder="Nome/Cognome" style="flex:1; min-width:130px; margin:0;">
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
          <input id="inpManualLinkComune" type="text" placeholder="Comune (es. Favara)" style="flex:1; min-width:120px; margin:0;">
          <input id="inpManualLinkTitolo" type="text" placeholder="Titolo / Note brevi" style="flex:1; min-width:130px; margin:0;">
        </div>
        <button type="button" id="btnSaveManualLink" class="btn btn-emerald btn-sm" style="margin-top:8px; width:100%;">💾 Salva &amp; Invia al Cloud — Immobiliare Giancani</button>
      </div>
    </div>
    <div id="trovaResultsWrap" style="margin-top:10px;">
      ${renderTrovaContattiRows(filtered, false)}
      ${others.length ? `<div style="margin:12px 0 6px; font-size:12px; font-weight:800; color:#475569;">🔎 Altri annunci trovati nel database (non ancora salvati: ${others.length})</div>${renderTrovaContattiRows(others, true)}` : ''}
    </div>
    <div class="muted" style="text-align:center; font-size:11px; margin-top:10px;">Auto-sync Cloud su <code>NUMERI_LINK_MAP</code> + copia locale <code>GIANCANI_NUMERI_LINK_MAP</code> — <strong>Immobiliare Giancani</strong></div>
  `;

  const bindRowButtons = (shownList, otherList) => {
    const resWrap = $('#trovaResultsWrap');
    if (!resWrap) return;
    resWrap.querySelectorAll('[data-tc-open]').forEach((b) => {
      b.onclick = () => {
        const r = shownList[Number(b.dataset.tcOpen)];
        if (r) openSchedaContattoModal(r);
      };
    });
    resWrap.querySelectorAll('[data-tco-open]').forEach((b) => {
      b.onclick = () => {
        const r = otherList[Number(b.dataset.tcoOpen)];
        if (r) openSchedaContattoModal(r);
      };
    });
    resWrap.querySelectorAll('[data-tc-del]').forEach((b) => {
      b.onclick = () => {
        const r = shownList[Number(b.dataset.tcDel)];
        if (!r) return;
        if (!confirm(`Eliminare il collegamento ${r.telefono || r.nome}${r.url ? ` ↔ ${r.url}` : ''} dal registro e dal Cloud?`)) return;
        rimuoviRecordLinkNumero(r.id);
        if (r.url_key) rimuoviRecordLinkNumero(r.url_key);
        showToast('🗑️ Collegamento rimosso dal registro Trova Contatti!');
        renderVenditoriAll();
      };
    });
  };
  bindRowButtons(filtered, others);

  const searchInp = $('#inpTrovaContattiSearch');
  const clearBtn = $('#btnTrovaContattiClear');
  const updateSearch = (val) => {
    state.vndTrovaQuery = val;
    if (clearBtn) clearBtn.style.display = val ? 'inline-flex' : 'none';
    const nextFiltered = cercaLinkNumeri(allRecords, val);
    const nextOthers = collectAltriAnnunciSearch(val, allRecords);
    const resWrap = $('#trovaResultsWrap');
    if (resWrap) {
      resWrap.innerHTML = renderTrovaContattiRows(nextFiltered, false)
        + (nextOthers.length ? `<div style="margin:12px 0 6px; font-size:12px; font-weight:800; color:#475569;">🔎 Altri annunci trovati nel database (non ancora salvati: ${nextOthers.length})</div>${renderTrovaContattiRows(nextOthers, true)}` : '');
      bindRowButtons(nextFiltered, nextOthers);
    }
    const expBtn = $('#btnExportTrovaCsv');
    if (expBtn) {
      expBtn.textContent = `📥 CSV (${nextFiltered.length})`;
      expBtn.onclick = () => esportaTrovaContattiCsv(nextFiltered);
    }
  };
  if (searchInp) searchInp.oninput = (e) => updateSearch(e.target.value);
  if (clearBtn) clearBtn.onclick = () => { if (searchInp) searchInp.value = ''; updateSearch(''); searchInp?.focus(); };
  if ($('#btnExportTrovaCsv')) $('#btnExportTrovaCsv').onclick = () => esportaTrovaContattiCsv(filtered);
  if ($('#btnExportTrovaVcf')) $('#btnExportTrovaVcf').onclick = () => esportaVcardContatti(filtered);
  if ($('#chkAutoRubrica')) {
    $('#chkAutoRubrica').onchange = (e) => {
      setAutoRubricaAttiva(Boolean(e.target.checked));
      showToast(e.target.checked
        ? '📇 Salvataggio automatico in Rubrica Google ATTIVO!'
        : 'ℹ️ Salvataggio automatico in Rubrica disattivato (puoi usare il pulsante manuale).');
    };
  }
  if ($('#btnSyncTrovaCloud')) {
    $('#btnSyncTrovaCloud').onclick = async () => {
      try {
        showToast('☁️ Sincronizzazione contatti e link dal Cloud...');
        const synced = await sincronizzaLinkNumeriCloud();
        if (synced?.memoria) state.cacciatoriMemCloud = synced.memoria;
        showToast('✅ Registro Cloud aggiornato! — Immobiliare Giancani');
        renderVenditoriAll();
      } catch (e) {
        showToast('⚠️ Sync Cloud: ' + e.message);
      }
    };
  }
  if ($('#btnToggleAddManualLink')) {
    $('#btnToggleAddManualLink').onclick = () => {
      const box = $('#boxAddManualLink');
      if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
    };
  }
  if ($('#btnSaveManualLink')) {
    $('#btnSaveManualLink').onclick = () => {
      const url = ($('#inpManualLinkUrl')?.value || '').trim();
      const tel = ($('#inpManualLinkTel')?.value || '').trim();
      const nome = ($('#inpManualLinkNome')?.value || '').trim();
      const comune = ($('#inpManualLinkComune')?.value || '').trim();
      const titolo = ($('#inpManualLinkTitolo')?.value || '').trim();
      const saved = salvaRecordLinkNumero({ url, nome_privato: nome, comune, titolo }, tel, 'MANUALE');
      if (!saved) {
        showToast('⚠️ Inserisci un numero valido di almeno 8 cifre!');
        return;
      }
      showToast('✅ Salvato e inviato al Cloud in Trova Contatti! — Immobiliare Giancani');
      renderVenditoriAll();
    };
  }
}

function esportaContattatiCsv(records) {
  const escCsv = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const headers = ['Data_Invio', 'Canale', 'Stato_15gg', 'Nome', 'Rubrica_Telefono', 'Telefono', 'Email', 'Comune', 'Titolo_Annuncio', 'Prezzo', 'ID'];
  const rows = [headers.join(';')];
  for (const r of records) {
    const stato = r.scaduto_15gg ? 'Scaduto 15gg (Pronto al richiamo)' : `Nascosto ancora ${r.giorni_rimanenti || 1} gg`;
    rows.push([
      escCsv(r.data_invio),
      escCsv(r.canale),
      escCsv(stato),
      escCsv(r.nome),
      escCsv(r.rubricaNome),
      escCsv(r.telefono),
      escCsv(r.email_contatto),
      escCsv(r.comune),
      escCsv(r.titolo),
      escCsv(r.prezzo),
      escCsv(r.id)
    ].join(';'));
  }
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `contattati_immobiliare_giancani_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
  showToast(`📥 Esportati ${records.length} contatti in CSV (Excel)!`);
}

function renderContattatiSection(deckWrap, records) {
  const attivi = records.filter((r) => !r.scaduto_15gg).length;
  const scaduti = records.length - attivi;
  const rowsHtml = records.length
    ? records.slice(0, 150).map((r, idx) => `
      <div class="contattato-row-card" style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <div>
            <strong style="font-size:14px; color:#0f172a;">👤 ${escapeHtml(r.rubricaNome || r.nome)}</strong>
            ${r.rubricaNome && r.rubricaNome !== r.nome ? `<span class="badge-rubrica" style="margin-left:4px;">📱 Rubrica</span>` : ''}
            <span class="badge-canale-mem ${String(r.canale || '').toUpperCase() === 'WHATSAPP' ? 'is-wa' : ''}" style="margin-left:4px;">${escapeHtml(r.canale)}</span>
          </div>
          <span class="muted" style="font-size:11px;">🕒 ${escapeHtml(r.data_invio || 'Data n/d')}</span>
        </div>
        <div style="font-size:12px; color:#334155; margin-top:4px;">
          📍 <strong>${escapeHtml(r.comune)}</strong>
          ${r.telefono ? ` • 📞 <span style="color:#047857; font-weight:800;">${escapeHtml(r.telefono)}</span>` : ''}
          ${r.email_contatto ? ` • ✉️ <span style="color:#0369a1; font-weight:700;">${escapeHtml(r.email_contatto)}</span>` : ''}
        </div>
        ${r.titolo ? `<div class="muted" style="font-size:11.5px; margin-top:3px;">🏠 ${escapeHtml(r.titolo)} ${r.prezzo ? `(${escapeHtml(r.prezzo)})` : ''}</div>` : ''}
        ${r.link_portale ? `<a href="${escapeHtml(r.link_portale)}" target="_blank" rel="noopener noreferrer" class="trova-link-pill" style="margin-top:3px;">🔗 ${escapeHtml(r.link_portale)}</a>` : ''}
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:8px;">
          <span style="font-size:11px; font-weight:700; color:${r.scaduto_15gg ? '#047857' : '#b45309'};">
            ${r.scaduto_15gg ? '🔄 Scaduti i 15 gg — Pronto al richiamo' : `⏳ Nascosto ancora ${r.giorni_rimanenti || 1} gg`}
          </span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${r.link_portale ? `<a href="${escapeHtml(r.link_portale)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="text-decoration:none;">🔗 Annuncio</a>` : ''}
            <button type="button" class="btn btn-outline btn-sm" data-unlock-contattato="${idx}">↺ Rimetti in Coda Ora</button>
          </div>
        </div>
      </div>
    `).join('')
    : '<div class="card muted" style="text-align:center; padding:18px;">Nessun annuncio contattato o visto registrato al momento. — Immobiliare Giancani</div>';

  deckWrap.innerHTML = `
    <div class="card" style="padding:14px; border-color:rgba(16,185,129,0.5);">
      <div style="font-weight:800; font-size:14px; color:#047857; margin-bottom:6px;">🗄️ Dove vanno i dati degli annunci contattati?</div>
      <div class="muted" style="font-size:12px; line-height:1.45; color:#334155;">
        1. <strong>Registro Link ↔ Numero (Trova Contatti)</strong>: salvato permanentemente in <code>localStorage['GIANCANI_NUMERI_LINK_MAP']</code> (include sia <em>Salva &amp; Collega WhatsApp</em> sia <em>Salva &amp; Invia Subito</em>).<br>
        2. <strong>Sul Telefono (Memoria 15gg)</strong>: salvati in <code>localStorage['GIANCANI_MEMORIA_30GG']</code> (insieme ai numeri manuali in <code>GIANCANI_NUMERI_AGGIUNTI_MANUALI</code>).<br>
        3. <strong>Sul Cloud Google Apps Script</strong>: inviati all'archivio <em>Cacciatori Immobiliari</em> (<code>MEMORIA_INVII_30GG</code>) su <em>Salva &amp; Invia Subito</em> / Email / Visto.<br>
        4. <strong>Ciclo 15 Giorni</strong>: restano nascosti dalla coda per <strong>15 giorni</strong> (${attivi} attivi, ${scaduti} scaduti pronti), poi riaffiorano automaticamente per il richiamo.
      </div>
      <div class="row-actions" style="margin-top:10px;">
        <button type="button" class="btn btn-emerald btn-sm" id="btnExportContattatiCsv" ${records.length ? '' : 'disabled'}>📥 Esporta CSV (${records.length})</button>
        <button type="button" class="btn btn-gold btn-sm" id="btnJumpTrovaContatti">🔍 Apri Trova Contatti</button>
        <button type="button" class="btn btn-cyan btn-sm" id="btnSyncContattatiCloud">☁️ Sync Cloud</button>
      </div>
    </div>
    <div style="margin-top:10px;">${rowsHtml}</div>
  `;

  if ($('#btnExportContattatiCsv')) {
    $('#btnExportContattatiCsv').onclick = () => esportaContattatiCsv(records);
  }
  if ($('#btnJumpTrovaContatti')) {
    $('#btnJumpTrovaContatti').onclick = () => {
      state.vndSwipeSection = 'trova_contatti';
      renderVenditoriAll();
    };
  }
  if ($('#btnSyncContattatiCloud')) {
    $('#btnSyncContattatiCloud').onclick = async () => {
      try {
        showToast('☁️ Sincronizzazione memoria Cloud in corso...');
        const synced = await sincronizzaMemoriaCloud();
        state.cacciatoriMemCloud = synced || {};
        showToast('✅ Memoria Cloud aggiornata!');
        renderVenditoriAll();
        aggiornaGlobalKpiStrip();
      } catch (e) {
        showToast('⚠️ Errore sync Cloud: ' + e.message);
      }
    };
  }
  deckWrap.querySelectorAll('[data-unlock-contattato]').forEach((btn) => {
    btn.onclick = () => {
      const r = records[Number(btn.dataset.unlockContattato)];
      if (!r) return;
      sbloccaContattoMemoria(r.id, r.telefono, r.email_contatto, state.cacciatoriMemCloud);
      showToast(`🔓 ${r.rubricaNome || r.nome} rimesso subito in coda!`);
      renderVenditoriAll();
      aggiornaGlobalKpiStrip();
    };
  });
}

function renderSwipeDeckVenditori(privList, agenzieList, senzaList, mem, contattatiRecords = [], immobiliareItList = [], trovaRecords = [], casaItList = [], idealistaItList = []) {
  const deckWrap = $('#vndSwipeDeckContainer');
  const swipeSection = state.vndSwipeSection || 'privati';
  const isSwipeView = (state.vndViewMode || 'swipe') === 'swipe';
  const isContattatiView = swipeSection === 'contattati';
  const isTrovaView = swipeSection === 'trova_contatti';

  $$('[data-ann-top]').forEach((b) => b.classList.toggle('active', b.dataset.annTop === swipeSection));
  if ($('#btnVndToggleViewMode')) {
    $('#btnVndToggleViewMode').textContent = isSwipeView ? '📋 Vista Lista & Filtri' : '🃏 Vista Scheda (1 Mano)';
  }
  if ($('#vndSwipeToolbarAgenzie')) {
    $('#vndSwipeToolbarAgenzie').style.display = (isSwipeView && swipeSection === 'agenzie') ? 'flex' : 'none';
  }
  const subAgBox = $('#vndAgenzieSubmenuBox');
  if (subAgBox) {
    if (swipeSection === 'agenzie') {
      subAgBox.style.display = 'block';
      const allAgRaw = filtraListaVenditori(state.cacciatoriList.filter((x) => x.cat === 'agenzia'));
      const agStats = {};
      allAgRaw.forEach((it) => {
        const name = String(it.nome_agenzia || 'Agenzia N/D').trim();
        if (!agStats[name]) agStats[name] = { name, count: 0, zone: {}, tipi: {} };
        agStats[name].count += 1;
        const z = String(it.comune || '').trim();
        if (z) agStats[name].zone[z] = (agStats[name].zone[z] || 0) + 1;
        const t = String(it.tipologia || '').trim();
        if (t) agStats[name].tipi[t] = (agStats[name].tipi[t] || 0) + 1;
      });
      const selVal = $('#selVndAgenziaNome')?.value || 'TUTTE';
      const sortedAg = Object.values(agStats).sort((a, b) => b.count - a.count);
      const topList = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} (${v})`).join(', ');
      subAgBox.innerHTML = `<div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:12px;padding:8px;">`
        + `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">`
        + `<strong style="font-size:12px;color:#0f172a;">🏢 Sotto-menu Agenzie (${sortedAg.length}) — Zone, N° Immobili &amp; Tipologie</strong>`
        + (selVal !== 'TUTTE' ? `<button type="button" id="btnResetAgSubmenu" class="btn btn-outline btn-sm" style="width:auto;padding:2px 8px;font-size:11px;">✕ Tutte</button>` : '')
        + `</div>`
        + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;max-height:210px;overflow-y:auto;">`
        + sortedAg.map((ag) => {
          const active = selVal === ag.name;
          return `<button type="button" data-ag-pick="${escapeHtml(ag.name)}" style="text-align:left;background:${active ? '#e0e7ff' : '#fff'};border:1.5px solid ${active ? '#1e3a8a' : '#e2e8f0'};border-radius:10px;padding:7px 8px;cursor:pointer;">`
            + `<div style="display:flex;justify-content:space-between;align-items:center;gap:4px;"><strong style="font-size:11.5px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(ag.name)}</strong><span style="background:#1e3a8a;color:#fff;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">${ag.count}</span></div>`
            + `<div style="font-size:10px;color:#334155;margin-top:2px;">📍 ${escapeHtml(topList(ag.zone) || 'Zone varie')}</div>`
            + `<div style="font-size:10px;color:#64748b;margin-top:1px;">🏠 ${escapeHtml(topList(ag.tipi) || 'Varie tipologie')}</div>`
            + `</button>`;
        }).join('')
        + `</div></div>`;
      subAgBox.querySelectorAll('[data-ag-pick]').forEach((b) => {
        b.onclick = () => {
          const pick = b.dataset.agPick;
          if ($('#selVndAgenziaNome')) $('#selVndAgenziaNome').value = pick;
          if ($('#selVndAgenziaNomeSwipe')) $('#selVndAgenziaNomeSwipe').value = pick;
          state.vndSwipeIdx = 0;
          renderVenditoriAll();
        };
      });
      if ($('#btnResetAgSubmenu')) {
        $('#btnResetAgSubmenu').onclick = () => {
          if ($('#selVndAgenziaNome')) $('#selVndAgenziaNome').value = 'TUTTE';
          if ($('#selVndAgenziaNomeSwipe')) $('#selVndAgenziaNomeSwipe').value = 'TUTTE';
          state.vndSwipeIdx = 0;
          renderVenditoriAll();
        };
      }
    } else {
      subAgBox.style.display = 'none';
    }
  }
  if ($('#vndSwipeModeWrap')) $('#vndSwipeModeWrap').style.display = (isContattatiView || isTrovaView || (isSwipeView && swipeSection !== 'xml')) ? 'block' : 'none';
  if ($('#vndClassicModeWrap')) $('#vndClassicModeWrap').style.display = (!isContattatiView && !isTrovaView && !isSwipeView && swipeSection !== 'xml') ? 'block' : 'none';
  if ($('#vndInlineXmlWrap')) $('#vndInlineXmlWrap').style.display = (swipeSection === 'xml') ? 'block' : 'none';

  if (swipeSection === 'xml') {
    if (typeof window.caricaAnnunciPubblicatiXML === 'function') window.caricaAnnunciPubblicatiXML(false);
    return;
  }
  if (isTrovaView && deckWrap) {
    renderTrovaContattiSection(deckWrap, trovaRecords);
    return;
  }
  if (isContattatiView && deckWrap) {
    renderContattatiSection(deckWrap, contattatiRecords);
    return;
  }
  if (!isSwipeView || !deckWrap) return;

  const isAgenzie = swipeSection === 'agenzie';
  const isSenza = swipeSection === 'senza_numero';
  const isImmIt = swipeSection === 'immobiliare_it';
  const isCasaIt = swipeSection === 'casa_it';
  const isIdealistaIt = swipeSection === 'idealista_it';
  const isPortaleCustom = isImmIt || isCasaIt || isIdealistaIt;
  const portaleLabel = isCasaIt ? '🏡 Casa.it' : (isIdealistaIt ? '🟢 Idealista.it' : '🏠 Immobiliare.it');
  const portaleUrl = isCasaIt
    ? 'https://www.casa.it/vendita/residenziale/agrigento-provincia/'
    : (isIdealistaIt ? 'https://www.idealista.it/vendita-case/agrigento-provincia/' : 'https://www.immobiliare.it/vendita-case/agrigento-provincia/?criterio=dataModifica&amp;ordine=desc');
  const list = isImmIt ? (immobiliareItList || []) : (isCasaIt ? (casaItList || []) : (isIdealistaIt ? (idealistaItList || []) : (isAgenzie ? agenzieList : (isSenza ? (senzaList || []) : privList))));
  if (!list.length) {
    deckWrap.innerHTML = isPortaleCustom ? `
      <div class="card" style="text-align:center; padding:24px 16px;">
        <div style="font-size:36px;">${isCasaIt ? '🏡' : (isIdealistaIt ? '🟢' : '🏠')}</div>
        <h3 style="margin:8px 0 4px;">${portaleLabel} — In attesa di nuovi alert</h3>
        <p class="muted" style="margin:0 0 12px;">Il ponte su <strong>grecamitologia@gmail.com</strong> controlla ogni 30 minuti sia <strong>Privati</strong> sia <strong>Agenzie</strong> e li salva automaticamente qui. — Immobiliare Giancani</p>
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          <a href="${portaleUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-gold btn-sm" style="width:auto; text-decoration:none;">🌐 Apri ${portaleLabel} (AG)</a>
          <a href="https://docs.google.com/spreadsheets/d/1YJkAPMHQYIsRSGwy0aZfhXx2hPOL1GaSSdt2gTHyY60/edit" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="width:auto; text-decoration:none;">📊 Foglio ALERT_IMMOBILIARE_IT</a>
        </div>
      </div>` : `
      <div class="card" style="text-align:center; padding:24px 16px;">
        <div style="font-size:36px;">✅</div>
        <h3 style="margin:8px 0 4px;">${isAgenzie ? 'Nessun annuncio Agenzie per questo filtro' : (isSenza ? 'Nessun annuncio senza numero!' : 'Tutti i Privati sono stati visti o contattati!')}</h3>
        <p class="muted" style="margin:0 0 12px;">Riaffioreranno automaticamente tra 15 giorni. Il fumetto rosso è aggiornato in tempo reale. — Immobiliare Giancani</p>
        ${state.vndLastVistoUndoId ? `<button type="button" id="btnSwipeUndoEmpty" class="btn btn-outline btn-sm">↩️ Ripristina ultimo visto</button>` : ''}
      </div>`;
    if ($('#btnSwipeUndoEmpty')) {
      $('#btnSwipeUndoEmpty').onclick = () => {
        rimuoviDaVistiStorage(state.vndLastVistoUndoId, '', '', state.cacciatoriMemCloud);
        state.vndLastVistoUndoId = null;
        renderVenditoriAll();
      };
    }
    return;
  }

  if (state.vndSwipeIdx >= list.length || state.vndSwipeIdx < 0) state.vndSwipeIdx = 0;
  const cur = list[state.vndSwipeIdx];
  const telEffectiveCur = (cur.telefono && normalizzaTelefonoChiave(cur.telefono).length >= 8)
    ? cur.telefono
    : estraiTelefonoDaTesto(`${cur.descrizione || ''} ${cur.titolo || ''}`);
  if (telEffectiveCur && telEffectiveCur !== cur.telefono) cur.telefono = telEffectiveCur;
  const hasWa = Boolean(cur.telefono && normalizzaTelefonoChiave(cur.telefono).length >= 8);
  const hasEm = Boolean(cur.email_contatto && cur.email_contatto.includes('@'));
  const nomeRubrica = hasWa ? getNomeRubricaTelefono(cur.telefono) : '';
  const mqFmt = normalizzaMetriQuadriStr(cur.superficie || '120');
  const titleMain = `${cur.tipologia || 'Immobile'} ${mqFmt}${cur.comune ? ` - ${cur.comune}` : ''}`;
  const swipeDescClean = pulisciDescrizioneAnnuncioInApp(cur.descrizione || '');
  const swipeEvalMq = valutaPrezzoMetroQuadro(cur);
  const swipeBadgeMqHtml = renderBadgeValutazioneMqHtml(cur);
  const swipeLowCardCls = swipeEvalMq && swipeEvalMq.status === 'basso' ? ' mq-card-low-blink' : '';
  let sitoFonte = cur.portale || cur.fonte || '';
  if (!sitoFonte && cur.url) {
    try { sitoFonte = new URL(cur.url).hostname.replace(/^www\./i, ''); } catch { sitoFonte = 'Portale'; }
  }
  const primaryLabel = isAgenzie
    ? '🌐 Apri Annuncio Portale (15gg)'
    : (hasWa ? '💬 Contatta WhatsApp 1-Click' : (hasEm ? '✉️ Contatta Email 1-Click' : `🌐 Apri ${sitoFonte || 'Annuncio'} (Prendi Numero)`));

  deckWrap.innerHTML = `
    <div class="swipe-deck-wrap">
      <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap; width:100%;">
        <div class="swipe-pill-top">
          <span>${isPortaleCustom ? `${portaleLabel} (Privati & Agenzie)` : (isAgenzie ? '🏢 Agenzie Concorrenti' : (isSenza ? '📭 Senza Telefono' : 'Nuovi Privati'))} • ${list.length} da vedere</span>
          <span class="swipe-pill-badge">${list.length}</span>
        </div>
        ${!isAgenzie ? `<button type="button" id="btnSwipeMarkAllSeen" class="btn btn-outline btn-sm" style="width:auto; border-radius:999px;">✅ Segna tutti visti (15gg)</button>` : ''}
      </div>

      <article class="swipe-deck-card${swipeLowCardCls}" id="swipeActiveCard">
        <div class="swipe-deck-hero">
          <button type="button" id="btnSwipePhotoPrev" class="swipe-photo-nav-btn prev" title="Foto / Annuncio precedente">◀</button>
          <img id="swipeHeroImg" src="${escapeHtml(cur.foto_url || './assets/icon-192.png')}" alt="${escapeHtml(titleMain)}" onerror="this.src='./assets/icon-192.png'">
          <button type="button" id="btnSwipePhotoNext" class="swipe-photo-nav-btn next" title="Foto / Annuncio successivo">▶</button>
          <span class="crm-badge-top ${isAgenzie ? 'agenzia' : ''}">${isAgenzie ? escapeHtml(cur.nome_agenzia || 'Agenzia') : escapeHtml(nomeRubrica || cur.nome_privato || 'Privato')}</span>
          <div id="swipePhotoCounter" style="position:absolute; top:8px; right:8px; background:rgba(255,255,255,0.94); border:1px solid #cbd5e1; border-radius:999px; padding:3px 9px; font-size:11px; font-weight:800; color:#0369a1;">
            ${state.vndSwipeIdx + 1}/${list.length} • ${escapeHtml(sitoFonte)}
          </div>
          ${(cur.ha_ribasso || cur.ribasso_importo < 0) ? `<span class="crm-price-tag" style="background:#dc2626;">📉 Ribasso ${cur.ribasso_importo} €</span>` : ''}
        </div>
        <div style="padding:8px 12px 0; display:flex; gap:6px; align-items:center;">
          <button type="button" id="btnSwipeAdPrev" style="min-width:105px;font-weight:900;background:#0f172a;color:#fef08a;border-color:#f59e0b;" class="btn btn-outline btn-sm" style="width:auto; font-weight:800;">⬅️ Indietro</button>
          <button type="button" id="btnSwipeSkip" class="btn btn-gold btn-sm" style="flex:1; font-weight:800;">📅 Rimanda altro giorno (15gg)</button>
          <button type="button" id="btnSwipeAdNext" style="min-width:105px;font-weight:900;background:#f59e0b;color:#0f172a;border-color:#d97706;" class="btn btn-outline btn-sm" style="width:auto; font-weight:800;">Avanti ➡️</button>
        </div>
        <div class="swipe-deck-body">
          <div class="swipe-deck-title">${escapeHtml(titleMain)}</div>
          <div class="swipe-deck-price">${escapeHtml(cur.prezzo || 'Trattativa Riservata')}</div>
          ${swipeBadgeMqHtml}
          ${caricaRimandiFineCodaMap()[cur.id] ? `<div class="info-banner gold-banner" style="margin:6px 0;">🔁 Annuncio rimandato a fine coda — riconsideralo adesso</div>` : ''}
          ${nomeRubrica ? `<div style="margin-top:6px; display:inline-flex; align-items:center; gap:6px; background:#fef3c7; color:#92400e; border:1.5px solid #f59e0b; padding:5px 12px; border-radius:999px; font-size:12.5px; font-weight:900;">📒 Già in Rubrica: ${escapeHtml(nomeRubrica)}</div>` : ''}
          <div class="swipe-deck-meta">
            ${cur.via_zona ? `<span class="crm-tag">📍 ${escapeHtml(cur.via_zona)}</span>` : ''}
            ${hasWa ? `<span class="crm-tag" style="background:#ecfdf5; color:#047857; border-color:#6ee7b7; font-weight:800;">📞 ${escapeHtml(cur.telefono)}</span>` : ''}
            ${cur.timestamp ? `<span class="crm-tag">📅 ${escapeHtml(cur.timestamp)}</span>` : ''}
          </div>
          ${swipeDescClean ? `<div class="swipe-deck-colf">📄 ${escapeHtml(swipeDescClean)}</div>` : ''}
        </div>
      </article>

      ${(!isAgenzie && !hasWa) ? `
        <div class="card" style="width:100%; background:#fffbeb; border:1.5px solid #f59e0b; padding:12px;">
          <strong style="font-size:12.5px; color:#92400e;">📲 Hai preso il numero di presenza (es. su ${escapeHtml(sitoFonte || 'Subito.it')})?</strong>
          <input id="inpQuickNomePreso" type="text" value="${escapeHtml(estraiNomeCaldoInserzionista(cur).nomeCompleto || '')}" placeholder="Nome inserzionista (es. Gero, Mario Rossi)" style="margin-top:6px; background:#ffffff;">
          <input id="inpQuickPhonePreso" type="tel" placeholder="Inserisci numero (es. 320 123 4567)" style="margin-top:6px; background:#ffffff;">
          <div class="row-actions" style="margin-top:8px;">
            <button type="button" id="btnSwipeSavePhoneOnly" class="btn btn-gold btn-sm" style="flex:1;">💾 Salva &amp; Collega WhatsApp</button>
            <button type="button" id="btnSwipeSavePhoneWa" class="btn btn-emerald btn-sm" style="flex:1;">💬 Salva &amp; Invia Subito</button>
          </div>
          <div style="font-size:10.5px; color:#78350f; margin-top:6px;">
            🔗 Nome e numero vengono salvati col <strong>link dell'annuncio</strong> in <strong>🔍 Trova Contatti</strong> e il nome entra nel saluto caldo WhatsApp!
          </div>
        </div>
      ` : ''}

      <div class="swipe-deck-actions">
        <button type="button" id="btnSwipePrimary" class="swipe-btn-big swipe-btn-wa">${primaryLabel}</button>
        <button type="button" id="btnSwipeLater" class="swipe-btn-big" style="background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff;">🤔 Forse (A Fine Coda)</button>
        <button type="button" id="btnSwipeMatch" class="swipe-btn-big swipe-btn-match">🤝 Incrocia Acquirenti</button>
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; width:100%;">
        ${cur.url ? `<button type="button" id="btnSwipeOpenLink15" class="btn btn-outline btn-sm">🌐 Link Annuncio (15gg)</button>` : ''}
        <button type="button" id="btnSwipeToDrive" class="btn btn-outline btn-sm">☁️ Carica su Drive</button>
        <button type="button" id="btnSwipeToVideo" class="btn btn-outline btn-sm">🎬 Monta Video</button>
        ${!isAgenzie ? `<button type="button" id="btnSwipeMarkAgenzia" class="btn btn-outline btn-sm">🏢 È Agenzia</button>` : ''}
        ${state.vndLastVistoUndoId ? `<button type="button" id="btnSwipeUndo" class="btn btn-outline btn-sm">↩️ Annulla Visto</button>` : ''}
      </div>
    </div>
  `;

  // Navigazione Foto (se multi-foto) e Annunci Avanti / Indietro
  const curPhotos = Array.from(new Set(
    [cur.foto_url].concat(Array.isArray(cur.foto_list) ? cur.foto_list : [], Array.isArray(cur.immagini) ? cur.immagini : []).filter(Boolean)
  ));
  let curPhotoIdx = 0;
  const goPrevAd = () => {
    state.vndSwipeIdx = state.vndSwipeIdx > 0 ? (state.vndSwipeIdx - 1) : (list.length - 1);
    renderVenditoriAll();
  };
  const goNextAd = () => {
    state.vndSwipeIdx = (state.vndSwipeIdx + 1) % list.length;
    renderVenditoriAll();
  };
  const updateHeroPhoto = () => {
    const imgEl = $('#swipeHeroImg');
    const cntEl = $('#swipePhotoCounter');
    if (imgEl && curPhotos[curPhotoIdx]) imgEl.src = curPhotos[curPhotoIdx];
    if (cntEl) cntEl.textContent = `${state.vndSwipeIdx + 1}/${list.length}${curPhotos.length > 1 ? ` • 📷 ${curPhotoIdx + 1}/${curPhotos.length}` : ''} • ${sitoFonte}`;
  };
  if ($('#btnSwipePhotoPrev')) {
    $('#btnSwipePhotoPrev').onclick = (e) => {
      e.stopPropagation();
      if (curPhotos.length > 1 && curPhotoIdx > 0) { curPhotoIdx -= 1; updateHeroPhoto(); }
      else goPrevAd();
    };
  }
  if ($('#btnSwipePhotoNext')) {
    $('#btnSwipePhotoNext').onclick = (e) => {
      e.stopPropagation();
      if (curPhotos.length > 1 && curPhotoIdx < curPhotos.length - 1) { curPhotoIdx += 1; updateHeroPhoto(); }
      else goNextAd();
    };
  }
  if ($('#btnSwipeAdPrev')) $('#btnSwipeAdPrev').onclick = goPrevAd;
  if ($('#btnSwipeAdNext')) $('#btnSwipeAdNext').onclick = goNextAd;

  // Touch swipe sinistra -> Annuncio successivo, destra -> scheda precedente
  const cardEl = $('#swipeActiveCard');
  if (cardEl) {
    let startX = 0;
    cardEl.ontouchstart = (e) => { startX = e.touches[0].clientX; };
    cardEl.ontouchend = (e) => {
      const dx = (e.changedTouches[0]?.clientX || startX) - startX;
      if (dx < -65) goNextAd();
      else if (dx > 65) goPrevAd();
    };
  }

  if ($('#btnSwipeSavePhoneOnly')) {
    $('#btnSwipeSavePhoneOnly').onclick = () => {
      const val = $('#inpQuickPhonePreso')?.value || '';
      const nomeInp = ($('#inpQuickNomePreso')?.value || '').trim();
      if (nomeInp) cur.nome_privato = nomeInp;
      if (!salvaNumeroManualeVenditore(cur.id, val, state.cacciatoriList, { item: cur, canale: 'SALVA_COLLEGA_WA' })) {
        showToast('⚠️ Inserisci un numero valido di almeno 8 cifre!');
        return;
      }
      showToast(`✅ ${nomeInp ? `${nomeInp}: ` : ''}numero collegato al link in Trova Contatti e spostato in Privati!`);
      state.vndSwipeSection = 'privati';
      state.vndSwipeIdx = 0;
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeSavePhoneWa')) {
    $('#btnSwipeSavePhoneWa').onclick = () => {
      const val = $('#inpQuickPhonePreso')?.value || '';
      const nomeInp = ($('#inpQuickNomePreso')?.value || '').trim();
      if (nomeInp) cur.nome_privato = nomeInp;
      if (!salvaNumeroManualeVenditore(cur.id, val, state.cacciatoriList, { item: cur, canale: 'WHATSAPP' })) {
        showToast('⚠️ Inserisci un numero valido di almeno 8 cifre!');
        return;
      }
      avviaWhatsAppVenditore(cur);
    };
  }

  if ($('#btnSwipePrimary')) {
    $('#btnSwipePrimary').onclick = () => {
      if (isAgenzie) {
        if (cur.url) window.open(cur.url, '_blank');
        segnaComeVistoStorage(cur, 'LINK', state.cacciatoriMemCloud);
        state.vndLastVistoUndoId = cur.id;
        renderVenditoriAll();
      } else if (hasWa) {
        avviaWhatsAppVenditore(cur);
      } else if (hasEm) {
        avviaEmailVenditore(cur, true);
      } else if (cur.url) {
        window.open(cur.url, '_blank');
        showToast('🌐 Annuncio aperto! Quando torni inserisci qui il numero preso.');
      } else {
        avviaWhatsAppVenditore(cur);
      }
    };
  }
  if ($('#btnSwipeOpenLink15')) {
    $('#btnSwipeOpenLink15').onclick = () => {
      if (cur.url) window.open(cur.url, '_blank');
      segnaComeVistoStorage(cur, 'LINK', state.cacciatoriMemCloud);
      state.vndLastVistoUndoId = cur.id;
      showToast('🌐 Link aperto: nascosto per 15 giorni!');
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeMarkAllSeen')) {
    $('#btnSwipeMarkAllSeen').onclick = () => {
      if (!confirm(`Segnare tutti i ${list.length} annunci come visti (torneranno tra 15 giorni)?`)) return;
      list.forEach((x) => segnaComeVistoStorage(x, 'VISTO', state.cacciatoriMemCloud));
      state.vndLastVistoUndoId = null;
      showToast('✅ Tutti gli annunci segnati visti per 15 giorni!');
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeSkip')) {
    $('#btnSwipeSkip').onclick = () => {
      segnaComeVistoStorage(cur, 'VISTO', state.cacciatoriMemCloud);
      state.vndLastVistoUndoId = cur.id;
      showToast('👁️ Segnato come visto: tornerà tra 15 giorni!');
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeLater')) {
    $('#btnSwipeLater').onclick = () => {
      registraRimandoFineCoda(state, cur.id);
      if (state.vndSwipeIdx >= list.length - 1) state.vndSwipeIdx = 0;
      showToast('🤔 Annuncio spostato a fine coda! Passo al successivo.');
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeMatch')) $('#btnSwipeMatch').onclick = () => ponteImmobileAAcquirenti(cur);
  if ($('#btnSwipeToDrive')) $('#btnSwipeToDrive').onclick = () => ponteVenditoreAInserzione(cur);
  if ($('#btnSwipeToVideo')) $('#btnSwipeToVideo').onclick = () => ponteImmobileAMontaVideo(cur);
  if ($('#btnSwipeMarkAgenzia')) {
    $('#btnSwipeMarkAgenzia').onclick = () => {
      const nomeAg = prompt('Nome dell\'agenzia immobiliare? (Lascia vuoto per "Agenzia non nominata")', '');
      if (nomeAg === null) return;
      const savedName = segnaComeAgenziaStorage(cur.id, cur.telefono, state.cacciatoriList, nomeAg);
      if (state.vndSwipeIdx >= list.length - 1) state.vndSwipeIdx = 0;
      showToast(`🏢 Rimosso e spostato in Agenzie → ${savedName}!`);
      renderVenditoriAll();
    };
  }
  if ($('#btnSwipeUndo')) {
    $('#btnSwipeUndo').onclick = () => {
      rimuoviDaVistiStorage(state.vndLastVistoUndoId, cur?.telefono || '', cur?.email_contatto || '', state.cacciatoriMemCloud);
      state.vndLastVistoUndoId = null;
      showToast('↩️ Immobile ripristinato!');
      renderVenditoriAll();
    };
  }
}

function selezionaVndSubTab(sub) {
  state.vndSub = sub;
  if (sub === 'fogli_visita' || sub === 'incarico') {
    state.vndViewMode = 'lista';
  }
  $$('#vndSubNav .sub-pill').forEach((b) => b.classList.toggle('active', b.dataset.vndSub === sub));
  renderVenditoriAll();
}



export function bindVenditoriEvents() {
  // BIND CATEGORIA 1 (VENDITORI — OPZIONE 2 SCORRI & AGISCI + VISTA CLASSICA)
  $$('[data-ann-top]').forEach((b) => {
    b.onclick = () => {
      state.vndSwipeSection = b.dataset.annTop || 'privati';
      state.vndSwipeIdx = 0;
      state.vndViewMode = 'swipe';
      renderVenditoriAll();
    };
  });
  if ($('#btnVndToggleViewMode')) {
    $('#btnVndToggleViewMode').onclick = () => {
      state.vndViewMode = state.vndViewMode === 'swipe' ? 'lista' : 'swipe';
      renderVenditoriAll();
    };
  }
  if ($('#btnToggleRibassiSwipe')) {
    $('#btnToggleRibassiSwipe').onclick = () => {
      state.vndSoloRibassi = !state.vndSoloRibassi;
      $('#btnToggleRibassiSwipe').classList.toggle('btn-gold', state.vndSoloRibassi);
      $('#btnToggleRibassi')?.classList.toggle('btn-gold', state.vndSoloRibassi);
      state.vndSwipeIdx = 0;
      renderVenditoriAll();
    };
  }
  if ($('#selVndAgenziaNomeSwipe')) {
    $('#selVndAgenziaNomeSwipe').onchange = (e) => {
      if ($('#selVndAgenziaNome')) $('#selVndAgenziaNome').value = e.target.value;
      state.vndSwipeIdx = 0;
      renderVenditoriAll();
    };
  }
  $$('#vndSubNav .sub-pill').forEach((b) => { b.onclick = () => selezionaVndSubTab(b.dataset.vndSub); });
  $$('#vndComuneChips .chip').forEach((c) => {
    c.onclick = () => {
      state.vndComune = c.dataset.vndCom;
      $$('#vndComuneChips .chip').forEach((x) => x.classList.toggle('active', x.dataset.vndCom === state.vndComune));
      renderVenditoriAll();
    };
  });
  $('#vndSearchInput').oninput = () => renderVenditoriAll();
  $$('[data-vnd-filter]').forEach((c) => {
    c.onclick = () => {
      state.vndCodaFilter = c.dataset.vndFilter;
      $$('[data-vnd-filter]').forEach((x) => x.classList.toggle('active', x.dataset.vndFilter === state.vndCodaFilter));
      renderVenditoriAll();
    };
  });
  $('#btnToggleRibassi').onclick = () => {
    state.vndSoloRibassi = !state.vndSoloRibassi;
    $('#btnToggleRibassi').classList.toggle('btn-gold', state.vndSoloRibassi);
    renderVenditoriAll();
  };
  $('#selVndAgenziaNome').onchange = () => renderVenditoriAll();
  $('#btnVndSyncCloud').onclick = async () => {
    try {
      const m = await sincronizzaMemoriaCloud();
      Object.assign(state.cacciatoriMemCloud, m || {});
      renderVenditoriAll();
      showToast('✅ Memoria 30 giorni sincronizzata dal Cloud!');
    } catch { showToast('ℹ️ Memoria locale sul dispositivo attiva.'); }
  };
  if ($('#btnVndAskRubrica')) {
    $('#btnVndAskRubrica').onclick = () => {
      try { window.GiancaniNative?.askContactsPermission?.(); } catch {}
      setTimeout(() => {
        contactNameCache.clear();
        renderVenditoriAll();
      }, 1500);
    };
  }
  $('#btnVndOpenCfgMsg').onclick = () => {
    const box = $('#vndConfigMsgBox');
    const show = box.style.display === 'none';
    box.style.display = show ? 'block' : 'none';
    if (show) {
      $('#cfgYoutubeUrl').value = localStorage.getItem('GIANCANI_YT_URL') || DEFAULT_YT_PRESENTAZIONE;
      $('#cfgMessaggioWa').value = localStorage.getItem(MSG_PRESENTAZIONE_STORAGE_KEY) || DEFAULT_TEMPLATE_PRESENTAZIONE_WA;
    }
  };
  $$('[data-msg-preset]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.msgPreset || 'v1';
      $$('[data-msg-preset]').forEach((x) => {
        x.classList.toggle('btn-gold', x.dataset.msgPreset === k);
        x.classList.toggle('btn-outline', x.dataset.msgPreset !== k);
      });
      const tpl = TEMPLATES_BREVI_WA[k] || DEFAULT_TEMPLATE_PRESENTAZIONE_WA;
      $('#cfgMessaggioWa').value = tpl;
      localStorage.setItem(MSG_PRESENTAZIONE_STORAGE_KEY, tpl);
      renderVenditoriAll();
      showToast(`✅ Attivato messaggio con riassunto immobile (variante ${k.toUpperCase()})!`);
    };
  });
  $('#btnCfgSavePresentazione').onclick = () => {
    const yt = $('#cfgYoutubeUrl').value.trim() || DEFAULT_YT_PRESENTAZIONE;
    const msg = forzaBrandingChiusura($('#cfgMessaggioWa').value.trim() || DEFAULT_TEMPLATE_PRESENTAZIONE_WA);
    localStorage.setItem('GIANCANI_YT_URL', yt);
    localStorage.setItem(MSG_PRESENTAZIONE_STORAGE_KEY, msg);
    $('#vndConfigMsgBox').style.display = 'none';
    renderVenditoriAll();
    showToast('💾 Messaggio presentazione salvato!');
  };
  $('#btnCfgResetPresentazione').onclick = () => {
    $('#cfgYoutubeUrl').value = DEFAULT_YT_PRESENTAZIONE;
    $('#cfgMessaggioWa').value = DEFAULT_TEMPLATE_PRESENTAZIONE_WA;
    localStorage.setItem(MSG_PRESENTAZIONE_STORAGE_KEY, DEFAULT_TEMPLATE_PRESENTAZIONE_WA);
  };
  $('#btnAddManualVendor').onclick = () => {
    const nuovo = aggiungiVenditoreCustom({
      nome: $('#newVndNome').value,
      telefono: $('#newVndTel').value,
      comune: $('#newVndComune').value,
      tipologia: $('#newVndTipo').value,
      superficie: $('#newVndMq').value,
      prezzo: $('#newVndPrezzo').value,
      descrizione: $('#newVndDesc').value
    });
    state.cacciatoriList.unshift(nuovo);
    showToast('✅ Venditore aggiunto! Trovi ora gli Acquirenti compatibili!');
    ponteImmobileAAcquirenti(nuovo);
  };


}

export { renderVenditoriAll, selezionaVndSubTab, ponteVenditoreAInserzione };
