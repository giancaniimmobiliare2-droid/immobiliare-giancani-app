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
  groups: [],
  activeIdx: 0,
  selectedPhotoIds: new Set(),
  webFileMap: new Map(),      // photoId -> File (fallback Web / Google Foto picker)
  thumbCache: new Map(),      // photoId -> dataUrl / objectUrl
  dismissedDupKey: '',        // evita di ri-bloccare sullo stesso avviso se l'utente clicca "No, è diverso"
  inFlightCallback: null
};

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

function getGalleryPermissionSafe() {
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.hasGalleryPermission === 'function') {
      return Boolean(window.GiancaniNative.hasGalleryPermission());
    }
  } catch {}
  return false;
}

function requestGalleryPermissionAsync() {
  return new Promise((resolve) => {
    if (getGalleryPermissionSafe()) { resolve(true); return; }
    if (!window.GiancaniNative?.askGalleryPermission) { resolve(false); return; }
    const prevHandler = window.__onGalleryPermissionResult;
    const timer = setTimeout(() => {
      window.__onGalleryPermissionResult = prevHandler;
      resolve(getGalleryPermissionSafe());
    }, 20000);
    window.__onGalleryPermissionResult = (granted) => {
      clearTimeout(timer);
      window.__onGalleryPermissionResult = prevHandler;
      resolve(Boolean(granted));
    };
    window.GiancaniNative.askGalleryPermission();
  });
}

function runNativeGalleryScanAsync(maxDays = 365, minPhotos = 5) {
  return new Promise((resolve, reject) => {
    if (!hasNativeBridge()) {
      reject(new Error('Bridge galleria nativo non disponibile su browser'));
      return;
    }
    const store = loadSeenStore();
    const seenJson = JSON.stringify(store.photoIds || []);
    const prevCallback = window.__onGalleryScanResult;
    const timer = setTimeout(() => {
      window.__onGalleryScanResult = prevCallback;
      reject(new Error('Timeout scansione galleria'));
    }, 60000);

    window.__onGalleryScanResult = (jsonStr) => {
      clearTimeout(timer);
      window.__onGalleryScanResult = prevCallback;
      try {
        const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        resolve(res || {});
      } catch (err) {
        reject(err);
      }
    };
    window.GiancaniNative.scanGalleryLastYearAsync(maxDays, minPhotos, seenJson);
  });
}

