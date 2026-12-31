import { getSettings, saveLogoDataUrl } from './storage.js';
import { avviaAnteprimaLogoCanvas } from './video_engine.js';
import { caricaAcquirentiCRM, loadCacciatoriDataset, sincronizzaMemoriaCloud } from './crm_venditori_acquirenti.js';
import { loadArchivioColonnaF } from './storage.js';
import {
  state, uiHooks, $, $$, showToast, toggleSideDrawer, ricaricaLogoOggetto
} from './app_core.js';
import {
  renderVenditoriAll, selezionaVndSubTab, ponteVenditoreAInserzione, bindVenditoriEvents
} from './venditori_ui.js';
import {
  renderAcquirentiAll, ponteImmobileAAcquirenti, bindAcquirentiEvents
} from './acquirenti_ui.js';
import { caricaMemoria30Giorni, getStatoMemoriaItem, caricaVisti } from './crm_venditori_acquirenti.js';
import {
  selezionaInsSubTab, initInserzioniGeneratorUI, caricaCartelleDrive,
  caricaElencoFogliSheet, caricaGraficheDelGiorno0840, bindGalleriaEvents
} from './galleria_ui.js';
import { initGalleryScannerUI } from './gallery_scanner_ui.js';
import {
  ponteImmobileAMontaVideo, aggiornaListaMedia, aggiornaPlaylistUI,
  aggiornaWaveformTimeline, renderTimelineStudio, aggiornaInfoDurataPreview,
  stopTimelinePlayback, renderVisualTransitionsGallery, popolaSelectLiveImmobili,
  bindVideoDirettaEvents
} from './video_diretta_ui.js';
import {
  renderGrigliaModuliSettore, initDocViewerModal, initTutorialModal,
  initFoglioVisitaWidget, initIncaricoVenditaWidget, initSimulatoreMutuoWidget, initAgendaGiornoWidget
} from './agenda_fogli_visita.js';
import { caricaPubblicazioniVenditori, selezionaPvSubTab } from './pubblicazioni_venditori_ui.js';
import { initCaveauWhatsappUI } from './caveau_whatsapp_ui.js';
import { initSezioneTecnicoUI } from './sezione_tecnico_ui.js';

let caveauInit = false;
let tecnicoInit = false;
let favaraMapsInit = false;
let openclawChatInit = false;

const STEP_AREA_TITLES = {
  0: '🏠 Home • 6 Aree Rapide',
  1: '📢 Annunci Privati, Agenzie & XML',
  2: '🤝 Acquirenti & Simulatore Mutuo',
  3: '🎨 Grafiche 08:40 & Carica su Drive',
  4: '🎬 Studio Video & Timeline Touch',
  5: '📺 Visite, Agenda & Live TV 24H',
  6: '📡 Annunci Pubblicati (Feed XML)',
  7: '🔐 Pubblicazioni Clienti Venditori',
  8: '💬 Caveau Clienti (Chat Privata)',
  9: '📐 Ufficio Tecnico',
  10: '🗺️ Giancani Maps — Favara',
  12: '🤖 Chat OpenClaw — Messaggi, PDF & Foto'
};

function aggiornaBadgeNatAndroid(count) {
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.syncCacciatoriMonitorState === 'function') {
      window.GiancaniNative.syncCacciatoriMonitorState(
        localStorage.getItem('GIANCANI_MEMORIA_30GG') || '{}',
        localStorage.getItem('GIANCANI_PROMOSSI_PRIVATI') || '[]',
        localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_ID') || '[]',
        localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_TEL') || '[]'
      );
    }
    if (window.GiancaniNative && typeof window.GiancaniNative.updateAnnunciBadge === 'function') {
      window.GiancaniNative.updateAnnunciBadge(Number(count) || 0);
    }
    if (navigator.setAppBadge) {
      if (count > 0) navigator.setAppBadge(count).catch(() => {});
      else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    }
  } catch {}
}

