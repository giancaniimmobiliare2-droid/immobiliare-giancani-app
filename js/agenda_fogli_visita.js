/**
 * Modulo Agenda del Giorno, Fogli Visita, Simulatore Mutuo e Lancio Moduli di Settore
 * Immobiliare Giancani App
 */

const STORAGE_FOGLI_VISITA = 'giancani_fogli_visita_v1';
const STORAGE_AGENDA_GIORNO = 'giancani_agenda_giorno_v1';
export const GAS_VISITA_URL =
  'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';

const pendingSmsCallbacks = {};

if (typeof window !== 'undefined') {
  window.__onNativeSmsResult = (cbId, ok, detail) => {
    const fn = pendingSmsCallbacks[cbId];
    if (fn) {
      delete pendingSmsCallbacks[cbId];
      fn({ ok: !!ok, detail: String(detail || '') });
    }
  };
  window.giancaniSendSmsNative = (phone, text) =>
    new Promise((resolve) => {
      const nb = window.GiancaniNative;
      if (!nb || typeof nb.sendOtpSms !== 'function') {
        resolve({ ok: false, detail: 'NO_BRIDGE' });
        return;
      }
      const cbId = 'sms_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const timer = setTimeout(() => {
        if (pendingSmsCallbacks[cbId]) {
          delete pendingSmsCallbacks[cbId];
          resolve({ ok: true, detail: 'DISPATCHED_TIMEOUT' });
        }
      }, 15000);
      pendingSmsCallbacks[cbId] = (res) => {
        clearTimeout(timer);
        resolve(res);
      };
      nb.sendOtpSms(cbId, String(phone || ''), String(text || ''));
    });
  window.giancaniOpenSmsComposer = (phone, text) => {
    const nb = window.GiancaniNative;
    if (nb && typeof nb.openSmsComposer === 'function') {
      nb.openSmsComposer(String(phone || ''), String(text || ''));
      return true;
    }
    return false;
  };
}

export async function callGasVisitaRpc(fn, args = []) {
  const resp = await fetch(GAS_VISITA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'fv_rpc', fn, args })
  });
  if (!resp.ok) {
    throw new Error('HTTP ' + resp.status);
  }
  const data = await resp.json();
  if (!data || data.ok === false) {
    throw new Error((data && (data.error || data.messaggio)) || 'Errore Apps Script');
  }
  return data.result;
}

if (typeof window !== 'undefined') {
  window.giancaniCallVisitaRpc = callGasVisitaRpc;
}

function createGasScriptRunProxy(onSuccess, onFailure) {
  return new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === 'withSuccessHandler') {
          return (fn) => createGasScriptRunProxy(fn, onFailure);
        }
        if (prop === 'withFailureHandler') {
          return (fn) => createGasScriptRunProxy(onSuccess, fn);
        }
        return (...args) => {
          callGasVisitaRpc(String(prop), args)
            .then((res) => {
              if (typeof onSuccess === 'function') onSuccess(res);
            })
            .catch((err) => {
              if (typeof onFailure === 'function') onFailure(err);
            });
        };
      }
    }
  );
}

