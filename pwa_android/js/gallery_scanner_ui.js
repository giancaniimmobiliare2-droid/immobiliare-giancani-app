import { GAS_WEBAPP_URL, state, $, $$, showToast, escapeHtml } from './app_core.js';
import { getSettings } from './storage.js';
import {
  TIPO_IMMOBILE_LIST,
  STATO_IMMOBILE_LIST,
  normalizzaMetriQuadriStr,
  normalizzaPrezzoStr,
  forzaBrandingChiusura,
  deduciStanzaOImmobile,
  generaTestoDescrittivoStanza
} from './generator_engine.js';
import { parseMqNumerico } from './crm_venditori_acquirenti.js';
import {
  selezionaInsSubTab,
  leggiSchedaDrivePayload,
  renderUploadQueueList,
  avviaUploadSuDriveESheet,
  caricaElencoFogliSheet
} from './galleria_ui.js';

const STORAGE_SEEN_KEY = 'GIANCANI_GALLERY_BOT_SEEN_V1';
const STORAGE_LAST_AUTO_KEY = 'GIANCANI_GALLERY_LAST_AUTO_TS';
const STORAGE_HASH_INDEX_KEY = 'GIANCANI_GALLERY_PHOTO_HASHES_V1';
const MS_24_ORE = 24 * 60 * 60 * 1000;

const scannerState = {
  scanning: false,
  aiFiltering: false,
  allScannedGroups: [],
  groups: [],
  activeIdx: 0,
  selectedPhotoIds: new Set(),
  webFileMap: new Map(),      // photoId -> File (fallback Web / Google Foto / Amazon Photos picker)
  thumbCache: new Map(),      // photoId -> dataUrl / objectUrl
  dismissedDupKey: '',        // evita di ri-bloccare sullo stesso avviso se l'utente clicca "No, è diverso"
  inFlightCallback: null,
  selectedYear: 'all',
  selectedMonth: 'all'
};