function raggruppaFileWebFallback(fileList, maxDays = 365, minPhotos = 5) {
  const store = loadSeenStore();
  const seenSet = new Set((store.photoIds || []).map(String));
  const now = Date.now();
  const cutoff = now - maxDays * MS_24_ORE;
  const HALF_HOUR = 30 * 60 * 1000;

  const validPhotos = [];
  Array.from(fileList || []).forEach((f) => {
    if (!f || !(f.type || '').startsWith('image/')) return;
    const relPath = String(f.webkitRelativePath || f.name || '');
    const lowPath = relPath.toLowerCase();
    if (lowPath.includes('screenshot') || lowPath.includes('schermate')) return;
    const ts = f.lastModified || now;
    if (ts < cutoff) return;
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
    if (window.GiancaniNative?.getGalleryPhotoBase64 && photo.uri) {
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
  scannerState.groups.splice(scannerState.activeIdx, 1);
  if (scannerState.activeIdx >= scannerState.groups.length) scannerState.activeIdx = 0;
  renderActiveGroupCard();
}

// ============================================================================
// 6. SCANSIONE COMPLETA (ANDROID MEDIASTORE 1 ANNO + OPZIONE AI FILTER)
// ============================================================================
async function avviaScansioneGalleria({ silentAuto = false, askPermissionIfNeeded = true } = {}) {
  if (scannerState.scanning) return;
  const statusEl = $('#gscanStatusText');
  scannerState.scanning = true;

  try {
    if (hasNativeBridge()) {
      if (!getGalleryPermissionSafe()) {
        if (!askPermissionIfNeeded || silentAuto) {
          if (statusEl) statusEl.textContent = '🔒 Concedi il permesso Foto/Galleria per scansionare l\'ultimo anno.';
          return;
        }
        if (statusEl) statusEl.textContent = '🔐 Richiesta permesso accesso Foto in corso...';
        const granted = await requestGalleryPermissionAsync();
        if (!granted) {
          showToast('⚠️ Permesso Foto non concesso. Puoi anche usare il tasto Google Foto / Scegli Cartella.');
          if (statusEl) statusEl.textContent = '⚠️ Permesso Foto non concesso. Usa "📁 Scegli da Google Foto / Cartelle" oppure consenti nelle Impostazioni.';
          return;
        }
      }

      if (statusEl) statusEl.textContent = '🔎 Scansione ultimi 365 giorni (tutte le cartelle, esclusi Screenshot)...';
      const res = await runNativeGalleryScanAsync(365, 5);
      if (res.error) {
        if (statusEl) statusEl.textContent = `⚠️ ${res.error}`;
        if (!silentAuto) showToast(`⚠️ ${res.error}`);
        return;
      }

      const rawGroups = Array.isArray(res.groups) ? res.groups : [];
      localStorage.setItem(STORAGE_LAST_AUTO_KEY, String(Date.now()));
      const seenStore = loadSeenStore();
      const filtered = rawGroups.filter((g) => !seenStore.groups[g.groupId]);
      scannerState.groups = filtered;
      scannerState.activeIdx = 0;

      // Assicuriamoci di avere anche l'elenco immobili dello Sheet per controllo doppioni
      if (!state.sheetImmobili || !state.sheetImmobili.length) {
        caricaElencoFogliSheet().catch(() => {});
      }

      if (statusEl) {
        statusEl.textContent = filtered.length
          ? `✅ Trovate ${filtered.length} possibili sessioni immobiliari (minimo 5 foto consecutive, ultimo anno, Screenshot esclusi).`
          : `✅ Tutto controllato! (${res.totalPhotosScanned || 0} foto dell'ultimo anno già esaminate o nessun nuovo immobile con >4 foto).`;
      }
      renderActiveGroupCard();
    } else {
      // Ambiente Browser / WebView senza bridge
      if (!silentAuto) {
        showToast('💡 Su Browser usa "📁 Scegli da Google Foto / Cartelle" per caricare e raggruppare le cartelle foto.');
      }
      if (statusEl) statusEl.textContent = '💻 In versione Web/Desktop usa "📁 Scegli da Google Foto / Cartelle" per analizzare le foto degli ultimi 365 giorni.';
      renderActiveGroupCard();
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = `❌ Errore scansione: ${err.message}`;
    if (!silentAuto) showToast(`❌ Errore scansione: ${err.message}`);
  } finally {
    scannerState.scanning = false;
  }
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
  const kept = [];
  let discarded = 0;

  try {
    for (let i = 0; i < scannerState.groups.length; i++) {
      const g = scannerState.groups[i];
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
    if (statusEl) {
      statusEl.textContent = `🤖 Filtro AI completato: ${kept.length} immobili da confermare, ${discarded} non-immobili archiviati per sempre.`;
    }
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
}

export function initGalleryScannerUI() {
  popolaSelectGalleryScanner();
  renderStoricoEsaminate();

  // Sincronizza ID già esaminati verso Android BackgroundPollReceiver (per evitare notifiche su foto già viste)
  const seenStore = loadSeenStore();
  window.GiancaniNative?.syncGallerySeenIds?.(JSON.stringify(seenStore.photoIds || []));

  window.__onOpenGalleryScannerTab = () => {
    popolaSelectGalleryScanner();
    renderActiveGroupCard();
    if (!scannerState.groups.length && hasNativeBridge() && getGalleryPermissionSafe()) {
      avviaScansioneGalleria({ silentAuto: false, askPermissionIfNeeded: false });
    }
  };

  if ($('#btnGscanScanNow')) {
    $('#btnGscanScanNow').onclick = () => avviaScansioneGalleria({ silentAuto: false, askPermissionIfNeeded: true });
  }
  if ($('#btnGscanAiFilter')) {
    $('#btnGscanAiFilter').onclick = () => filtraGruppiConGeminiAI();
  }
  if ($('#inpGalleryFallbackFiles')) {
    $('#inpGalleryFallbackFiles').onchange = (e) => {
      const files = e.target.files;
      if (!files || !files.length) return;
      const webGroups = raggruppaFileWebFallback(files, 365, 5);
      scannerState.groups = webGroups;
      scannerState.activeIdx = 0;
      const st = $('#gscanStatusText');
      if (st) {
        st.textContent = webGroups.length
          ? `✅ Trovate ${webGroups.length} cartelle/sessioni con almeno 5 foto (esclusi Screenshot).`
          : 'ℹ️ Nessun gruppo da almeno 5 foto nuove trovato nella selezione.';
      }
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