export const MODULI_PER_SETTORE = {
  venditori: [
    { file: 'docs_agenda/FoglioVisita.html', titolo: 'Foglio Visita Completo', icon: '📝', desc: 'Modulo visita completo con OCR, OTP e GPS' },
    { file: 'docs_agenda/FirmaRemotaVisita.html', titolo: 'Firma Remota Visita', icon: '✍️', desc: 'Link firma cliente a distanza per foglio visita' },
    { file: 'docs_agenda/IncaricoVendita.html', titolo: 'Incarico di Vendita', icon: '📄', desc: 'Compilazione incarico di mediazione immobiliare' },
    { file: 'docs_agenda/FirmaIncarico.html', titolo: 'Firma Incarico', icon: '🖋️', desc: 'Acquisizione firma su incarico di vendita' },
    { file: 'docs_agenda/FirmaRemota.html', titolo: 'Firma Remota Incarico', icon: '📲', desc: 'Firma a distanza proprietario venditore' },
    { file: 'docs_agenda/Bozzeincarichi.html', titolo: 'Bozze Incarichi', icon: '🗂️', desc: 'Archivio bozze incarichi in lavorazione' },
    { file: 'docs_agenda/PannelloBozze.html', titolo: 'Pannello Bozze', icon: '📋', desc: 'Gestione rapida bozze incarichi e mandati' },
    { file: 'docs_agenda/PannelloBozzeTotale.html', titolo: 'Pannello Bozze Totale', icon: '📑', desc: 'Vista completa tutte le bozze e stati' },
    { file: 'docs_agenda/FoglioDocumentazione.html', titolo: 'Foglio Documentazione', icon: '📂', desc: 'Checklist documenti catastali e urbanistici' },
    { file: 'docs_agenda/FirmaRemotaDocumentazione.html', titolo: 'Firma Remota Documenti', icon: '🔐', desc: 'Conferma consegna documenti da remoto' },
    { file: 'docs_agenda/PortaleTecnico.html', titolo: 'Portale Tecnico', icon: '📐', desc: 'Conformita urbanistica, catasto e planimetrie' },
    { file: 'docs_agenda/ReportVenditore.html', titolo: 'Report Venditore', icon: '📊', desc: 'Resoconto visite e riscontri per il proprietario' },
    { file: 'docs_agenda/InserisciImmobileOnPaper.html', titolo: 'Inserisci Immobile', icon: '🏠', desc: 'Scheda rapida acquisizione immobile' },
    { file: 'docs_agenda/CacciatoriImmobili.html', titolo: 'Cacciatori Immobili Web', icon: '🕵️', desc: 'Pannello classico cacciatori immobili' }
  ],
  acquirenti: [
    { file: 'docs_agenda/SimulatoreMutuo.html', titolo: 'Simulatore Mutuo 80%', icon: '🏦', desc: 'Calcolo rata mutuo e fattibilita in agenzia' },
    { file: 'docs_agenda/AreaRiservataAcquirenti.html', titolo: 'Area Riservata Acquirenti', icon: '🔑', desc: 'Portale dedicato ai clienti acquirenti' },
    { file: 'docs_agenda/VipAcquirenti.html', titolo: 'VIP Acquirenti', icon: '⭐', desc: 'Lista prioritaria clienti qualificati' },
    { file: 'docs_agenda/PrecompilazioneCliente.html', titolo: 'Precompilazione Cliente', icon: '🧾', desc: 'Raccolta dati e preferenze acquisto' },
    { file: 'docs_agenda/MappaImmobili.html', titolo: 'Mappa Immobili', icon: '🗺️', desc: 'Geolocalizzazione catalogo immobili' },
    { file: 'docs_agenda/VetrinaMappaComune.html', titolo: 'Vetrina Mappa Comune', icon: '📍', desc: 'Immobili divisi per comune e zona' },
    { file: 'docs_agenda/VetrinaReels.html', titolo: 'Vetrina Reels', icon: '🎞️', desc: 'Vetrina video verticali per acquirenti' }
  ],
  agenda: [
    { file: 'docs_agenda/Index.html', titolo: 'Agenda del Giorno (Originale)', icon: '📅', desc: 'Agenda completa giancaniimmobiliare@gmail.com' },
    { file: 'docs_agenda/CentraleOperativa.html', titolo: 'Centrale Operativa', icon: '🧭', desc: 'Cabina di regia operativa agenzia' },
    { file: 'docs_agenda/DashboardTotale.html', titolo: 'Dashboard Totale', icon: '📈', desc: 'KPI, incarichi, visite e vendite' },
    { file: 'docs_agenda/DariaCommandCenter.html', titolo: 'DarIA Command Center', icon: '🤖', desc: 'Centro comandi assistente DarIA' },
    { file: 'docs_agenda/StanzaDaria.html', titolo: 'Stanza DarIA', icon: '✨', desc: 'Interfaccia dedicata DarIA agenzia' },
    { file: 'docs_agenda/Chat.html', titolo: 'Chat Interna Agenzia', icon: '💬', desc: 'Messaggistica operativa team' },
    { file: 'docs_agenda/Funzioni.html', titolo: 'Utility & Funzioni', icon: '🛠️', desc: 'Strumenti rapidi agenda e portale' }
  ],
  studio: [
    { file: 'docs_diretta/Gen_Tab_BotStorie.html', titolo: 'Bot Storie 15 Minuti', icon: '🤖', desc: 'Automazione ciclo immagini/video ogni 15 min' },
    { file: 'docs_diretta/VideoEditorDaria.html', titolo: 'Video Editor DarIA', icon: '🎬', desc: 'Montaggio e taglio clip DarIA' },
    { file: 'docs_diretta/OwnerReport.html', titolo: 'Owner Report', icon: '📑', desc: 'Report pubblicazioni per proprietari' },
    { file: 'docs_diretta/Gen_Tab_Galleria.html', titolo: 'Galleria Diretta', icon: '🖼️', desc: 'Archivio grafiche generate' },
    { file: 'docs_diretta/Gen_Tab_AutoVision.html', titolo: 'AutoVision AI', icon: '👁️', desc: 'Analisi automatica foto immobili' },
    { file: 'docs_diretta/Gen_Tab_CanzoniSuno.html', titolo: 'Canzoni Suno AI', icon: '🎵', desc: 'Colonne sonore e jingle agenzia' },
    { file: 'docs_diretta/Gen_Tab_TimelineEditor.html', titolo: 'Timeline Editor Pro', icon: '⏱️', desc: 'Timeline multitraccia originale' }
  ],
  diretta: [
    { file: 'docs_diretta/Index.html', titolo: 'Regia Diretta 16:9', icon: '📺', desc: 'Player principale YouTube 24H & Facebook 19:00' },
    { file: 'docs_diretta/Diretta_Verticale.html', titolo: 'Diretta Verticale 9:16', icon: '📱', desc: 'Segnale verticale TikTok / Reels' },
    { file: 'docs_diretta/LiveVerticale.html', titolo: 'Live Verticale Alt', icon: '📡', desc: 'Player verticale alternativo' },
    { file: 'docs_diretta/In_Onda_Verticale.html', titolo: 'In Onda Verticale', icon: '🔴', desc: 'Schermata ON AIR verticale' },
    { file: 'docs_diretta/Gen_Tab_Live.html', titolo: 'Controllo Live TV', icon: '🎛️', desc: 'Gestione diretta e interazioni' },
    { file: 'docs_diretta/Gen_Tab_Palinsesto.html', titolo: 'Palinsesto 24H', icon: '🗓️', desc: 'Programmazione fasce orarie diretta' },
    { file: 'docs_diretta/Gen_Tab_Avatar.html', titolo: 'Avatar DarIA', icon: '👩', desc: 'Configurazione avatar DarIA in diretta' },
    { file: 'docs_diretta/Gen_Tab_Ruoli.html', titolo: 'Ruoli & Copioni', icon: '🎭', desc: 'Impostazione testi Colonna F e toni' },
    { file: 'docs_diretta/Gen_Tab_AzureTTS.html', titolo: 'Voce Azure TTS', icon: '🔊', desc: 'Sintesi vocale DarIA ad alta definizione' },
    { file: 'docs_diretta/Gen_Tab_Analytics.html', titolo: 'Analytics Diretta', icon: '📊', desc: 'Statistiche visualizzazioni e cicli' },
    { file: 'docs_diretta/Gen_Tab_Telegram.html', titolo: 'Report Telegram 4H', icon: '✈️', desc: 'Log invio cumulativo ogni 4 ore' },
    { file: 'docs_diretta/Gen_Tab_Impostazioni.html', titolo: 'Impostazioni Regia', icon: '⚙️', desc: 'Parametri tecnici trasmissione' },
    { file: 'docs_diretta/StudioDaria.html', titolo: 'Studio DarIA Completo', icon: '🎙️', desc: 'Console integrata Studio DarIA' },
    { file: 'docs_diretta/BackupManager.html', titolo: 'Backup Manager', icon: '💾', desc: 'Salvataggio e ripristino configurazioni' }
  ]
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizzaMetriQuadri(testo) {
  return String(testo || '')
    .replace(/\b(\d+)\s*(mq\.?|m²|m2|MQ)\b/gi, '$1 metri quadri');
}

const BELFIORE_COMUNI_LOCAL = {
  FAVARA: 'D514', AGRIGENTO: 'A089', 'SAN LEONE': 'A089', ARAGONA: 'A351',
  CANICATTI: 'B602', PALERMO: 'G273', SCIACCA: 'I533', SICULIANA: 'I723',
  'PORTO EMPEDOCLE': 'F299', RAVANUSA: 'H194', 'CAMPOBELLO DI LICATA': 'B520',
  LICATA: 'E573', 'PALMA DI MONTECHIARO': 'G282', NARO: 'F845', RACALMUTO: 'H148',
  GROTTE: 'E209', RAFFADALI: 'H159', REALMONTE: 'H205', RIBERA: 'H269',
  MENFI: 'F126', CASTELTERMINI: 'C275', 'JOPPOLO GIANCAXIO': 'E390',
  'SANTA ELISABETTA': 'I185', COMITINI: 'C928', 'CATTOLICA ERACLEA': 'C356',
  CATANIA: 'C351', MESSINA: 'F158', TRAPANI: 'L331', CALTANISSETTA: 'B429',
  ENNA: 'C342', RAGUSA: 'H163', SIRACUSA: 'I754',
  ROMA: 'H501', MILANO: 'F205', TORINO: 'L219', NAPOLI: 'F839', BOLOGNA: 'A944'
};

function _cfLettere(str, isNome) {
  let norm = String(str || '').toUpperCase();
  if (norm.normalize) norm = norm.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const clean = norm.replace(/[^A-Z]/g, '');
  const cons = clean.replace(/[AEIOU]/g, '');
  const voc = clean.replace(/[^AEIOU]/g, '');
  if (isNome && cons.length >= 4) return cons[0] + cons[2] + cons[3];
  return (cons + voc + 'XXX').substring(0, 3);
}

function _calcolaCodiceFiscaleRapido(nomeCompleto, dataRaw, sesso, belfiore) {
  const parti = String(nomeCompleto || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!parti.length) return '';
  const cognome = parti[0];
  const nome = parti.slice(1).join(' ') || cognome;
  const s = String(dataRaw || '').trim().replace(/[-.]/g, '/');
  const mIso = s.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  const normData = mIso ? `${mIso[3]}/${mIso[2]}/${mIso[1]}` : s;
  const p = normData.split('/');
  if (p.length !== 3) return '';
  const g = parseInt(p[0], 10);
  const m = parseInt(p[1], 10);
  const a = p[2];
  if (!g || m < 1 || m > 12 || a.length !== 4) return '';
  const mesi = ['A', 'B', 'C', 'D', 'E', 'H', 'L', 'M', 'P', 'R', 'S', 'T'];
  const gg = (String(sesso || 'M').toUpperCase() === 'F' ? g + 40 : g);
  const parz = _cfLettere(cognome, false) + _cfLettere(nome, true) + a.slice(-2) + mesi[m - 1] + String(gg).padStart(2, '0') + belfiore;
  const disp = { '0':1,'1':0,'2':5,'3':7,'4':9,'5':13,'6':15,'7':17,'8':19,'9':21,A:1,B:0,C:5,D:7,E:9,F:13,G:15,H:17,I:19,J:21,K:2,L:4,M:18,N:20,O:11,P:3,Q:6,R:8,S:12,T:14,U:16,V:10,W:22,X:25,Y:24,Z:23 };
  const pari = { '0':0,'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,A:0,B:1,C:2,D:3,E:4,F:5,G:6,H:7,I:8,J:9,K:10,L:11,M:12,N:13,O:14,P:15,Q:16,R:17,S:18,T:19,U:20,V:21,W:22,X:23,Y:24,Z:25 };
  let sum = 0;
  for (let i = 0; i < 15; i++) sum += ((i + 1) % 2 === 0 ? pari[parz[i]] : disp[parz[i]]);
  return parz + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[sum % 26];
}

function _suddividiResidenzaTesto(raw) {
  const txt = String(raw || '').trim().toUpperCase();
  if (!txt) return { via: '', num: '', luogo: '' };
  const m = txt.match(/^(.*?(?:VIA|VIALE|PIAZZA|CORSO|LARGO|VICOLO|CONTRADA|C\.DA|STRADA)\s+[^\d,;]+?)[\s,]*(?:N\.?\s*)?(\d+[A-Z\/]*)\b[\s,\-]*(.*)$/i);
  if (m) {
    return { via: m[1].trim(), num: m[2].trim(), luogo: (m[3] || '').trim() };
  }
  const mNum = txt.match(/^([^,\d]+?)\s+(\d+[A-Z\/]*)(?:\s*[,\-]\s*(.*))?$/i);
  if (mNum) {
    return { via: mNum[1].trim(), num: mNum[2].trim(), luogo: (mNum[3] || '').trim() };
  }
  return { via: txt, num: '', luogo: '' };
}

export function renderGrigliaModuliSettore(settore, containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const lista = MODULI_PER_SETTORE[settore] || [];
  el.innerHTML = lista
    .map(
      (m) => `
      <button type="button" class="sector-doc-btn" data-doc-file="${escapeHtml(m.file)}" data-doc-title="${escapeHtml(m.titolo)}">
        <span class="sector-doc-ico">${m.icon}</span>
        <span class="sector-doc-txt">
          <strong>${escapeHtml(m.titolo)}</strong>
          <small>${escapeHtml(m.desc)}</small>
        </span>
        <span class="sector-doc-open">Apri ›</span>
      </button>`
    )
    .join('');

  el.querySelectorAll('.sector-doc-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      apriDocumentoSettore(btn.dataset.docFile, btn.dataset.docTitle);
    });
  });
}