function getSelectedPeriodBounds() {
  const yrRaw = $('#gscanFilterYear')?.value || scannerState.selectedYear || 'all';
  const moRaw = $('#gscanFilterMonth')?.value || scannerState.selectedMonth || 'all';
  const now = new Date();
  const curYear = now.getFullYear();
  if (yrRaw === 'all') {
    const startMs = new Date(curYear - 9, 0, 1, 0, 0, 0, 0).getTime();
    return { year: 'all', month: moRaw, startMs, endMs: Date.now(), maxDays: 3650, label: 'Ultimi 10 anni' };
  }
  const yr = Number(yrRaw);
  if (moRaw !== 'all') {
    const mIdx = Math.max(0, Math.min(11, Number(moRaw) - 1));
    const startMs = new Date(yr, mIdx, 1, 0, 0, 0, 0).getTime();
    const endMs = new Date(yr, mIdx + 1, 0, 23, 59, 59, 999).getTime();
    const maxDays = Math.max(30, Math.ceil((Date.now() - startMs) / MS_24_ORE) + 2);
    const mName = new Date(yr, mIdx, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
    return { year: yr, month: Number(moRaw), startMs, endMs, maxDays, label: mName };
  }
  const startMs = new Date(yr, 0, 1, 0, 0, 0, 0).getTime();
  const endMs = new Date(yr, 11, 31, 23, 59, 59, 999).getTime();
  const maxDays = Math.max(365, Math.ceil((Date.now() - startMs) / MS_24_ORE) + 2);
  return { year: yr, month: 'all', startMs, endMs, maxDays, label: `Anno ${yr}` };
}

function updateCloudYearLinks() {
  const yrRaw = $('#gscanFilterYear')?.value || 'all';
  const hasYr = yrRaw !== 'all';
  const gLnk = $('#lnkGscanGooglePhotosYear');
  const aLnk = $('#lnkGscanAmazonPhotosYear');
  if (gLnk) {
    gLnk.href = hasYr ? `https://photos.google.com/search/${encodeURIComponent(yrRaw)}` : 'https://photos.google.com/';
    gLnk.textContent = hasYr ? `🔗 Apri Google Foto (${yrRaw}) ↗` : '🔗 Apri Google Foto ↗';
  }
  if (aLnk) {
    aLnk.href = hasYr ? `https://www.amazon.it/photos/all?year=${encodeURIComponent(yrRaw)}` : 'https://www.amazon.it/photos/';
    aLnk.textContent = hasYr ? `🔗 Apri Amazon Photos (${yrRaw}) ↗` : '🔗 Apri Amazon Photos ↗';
  }
}

function groupMatchesPeriod(grp, yearVal, monthVal) {
  const ts = Number(grp?.endTs || grp?.startTs || 0);
  if (!ts) return yearVal === 'all';
  const d = new Date(ts);
  if (yearVal !== 'all' && d.getFullYear() !== Number(yearVal)) return false;
  if (monthVal !== 'all' && (d.getMonth() + 1) !== Number(monthVal)) return false;
  return true;
}

function findSheetMatchForGroup(grp) {
  const sheetList = Array.isArray(state.sheetImmobili) ? state.sheetImmobili : [];
  if (!sheetList.length || !grp) return null;
  const grpName = String(grp.folderName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const d = grp.startTs ? new Date(grp.startTs) : null;
  const yrStr = d ? String(d.getFullYear()) : '';
  for (const sh of sheetList) {
    const clean = String(sh.cleanName || sh.tabName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (grpName.length >= 5 && clean && (clean.includes(grpName) || grpName.includes(clean))) {
      return sh.cleanName || sh.tabName;
    }
    if (yrStr && clean.includes(yrStr) && grpName.length >= 4 && clean.includes(grpName.slice(0, 4))) {
      return sh.cleanName || sh.tabName;
    }
  }
  return null;
}

function applyPeriodFilterAndRender() {
  const yrVal = $('#gscanFilterYear')?.value || 'all';
  const moVal = $('#gscanFilterMonth')?.value || 'all';
  scannerState.selectedYear = yrVal;
  scannerState.selectedMonth = moVal;
  const base = scannerState.allScannedGroups.length ? scannerState.allScannedGroups : scannerState.groups;
  scannerState.groups = base.filter((g) => groupMatchesPeriod(g, yrVal, moVal));
  scannerState.activeIdx = 0;
  renderYearsArchiveMap(base);
  renderActiveGroupCard();
}

function renderYearsArchiveMap(sourceGroups = null) {
  const box = $('#gscanYearsArchiveBox');
  if (!box) return;
  const list = Array.isArray(sourceGroups) ? sourceGroups : (scannerState.allScannedGroups.length ? scannerState.allScannedGroups : scannerState.groups);
  const curY = new Date().getFullYear();
  const byYear = new Map();
  for (let y = curY; y >= curY - 9; y--) {
    byYear.set(y, { total: 0, linked: 0, unlinked: 0 });
  }
  list.forEach((g) => {
    const y = new Date(g.endTs || g.startTs || Date.now()).getFullYear();
    if (!byYear.has(y)) byYear.set(y, { total: 0, linked: 0, unlinked: 0 });
    const row = byYear.get(y);
    row.total++;
    if (findSheetMatchForGroup(g)) row.linked++;
    else row.unlinked++;
  });

  const activeYr = $('#gscanFilterYear')?.value || 'all';
  const hasAny = Array.from(byYear.values()).some((v) => v.total > 0);
  if (!hasAny) {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'block';
  const pills = Array.from(byYear.entries()).map(([y, info]) => {
    const isAct = String(activeYr) === String(y);
    const bg = isAct ? '#0f3d7a' : (info.unlinked > 0 ? '#ecfdf5' : '#f1f5f9');
    const fg = isAct ? '#ffffff' : (info.unlinked > 0 ? '#065f46' : '#475569');
    const br = isAct ? '#0f3d7a' : (info.unlinked > 0 ? '#10b981' : '#cbd5e1');
    const txt = info.total === 0
      ? `${y}: 0`
      : `${y}: ${info.total} (${info.unlinked ? `${info.unlinked} nuove` : `${info.linked} in Sheet`})`;
    return `<button type="button" data-gscan-yr-pill="${y}" style="padding:6px 10px;border-radius:999px;border:1.5px solid ${br};background:${bg};color:${fg};font-size:11.5px;font-weight:800;cursor:pointer;">${escapeHtml(txt)}</button>`;
  }).join('');

  box.innerHTML = `
    <div style="padding:10px; background:#fff; border:1px solid #cbd5e1; border-radius:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <strong style="font-size:12px; color:#0f172a;">📊 Mappa Case per Anni (ultimi 10 anni — tocca un anno per filtrare)</strong>
        <button type="button" id="btnGscanYearAllReset" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;">Tutti i 10 anni</button>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">${pills}</div>
    </div>
  `;
  box.querySelectorAll('[data-gscan-yr-pill]').forEach((b) => {
    b.onclick = () => {
      if ($('#gscanFilterYear')) $('#gscanFilterYear').value = String(b.dataset.gscanYrPill);
      updateCloudYearLinks();
      applyPeriodFilterAndRender();
    };
  });
  const resetBtn = $('#btnGscanYearAllReset');
  if (resetBtn) {
    resetBtn.onclick = () => {
      if ($('#gscanFilterYear')) $('#gscanFilterYear').value = 'all';
      if ($('#gscanFilterMonth')) $('#gscanFilterMonth').value = 'all';
      updateCloudYearLinks();
      applyPeriodFilterAndRender();
    };
  }
}

// ============================================================================
// 1. PERSISTENZA PERMANENTE GRUPPI & PHOTO ID (NON RIPROPONE PIÙ IN FUTURO)
// ============================================================================
function loadSeenStore() {
  try {
    const raw = localStorage.getItem(STORAGE_SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      photoIds: Array.isArray(parsed.photoIds) ? parsed.photoIds.map(String) : [],
      groups: (parsed.groups && typeof parsed.groups === 'object') ? parsed.groups : {}
    };
  } catch {
    return { photoIds: [], groups: {} };
  }
}

function saveSeenStore(store) {
  try {
    const cleanIds = Array.from(new Set((store.photoIds || []).map(String)));
    const cleanStore = { photoIds: cleanIds, groups: store.groups || {} };
    localStorage.setItem(STORAGE_SEEN_KEY, JSON.stringify(cleanStore));
    window.GiancaniNative?.syncGallerySeenIds?.(JSON.stringify(cleanIds));
  } catch (e) {
    console.warn('saveSeenStore error:', e);
  }
}

function loadHashIndex() {
  try {
    const raw = localStorage.getItem(STORAGE_HASH_INDEX_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveHashIndexEntry(titolo, hashes) {
  if (!titolo || !Array.isArray(hashes) || !hashes.length) return;
  try {
    const list = loadHashIndex();
    const filtered = list.filter((it) => it && it.titolo !== titolo);
    filtered.unshift({ titolo, hashes: hashes.slice(0, 8), ts: Date.now() });
    localStorage.setItem(STORAGE_HASH_INDEX_KEY, JSON.stringify(filtered.slice(0, 120)));
  } catch {}
}

function markGroupAsReviewed(group, decision, meta = {}) {
  const store = loadSeenStore();
  const idSet = new Set(store.photoIds || []);
  (group.photos || []).forEach((p) => {
    if (p && p.id !== undefined && p.id !== null) idSet.add(String(p.id));
  });
  store.photoIds = Array.from(idSet);
  store.groups[group.groupId] = {
    groupId: group.groupId,
    folderName: group.folderName || 'Galleria',
    photoCount: (group.photos || []).length,
    decision, // PUBBLICATO | NON_IN_VENDITA | DOPPIONE_ESISTENTE | NON_IMMOBILE
    titolo: meta.titolo || '',
    ts: Date.now(),
    photoIds: (group.photos || []).map((p) => String(p.id))
  };
  saveSeenStore(store);

  // Backup asincrono verso Google Apps Script (se presente connessione; ignora errori silenziosamente)
  try {
    fetch(GAS_WEBAPP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'salva_storico_galleria_scansionata',
        groupId: group.groupId,
        folderName: group.folderName || 'Galleria',
        decision,
        photoCount: (group.photos || []).length,
        titolo: meta.titolo || ''
      })
    }).catch(() => {});
  } catch {}
}

function removeGroupFromSeenStore(groupId) {
  const store = loadSeenStore();
  const entry = store.groups[groupId];
  if (!entry) return;
  const toRemove = new Set((entry.photoIds || []).map(String));
  store.photoIds = (store.photoIds || []).filter((id) => !toRemove.has(String(id)));
  delete store.groups[groupId];
  saveSeenStore(store);
}

// ============================================================================
// 2. PERCEPTUAL dHash (64-BIT) & CONTROLLO DOPPIONI SU SHEET
// ============================================================================
function computeDHashFromImage(imgEl) {
  try {
    const W = 9;
    const H = 8;
    const cvs = document.createElement('canvas');
    cvs.width = W;
    cvs.height = H;
    const ctx = cvs.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.drawImage(imgEl, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;
    const gray = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const idx = i * 4;
      gray[i] = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
    }
    let hex = '';
    let nibble = 0;
    let bitPos = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < 8; x++) {
        const left = gray[y * W + x];
        const right = gray[y * W + x + 1];
        if (left > right) nibble |= (1 << (3 - bitPos));
        bitPos++;
        if (bitPos === 4) {
          hex += nibble.toString(16);
          nibble = 0;
          bitPos = 0;
        }
      }
    }
    return hex;
  } catch {
    return '';
  }
}

function computeDHashFromDataUrl(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl) { resolve(''); return; }
    const img = new Image();
    img.onload = () => resolve(computeDHashFromImage(img));
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

function hammingDistanceHex(hex1, hex2) {
  if (!hex1 || !hex2 || hex1.length !== hex2.length) return 64;
  let dist = 0;
  for (let i = 0; i < hex1.length; i++) {
    let x = (parseInt(hex1[i], 16) ^ parseInt(hex2[i], 16)) & 0xf;
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

function parsePrezzoNum(val) {
  const digits = String(val || '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

function trovaPossibileDoppioneSheet({ titolo = '', zona = '', tipologia = '', prezzo = '', mq = '', hashes = [] }, sheetList = []) {
  // 1) Controllo somiglianza visiva (dHash) sullo storico locale delle foto caricate
  const hashIndex = loadHashIndex();
  if (Array.isArray(hashes) && hashes.length) {
    for (const saved of hashIndex) {
      for (const hNew of hashes) {
        if (!hNew) continue;
        for (const hOld of (saved.hashes || [])) {
          if (hammingDistanceHex(hNew, hOld) <= 8) {
            return {
              found: true,
              motivo: 'Foto molto simili già caricate in precedenza',
              matchName: saved.titolo
            };
          }
        }
      }
    }
  }

  // 2) Controllo testuale/parametrico sui fogli presenti in state.sheetImmobili
  const list = Array.isArray(sheetList) ? sheetList : [];
  if (!list.length) return { found: false, motivo: '', matchName: '' };

  const normZona = String(zona || '').toLowerCase().trim();
  const normTipo = String(tipologia || '').toLowerCase().trim();
  const normTitolo = String(titolo || '').toLowerCase().trim();
  const pNum = parsePrezzoNum(prezzo);
  const mqNum = Number(parseMqNumerico(mq) || 0);

  let bestScore = 0;
  let bestMatch = '';
  let bestReasons = [];

  for (const im of list) {
    const nameStr = String(im.nome || im.label || im.tabName || '').trim();
    const nameLow = nameStr.toLowerCase();
    if (!nameLow) continue;

    let score = 0;
    const reasons = [];

    // Corrispondenza forte su nome / via
    if (normTitolo.length >= 6 && (nameLow.includes(normTitolo) || normTitolo.includes(nameLow))) {
      score += 60;
      reasons.push('nome simile');
    }

    // Corrispondenza su comune/zona dentro il nome foglio o campo zona
    const imZona = String(im.zona || im.comune || nameLow).toLowerCase();
    if (normZona.length >= 3 && imZona.includes(normZona)) {
      score += 28;
      reasons.push(`zona ${zona}`);
    }

    // Corrispondenza tipologia
    const imTipo = String(im.tipoImmobile || im.tipologia || nameLow).toLowerCase();
    if (normTipo.length >= 4 && imTipo.includes(normTipo.split(' ')[0])) {
      score += 22;
      reasons.push(tipologia);
    }

    // Corrispondenza prezzo (+/- 12%)
    const imPrezzo = parsePrezzoNum(im.prezzo);
    if (pNum > 0 && imPrezzo > 0) {
      const diffPct = Math.abs(pNum - imPrezzo) / Math.max(pNum, imPrezzo);
      if (diffPct <= 0.12) {
        score += 25;
        reasons.push('prezzo simile');
      }
    }

    // Corrispondenza superficie (+/- 15%)
    const imMq = Number(parseMqNumerico(im.metriQuadri || im.mq) || 0);
    if (mqNum > 0 && imMq > 0) {
      const diffMq = Math.abs(mqNum - imMq) / Math.max(mqNum, imMq);
      if (diffMq <= 0.15) {
        score += 20;
        reasons.push('superficie simile');
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = nameStr;
      bestReasons = reasons;
    }
  }

  if (bestScore >= 55 && bestMatch) {
    return {
      found: true,
      motivo: bestReasons.join(', '),
      matchName: bestMatch
    };
  }
  return { found: false, motivo: '', matchName: '' };
}

// ============================================================================
// 3. BRIDGE NATIVO ANDROID (365 GG) + FALLBACK WEB / GOOGLE FOTO
// ============================================================================
function hasNativeBridge() {
  return Boolean(window.GiancaniNative && typeof window.GiancaniNative.scanGalleryLastYearAsync === 'function');
}

function normalizeScannedGroup(g) {
  if (!g) return null;
  const folderName = g.folderName || g.bucket || 'Galleria';
  return {
    ...g,
    folderName,
    bucket: folderName,
    photos: Array.isArray(g.photos) ? g.photos : []
  };
}

function ensureLensProgressCss() {
  if (document.getElementById('gscanLensCss')) return;
  const st = document.createElement('style');
  st.id = 'gscanLensCss';
  st.textContent = `
    @keyframes gscanLensOrbit {
      0%   { transform: translate(0px, 0px) rotate(-6deg) scale(1); }
      25%  { transform: translate(10px, -6px) rotate(6deg) scale(1.08); }
      50%  { transform: translate(18px, 2px) rotate(0deg) scale(1.02); }
      75%  { transform: translate(6px, 7px) rotate(-8deg) scale(1.08); }
      100% { transform: translate(0px, 0px) rotate(-6deg) scale(1); }
    }
    @keyframes gscanBarShimmer {
      0% { background-position: 0% 50%; }
      100% { background-position: 200% 50%; }
    }
    .gscan-lens-stage {
      position: relative; width: 52px; height: 42px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: #e0f2fe; border-radius: 12px; border: 1.5px solid #7dd3fc;
    }
    .gscan-lens-house { font-size: 22px; opacity: 0.85; }
    .gscan-lens-icon {
      position: absolute; left: 6px; top: 4px; font-size: 22px;
      animation: gscanLensOrbit 1.55s ease-in-out infinite;
      filter: drop-shadow(0 2px 4px rgba(2,132,199,0.35));
      pointer-events: none;
    }
    .gscan-progress-track {
      width: 100%; height: 14px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-top: 8px;
      box-shadow: inset 0 1px 2px rgba(15,23,42,0.12);
    }
    .gscan-progress-fill {
      height: 100%; border-radius: 999px; transition: width .22s ease;
      background: linear-gradient(90deg, #0284c7, #10b981, #0284c7);
      background-size: 200% 100%;
      animation: gscanBarShimmer 1.6s linear infinite;
    }
  `;
  document.head.appendChild(st);
}

function playScanDoneChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  } catch {}
}

function updateLensProgressBox(boxEl, opts = {}) {
  if (!boxEl) return;
  ensureLensProgressCss();
  const { active = false, pct = 0, title = '', subtitle = '', doneSummary = '', foundCount = 0 } = opts;
  if (active) {
    const p = Math.max(4, Math.min(100, Math.round(Number(pct) || 0)));
    boxEl.style.display = 'block';
    boxEl.innerHTML = `
      <div style="background:#f0f9ff; border:1.5px solid #38bdf8; border-radius:14px; padding:12px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="gscan-lens-stage">
            <span class="gscan-lens-house">🏠</span>
            <span class="gscan-lens-icon">🔍</span>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong style="color:#0c4a6e; font-size:13px;">${escapeHtml(title || 'Controllo galleria in corso...')}</strong>
              <span style="background:#0284c7; color:#fff; font-weight:900; font-size:11.5px; padding:2px 8px; border-radius:999px;">${p}%</span>
            </div>
            <div style="font-size:11.5px; color:#0369a1; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              ${escapeHtml(subtitle || 'Analisi cartelle e foto dell\'ultimo anno...')}
            </div>
          </div>
        </div>
        <div class="gscan-progress-track">
          <div class="gscan-progress-fill" style="width:${p}%;"></div>
        </div>
      </div>
    `;
    return;
  }

  if (doneSummary) {
    const okFound = Number(foundCount) > 0;
    boxEl.style.display = 'block';
    boxEl.innerHTML = `
      <div style="background:${okFound ? '#ecfdf5' : '#eff6ff'}; border:2px solid ${okFound ? '#10b981' : '#3b82f6'}; border-radius:14px; padding:12px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <span style="background:${okFound ? '#10b981' : '#2563eb'}; color:#fff; font-size:11px; font-weight:900; padding:3px 9px; border-radius:999px;">
            🏁 CONTROLLO TERMINATO
          </span>
          <span style="font-size:12px; font-weight:800; color:${okFound ? '#065f46' : '#1e40af'};">
            ${okFound ? `🏡 ${foundCount} possibili case trovate` : '✅ Nessun nuovo immobile trovato'}
          </span>
        </div>
        <div style="font-size:12.5px; color:#0f172a; margin-top:6px; line-height:1.45;">
          ${doneSummary}
        </div>
      </div>
    `;
    return;
  }

  boxEl.style.display = 'none';
  boxEl.innerHTML = '';
}

function getGalleryPermissionSafe() {
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.hasGalleryPermission === 'function') {
      return Boolean(window.GiancaniNative.hasGalleryPermission());
    }
  } catch {}
  return false;
}

function getGalleryAccessModeSafe() {
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.getGalleryAccessMode === 'function') {
      return String(window.GiancaniNative.getGalleryAccessMode() || 'none');
    }
  } catch {}
  return getGalleryPermissionSafe() ? 'full' : 'none';
}

function requestGalleryPermissionAsync() {
  return new Promise((resolve) => {
    if (getGalleryPermissionSafe() && getGalleryAccessModeSafe() === 'full') { resolve(true); return; }
    if (!window.GiancaniNative?.askGalleryPermission) { resolve(false); return; }
    const prevHandler = window.__onGalleryPermissionResult;
    const timer = setTimeout(() => {
      window.__onGalleryPermissionResult = prevHandler;
      resolve(getGalleryPermissionSafe());
    }, 25000);
    window.__onGalleryPermissionResult = (granted) => {
      clearTimeout(timer);
      window.__onGalleryPermissionResult = prevHandler;
      resolve(Boolean(granted));
    };
    window.GiancaniNative.askGalleryPermission();
  });
}

function installNativeScanListeners() {
  if (window.__gscanListenersInstalled) return;
  window.__gscanListenersInstalled = true;

  window.__onGalleryScanProgress = (prog) => {
    const box = $('#gscanProgressBox');
    if (!box) return;
    if (prog && prog.cancelled) {
      scannerState.scanning = false;
      updateLensProgressBox(box, {
        active: false,
        foundCount: scannerState.groups.length,
        doneSummary: 'Selezione Google Foto annullata.'
      });
      return;
    }
    const phase = prog?.phase || 'scan';
    const pct = Number(prog?.pct || 10);
    const folder = prog?.folder || 'Galleria';
    const scanned = Number(prog?.scanned || 0);
    const total = Number(prog?.total || 0);
    const title = phase === 'gphoto'
      ? `☁️ Lettura foto Google Foto (${scanned}/${total || '?'})...`
      : (phase === 'group'
        ? '📊 Analisi sequenze di oltre 4 foto consecutive...'
        : '🔍 Controllo Galleria Telefono (365 giorni)...');
    const sub = total > 0
      ? `${scanned} / ${total} foto controllate • Cartella: ${folder}`
      : folder;
    updateLensProgressBox(box, { active: true, pct, title, subtitle: sub });
  };
}

function runNativeGalleryScanAsync(maxDays = 365, minPhotos = 5, rangeBounds = null) {
  return new Promise((resolve, reject) => {
    if (!hasNativeBridge()) {
      reject(new Error('Bridge galleria nativo non disponibile su browser'));
      return;
    }
    installNativeScanListeners();
    const store = loadSeenStore();
    const seenJson = JSON.stringify(store.photoIds || []);
    const prevSessions = window.__onGalleryScanSessions;
    const prevLegacy = window.__onGalleryScanResult;

    const cleanup = () => {
      clearTimeout(timer);
      window.__onGalleryScanSessions = prevSessions;
      window.__onGalleryScanResult = prevLegacy;
    };

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timeout scansione galleria (oltre 90s)'));
    }, 90000);

    const handleResult = (jsonStr) => {
      cleanup();
      try {
        const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        resolve(res || {});
      } catch (err) {
        reject(err);
      }
    };

    window.__onGalleryScanSessions = handleResult;
    window.__onGalleryScanResult = handleResult;
    if (rangeBounds && typeof window.GiancaniNative.scanGalleryRangeAsync === 'function') {
      window.GiancaniNative.scanGalleryRangeAsync(Number(rangeBounds.startMs || 0), Number(rangeBounds.endMs || 0), minPhotos, seenJson);
    } else {
      window.GiancaniNative.scanGalleryLastYearAsync(maxDays, minPhotos, seenJson);
    }
  });
}

