/**
 * Modulo Agenda del Giorno, Fogli Visita, Simulatore Mutuo e Lancio Moduli di Settore
 * Immobiliare Giancani App
 */

import { showToast } from './app_core.js';
import { initIncarichiAgentePanel, inviaIncaricoCorrentiAdAppCliente } from './incarichi_agente_ui.js';

const STORAGE_FOGLI_VISITA = 'giancani_fogli_visita_v1';
const STORAGE_AGENDA_GIORNO = 'giancani_agenda_giorno_v1';
export const GAS_VISITA_URL =
  'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';
const GAS_MASTER_XML_URL =
  'https://script.google.com/macros/s/AKfycbwTAyOTWpm3mNGX-DAWbZ7XOtrog52md5-P_jUEHoEhsoXCrJGj_bLClOiDvo5FKUbpWg/exec';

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

const STORAGE_FV_NATIVE_DRAFTS = 'giancani_fv_native_drafts_v1';

export function initFoglioVisitaWidget() {
  const root = document.getElementById('fvNativeRoot');
  if (!root) return;

  const dateInput = document.getElementById('fvData');
  const timeInput = document.getElementById('fvOra');
  const agenteSelect = document.getElementById('fvAgenteSelect');
  const luogoInput = document.getElementById('fvLuogoFirma');
  const noteInput = document.getElementById('fvNote');
  const syncBadge = document.getElementById('fvNativeSyncBadge');
  const clientsContainer = document.getElementById('fvClientsList');
  const rubricaContainer = document.getElementById('fvRubricaList');
  const rubricaSearchInput = document.getElementById('fvRubricaSearch');
  const selectedImmContainer = document.getElementById('fvSelectedImmList');
  const selectedImmCountEl = document.getElementById('fvSelectedImmCount');
  const gpsStatusEl = document.getElementById('fvGpsStatus');
  const listEl = document.getElementById('fvSavedList');

  const canvas = document.getElementById('fvSignCanvas');
  const modalCanvas = document.getElementById('fvSignModalCanvas');
  const modalSignWrap = document.getElementById('modalFvSignFull');
  const modalDraftsWrap = document.getElementById('modalFvDrafts');
  const otpStatusEl = document.getElementById('fvOtpStatus');
  const signBadgeInfo = document.getElementById('fvSignBadgeInfo');

  const belfioreCache = { ...BELFIORE_COMUNI_LOCAL };
  const belfiorePending = {};

  const createEmptyClient = () => ({
    nome: '',
    dataNascita: '',
    luogoNascita: '',
    sesso: 'M',
    cf: '',
    cfManual: false,
    belfioreHint: '',
    resComune: '',
    resVia: '',
    resCiv: '',
    telefono: '',
    email: ''
  });

  const fvState = {
    step: 1,
    idBozza: '',
    gpsCoordinata: '',
    clienti: [createEmptyClient()],
    immobiliSelezionati: [],
    rubricaImmobili: [],
    storicoClienti: [],
    rubricaFilter: 'tutti',
    hasSigned: false,
    cachedRemoteSign: '',
    otp: {
      verified: false,
      sentAt: '',
      verifiedAt: '',
      channel: '',
      token: '',
      pollTimer: null
    }
  };

  const todayIso = () => new Date().toISOString().slice(0, 10);
  const nowHm = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  if (dateInput && !dateInput.value) dateInput.value = todayIso();
  if (timeInput && !timeInput.value) timeInput.value = nowHm();

  // Navigazione 4 Step
  const setStep = (n) => {
    const target = Math.max(1, Math.min(4, Number(n) || 1));
    fvState.step = target;
    document.querySelectorAll('.fv-step-pane').forEach((pane) => {
      const ok = Number(pane.dataset.fvPane) === target;
      pane.style.display = ok ? 'block' : 'none';
      pane.classList.toggle('active', ok);
    });
    document.querySelectorAll('#fvStepperBar .fv-step-btn').forEach((btn) => {
      const sNum = Number(btn.dataset.fvStep);
      btn.classList.toggle('active', sNum === target);
      btn.classList.toggle('done', sNum < target);
    });
    if (target === 4) {
      syncStep4ResidenceFromClient0();
      const c0 = fvState.clienti[0] || {};
      if (String(c0.telefono || '').replace(/\D/g, '').length >= 8 && !fvState.otp.verified && !fvState.otp.token) {
        setTimeout(() => {
          if (!fvState.otp.verified && !fvState.otp.token) {
            document.getElementById('btnFvOtpLink')?.click();
          }
        }, 80);
      }
    }
  };

  document.querySelectorAll('[data-fv-step]').forEach((b) => {
    b.addEventListener('click', () => setStep(b.dataset.fvStep));
  });
  document.querySelectorAll('[data-fv-go]').forEach((b) => {
    b.addEventListener('click', () => setStep(b.dataset.fvGo));
  });

  // Residenza cliente 1 sincronizzata tra Step 2 e Step 4
  const syncStep4ResidenceFromClient0 = () => {
    const c0 = fvState.clienti[0] || {};
    const cEl = document.getElementById('fvStep4ResComune');
    const vEl = document.getElementById('fvStep4ResVia');
    const nEl = document.getElementById('fvStep4ResCiv');
    if (cEl) cEl.value = c0.resComune || '';
    if (vEl) vEl.value = c0.resVia || '';
    if (nEl) nEl.value = c0.resCiv || '';
  };

  const syncClient0ResidenceFromStep4 = () => {
    if (!fvState.clienti[0]) fvState.clienti[0] = createEmptyClient();
    const c0 = fvState.clienti[0];
    const cEl = document.getElementById('fvStep4ResComune');
    const vEl = document.getElementById('fvStep4ResVia');
    const nEl = document.getElementById('fvStep4ResCiv');
    if (cEl) c0.resComune = cEl.value;
    if (vEl) c0.resVia = vEl.value;
    if (nEl) c0.resCiv = nEl.value;
    const step2Com = clientsContainer?.querySelector('[data-cli-idx="0"][data-cli-field="resComune"]');
    const step2Via = clientsContainer?.querySelector('[data-cli-idx="0"][data-cli-field="resVia"]');
    const step2Civ = clientsContainer?.querySelector('[data-cli-idx="0"][data-cli-field="resCiv"]');
    if (step2Com) step2Com.value = c0.resComune;
    if (step2Via) step2Via.value = c0.resVia;
    if (step2Civ) step2Civ.value = c0.resCiv;
  };

  ['fvStep4ResComune', 'fvStep4ResVia', 'fvStep4ResCiv'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', syncClient0ResidenceFromStep4);
  });

  const buildCombinedResidence = (c) => {
    const via = String(c?.resVia || '').trim();
    const civ = String(c?.resCiv || '').trim();
    const com = String(c?.resComune || '').trim();
    const addr = [via, civ ? `n. ${civ}` : ''].filter(Boolean).join(' ');
    return [addr, com].filter(Boolean).join(', ');
  };

  // Auto CF per singolo visitatore
  const calcolaCfCliente = async (idx, silent = true) => {
    const c = fvState.clienti[idx];
    if (!c) return;
    const nome = String(c.nome || '').trim();
    const dataN = String(c.dataNascita || '').trim();
    const luogo = String(c.luogoNascita || '').trim().toUpperCase();
    const sesso = c.sesso || 'M';
    if (!nome || !dataN || !luogo) {
      if (!silent) alert('Inserisci Cognome e Nome, Data di Nascita e Luogo di Nascita. — Immobiliare Giancani');
      return;
    }
    if (nome.split(/\s+/).filter(Boolean).length < 2 && silent) return;

    const luogoClean = luogo.replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, '').replace(/\s+/g, ' ').trim();
    const luogoAscii = luogoClean.normalize ? luogoClean.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : luogoClean;
    let bel = belfioreCache[luogoAscii] || belfioreCache[luogoClean] || (/^[A-Z]\d{3}$/.test(c.belfioreHint || '') ? c.belfioreHint : '');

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

    const cfCalc = _calcolaCodiceFiscaleRapido(nome, dataN, sesso, bel);
    if (cfCalc) {
      c.cf = cfCalc;
      c.cfManual = false;
      const cfEl = clientsContainer?.querySelector(`[data-cli-idx="${idx}"][data-cli-field="cf"]`);
      if (cfEl) {
        cfEl.value = cfCalc;
        cfEl.style.borderColor = '#10b981';
      }
    }
  };

  // Scan OCR Documento su Drive + Auto Compilazione
  const scanDocumentoCliente = (idx, fileInput) => {
    const file = fileInput?.files?.[0];
    if (!file || !fvState.clienti[idx]) return;
    const statusEl = clientsContainer?.querySelector(`[data-cli-ocr-status="${idx}"]`);
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = '⏳ DarIA Scanner — Lettura OCR documento in corso...';
      statusEl.style.color = '#1d4ed8';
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
          const res = await callGasVisitaRpc('processaFotoCartaIdentita', [b64, `cli_${idx + 1}`, file.name || 'documento.jpg']);
          const c = fvState.clienti[idx];
          if (res && res.successo && res.ocrSuccesso) {
            if (res.nome) c.nome = res.nome;
            if (res.dataNascita) c.dataNascita = res.dataNascita;
            if (res.luogoNascita) c.luogoNascita = res.luogoNascita;
            if (res.sesso) c.sesso = res.sesso;
            c.belfioreHint = String(res.belfiore || '').toUpperCase().trim();
            if (res.residenza) {
              const sp = _suddividiResidenzaTesto(res.residenza);
              c.resVia = sp.via;
              c.resCiv = sp.num;
              if (sp.luogo) c.resComune = sp.luogo;
            }
            const cfPulito = String(res.cf || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (cfPulito.length === 16) {
              c.cf = cfPulito;
              c.cfManual = false;
            }
            renderClients();
            if (!c.cf || c.cf.length !== 16) {
              await calcolaCfCliente(idx, true);
            }
            if (idx === 0) syncStep4ResidenceFromClient0();
            const postSt = clientsContainer?.querySelector(`[data-cli-ocr-status="${idx}"]`);
            if (postSt) {
              postSt.style.display = 'block';
              postSt.textContent = res.googlePhotosUrl
                ? '✅ Estratto via Bot e salvato su Google Foto + Drive! Controlla il CF.'
                : '✅ Estratto via Bot e salvato su Drive! Controlla il CF.';
              postSt.style.color = '#059669';
            }
          } else if (statusEl) {
            statusEl.textContent = '⚠️ Foto salvata su Drive: completa manualmente eventuali campi mancanti.';
            statusEl.style.color = '#b45309';
          }
        } catch (err) {
          if (statusEl) {
            statusEl.textContent = '❌ Errore lettura documento: ' + (err?.message || err);
            statusEl.style.color = '#dc2626';
          }
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Render Cards Visitatori (Step 2)
  const renderClients = () => {
    if (!clientsContainer) return;
    clientsContainer.innerHTML = fvState.clienti.map((c, idx) => `
      <div class="fv-client-card" data-client-card="${idx}">
        <div class="fv-client-card-head">
          <strong style="font-size:13.5px;color:#0f172a;">👤 Visitatore ${idx + 1}${idx === 0 ? ' (Firmatario Principale)' : ''}</strong>
          ${idx > 0 ? `<button type="button" class="btn btn-danger btn-sm" style="width:auto;" data-cli-remove="${idx}">🗑️ Rimuovi</button>` : ''}
        </div>

        <div class="fv-ocr-row">
          <label class="fv-ocr-label">
            📷 Foto Documento (OCR)
            <input type="file" accept="image/*" capture="environment" data-cli-ocr="cam" data-cli-idx="${idx}">
          </label>
          <label class="fv-ocr-label" style="background:#fef3c7;border-color:#f59e0b;color:#92400e;">
            🖼️ Galleria Documento
            <input type="file" accept="image/*" data-cli-ocr="gal" data-cli-idx="${idx}">
          </label>
        </div>
        <div data-cli-ocr-status="${idx}" style="display:none;font-size:11.5px;font-weight:700;margin-bottom:8px;"></div>

        <div style="margin-bottom:8px;">
          <input type="text" placeholder="🔍 Cerca visitatore già registrato in Storico / Rubrica..." data-cli-search="${idx}" style="font-size:12px;">
          <div class="fv-client-suggest" data-cli-suggest="${idx}" style="display:none;"></div>
        </div>

        <div class="grid-2">
          <div>
            <label>Cognome e Nome *</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="nome" value="${escapeHtml(c.nome)}" placeholder="Es. Rossi Mario">
          </div>
          <div>
            <label>Telefono WhatsApp / SMS ${idx === 0 ? '*' : ''}</label>
            <input type="tel" data-cli-idx="${idx}" data-cli-field="telefono" value="${escapeHtml(c.telefono)}" placeholder="+39 320 000 0000">
          </div>
          <div>
            <label>Data di Nascita (GG/MM/AAAA)</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="dataNascita" value="${escapeHtml(c.dataNascita)}" placeholder="15/05/1980">
          </div>
          <div>
            <label>Luogo di Nascita (Comune)</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="luogoNascita" value="${escapeHtml(c.luogoNascita)}" placeholder="Agrigento">
          </div>
          <div>
            <label>Sesso</label>
            <select data-cli-idx="${idx}" data-cli-field="sesso">
              <option value="M" ${c.sesso !== 'F' ? 'selected' : ''}>M (Uomo)</option>
              <option value="F" ${c.sesso === 'F' ? 'selected' : ''}>F (Donna)</option>
            </select>
          </div>
          <div>
            <label>Codice Fiscale</label>
            <div style="display:flex;gap:6px;">
              <input type="text" maxlength="16" style="text-transform:uppercase;flex:1;" data-cli-idx="${idx}" data-cli-field="cf" value="${escapeHtml(c.cf)}" placeholder="RSSMRA80E15A089K">
              <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-cli-calccf="${idx}">🔄 CF</button>
            </div>
          </div>
          <div>
            <label>Residenza — Comune / Città</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="resComune" value="${escapeHtml(c.resComune)}" placeholder="Favara (AG)">
          </div>
          <div>
            <label>Residenza — Via / Piazza</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="resVia" value="${escapeHtml(c.resVia)}" placeholder="Corso Vittorio Veneto">
          </div>
          <div>
            <label>Residenza — N° Civico</label>
            <input type="text" data-cli-idx="${idx}" data-cli-field="resCiv" value="${escapeHtml(c.resCiv)}" placeholder="151">
          </div>
          <div>
            <label>Email (opzionale)</label>
            <input type="email" data-cli-idx="${idx}" data-cli-field="email" value="${escapeHtml(c.email)}" placeholder="cliente@email.it">
          </div>
        </div>
      </div>
    `).join('');

    let cfDebouncers = {};
    clientsContainer.querySelectorAll('[data-cli-field]').forEach((el) => {
      const idx = Number(el.dataset.cliIdx);
      const field = el.dataset.cliField;
      const onChangeHandler = () => {
        const cli = fvState.clienti[idx];
        if (!cli) return;
        cli[field] = field === 'cf' ? el.value.toUpperCase() : el.value;
        if (field === 'cf') cli.cfManual = !!el.value.trim();
        if (field === 'luogoNascita') cli.belfioreHint = '';
        if (idx === 0 && (field === 'resComune' || field === 'resVia' || field === 'resCiv')) {
          syncStep4ResidenceFromClient0();
        }
        if (!cli.cfManual && (field === 'nome' || field === 'dataNascita' || field === 'luogoNascita' || field === 'sesso')) {
          clearTimeout(cfDebouncers[idx]);
          cfDebouncers[idx] = setTimeout(() => calcolaCfCliente(idx, true), 380);
        }
      };
      el.addEventListener('input', onChangeHandler);
      el.addEventListener('change', onChangeHandler);
    });

    clientsContainer.querySelectorAll('[data-cli-calccf]').forEach((btn) => {
      btn.addEventListener('click', () => calcolaCfCliente(Number(btn.dataset.cliCalccf), false));
    });

    clientsContainer.querySelectorAll('[data-cli-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.cliRemove);
        if (fvState.clienti.length > 1) {
          fvState.clienti.splice(idx, 1);
          renderClients();
        }
      });
    });

    clientsContainer.querySelectorAll('[data-cli-ocr]').forEach((inp) => {
      inp.addEventListener('change', (e) => scanDocumentoCliente(Number(inp.dataset.cliIdx), e.target));
    });

    let searchDebouncers = {};
    clientsContainer.querySelectorAll('[data-cli-search]').forEach((inp) => {
      const idx = Number(inp.dataset.cliSearch);
      const box = clientsContainer.querySelector(`[data-cli-suggest="${idx}"]`);
      const renderSuggest = (matches) => {
        if (!box) return;
        if (!matches.length) {
          box.style.display = 'none';
          box.innerHTML = '';
          return;
        }
        box.style.display = 'block';
        box.innerHTML = matches.slice(0, 8).map((m, mi) => `
          <div class="fv-client-suggest-item" data-sug-idx="${mi}">
            <strong>${escapeHtml(m.nome || '')}</strong>
            ${m.telefono ? ` • 📞 ${escapeHtml(m.telefono)}` : ''}
            ${m.cf ? ` • ${escapeHtml(m.cf)}` : ''}
            ${m.residenza ? `<br><small class="muted">📍 ${escapeHtml(m.residenza)}</small>` : ''}
          </div>
        `).join('');
        box.querySelectorAll('.fv-client-suggest-item').forEach((row) => {
          row.addEventListener('click', () => {
            const pick = matches[Number(row.dataset.sugIdx)];
            if (!pick) return;
            const c = fvState.clienti[idx];
            c.nome = pick.nome || '';
            c.telefono = pick.telefono || c.telefono || '';
            c.dataNascita = pick.dataNascita || c.dataNascita || '';
            c.luogoNascita = pick.luogoNascita || c.luogoNascita || '';
            c.sesso = pick.sesso || c.sesso || 'M';
            c.cf = pick.cf || c.cf || '';
            c.cfManual = !!c.cf;
            if (pick.residenza) {
              const sp = _suddividiResidenzaTesto(pick.residenza);
              c.resVia = sp.via;
              c.resCiv = sp.num;
              c.resComune = sp.luogo || c.resComune;
            }
            box.style.display = 'none';
            renderClients();
            if (idx === 0) syncStep4ResidenceFromClient0();
          });
        });
      };

      inp.addEventListener('input', () => {
        const q = inp.value.trim().toLowerCase();
        if (q.length < 2) {
          renderSuggest([]);
          return;
        }
        const localMatches = fvState.storicoClienti.filter((cl) =>
          `${cl.nome} ${cl.telefono} ${cl.cf} ${cl.residenza}`.toLowerCase().includes(q)
        );
        renderSuggest(localMatches);
        clearTimeout(searchDebouncers[idx]);
        searchDebouncers[idx] = setTimeout(async () => {
          try {
            const remote = await callGasVisitaRpc('cercaClienteNelRegistroVisites', [inp.value.trim()]);
            if (Array.isArray(remote) && remote.length) {
              const merged = [...remote, ...localMatches];
              const seen = new Set();
              const dedup = merged.filter((it) => {
                const key = `${it.nome || ''}_${it.cf || ''}_${it.telefono || ''}`.toUpperCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              });
              renderSuggest(dedup);
            }
          } catch (_) {}
        }, 350);
      });
    });
  };

  document.getElementById('btnFvAddClient')?.addEventListener('click', () => {
    if (fvState.clienti.length >= 4) {
      alert('Puoi aggiungere fino a 4 visitatori per ogni Foglio Visita. — Immobiliare Giancani');
      return;
    }
    fvState.clienti.push(createEmptyClient());
    renderClients();
  });

  // Render Immobili Selezionati (Step 3)
  const renderSelectedImmobili = () => {
    if (selectedImmCountEl) selectedImmCountEl.textContent = String(fvState.immobiliSelezionati.length);
    if (!selectedImmContainer) return;
    if (!fvState.immobiliSelezionati.length) {
      selectedImmContainer.innerHTML = '<div class="muted-empty">Seleziona almeno 1 immobile dalla Galleria/Rubrica sotto oppure aggiungilo manualmente.</div>';
      return;
    }
    selectedImmContainer.innerHTML = fvState.immobiliSelezionati.map((m, idx) => `
      <div class="fv-selected-imm-item">
        <div style="flex:1;min-width:0;">
          <strong>${idx + 1}. ${escapeHtml(normalizzaMetriQuadri(m.tipo || 'Immobile'))}</strong>
          <div class="muted" style="font-size:11px;">
            📍 ${escapeHtml(m.citta || 'Favara')}${m.via ? ` • ${escapeHtml(normalizzaMetriQuadri(m.via))}` : ''}
            ${m.prezzo ? ` • 💰 ${escapeHtml(m.prezzo)}` : ''}
            ${m.incarico ? ` • 🔑 ${escapeHtml(m.incarico)}` : ''}
          </div>
        </div>
        <button type="button" class="btn btn-danger btn-sm" style="width:auto;" data-sel-imm-del="${idx}">✕</button>
      </div>
    `).join('');
    selectedImmContainer.querySelectorAll('[data-sel-imm-del]').forEach((b) => {
      b.addEventListener('click', () => {
        fvState.immobiliSelezionati.splice(Number(b.dataset.selImmDel), 1);
        renderSelectedImmobili();
      });
    });
  };

  const addImmobileToVisit = (imm) => {
    if (fvState.immobiliSelezionati.length >= 12) {
      alert('Puoi inserire al massimo 12 immobili in un unico Foglio Visita. — Immobiliare Giancani');
      return;
    }
    fvState.immobiliSelezionati.push({
      tipo: normalizzaMetriQuadri(imm.tipo || 'Immobile'),
      citta: String(imm.citta || 'Favara').trim(),
      via: normalizzaMetriQuadri(imm.via || imm.tipo || ''),
      prezzo: String(imm.prezzo || 'Trattativa Riservata').trim(),
      incarico: String(imm.incarico || '').trim(),
      descrizione: normalizzaMetriQuadri(imm.descrizione || imm.via || imm.tipo || '')
    });
    renderSelectedImmobili();
  };

  document.getElementById('btnFvClearSelectedImm')?.addEventListener('click', () => {
    fvState.immobiliSelezionati = [];
    renderSelectedImmobili();
  });

  // Render Rubrica & Galleria Live (Step 3)
  const renderRubricaImmobili = () => {
    if (!rubricaContainer) return;
    const q = (rubricaSearchInput?.value || '').trim().toLowerCase();
    let list = fvState.rubricaImmobili.slice();
    if (fvState.rubricaFilter === 'galleria') {
      list = list.filter((im) => Number(im.fotoCount || 0) > 0 || im.fonte === 'GALLERIA_SHEET' || im.fonte === 'XML & SHEET');
    }
    if (q) {
      list = list.filter((im) =>
        `${im.tipo} ${im.citta} ${im.via} ${im.prezzo} ${im.incarico} ${im.descrizione}`.toLowerCase().includes(q)
      );
    }
    if (!list.length) {
      rubricaContainer.innerHTML = '<div class="muted-empty">Nessun immobile trovato in Galleria/Rubrica con questo filtro.</div>';
      return;
    }
    rubricaContainer.innerHTML = list.slice(0, 60).map((im, idx) => `
      <div class="fv-rubrica-card" data-rub-idx="${idx}">
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:800;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${im.fotoCount > 0 ? '📸 ' : '🏠 '}${escapeHtml(normalizzaMetriQuadri(im.tipo || im.via))}
          </div>
          <div class="muted" style="font-size:11px;">
            📍 ${escapeHtml(im.citta || 'Favara')} • 💰 ${escapeHtml(im.prezzo || 'Trattativa')}
            ${im.fotoCount > 0 ? ` • 🖼️ ${im.fotoCount} foto` : ''}
            ${im.fonte ? ` • ${escapeHtml(im.fonte)}` : ''}
          </div>
        </div>
        <span class="btn btn-cyan btn-sm" style="width:auto;pointer-events:none;">➕ Aggiungi</span>
      </div>
    `).join('');
    rubricaContainer.querySelectorAll('.fv-rubrica-card').forEach((card) => {
      card.addEventListener('click', () => {
        const picked = list[Number(card.dataset.rubIdx)];
        if (picked) addImmobileToVisit(picked);
      });
    });
  };

  rubricaSearchInput?.addEventListener('input', renderRubricaImmobili);
  document.querySelectorAll('[data-fv-imm-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fvState.rubricaFilter = btn.dataset.fvImmFilter || 'tutti';
      document.querySelectorAll('[data-fv-imm-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderRubricaImmobili();
    });
  });

  // Form Guidato Inserimento Manuale + Box Auto check
  const manTipoEl = document.getElementById('fvManTipo');
  const manBoxWrap = document.getElementById('fvManBoxWrap');
  const manHasBoxEl = document.getElementById('fvManHasBox');
  const toggleBoxVisibility = () => {
    if (manBoxWrap) manBoxWrap.style.display = manTipoEl?.value === 'Appartamento' ? 'flex' : 'none';
  };
  manTipoEl?.addEventListener('change', toggleBoxVisibility);
  toggleBoxVisibility();

  document.getElementById('btnFvAddManualImm')?.addEventListener('click', () => {
    const tipoBase = manTipoEl?.value || 'Appartamento';
    const hasBox = tipoBase === 'Appartamento' && !!manHasBoxEl?.checked;
    const mqRaw = normalizzaMetriQuadri(document.getElementById('fvManMq')?.value.trim() || '');
    const citta = document.getElementById('fvManCitta')?.value.trim() || 'Favara';
    const via = normalizzaMetriQuadri(document.getElementById('fvManVia')?.value.trim() || '');
    const prezzo = document.getElementById('fvManPrezzo')?.value.trim() || 'Trattativa Riservata';
    const incarico = document.getElementById('fvManIncarico')?.value.trim() || 'VISITA DIRETTA';

    const tipoDesc = [tipoBase + (hasBox ? ' con Box Auto' : ''), mqRaw].filter(Boolean).join(' • ');
    addImmobileToVisit({
      tipo: tipoDesc,
      citta,
      via: via || tipoDesc,
      prezzo,
      incarico
    });
    if (document.getElementById('fvManMq')) document.getElementById('fvManMq').value = '';
    if (document.getElementById('fvManVia')) document.getElementById('fvManVia').value = '';
    if (document.getElementById('fvManPrezzo')) document.getElementById('fvManPrezzo').value = '';
    if (document.getElementById('fvManIncarico')) document.getElementById('fvManIncarico').value = '';
    if (manHasBoxEl) manHasBoxEl.checked = false;
  });

  // GPS Rilevamento
  const detectGpsNow = () => {
    if (!navigator.geolocation) {
      if (gpsStatusEl) gpsStatusEl.textContent = 'GPS non supportato su questo dispositivo.';
      return Promise.resolve('');
    }
    if (gpsStatusEl) gpsStatusEl.textContent = '📡 Rilevamento coordinate GPS in corso...';
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coord = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
          fvState.gpsCoordinata = coord;
          if (gpsStatusEl) gpsStatusEl.textContent = `✅ GPS Acquisito: ${coord}`;
          resolve(coord);
        },
        () => {
          if (gpsStatusEl) gpsStatusEl.textContent = '⚠️ GPS non disponibile (controlla permessi posizione).';
          resolve(fvState.gpsCoordinata || '');
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    });
  };
  document.getElementById('btnFvDetectGps')?.addEventListener('click', () => detectGpsNow());

  // Caricamento Parallelo Rubrica Galleria + Storico Clienti
  const loadInitialData = async () => {
    if (syncBadge) syncBadge.textContent = '⏳ Aggiornamento immobili Galleria/Rubrica & storico clienti...';
    const seen = new Set();
    const collectedImm = [];
    const pushUniqueImm = (obj) => {
      if (!obj) return;
      const tipo = normalizzaMetriQuadri(String(obj.tipo || obj.via || '').trim());
      const via = normalizzaMetriQuadri(String(obj.via || obj.tipo || '').trim());
      if (!tipo && !via) return;
      const key = `${tipo}_${via}_${obj.citta || ''}`.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key || seen.has(key)) return;
      seen.add(key);
      collectedImm.push({
        tipo: tipo || via,
        citta: String(obj.citta || 'Favara').trim(),
        via: via || tipo,
        prezzo: String(obj.prezzo || 'Trattativa Riservata').trim(),
        incarico: String(obj.incarico || '').trim(),
        fotoCount: Number(obj.fotoCount || 0),
        fonte: obj.fonte || 'RUBRICA',
        descrizione: normalizzaMetriQuadri(obj.descrizione || via || tipo)
      });
    };

    try {
      const [resInit, resXml] = await Promise.all([
        callGasVisitaRpc('ottieniDatiInizialiVisita', []).catch(() => null),
        fetch(`${GAS_MASTER_XML_URL}?action=get_stato_immobili_xml&ts=${Date.now()}`).then((r) => r.json()).catch(() => null)
      ]);

      if (resXml && Array.isArray(resXml.immobili)) {
        resXml.immobili.forEach((im) => {
          const tn = String(im.tabName || '');
          if (!tn || tn === 'REPORT_48H_BOT' || tn.startsWith('Test_')) return;
          const clean = normalizzaMetriQuadri(im.cleanName || tn.replace(/_/g, ' ').trim());
          const mqTxt = im.metriQuadri ? ` • ${normalizzaMetriQuadri(im.metriQuadri)}` : '';
          pushUniqueImm({
            tipo: clean + mqTxt,
            citta: im.zona || 'Favara',
            via: clean,
            prezzo: im.prezzo || 'Trattativa Riservata',
            incarico: `${im.xmlOk ? 'ONLINE XML' : 'GALLERIA'}${im.numeroFoto ? ` • ${im.numeroFoto} foto` : ''}`,
            fotoCount: Number(im.numeroFoto || 0),
            fonte: im.numeroFoto > 0 ? 'GALLERIA_SHEET' : (im.xmlOk ? 'XML & SHEET' : 'RUBRICA SHEET'),
            descrizione: clean + mqTxt
          });
        });
      }

      if (resInit && Array.isArray(resInit.immobili)) {
        resInit.immobili.forEach((im) => pushUniqueImm(im));
      }
      if (resInit && Array.isArray(resInit.clienti)) {
        fvState.storicoClienti = resInit.clienti;
      }

      fvState.rubricaImmobili = collectedImm;
      renderRubricaImmobili();
      if (syncBadge) {
        const fotoCount = collectedImm.filter((x) => Number(x.fotoCount || 0) > 0).length;
        syncBadge.textContent = `✅ Pronti ${collectedImm.length} immobili (${fotoCount} in Galleria con foto) • ${fvState.storicoClienti.length} clienti in storico — Immobiliare Giancani`;
        syncBadge.style.background = '#ecfdf5';
        syncBadge.style.color = '#065f46';
        syncBadge.style.borderColor = '#a7f3d0';
      }
    } catch (err) {
      if (syncBadge) {
        syncBadge.textContent = '⚠️ Modalità offline: puoi inserire comunque immobili manualmente o da bozze.';
        syncBadge.style.background = '#fffbeb';
        syncBadge.style.color = '#92400e';
      }
    }
  };
  document.getElementById('btnFvNativeRefreshData')?.addEventListener('click', loadInitialData);

  // Touch Signature Pads (Inline + Full Modal)
  const attachCanvasDrawer = (cnv, onDrawStart) => {
    if (!cnv) return;
    const ctx = cnv.getContext('2d');
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    let drawing = false;
    const getPos = (e) => {
      const rect = cnv.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return {
        x: ((pt.clientX - rect.left) * cnv.width) / rect.width,
        y: ((pt.clientY - rect.top) * cnv.height) / rect.height
      };
    };
    const start = (e) => {
      e.preventDefault();
      drawing = true;
      onDrawStart?.();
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
    const stop = () => { drawing = false; };
    cnv.addEventListener('mousedown', start);
    cnv.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    cnv.addEventListener('touchstart', start, { passive: false });
    cnv.addEventListener('touchmove', move, { passive: false });
    cnv.addEventListener('touchend', stop);
  };

  attachCanvasDrawer(canvas, () => {
    fvState.hasSigned = true;
    fvState.cachedRemoteSign = '';
    if (signBadgeInfo) signBadgeInfo.textContent = '✍️ Firma acquisita sullo schermo del dispositivo.';
  });

  let modalHasDrawn = false;
  attachCanvasDrawer(modalCanvas, () => { modalHasDrawn = true; });

  document.getElementById('btnFvClearSign')?.addEventListener('click', () => {
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    fvState.hasSigned = false;
    fvState.cachedRemoteSign = '';
    if (signBadgeInfo) signBadgeInfo.textContent = 'Firma qui sopra oppure fai firmare il cliente direttamente nel link OTP WhatsApp.';
  });

  document.getElementById('btnFvOpenSignModal')?.addEventListener('click', () => {
    if (modalCanvas) modalCanvas.getContext('2d').clearRect(0, 0, modalCanvas.width, modalCanvas.height);
    modalHasDrawn = false;
    modalSignWrap?.classList.remove('hidden');
  });
  document.getElementById('btnFvSignModalClose')?.addEventListener('click', () => modalSignWrap?.classList.add('hidden'));
  document.getElementById('btnFvSignModalClear')?.addEventListener('click', () => {
    if (modalCanvas) modalCanvas.getContext('2d').clearRect(0, 0, modalCanvas.width, modalCanvas.height);
    modalHasDrawn = false;
  });
  document.getElementById('btnFvSignModalSave')?.addEventListener('click', () => {
    if (modalHasDrawn && canvas && modalCanvas) {
      const ctxMain = canvas.getContext('2d');
      ctxMain.clearRect(0, 0, canvas.width, canvas.height);
      ctxMain.drawImage(modalCanvas, 0, 0, canvas.width, canvas.height);
      fvState.hasSigned = true;
      fvState.cachedRemoteSign = '';
      if (signBadgeInfo) signBadgeInfo.textContent = '✅ Firma ad alta definizione confermata!';
    }
    modalSignWrap?.classList.add('hidden');
  });

  // OTP Multi-Canale + Firma Remota
  const setOtpUi = (msg, color = '#b45309') => {
    if (otpStatusEl) {
      otpStatusEl.textContent = msg;
      otpStatusEl.style.color = color;
    }
  };
  const stopOtpPolling = () => {
    if (fvState.otp.pollTimer) {
      clearInterval(fvState.otp.pollTimer);
      fvState.otp.pollTimer = null;
    }
  };
  const resetOtpState = () => {
    stopOtpPolling();
    fvState.otp = { verified: false, sentAt: '', verifiedAt: '', channel: '', token: '', pollTimer: null };
    setOtpUi('⏳ In attesa di invio OTP al Visitatore 1', '#b45309');
  };
  const applyOtpVerified = (res) => {
    stopOtpPolling();
    fvState.otp.verified = true;
    fvState.otp.sentAt = res.sentAt || fvState.otp.sentAt || '';
    fvState.otp.verifiedAt = res.verifiedAt || '';
    fvState.otp.channel = res.canale || fvState.otp.channel || 'OTP';
    fvState.otp.token = res.token || fvState.otp.token || '';

    if (res.signature && String(res.signature).startsWith('data:image')) {
      fvState.cachedRemoteSign = res.signature;
      fvState.hasSigned = true;
      if (canvas) {
        const imgSig = new Image();
        imgSig.onload = () => {
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(imgSig, 0, 0, canvas.width, canvas.height);
        };
        imgSig.src = res.signature;
      }
      if (signBadgeInfo) signBadgeInfo.textContent = '✅ Firma digitale + clausole ricevute dal telefono del cliente!';
    }

    setOtpUi(
      `✅ OTP VERIFICATO (${fvState.otp.channel}) • ${fvState.otp.verifiedAt || 'OK'}${fvState.cachedRemoteSign ? ' + Firma OK' : ''}`,
      '#059669'
    );
  };

  const checkRemoteOtp = async (silent = false) => {
    const c0 = fvState.clienti[0] || {};
    const tel = String(c0.telefono || '').trim();
    if (!tel && !fvState.otp.token) {
      if (!silent) alert('Inserisci il telefono del Visitatore 1 nello Step 2. — Immobiliare Giancani');
      return;
    }
    try {
      const res = await callGasVisitaRpc('controllaStatoOtpVisita', [tel, fvState.otp.token || '']);
      if (res && res.verified) {
        applyOtpVerified(res);
      } else if (!silent) {
        setOtpUi('⏳ Link inviato: in attesa che il cliente accetti clausole, OTP e firmi...', '#b45309');
      }
    } catch (err) {
      if (!silent) setOtpUi('⚠️ Controllo OTP non riuscito: ' + (err?.message || err), '#dc2626');
    }
  };

  const startOtpPolling = () => {
    stopOtpPolling();
    let tries = 0;
    fvState.otp.pollTimer = setInterval(() => {
      tries++;
      if (tries > 45 || fvState.otp.verified) {
        stopOtpPolling();
        return;
      }
      checkRemoteOtp(true);
    }, 4000);
  };

  const renderFvOtpLinkBox = (res, fallbackTel, fallbackNome) => {
    const box = document.getElementById('fvOtpLinkBox');
    if (!box || !res || !res.linkConferma) return;
    const link = String(res.linkConferma);
    const otpCode = String(res.otp || '');
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=128x128&data=${encodeURIComponent(link)}`;
    const telFull = String(res.telefono || fallbackTel || '').replace(/\D/g, '');
    const waText = `🔐 *IMMOBILIARE GIANCANI*\n\nGentile *${(fallbackNome || 'Cliente').toUpperCase()}*, apri il link per leggere le clausole, confermare l'OTP e firmare il Foglio Visita:\n🔑 Codice OTP: *${otpCode}*\n🔗 ${link}\n\n— Immobiliare Giancani`;
    const waHref = res.waUrl || (telFull ? `https://wa.me/${telFull}?text=${encodeURIComponent(waText)}` : `https://wa.me/?text=${encodeURIComponent(waText)}`);
    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
        <strong style="font-size:12px;color:#0f172a;">🔗 Link Firma Cliente + OTP Pronto</strong>
        ${otpCode ? `<span style="background:#dbeafe;color:#1d4ed8;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:900;">OTP: ${escapeHtml(otpCode)}</span>` : ''}
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <img src="${qrSrc}" alt="QR Firma OTP" style="width:92px;height:92px;border-radius:8px;border:1px solid #cbd5e1;flex-shrink:0;">
        <div style="flex:1;min-width:190px;">
          <input id="fvOtpGeneratedUrlInput" type="text" readonly value="${escapeHtml(link)}" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#0f172a;margin-bottom:6px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnFvCopyOtpLink" class="btn-mini">📋 Copia Link</button>
            <a href="${escapeHtml(link)}" target="_blank" class="btn-mini" style="text-decoration:none;">🌐 Apri</a>
            <a href="${escapeHtml(waHref)}" target="_blank" class="btn-mini" style="text-decoration:none;background:#059669;color:#fff;">💬 WhatsApp</a>
            ${res.smsUri ? `<a href="${escapeHtml(res.smsUri)}" class="btn-mini" style="text-decoration:none;">📱 SMS</a>` : ''}
          </div>
        </div>
      </div>
    `;
    document.getElementById('btnFvCopyOtpLink')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(link).then(() => showToast('📋 Link firma + OTP copiato!'));
    });
  };

  const sendOtpChannel = async (canale) => {
    syncClient0ResidenceFromStep4();
    const c0 = fvState.clienti[0] || {};
    const telefono = String(c0.telefono || '').trim();
    const nome = String(c0.nome || 'Cliente').trim();
    const email = String(c0.email || '').trim();
    const immobiliSummary = fvState.immobiliSelezionati
      .map((m) => [m.tipo, m.via || m.citta, m.prezzo].filter(Boolean).join(' - '))
      .filter(Boolean)
      .join(' | ')
      .slice(0, 150);
    if (!telefono) {
      alert('Inserisci il numero di telefono del Visitatore 1 nello Step 2 prima di generare il link OTP. — Immobiliare Giancani');
      setStep(2);
      return;
    }
    if (canale === 'EMAIL' && (!email || !email.includes('@'))) {
      alert('Inserisci un indirizzo Email valido del Visitatore 1 nello Step 2. — Immobiliare Giancani');
      setStep(2);
      return;
    }

    setOtpUi(`⏳ Generazione link clausole, firma & OTP (${canale})...`, '#2563eb');
    try {
      const res = await callGasVisitaRpc('preparaOtpVisitaCertificato', [{ telefono, nome, email, canale, immobiliSummary }]);
      if (!res || !res.successo) {
        setOtpUi('❌ Errore OTP: ' + ((res && res.messaggio) || 'risposta vuota'), '#dc2626');
        return;
      }
      fvState.otp.verified = false;
      fvState.otp.sentAt = res.sentAt || '';
      fvState.otp.verifiedAt = '';
      fvState.otp.channel = canale;
      fvState.otp.token = res.token || '';
      renderFvOtpLinkBox(res, telefono, nome);

      if (canale === 'LINK_DIRETTA') {
        setOtpUi(`🔗 Link Firma + OTP (${res.otp || 'OK'}) generato! Condividilo o fallo scansionare al cliente.`, '#0369a1');
        startOtpPolling();
      } else if (canale === 'SMS_SIM') {
        if (!window.giancaniOpenSmsComposer?.(res.telefono, res.smsText) && res.smsUri) {
          window.open(res.smsUri, '_blank');
        }
        setOtpUi(`📱 App SMS aperta (${res.sentAt}): invia dalla tua SIM. Rilevamento automatico attivo!`, '#2563eb');
        startOtpPolling();
      } else if (canale === 'WHATSAPP_LINK') {
        if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function' && res.waText) {
          window.GiancaniNative.openWhatsAppShare(res.telefono || telefono, res.waText);
        } else if (res.waUrl) {
          window.open(res.waUrl, '_blank');
        }
        setOtpUi(`💬 WhatsApp aperto (${res.sentAt}): il cliente legge le clausole, conferma OTP e firma dal link!`, '#2563eb');
        startOtpPolling();
      } else if (canale === 'EMAIL') {
        if (res.emailSent) {
          setOtpUi(`📧 Email OTP + Link inviata a ${email} (${res.sentAt}).`, '#2563eb');
          startOtpPolling();
        } else {
          setOtpUi('❌ Email non inviata: ' + (res.emailErrore || 'verifica Email'), '#dc2626');
        }
      } else if (canale === 'TELEGRAM') {
        if (res.tgUrl) {
          window.open(res.tgUrl, '_blank');
          setOtpUi(`✈️ Telegram Bot pronto (${res.sentAt}).`, '#2563eb');
          startOtpPolling();
        } else {
          setOtpUi('⚠️ Bot Telegram non configurato: usa Link Firma, WhatsApp o SMS.', '#b45309');
        }
      }
    } catch (err) {
      setOtpUi('❌ Errore server OTP: ' + (err?.message || err), '#dc2626');
    }
  };

  document.getElementById('btnFvOtpLink')?.addEventListener('click', () => sendOtpChannel('LINK_DIRETTA'));
  document.getElementById('btnFvOtpSms')?.addEventListener('click', () => sendOtpChannel('SMS_SIM'));
  document.getElementById('btnFvOtpWa')?.addEventListener('click', () => sendOtpChannel('WHATSAPP_LINK'));
  document.getElementById('btnFvOtpEmail')?.addEventListener('click', () => sendOtpChannel('EMAIL'));
  document.getElementById('btnFvOtpTg')?.addEventListener('click', () => sendOtpChannel('TELEGRAM'));
  document.getElementById('btnFvOtpPoll')?.addEventListener('click', () => checkRemoteOtp(false));

  document.getElementById('btnFvOtpVerify')?.addEventListener('click', async () => {
    const c0 = fvState.clienti[0] || {};
    const tel = String(c0.telefono || '').trim();
    const code = document.getElementById('fvOtpCode')?.value.trim();
    if (!tel || !code) {
      alert('Inserisci Telefono (Step 2) e Codice OTP ricevuto dal cliente. — Immobiliare Giancani');
      return;
    }
    setOtpUi('⏳ Verifica codice OTP...', '#2563eb');
    try {
      const res = await callGasVisitaRpc('verificaOTPFoglioVisita', [tel, code, fvState.otp.channel || 'SMS_SIM']);
      if (res && res.successo) {
        applyOtpVerified({
          sentAt: res.sentAt,
          verifiedAt: res.verifiedAt,
          canale: res.canale,
          token: res.riferimento || fvState.otp.token
        });
      } else {
        setOtpUi('❌ ' + ((res && res.messaggio) || 'Codice OTP non valido.'), '#dc2626');
      }
    } catch (err) {
      setOtpUi('❌ Errore verifica OTP: ' + (err?.message || err), '#dc2626');
    }
  });

  // Bozze (Salvataggio & Ripristino Cloud + Locale)
  const buildCurrentPacket = async (forFinalSubmit = false) => {
    syncClient0ResidenceFromStep4();
    if (forFinalSubmit && !fvState.gpsCoordinata) {
      await detectGpsNow();
    }
    const sigImg = fvState.cachedRemoteSign || (fvState.hasSigned && canvas ? canvas.toDataURL('image/png') : '');
    const clientiOut = fvState.clienti
      .filter((c) => c && (c.nome || c.telefono || c.cf))
      .map((c, idx) => ({
        nome: String(c.nome || '').trim(),
        dataNascita: String(c.dataNascita || '').trim(),
        luogoNascita: String(c.luogoNascita || '').trim(),
        sesso: c.sesso || 'M',
        cf: String(c.cf || '').trim().toUpperCase(),
        residenza: buildCombinedResidence(c),
        residenzaComune: String(c.resComune || '').trim(),
        residenzaVia: String(c.resVia || '').trim(),
        residenzaCivico: String(c.resCiv || '').trim(),
        telefono: String(c.telefono || '').trim(),
        email: String(c.email || '').trim(),
        otpVerified: idx === 0 ? !!fvState.otp.verified : false,
        otpSentAt: idx === 0 ? fvState.otp.sentAt : '',
        otpVerifiedAt: idx === 0 ? fvState.otp.verifiedAt : '',
        otpChannel: idx === 0 ? fvState.otp.channel : '',
        otpToken: idx === 0 ? fvState.otp.token : '',
        signature: idx === 0 ? sigImg : ''
      }));

    const immobiliOut = fvState.immobiliSelezionati.map((m) => ({
      tipo: normalizzaMetriQuadri(m.tipo || 'Immobile'),
      citta: String(m.citta || 'Favara').trim(),
      via: normalizzaMetriQuadri(m.via || ''),
      prezzo: String(m.prezzo || 'Trattativa Riservata').trim(),
      incarico: String(m.incarico || '').trim()
    }));

    return {
      idBozza: fvState.idBozza || '',
      agente: agenteSelect?.value || 'Antonio Giancani',
      luogoFirma: luogoInput?.value.trim() || 'Favara (AG)',
      dataVisita: dateInput?.value || todayIso(),
      oraInizio: timeInput?.value || nowHm(),
      oraFine: nowHm(),
      note: normalizzaMetriQuadri(noteInput?.value.trim() || ''),
      gpsCoordinata: fvState.gpsCoordinata || '',
      tipoFirma: sigImg ? 'digitale' : 'cartacea',
      clienti: clientiOut,
      immobili: immobiliOut
    };
  };

  document.getElementById('btnFvNativeSaveDraft')?.addEventListener('click', async () => {
    const pkt = await buildCurrentPacket(false);
    if (!pkt.idBozza) pkt.idBozza = `BOZZA_${Date.now()}`;
    fvState.idBozza = pkt.idBozza;

    let drafts = [];
    try { drafts = JSON.parse(localStorage.getItem(STORAGE_FV_NATIVE_DRAFTS) || '[]'); } catch (_) {}
    drafts = [pkt, ...drafts.filter((d) => d.idBozza !== pkt.idBozza)].slice(0, 15);
    localStorage.setItem(STORAGE_FV_NATIVE_DRAFTS, JSON.stringify(drafts));

    try {
      const res = await callGasVisitaRpc('salvaBozzaFoglioVisita', [pkt]);
      if (res && res.idBozza) fvState.idBozza = res.idBozza;
      showToast('💾 Bozza Foglio Visita salvata sul Cloud e sul telefono!');
    } catch (_) {
      showToast('💾 Bozza salvata localmente sul dispositivo!');
    }
  });

  const applyRestoredPacket = (pkt) => {
    if (!pkt) return;
    fvState.idBozza = pkt.idBozza || '';
    if (dateInput && pkt.dataVisita) dateInput.value = pkt.dataVisita;
    if (timeInput && pkt.oraInizio) timeInput.value = pkt.oraInizio;
    if (agenteSelect && pkt.agente) agenteSelect.value = pkt.agente;
    if (luogoInput && pkt.luogoFirma) luogoInput.value = pkt.luogoFirma;
    if (noteInput && pkt.note) noteInput.value = pkt.note;

    if (Array.isArray(pkt.clienti) && pkt.clienti.length) {
      fvState.clienti = pkt.clienti.slice(0, 4).map((c) => {
        const sp = c.residenza ? _suddividiResidenzaTesto(c.residenza) : { via: '', num: '', luogo: '' };
        return {
          nome: c.nome || '',
          dataNascita: c.dataNascita || '',
          luogoNascita: c.luogoNascita || '',
          sesso: c.sesso || 'M',
          cf: c.cf || '',
          cfManual: !!c.cf,
          belfioreHint: '',
          resComune: c.residenzaComune || sp.luogo || '',
          resVia: c.residenzaVia || sp.via || '',
          resCiv: c.residenzaCivico || sp.num || '',
          telefono: c.telefono || '',
          email: c.email || ''
        };
      });
    } else {
      fvState.clienti = [createEmptyClient()];
    }

    fvState.immobiliSelezionati = Array.isArray(pkt.immobili) ? pkt.immobili.slice(0, 12) : [];
    renderClients();
    syncStep4ResidenceFromClient0();
    renderSelectedImmobili();
    modalDraftsWrap?.classList.add('hidden');
    showToast('✅ Bozza ripristinata nel Foglio Visita!');
  };

  document.getElementById('btnFvNativeLoadDraft')?.addEventListener('click', async () => {
    const listBox = document.getElementById('fvDraftsModalList');
    if (!listBox) return;
    listBox.innerHTML = '<div class="muted">⏳ Caricamento bozze dal registro Agenda...</div>';
    modalDraftsWrap?.classList.remove('hidden');

    let localDrafts = [];
    try { localDrafts = JSON.parse(localStorage.getItem(STORAGE_FV_NATIVE_DRAFTS) || '[]'); } catch (_) {}

    let cloudDrafts = [];
    try {
      const res = await callGasVisitaRpc('leggiBozzeVisiteComplete', []);
      if (Array.isArray(res)) cloudDrafts = res;
    } catch (_) {}

    const rowsHtml = [];
    cloudDrafts.forEach((b, i) => {
      rowsHtml.push(`
        <div class="fv-saved-card">
          <div class="fv-saved-head">
            <strong>☁️ ${escapeHtml(b.nomiClienti || 'Bozza Cloud')}</strong>
            <span>${escapeHtml(b.dataVisita || '')}</span>
          </div>
          <div class="fv-saved-body">🏠 ${escapeHtml(b.descImmobili || 'Nessun immobile')}<br><small class="muted">Agente: ${escapeHtml(b.agente || '')}</small></div>
          <div class="fv-saved-actions">
            <button type="button" class="btn-mini" data-load-cloud-bozza="${escapeHtml(b.idBozza)}">📥 Ripristina</button>
            <button type="button" class="btn-mini" data-del-cloud-bozza="${escapeHtml(b.idBozza)}">🗑️</button>
          </div>
        </div>
      `);
    });
    localDrafts.forEach((d, idx) => {
      const cliNames = (d.clienti || []).map((x) => x.nome).filter(Boolean).join(', ') || 'Bozza Locale';
      const immDesc = (d.immobili || []).map((m) => m.tipo).filter(Boolean).join(', ') || 'Nessun immobile';
      rowsHtml.push(`
        <div class="fv-saved-card">
          <div class="fv-saved-head">
            <strong>📱 ${escapeHtml(cliNames)}</strong>
            <span>${escapeHtml(d.dataVisita || '')}</span>
          </div>
          <div class="fv-saved-body">🏠 ${escapeHtml(immDesc)}</div>
          <div class="fv-saved-actions">
            <button type="button" class="btn-mini" data-load-local-bozza="${idx}">📥 Ripristina</button>
          </div>
        </div>
      `);
    });

    listBox.innerHTML = rowsHtml.length ? rowsHtml.join('') : '<div class="muted-empty">Nessuna bozza salvata al momento.</div>';
    listBox.querySelectorAll('[data-load-cloud-bozza]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.textContent = '⏳...';
        try {
          const rec = await callGasVisitaRpc('recuperaBozzaVisita', [btn.dataset.loadCloudBozza]);
          if (rec) applyRestoredPacket(rec);
        } catch (err) {
          alert('Impossibile caricare la bozza cloud: ' + (err?.message || err));
        }
      });
    });
    listBox.querySelectorAll('[data-del-cloud-bozza]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await callGasVisitaRpc('eliminaBozzaVisita', [btn.dataset.delCloudBozza]);
          btn.closest('.fv-saved-card')?.remove();
        } catch (_) {}
      });
    });
    listBox.querySelectorAll('[data-load-local-bozza]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyRestoredPacket(localDrafts[Number(btn.dataset.loadLocalBozza)]);
      });
    });
  });
  document.getElementById('btnFvDraftsClose')?.addEventListener('click', () => modalDraftsWrap?.classList.add('hidden'));

  // Storico Visite Salvate sul Dispositivo
  const renderSavedVisitsList = () => {
    if (!listEl) return;
    let items = [];
    try { items = JSON.parse(localStorage.getItem(STORAGE_FOGLI_VISITA) || '[]'); } catch (_) {}
    if (!items.length) {
      listEl.innerHTML = '<div class="muted-empty">Nessun foglio visita salvato sul dispositivo.</div>';
      return;
    }
    listEl.innerHTML = items.slice(0, 10).map((v, idx) => `
      <div class="fv-saved-card">
        <div class="fv-saved-head">
          <strong>${escapeHtml(v.nome || 'Cliente')}</strong>
          <span>${escapeHtml(v.data || '')} ${escapeHtml(v.ora || '')}</span>
        </div>
        <div class="fv-saved-body">
          ${v.residenza ? `📍 Residenza: ${escapeHtml(v.residenza)}<br>` : ''}
          🏠 ${escapeHtml(v.immobile || '')}<br>
          📞 ${escapeHtml(v.telefono || '')} ${v.cf ? `• CF: ${escapeHtml(v.cf)}` : ''}
          ${v.otpVerified ? ` • <span style="color:#059669;font-weight:700;">🔐 OTP OK (${escapeHtml(v.otpChannel || 'OTP')})</span>` : ''}
          ${v.firmato ? ' • <span class="badge-signed">✍️ Firmato</span>' : ''}
        </div>
        <div class="fv-saved-actions">
          ${v.urlPdfCliente ? `<a class="btn-mini" href="${escapeHtml(v.urlPdfCliente)}" target="_blank" style="text-decoration:none;">🔗 Link 30gg</a>` : ''}
          ${v.urlPdf ? `<a class="btn-mini" href="${escapeHtml(v.urlPdf)}" target="_blank" style="text-decoration:none;">⬇️ PDF</a>` : ''}
          <button type="button" class="btn-mini btn-wa-fv" data-idx="${idx}">💬 WhatsApp</button>
          <button type="button" class="btn-mini btn-del-fv" data-idx="${idx}">🗑️</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.btn-wa-fv').forEach((b) => {
      b.addEventListener('click', () => {
        const v = items[Number(b.dataset.idx)];
        if (!v) return;
        const link = v.urlPdfCliente || v.urlPdf || '';
        const msg =
          `Gentile ${v.nome}, confermiamo il Foglio Visita del ${v.data} alle ${v.ora} per: ${v.immobile}.\n` +
          (link ? `📄 PDF Visita (link riservato 30 giorni — copia originale conservata presso Immobiliare Giancani): ${link}\n` : '') +
          (v.otpVerified ? `🔐 Validazione OTP (${v.otpChannel || 'OTP'}): ${v.otpVerifiedAt || 'OK'}\n` : '') +
          `\n— Immobiliare Giancani`;
        if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function') {
          window.GiancaniNative.openWhatsAppShare(v.telefono || '', msg);
          return;
        }
        const tel = String(v.telefono || '').replace(/\D/g, '');
        window.open(tel ? `https://wa.me/${tel.startsWith('39') ? tel : '39' + tel}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
      });
    });

    listEl.querySelectorAll('.btn-del-fv').forEach((b) => {
      b.addEventListener('click', () => {
        items.splice(Number(b.dataset.idx), 1);
        localStorage.setItem(STORAGE_FOGLI_VISITA, JSON.stringify(items));
        renderSavedVisitsList();
      });
    });
  };

  // Invio Finale: Salva in Agenda Registro Visite + Genera PDF (1 pag o 2+ pag) + Condividi WhatsApp
  document.getElementById('btnFvSubmitFinal')?.addEventListener('click', async () => {
    syncClient0ResidenceFromStep4();
    const c0 = fvState.clienti[0] || {};
    if (!String(c0.nome || '').trim()) {
      alert('Inserisci almeno Cognome e Nome del Visitatore 1 nello Step 2. — Immobiliare Giancani');
      setStep(2);
      return;
    }
    if (!fvState.immobiliSelezionati.length) {
      alert('Seleziona almeno 1 immobile nello Step 3 dalla Galleria/Rubrica o col form guidato. — Immobiliare Giancani');
      setStep(3);
      return;
    }
    if (c0.telefono && !fvState.otp.verified) {
      const ok = confirm('⚠️ L’OTP del Visitatore 1 non risulta ancora verificato. Vuoi generare comunque il PDF?');
      if (!ok) return;
    }

    const submitBtn = document.getElementById('btnFvSubmitFinal');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Generazione PDF Pastello & Archiviazione...';
    }

    const pkt = await buildCurrentPacket(true);
    let serverRes = null;
    let serverErrMsg = '';
    try {
      serverRes = await callGasVisitaRpc('salvaDatiFoglioVisita', [pkt]);
      if (!serverRes || !serverRes.successo) {
        serverErrMsg = (serverRes && (serverRes.messaggio || serverRes.errore)) || 'Generazione PDF non riuscita';
      }
    } catch (errSrv) {
      serverErrMsg = errSrv?.message || 'Errore connessione server Apps Script';
    }

    const urlPdfCliente = serverRes?.urlPdfCliente || serverRes?.urlPdf || '';
    const urlPdfArchivio = serverRes?.urlPdf || serverRes?.urlPdfView || urlPdfCliente;
    const summaryRecord = {
      id: Date.now(),
      nome: pkt.clienti.map((x) => x.nome).join(', '),
      residenza: pkt.clienti[0]?.residenza || '',
      immobile: pkt.immobili.map((m) => `${m.tipo}${m.citta ? ` (${m.citta})` : ''}`).join(' | '),
      telefono: c0.telefono || '',
      cf: c0.cf || '',
      data: pkt.dataVisita,
      ora: pkt.oraInizio,
      otpVerified: !!pkt.clienti[0]?.otpVerified,
      otpChannel: pkt.clienti[0]?.otpChannel || '',
      otpVerifiedAt: pkt.clienti[0]?.otpVerifiedAt || '',
      firmato: !!pkt.clienti[0]?.signature,
      urlPdfCliente,
      urlPdf: urlPdfArchivio,
      pdfSha256: serverRes?.pdfSha256 || '',
      drivePath: serverRes?.drivePath || 'Google Drive / ARCHIVIO_VISITE_GIANCANI'
    };

    let savedList = [];
    try { savedList = JSON.parse(localStorage.getItem(STORAGE_FOGLI_VISITA) || '[]'); } catch (_) {}
    savedList.unshift(summaryRecord);
    localStorage.setItem(STORAGE_FOGLI_VISITA, JSON.stringify(savedList.slice(0, 50)));
    renderSavedVisitsList();

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '✅ Genera PDF Foglio Visita & Invia WhatsApp';
    }

    if (!urlPdfCliente && !urlPdfArchivio) {
      alert(`⚠️ Dati salvati sul dispositivo ma errore server PDF:\n${serverErrMsg}\n— Immobiliare Giancani`);
      return;
    }

    const linkForClient = urlPdfCliente || urlPdfArchivio;
    const shareMsgWa =
      `🏡 *IMMOBILIARE GIANCANI*\n\n` +
      `Gentile *${summaryRecord.nome}*,\n` +
      `ecco il link al Suo Foglio Visita del ${summaryRecord.data} alle ${summaryRecord.ora}:\n` +
      `🏠 ${summaryRecord.immobile}\n` +
      `📄 Apri Foglio Visita (valido 30 giorni — copia originale conservata presso i server di agenzia): ${linkForClient}\n` +
      (summaryRecord.otpVerified ? `🔐 Validato via OTP (${summaryRecord.otpChannel}) alle ${summaryRecord.otpVerifiedAt || ''}\n` : '') +
      `\n— Immobiliare Giancani`;

    const shareOnWa = () => {
      if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function') {
        window.GiancaniNative.openWhatsAppShare(c0.telefono || '', shareMsgWa);
      } else {
        const tel = String(c0.telefono || '').replace(/\D/g, '');
        window.open(tel ? `https://wa.me/${tel.startsWith('39') ? tel : '39' + tel}?text=${encodeURIComponent(shareMsgWa)}` : `https://wa.me/?text=${encodeURIComponent(shareMsgWa)}`, '_blank');
      }
    };

    const resBox = document.getElementById('fvResultBox');
    const resMeta = document.getElementById('fvResultMeta');
    const resCliLink = document.getElementById('fvResClientLink');
    const resDl = document.getElementById('fvResDownloadLink');
    const resWa = document.getElementById('fvResWaBtn');
    if (resBox && resMeta) {
      resMeta.innerHTML =
        `<strong>Visitatori:</strong> ${escapeHtml(summaryRecord.nome)} (${pkt.clienti.length} ${pkt.clienti.length === 1 ? 'pagina' : 'pagine'} PDF pastello)<br>` +
        `<strong>Archivio:</strong> ${escapeHtml(summaryRecord.drivePath)}<br>` +
        `<strong>Link Cliente 30gg:</strong> Attivo (non proprietario • conservato in agenzia)` +
        (summaryRecord.pdfSha256 ? `<br><strong>SHA-256:</strong> ${escapeHtml(String(summaryRecord.pdfSha256).slice(0, 20))}...` : '');
      if (resCliLink) resCliLink.href = linkForClient;
      if (resDl) resDl.href = urlPdfArchivio;
      if (resWa) resWa.onclick = shareOnWa;
      resBox.style.display = 'block';
      resBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Reset modulo per la visita successiva lasciando visibile il box risultato PDF/WhatsApp
    fvState.idBozza = '';
    fvState.clienti = [createEmptyClient()];
    fvState.immobiliSelezionati = [];
    fvState.hasSigned = false;
    fvState.cachedRemoteSign = '';
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    if (noteInput) noteInput.value = '';
    resetOtpState();
    renderClients();
    syncStep4ResidenceFromClient0();
    renderSelectedImmobili();
    shareOnWa();
  });

  renderClients();
  renderSelectedImmobili();
  renderSavedVisitsList();
  setStep(1);
  loadInitialData();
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

const STORAGE_INCARICHI_INAPP = 'giancani_incarichi_salvati_v1';
const STORAGE_INC_DRAFTS = 'giancani_incarichi_bozze_v1';

export function initIncaricoVenditaWidget() {
  const root = document.getElementById('incNativeRoot');
  if (!root) return;

  const belfioreCache = { ...BELFIORE_COMUNI_LOCAL };
  const belfiorePending = {};

  const createEmptyVendor = () => ({
    uid: `vnd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nome: '',
    dataNascita: '',
    luogoNascita: '',
    sesso: 'M',
    cf: '',
    cfManual: false,
    residenza: '',
    prefisso: '+39',
    telNum: '',
    quota: '',
    quotaManual: false,
    otpVerified: false,
    otpInput: '',
    firma: '',
    docFileId: null,
    docPreview: ''
  });

  const createEmptyCatasto = () => ({
    foglio: '',
    particella: '',
    sub: '',
    categoria: '',
    consistenza: '',
    descrizione: ''
  });

  const incState = {
    step: 1,
    idBozza: '',
    venditori: [createEmptyVendor()],
    catasto: [createEmptyCatasto()],
    activeSignUid: ''
  };

  const todayIso = () => new Date().toISOString().slice(0, 10);
  const dataIncEl = document.getElementById('incDataIncarico');
  if (dataIncEl && !dataIncEl.value) dataIncEl.value = todayIso();

  const vendorsBox = document.getElementById('incVendorsList');
  const catastoBox = document.getElementById('incCatastoList');
  const autoSaveStatusEl = document.getElementById('incAutoSaveStatus');
  const signModal = document.getElementById('modalIncSignFull');
  const signModalCanvas = document.getElementById('incSignModalCanvas');
  const signModalTitle = document.getElementById('incSignModalTitle');
  const draftsModal = document.getElementById('modalIncDrafts');
  const savedListEl = document.getElementById('incSavedList');

  const formatEuroIT = (n) => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  const getFullPhone = (v) => {
    const t = String(v?.telNum || '').replace(/\D/g, '');
    if (!t) return '';
    return v?.prefisso ? `${v.prefisso}${t}` : t;
  };

  const splitPhoneIntoVendor = (v, fullTel) => {
    const raw = String(fullTel || '').trim();
    const known = ['+39', '+49', '+32', '+33', '+34', '+44', '+41', '+43'];
    let pref = '+39';
    let rest = raw;
    if (raw.startsWith('00')) rest = '+' + raw.slice(2);
    if (rest.startsWith('+')) {
      for (const p of known) {
        if (rest.startsWith(p)) {
          pref = p;
          rest = rest.slice(p.length);
          break;
        }
      }
    }
    v.prefisso = pref;
    v.telNum = rest.replace(/\D/g, '');
  };

  const updateSummaryPreview = () => {
    const box = document.getElementById('incSummaryPreview');
    if (!box) return;
    const prezzo = document.getElementById('incPrezzoVendita')?.value.trim() || 'Non indicato';
    const tipo = document.getElementById('incTipoImmobile')?.value || 'Immobile';
    const indirizzo = document.getElementById('incIndirizzo')?.value.trim() || 'Da specificare';
    const sup = normalizzaMetriQuadri(document.getElementById('incSuperficie')?.value.trim() || '');
    const mod = document.getElementById('incTipoFirma')?.value || 'digitale';
    const vCount = incState.venditori.length;
    const otpOkCount = incState.venditori.filter((v) => v.otpVerified).length;
    const firmCount = incState.venditori.filter((v) => !!v.firma).length;
    box.innerHTML =
      `<strong>🏠 Immobile:</strong> ${escapeHtml(tipo)} — ${escapeHtml(indirizzo)}${sup ? ` (${escapeHtml(sup)})` : ''} • <strong>Prezzo:</strong> ${escapeHtml(prezzo)} €<br>` +
      `<strong>👥 Venditori:</strong> ${vCount} (OTP verificati: <strong>${otpOkCount}/${vCount}</strong>${mod === 'digitale' ? ` • Firme schermo: <strong>${firmCount}/${vCount}</strong>` : ''})<br>` +
      `<strong>🏛️ Righe Catastali:</strong> ${incState.catasto.length}`;

    const subBtn = document.getElementById('btnIncSubmitFinal');
    if (subBtn) {
      if (mod === 'remota') subBtn.textContent = '🚀 Genera e Invia Link Firma ai Venditori';
      else if (mod === 'cartacea') subBtn.textContent = '📄 Genera e Stampa PDF su Carta';
      else subBtn.textContent = '📄 Registra Incarico e Genera PDF';
    }
  };

  const setStep = (n) => {
    const target = Math.max(1, Math.min(4, Number(n) || 1));
    incState.step = target;
    document.querySelectorAll('.inc-step-pane').forEach((pane) => {
      const ok = Number(pane.dataset.incPane) === target;
      pane.style.display = ok ? 'block' : 'none';
      pane.classList.toggle('active', ok);
    });
    document.querySelectorAll('#incStepperBar [data-inc-step]').forEach((btn) => {
      const sNum = Number(btn.dataset.incStep);
      btn.classList.toggle('active', sNum === target);
      btn.classList.toggle('done', sNum < target);
    });
    if (target === 4) {
      updateSummaryPreview();
      const mod = document.getElementById('incTipoFirma')?.value || 'digitale';
      if (mod === 'remota' && !root.dataset.incAutoOtpDone && incState.venditori.some((v) => String(v.nome || '').trim())) {
        root.dataset.incAutoOtpDone = '1';
        setTimeout(() => document.getElementById('btnIncGenOtpLink')?.click(), 80);
      }
    }
  };

  document.querySelectorAll('[data-inc-step]').forEach((b) => {
    b.addEventListener('click', () => setStep(b.dataset.incStep));
  });
  document.querySelectorAll('[data-inc-go]').forEach((b) => {
    b.addEventListener('click', () => setStep(b.dataset.incGo));
  });

  // Toggle APE per immobili non abitativi
  const toggleApe = () => {
    const t = document.getElementById('incTipoImmobile')?.value || '';
    const box = document.getElementById('incBoxApe');
    if (box) box.style.display = (t === 'Terreno' || t === 'Box/Garage') ? 'none' : 'block';
  };
  document.getElementById('incTipoImmobile')?.addEventListener('change', toggleApe);
  toggleApe();

  // Calcolo provvigione live (minimo garantito 2.500 + IVA fino a 83.333 €; oltre 3% + IVA)
  const updateCommissionBox = () => {
    const raw = (document.getElementById('incPrezzoVendita')?.value || '').replace(/\./g, '').replace(',', '.');
    const prezzo = parseFloat(raw) || 0;
    const box = document.getElementById('incBoxCalcoloProvv');
    if (!box) return;
    if (prezzo <= 0) {
      box.style.display = 'none';
      return;
    }
    const imp = Math.max(2500, Math.round(prezzo * 0.03));
    const tipo = prezzo <= 83333 ? 'Minimo Garantito (€ 2.500 + IVA)' : 'Percentuale 3% + IVA';
    const iva = Math.round(imp * 0.22 * 100) / 100;
    const tot = Math.round((imp + iva) * 100) / 100;
    box.style.display = 'flex';
    if (document.getElementById('incLblTipoProvv')) document.getElementById('incLblTipoProvv').textContent = tipo;
    if (document.getElementById('incLblImpProvv')) document.getElementById('incLblImpProvv').textContent = formatEuroIT(imp);
    if (document.getElementById('incLblIvaProvv')) document.getElementById('incLblIvaProvv').textContent = formatEuroIT(iva);
    if (document.getElementById('incLblTotProvv')) document.getElementById('incLblTotProvv').textContent = formatEuroIT(tot);
  };
  document.getElementById('incPrezzoVendita')?.addEventListener('input', updateCommissionBox);

  // Settore 1: Prefill 1-Tap da Google Sheet (Indirizzo, Superficie in metri quadri, Tipo, Prezzo)
  (() => {
    const selEl = document.getElementById('incPrefillSelect');
    const applyBtn = document.getElementById('btnIncPrefillApply');
    const statusEl = document.getElementById('incPrefillStatus');
    if (!selEl || !applyBtn) return;
    let cachedList = [];
    fetch(`${GAS_MASTER_XML_URL}?action=get_stato_immobili_xml&ts=${Date.now()}`)
      .then((r) => r.json())
      .then((data) => {
        cachedList = (Array.isArray(data?.immobili) ? data.immobili : []).filter((im) => {
          const tn = String(im?.tabName || im?.cleanName || '');
          return tn && tn !== 'REPORT_48H_BOT' && !tn.startsWith('Test_');
        });
        if (!cachedList.length) {
          selEl.innerHTML = '<option value="">Nessun immobile caricato nello Sheet</option>';
          return;
        }
        selEl.innerHTML = '<option value="">📋 Seleziona immobile dallo Sheet per precompilare...</option>' +
          cachedList.map((im, i) => {
            const name = normalizzaMetriQuadri(im.cleanName || im.tabName || '');
            const mqTxt = im.metriQuadri ? ` • ${normalizzaMetriQuadri(im.metriQuadri)}` : '';
            const prTxt = im.prezzo ? ` • ${im.prezzo}` : '';
            return `<option value="${i}">${escapeHtml(name + mqTxt + prTxt)}</option>`;
          }).join('');
        if (statusEl) statusEl.textContent = `✅ Pronti ${cachedList.length} immobili dallo Sheet per precompilazione rapida — Immobiliare Giancani`;
      })
      .catch(() => {
        selEl.innerHTML = '<option value="">⚠️ Sheet offline (compilazione manuale disponibile)</option>';
      });

    applyBtn.addEventListener('click', () => {
      const idx = selEl.value;
      if (idx === '' || !cachedList[Number(idx)]) {
        showToast('Seleziona prima un immobile dall’elenco!');
        return;
      }
      const im = cachedList[Number(idx)];
      const cleanName = normalizzaMetriQuadri(im.cleanName || String(im.tabName || '').replace(/_/g, ' ').trim());
      const addrVal = im.zona ? `${cleanName}, ${im.zona}` : cleanName;
      if (document.getElementById('incIndirizzo')) document.getElementById('incIndirizzo').value = addrVal;
      if (document.getElementById('incSuperficie')) {
        document.getElementById('incSuperficie').value = normalizzaMetriQuadri(im.metriQuadri || '120');
      }
      const tipoSel = document.getElementById('incTipoImmobile');
      if (tipoSel) {
        const low = cleanName.toLowerCase();
        const matchOpt = Array.from(tipoSel.options).find((o) => low.includes(o.value.toLowerCase()));
        if (matchOpt) tipoSel.value = matchOpt.value;
      }
      const numPrezzo = String(im.prezzo || '').replace(/[^\d]/g, '');
      if (document.getElementById('incPrezzoVendita') && numPrezzo) {
        document.getElementById('incPrezzoVendita').value = numPrezzo;
      }
      toggleApe();
      updateCommissionBox();
      if (statusEl) statusEl.textContent = `⚡ Importato "${cleanName}" con calcolo provvigioni aggiornato — Immobiliare Giancani`;
      showToast('⚡ Dati immobile importati nell’Incarico!');
    });
  })();

  // Badge AML & Scopo altro
  const updateAmlUi = () => {
    const val = document.getElementById('incAmlProfilo')?.value || 'MEDIO';
    const badge = document.getElementById('incAmlBadge');
    if (!badge) return;
    badge.textContent = `Profilo Rischio: ${val}`;
    if (val === 'BASSO') { badge.style.background = '#14532d'; badge.style.color = '#86efac'; }
    else if (val === 'ALTO') { badge.style.background = '#450a0a'; badge.style.color = '#fca5a5'; }
    else { badge.style.background = '#1e3a5f'; badge.style.color = '#60a5fa'; }
  };
  document.getElementById('incAmlProfilo')?.addEventListener('change', updateAmlUi);
  document.getElementById('incAmlScopo')?.addEventListener('change', (e) => {
    const b = document.getElementById('incAmlScopoAltroBox');
    if (b) b.style.display = e.target.value === 'altro' ? 'block' : 'none';
  });
  updateAmlUi();

  document.getElementById('incTipoFirma')?.addEventListener('change', () => {
    renderVendors();
    updateSummaryPreview();
  });

  // Quote automatiche venditori
  const ricalcolaQuoteVenditori = () => {
    const n = incState.venditori.length;
    if (!n) return;
    const autoQuota = (100 / n).toFixed(2).replace('.', ',') + '%';
    incState.venditori.forEach((v) => {
      if (!v.quotaManual) v.quota = autoQuota;
    });
  };

  // Auto CF per venditore
  const calcCfVendor = async (idx, silent = true) => {
    const v = incState.venditori[idx];
    if (!v) return;
    const nome = String(v.nome || '').trim();
    const dataN = String(v.dataNascita || '').trim();
    const luogo = String(v.luogoNascita || '').trim().toUpperCase();
    if (!nome || !dataN || !luogo) {
      if (!silent) alert('Inserisci Nome, Data Nascita (GG/MM/AAAA) e Comune di Nascita. — Immobiliare Giancani');
      return;
    }
    if (nome.split(/\s+/).filter(Boolean).length < 2 && silent) return;
    const luogoClean = luogo.replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, '').replace(/\s+/g, ' ').trim();
    const luogoAscii = luogoClean.normalize ? luogoClean.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : luogoClean;
    let bel = belfioreCache[luogoAscii] || belfioreCache[luogoClean] || '';
    if (!bel && luogoAscii.length >= 3 && !belfiorePending[luogoAscii]) {
      belfiorePending[luogoAscii] = true;
      try {
        const res = await callGasVisitaRpc('ottieniCodiceBelfioreComune', [luogoClean]);
        if (res && res.successo && /^[A-Z]\d{3}$/.test(String(res.belfiore || '').toUpperCase())) {
          bel = String(res.belfiore).toUpperCase();
          belfioreCache[luogoAscii] = bel;
        }
      } catch (_) {}
      delete belfiorePending[luogoAscii];
    }
    if (!bel) {
      if (!silent) alert(`Comune "${luogo}" non trovato: verifica la dicitura o inserisci il CF manualmente. — Immobiliare Giancani`);
      return;
    }
    const cf = _calcolaCodiceFiscaleRapido(nome, dataN, v.sesso || 'M', bel);
    if (cf) {
      v.cf = cf;
      v.cfManual = false;
      const inp = vendorsBox?.querySelector(`[data-inc-vidx="${idx}"][data-inc-vfield="cf"]`);
      if (inp) { inp.value = cf; inp.style.borderColor = '#10b981'; }
    }
  };

  // Scan OCR Carta d'Identità / PDF / JPG Venditore
  const scanDocVendor = (idx, fileInput) => {
    const file = fileInput?.files?.[0];
    const v = incState.venditori[idx];
    if (!file || !v) return;
    const statusEl = vendorsBox?.querySelector(`[data-inc-vocr-status="${idx}"]`);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = isPdf
        ? '⏳ DarIA in lettura PDF documento...'
        : '⏳ DarIA Vision in lettura OCR documento...';
      statusEl.style.color = '#1d4ed8';
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      if (isPdf) {
        try {
          const res = await callGasVisitaRpc('estraiDocumentoIncaricoPdfOImg', [ev.target.result, 'application/pdf', file.name || 'documento.pdf']);
          if (res && res.successo) {
            v.docFileId = res.fileId || null;
            const d = res.dati || {};
            if (res.ocrSuccesso) {
              if (d.nome) v.nome = d.nome;
              if (d.dataNascita) v.dataNascita = d.dataNascita;
              if (d.luogoNascita) v.luogoNascita = d.luogoNascita;
              if (d.sesso) v.sesso = d.sesso;
              if (d.cf) { v.cf = d.cf; v.cfManual = false; }
              if (d.residenza) v.residenza = d.residenza;
            }
            renderVendors();
            if (!v.cf || v.cf.length !== 16) await calcCfVendor(idx, true);
            const postSt = vendorsBox?.querySelector(`[data-inc-vocr-status="${idx}"]`);
            if (postSt) {
              postSt.style.display = 'block';
              postSt.textContent = res.ocrSuccesso
                ? '✅ PDF salvato su Drive e campi autocompilati!'
                : '⚠️ PDF salvato su Drive: completa manualmente eventuali campi mancanti.';
              postSt.style.color = res.ocrSuccesso ? '#059669' : '#b45309';
            }
          } else if (statusEl) {
            statusEl.textContent = '❌ Errore PDF: ' + (res?.messaggio || 'riprova');
            statusEl.style.color = '#dc2626';
          }
        } catch (err) {
          if (statusEl) {
            statusEl.textContent = '❌ Errore PDF: ' + (err?.message || err);
            statusEl.style.color = '#dc2626';
          }
        }
        return;
      }
      const img = new Image();
      img.onload = async () => {
        try {
          const maxW = 1200;
          let w = img.width;
          let h = img.height;
          if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          const b64 = c.toDataURL('image/jpeg', 0.75);
          v.docPreview = b64;
          const res = await callGasVisitaRpc('processaFotoCartaIdentitaIncarico', [b64, idx]);
          if (res && res.successo) {
            v.docFileId = res.fileId || null;
            if (res.ocrSuccesso) {
              if (res.nome) v.nome = res.nome;
              if (res.dataNascita) v.dataNascita = res.dataNascita;
              if (res.luogoNascita) v.luogoNascita = res.luogoNascita;
              if (res.sesso) v.sesso = res.sesso;
              if (res.cf) { v.cf = res.cf; v.cfManual = false; }
              if (res.residenza) v.residenza = res.residenza;
            }
            renderVendors();
            if (!v.cf || v.cf.length !== 16) await calcCfVendor(idx, true);
            const postSt = vendorsBox?.querySelector(`[data-inc-vocr-status="${idx}"]`);
            if (postSt) {
              postSt.style.display = 'block';
              postSt.textContent = res.ocrSuccesso
                ? '✅ Documento salvato su Drive e campi autocompilati!'
                : '⚠️ Documento salvato su Drive: completa manualmente eventuali campi mancanti.';
              postSt.style.color = res.ocrSuccesso ? '#059669' : '#b45309';
            }
          } else if (statusEl) {
            statusEl.textContent = '❌ Errore lettura: ' + (res?.messaggio || 'riprova');
            statusEl.style.color = '#dc2626';
          }
        } catch (err) {
          if (statusEl) {
            statusEl.textContent = '❌ Errore OCR: ' + (err?.message || err);
            statusEl.style.color = '#dc2626';
          }
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Touch modal signature fullscreen per venditore
  let signModalHasDrawn = false;
  if (signModalCanvas) {
    const ctxM = signModalCanvas.getContext('2d');
    ctxM.strokeStyle = '#0f172a';
    ctxM.lineWidth = 3;
    ctxM.lineCap = 'round';
    ctxM.lineJoin = 'round';
    let drawing = false;
    const pos = (e) => {
      const r = signModalCanvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return {
        x: ((pt.clientX - r.left) * signModalCanvas.width) / r.width,
        y: ((pt.clientY - r.top) * signModalCanvas.height) / r.height
      };
    };
    const st = (e) => { e.preventDefault(); drawing = true; signModalHasDrawn = true; const p = pos(e); ctxM.beginPath(); ctxM.moveTo(p.x, p.y); };
    const mv = (e) => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctxM.lineTo(p.x, p.y); ctxM.stroke(); };
    const sp = () => { drawing = false; };
    signModalCanvas.addEventListener('mousedown', st);
    signModalCanvas.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', sp);
    signModalCanvas.addEventListener('touchstart', st, { passive: false });
    signModalCanvas.addEventListener('touchmove', mv, { passive: false });
    signModalCanvas.addEventListener('touchend', sp);
  }
  document.getElementById('btnIncSignModalClose')?.addEventListener('click', () => signModal?.classList.add('hidden'));
  document.getElementById('btnIncSignModalClear')?.addEventListener('click', () => {
    if (signModalCanvas) signModalCanvas.getContext('2d').clearRect(0, 0, signModalCanvas.width, signModalCanvas.height);
    signModalHasDrawn = false;
  });
  document.getElementById('btnIncSignModalSave')?.addEventListener('click', () => {
    const v = incState.venditori.find((x) => x.uid === incState.activeSignUid);
    if (v && signModalHasDrawn && signModalCanvas) {
      v.firma = signModalCanvas.toDataURL('image/png');
      renderVendors();
      updateSummaryPreview();
      showToast(`✍️ Firma acquisita per ${v.nome || 'Venditore'}!`);
    }
    signModal?.classList.add('hidden');
  });

  // Render Venditori
  const renderVendors = () => {
    if (!vendorsBox) return;
    ricalcolaQuoteVenditori();
    const isDigitale = (document.getElementById('incTipoFirma')?.value || 'digitale') === 'digitale';

    vendorsBox.innerHTML = incState.venditori.map((v, idx) => `
      <div class="fv-client-card" data-inc-vcard="${idx}">
        <div class="fv-client-card-head">
          <strong style="font-size:13.5px;color:#881337;">👤 Venditore / Proprietario ${idx + 1}</strong>
          ${idx > 0 ? `<button type="button" class="btn btn-danger btn-sm" style="width:auto;" data-inc-vdel="${idx}">✕ Rimuovi</button>` : ''}
        </div>

        <div class="fv-ocr-row">
          <label class="fv-ocr-label">
            📷 Fotocamera OCR
            <input type="file" accept="image/*" capture="environment" data-inc-vocr="cam" data-inc-vidx="${idx}">
          </label>
          <label class="fv-ocr-label" style="background:#fef3c7;border-color:#f59e0b;color:#92400e;">
            🖼️ Galleria / PDF OCR
            <input type="file" accept="image/*,application/pdf,.pdf,.jpg,.jpeg,.png" data-inc-vocr="gal" data-inc-vidx="${idx}">
          </label>
        </div>
        ${v.docPreview ? `<img src="${escapeHtml(v.docPreview)}" style="width:100%;max-height:85px;object-fit:cover;border-radius:8px;border:1.5px solid #10b981;margin-bottom:6px;">` : ''}
        <div data-inc-vocr-status="${idx}" style="display:none;font-size:11px;font-weight:700;margin-bottom:6px;"></div>

        <div class="grid-2">
          <div>
            <label>Cognome e Nome *</label>
            <div style="display:flex;gap:5px;">
              <input type="text" style="flex:1;text-transform:uppercase;" data-inc-vidx="${idx}" data-inc-vfield="nome" value="${escapeHtml(v.nome)}" placeholder="ROSSI MARIO">
              <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-inc-vrubrica="${idx}" title="Cerca in Rubrica">🔍</button>
            </div>
          </div>
          <div>
            <label>Cellulare WhatsApp</label>
            <div style="display:flex;gap:5px;">
              <select style="width:84px;" data-inc-vidx="${idx}" data-inc-vfield="prefisso">
                <option value="+39" ${v.prefisso === '+39' ? 'selected' : ''}>🇮🇹 +39</option>
                <option value="+49" ${v.prefisso === '+49' ? 'selected' : ''}>🇩🇪 +49</option>
                <option value="+32" ${v.prefisso === '+32' ? 'selected' : ''}>🇧🇪 +32</option>
                <option value="+33" ${v.prefisso === '+33' ? 'selected' : ''}>🇫🇷 +33</option>
                <option value="+34" ${v.prefisso === '+34' ? 'selected' : ''}>🇪🇸 +34</option>
                <option value="+44" ${v.prefisso === '+44' ? 'selected' : ''}>🇬🇧 +44</option>
                <option value="+41" ${v.prefisso === '+41' ? 'selected' : ''}>🇨🇭 +41</option>
                <option value="+43" ${v.prefisso === '+43' ? 'selected' : ''}>🇦🇹 +43</option>
                <option value="" ${v.prefisso === '' ? 'selected' : ''}>Altro</option>
              </select>
              <input type="tel" style="flex:1;" data-inc-vidx="${idx}" data-inc-vfield="telNum" value="${escapeHtml(v.telNum)}" placeholder="3201667156">
            </div>
          </div>
          <div>
            <label>Data di Nascita (GG/MM/AAAA)</label>
            <input type="text" data-inc-vidx="${idx}" data-inc-vfield="dataNascita" value="${escapeHtml(v.dataNascita)}" placeholder="01/01/1970">
          </div>
          <div>
            <label>Luogo di Nascita</label>
            <input type="text" style="text-transform:uppercase;" data-inc-vidx="${idx}" data-inc-vfield="luogoNascita" value="${escapeHtml(v.luogoNascita)}" placeholder="FAVARA">
          </div>
          <div>
            <label>Sesso</label>
            <select data-inc-vidx="${idx}" data-inc-vfield="sesso">
              <option value="M" ${v.sesso !== 'F' ? 'selected' : ''}>M</option>
              <option value="F" ${v.sesso === 'F' ? 'selected' : ''}>F</option>
            </select>
          </div>
          <div>
            <label>Codice Fiscale</label>
            <div style="display:flex;gap:5px;">
              <input type="text" maxlength="16" style="flex:1;text-transform:uppercase;" data-inc-vidx="${idx}" data-inc-vfield="cf" value="${escapeHtml(v.cf)}" placeholder="RSSMRA70A01D514X">
              <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-inc-vcalccf="${idx}">🧮 CF</button>
            </div>
          </div>
          <div>
            <label>Residenza Completa</label>
            <input type="text" style="text-transform:uppercase;" data-inc-vidx="${idx}" data-inc-vfield="residenza" value="${escapeHtml(v.residenza)}" placeholder="FAVARA (AG) VIA ROMA 1">
          </div>
          <div>
            <label>Quota Proprietà</label>
            <div style="display:flex;gap:5px;">
              <input type="text" style="flex:1;" data-inc-vidx="${idx}" data-inc-vfield="quota" value="${escapeHtml(v.quota)}" placeholder="100%">
              <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-inc-vautoq="${idx}">Auto</button>
            </div>
          </div>
        </div>

        <!-- Blocco Validazione OTP -->
        <div class="fv-otp-box" style="margin-top:8px;margin-bottom:6px;padding:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
            <strong style="font-size:11.5px;color:#3730a3;">🛡️ Validazione OTP Proprietario</strong>
            <span style="font-size:11px;font-weight:800;color:${v.otpVerified ? '#059669' : '#b45309'};">
              ${v.otpVerified ? '✅ AUTENTICATO' : '⏳ In attesa OTP'}
            </span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="btn btn-cyan btn-sm" style="flex:1.2;" data-inc-votp-send="${idx}">💬 Invia OTP</button>
            <input type="text" maxlength="4" inputmode="numeric" placeholder="OTP" style="width:72px;text-align:center;font-weight:900;" data-inc-vidx="${idx}" data-inc-vfield="otpInput" value="${escapeHtml(v.otpInput)}" ${v.otpVerified ? 'disabled' : ''}>
            <button type="button" class="btn btn-emerald btn-sm" style="width:auto;" data-inc-votp-ver="${idx}" ${v.otpVerified ? 'disabled' : ''}>OK</button>
          </div>
        </div>

        ${isDigitale ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;">
            <div>
              <strong style="font-size:11.5px;color:#0f172a;">✍️ Sottoscrizione</strong><br>
              <span style="font-size:11px;font-weight:800;color:${v.firma ? '#059669' : '#dc2626'};">${v.firma ? '✅ FIRMA ACQUISITA' : '⚠️ Da Firmare'}</span>
            </div>
            <button type="button" class="btn btn-gold btn-sm" style="width:auto;background:#881337;color:#fff;" data-inc-vsign="${idx}">✍️ Firma sullo Schermo</button>
          </div>
        ` : ''}
      </div>
    `).join('');

    const cfTimers = {};
    vendorsBox.querySelectorAll('[data-inc-vfield]').forEach((el) => {
      const idx = Number(el.dataset.incVidx);
      const field = el.dataset.incVfield;
      const handler = () => {
        const v = incState.venditori[idx];
        if (!v) return;
        v[field] = el.value;
        if (field === 'cf') { v.cfManual = !!el.value.trim(); v.cf = el.value.toUpperCase(); }
        if (field === 'quota') v.quotaManual = !!el.value.trim();
        if (!v.cfManual && (field === 'nome' || field === 'dataNascita' || field === 'luogoNascita' || field === 'sesso')) {
          clearTimeout(cfTimers[idx]);
          cfTimers[idx] = setTimeout(() => calcCfVendor(idx, true), 400);
        }
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    vendorsBox.querySelectorAll('[data-inc-vdel]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.incVdel);
        if (incState.venditori.length > 1) {
          incState.venditori.splice(idx, 1);
          renderVendors();
        }
      };
    });
    vendorsBox.querySelectorAll('[data-inc-vautoq]').forEach((b) => {
      b.onclick = () => {
        incState.venditori.forEach((v) => { v.quotaManual = false; });
        renderVendors();
      };
    });
    vendorsBox.querySelectorAll('[data-inc-vcalccf]').forEach((b) => {
      b.onclick = () => calcCfVendor(Number(b.dataset.incVcalccf), false);
    });
    vendorsBox.querySelectorAll('[data-inc-vocr]').forEach((inp) => {
      inp.onchange = (e) => scanDocVendor(Number(inp.dataset.incVidx), e.target);
    });
    vendorsBox.querySelectorAll('[data-inc-vrubrica]').forEach((b) => {
      b.onclick = async () => {
        const idx = Number(b.dataset.incVrubrica);
        const v = incState.venditori[idx];
        const q = String(v?.nome || '').trim();
        if (!q) { alert('Inserisci prima il nome da cercare in rubrica. — Immobiliare Giancani'); return; }
        const orig = b.textContent;
        b.textContent = '⏳';
        try {
          const res = await callGasVisitaRpc('cercaContattoInRubricaGoogle', [q]);
          if (res && res.successo && Array.isArray(res.contatti) && res.contatti.length) {
            let picked = res.contatti[0];
            if (res.contatti.length > 1) {
              const msg = res.contatti.map((c, ci) => `${ci + 1}. ${c.nome} (${c.telefono})`).join('\n');
              const choice = prompt(`Seleziona contatto (1-${res.contatti.length}):\n\n${msg}`, '1');
              const pIdx = (parseInt(choice || '1', 10) || 1) - 1;
              if (res.contatti[pIdx]) picked = res.contatti[pIdx];
            }
            v.nome = picked.nome || v.nome;
            if (picked.telefono) splitPhoneIntoVendor(v, picked.telefono);
            renderVendors();
          } else {
            alert((res && res.errore) || 'Nessun contatto trovato in Rubrica.');
          }
        } catch (err) {
          alert('Errore ricerca rubrica: ' + (err?.message || err));
        } finally {
          b.textContent = orig;
        }
      };
    });
    vendorsBox.querySelectorAll('[data-inc-votp-send]').forEach((b) => {
      b.onclick = async () => {
        const idx = Number(b.dataset.incVotpSend);
        const v = incState.venditori[idx];
        const nome = String(v?.nome || '').trim().toUpperCase();
        let tel = getFullPhone(v).replace(/\D/g, '');
        if (!nome || tel.length < 9) {
          alert('⚠️ Inserisci Nome e Cellulare valido prima di inviare OTP! — Immobiliare Giancani');
          return;
        }
        if (tel.length === 10 && !tel.startsWith('39')) tel = '39' + tel;
        const orig = b.textContent;
        b.disabled = true;
        b.textContent = '⏳ Invio...';
        try {
          const res = await callGasVisitaRpc('inviaOtpIncaricoReale', [tel, nome]);
          if (res && res.successo) {
            showToast('📲 OTP inviato! Controlla WhatsApp o inserisci codice.');
            alert('DarIA ha generato e trasmesso su WhatsApp il codice OTP al venditore / Antonio! — Immobiliare Giancani');
          } else {
            alert('❌ ' + ((res && res.messaggio) || 'Errore OTP'));
          }
        } catch (err) {
          alert('❌ Errore server OTP: ' + (err?.message || err));
        } finally {
          b.disabled = false;
          b.textContent = orig;
        }
      };
    });
    vendorsBox.querySelectorAll('[data-inc-votp-ver]').forEach((b) => {
      b.onclick = async () => {
        const idx = Number(b.dataset.incVotpVer);
        const v = incState.venditori[idx];
        const tel = getFullPhone(v).replace(/\D/g, '');
        const otp = String(v?.otpInput || '').trim();
        if (otp.length !== 4) {
          alert('Inserisci il codice OTP a 4 cifre! — Immobiliare Giancani');
          return;
        }
        try {
          const res = await callGasVisitaRpc('verificaOTPIncarico', [tel, otp]);
          if (res && res.successo) {
            v.otpVerified = true;
            renderVendors();
            updateSummaryPreview();
            showToast(`✅ OTP verificato per ${v.nome || 'Venditore'}!`);
          } else {
            alert('❌ ' + ((res && res.messaggio) || 'Codice OTP errato o scaduto.'));
          }
        } catch (err) {
          alert('❌ Errore verifica OTP: ' + (err?.message || err));
        }
      };
    });
    vendorsBox.querySelectorAll('[data-inc-vsign]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.incVsign);
        const v = incState.venditori[idx];
        if (!v) return;
        incState.activeSignUid = v.uid;
        if (signModalTitle) signModalTitle.textContent = `✍️ Firma di: ${(v.nome || 'VENDITORE').toUpperCase()}`;
        if (signModalCanvas) signModalCanvas.getContext('2d').clearRect(0, 0, signModalCanvas.width, signModalCanvas.height);
        signModalHasDrawn = false;
        signModal?.classList.remove('hidden');
      };
    });
  };

  document.getElementById('btnIncAddVendor')?.addEventListener('click', () => {
    incState.venditori.push(createEmptyVendor());
    renderVendors();
  });

  // Render Catasto Rows
  const renderCatasto = () => {
    if (!catastoBox) return;
    catastoBox.innerHTML = incState.catasto.map((c, idx) => `
      <div class="inc-catasto-row">
        <div>
          <label style="font-size:10px;margin:0;">Foglio</label>
          <input type="text" data-cat-idx="${idx}" data-cat-field="foglio" value="${escapeHtml(c.foglio)}" placeholder="12">
        </div>
        <div>
          <label style="font-size:10px;margin:0;">Particella</label>
          <input type="text" data-cat-idx="${idx}" data-cat-field="particella" value="${escapeHtml(c.particella)}" placeholder="345">
        </div>
        <div>
          <label style="font-size:10px;margin:0;">Sub</label>
          <input type="text" data-cat-idx="${idx}" data-cat-field="sub" value="${escapeHtml(c.sub)}" placeholder="1">
        </div>
        <div>
          <label style="font-size:10px;margin:0;">Categoria</label>
          <input type="text" style="text-transform:uppercase;" data-cat-idx="${idx}" data-cat-field="categoria" value="${escapeHtml(c.categoria)}" placeholder="A/2">
        </div>
        <div>
          <label style="font-size:10px;margin:0;">Consistenza</label>
          <input type="text" style="text-transform:uppercase;" data-cat-idx="${idx}" data-cat-field="consistenza" value="${escapeHtml(c.consistenza)}" placeholder="6 vani">
        </div>
        <div style="display:flex;align-items:flex-end;gap:4px;">
          <div style="flex:1;">
            <label style="font-size:10px;margin:0;">Indirizzo / Desc.</label>
            <input type="text" style="text-transform:uppercase;" data-cat-idx="${idx}" data-cat-field="descrizione" value="${escapeHtml(c.descrizione)}" placeholder="Corso Vittorio Veneto 151">
          </div>
          ${idx > 0 ? `<button type="button" class="btn btn-danger btn-sm" style="width:auto;padding:6px 8px;" data-cat-del="${idx}">✕</button>` : ''}
        </div>
      </div>
    `).join('');

    catastoBox.querySelectorAll('[data-cat-field]').forEach((el) => {
      const idx = Number(el.dataset.catIdx);
      const field = el.dataset.catField;
      el.addEventListener('input', () => {
        if (incState.catasto[idx]) incState.catasto[idx][field] = el.value;
      });
    });
    catastoBox.querySelectorAll('[data-cat-del]').forEach((b) => {
      b.onclick = () => {
        if (incState.catasto.length > 1) {
          incState.catasto.splice(Number(b.dataset.catDel), 1);
          renderCatasto();
        }
      };
    });
  };
  document.getElementById('btnIncAddCatasto')?.addEventListener('click', () => {
    incState.catasto.push(createEmptyCatasto());
    renderCatasto();
  });

  // Raccolta dati pacchetto compatibile con salvaDatiIncarico & salvaBozzaIncarico
  const buildIncaricoPacket = () => {
    const tipoFirma = document.getElementById('incTipoFirma')?.value || 'digitale';
    const venditori = incState.venditori.map((v) => ({
      nome: String(v.nome || '').trim().toUpperCase(),
      dataNascita: String(v.dataNascita || '').trim(),
      luogoNascita: String(v.luogoNascita || '').trim().toUpperCase(),
      cf: String(v.cf || '').trim().toUpperCase(),
      residenza: String(v.residenza || '').trim().toUpperCase(),
      telefono: getFullPhone(v),
      quota: String(v.quota || '').trim(),
      firma: tipoFirma === 'digitale' ? (v.firma || '') : ''
    }));
    const catasto = incState.catasto.map((c) => ({
      foglio: String(c.foglio || '').trim(),
      particella: String(c.particella || '').trim(),
      sub: String(c.sub || '').trim(),
      categoria: String(c.categoria || '').trim().toUpperCase(),
      consistenza: String(c.consistenza || '').trim().toUpperCase(),
      descrizione: normalizzaMetriQuadri(String(c.descrizione || '').trim().toUpperCase())
    }));
    const docArray = incState.venditori.map((v) => v.docFileId || null);

    return {
      agente: document.getElementById('incAgente')?.value || 'Immobiliare Giancani',
      luogoFirma: (document.getElementById('incLuogoFirma')?.value || 'Favara (AG)').trim().toUpperCase(),
      dataIncarico: document.getElementById('incDataIncarico')?.value || todayIso(),
      tipoIncarico: document.getElementById('incTipoIncarico')?.value || 'ESCLUSIVA',
      tipoImmobile: document.getElementById('incTipoImmobile')?.value || 'Appartamento',
      affittato: document.getElementById('incAffittato')?.value || 'no',
      indirizzo: (document.getElementById('incIndirizzo')?.value || '').trim().toUpperCase(),
      superficie: normalizzaMetriQuadri(document.getElementById('incSuperficie')?.value.trim() || ''),
      urbanisticaCatastale: normalizzaMetriQuadri(document.getElementById('incUrbanistica')?.value.trim() || ''),
      condizioniCondominiali: document.getElementById('incCondominio')?.value.trim() || 'Nulla da segnalare',
      classeEnergeticaApe: document.getElementById('incClasseApe')?.value || 'N/D',
      mutuoResiduo: document.getElementById('incMutuoResiduo')?.value.trim() || '0',
      dataRogitoPrevista: document.getElementById('incDataRogito')?.value || '',
      prezzoVendita: (document.getElementById('incPrezzoVendita')?.value || '').replace(/\./g, '').replace(',', '.'),
      prezzoMinimo: (document.getElementById('incPrezzoMinimo')?.value || '').replace(/\./g, '').replace(',', '.'),
      durataMesi: document.getElementById('incDurataMesi')?.value || '24',
      noteLibere: normalizzaMetriQuadri(document.getElementById('incNoteLibere')?.value.trim() || ''),
      catasto_tipo: document.getElementById('incCatastoTipo')?.value || 'FABBRICATI',
      venditori,
      catasto,
      documenti: docArray,
      tipoFirma,
      aml_natura_giuridica: document.getElementById('incAmlNatura')?.value || '',
      aml_area_geo: document.getElementById('incAmlArea')?.value || '',
      aml_comportamento: document.getElementById('incAmlComportamento')?.value || '',
      aml_origine_fondi: document.getElementById('incAmlFondi')?.value || '',
      aml_frequenza: document.getElementById('incAmlFrequenza')?.value || '',
      aml_congruita: document.getElementById('incAmlCongruita')?.value || '',
      aml_profilo_finale: document.getElementById('incAmlProfilo')?.value || 'MEDIO',
      aml_note_motivazione: document.getElementById('incAmlNote')?.value.trim() || '',
      aml_settore_attivita: document.getElementById('incAmlSettore')?.value.trim() || '',
      aml_pep: document.getElementById('incAmlPep')?.value || 'no',
      aml_scopo_operazione: document.getElementById('incAmlScopo')?.value || 'abitazione_principale',
      aml_scopo_altro: document.getElementById('incAmlScopoAltro')?.value.trim() || ''
    };
  };

  const applyPacketToForm = (d) => {
    if (!d) return;
    if (document.getElementById('incAgente') && d.agente) document.getElementById('incAgente').value = d.agente;
    if (document.getElementById('incLuogoFirma') && d.luogoFirma) document.getElementById('incLuogoFirma').value = d.luogoFirma;
    if (document.getElementById('incDataIncarico') && d.dataIncarico) document.getElementById('incDataIncarico').value = d.dataIncarico;
    if (document.getElementById('incTipoIncarico') && d.tipoIncarico) document.getElementById('incTipoIncarico').value = d.tipoIncarico;
    if (document.getElementById('incTipoImmobile') && d.tipoImmobile) document.getElementById('incTipoImmobile').value = d.tipoImmobile;
    if (document.getElementById('incAffittato') && d.affittato) document.getElementById('incAffittato').value = d.affittato;
    if (document.getElementById('incIndirizzo')) document.getElementById('incIndirizzo').value = d.indirizzo || '';
    if (document.getElementById('incSuperficie')) document.getElementById('incSuperficie').value = d.superficie ? normalizzaMetriQuadri(d.superficie) : '';
    if (document.getElementById('incUrbanistica')) document.getElementById('incUrbanistica').value = d.urbanisticaCatastale || '';
    if (document.getElementById('incCondominio')) document.getElementById('incCondominio').value = d.condizioniCondominiali || '';
    if (document.getElementById('incClasseApe') && d.classeEnergeticaApe) document.getElementById('incClasseApe').value = d.classeEnergeticaApe;
    if (document.getElementById('incMutuoResiduo')) document.getElementById('incMutuoResiduo').value = d.mutuoResiduo || '';
    if (document.getElementById('incDataRogito') && d.dataRogitoPrevista) document.getElementById('incDataRogito').value = d.dataRogitoPrevista;
    if (document.getElementById('incPrezzoVendita')) document.getElementById('incPrezzoVendita').value = d.prezzoVendita || '';
    if (document.getElementById('incPrezzoMinimo')) document.getElementById('incPrezzoMinimo').value = d.prezzoMinimo || '';
    if (document.getElementById('incDurataMesi') && d.durataMesi) document.getElementById('incDurataMesi').value = d.durataMesi;
    if (document.getElementById('incNoteLibere')) document.getElementById('incNoteLibere').value = d.noteLibere || '';
    if (document.getElementById('incCatastoTipo') && d.catasto_tipo) document.getElementById('incCatastoTipo').value = d.catasto_tipo;
    if (document.getElementById('incTipoFirma') && d.tipoFirma) document.getElementById('incTipoFirma').value = d.tipoFirma;

    if (document.getElementById('incAmlNatura') && d.aml_natura_giuridica) document.getElementById('incAmlNatura').value = d.aml_natura_giuridica;
    if (document.getElementById('incAmlArea') && d.aml_area_geo) document.getElementById('incAmlArea').value = d.aml_area_geo;
    if (document.getElementById('incAmlComportamento') && d.aml_comportamento) document.getElementById('incAmlComportamento').value = d.aml_comportamento;
    if (document.getElementById('incAmlFondi') && d.aml_origine_fondi) document.getElementById('incAmlFondi').value = d.aml_origine_fondi;
    if (document.getElementById('incAmlFrequenza') && d.aml_frequenza) document.getElementById('incAmlFrequenza').value = d.aml_frequenza;
    if (document.getElementById('incAmlCongruita') && d.aml_congruita) document.getElementById('incAmlCongruita').value = d.aml_congruita;
    if (document.getElementById('incAmlProfilo') && d.aml_profilo_finale) document.getElementById('incAmlProfilo').value = d.aml_profilo_finale;
    if (document.getElementById('incAmlNote')) document.getElementById('incAmlNote').value = d.aml_note_motivazione || '';
    if (document.getElementById('incAmlSettore')) document.getElementById('incAmlSettore').value = d.aml_settore_attivita || '';
    if (document.getElementById('incAmlPep') && d.aml_pep) document.getElementById('incAmlPep').value = d.aml_pep;
    if (document.getElementById('incAmlScopo') && d.aml_scopo_operazione) document.getElementById('incAmlScopo').value = d.aml_scopo_operazione;
    if (document.getElementById('incAmlScopoAltro')) document.getElementById('incAmlScopoAltro').value = d.aml_scopo_altro || '';

    incState.venditori = (Array.isArray(d.venditori) && d.venditori.length)
      ? d.venditori.map((sv) => {
          const nv = createEmptyVendor();
          nv.nome = sv.nome || '';
          nv.dataNascita = sv.dataNascita || '';
          nv.luogoNascita = sv.luogoNascita || '';
          nv.cf = sv.cf || '';
          nv.cfManual = !!sv.cf;
          nv.residenza = sv.residenza || '';
          nv.quota = sv.quota || '';
          nv.quotaManual = !!sv.quota;
          nv.firma = sv.firma || '';
          splitPhoneIntoVendor(nv, sv.telefono || '');
          return nv;
        })
      : [createEmptyVendor()];

    incState.catasto = (Array.isArray(d.catasto) && d.catasto.length)
      ? d.catasto.map((c) => ({ ...createEmptyCatasto(), ...c }))
      : [createEmptyCatasto()];

    toggleApe();
    updateCommissionBox();
    updateAmlUi();
    renderVendors();
    renderCatasto();
    updateSummaryPreview();
  };

  // Salvataggio Bozza Cloud + Locale
  const saveDraftNow = async (manuale = true) => {
    const pkt = buildIncaricoPacket();
    const hasName = pkt.venditori.some((v) => v.nome);
    if (!hasName && !manuale) return;

    if (manuale && autoSaveStatusEl) {
      autoSaveStatusEl.textContent = '⏳ Salvataggio bozza in corso...';
    }
    const localId = incState.idBozza || `LOC_${Date.now()}`;
    try {
      let drafts = JSON.parse(localStorage.getItem(STORAGE_INC_DRAFTS) || '[]');
      drafts = [{ idBozza: localId, dataOra: new Date().toLocaleString('it-IT'), dati: pkt }, ...drafts.filter((x) => x.idBozza !== localId)].slice(0, 15);
      localStorage.setItem(STORAGE_INC_DRAFTS, JSON.stringify(drafts));
    } catch (_) {}

    try {
      const res = await callGasVisitaRpc('salvaBozzaIncarico', [incState.idBozza || null, pkt]);
      if (res && res.successo) {
        incState.idBozza = res.idBozza || incState.idBozza;
        if (autoSaveStatusEl) {
          const hh = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
          autoSaveStatusEl.textContent = `✅ Bozza Cloud salvata alle ${hh}`;
        }
        if (manuale) showToast('💾 Bozza Incarico salvata in Cloud e sul telefono!');
      }
    } catch (_) {
      if (manuale) showToast('💾 Bozza salvata localmente sul dispositivo!');
    }
  };

  document.getElementById('btnIncSaveDraft')?.addEventListener('click', () => saveDraftNow(true));
  setInterval(() => {
    if (incState.venditori.some((v) => v.nome)) saveDraftNow(false);
  }, 30000);

  document.getElementById('btnIncResetNew')?.addEventListener('click', () => {
    stopIncRemotePoll();
    if (root) delete root.dataset.incAutoOtpDone;
    incState.idBozza = '';
    incState.venditori = [createEmptyVendor()];
    incState.catasto = [createEmptyCatasto()];
    if (document.getElementById('incIndirizzo')) document.getElementById('incIndirizzo').value = '';
    if (document.getElementById('incSuperficie')) document.getElementById('incSuperficie').value = '';
    if (document.getElementById('incPrezzoVendita')) document.getElementById('incPrezzoVendita').value = '';
    if (document.getElementById('incPrezzoMinimo')) document.getElementById('incPrezzoMinimo').value = '';
    if (document.getElementById('incNoteLibere')) document.getElementById('incNoteLibere').value = '';
    if (document.getElementById('incResultBox')) document.getElementById('incResultBox').style.display = 'none';
    updateCommissionBox();
    renderVendors();
    renderCatasto();
    setStep(1);
    showToast('🔄 Nuovo Incarico pronto!');
  });

  // Modale Bozze Incarico
  document.getElementById('btnIncLoadDraft')?.addEventListener('click', async () => {
    const listBox = document.getElementById('incDraftsModalList');
    if (!listBox) return;
    listBox.innerHTML = '<div class="muted">⏳ Caricamento bozze incarichi...</div>';
    draftsModal?.classList.remove('hidden');

    let localDrafts = [];
    try { localDrafts = JSON.parse(localStorage.getItem(STORAGE_INC_DRAFTS) || '[]'); } catch (_) {}
    let cloudDrafts = [];
    try {
      const res = await callGasVisitaRpc('leggiBozzeIncarichiComplete', []);
      if (Array.isArray(res)) cloudDrafts = res;
    } catch (_) {}

    const rows = [];
    cloudDrafts.forEach((b) => {
      rows.push(`
        <div class="fv-saved-card">
          <div class="fv-saved-head">
            <strong>☁️ ${escapeHtml(b.venditori || 'Bozza Cloud')}</strong>
            <span>${escapeHtml(b.dataOra || '')}</span>
          </div>
          <div class="fv-saved-body">🏠 ${escapeHtml(b.indirizzo || '—')} • ${escapeHtml(b.stato || 'BOZZA')}</div>
          <div class="fv-saved-actions">
            <button type="button" class="btn-mini" data-inc-cloud-load="${escapeHtml(b.idBozza)}">📥 Ripristina</button>
            <button type="button" class="btn-mini" data-inc-cloud-del="${escapeHtml(b.idBozza)}">🗑️</button>
          </div>
        </div>
      `);
    });
    localDrafts.forEach((d, idx) => {
      const names = (d.dati?.venditori || []).map((v) => v.nome).filter(Boolean).join(', ') || 'Bozza Locale';
      const ind = d.dati?.catasto?.[0]?.descrizione || '—';
      rows.push(`
        <div class="fv-saved-card">
          <div class="fv-saved-head">
            <strong>📱 ${escapeHtml(names)}</strong>
            <span>${escapeHtml(d.dataOra || '')}</span>
          </div>
          <div class="fv-saved-body">🏠 ${escapeHtml(ind)}</div>
          <div class="fv-saved-actions">
            <button type="button" class="btn-mini" data-inc-loc-load="${idx}">📥 Ripristina</button>
          </div>
        </div>
      `);
    });

    listBox.innerHTML = rows.length ? rows.join('') : '<div class="muted-empty">Nessuna bozza incarico salvata.</div>';
    listBox.querySelectorAll('[data-inc-cloud-load]').forEach((b) => {
      b.onclick = async () => {
        b.textContent = '⏳...';
        try {
          const res = await callGasVisitaRpc('recuperaBozzaIncarico', [b.dataset.incCloudLoad]);
          if (res && res.successo && res.dati) {
            incState.idBozza = b.dataset.incCloudLoad;
            applyPacketToForm(res.dati);
            draftsModal?.classList.add('hidden');
            showToast('✅ Bozza Cloud caricata!');
          } else {
            alert((res && res.messaggio) || 'Bozza non trovata');
          }
        } catch (err) {
          alert('Errore caricamento bozza: ' + (err?.message || err));
        }
      };
    });
    listBox.querySelectorAll('[data-inc-cloud-del]').forEach((b) => {
      b.onclick = async () => {
        try {
          await callGasVisitaRpc('eliminaBozzaIncarico', [b.dataset.incCloudDel]);
          b.closest('.fv-saved-card')?.remove();
        } catch (_) {}
      };
    });
    listBox.querySelectorAll('[data-inc-loc-load]').forEach((b) => {
      b.onclick = () => {
        const picked = localDrafts[Number(b.dataset.incLocLoad)];
        if (picked?.dati) {
          applyPacketToForm(picked.dati);
          draftsModal?.classList.add('hidden');
          showToast('✅ Bozza locale ripristinata!');
        }
      };
    });
  });
  document.getElementById('btnIncDraftsClose')?.addEventListener('click', () => draftsModal?.classList.add('hidden'));

  // Storico incarichi salvati sul dispositivo
  const renderSavedIncarichi = () => {
    if (!savedListEl) return;
    let items = [];
    try { items = JSON.parse(localStorage.getItem(STORAGE_INCARICHI_INAPP) || '[]'); } catch (_) {}
    if (!items.length) {
      savedListEl.innerHTML = '<div class="muted-empty">Nessun incarico registrato su questo dispositivo.</div>';
      return;
    }
    savedListEl.innerHTML = items.slice(0, 10).map((it, idx) => `
      <div class="fv-saved-card">
        <div class="fv-saved-head">
          <strong>${escapeHtml(it.venditori || 'Venditore')}</strong>
          <span>${escapeHtml(it.dataIncarico || '')}</span>
        </div>
        <div class="fv-saved-body">
          🏠 ${escapeHtml(it.tipoImmobile || 'Immobile')} (${escapeHtml(it.tipoIncarico || 'ESCLUSIVA')}) • 💰 ${escapeHtml(it.prezzoVendita || '-')} €<br>
          📞 ${escapeHtml(it.telefono || '')} • ✍️ ${escapeHtml(it.tipoFirma || 'digitale')}
        </div>
        <div class="fv-saved-actions">
          ${it.urlPdf ? `<a class="btn-mini" href="${escapeHtml(it.urlPdf)}" target="_blank" style="text-decoration:none;">📄 Apri PDF</a>` : ''}
          <button type="button" class="btn-mini btn-wa-inc" data-inc-wa="${idx}">💬 WhatsApp</button>
          <button type="button" class="btn-mini btn-del-inc" data-inc-del="${idx}">🗑️</button>
        </div>
      </div>
    `).join('');
    savedListEl.querySelectorAll('[data-inc-wa]').forEach((b) => {
      b.onclick = () => {
        const it = items[Number(b.dataset.incWa)];
        if (!it) return;
        const msg = `🏡 *IMMOBILIARE GIANCANI*\n\nGentile ${it.venditori}, ecco il riepilogo dell'Incarico di Vendita (${it.tipoImmobile} — ${it.prezzoVendita} €):\n${it.urlPdf ? `📄 PDF Incarico: ${it.urlPdf}\n` : ''}\n— Immobiliare Giancani`;
        if (window.GiancaniNative?.openWhatsAppShare) {
          window.GiancaniNative.openWhatsAppShare(it.telefono || '', msg);
        } else {
          const t = String(it.telefono || '').replace(/\D/g, '');
          window.open(t ? `https://wa.me/${t.startsWith('39') ? t : '39' + t}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
        }
      };
    });
    savedListEl.querySelectorAll('[data-inc-del]').forEach((b) => {
      b.onclick = () => {
        items.splice(Number(b.dataset.incDel), 1);
        localStorage.setItem(STORAGE_INCARICHI_INAPP, JSON.stringify(items));
        renderSavedIncarichi();
      };
    });
  };

  // Helper condiviso per generare Link Firma Cliente + OTP su Incarico + Polling Live
  let incRemotePollTimer = null;
  const stopIncRemotePoll = () => {
    if (incRemotePollTimer) {
      clearInterval(incRemotePollTimer);
      incRemotePollTimer = null;
    }
  };

  const renderRemoteLinksIncarico = (res, pkt, remoteStatus = null) => {
    const resBox = document.getElementById('incResultBox');
    const qrWrap = document.getElementById('incQrWrap');
    const qrImg = document.getElementById('incQrImg');
    const linksWrap = document.getElementById('incRemoteLinksWrap');
    const pdfLink = document.getElementById('incResPdfLink');
    const urlBase = String(res.urlBase || '').split('?')[0];
    const items = (Array.isArray(res.venditoriLinks) && res.venditoriLinks.length)
      ? res.venditoriLinks
      : (pkt.venditori || []).map((v, vi) => {
          const link = `${urlBase}?page=firma_incarico&token=${res.token}&cli=${vi}`;
          const t = String(v.telefono || '').replace(/\D/g, '');
          const tIt = t.length === 10 ? `39${t}` : t;
          const waText = `🏡 *IMMOBILIARE GIANCANI*\n✍️ Firma Incarico di Vendita con OTP\n\nGentile ${v.nome}, apra il link per verificare i dati, inserire l'OTP e firmare i moduli:\n🔗 ${link}\n\n— Immobiliare Giancani`;
          return { idx: vi, nome: v.nome, telefono: tIt, otp: v.otpAtteso || '', link, waText, waUrl: `https://wa.me/${tIt}?text=${encodeURIComponent(waText)}`, smsUri: tIt ? `sms:+${tIt}?body=${encodeURIComponent(waText)}` : '' };
        });

    if (qrWrap && qrImg && items[0]?.link) {
      qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(items[0].link)}`;
      qrWrap.style.display = 'block';
    }
    if (remoteStatus?.completato && remoteStatus?.urlPdf && pdfLink) {
      pdfLink.href = remoteStatus.urlPdf;
      pdfLink.style.display = 'inline-flex';
    } else if (pdfLink) {
      pdfLink.style.display = 'none';
    }
    if (linksWrap) {
      linksWrap.style.display = 'block';
      linksWrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <strong style="font-size:12px;color:#0f172a;">🔗 Link Firma Cliente con OTP (${items.length})</strong>
          <button type="button" id="btnIncCheckRemotePoll" class="btn-mini">🔄 Controlla Stato</button>
        </div>
        ${items.map((v) => {
          const st = remoteStatus?.venditori?.find((s) => Number(s.idx) === Number(v.idx));
          const isDone = !!(st && st.signed && st.otpVerified);
          return `
            <div class="fv-saved-card" style="margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>${escapeHtml(v.nome || `Proprietario ${v.idx + 1}`)}</strong>
                ${v.otp ? `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:900;">OTP: ${escapeHtml(v.otp)}</span>` : ''}
                <span style="font-size:11px;font-weight:800;color:${isDone ? '#059669' : '#b45309'};">${isDone ? '✅ OTP & Firma OK' : '⏳ In attesa cliente'}</span>
              </div>
              <input type="text" readonly value="${escapeHtml(v.link)}" style="width:100%;font-size:11px;margin:6px 0;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">
              <div class="fv-saved-actions">
                <a class="btn-mini" href="${escapeHtml(v.waUrl)}" target="_blank" style="text-decoration:none;background:#059669;color:#fff;">💬 WhatsApp</a>
                ${v.smsUri ? `<a class="btn-mini" href="${escapeHtml(v.smsUri)}" style="text-decoration:none;">📱 SMS</a>` : ''}
                <a class="btn-mini" href="https://t.me/share/url?url=${encodeURIComponent(v.link)}&text=${encodeURIComponent(v.waText || '')}" target="_blank" style="text-decoration:none;background:#0284c7;color:#fff;">✈️ Telegram</a>
                <a class="btn-mini" href="${escapeHtml(v.link)}" target="_blank" style="text-decoration:none;">🌐 Apri</a>
                <button type="button" class="btn-mini" data-copy-remote="${escapeHtml(v.link)}">📋 Copia Link</button>
              </div>
            </div>
          `;
        }).join('')}
      `;
      linksWrap.querySelectorAll('[data-copy-remote]').forEach((cb) => {
        cb.onclick = () => {
          navigator.clipboard?.writeText(cb.dataset.copyRemote).then(() => showToast('📋 Link firma + OTP copiato!'));
        };
      });
      document.getElementById('btnIncCheckRemotePoll')?.addEventListener('click', () => checkRemoteIncOnce(res, pkt, true));
    }
    if (resBox) {
      resBox.style.display = 'block';
      resBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const checkRemoteIncOnce = async (res, pkt, manual = false) => {
    try {
      const st = await callGasVisitaRpc('controllaStatoFirmaIncarico', [res.token]);
      if (st && st.successo) {
        renderRemoteLinksIncarico(res, pkt, st);
        if (Array.isArray(st.venditori)) {
          st.venditori.forEach((sv) => {
            if (sv.otpVerified && incState.venditori[sv.idx]) {
              incState.venditori[sv.idx].otpVerified = true;
            }
          });
        }
        if (st.completato) {
          stopIncRemotePoll();
          showToast('✅ Tutti i proprietari hanno validato OTP e firmato! PDF pronto!');
        } else if (manual) {
          showToast('🔄 Stato aggiornato: in attesa firma + OTP dal cliente.');
        }
      }
    } catch (_) {}
  };

  const startRemoteIncPolling = (res, pkt) => {
    stopIncRemotePoll();
    let tries = 0;
    incRemotePollTimer = setInterval(() => {
      tries++;
      if (tries > 48) { stopIncRemotePoll(); return; }
      checkRemoteIncOnce(res, pkt, false);
    }, 5000);
  };

  const generaEVisualizzaLinkOtpIncarico = async () => {
    if (!incState.venditori.length || !incState.venditori.some((v) => String(v.nome || '').trim())) {
      alert('Inserisci almeno un Venditore / Proprietario nello Step 2! — Immobiliare Giancani');
      setStep(2);
      return;
    }
    if (!incState.catasto.length) {
      alert('Inserisci almeno una riga catastale nello Step 3! — Immobiliare Giancani');
      setStep(3);
      return;
    }
    const pkt = buildIncaricoPacket();
    const genBtn = document.getElementById('btnIncGenOtpLink');
    const orig = genBtn ? genBtn.textContent : '';
    if (genBtn) { genBtn.disabled = true; genBtn.textContent = '⏳ Generazione Link + OTP...'; }
    try {
      const res = await callGasVisitaRpc('generaLinkFirmaRemotaIncarico', [pkt]);
      if (res && res.successo) {
        if (incState.idBozza) {
          callGasVisitaRpc('completaBozzaIncarico', [incState.idBozza]).catch(() => {});
        }
        renderRemoteLinksIncarico(res, pkt, null);
        startRemoteIncPolling(res, pkt);
        showToast('🚀 Link firma cliente + OTP pronti all’invio!');
      } else {
        alert('❌ ' + ((res && res.messaggio) || 'Errore generazione link firma con OTP'));
      }
    } catch (err) {
      alert('❌ Errore connessione server Incarichi: ' + (err?.message || err));
    } finally {
      if (genBtn) { genBtn.disabled = false; genBtn.textContent = orig; }
    }
  };

  document.getElementById('btnIncGenOtpLink')?.addEventListener('click', generaEVisualizzaLinkOtpIncarico);
  document.getElementById('btnIncSendToClientApp')?.addEventListener('click', () => {
    inviaIncaricoCorrentiAdAppCliente(buildIncaricoPacket());
  });

  // Upload Universale Multi-file PDF / JPG per Incarico + Seconda Finestra Compositore Smart
  const inpDocPdfJpg = document.getElementById('inpIncDocPdfJpg');
  const stDocExtract = document.getElementById('incDocExtractStatus');
  const compModal = document.getElementById('incAiComposerModal');
  const compStatus = document.getElementById('incCompStatus');
  const compSummary = document.getElementById('incCompSummary');
  const compChoices = document.getElementById('incCompDescChoices');
  const compDescText = document.getElementById('incCompDescText');
  const compMarketInfo = document.getElementById('incCompMarketInfo');
  const compPriceInp = document.getElementById('incCompPriceInput');
  let smartComposedData = null;
  let lastIncRawFiles = [];
  let marketPrices = { min: 0, med: 0, max: 0 };

  const getPrezzoMqPerComune = (comune) => {
    const fallback = {
      'san leone': 1380, 'sciacca': 1060, 'villaggio mose': 1025, 'realmonte': 870,
      'porto empedocle': 855, 'agrigento': 835, 'licata': 805, 'siculiana': 780,
      'palma': 750, 'canicatti': 670, 'ribera': 640, 'raffadali': 620, 'favara': 720, 'aragona': 650
    };
    try {
      const saved = JSON.parse(localStorage.getItem('GIANCANI_QUOTAZIONI_ZONA_V1') || 'null');
      if (Array.isArray(saved)) {
        const cLow = String(comune || '').toLowerCase();
        const hit = saved.find((q) => cLow.includes(String(q.citta || '').toLowerCase()) || String(q.citta || '').toLowerCase().includes(cLow));
        if (hit && Number(hit.prezzoMq) > 0) return Number(hit.prezzoMq);
      }
    } catch (_) {}
    const k = Object.keys(fallback).find((x) => String(comune || '').toLowerCase().includes(x));
    return k ? fallback[k] : 750;
  };

  const renderComposerFromCatastoOrSmart = (d) => {
    const catList = (d && Array.isArray(d.catasto) && d.catasto.length) ? d.catasto : incState.catasto;
    const catStr = catList.map((c) => `F.${c.foglio || '-'} P.${c.particella || '-'} Sub.${c.sub || '-'} ${c.categoria || ''} ${c.consistenza || ''}`).join(' | ');
    const propsStr = (d && Array.isArray(d.proprietari) && d.proprietari.length)
      ? d.proprietari.map((p) => `${p.nome || 'Proprietario'} (${p.cf || 'CF nd'})`).join(', ')
      : (incState.venditori.map((v) => v.nome).filter(Boolean).join(', ') || 'In rilevamento...');
    if (compSummary) {
      compSummary.innerHTML = `
        <div><strong>🏠 Tipologia:</strong> ${escapeHtml((d && d.tipoOggetto) || 'IMMOBILE')} — ${escapeHtml((d && d.tipologia) || (document.getElementById('incTipoImmobile')?.value || 'Appartamento'))} (${escapeHtml((d && d.catasto_tipo) || 'FABBRICATI')})</div>
        <div><strong>👥 Proprietari:</strong> ${escapeHtml(propsStr)}</div>
        <div><strong>📐 Dati Catastali:</strong> ${escapeHtml(catStr || 'Da visura')}</div>
        <div><strong>📏 Superficie:</strong> ${escapeHtml((d && d.superficieTesto) || normalizzaMetriQuadri(document.getElementById('incSuperficie')?.value || '100'))}</div>
      `;
    }
    const descs = (d && Array.isArray(d.descrizioniPossibili) && d.descrizioniPossibili.length)
      ? d.descrizioniPossibili
      : [
          { titolo: 'Da Catasto (Standard)', testo: `Proponiamo in vendita immobile censito al Catasto (${catStr || 'dati in aggiornamento'}) a ${d?.comune || 'Favara'}, superficie ${d?.superficieTesto || '100 metri quadri'}. — Immobiliare Giancani` },
          { titolo: 'Commerciale Breve', testo: `Occasione imperdibile a ${d?.comune || 'Favara'}: soluzione di ${d?.superficieTesto || '100 metri quadri'} con ottima esposizione. — Immobiliare Giancani` }
        ];
    if (compChoices) {
      compChoices.innerHTML = descs.map((item, i) => `<button type="button" class="btn btn-outline btn-sm" data-comp-desc-idx="${i}">${escapeHtml(item.titolo)}</button>`).join('');
      compChoices.querySelectorAll('[data-comp-desc-idx]').forEach((b) => {
        b.onclick = () => {
          const picked = descs[Number(b.dataset.compDescIdx)];
          if (compDescText && picked) compDescText.value = picked.testo;
        };
      });
    }
    if (compDescText && !compDescText.value.trim() && descs[0]) compDescText.value = descs[0].testo;

    const supN = Number(d?.superficieNum) || parseFloat(String(document.getElementById('incSuperficie')?.value || '').replace(/[^\d.]/g, '')) || 100;
    const isTerreno = String(d?.tipoOggetto || '').toUpperCase() === 'TERRENO';
    const euroMq = isTerreno ? 12 : getPrezzoMqPerComune(d?.comune || 'Favara');
    const stimaMed = Number(d?.prezzoStimato) > 0 ? Math.round(Number(d.prezzoStimato)) : Math.round((supN * euroMq) / 500) * 500;
    marketPrices = {
      min: Math.round((stimaMed * 0.9) / 500) * 500,
      med: stimaMed,
      max: Math.round((stimaMed * 1.1) / 500) * 500
    };
    if (compMarketInfo) {
      compMarketInfo.innerHTML = `Zona <strong>${escapeHtml(d?.comune || 'Favara')}</strong> • Media <strong>${euroMq} €/metro quadro</strong> × <strong>${supN} metri quadri</strong> → Stima: <strong>€ ${marketPrices.med.toLocaleString('it-IT')}</strong> (Range € ${marketPrices.min.toLocaleString('it-IT')} – € ${marketPrices.max.toLocaleString('it-IT')})`;
    }
    if (compPriceInp && !compPriceInp.value) compPriceInp.value = String(marketPrices.med);
  };

  document.getElementById('btnCloseIncComposer')?.addEventListener('click', () => compModal?.classList.add('hidden'));
  document.getElementById('btnIncPriceMin')?.addEventListener('click', () => { if (compPriceInp) compPriceInp.value = String(marketPrices.min); });
  document.getElementById('btnIncPriceMed')?.addEventListener('click', () => { if (compPriceInp) compPriceInp.value = String(marketPrices.med); });
  document.getElementById('btnIncPriceMax')?.addEventListener('click', () => { if (compPriceInp) compPriceInp.value = String(marketPrices.max); });
  document.querySelectorAll('[data-inc-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!compDescText) return;
      const addTxt = btn.dataset.incChip || '';
      let cur = compDescText.value.replace(/\s*—\s*Immobiliare Giancani\s*$/i, '').trim();
      cur = cur ? `${cur}, ${addTxt}.` : addTxt;
      compDescText.value = `${cur} — Immobiliare Giancani`;
    });
  });

  document.getElementById('btnIncCompApplyAll')?.addEventListener('click', () => {
    const d = smartComposedData || {};
    if (Array.isArray(d.proprietari) && d.proprietari.length) {
      incState.venditori = d.proprietari.map((p) => {
        const v = createEmptyVendor();
        v.nome = String(p.nome || '').toUpperCase();
        v.cf = String(p.cf || '').toUpperCase();
        v.dataNascita = String(p.dataNascita || '');
        v.luogoNascita = String(p.luogoNascita || '').toUpperCase();
        v.sesso = String(p.sesso || 'M').toUpperCase() === 'F' ? 'F' : 'M';
        v.residenza = String(p.residenza || '').toUpperCase();
        v.quota = String(p.quota || '100%');
        return v;
      });
      renderVendors();
    }
    if (Array.isArray(d.catasto) && d.catasto.length) {
      incState.catasto = d.catasto.map((c) => ({
        foglio: String(c.foglio || ''), particella: String(c.particella || ''), sub: String(c.sub || ''),
        categoria: String(c.categoria || ''), consistenza: String(c.consistenza || ''),
        descrizione: String(c.descrizione || d.indirizzo || '')
      }));
      renderCatasto();
    }
    if (d.catasto_tipo && document.getElementById('incCatastoTipo')) document.getElementById('incCatastoTipo').value = d.catasto_tipo;
    if (d.tipologia && document.getElementById('incTipoImmobile')) document.getElementById('incTipoImmobile').value = d.tipologia;
    if (d.indirizzo && document.getElementById('incIndirizzo')) document.getElementById('incIndirizzo').value = d.indirizzo;
    if (d.superficieTesto && document.getElementById('incSuperficie')) document.getElementById('incSuperficie').value = normalizzaMetriQuadri(d.superficieTesto);
    if (compPriceInp?.value && document.getElementById('incPrezzoVendita')) {
      document.getElementById('incPrezzoVendita').value = compPriceInp.value;
      updateCommissionBox();
    }
    if (compDescText?.value && document.getElementById('incNoteLibere')) {
      document.getElementById('incNoteLibere').value = normalizzaMetriQuadri(compDescText.value);
    }
    compModal?.classList.add('hidden');
    showToast('✅ Tutto applicato all\'Incarico! — Immobiliare Giancani');
  });

  document.getElementById('btnIncUploadPdfJpg')?.addEventListener('click', () => inpDocPdfJpg?.click());
  const readOneIncFile = (file) => new Promise((resolve) => {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    const r = new FileReader();
    r.onload = (ev) => {
      if (isPdf) {
        resolve({ base64: ev.target.result, mimeType: 'application/pdf', name: file.name || 'doc.pdf' });
      } else {
        const img = new Image();
        img.onload = () => {
          const maxW = 1400;
          let w = img.width, h = img.height;
          if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve({ base64: cv.toDataURL('image/jpeg', 0.78), mimeType: 'image/jpeg', name: file.name || 'doc.jpg' });
        };
        img.src = ev.target.result;
      }
    };
    r.readAsDataURL(file);
  });
  document.getElementById('btnIncCompMergePdf')?.addEventListener('click', async () => {
    const stM = document.getElementById('incCompMergeStatus');
    if (!lastIncRawFiles.length) {
      if (stM) { stM.style.display = 'block'; stM.style.color = '#b45309'; stM.textContent = '⚠️ Nessun file caricato da unificare.'; }
      return;
    }
    const v0 = incState.venditori[0] || {};
    const titleBase = `${v0.nome || 'Proprietario'} - ${document.getElementById('incIndirizzo')?.value || 'Incarico'}`;
    if (stM) { stM.style.display = 'block'; stM.style.color = '#1d4ed8'; stM.textContent = `⏳ Unificazione di ${lastIncRawFiles.length} file in un unico PDF...`; }
    try {
      const merged = await window.unificaFilesInUnicoPdf(lastIncRawFiles, titleBase);
      window.scaricaBlobPdfLocale(merged.blob, merged.fileName);
      let cloudRes = null;
      try {
        cloudRes = await callGasVisitaRpc('salvaPdfUnificatoDrive', [{ base64: merged.base64, fileName: merged.fileName, folderName: titleBase }]);
      } catch (_) {}
      if (stM) {
        stM.style.color = '#059669';
        stM.innerHTML = cloudRes?.fileUrl
          ? `✅ PDF Unico (${merged.totalPages} pag., ${merged.sizeKb} KB) pronto! <a href="${cloudRes.fileUrl}" target="_blank" style="font-weight:800;color:#166534;">↗ Apri su Drive</a> • <a href="https://wa.me/?text=${encodeURIComponent(`📄 Fascicolo unico PDF: ${cloudRes.fileUrl} — Immobiliare Giancani`)}" target="_blank" style="font-weight:800;color:#047857;">💬 WhatsApp</a>`
          : `✅ PDF Unico scaricato (${merged.totalPages} pag., ${merged.sizeKb} KB)! — Immobiliare Giancani`;
      }
    } catch (e) {
      if (stM) { stM.style.color = '#dc2626'; stM.textContent = '❌ ' + (e.message || e); }
    }
  });

  inpDocPdfJpg?.addEventListener('change', async () => {
    const files = Array.from(inpDocPdfJpg.files || []);
    if (!files.length) return;
    lastIncRawFiles = files.slice(0, 12);
    smartComposedData = null;
    if (compPriceInp) compPriceInp.value = '';
    if (compDescText) compDescText.value = '';
    renderComposerFromCatastoOrSmart(null);
    if (compStatus) {
      compStatus.style.color = '#1d4ed8';
      compStatus.textContent = `⏳ Esame di ${files.length} file in corso... Nel frattempo puoi già vedere e integrare descrizione e prezzo!`;
    }
    compModal?.classList.remove('hidden');
    try {
      const encoded = [];
      for (const f of files.slice(0, 8)) encoded.push(await readOneIncFile(f));
      const res = await callGasVisitaRpc('analizzaEComponiIncaricoSmart', [{ files: encoded }]);
      if (res && res.successo && res.dati) {
        smartComposedData = res.dati;
        renderComposerFromCatastoOrSmart(res.dati);
        if (compStatus) {
          compStatus.style.color = '#059669';
          compStatus.textContent = `✅ Analisi completata (${res.filesLetti} file): controlla descrizione e prezzo proposto e premi "Applica Tutto"!`;
        }
        if (stDocExtract) {
          stDocExtract.style.display = 'block';
          stDocExtract.style.color = '#059669';
          stDocExtract.textContent = `✅ ${files.length} file analizzati nello Smart Composer!`;
        }
      } else {
        throw new Error(res?.messaggio || 'Analisi non riuscita');
      }
    } catch (err) {
      if (compStatus) {
        compStatus.style.color = '#b45309';
        compStatus.textContent = '⚠️ Lettura automatica parziale: puoi comunque comporre descrizione e prezzo dai dati catastali qui sotto.';
      }
    } finally {
      inpDocPdfJpg.value = '';
    }
  });

  // Link Privacy & Consensi Multi-Canale per App "Vendi Con Giancani Immo"
  let privacyPollTimer = null;
  document.getElementById('btnIncPrivacyVendiLink')?.addEventListener('click', async () => {
    const v0 = incState.venditori[0] || {};
    const payload = {
      nome: String(v0.nome || '').trim() || 'Cliente Venditore',
      telefono: getFullPhone(v0),
      email: '',
      indirizzo: (document.getElementById('incIndirizzo')?.value || '').trim()
    };
    const btn = document.getElementById('btnIncPrivacyVendiLink');
    const box = document.getElementById('incPrivacyVendiBox');
    const orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Generazione Link Privacy...'; }
    try {
      const res = await callGasVisitaRpc('generaLinkPrivacyVendiApp', [payload]);
      if (res && res.successo && box) {
        box.style.display = 'block';
        box.innerHTML = `
          <h4 style="margin:0 0 6px;color:#0f766e;">🔐 Link Privacy &amp; Canali (Vendi Con Giancani Immo)</h4>
          <p style="font-size:11.5px;margin:0 0 8px;color:#334155;">
            Include autorizzazione trattamento dati con <strong>aziende esterne</strong> e comunicazioni su <strong>WhatsApp, Telegram, Google Email e numero telefonico</strong>.
          </p>
          <div style="font-size:11px;background:#fff;padding:7px;border-radius:8px;border:1px solid #cbd5e1;word-break:break-all;margin-bottom:8px;">
            <strong>Link Web/App:</strong> <a href="${escapeHtml(res.link)}" target="_blank">${escapeHtml(res.link)}</a><br>
            <strong>Deep Link App:</strong> <code>${escapeHtml(res.deepLink)}</code>
          </div>
          <div id="incPrivLiveStatus" style="font-size:12px;font-weight:700;color:#b45309;margin-bottom:8px;">⏳ In attesa di accettazione del cliente...</div>
          <div class="row-actions" style="flex-wrap:wrap;gap:6px;">
            <button type="button" id="btnIncPrivCopy" class="btn btn-outline btn-sm" style="flex:1;">📋 Copia Link</button>
            <button type="button" id="btnIncPrivWa" class="btn btn-emerald btn-sm" style="flex:1;">💬 WhatsApp</button>
            ${res.smsUri ? `<a href="${escapeHtml(res.smsUri)}" class="btn btn-cyan btn-sm" style="flex:1;text-decoration:none;">📱 SMS</a>` : ''}
          </div>
        `;
        document.getElementById('btnIncPrivCopy')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(res.link);
          showToast('📋 Link Privacy Vendi App copiato!');
        });
        document.getElementById('btnIncPrivWa')?.addEventListener('click', () => {
          if (window.GiancaniNative?.openWhatsAppShare) {
            window.GiancaniNative.openWhatsAppShare(payload.telefono || '', res.waText || res.link);
          } else {
            window.open(res.waUrl, '_blank');
          }
        });
        if (privacyPollTimer) clearInterval(privacyPollTimer);
        privacyPollTimer = setInterval(async () => {
          try {
            const st = await callGasVisitaRpc('controllaStatoPrivacyVendi', [res.token]);
            if (st && st.successo && st.stato === 'ACCETTATO') {
              clearInterval(privacyPollTimer);
              const el = document.getElementById('incPrivLiveStatus');
              if (el) {
                el.style.color = '#059669';
                el.textContent = `✅ Accettato il ${st.acceptedAt} (${(st.canaliAutorizzati || []).join(', ')}) — Immobiliare Giancani`;
              }
              showToast('✅ Privacy & Canali accettati dal cliente!');
            }
          } catch (_) {}
        }, 4500);
        showToast('🔐 Link Privacy Vendi App pronto!');
      } else {
        alert('❌ ' + ((res && res.messaggio) || 'Errore generazione link privacy'));
      }
    } catch (err) {
      alert('❌ Errore connessione: ' + (err?.message || err));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  });

  // Invio Finale Incarico
  document.getElementById('btnIncSubmitFinal')?.addEventListener('click', async () => {
    if (!incState.venditori.length || !incState.venditori.some((v) => String(v.nome || '').trim())) {
      alert('Inserisci almeno un Venditore / Proprietario nello Step 2! — Immobiliare Giancani');
      setStep(2);
      return;
    }
    const tipoFirma = document.getElementById('incTipoFirma')?.value || 'digitale';
    if (tipoFirma === 'remota') {
      await generaEVisualizzaLinkOtpIncarico();
      return;
    }
    if (tipoFirma === 'digitale' && incState.venditori.some((v) => !v.otpVerified)) {
      if (confirm('Il cliente non ha ancora confermato l\'OTP sullo schermo. Vuoi generare ora il Link Firma + OTP da inviare o far scansionare al cliente?')) {
        await generaEVisualizzaLinkOtpIncarico();
        return;
      }
      setStep(2);
      return;
    }
    if (!incState.catasto.length) {
      alert('Inserisci almeno una riga catastale nello Step 3! — Immobiliare Giancani');
      setStep(3);
      return;
    }

    const pkt = buildIncaricoPacket();
    const btn = document.getElementById('btnIncSubmitFinal');
    const origTxt = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ DarIA sta generando l’Incarico & PDF...'; }

    const resBox = document.getElementById('incResultBox');
    const qrWrap = document.getElementById('incQrWrap');
    const qrImg = document.getElementById('incQrImg');
    const linksWrap = document.getElementById('incRemoteLinksWrap');
    const pdfLink = document.getElementById('incResPdfLink');
    const waBtn = document.getElementById('incResWaBtn');

    try {
      const res = await callGasVisitaRpc('salvaDatiIncarico', [pkt]);
      if (res && res.successo && res.urlPdf) {
          if (incState.idBozza) {
            callGasVisitaRpc('completaBozzaIncarico', [incState.idBozza]).catch(() => {});
          }
          if (linksWrap) linksWrap.style.display = 'none';
          if (qrWrap && qrImg) {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(res.urlPdf)}`;
            qrWrap.style.display = 'block';
          }
          if (pdfLink) {
            pdfLink.href = res.urlPdf;
            pdfLink.style.display = 'inline-flex';
          }
          const vend0 = pkt.venditori[0] || {};
          const msgWa = `🏡 *IMMOBILIARE GIANCANI*\n\nGentile *${vend0.nome || 'Proprietario'}*,\necco il Suo Incarico di Vendita registrato (${pkt.tipoImmobile} — ${pkt.prezzoVendita || '-'} €):\n📄 Apri PDF: ${res.urlPdf}\n\n— Immobiliare Giancani`;
          if (waBtn) {
            waBtn.onclick = () => {
              if (window.GiancaniNative?.openWhatsAppShare) {
                window.GiancaniNative.openWhatsAppShare(vend0.telefono || '', msgWa);
              } else {
                const t = String(vend0.telefono || '').replace(/\D/g, '');
                window.open(`https://wa.me/${t.length === 10 ? '39' + t : t}?text=${encodeURIComponent(msgWa)}`, '_blank');
              }
            };
          }

          let saved = [];
          try { saved = JSON.parse(localStorage.getItem(STORAGE_INCARICHI_INAPP) || '[]'); } catch (_) {}
          saved.unshift({
            id: Date.now(),
            venditori: pkt.venditori.map((x) => x.nome).filter(Boolean).join(', '),
            telefono: vend0.telefono || '',
            dataIncarico: pkt.dataIncarico,
            tipoImmobile: pkt.tipoImmobile,
            tipoIncarico: pkt.tipoIncarico,
            prezzoVendita: pkt.prezzoVendita,
            tipoFirma: pkt.tipoFirma,
            urlPdf: res.urlPdf
          });
          localStorage.setItem(STORAGE_INCARICHI_INAPP, JSON.stringify(saved.slice(0, 40)));
          renderSavedIncarichi();

          if (resBox) {
            resBox.style.display = 'block';
            resBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          showToast('✅ Incarico di Vendita salvato e PDF generato!');
        } else {
          alert('❌ ' + ((res && res.messaggio) || 'Errore salvataggio incarico sul server'));
        }
    } catch (err) {
      alert('❌ Errore connessione server Incarichi: ' + (err?.message || err));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = origTxt; }
    }
  });

  renderVendors();
  renderCatasto();
  updateCommissionBox();
  renderSavedIncarichi();
  setStep(1);
  initIncarichiAgentePanel(() => buildIncaricoPacket());
}