export function apriDocumentoSettore(filePath, titolo) {
  const modal = document.getElementById('modalDocViewer');
  const titleEl = document.getElementById('docViewerTitle');
  const iframe = document.getElementById('docViewerIframe');
  const extLink = document.getElementById('docViewerExtLink');
  if (!modal || !iframe) return;

  if (titleEl) titleEl.textContent = titolo || filePath;
  if (extLink) extLink.href = filePath;

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.google = {
          script: {
            run: createGasScriptRunProxy()
          }
        };
        if (window.GiancaniNative && !win.GiancaniNative) {
          win.GiancaniNative = window.GiancaniNative;
        }
        if (typeof win.inizializzaPagina === 'function' && win.__fvInitialized !== true) {
          win.__fvInitialized = true;
        }
      }
    } catch (_) {
      // Cross-origin guard
    }
  };

  iframe.src = filePath;
  modal.classList.remove('hidden');
}

export function initDocViewerModal() {
  const modal = document.getElementById('modalDocViewer');
  const closeBtn = document.getElementById('btnCloseDocViewer');
  const iframe = document.getElementById('docViewerIframe');
  if (!modal) return;
  closeBtn?.addEventListener('click', () => {
    modal.classList.add('hidden');
    if (iframe) iframe.src = 'about:blank';
  });
}