function raggruppaFileWebFallback(fileList, maxDays = 365, minPhotos = 5, rangeBounds = null) {
  const store = loadSeenStore();
  const seenSet = new Set((store.photoIds || []).map(String));
  const now = Date.now();
  const cutoff = rangeBounds?.startMs ? Number(rangeBounds.startMs) : (now - maxDays * MS_24_ORE);
  const endCutoff = rangeBounds?.endMs ? Number(rangeBounds.endMs) : now;
  const HALF_HOUR = 30 * 60 * 1000;

  const validPhotos = [];
  Array.from(fileList || []).forEach((f) => {
    if (!f || !(f.type || '').startsWith('image/')) return;
    const relPath = String(f.webkitRelativePath || f.name || '');
    const lowPath = relPath.toLowerCase();
    if (lowPath.includes('screenshot') || lowPath.includes('schermate')) return;
    const ts = f.lastModified || now;
    if (ts < cutoff || ts > endCutoff) return;
    const pid = `web_${f.name}_${f.size}_${ts}`;
    if (seenSet.has(pid)) return;
    scannerState.webFileMap.set(pid, f);
    const parts = relPath.split('/');
    const folder = parts.length > 1 ? parts[parts.length - 2] : 'Google Foto / Selezione';
    validPhotos.push({ id: pid, uri: pid, name: f.name, ts, size: f.size, folder });
  });

  const byFolder = new Map();
  validPhotos.forEach((p) => {
    if (!byFolder.has(p.folder)) byFolder.set(p.folder, []);
    byFolder.get(p.folder).push(p);
  });

  const groups = [];
  for (const [folder, arr] of byFolder.entries()) {
    arr.sort((a, b) => a.ts - b.ts);
    let session = [];
    const flushSession = () => {
      if (session.length >= minPhotos) {
        const gid = `grp_web_${folder}_${session[0].ts}_${session.length}`.replace(/\s+/g, '_');
        if (!store.groups[gid]) {
          groups.push({
            groupId: gid,
            folderName: folder,
            photoCount: session.length,
            startTs: session[0].ts,
            endTs: session[session.length - 1].ts,
            photos: [...session]
          });
        }
      }
      session = [];
    };
    arr.forEach((p) => {
      if (session.length && (p.ts - session[session.length - 1].ts) > HALF_HOUR) flushSession();
      session.push(p);
    });
    flushSession();
  }
  groups.sort((a, b) => b.endTs - a.endTs);
  return groups;
}

// Carica miniatura o JPEG HD dal bridge nativo oppure File web
function getThumbnailDataUrlAsync(photo, maxDim = 240, quality = 72) {
  return new Promise((resolve) => {
    const pid = String(photo.id);
    if (maxDim <= 260 && scannerState.thumbCache.has(pid)) {
      resolve(scannerState.thumbCache.get(pid));
      return;
    }
    const webFile = scannerState.webFileMap.get(pid);
    if (webFile) {
      const reader = new FileReader();
      reader.onload = () => {
        if (maxDim <= 260) scannerState.thumbCache.set(pid, reader.result);
        resolve(reader.result);
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(webFile);
      return;
    }
    if (window.GiancaniNative?.getGalleryPhotoBase64 && photo.uri && !String(photo.uri).startsWith('http')) {
      setTimeout(() => {
        try {
          const dataUrl = window.GiancaniNative.getGalleryPhotoBase64(photo.uri, maxDim, quality) || '';
          if (maxDim <= 260 && dataUrl) scannerState.thumbCache.set(pid, dataUrl);
          resolve(dataUrl);
        } catch {
          resolve('');
        }
      }, 0);
      return;
    }
    if (photo.thumbUrl && maxDim <= 260) {
      resolve(photo.thumbUrl);
      return;
    }
    if (photo.url && String(photo.url).startsWith('http')) {
      fetch(photo.url)
        .then((r) => r.blob())
        .then((b) => new Promise((res2) => {
          const rd = new FileReader();
          rd.onload = () => res2(rd.result || '');
          rd.onerror = () => res2('');
          rd.readAsDataURL(b);
        }))
        .then((d) => {
          if (maxDim <= 260 && d) scannerState.thumbCache.set(pid, d);
          resolve(d || photo.thumbUrl || '');
        })
        .catch(() => resolve(photo.thumbUrl || ''));
      return;
    }
    resolve('');
  });
}

function dataUrlToFile(dataUrl, fileName) {
  const arr = String(dataUrl).split(',');
  const mimeMatch = (arr[0] || '').match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bstr = atob(arr[1] || '');
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  const safeName = fileName && /\.(jpe?g|png|webp)$/i.test(fileName) ? fileName : `${fileName || 'foto'}.jpg`;
  return new File([u8arr], safeName, { type: mime });
}

// ============================================================================
// 4. PRE-FILTRO LEGGERO AI GEMINI VISION (CASA SÌ / NO)
// ============================================================================
async function classificaGruppoCasaConGemini(group) {
  const apiKey = (getSettings().geminiKey || '').trim();
  if (!apiKey || !(group.photos || []).length) {
    return { isRealEstate: true, skipped: true, tipologia: '', note: '' };
  }
  const samplePhotos = group.photos.slice(0, 2);
  const parts = [];
  for (const p of samplePhotos) {
    const dUrl = await getThumbnailDataUrlAsync(p, 480, 74);
    if (dUrl && dUrl.includes(',')) {
      const [hdr, b64] = dUrl.split(',');
      const mime = (hdr.match(/:(.*?);/) || [])[1] || 'image/jpeg';
      parts.push({ inline_data: { mime_type: mime, data: b64 } });
    }
  }
  if (!parts.length) return { isRealEstate: true, skipped: true, tipologia: '', note: '' };

  parts.push({
    text: `Osserva queste foto provenienti da una cartella chiamata "${group.folderName || 'Fotocamera'}".
Stabilisci se ritraggono un IMMOBILE (appartamento, villa, casa, stanze interne, facciate, cantiere, terrazzo, giardino, garage o terreno) oppure NO (foto personali, pranzi, documenti, eventi, mare/gite senza edificio in vendita).
Rispondi SOLO in JSON valido:
{"isRealEstate": true o false, "tipologia": "Appartamento" o "Villa" o "Casa Indipendente" o "Magazzino / Deposito" o "Terreno Edificabile" o "", "note": "breve descrizione stanze viste"}`
  });

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
        })
      });
      if (!res.ok) continue;
      const data = await res.json();
      const rawTxt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const clean = rawTxt.replace(/```json|```/gi, '').trim();
      const parsed = JSON.parse(clean);
      if (typeof parsed.isRealEstate === 'boolean') {
        return {
          isRealEstate: parsed.isRealEstate,
          skipped: false,
          tipologia: parsed.tipologia || '',
          note: parsed.note || ''
        };
      }
    } catch {}
  }
  return { isRealEstate: true, skipped: true, tipologia: '', note: '' };
}