function aggiornaGlobalKpiStrip() {
  const mem = caricaMemoria30Giorni(state.cacciatoriMemCloud);
  const visti = caricaVisti();
  const hasRecapito = (x) => Boolean((x.telefono && String(x.telefono).replace(/\D/g, '').length >= 8) || (x.email_contatto && String(x.email_contatto).includes('@')));
  const nonVistiAnnunci = state.cacciatoriList.filter(
    (x) => x.cat === 'privato' && hasRecapito(x) && !visti.includes(x.id) && !getStatoMemoriaItem(x, mem)
  ).length;
  const readyVnd = state.cacciatoriList.filter((x) => x.cat === 'privato' && (x.telefono || x.email_contatto)).length;
  const acqCount = state.acquirenti.length;
  const insCount = state.sheetImmobili.length || state.archivio.length;
  const clipCount = state.timelineClips.length;
  const todayStr = new Date().toISOString().slice(0, 10);
  const graficheVisteOggi = localStorage.getItem('GIANCANI_GRAFICHE_SEEN_DAY') === todayStr;
  const graficheCount = graficheVisteOggi ? 0 : Math.max(0, state.grafiche0840Count || 0);

  if ($('#kpiStripVenditori')) $('#kpiStripVenditori').textContent = String(nonVistiAnnunci);
  if ($('#kpiStripAcquirenti')) $('#kpiStripAcquirenti').textContent = String(acqCount);
  if ($('#kpiStripInserzioni')) $('#kpiStripInserzioni').textContent = String(insCount);
  if ($('#kpiStripClip')) $('#kpiStripClip').textContent = String(clipCount);

  if ($('#homeBadgeVenditori')) $('#homeBadgeVenditori').textContent = String(nonVistiAnnunci);
  if ($('#homeBadgeAcquirenti')) $('#homeBadgeAcquirenti').textContent = String(acqCount);
  if ($('#homeBadgeGalleria')) $('#homeBadgeGalleria').textContent = String(insCount);

  if ($('#drawerBadgeVnd')) $('#drawerBadgeVnd').textContent = String(nonVistiAnnunci);
  if ($('#drawerBadgeAcq')) $('#drawerBadgeAcq').textContent = String(acqCount);
  if ($('#drawerBadgeIns')) $('#drawerBadgeIns').textContent = String(insCount);
  if ($('#drawerBadgeClip')) $('#drawerBadgeClip').textContent = String(clipCount);

  const setTileBadge = (sel, val) => {
    const el = $(sel);
    if (!el) return;
    el.textContent = String(val);
    el.style.display = val > 0 ? 'inline-flex' : 'none';
  };
  setTileBadge('#tileBadgeAnnunci', nonVistiAnnunci);
  setTileBadge('#tileBadgeGrafiche', graficheCount);
  setTileBadge('#tileBadgeDriveQueue', state.uploadQueueFiles.length);
  setTileBadge('#tileBadgeClip', clipCount);
  setTileBadge('#tileBadgeAcquirenti', acqCount);
  setTileBadge('#navBadgeAnnunci', nonVistiAnnunci);

  aggiornaBadgeNatAndroid(nonVistiAnnunci);
}

function avviaPreviewLogoStep2() {
  if (state.stopLogoPreview) { state.stopLogoPreview(); state.stopLogoPreview = null; }
  const cvs = $('#previewLogoCanvas');
  if (cvs) state.stopLogoPreview = avviaAnteprimaLogoCanvas(cvs, state.logoUrl);
}