export function initTutorialModal(onJumpStep) {
  const modal = document.getElementById('modalTutorialApp');
  if (!modal) return;

  const openBtns = [
    document.getElementById('btnOpenTutorialTop'),
    document.getElementById('btnDrawerOpenTutorial'),
    document.getElementById('btnKpiTutorial')
  ].filter(Boolean);

  const closeBtn = document.getElementById('btnCloseTutorial');
  const drawer = document.getElementById('sideDrawer');
  const overlay = document.getElementById('sideDrawerOverlay');

  const apri = () => {
    drawer?.classList.remove('open');
    overlay?.classList.remove('open');
    modal.classList.remove('hidden');
  };
  const chiudi = () => modal.classList.add('hidden');

  openBtns.forEach((b) => b.addEventListener('click', apri));
  closeBtn?.addEventListener('click', chiudi);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) chiudi();
  });

  modal.querySelectorAll('.tut-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tutTab;
      modal.querySelectorAll('.tut-tab').forEach((t) => t.classList.toggle('active', t === tab));
      modal.querySelectorAll('.tut-panel').forEach((p) => p.classList.toggle('active', p.dataset.tutPanel === target));
    });
  });

  modal.querySelectorAll('[data-tut-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const step = Number(btn.dataset.tutJump);
      chiudi();
      if (typeof onJumpStep === 'function') onJumpStep(step);
    });
  });
}