// ============================================================================
// 5. RENDER GRIGLIA 30-40 FOTO + UI SCHEDA IMMOBILE
// ============================================================================
function buildGalleryPhotoGridHtml(photos, selectedSet, escapeFn) {
  return photos.map((p, idx) => {
    const pid = String(p.id);
    const isSel = selectedSet.has(pid);
    const dateTxt = p.ts ? new Date(p.ts).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
    return `
      <button type="button" data-gscan-toggle="${escapeFn(pid)}"
        style="position:relative; padding:0; border-radius:10px; overflow:hidden; cursor:pointer; background:#f1f5f9; border:${isSel ? '2.5px solid #10b981' : '2px solid #cbd5e1'}; width:100%; aspect-ratio:1/1; display:block;">
        <img data-gscan-img="${escapeFn(pid)}" src="./assets/icon-192.png" alt=""
          style="width:100%; height:100%; object-fit:cover; display:block; opacity:${isSel ? '1' : '0.58'}; transition:opacity .15s;">
        <span data-gscan-check="${escapeFn(pid)}"
          style="position:absolute; top:4px; right:4px; background:${isSel ? '#10b981' : 'rgba(15,23,42,0.65)'}; color:#fff; border-radius:999px; width:22px; height:22px; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:900; box-shadow:0 1px 3px rgba(0,0,0,0.3);">
          ${isSel ? '✓' : ''}
        </span>
        <span style="position:absolute; bottom:0; left:0; right:0; background:linear-gradient(transparent, rgba(15,23,42,0.78)); color:#fff; font-size:9.5px; font-weight:700; padding:8px 4px 3px; text-align:left; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
          #${idx + 1} ${escapeFn(dateTxt)}
        </span>
      </button>
    `;
  }).join('');
}

function aggiornaBadgeGalleryScanner() {
  const pendingCount = scannerState.groups.length;
  const badgeTab = $('#badgeGalleryScanCount');
  if (badgeTab) {
    badgeTab.textContent = String(pendingCount);
    badgeTab.style.display = pendingCount > 0 ? 'inline-block' : 'none';
  }
  const tileBadge = $('#tileBadgeGalleryScan');
  if (tileBadge) {
    tileBadge.textContent = pendingCount > 0 ? `📸 ${pendingCount}` : '';
    tileBadge.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
  }
}

function aggiornaContatoreFotoSelezionate() {
  const grp = scannerState.groups[scannerState.activeIdx];
  const tot = grp ? (grp.photos || []).length : 0;
  const sel = scannerState.selectedPhotoIds.size;
  const lbl = $('#gscanSelectedCount');
  if (lbl) lbl.textContent = `Selezionate: ${sel} / ${tot} foto`;
}

async function lazyLoadGridThumbnails(group) {
  const targetGroupId = group.groupId;
  const photos = group.photos || [];
  for (let i = 0; i < photos.length; i++) {
    // Interrompi se l'utente ha cambiato scheda nel frattempo
    if (!scannerState.groups[scannerState.activeIdx] || scannerState.groups[scannerState.activeIdx].groupId !== targetGroupId) return;
    const p = photos[i];
    const imgEl = document.querySelector(`img[data-gscan-img="${CSS.escape(String(p.id))}"]`);
    if (!imgEl) continue;
    const url = await getThumbnailDataUrlAsync(p, 240, 72);
    if (url && imgEl.isConnected) imgEl.src = url;
  }
}

async function verificaDoppioniLivePerGruppo(group) {
  const box = $('#gscanDupBanner');
  if (!box || !group) return;
  const key = `${group.groupId}_${$('#gscanTitolo')?.value || ''}_${$('#gscanZona')?.value || ''}_${$('#gscanPrezzo')?.value || ''}_${$('#gscanMq')?.value || ''}`;
  if (scannerState.dismissedDupKey === group.groupId) {
    box.style.display = 'none';
    return;
  }

  // Calcola dHash delle prime 2 foto per verificare eventuale ri-scatto di immobile già archiviato
  const hashes = [];
  for (const p of (group.photos || []).slice(0, 2)) {
    const thumb = await getThumbnailDataUrlAsync(p, 240, 72);
    const h = await computeDHashFromDataUrl(thumb);
    if (h) hashes.push(h);
  }

  const check = trovaPossibileDoppioneSheet({
    titolo: $('#gscanTitolo')?.value || '',
    zona: $('#gscanZona')?.value || '',
    tipologia: $('#gscanTipo')?.value || '',
    prezzo: $('#gscanPrezzo')?.value || '',
    mq: $('#gscanMq')?.value || '',
    hashes
  }, state.sheetImmobili);

  if (check.found && key) {
    box.style.display = 'block';
    box.innerHTML = `
      <div style="background:#fef3c7; border:1.5px solid #f59e0b; border-radius:12px; padding:10px 12px;">
        <div style="font-weight:900; color:#92400e; font-size:13px;">
          ⚠️ Possibile Doppione sullo Sheet: "${escapeHtml(check.matchName)}"
        </div>
        <div style="font-size:11.5px; color:#78350f; margin-top:3px;">
          Motivo rilevato: ${escapeHtml(check.motivo || 'Dati o foto simili già presenti')}. È lo stesso immobile già caricato?
        </div>
        <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
          <button type="button" id="btnGscanDupYes" class="btn btn-red btn-sm">✅ Sì, è lo stesso (Segna già fatto)</button>
          <button type="button" id="btnGscanDupNo" class="btn btn-outline btn-sm">🆕 No, è un altro immobile</button>
        </div>
      </div>
    `;
    $('#btnGscanDupYes').onclick = () => {
      markGroupAsReviewed(group, 'DOPPIONE_ESISTENTE', { titolo: check.matchName });
      showToast(`🗑️ Segnato come doppione di "${check.matchName}": non verrà più mostrato!`);
      rimuoviGruppoCorrenteEAvanza();
    };
    $('#btnGscanDupNo').onclick = () => {
      scannerState.dismissedDupKey = group.groupId;
      box.style.display = 'none';
    };
  } else {
    box.style.display = 'none';
  }
}