function goStep(n) {
  state.step = n;
  toggleSideDrawer(false);
  document.body.classList.toggle('is-home-step', n === 0);
  if ($('#btnBackHomeTile')) $('#btnBackHomeTile').style.display = n === 0 ? 'none' : 'inline-flex';
  $$('.step-panel').forEach((el) => {
    const match = Number(el.dataset.step) === n;
    el.classList.toggle('active', match);
    if (el.id === 'step-annunci-pubblicati' || el.id === 'step-pubblicazioni-venditori') {
      el.style.display = match ? 'block' : 'none';
    }
  });
  $$('.nav-btn').forEach((el) => el.classList.toggle('active', Number(el.dataset.step) === n));
  $$('[data-drawer-step]').forEach((el) => el.classList.toggle('active', Number(el.dataset.drawerStep) === n));
  if ($('#lblCurrentAreaTop')) $('#lblCurrentAreaTop').textContent = STEP_AREA_TITLES[n] || STEP_AREA_TITLES[0];

  if (n === 1) {
    renderVenditoriAll();
  }
  if (n === 2) renderAcquirentiAll();
  if (n === 3) {
    if (!state.driveLoaded) caricaCartelleDrive();
  }
  if (n === 4) {
    avviaPreviewLogoStep2();
    aggiornaInfoDurataPreview();
    renderTimelineStudio();
    renderVisualTransitionsGallery();
  } else {
    if (state.stopLogoPreview) { state.stopLogoPreview(); state.stopLogoPreview = null; }
    stopTimelinePlayback();
  }
  if (n === 5) popolaSelectLiveImmobili();
  if (n === 7) caricaPubblicazioniVenditori();
  if (n === 8 && !caveauInit) { caveauInit = true; initCaveauWhatsappUI(); }
  if (n === 9 && !tecnicoInit) { tecnicoInit = true; initSezioneTecnicoUI(); }
  if (n === 10 && window.initFavaraMapsUI) {
    if (!favaraMapsInit) { favaraMapsInit = true; window.initFavaraMapsUI('favaraMapsRoot', { dataBase: './data' }); }
    setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
  }
  if (n === 12 && window.initOpenClawChatUI) {
    if (!openclawChatInit) { openclawChatInit = true; window.initOpenClawChatUI('openclawChatRoot'); }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Registra i ponti condivisi per i moduli di settore
window.uiGoStep = (n) => goStep(n);
const apriTecnicoFallback = (nome) => {
  goStep(9);
  setTimeout(() => {
    if (window.apriTecnicoPerCliente !== apriTecnicoFallback) window.apriTecnicoPerCliente(nome);
  }, 300);
};
window.apriTecnicoPerCliente = window.apriTecnicoPerCliente || apriTecnicoFallback;
Object.assign(uiHooks, {
  goStep,
  aggiornaGlobalKpiStrip,
  renderVenditoriAll,
  renderAcquirentiAll,
  ponteVenditoreAInserzione,
  ponteImmobileAMontaVideo,
  ponteImmobileAAcquirenti,
  caricaCartelleDrive,
  caricaElencoFogliSheet,
  popolaSelectLiveImmobili,
  aggiornaListaMedia,
  aggiornaPlaylistUI,
  aggiornaWaveformTimeline,
  renderTimelineStudio,
  aggiornaInfoDurataPreview,
  stopTimelinePlayback,
  avviaPreviewLogoStep2,
  ricaricaLogoOggetto
});

function bindNavigationEvents() {
  // Delegazione globale robusta: funziona sempre anche prima/dopo il caricamento dati
  document.addEventListener('click', (e) => {
    const vndBtn = e.target.closest('[data-home-vnd-sub]');
    if (vndBtn) {
      e.stopPropagation();
      goStep(1);
      try { selezionaVndSubTab(vndBtn.dataset.homeVndSub); } catch {}
      return;
    }
    const insBtn = e.target.closest('[data-home-ins-sub]');
    if (insBtn) {
      e.stopPropagation();
      goStep(3);
      try { selezionaInsSubTab(insBtn.dataset.homeInsSub); } catch {}
      return;
    }
    const drawerStepBtn = e.target.closest('[data-drawer-step]');
    if (drawerStepBtn) {
      goStep(Number(drawerStepBtn.dataset.drawerStep));
      return;
    }
    const navBtn = e.target.closest('.nav-btn');
    if (navBtn) {
      const st = Number(navBtn.dataset.step);
      if (st === 1) state.vndViewMode = 'swipe';
      goStep(st);
      return;
    }
    const tileBtn = e.target.closest('[data-tile-step]');
    if (tileBtn) {
      const targetStep = Number(tileBtn.dataset.tileStep);
      const sub = tileBtn.dataset.tileSub || '';
      goStep(targetStep);
      if (targetStep === 3 && sub) {
        try { selezionaInsSubTab(sub); } catch {}
        if (sub === 'grafiche0840') {
          try { caricaGraficheDelGiorno0840(false); } catch {}
          try { window.GiancaniNative?.clearSeenNotification?.('grafiche'); } catch {}
        }
      }
      if (targetStep === 1) {
        state.vndViewMode = 'swipe'; // auto-restore swipe
        if (sub) state.vndSwipeSection = sub;
        try { renderVenditoriAll(); } catch {}
      }
      return;
    }
    const quickPlusBtn = e.target.closest('[data-quick-plus]');
    if (quickPlusBtn) {
      $('#modalQuickPlusSheet')?.classList.remove('open');
      const act = quickPlusBtn.dataset.quickPlus;
      if (act === 'upload') { goStep(3); try { selezionaInsSubTab('upload'); } catch {} }
      else if (act === 'grafiche0840') { goStep(3); try { selezionaInsSubTab('grafiche0840'); caricaGraficheDelGiorno0840(false); } catch {} }
      else if (act === 'fogli_visita') {
        state.vndViewMode = 'lista';
        goStep(1);
        try { selezionaVndSubTab('fogli_visita'); } catch {}
      } else if (act === 'incarico') {
        state.vndViewMode = 'lista';
        goStep(1);
        try { selezionaVndSubTab('incarico'); } catch {}
      } else if (act === 'video') {
        goStep(4);
      }
      return;
    }
    const jumpBtn = e.target.closest('[data-jump-step]');
    if (jumpBtn) {
      if (e.target.closest('button') && e.target.closest('button') !== jumpBtn) return;
      goStep(Number(jumpBtn.dataset.jumpStep));
    }
  });

  if ($('#btnBackHomeTile')) $('#btnBackHomeTile').onclick = () => goStep(0);
  if ($('#btnQuickActionPlus')) $('#btnQuickActionPlus').onclick = () => $('#modalQuickPlusSheet')?.classList.add('open');
  if ($('#btnCloseQuickPlus')) $('#btnCloseQuickPlus').onclick = () => $('#modalQuickPlusSheet')?.classList.remove('open');
  if ($('#btnOpenDrawer')) $('#btnOpenDrawer').onclick = () => toggleSideDrawer(true);
  if ($('#btnCloseDrawer')) $('#btnCloseDrawer').onclick = () => toggleSideDrawer(false);
  if ($('#sideDrawerOverlay')) $('#sideDrawerOverlay').onclick = () => toggleSideDrawer(false);
  if ($('#btnGoHomeTop')) $('#btnGoHomeTop').onclick = () => goStep(0);
  if ($('#imgLogoHeader')) $('#imgLogoHeader').onclick = () => goStep(0);
  if ($('#brandHomeClick')) $('#brandHomeClick').onclick = () => goStep(0);

  if ($('#btnDrawerOpenSuno')) $('#btnDrawerOpenSuno').onclick = () => {
    goStep(4);
    setTimeout(() => $('#btnOpenSunoModal')?.click(), 180);
  };
  if ($('#btnDrawerOpenArchivio')) $('#btnDrawerOpenArchivio').onclick = () => {
    goStep(4);
    setTimeout(() => $('#btnPickArchivio')?.click(), 180);
  };
  if ($('#btnDrawerSyncCloud')) $('#btnDrawerSyncCloud').onclick = () => {
    toggleSideDrawer(false);
    $('#btnGlobalSync')?.click();
  };
  if ($('#btnDrawerIncaricoDoc')) $('#btnDrawerIncaricoDoc').onclick = () => {
    toggleSideDrawer(false);
    goStep(1);
    try { selezionaVndSubTab('incarico'); } catch {}
  };
  if ($('#btnDrawerFoglioDoc')) $('#btnDrawerFoglioDoc').onclick = () => {
    toggleSideDrawer(false);
    goStep(1);
    try { selezionaVndSubTab('fogli_visita'); } catch {}
  };
}

async function init() {
  // 1) Collega SUBITO la navigazione così i clic funzionano sempre al 100%
  document.body.classList.add('is-home-step');
  try { bindNavigationEvents(); } catch (e) { console.error('Nav bind error:', e); }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=22').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); state.deferredPrompt = e;
    if ($('#btnInstallPwa')) $('#btnInstallPwa').style.display = 'inline-flex';
  });
  if ($('#btnInstallPwa')) {
    $('#btnInstallPwa').onclick = async () => {
      if (!state.deferredPrompt) return;
      state.deferredPrompt.prompt();
      await state.deferredPrompt.userChoice;
      state.deferredPrompt = null;
      if ($('#btnInstallPwa')) $('#btnInstallPwa').style.display = 'none';
    };
  }

  try {
    await ricaricaLogoOggetto();
  } catch (e) { console.warn('Logo init fallback:', e); }
  if ($('#imgLogoHeader')) $('#imgLogoHeader').src = state.logoUrl;
  if ($('#imgLogoDrawer')) $('#imgLogoDrawer').src = state.logoUrl;

  try {
    const settings = getSettings();
    if ($('#inpGeminiKey')) $('#inpGeminiKey').value = settings.geminiKey || '';
    if ($('#inpTelefono')) $('#inpTelefono').value = settings.telefono || '320 166 7156';
  } catch (e) { console.warn('Settings init fallback:', e); }

  try {
    const [caccData, archivioData] = await Promise.all([
      loadCacciatoriDataset().catch(() => ({ dataset: [], memoriaCloud: {} })),
      loadArchivioColonnaF().catch(() => [])
    ]);
    state.cacciatoriList = caccData.dataset || [];
    state.cacciatoriMemCloud = caccData.memoriaCloud || {};
    state.archivio = archivioData || [];
  } catch (e) { console.warn('Dataset init fallback:', e); }

  try { state.acquirenti = caricaAcquirentiCRM(); } catch (e) { state.acquirenti = []; }

  const safeRun = (label, fn) => {
    try { fn(); } catch (e) { console.error(`[Init ${label}]`, e); }
  };

  safeRun('InserzioniGenerator', () => initInserzioniGeneratorUI());
  safeRun('GalleryScanner', () => initGalleryScannerUI());
  if ($('#btnHomeOpenInvito')) {
    $('#btnHomeOpenInvito').onclick = () => {
      goStep(7);
      selezionaPvSubTab('invito');
    };
  }
  safeRun('Venditori', () => renderVenditoriAll());
  safeRun('Acquirenti', () => renderAcquirentiAll());
  safeRun('VisualTransitions', () => renderVisualTransitionsGallery());
  safeRun('GlobalKpi', () => aggiornaGlobalKpiStrip());

  sincronizzaMemoriaCloud().then((m) => {
    Object.assign(state.cacciatoriMemCloud, m || {});
    safeRun('VenditoriSync', () => renderVenditoriAll());
    safeRun('GlobalKpiSync', () => aggiornaGlobalKpiStrip());
  }).catch(() => {});

  if ($('#btnGlobalSync')) {
    $('#btnGlobalSync').onclick = async () => {
      showToast('🔄 Sincronizzazione Cloud 30gg & Drive...');
      const [m] = await Promise.all([sincronizzaMemoriaCloud().catch(() => ({})), caricaCartelleDrive().catch(() => {})]);
      Object.assign(state.cacciatoriMemCloud, m || {});
      safeRun('VenditoriSyncBtn', () => renderVenditoriAll());
      safeRun('GlobalKpiSyncBtn', () => aggiornaGlobalKpiStrip());
      showToast('✅ Tutto sincronizzato con il Cloud!');
    };
  }

  if ($('#inpLogoFile')) {
    $('#inpLogoFile').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        await saveLogoDataUrl(reader.result);
        await ricaricaLogoOggetto();
        if ($('#imgLogoHeader')) $('#imgLogoHeader').src = state.logoUrl;
        if ($('#imgLogoDrawer')) $('#imgLogoDrawer').src = state.logoUrl;
        if (state.step === 4) avviaPreviewLogoStep2();
        showToast('✅ Logo aggiornato in tutte le aree!');
      };
      reader.readAsDataURL(f);
    };
  }

  // Binding modulari di settore (protetti singolarmente)
  safeRun('bindVenditori', () => bindVenditoriEvents());
  safeRun('bindAcquirenti', () => bindAcquirentiEvents());
  safeRun('bindGalleria', () => bindGalleriaEvents());
  safeRun('bindVideoDiretta', () => bindVideoDirettaEvents());

  safeRun('aggiornaListaMedia', () => aggiornaListaMedia());
  safeRun('aggiornaPlaylistUI', () => aggiornaPlaylistUI());
  safeRun('aggiornaWaveformTimeline', () => aggiornaWaveformTimeline());
  safeRun('initDocViewerModal', () => initDocViewerModal());
  safeRun('initTutorialModal', () => initTutorialModal((step) => goStep(step)));
  safeRun('initFoglioVisitaWidget', () => initFoglioVisitaWidget());
  safeRun('initIncaricoVenditaWidget', () => initIncaricoVenditaWidget());
  safeRun('initSimulatoreMutuoWidget', () => initSimulatoreMutuoWidget());
  safeRun('initAgendaGiornoWidget', () => initAgendaGiornoWidget());
  safeRun('sectorDocsAgenda', () => renderGrigliaModuliSettore('agenda', 'sectorDocsAgenda'));
  safeRun('sectorDocsVenditori', () => renderGrigliaModuliSettore('venditori', 'sectorDocsVenditori'));
  safeRun('sectorDocsAcquirenti', () => renderGrigliaModuliSettore('acquirenti', 'sectorDocsAcquirenti'));
  safeRun('sectorDocsStudio', () => renderGrigliaModuliSettore('studio', 'sectorDocsStudio'));
  safeRun('sectorDocsDiretta', () => renderGrigliaModuliSettore('diretta', 'sectorDocsDiretta'));

  // Gestione deep-link da notifiche esterne (Cacciatori Badge o Bot Grafiche 08:00)
  const applyNativeRoute = (step, sub) => {
    const s = Number(step);
    if (!Number.isFinite(s) || s < 0) return;
    goStep(s);
    if (s === 3 && sub === 'grafiche0840') {
      try {
        document.querySelector('[data-ins-sub="grafiche0840"]')?.click();
        window.GiancaniNative?.clearSeenNotification?.('grafiche');
      } catch {}
    } else if (s === 3 && sub === 'galleryscanner') {
      try {
        document.querySelector('[data-ins-sub="galleryscanner"]')?.click();
      } catch {}
    } else if (s === 1 && (sub === 'fogli_visita' || sub === 'incarico')) {
      try { selezionaVndSubTab(sub); } catch {}
    }
  };
  window.__onNativeNavigate = applyNativeRoute;
  try {
    const rawRoute = window.GiancaniNative?.consumePendingRoute?.();
    if (rawRoute) {
      const parsed = JSON.parse(rawRoute);
      applyNativeRoute(parsed.step, parsed.sub);
    }
  } catch {}
}

document.addEventListener('DOMContentLoaded', init);