export function initFoglioVisitaWidget() {
  const embedIframe = document.getElementById('fvAgendaEmbedIframe');
  const btnEmbedReload = document.getElementById('btnFvEmbedReload');
  const btnEmbedFull = document.getElementById('btnFvEmbedFullscreen');

  if (embedIframe) {
    const wireEmbedBridge = () => {
      try {
        const win = embedIframe.contentWindow;
        if (win) {
          win.google = { script: { run: createGasScriptRunProxy() } };
          if (window.GiancaniNative && !win.GiancaniNative) {
            win.GiancaniNative = window.GiancaniNative;
          }
        }
      } catch (_) {}
    };
    embedIframe.addEventListener('load', wireEmbedBridge);
    wireEmbedBridge();
  }
  btnEmbedReload?.addEventListener('click', () => {
    if (embedIframe) embedIframe.src = 'docs_agenda/FoglioVisita.html?t=' + Date.now();
  });
  btnEmbedFull?.addEventListener('click', () => {
    apriDocumentoSettore('docs_agenda/FoglioVisita.html', 'Foglio Visita — Agenda del Giorno');
  });

  const form = document.getElementById('fvQuickForm');
  if (!form) return;
  const canvas = document.getElementById('fvSignCanvas');
  const btnClear = document.getElementById('btnFvClearSign');
  const listEl = document.getElementById('fvSavedList');
  const dateInput = document.getElementById('fvData');
  const timeInput = document.getElementById('fvOra');
  const cfInput = document.getElementById('fvCf');
  const scanStatusEl = document.getElementById('fvDocScanStatus');
  const belfioreCache = { ...BELFIORE_COMUNI_LOCAL };
  const belfiorePending = {};
  let cfEditedManually = false;
  let ocrBelfioreHint = '';

  const triggerAutoCfRapido = async (silent = true) => {
    const nome = document.getElementById('fvNome')?.value.trim() || '';
    const dataNascita = document.getElementById('fvDataNascita')?.value.trim() || '';
    const luogo = document.getElementById('fvLuogoNascita')?.value.trim().toUpperCase() || '';
    const sesso = document.getElementById('fvSesso')?.value || 'M';
    if (!nome || !dataNascita || !luogo) {
      if (!silent) alert('Inserisci prima Cognome e Nome, Data di Nascita (GG/MM/AAAA) e Luogo di Nascita. — Immobiliare Giancani');
      return;
    }
    const parti = nome.split(/\s+/).filter(Boolean);
    if (parti.length < 2 && silent) return;
    const luogoClean = luogo.replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, '').replace(/\s+/g, ' ').trim();
    const luogoAscii = luogoClean.normalize ? luogoClean.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : luogoClean;
    let bel = belfioreCache[luogoAscii] || belfioreCache[luogoClean] || (/^[A-Z]\d{3}$/.test(ocrBelfioreHint) ? ocrBelfioreHint : '');
    if (!bel && luogoAscii.length >= 3 && !belfiorePending[luogoAscii]) {
      belfiorePending[luogoAscii] = true;
      try {
        const resBel = await callGasVisitaRpc('ottieniCodiceBelfioreComune', [luogoClean]);
        if (resBel && resBel.successo && /^[A-Z]\d{3}$/.test(String(resBel.belfiore || '').toUpperCase())) {
          bel = String(resBel.belfiore).toUpperCase();
          belfioreCache[luogoAscii] = bel;
        }
      } catch (_) {}
      delete belfiorePending[luogoAscii];
    }
    if (!bel) {
      if (!silent) alert('Comune non trovato in automatico: controlla il Luogo di Nascita o inserisci il CF manualmente. — Immobiliare Giancani');
      return;
    }
    const cfCalc = _calcolaCodiceFiscaleRapido(nome, dataNascita, sesso, bel);
    if (cfCalc && cfInput) {
      cfInput.value = cfCalc;
      cfEditedManually = false;
      cfInput.style.borderColor = '#10b981';
    }
  };

  let cfTimer = null;
  ['fvNome', 'fvDataNascita', 'fvLuogoNascita', 'fvSesso'].forEach((idEl) => {
    const el = document.getElementById(idEl);
    el?.addEventListener('input', () => {
      if (idEl === 'fvLuogoNascita') ocrBelfioreHint = '';
      if (cfEditedManually) return;
      clearTimeout(cfTimer);
      cfTimer = setTimeout(() => triggerAutoCfRapido(true), 350);
    });
    el?.addEventListener('change', () => {
      if (idEl === 'fvLuogoNascita') ocrBelfioreHint = '';
      if (cfEditedManually) return;
      triggerAutoCfRapido(true);
    });
  });
  cfInput?.addEventListener('input', () => {
    cfEditedManually = !!cfInput.value.trim();
  });
  document.getElementById('btnFvCalcCf')?.addEventListener('click', () => triggerAutoCfRapido(false));

  const gestisciFotoDocumentoRapido = (inputEl) => {
    const file = inputEl?.files && inputEl.files[0];
    if (!file) return;
    if (scanStatusEl) {
      scanStatusEl.style.display = 'block';
      scanStatusEl.textContent = '⏳ DarIA Scanner — Lettura OCR documento in corso...';
      scanStatusEl.style.color = '#1d4ed8';
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const maxW = 1200;
          let w = img.width;
          let h = img.height;
          if (w > maxW) {
            h = Math.round((h * maxW) / w);
            w = maxW;
          }
          const cTmp = document.createElement('canvas');
          cTmp.width = w;
          cTmp.height = h;
          cTmp.getContext('2d').drawImage(img, 0, 0, w, h);
          const b64 = cTmp.toDataURL('image/jpeg', 0.75);
          const res = await callGasVisitaRpc('processaFotoCartaIdentita', [b64, 'fv_quick', file.name || 'documento.jpg']);
          if (res && res.successo && res.ocrSuccesso) {
            if (res.nome && document.getElementById('fvNome')) document.getElementById('fvNome').value = res.nome;
            if (res.dataNascita && document.getElementById('fvDataNascita')) document.getElementById('fvDataNascita').value = res.dataNascita;
            if (res.luogoNascita && document.getElementById('fvLuogoNascita')) document.getElementById('fvLuogoNascita').value = res.luogoNascita;
            if (res.sesso && document.getElementById('fvSesso')) document.getElementById('fvSesso').value = res.sesso;
            ocrBelfioreHint = String(res.belfiore || '').toUpperCase().trim();
            if (res.residenza) {
              const splitRes = _suddividiResidenzaTesto(res.residenza);
              if (document.getElementById('fvResidenzaVia')) document.getElementById('fvResidenzaVia').value = splitRes.via;
              if (document.getElementById('fvResidenzaNum')) document.getElementById('fvResidenzaNum').value = splitRes.num;
              if (document.getElementById('fvResidenzaLuogo') && splitRes.luogo) document.getElementById('fvResidenzaLuogo').value = splitRes.luogo;
            }
            cfEditedManually = false;
            const cfPulito = String(res.cf || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (cfPulito.length === 16 && cfInput) {
              cfInput.value = cfPulito;
              cfInput.style.borderColor = '#10b981';
            } else {
              if (cfInput) cfInput.value = '';
              await triggerAutoCfRapido(true);
            }
            if (scanStatusEl) {
              scanStatusEl.textContent = '✅ Documento archiviato su Drive e campi compilati! Controlla il CF.';
              scanStatusEl.style.color = '#059669';
            }
          } else if (scanStatusEl) {
            scanStatusEl.textContent = '⚠️ Documento salvato su Drive: completa manualmente eventuali campi mancanti.';
            scanStatusEl.style.color = '#b45309';
          }
        } catch (errOcr) {
          if (scanStatusEl) {
            scanStatusEl.textContent = '❌ Errore lettura documento: ' + errOcr.message;
            scanStatusEl.style.color = '#dc2626';
          }
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };
  document.getElementById('fvDocCamera')?.addEventListener('change', (e) => gestisciFotoDocumentoRapido(e.target));
  document.getElementById('fvDocGallery')?.addEventListener('change', (e) => gestisciFotoDocumentoRapido(e.target));

  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }
  if (timeInput && !timeInput.value) {
    const now = new Date();
    timeInput.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  let hasSigned = false;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    let drawing = false;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return {
        x: ((pt.clientX - rect.left) * canvas.width) / rect.width,
        y: ((pt.clientY - rect.top) * canvas.height) / rect.height
      };
    };

    const start = (e) => {
      e.preventDefault();
      drawing = true;
      hasSigned = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const stop = () => {
      drawing = false;
    };

    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', stop);

    btnClear?.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasSigned = false;
    });
  }

  let fvOtpState = {
    verified: false,
    sentAt: '',
    verifiedAt: '',
    channel: '',
    token: '',
    pollTimer: null
  };

  const otpStatusEl = document.getElementById('fvOtpStatus');
  const setFvOtpUi = (msg, color = '#b45309') => {
    if (otpStatusEl) {
      otpStatusEl.textContent = msg;
      otpStatusEl.style.color = color;
    }
  };
  const stopFvPolling = () => {
    if (fvOtpState.pollTimer) {
      clearInterval(fvOtpState.pollTimer);
      fvOtpState.pollTimer = null;
    }
  };
  const resetFvOtpState = () => {
    stopFvPolling();
    fvOtpState = { verified: false, sentAt: '', verifiedAt: '', channel: '', token: '', pollTimer: null };
    setFvOtpUi('⏳ In attesa di invio OTP al cliente', '#b45309');
  };

  const applyFvVerified = (sentAt, verifiedAt, canale, token) => {
    stopFvPolling();
    fvOtpState.verified = true;
    fvOtpState.sentAt = sentAt || fvOtpState.sentAt || '';
    fvOtpState.verifiedAt = verifiedAt || '';
    fvOtpState.channel = canale || fvOtpState.channel || 'OTP';
    fvOtpState.token = token || fvOtpState.token || '';
    setFvOtpUi(
      `✅ OTP VERIFICATO (${fvOtpState.channel}) • Invio: ${fvOtpState.sentAt || '-'} • Conf: ${fvOtpState.verifiedAt || '-'}`,
      '#059669'
    );
  };

  const checkFvRemoteOtpStatus = async (silent = false) => {
    const tel = document.getElementById('fvTelefono')?.value.trim();
    if (!tel && !fvOtpState.token) {
      if (!silent) alert('Inserisci prima il numero di telefono del cliente. — Immobiliare Giancani');
      return;
    }
    try {
      const res = await callGasVisitaRpc('controllaStatoOtpVisita', [tel || '', fvOtpState.token || '']);
      if (res && res.verified) {
        applyFvVerified(res.sentAt, res.verifiedAt, res.canale, res.token);
      } else if (!silent) {
        setFvOtpUi('⏳ Link inviato: in attesa che il cliente confermi sul suo telefono...', '#b45309');
      }
    } catch (err) {
      if (!silent) setFvOtpUi('⚠️ Controllo stato non riuscito: ' + err.message, '#dc2626');
    }
  };

  const startFvPolling = () => {
    stopFvPolling();
    let tries = 0;
    fvOtpState.pollTimer = setInterval(() => {
      tries++;
      if (tries > 45 || fvOtpState.verified) {
        stopFvPolling();
        return;
      }
      checkFvRemoteOtpStatus(true);
    }, 4000);
  };

  const sendFvOtpChannel = async (canale) => {
    const nome = document.getElementById('fvNome')?.value.trim() || 'Cliente';
    const telefono = document.getElementById('fvTelefono')?.value.trim();
    const email = document.getElementById('fvEmail')?.value.trim() || '';
    if (!telefono) {
      alert('Inserisci il numero di telefono del cliente prima di inviare l’OTP. — Immobiliare Giancani');
      return;
    }
    if (canale === 'EMAIL' && (!email || !email.includes('@'))) {
      alert('Inserisci un indirizzo Email valido del cliente per inviare l’OTP via Email. — Immobiliare Giancani');
      return;
    }

    setFvOtpUi(`⏳ Generazione OTP server (${canale})...`, '#2563eb');
    try {
      const res = await callGasVisitaRpc('preparaOtpVisitaCertificato', [{ telefono, nome, email, canale }]);
      if (!res || !res.successo) {
        setFvOtpUi('❌ Errore generazione OTP: ' + ((res && res.messaggio) || 'risposta vuota'), '#dc2626');
        return;
      }
      fvOtpState.verified = false;
      fvOtpState.sentAt = res.sentAt || '';
      fvOtpState.verifiedAt = '';
      fvOtpState.channel = canale;
      fvOtpState.token = res.token || '';

      if (canale === 'SMS_SIM') {
        if (!window.giancaniOpenSmsComposer(res.telefono, res.smsText) && res.smsUri) {
          window.open(res.smsUri, '_blank');
        }
        setFvOtpUi(`📱 App SMS aperta alle ${res.sentAt} (sicura senza permessi bloccanti): tocca Invia sulla tua SIM poi inserisci il codice o attendi la conferma!${res.emailSent ? ' (Email inviata)' : ''}`, '#2563eb');
        startFvPolling();
      } else if (canale === 'WHATSAPP_LINK') {
        if (res.waUrl) window.open(res.waUrl, '_blank');
        setFvOtpUi(`💬 WhatsApp aperto (invio server ${res.sentAt}). Il sistema rileverà automaticamente il tap del cliente sul link!`, '#2563eb');
        startFvPolling();
      } else if (canale === 'EMAIL') {
        if (res.emailSent) {
          setFvOtpUi(`📧 OTP inviato via Email a ${email} alle ${res.sentAt}. Controllo conferma automatico attivo.`, '#2563eb');
          startFvPolling();
        } else {
          setFvOtpUi('❌ Invio Email non riuscito: ' + (res.emailErrore || 'verifica Email'), '#dc2626');
        }
      } else if (canale === 'TELEGRAM') {
        if (res.tgUrl) {
          window.open(res.tgUrl, '_blank');
          setFvOtpUi(`✈️ Link Bot Telegram pronto (invio ${res.sentAt}). Appena il cliente avvia il bot, si verifica automaticamente!`, '#2563eb');
          startFvPolling();
        } else {
          setFvOtpUi('⚠️ Username Bot Telegram non disponibile. Usa SMS SIM, WhatsApp o Email.', '#b45309');
        }
      }
    } catch (err) {
      setFvOtpUi('❌ Errore connessione server OTP: ' + err.message, '#dc2626');
    }
  };

  document.getElementById('btnFvOtpSms')?.addEventListener('click', () => sendFvOtpChannel('SMS_SIM'));
  document.getElementById('btnFvOtpWa')?.addEventListener('click', () => sendFvOtpChannel('WHATSAPP_LINK'));
  document.getElementById('btnFvOtpEmail')?.addEventListener('click', () => sendFvOtpChannel('EMAIL'));
  document.getElementById('btnFvOtpTg')?.addEventListener('click', () => sendFvOtpChannel('TELEGRAM'));
  document.getElementById('btnFvOtpPoll')?.addEventListener('click', () => checkFvRemoteOtpStatus(false));

  document.getElementById('btnFvOtpVerify')?.addEventListener('click', async () => {
    const tel = document.getElementById('fvTelefono')?.value.trim();
    const code = document.getElementById('fvOtpCode')?.value.trim();
    if (!tel || !code) {
      alert('Inserisci Telefono e Codice OTP ricevuto dal cliente. — Immobiliare Giancani');
      return;
    }
    setFvOtpUi('⏳ Verifica codice OTP sul server...', '#2563eb');
    try {
      const res = await callGasVisitaRpc('verificaOTPFoglioVisita', [tel, code, fvOtpState.channel || 'SMS_SIM']);
      if (res && res.successo) {
        applyFvVerified(res.sentAt, res.verifiedAt, res.canale, res.riferimento);
      } else {
        setFvOtpUi('❌ ' + ((res && res.messaggio) || 'Codice OTP non valido.'), '#dc2626');
      }
    } catch (err) {
      setFvOtpUi('❌ Errore verifica server: ' + err.message, '#dc2626');
    }
  });

  const caricaLista = () => {
    if (!listEl) return;
    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(STORAGE_FOGLI_VISITA) || '[]');
    } catch (_) {
      items = [];
    }
    if (!items.length) {
      listEl.innerHTML = '<div class="muted-empty">Nessun foglio visita salvato sul dispositivo.</div>';
      return;
    }
    listEl.innerHTML = items
      .slice(0, 8)
      .map(
        (v, idx) => `
      <div class="fv-saved-card">
        <div class="fv-saved-head">
          <strong>${escapeHtml(v.nome)}</strong>
          <span>${escapeHtml(v.data)} ${escapeHtml(v.ora)}</span>
        </div>
        <div class="fv-saved-body">
          ${v.dataNascita || v.luogoNascita ? `🎂 Nato il ${escapeHtml(v.dataNascita || '-')} a ${escapeHtml(v.luogoNascita || '-')} (${escapeHtml(v.sesso || 'M')})<br>` : ''}
          ${v.residenza ? `📍 Residenza: ${escapeHtml(v.residenza)}<br>` : ''}
          🏠 ${escapeHtml(v.immobile)}<br>
          📞 ${escapeHtml(v.telefono)} ${v.cf ? `• CF: ${escapeHtml(v.cf)}` : ''}
          ${v.otpVerified ? ` • <span style="color:#059669;font-weight:700;">🔐 OTP OK (${escapeHtml(v.otpChannel || 'OTP')} ${escapeHtml(v.otpVerifiedAt || '')})</span>` : ' • <span style="color:#b45309;">⚠️ Senza OTP</span>'}
          ${v.firmato ? ' • <span class="badge-signed">✍️ Firmato</span>' : ''}
          ${v.tokenRif ? `<br><small style="color:#475569;">Ref: ${escapeHtml(v.tokenRif)} ${v.pdfSha256 ? `• SHA-256: ${escapeHtml(String(v.pdfSha256).slice(0, 14))}…` : ''}</small>` : ''}
        </div>
        <div class="fv-saved-actions">
          ${v.urlPdf ? `<a class="btn-mini" href="${escapeHtml(v.urlPdf)}" target="_blank" style="text-decoration:none;">⬇️ Scarica PDF</a>` : ''}
          ${v.urlPdfView ? `<a class="btn-mini" href="${escapeHtml(v.urlPdfView)}" target="_blank" style="text-decoration:none;">👁️ Drive</a>` : ''}
          <button type="button" class="btn-mini btn-wa-fv" data-idx="${idx}">💬 Invia Riepilogo WhatsApp</button>
          <button type="button" class="btn-mini btn-del-fv" data-idx="${idx}">🗑️</button>
        </div>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('.btn-wa-fv').forEach((b) => {
      b.addEventListener('click', () => {
        const v = items[Number(b.dataset.idx)];
        if (!v) return;
        const msg =
          `Gentile ${v.nome}, confermiamo il Foglio Visita del ${v.data} alle ${v.ora} per l'immobile: ${v.immobile}.\n` +
          (v.urlPdf ? `📄 PDF Certificato: ${v.urlPdf}\n` : '') +
          (v.otpVerified ? `🔐 OTP (${v.otpChannel || 'OTP'}): ${v.otpVerifiedAt || ''}\n` : '') +
          (v.pdfSha256 ? `🛡️ SHA-256: ${String(v.pdfSha256).slice(0, 16)}...\n` : '') +
          (v.note ? `Note: ${v.note}\n` : '') +
          `— Immobiliare Giancani`;
        if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function') {
          window.GiancaniNative.openWhatsAppShare(v.telefono || '', msg);
          return;
        }
        const tel = String(v.telefono || '').replace(/\D/g, '');
        const url = tel
          ? `https://wa.me/${tel.startsWith('39') ? tel : '39' + tel}?text=${encodeURIComponent(msg)}`
          : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(url, '_blank');
      });
    });

    listEl.querySelectorAll('.btn-del-fv').forEach((b) => {
      b.addEventListener('click', () => {
        items.splice(Number(b.dataset.idx), 1);
        localStorage.setItem(STORAGE_FOGLI_VISITA, JSON.stringify(items));
        caricaLista();
      });
    });
  };

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = document.getElementById('fvNome')?.value.trim();
    const dataNascita = document.getElementById('fvDataNascita')?.value.trim() || '';
    const luogoNascita = document.getElementById('fvLuogoNascita')?.value.trim() || '';
    const sesso = document.getElementById('fvSesso')?.value || 'M';
    const resVia = document.getElementById('fvResidenzaVia')?.value.trim() || '';
    const resNum = document.getElementById('fvResidenzaNum')?.value.trim() || '';
    const resLuogo = document.getElementById('fvResidenzaLuogo')?.value.trim() || '';
    const indirizzoParte = [resVia, resNum ? ('n. ' + resNum) : ''].filter(Boolean).join(' ');
    const residenza = [indirizzoParte, resLuogo].filter(Boolean).join(', ');
    const telefono = document.getElementById('fvTelefono')?.value.trim();
    const email = document.getElementById('fvEmail')?.value.trim();
    const cf = document.getElementById('fvCf')?.value.trim().toUpperCase();
    const immobile = normalizzaMetriQuadri(document.getElementById('fvImmobile')?.value.trim());
    const data = document.getElementById('fvData')?.value;
    const ora = document.getElementById('fvOra')?.value;
    const note = normalizzaMetriQuadri(document.getElementById('fvNote')?.value.trim());

    if (!nome || !immobile) {
      alert('Inserisci almeno Nome Visitatore e Immobile. — Immobiliare Giancani');
      return;
    }
    if (telefono && !fvOtpState.verified) {
      const okProceed = confirm('⚠️ L’OTP di questo cliente non è ancora stato verificato. Vuoi generare comunque il PDF segnalato come "NON VERIFICATO VIA OTP"?');
      if (!okProceed) return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Generazione PDF & SHA-256...';
    }

    let gpsCoord = '';
    try {
      if (navigator.geolocation) {
        gpsCoord = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (p) => resolve(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`),
            () => resolve(''),
            { timeout: 3000 }
          );
        });
      }
    } catch (_) {}

    const record = {
      id: Date.now(),
      nome,
      dataNascita,
      luogoNascita,
      sesso,
      residenza,
      telefono,
      email,
      cf,
      immobile,
      data,
      ora,
      note,
      gpsCoordinata: gpsCoord,
      otpVerified: fvOtpState.verified,
      otpSentAt: fvOtpState.sentAt,
      otpVerifiedAt: fvOtpState.verifiedAt,
      otpChannel: fvOtpState.channel,
      otpToken: fvOtpState.token,
      firmato: hasSigned,
      firmaDataUrl: hasSigned && canvas ? canvas.toDataURL('image/png') : ''
    };

    let serverErrMsg = '';
    try {
      const resServer = await callGasVisitaRpc('salvaFoglioVisitaRapido', [record]);
      if (resServer && resServer.successo) {
        record.urlPdf = resServer.urlPdf || resServer.urlPdfCliente || '';
        record.urlPdfView = resServer.urlPdfView || '';
        record.drivePath = resServer.drivePath || 'Google Drive / 📁 ARCHIVIO_VISITE_GIANCANI';
        record.tokenRif = resServer.tokenRif || '';
        record.pdfSha256 = resServer.pdfSha256 || '';
        record.emailCopiaInviate = resServer.emailCopiaInviate || 0;
        record.waShareUrl = resServer.waShareUrl || '';
      } else {
        serverErrMsg = (resServer && (resServer.errore || resServer.messaggio)) || 'Generazione PDF non riuscita';
      }
    } catch (errSrv) {
      serverErrMsg = errSrv?.message || 'Errore connessione server Apps Script';
      console.warn('Sync server salvaFoglioVisitaRapido:', errSrv);
    }

    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(STORAGE_FOGLI_VISITA) || '[]');
    } catch (_) {
      items = [];
    }
    items.unshift(record);
    localStorage.setItem(STORAGE_FOGLI_VISITA, JSON.stringify(items.slice(0, 50)));

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '💾 Salva Foglio Visita';
    }

    if (!record.urlPdf) {
      caricaLista();
      alert(`⚠️ Foglio salvato sul dispositivo ma il PDF su server ha dato errore:\n${serverErrMsg}\n— Immobiliare Giancani`);
      return;
    }

    const shareMsgWa =
      `🏡 *IMMOBILIARE GIANCANI*\n\n` +
      `Gentile *${record.nome}*,\n` +
      `ecco il Foglio Visita certificato (${record.tokenRif || '-'}) del ${record.data} alle ${record.ora} per: ${record.immobile}.\n` +
      `📄 Scarica PDF: ${record.urlPdf}\n` +
      (record.otpVerified ? `🔐 OTP (${record.otpChannel || 'OTP'}): ${record.otpVerifiedAt || ''}\n` : '') +
      (record.pdfSha256 ? `🛡️ SHA-256: ${String(record.pdfSha256).slice(0, 16)}...\n` : '') +
      `\n— Immobiliare Giancani`;
    const telWa = String(record.telefono || '').replace(/\D/g, '');
    const waFinalUrl = record.waShareUrl || (telWa ? `https://wa.me/${telWa.startsWith('39') ? telWa : '39' + telWa}?text=${encodeURIComponent(shareMsgWa)}` : `https://wa.me/?text=${encodeURIComponent(shareMsgWa)}`);
    const apriWaSubito = () => {
      if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function') {
        window.GiancaniNative.openWhatsAppShare(record.telefono || '', shareMsgWa);
      } else {
        window.open(waFinalUrl, '_blank');
      }
    };

    form.reset();
    cfEditedManually = false;
    ocrBelfioreHint = '';
    if (scanStatusEl) scanStatusEl.style.display = 'none';
    if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
    if (canvas) {
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      hasSigned = false;
    }
    resetFvOtpState();
    caricaLista();

    const resBox = document.getElementById('fvResultBox');
    const resMeta = document.getElementById('fvResultMeta');
    const resDl = document.getElementById('fvResDownloadLink');
    const resView = document.getElementById('fvResViewLink');
    const resWa = document.getElementById('fvResWaBtn');
    if (resBox && resMeta) {
      resMeta.innerHTML =
        `<strong>Rif:</strong> ${escapeHtml(record.tokenRif || '-')}<br>` +
        `<strong>Archivio:</strong> ${escapeHtml(record.drivePath || 'Google Drive / 📁 ARCHIVIO_VISITE_GIANCANI')}<br>` +
        `<strong>SHA-256:</strong> ${escapeHtml(String(record.pdfSha256 || '').slice(0, 20))}...` +
        (record.emailCopiaInviate ? `<br>📧 Copia PDF inviata via Email (${record.emailCopiaInviate})` : '');
      if (resDl) resDl.href = record.urlPdf;
      if (resView) resView.href = record.urlPdfView || record.urlPdf;
      if (resWa) {
        resWa.onclick = apriWaSubito;
      }
      resBox.style.display = 'block';
      resBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    apriWaSubito();
  });

  caricaLista();
}