function renderStoricoEsaminate() {
  const box = $('#gscanHistoryList');
  if (!box) return;
  const store = loadSeenStore();
  const entries = Object.values(store.groups || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  if (!entries.length) {
    box.innerHTML = '<div class="muted" style="font-size:12px;">Nessuna cartella esaminata finora.</div>';
    return;
  }
  const badgeMap = {
    PUBBLICATO: { bg: '#dcfce7', fg: '#166534', lbl: '✅ Pubblicato' },
    NON_IN_VENDITA: { bg: '#fee2e2', fg: '#991b1b', lbl: '❌ Non in vendita' },
    DOPPIONE_ESISTENTE: { bg: '#fef3c7', fg: '#92400e', lbl: '🔁 Doppione Sheet' },
    NON_IMMOBILE: { bg: '#e2e8f0', fg: '#334155', lbl: '🚫 Non casa' }
  };
  box.innerHTML = entries.slice(0, 35).map((e) => {
    const b = badgeMap[e.decision] || badgeMap.NON_IMMOBILE;
    const dt = e.ts ? new Date(e.ts).toLocaleDateString('it-IT') : '';
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px; border:1px solid #e2e8f0; border-radius:10px; background:#fff;">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:800; font-size:12.5px; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            📁 ${escapeHtml(e.folderName || 'Galleria')} ${e.titolo ? `• ${escapeHtml(e.titolo)}` : ''}
          </div>
          <div style="font-size:11px; color:#64748b; margin-top:2px;">
            <span style="background:${b.bg}; color:${b.fg}; padding:1px 6px; border-radius:6px; font-weight:800;">${b.lbl}</span>
            • ${Number(e.photoCount || 0)} foto • ${escapeHtml(dt)}
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-gscan-unlock="${escapeHtml(e.groupId)}" title="Sblocca per rivedere nella prossima scansione">🔓 Rivedi</button>
      </div>
    `;
  }).join('');

  $$('#gscanHistoryList [data-gscan-unlock]').forEach((btn) => {
    btn.onclick = () => {
      removeGroupFromSeenStore(btn.dataset.gscanUnlock);
      renderStoricoEsaminate();
      showToast('🔓 Gruppo sbloccato: premi Scansiona Ora per rivederlo!');
    };
  });
}

function renderActiveGroupCard() {
  const wrap = $('#gscanActiveCard');
  const emptyBox = $('#gscanEmptyState');
  aggiornaBadgeGalleryScanner();
  renderStoricoEsaminate();

  if (!wrap || !emptyBox) return;
  if (!scannerState.groups.length) {
    wrap.style.display = 'none';
    emptyBox.style.display = 'block';
    return;
  }

  if (scannerState.activeIdx >= scannerState.groups.length) scannerState.activeIdx = 0;
  const grp = scannerState.groups[scannerState.activeIdx];
  emptyBox.style.display = 'none';
  wrap.style.display = 'block';

  // Di default seleziona tutte le foto del gruppo (30-40 foto) così l'utente può eventualmente toglierne qualcuna
  scannerState.selectedPhotoIds = new Set((grp.photos || []).map((p) => String(p.id)));
  scannerState.dismissedDupKey = '';

  const dStart = new Date(grp.startTs || Date.now());
  const dateLabel = dStart.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
  const monthYear = dStart.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const folderClean = String(grp.folderName || 'Immobile').replace(/Camera|DCIM|Pictures/gi, '').trim() || 'Immobile';
  const defaultTitle = `${grp.aiTipologia || 'Immobile'} ${folderClean !== 'Immobile' ? folderClean + ' ' : ''}${monthYear}`.trim();

  if ($('#gscanGroupProgress')) {
    $('#gscanGroupProgress').textContent = `Immobile da esaminare ${scannerState.activeIdx + 1} di ${scannerState.groups.length}`;
  }
  if ($('#gscanGroupMeta')) {
    $('#gscanGroupMeta').innerHTML = `📁 <strong>${escapeHtml(grp.folderName || 'Fotocamera')}</strong> • 📅 ${escapeHtml(dateLabel)} • <strong>${(grp.photos || []).length} foto consecutive</strong>`;
  }
  const linkStatusEl = $('#gscanYearLinkStatus');
  const matchedSheet = findSheetMatchForGroup(grp);
  if (linkStatusEl) {
    const yrBadge = dStart.getFullYear();
    linkStatusEl.innerHTML = matchedSheet
      ? `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11.5px;font-weight:800;">✅ Anno ${yrBadge}: Già collegata a "${escapeHtml(matchedSheet)}"</span>`
      : `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11.5px;font-weight:800;">🆕 Anno ${yrBadge}: NON collegata su Sheet — Crea o collega sotto!</span>`;
  }
  const linkSel = $('#gscanLinkExistingSheet');
  if (linkSel) {
    const sheets = Array.isArray(state.sheetImmobili) ? state.sheetImmobili : [];
    const curOpts = ['<option value="">🆕 Crea nuovo immobile nello Sheet</option>'];
    sheets.forEach((sh) => {
      const nm = sh.cleanName || sh.tabName || '';
      if (nm) curOpts.push(`<option value="${escapeHtml(nm)}"${matchedSheet === nm ? ' selected' : ''}>🔗 Collega a: ${escapeHtml(nm)}</option>`);
    });
    linkSel.innerHTML = curOpts.join('');
    linkSel.onchange = () => {
      if (linkSel.value && $('#gscanTitolo')) {
        $('#gscanTitolo').value = linkSel.value;
        showToast(`🔗 Collegamento impostato su "${linkSel.value}": premi SÌ per aggiungere le foto!`);
      }
    };
  }
  if ($('#gscanAiHint')) {
    $('#gscanAiHint').textContent = grp.aiNote ? `🤖 Gemini Vision: ${grp.aiNote}` : '📷 Controlla le foto qui sotto (puoi selezionare/deselezionare singole foto).';
  }
  if ($('#gscanTitolo')) $('#gscanTitolo').value = defaultTitle;
  if ($('#gscanTipo') && grp.aiTipologia && TIPO_IMMOBILE_LIST.includes(grp.aiTipologia)) {
    $('#gscanTipo').value = grp.aiTipologia;
  }
  if ($('#gscanBoxWrap')) {
    const tipoVal = ($('#gscanTipo')?.value || '').toLowerCase();
    $('#gscanBoxWrap').style.display = (tipoVal.includes('appart') || tipoVal.includes('casa') || tipoVal.includes('attico') || tipoVal.includes('villetta')) ? 'flex' : 'none';
  }
  if ($('#gscanSaleFormWrap')) $('#gscanSaleFormWrap').style.display = 'none';

  const gridEl = $('#gscanPhotoGrid');
  if (gridEl) {
    gridEl.innerHTML = buildGalleryPhotoGridHtml(grp.photos || [], scannerState.selectedPhotoIds, escapeHtml);
    gridEl.querySelectorAll('[data-gscan-toggle]').forEach((btn) => {
      btn.onclick = () => {
        const pid = String(btn.dataset.gscanToggle);
        const nowSel = !scannerState.selectedPhotoIds.has(pid);
        if (nowSel) scannerState.selectedPhotoIds.add(pid);
        else scannerState.selectedPhotoIds.delete(pid);

        btn.style.border = nowSel ? '2.5px solid #10b981' : '2px solid #cbd5e1';
        const img = btn.querySelector(`img[data-gscan-img="${CSS.escape(pid)}"]`);
        if (img) img.style.opacity = nowSel ? '1' : '0.58';
        const chk = btn.querySelector(`[data-gscan-check="${CSS.escape(pid)}"]`);
        if (chk) {
          chk.style.background = nowSel ? '#10b981' : 'rgba(15,23,42,0.65)';
          chk.textContent = nowSel ? '✓' : '';
        }
        aggiornaContatoreFotoSelezionate();
      };
    });
  }

  aggiornaContatoreFotoSelezionate();
  lazyLoadGridThumbnails(grp);
  verificaDoppioniLivePerGruppo(grp);
}

function rimuoviGruppoCorrenteEAvanza() {
  if (!scannerState.groups.length) return;
  const [removed] = scannerState.groups.splice(scannerState.activeIdx, 1);
  if (removed && scannerState.allScannedGroups.length) {
    scannerState.allScannedGroups = scannerState.allScannedGroups.filter((g) => g.groupId !== removed.groupId);
  }
  if (scannerState.activeIdx >= scannerState.groups.length) scannerState.activeIdx = 0;
  renderYearsArchiveMap();
  renderActiveGroupCard();
}

// ============================================================================
// 6. SCANSIONE COMPLETA (TELEFONO 365 GG + GOOGLE DRIVE + GOOGLE FOTO CLOUD)
// ============================================================================
async function scansionaCartelleDriveNonPubblicate(progressBox, seenStore) {
  const driveGroups = [];
  try {
    updateLensProgressBox(progressBox, {
      active: true,
      pct: 92,
      title: '☁️ Controllo Cartelle Google Drive / Foto Backup...',
      subtitle: 'Verifica cartelle online non ancora pubblicate su Sheet...'
    });
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_drive_folders`);
    if (!res.ok) return driveGroups;
    const data = await res.json();
    const folders = Array.isArray(data) ? data : (data.folders || []);
    if (!state.sheetImmobili || !state.sheetImmobili.length) {
      await caricaElencoFogliSheet().catch(() => {});
    }
    const sheetNames = new Set((state.sheetImmobili || []).map((im) =>
      String(im.nome || im.label || im.tabName || '').toLowerCase().trim()
    ).filter(Boolean));

    const candidati = folders.filter((f) => {
      const fName = String(f.cleanName || f.name || '').trim();
      const fLow = fName.toLowerCase();
      if (!fName || fLow.includes('screenshot') || fLow.includes('schermate')) return false;
      const gid = `DRV_${f.id || fName}`;
      if (seenStore.groups[gid]) return false;
      if (typeof f.fileCount === 'number' && f.fileCount > 0 && f.fileCount < 5) return false;
      for (const sn of sheetNames) {
        if (sn === fLow || (sn.length >= 6 && (fLow.includes(sn) || sn.includes(fLow)))) return false;
      }
      return true;
    }).slice(0, 6);

    for (let i = 0; i < candidati.length; i++) {
      const f = candidati[i];
      const fName = String(f.cleanName || f.name || 'Drive').trim();
      updateLensProgressBox(progressBox, {
        active: true,
        pct: Math.min(98, 93 + Math.round(((i + 1) / Math.max(1, candidati.length)) * 5)),
        title: `☁️ Analisi Cartella Drive (${i + 1}/${candidati.length})...`,
        subtitle: fName
      });
      const pr = await fetch(`${GAS_WEBAPP_URL}?action=get_drive_folder_preview&id=${encodeURIComponent(f.id)}`).catch(() => null);
      if (!pr || !pr.ok) continue;
      const pData = await pr.json().catch(() => ({}));
      const files = (Array.isArray(pData) ? pData : (pData.files || [])).filter((x) =>
        x && (x.tipo || 'foto').toLowerCase() !== 'video'
      );
      if (files.length < 5) continue;
      const gid = `DRV_${f.id || fName}`;
      const photos = files.map((x, idx) => ({
        id: `drv_${f.id}_${x.id || idx}`,
        uri: x.url || (x.id ? `https://lh3.googleusercontent.com/d/${x.id}` : ''),
        url: x.url || (x.id ? `https://lh3.googleusercontent.com/d/${x.id}` : ''),
        thumbUrl: x.thumbUrl || (x.id ? `https://lh3.googleusercontent.com/d/${x.id}=w320` : ''),
        name: x.name || `foto_${idx + 1}.jpg`,
        ts: Date.now(),
        size: Number(x.size || 0)
      })).filter((x) => x.url);
      if (photos.length >= 5) {
        driveGroups.push({
          groupId: gid,
          folderName: `☁️ Drive: ${fName}`,
          bucket: `Drive/${fName}`,
          startTs: Date.now(),
          endTs: Date.now(),
          count: photos.length,
          photos
        });
      }
    }
  } catch {}
  return driveGroups;
}

function aggiornaBottoneUpgradePermessi() {
  const upBtn = $('#btnGscanUpgradePerm');
  if (!upBtn) return;
  const mode = getGalleryAccessModeSafe();
  upBtn.style.display = (hasNativeBridge() && mode === 'limited') ? 'inline-block' : 'none';
}

async function avviaScansioneGalleria({ silentAuto = false, askPermissionIfNeeded = true } = {}) {
  if (scannerState.scanning) return;
  const statusEl = $('#gscanStatusText');
  const progBox = $('#gscanProgressBox');
  scannerState.scanning = true;
  installNativeScanListeners();

  try {
    if (hasNativeBridge()) {
      aggiornaBottoneUpgradePermessi();
      if (!getGalleryPermissionSafe()) {
        if (!askPermissionIfNeeded || silentAuto) {
          if (statusEl) statusEl.textContent = '🔒 Concedi il permesso Foto/Galleria per scansionare l\'ultimo anno.';
          updateLensProgressBox(progBox, { active: false });
          return;
        }
        updateLensProgressBox(progBox, {
          active: true,
          pct: 5,
          title: '🔐 Attesa permesso Galleria Android...',
          subtitle: 'Consenti accesso completo alle foto per controllare tutte le cartelle (esclusi Screenshot).'
        });
        if (statusEl) statusEl.textContent = '🔐 Richiesta permesso accesso Foto in corso...';
        const granted = await requestGalleryPermissionAsync();
        aggiornaBottoneUpgradePermessi();
        if (!granted) {
          updateLensProgressBox(progBox, {
            active: false,
            foundCount: 0,
            doneSummary: '⚠️ Permesso Foto non concesso. Puoi usare comunque <strong>☁️ Apri Google Foto Cloud</strong> oppure concedere il permesso dalle Impostazioni Android.'
          });
          if (statusEl) statusEl.textContent = '⚠️ Permesso Foto non concesso. Usa "☁️ Apri Google Foto Cloud".';
          return;
        }
      }

      const bounds = getSelectedPeriodBounds();
      updateLensProgressBox(progBox, {
        active: true,
        pct: 10,
        title: `🔍 Scansione (${escapeHtml(bounds.label)}) in corso...`,
        subtitle: 'Controllo cartelle foto del telefono (esclusi Screenshot) + Google Drive...'
      });
      if (statusEl) statusEl.textContent = `🔎 Scansione ${bounds.label} in corso...`;

      const res = await runNativeGalleryScanAsync(bounds.maxDays, 5, bounds);
      if (res.error) {
        updateLensProgressBox(progBox, { active: false, foundCount: 0, doneSummary: `❌ Errore scansione: ${escapeHtml(res.error)}` });
        if (statusEl) statusEl.textContent = `⚠️ ${res.error}`;
        if (!silentAuto) showToast(`⚠️ ${res.error}`);
        return;
      }

      const rawGroups = (Array.isArray(res.groups) ? res.groups : []).map(normalizeScannedGroup).filter(Boolean);
      const stats = res.stats || {};
      localStorage.setItem(STORAGE_LAST_AUTO_KEY, String(Date.now()));
      const seenStore = loadSeenStore();
      const filteredLocal = rawGroups.filter((g) => !seenStore.groups[g.groupId]);

      if (!state.sheetImmobili || !state.sheetImmobili.length) {
        await caricaElencoFogliSheet().catch(() => {});
      }

      // Controllo automatico anche delle cartelle Google Drive non ancora su Sheet
      const driveGroups = await scansionaCartelleDriveNonPubblicate(progBox, seenStore);
      const combinedAll = [...filteredLocal, ...driveGroups];
      scannerState.allScannedGroups = combinedAll;
      const combined = combinedAll.filter((g) => groupMatchesPeriod(g, bounds.year, bounds.month));

      scannerState.groups = combined;
      scannerState.activeIdx = 0;
      renderYearsArchiveMap(combinedAll);

      const modeNote = stats.accessMode === 'limited'
        ? ' <br><span style="color:#b45309;font-weight:700;">⚠️ Hai selezionato "Accesso limitato" su Android: tocca "🔓 Consenti Tutte le Foto" o usa "☁️ Apri Google Foto Cloud".</span>'
        : '';

      const totalViste = Number(stats.validPhotos ?? stats.totalCursor ?? 0);
      const cartelleViste = Number(stats.bucketsCount || 0);
      const giaVisti = Number(stats.alreadySeenGroups || 0);
      const riepilogoHtml = combined.length
        ? `Ho controllato <strong>${totalViste} foto</strong> su <strong>${cartelleViste} cartelle</strong> (+ Drive): trovate <strong>${combined.length} possibili sessioni immobiliari</strong> (&ge; 5 foto).${modeNote}`
        : `Ho controllato <strong>${totalViste} foto</strong> su <strong>${cartelleViste} cartelle</strong> (+ Google Drive)${giaVisti ? ` (${giaVisti} gruppi già esaminati in passato)` : ''}: <strong>nessun nuovo immobile</strong> con più di 4 foto consecutive trovato in locale.<br>💡 Se le tue foto sono solo su <strong>Google Foto Cloud</strong> (liberate dal telefono), tocca <strong>☁️ Apri Google Foto Cloud</strong> qui sopra per importarle al volo!${modeNote}`;

      updateLensProgressBox(progBox, {
        active: false,
        foundCount: combined.length,
        doneSummary: riepilogoHtml
      });

      if (statusEl) {
        statusEl.textContent = combined.length
          ? `✅ Controllo completato: ${combined.length} possibili immobili pronti da verificare.`
          : `✅ Controllo terminato (${totalViste} foto esaminate, nessun nuovo gruppo locale da 5+ foto).`;
      }

      if (!silentAuto) {
        playScanDoneChime();
        showToast(combined.length
          ? `🏁 Controllo finito: trovate ${combined.length} possibili case!`
          : '🏁 Controllo terminato: 0 nuovi immobili in memoria locale (prova ☁️ Google Foto Cloud)');
      }
      renderActiveGroupCard();
    } else {
      const seenStore = loadSeenStore();
      updateLensProgressBox(progBox, {
        active: true,
        pct: 40,
        title: '☁️ Controllo Cartelle Google Drive...',
        subtitle: 'Ricerca immobili su Drive (su Browser scegli anche cartelle locali)...'
      });
      const driveGroups = await scansionaCartelleDriveNonPubblicate(progBox, seenStore);
      scannerState.allScannedGroups = driveGroups;
      const bounds = getSelectedPeriodBounds();
      scannerState.groups = driveGroups.filter((g) => groupMatchesPeriod(g, bounds.year, bounds.month));
      scannerState.activeIdx = 0;
      renderYearsArchiveMap(driveGroups);
      const doneTxt = scannerState.groups.length
        ? `Trovate <strong>${scannerState.groups.length} cartelle Google Drive</strong> (${escapeHtml(bounds.label)}) con 5+ foto non ancora pubblicate su Sheet!`
        : 'Su Web usa <strong>📁 Scegli Cartella Locale</strong> oppure apri Google Foto / Amazon Photos per anno.';
      updateLensProgressBox(progBox, { active: false, foundCount: scannerState.groups.length, doneSummary: doneTxt });
      if (statusEl) statusEl.textContent = scannerState.groups.length ? `✅ Trovate ${scannerState.groups.length} cartelle Drive!` : '💻 Usa "📁 Scegli Cartella Locale" o i link Anno Google/Amazon Photos.';
      if (!silentAuto) playScanDoneChime();
      renderActiveGroupCard();
    }
  } catch (err) {
    updateLensProgressBox(progBox, {
      active: false,
      foundCount: 0,
      doneSummary: `❌ Errore durante il controllo: ${escapeHtml(err.message)}`
    });
    if (statusEl) statusEl.textContent = `❌ Errore scansione: ${err.message}`;
    if (!silentAuto) showToast(`❌ Errore scansione: ${err.message}`);
  } finally {
    scannerState.scanning = false;
  }
}

async function scansionaDieciAnniAnnoPerAnno() {
  if (scannerState.scanning) return;
  const progBox = $('#gscanProgressBox');
  const statusEl = $('#gscanStatusText');
  scannerState.scanning = true;
  installNativeScanListeners();

  try {
    if (!state.sheetImmobili || !state.sheetImmobili.length) {
      await caricaElencoFogliSheet().catch(() => {});
    }
    const seenStore = loadSeenStore();
    const startYear = ($('#gscanFilterYear')?.value && $('#gscanFilterYear').value !== 'all')
      ? Number($('#gscanFilterYear').value)
      : new Date().getFullYear();
    const minYear = Math.min(startYear, new Date().getFullYear()) - 9;
    const seenIdsSet = new Set();
    const collected = [];

    if (hasNativeBridge() && !getGalleryPermissionSafe()) {
      const okPerm = await requestGalleryPermissionAsync();
      aggiornaBottoneUpgradePermessi();
      if (!okPerm) {
        updateLensProgressBox(progBox, {
          active: false,
          foundCount: 0,
          doneSummary: '⚠️ Permesso galleria necessario per la scansione locale 10 anni (puoi usare Google Foto o Amazon Photos qui sopra).'
        });
        return;
      }
    }

    const yearsList = [];
    for (let y = startYear; y >= minYear; y--) yearsList.push(y);

    for (let idx = 0; idx < yearsList.length; idx++) {
      const yr = yearsList[idx];
      const pct = Math.max(8, Math.round(((idx + 1) / (yearsList.length + 1)) * 100));
      updateLensProgressBox(progBox, {
        active: true,
        pct,
        title: `⏮️ Ricerca a ritroso: Anno ${yr} (${idx + 1}/${yearsList.length})...`,
        subtitle: `Trovati finora ${collected.length} gruppi immobili...`
      });
      if (statusEl) statusEl.textContent = `⏮️ Scansione anno ${yr} a ritroso (${idx + 1}/${yearsList.length})...`;

      if (hasNativeBridge()) {
        const startMs = new Date(yr, 0, 1, 0, 0, 0, 0).getTime();
        const endMs = new Date(yr, 11, 31, 23, 59, 59, 999).getTime();
        const maxDays = Math.max(365, Math.ceil((Date.now() - startMs) / MS_24_ORE) + 2);
        const res = await runNativeGalleryScanAsync(maxDays, 5, { startMs, endMs }).catch(() => ({ groups: [] }));
        const raw = (Array.isArray(res.groups) ? res.groups : []).map(normalizeScannedGroup).filter(Boolean);
        raw.forEach((g) => {
          const gy = new Date(g.endTs || g.startTs || Date.now()).getFullYear();
          if (gy === yr && !seenStore.groups[g.groupId] && !seenIdsSet.has(g.groupId)) {
            seenIdsSet.add(g.groupId);
            collected.push(g);
          }
        });
      }
    }

    const driveGroups = await scansionaCartelleDriveNonPubblicate(progBox, seenStore);
    driveGroups.forEach((g) => {
      if (!seenIdsSet.has(g.groupId)) {
        seenIdsSet.add(g.groupId);
        collected.push(g);
      }
    });

    scannerState.allScannedGroups = collected;
    if ($('#gscanFilterYear')) $('#gscanFilterYear').value = 'all';
    if ($('#gscanFilterMonth')) $('#gscanFilterMonth').value = 'all';
    updateCloudYearLinks();
    scannerState.groups = [...collected];
    scannerState.activeIdx = 0;
    renderYearsArchiveMap(collected);

    const summary = collected.length
      ? `Scansione 10 anni completata (${yearsList[yearsList.length - 1]}–${yearsList[0]}): trovati <strong>${collected.length} immobili</strong>! Usa la mappa per anni sopra per aprire subito quelli mancanti sullo Sheet.`
      : 'Scansione 10 anni completata in locale: usa <strong>☁️ Google Foto</strong> o <strong>🟠 Amazon Photos</strong> con il selettore Anno per importare gli archivi cloud.';
    updateLensProgressBox(progBox, { active: false, foundCount: collected.length, doneSummary: summary });
    if (statusEl) statusEl.textContent = `✅ Scansione 10 anni (${yearsList[yearsList.length - 1]}–${yearsList[0]}): ${collected.length} immobili pronti.`;
    playScanDoneChime();
    renderActiveGroupCard();
  } catch (err) {
    updateLensProgressBox(progBox, { active: false, foundCount: 0, doneSummary: `❌ Errore 10 anni: ${escapeHtml(err.message)}` });
  } finally {
    scannerState.scanning = false;
  }
}