export function initSimulatoreMutuoWidget() {
  const prezzoEl = document.getElementById('mutuoPrezzo');
  const ltvEl = document.getElementById('mutuoLtv');
  const anniEl = document.getElementById('mutuoAnni');
  const tanEl = document.getElementById('mutuoTan');
  const outRata = document.getElementById('mutuoRataOut');
  const outImp = document.getElementById('mutuoImportoOut');
  const outTot = document.getElementById('mutuoTotaleOut');
  if (!prezzoEl || !outRata) return;

  const calcola = () => {
    const prezzo = Math.max(10000, Number(prezzoEl.value) || 150000);
    const ltv = Math.min(100, Math.max(10, Number(ltvEl?.value) || 80));
    const anni = Math.min(40, Math.max(5, Number(anniEl?.value) || 25));
    const tan = Math.max(0.1, Number(tanEl?.value) || 3.4);

    const capitale = prezzo * (ltv / 100);
    const i = tan / 100 / 12;
    const n = anni * 12;
    const rata = (capitale * i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1);
    const totale = rata * n;

    outRata.textContent = `${Math.round(rata).toLocaleString('it-IT')} € / mese`;
    if (outImp) outImp.textContent = `${Math.round(capitale).toLocaleString('it-IT')} € (${ltv}%)`;
    if (outTot) outTot.textContent = `${Math.round(totale).toLocaleString('it-IT')} €`;
  };

  [prezzoEl, ltvEl, anniEl, tanEl].forEach((el) => el?.addEventListener('input', calcola));
  calcola();
}