function apriCloudPhotosPicker(sourceKind = 'google') {
  const isAmazon = sourceKind === 'amazon';
  const label = isAmazon ? 'Amazon Photos' : 'Google Foto';
  const progBox = $('#gscanProgressBox');
  const statusEl = $('#gscanStatusText');
  installNativeScanListeners();

  const nativeFn = isAmazon
    ? (window.GiancaniNative?.openAmazonPhotosPickerAsync || window.GiancaniNative?.openGooglePhotosPickerAsync)
    : window.GiancaniNative?.openGooglePhotosPickerAsync;

  if (typeof nativeFn === 'function') {
    scannerState.scanning = true;
    const yrTxt = ($('#gscanFilterYear')?.value && $('#gscanFilterYear').value !== 'all') ? ` (${$('#gscanFilterYear').value})` : '';
    updateLensProgressBox(progBox, {
      active: true,
      pct: 15,
      title: `${isAmazon ? '🟠' : '☁️'} Apertura ${label}${yrTxt} in corso...`,
      subtitle: `Seleziona le foto degli immobili${yrTxt} (anche di 5-10 anni fa)...`
    });
    if (statusEl) statusEl.textContent = `${isAmazon ? '🟠' : '☁️'} Seleziona le foto da ${label}${yrTxt}...`;

    window.__onGalleryScanSessions = (jsonStr) => {
      scannerState.scanning = false;
      try {
        const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        if (res.error) {
          updateLensProgressBox(progBox, { active: false, foundCount: 0, doneSummary: `❌ ${escapeHtml(res.error)}` });
          showToast(`❌ ${res.error}`);
          return;
        }
        const incoming = (Array.isArray(res.groups) ? res.groups : []).map(normalizeScannedGroup).filter(Boolean);
        const seenStore = loadSeenStore();
        const fresh = incoming.filter((g) => !seenStore.groups[g.groupId]);
        scannerState.allScannedGroups = [...fresh, ...scannerState.allScannedGroups];
        scannerState.groups = [...fresh, ...scannerState.groups];
        scannerState.activeIdx = 0;
        renderYearsArchiveMap();

        const stats = res.stats || {};
        updateLensProgressBox(progBox, {
          active: false,
          foundCount: fresh.length,
          doneSummary: fresh.length
            ? `Importate <strong>${stats.validPhotos || 0} foto</strong> da ${label} in <strong>${fresh.length} gruppi immobile</strong> pronti da pubblicare!`
            : 'Tutte le foto selezionate erano già state esaminate in passato (puoi sbloccarle dallo Storico sotto).'
        });
        if (statusEl) statusEl.textContent = `✅ ${label}: ${fresh.length} gruppi pronti (${stats.validPhotos || 0} foto importate).`;
        playScanDoneChime();
        showToast(`🏁 ${label} completato: ${fresh.length} gruppi importati!`);
        renderActiveGroupCard();
      } catch (e) {
        updateLensProgressBox(progBox, { active: false, foundCount: 0, doneSummary: `❌ ${escapeHtml(e.message)}` });
      }
    };
    nativeFn.call(window.GiancaniNative);
    return;
  }

  // Fallback Browser Desktop -> apre selettore file multiplo
  $('#inpGalleryFallbackFiles')?.click();
}

async function filtraGruppiConGeminiAI() {
  if (!scannerState.groups.length) {
    showToast('Prima avvia una scansione per trovare gruppi di foto!');
    return;
  }
  const apiKey = (getSettings().geminiKey || '').trim();
  if (!apiKey) {
    showToast('⚙️ Inserisci la Gemini API Key nelle Impostazioni per il filtro automatico AI, oppure rivedi le foto manualmente.');
    return;
  }
  if (scannerState.aiFiltering) return;
  scannerState.aiFiltering = true;
  const statusEl = $('#gscanStatusText');
  const progBox = $('#gscanProgressBox');
  const kept = [];
  let discarded = 0;

  try {
    for (let i = 0; i < scannerState.groups.length; i++) {
      const g = scannerState.groups[i];
      const pct = Math.max(8, Math.round(((i + 1) / scannerState.groups.length) * 100));
      updateLensProgressBox(progBox, {
        active: true,
        pct,
        title: `🤖 Analisi AI Case (${i + 1}/${scannerState.groups.length})...`,
        subtitle: `Verifica visiva cartella: ${g.folderName}`
      });
      if (statusEl) statusEl.textContent = `🤖 Verifica Gemini Vision ${i + 1}/${scannerState.groups.length}: ${g.folderName}...`;
      const verdict = await classificaGruppoCasaConGemini(g);
      if (!verdict.skipped && verdict.isRealEstate === false) {
        markGroupAsReviewed(g, 'NON_IMMOBILE', { titolo: 'Scartato da AI (non immobile)' });
        discarded++;
      } else {
        g.aiTipologia = verdict.tipologia || '';
        g.aiNote = verdict.note || '';
        kept.push(g);
      }
    }
    scannerState.groups = kept;
    scannerState.activeIdx = 0;
    updateLensProgressBox(progBox, {
      active: false,
      foundCount: kept.length,
      doneSummary: `Filtro AI completato: <strong>${kept.length} immobili</strong> da confermare • <strong>${discarded} non-immobili</strong> scartati per sempre.`
    });
    if (statusEl) {
      statusEl.textContent = `🤖 Filtro AI completato: ${kept.length} immobili da confermare, ${discarded} non-immobili archiviati per sempre.`;
    }
    playScanDoneChime();
    showToast(`🤖 ${kept.length} possibili case pronte • ${discarded} scartati per sempre`);
    renderActiveGroupCard();
  } finally {
    scannerState.aiFiltering = false;
  }
}

// ============================================================================
// 7. CONFERMA "È IN VENDITA? SÌ" -> RIUSO MOTORE COLONNA F + UPLOAD DRIVE
// ============================================================================
async function confermaEAvviaUploadImmobile() {
  const grp = scannerState.groups[scannerState.activeIdx];
  if (!grp) return;

  const selectedPhotos = (grp.photos || []).filter((p) => scannerState.selectedPhotoIds.has(String(p.id)));
  if (!selectedPhotos.length) {
    showToast('⚠️ Seleziona almeno 1 foto da caricare!');
    return;
  }

  const folderTitle = ($('#gscanTitolo')?.value || '').trim();
  if (!folderTitle) {
    showToast('⚠️ Inserisci il Nome Cartella / Immobile!');
    $('#gscanTitolo')?.focus();
    return;
  }

  const tipoSel = $('#gscanTipo')?.value || 'Appartamento';
  const hasBox = Boolean($('#gscanChkBox')?.checked);
  const mqRaw = ($('#gscanMq')?.value || '').trim();
  const mqNorm = mqRaw ? normalizzaMetriQuadriStr(mqRaw) : '';
  const prezzoRaw = ($('#gscanPrezzo')?.value || '').trim();
  const prezzoNorm = prezzoRaw ? normalizzaPrezzoStr(prezzoRaw) : '';
  const zona = ($('#gscanZona')?.value || 'Favara').trim() || 'Favara';
  const stato = $('#gscanStato')?.value || (STATO_IMMOBILE_LIST[2]?.val || 'ottimo stato abitabile subito');
  const noteInput = ($('#gscanNote')?.value || '').trim();
  const noteConBox = hasBox
    ? (noteInput ? `${noteInput}. Incluso Box Auto / Garage` : 'Incluso Box Auto / Garage')
    : noteInput;

  const btnGo = $('#btnGscanUploadGo');
  const statusEl = $('#gscanStatusText');
  const progBox = $('#gscanProgressBox');
  if (btnGo) btnGo.disabled = true;

  try {
    // 1. Compila la Scheda Ufficiale di "Carica su Drive" così riutilizziamo 100% gli stessi criteri e campi
    if ($('#drvUploadFolderName')) $('#drvUploadFolderName').value = folderTitle;
    if ($('#drvTipo')) $('#drvTipo').value = tipoSel;
    if ($('#drvMq')) $('#drvMq').value = mqRaw ? parseMqNumerico(mqRaw) || mqRaw : '';
    if ($('#drvPrezzo')) $('#drvPrezzo').value = prezzoNorm || prezzoRaw;
    if ($('#drvZona')) $('#drvZona').value = zona;
    if ($('#drvStato')) $('#drvStato').value = stato;
    if ($('#drvNoteDaria')) $('#drvNoteDaria').value = normalizzaMetriQuadriStr(noteConBox);

    const scheda = leggiSchedaDrivePayload();
    // Generazione Descrizione Colonna F con lo stesso identico sistema di Carica su Drive (metri quadri per esteso + chiusura — Immobiliare Giancani)
    const descColF = forzaBrandingChiusura(
      generaTestoDescrittivoStanza(tipoSel, scheda, folderTitle)
    );
    if ($('#drvDescGenerale')) $('#drvDescGenerale').value = descColF;

    // 2. Caricamento progressivo in piccoli lotti delle foto selezionate (gestisce tranquillamente 30-40+ foto senza saturare RAM!)
    const filesReady = [];
    const savedHashes = [];
    const totalSel = selectedPhotos.length;

    for (let i = 0; i < totalSel; i++) {
      const p = selectedPhotos[i];
      const pct = Math.max(5, Math.round(((i + 1) / totalSel) * 100));
      updateLensProgressBox(progBox, {
        active: true,
        pct,
        title: `📦 Preparazione foto ${i + 1} di ${totalSel}...`,
        subtitle: p.name || `foto_${i + 1}.jpg`
      });
      if (statusEl) statusEl.textContent = `📦 Preparazione foto ${i + 1} di ${totalSel} (${p.name || 'foto'})...`;

      let fileObj = scannerState.webFileMap.get(String(p.id)) || null;
      let dUrl = '';
      if (!fileObj) {
        dUrl = await getThumbnailDataUrlAsync(p, 1600, 88);
        if (dUrl) fileObj = dataUrlToFile(dUrl, p.name || `foto_${i + 1}.jpg`);
      }
      if (!fileObj) continue;

      if (i < 4) {
        const thumbUrl = dUrl || await getThumbnailDataUrlAsync(p, 240, 72);
        const h = await computeDHashFromDataUrl(thumbUrl);
        if (h) savedHashes.push(h);
      }
      filesReady.push({ file: fileObj, stanza: deduciStanzaOImmobile(fileObj.name, tipoSel) });
    }

    updateLensProgressBox(progBox, { active: false });

    if (!filesReady.length) {
      showToast('❌ Impossibile leggere le foto selezionate dal dispositivo.');
      return;
    }

    // 3. Popola state.uploadQueueFiles con la struttura esatta usata da galleria_ui.js
    const defPos = $('#drvWatermarkPos')?.value || 'centrale_semitrasparente';
    state.uploadQueueFiles = filesReady.map(({ file, stanza }) => {
      const is360 = (file.name || '').toLowerCase().includes('360');
      const colF = forzaBrandingChiusura(generaTestoDescrittivoStanza(stanza, scheda, folderTitle));
      return {
        file,
        stanza,
        colonnaF: colF,
        tipoMedia: is360 ? '360' : 'foto',
        noteVideo: '',
        editorOpts: {
          brightness: 100,
          contrast: 100,
          saturation: 100,
          maskEnabled: false,
          logoPosition: is360 ? '360_nadir' : defPos
        }
      };
    });
    renderUploadQueueList();

    // 4. Registra permanentemente il gruppo e gli hash prima di avviare l'upload così non riapparirà più
    markGroupAsReviewed(grp, 'PUBBLICATO', { titolo: folderTitle });
    saveHashIndexEntry(folderTitle, savedHashes);
    rimuoviGruppoCorrenteEAvanza();

    // 5. Passa a "Carica su Drive" e avvia lo stesso identico upload ufficiale (Drive + Sheet + XML + Bot Grafiche + Report 48h)
    selezionaInsSubTab('upload');
    showToast(`🚀 ${filesReady.length} foto pronte con testi Colonna F — Avvio caricamento!`);
    await avviaUploadSuDriveESheet(false);
  } finally {
    if (btnGo) btnGo.disabled = false;
  }
}