export function initAgendaGiornoWidget() {
  const form = document.getElementById('agendaQuickForm');
  const listEl = document.getElementById('agendaListContainer');
  if (!listEl) return;

  const carica = () => {
    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(STORAGE_AGENDA_GIORNO) || '[]');
    } catch (_) {
      items = [];
    }
    if (!items.length) {
      items = [
        { id: 1, ora: '09:30', titolo: 'Controllo nuovi annunci privati e senza recapiti', cat: 'Cacciatori', done: false },
        { id: 2, ora: '11:00', titolo: 'Visita immobile 120 metri quadri con Foglio Visita', cat: 'Visita', done: false },
        { id: 3, ora: '19:00', titolo: 'Diretta Live Facebook & YouTube 24H DarIA', cat: 'Diretta', done: false }
      ];
      localStorage.setItem(STORAGE_AGENDA_GIORNO, JSON.stringify(items));
    }

    listEl.innerHTML = items
      .map(
        (it, idx) => `
      <div class="agenda-item ${it.done ? 'done' : ''}">
        <button type="button" class="agenda-check" data-idx="${idx}">${it.done ? '✅' : '⬜'}</button>
        <div class="agenda-info">
          <div class="agenda-meta"><span>🕒 ${escapeHtml(it.ora)}</span> • <span class="agenda-cat">${escapeHtml(it.cat)}</span></div>
          <div class="agenda-title">${escapeHtml(it.titolo)}</div>
        </div>
        <button type="button" class="agenda-del" data-idx="${idx}">✕</button>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('.agenda-check').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.idx);
        items[i].done = !items[i].done;
        localStorage.setItem(STORAGE_AGENDA_GIORNO, JSON.stringify(items));
        carica();
      });
    });

    listEl.querySelectorAll('.agenda-del').forEach((b) => {
      b.addEventListener('click', () => {
        items.splice(Number(b.dataset.idx), 1);
        localStorage.setItem(STORAGE_AGENDA_GIORNO, JSON.stringify(items));
        carica();
      });
    });
  };

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const ora = document.getElementById('agOra')?.value || '10:00';
    const cat = document.getElementById('agCat')?.value || 'Visita';
    const titolo = normalizzaMetriQuadri(document.getElementById('agTitolo')?.value.trim());
    if (!titolo) return;

    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(STORAGE_AGENDA_GIORNO) || '[]');
    } catch (_) {
      items = [];
    }
    items.unshift({ id: Date.now(), ora, cat, titolo, done: false });
    localStorage.setItem(STORAGE_AGENDA_GIORNO, JSON.stringify(items));
    form.reset();
    carica();
  });

  carica();
}