// ============================================================================
// 8. INIT & EVENT BINDING
// ============================================================================
function popolaSelectGalleryScanner() {
  const tipoSel = $('#gscanTipo');
  if (tipoSel && !tipoSel.options.length) {
    tipoSel.innerHTML = TIPO_IMMOBILE_LIST.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    tipoSel.onchange = () => {
      const low = (tipoSel.value || '').toLowerCase();
      if ($('#gscanBoxWrap')) {
        $('#gscanBoxWrap').style.display = (low.includes('appart') || low.includes('casa') || low.includes('attico') || low.includes('villetta')) ? 'flex' : 'none';
      }
      const g = scannerState.groups[scannerState.activeIdx];
      if (g) verificaDoppioniLivePerGruppo(g);
    };
  }
  const stSel = $('#gscanStato');
  if (stSel && !stSel.options.length) {
    stSel.innerHTML = STATO_IMMOBILE_LIST.map((s) => `<option value="${escapeHtml(s.val)}">${escapeHtml(s.label)}</option>`).join('');
  }
  const yrSel = $('#gscanFilterYear');
  if (yrSel && !yrSel.options.length) {
    const curY = new Date().getFullYear();
    const opts = ['<option value="all">Tutti gli anni (Ultimi 10 Anni)</option>'];
    for (let y = curY; y >= curY - 9; y--) {
      opts.push(`<option value="${y}">📆 ${y}</option>`);
    }
    yrSel.innerHTML = opts.join('');
    yrSel.onchange = () => {
      updateCloudYearLinks();
      if (scannerState.allScannedGroups.length) applyPeriodFilterAndRender();
    };
  }
  const moSel = $('#gscanFilterMonth');
  if (moSel) {
    moSel.onchange = () => {
      if (scannerState.allScannedGroups.length) applyPeriodFilterAndRender();
    };
  }
  updateCloudYearLinks();
}

export function initGalleryScannerUI() {
  ensureLensProgressCss();
  installNativeScanListeners();
  popolaSelectGalleryScanner();
  renderStoricoEsaminate();
  aggiornaBottoneUpgradePermessi();

  // Sincronizza ID già esaminati verso Android BackgroundPollReceiver (per evitare notifiche su foto già viste)
  const seenStore = loadSeenStore();
  window.GiancaniNative?.syncGallerySeenIds?.(JSON.stringify(seenStore.photoIds || []));

  window.__onOpenGalleryScannerTab = () => {
    popolaSelectGalleryScanner();
    aggiornaBottoneUpgradePermessi();
    renderYearsArchiveMap();
    renderActiveGroupCard();
    if (!scannerState.groups.length && hasNativeBridge() && getGalleryPermissionSafe()) {
      avviaScansioneGalleria({ silentAuto: false, askPermissionIfNeeded: false });
    }
  };

  if ($('#btnGscanScanNow')) {
    $('#btnGscanScanNow').onclick = () => avviaScansioneGalleria({ silentAuto: false, askPermissionIfNeeded: true });
  }
  if ($('#btnGscanScan10Years')) {
    $('#btnGscanScan10Years').onclick = () => scansionaDieciAnniAnnoPerAnno();
  }
  if ($('#btnGscanGooglePhotos')) {
    $('#btnGscanGooglePhotos').onclick = () => apriCloudPhotosPicker('google');
  }
  if ($('#btnGscanAmazonPhotos')) {
    $('#btnGscanAmazonPhotos').onclick = () => apriCloudPhotosPicker('amazon');
  }
  if ($('#btnGscanUpgradePerm')) {
    $('#btnGscanUpgradePerm').onclick = async () => {
      await requestGalleryPermissionAsync();
      aggiornaBottoneUpgradePermessi();
      avviaScansioneGalleria({ silentAuto: false, askPermissionIfNeeded: false });
    };
  }
  if ($('#btnGscanAiFilter')) {
    $('#btnGscanAiFilter').onclick = () => filtraGruppiConGeminiAI();
  }
  if ($('#inpGalleryFallbackFiles')) {
    $('#inpGalleryFallbackFiles').onchange = (e) => {
      const files = e.target.files;
      if (!files || !files.length) return;
      const bounds = getSelectedPeriodBounds();
      const webGroups = raggruppaFileWebFallback(files, bounds.maxDays, 5, bounds);
      scannerState.allScannedGroups = [...webGroups, ...scannerState.allScannedGroups];
      scannerState.groups = [...webGroups, ...scannerState.groups];
      scannerState.activeIdx = 0;
      renderYearsArchiveMap();
      updateLensProgressBox($('#gscanProgressBox'), {
        active: false,
        foundCount: webGroups.length,
        doneSummary: webGroups.length
          ? `Trovati <strong>${webGroups.length} gruppi immobile</strong> (${escapeHtml(bounds.label)}) con almeno 5 foto.`
          : `Nessun nuovo gruppo da 5+ foto trovato per ${escapeHtml(bounds.label)}.`
      });
      const st = $('#gscanStatusText');
      if (st) {
        st.textContent = webGroups.length
          ? `✅ Trovate ${webGroups.length} cartelle/sessioni con almeno 5 foto (esclusi Screenshot).`
          : 'ℹ️ Nessun gruppo da almeno 5 foto nuove trovato nella selezione.';
      }
      playScanDoneChime();
      renderActiveGroupCard();
      e.target.value = '';
    };
  }

  if ($('#btnGscanPrevGroup')) {
    $('#btnGscanPrevGroup').onclick = () => {
      if (!scannerState.groups.length) return;
      scannerState.activeIdx = (scannerState.activeIdx - 1 + scannerState.groups.length) % scannerState.groups.length;
      renderActiveGroupCard();
    };
  }
  if ($('#btnGscanNextGroup')) {
    $('#btnGscanNextGroup').onclick = () => {
      if (!scannerState.groups.length) return;
      scannerState.activeIdx = (scannerState.activeIdx + 1) % scannerState.groups.length;
      renderActiveGroupCard();
    };
  }

  function aggiornaStatoTutteFoto(selectAll) {
    const grp = scannerState.groups[scannerState.activeIdx];
    if (!grp) return;
    if (selectAll) {
      scannerState.selectedPhotoIds = new Set((grp.photos || []).map((p) => String(p.id)));
    } else {
      scannerState.selectedPhotoIds.clear();
    }
    const grid = $('#gscanPhotoGrid');
    if (grid) {
      grid.querySelectorAll('[data-gscan-toggle]').forEach((btn) => {
        btn.style.border = selectAll ? '2.5px solid #10b981' : '2px solid #cbd5e1';
        const img = btn.querySelector('img');
        if (img) img.style.opacity = selectAll ? '1' : '0.58';
        const chk = btn.querySelector('[data-gscan-check]');
        if (chk) {
          chk.style.background = selectAll ? '#10b981' : 'rgba(15,23,42,0.65)';
          chk.textContent = selectAll ? '✓' : '';
        }
      });
    }
    aggiornaContatoreFotoSelezionate();
  }

  if ($('#btnGscanSelAll')) $('#btnGscanSelAll').onclick = () => aggiornaStatoTutteFoto(true);
  if ($('#btnGscanSelNone')) $('#btnGscanSelNone').onclick = () => aggiornaStatoTutteFoto(false);

  if ($('#btnGscanIsNotForSale')) {
    $('#btnGscanIsNotForSale').onclick = () => {
      const grp = scannerState.groups[scannerState.activeIdx];
      if (!grp) return;
      markGroupAsReviewed(grp, 'NON_IN_VENDITA', { titolo: ($('#gscanTitolo')?.value || '').trim() });
      showToast('🗄️ Segnato "Non in vendita": non verrà mai più riproposto!');
      rimuoviGruppoCorrenteEAvanza();
    };
  }

  if ($('#btnGscanIsForSale')) {
    $('#btnGscanIsForSale').onclick = () => {
      if ($('#gscanSaleFormWrap')) {
        $('#gscanSaleFormWrap').style.display = 'block';
        $('#gscanPrezzo')?.focus();
      }
      const grp = scannerState.groups[scannerState.activeIdx];
      if (grp) verificaDoppioniLivePerGruppo(grp);
    };
  }

  if ($('#btnGscanUploadGo')) {
    $('#btnGscanUploadGo').onclick = () => confermaEAvviaUploadImmobile();
  }

  // Re-check doppioni mentre l'utente compila Prezzo, Zona o Metri Quadri
  ['#gscanTitolo', '#gscanZona', '#gscanPrezzo', '#gscanMq'].forEach((sel) => {
    const el = $(sel);
    if (el) {
      el.addEventListener('change', () => {
        const g = scannerState.groups[scannerState.activeIdx];
        if (g) verificaDoppioniLivePerGruppo(g);
      });
    }
  });

  // Scansione automatica ogni 24 ore se su Android APK ed è già stato concesso il permesso Foto
  try {
    const lastAuto = Number(localStorage.getItem(STORAGE_LAST_AUTO_KEY) || 0);
    if (hasNativeBridge() && getGalleryPermissionSafe() && (Date.now() - lastAuto) >= MS_24_ORE) {
      setTimeout(() => avviaScansioneGalleria({ silentAuto: true, askPermissionIfNeeded: false }), 2500);
    }
  } catch {}
}
