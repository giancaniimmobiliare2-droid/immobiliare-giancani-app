/**
 * Immobiliare Giancani Maps — Favara (D514) OpenStreetMap Interactive Module
 * Carica gli 80 fogli catastali (38.186 particelle su richiesta), gli 800 immobili
 * con proprietari verificati, i 10 atti pubblici del Comune di Favara, gli annunci
 * collegati da Cacciatori di Immobili via OpenStreetMap e gli omonimi da Rubrica.
 *
 * — Immobiliare Giancani
 */

(function () {
  const EDITS_KEY = 'GIANCANI_FAVARA_MAPS_EDITS_V1';
  const RUBRICA_KEY = 'GIANCANI_FAVARA_RUBRICA_USER_V1';
  const MUSE_URL_KEY = 'GIANCANI_MUSE_URL_V1';
  const FAVARA_CENTER = [37.3175, 13.6612];
  const fmtEur = (n) => (n != null && !isNaN(n)) ? `${Number(n).toLocaleString('it-IT')} €` : '—';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normMq = (s) => String(s ?? '').replace(/\bmq\.?(?=\W|$)|\bm²(?=\W|$)/gi, 'metri quadri');
  const normKey = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

  function loadJsonLS(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || '') || fallback; } catch { return fallback; }
  }
  function saveJsonLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function geodesicDistanceM(lat1, lon1, lat2, lon2) {
    return haversineMeters(lat1, lon1, lat2, lon2);
  }
  function geodesicPolygonAreaMq(latlngs) {
    if (!latlngs || latlngs.length < 3) return 0;
    const meanLat = latlngs.reduce((s, p) => s + p.lat, 0) / latlngs.length;
    const rad = meanLat * Math.PI / 180;
    const mLat = 111132.92 - 559.82 * Math.cos(2 * rad) + 1.175 * Math.cos(4 * rad);
    const mLon = 111412.84 * Math.cos(rad) - 93.5 * Math.cos(3 * rad);
    const originLat = latlngs[0].lat;
    const originLon = latlngs[0].lng;
    const pts = latlngs.map((p) => [(p.lng - originLon) * mLon, (p.lat - originLat) * mLat]);
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
  }
  function polygonPerimeterM(latlngs, closed = true) {
    if (!latlngs || latlngs.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < latlngs.length - 1; i++) {
      total += geodesicDistanceM(latlngs[i].lat, latlngs[i].lng, latlngs[i + 1].lat, latlngs[i + 1].lng);
    }
    if (closed && latlngs.length >= 3) {
      total += geodesicDistanceM(latlngs[latlngs.length - 1].lat, latlngs[latlngs.length - 1].lng, latlngs[0].lat, latlngs[0].lng);
    }
    return total;
  }
  function formatAreaMq(mq) {
    const val = Math.round(Number(mq || 0) * 10) / 10;
    const ha = val >= 1000 ? ` (${(val / 10000).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ha)` : '';
    return `${val.toLocaleString('it-IT')} metri quadri${ha}`;
  }

  const PUPINO_SVG = `<svg viewBox="0 0 36 44" width="32" height="38" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="18" cy="40.5" rx="9" ry="2.8" fill="rgba(0,0,0,0.32)"/>
    <circle cx="18" cy="8.5" r="6" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
    <path d="M11 18 C11 15.2 25 15.2 25 18 L27 28 L23 28 L22 22 L21.5 39 L18.3 39 L18 28 L17.7 39 L14.5 39 L14 22 L13 28 L9 28 Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;

  const PUPINO_BTN_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="5" r="3.4" fill="#78350f"/>
    <path d="M7.5 11 C7.5 9.2 16.5 9.2 16.5 11 L17.8 16.5 L15.2 16.5 L14.5 13 L14.2 22 L12.3 22 L12 16.5 L11.7 22 L9.8 22 L9.5 13 L8.8 16.5 L6.2 16.5 Z" fill="#78350f"/>
  </svg>`;

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInGeometry(lat, lon, geom) {
    if (!geom || !geom.coordinates) return false;
    if (geom.type === 'Polygon') {
      if (!pointInRing(lon, lat, geom.coordinates[0])) return false;
      for (let h = 1; h < geom.coordinates.length; h++) {
        if (pointInRing(lon, lat, geom.coordinates[h])) return false;
      }
      return true;
    }
    if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (poly && poly[0] && pointInRing(lon, lat, poly[0])) {
          let inHole = false;
          for (let h = 1; h < poly.length; h++) {
            if (pointInRing(lon, lat, poly[h])) { inHole = true; break; }
          }
          if (!inHole) return true;
        }
      }
    }
    return false;
  }

  function parseSmartCadastralQuery(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    // Pattern esplicito: "foglio 11 particella 318 sub 25" o "fg 8 part 338"
    const mExp = s.match(/(?:foglio|fg\.?|f\.?)\s*(\d{1,3})(?:[\s,;/\-]*(?:particella|part\.?|p\.lla|p\.?|mappale)?\s*(\d{1,5}))?(?:[\s,;/\-]*(?:subalterno|sub\.?|s\.?)\s*(\d{1,4}))?/i);
    if (mExp && !/^(?:via|viale|piazza|corso|contrada|c\.da|largo|vicolo)\b/i.test(s)) {
      return { foglio: String(Number(mExp[1])).padStart(4, '0'), particella: mExp[2] ? String(Number(mExp[2])) : '', sub: mExp[3] ? String(Number(mExp[3])) : '' };
    }
    // Pattern numerico compatto: "11 318", "11/318/25", "8-338"
    const mNum = s.match(/^(\d{1,2})[\s/\-,;]+(\d{1,5})(?:[\s/\-,;]+(\d{1,4}))?$/);
    if (mNum && Number(mNum[1]) >= 1 && Number(mNum[1]) <= 80) {
      return { foglio: String(Number(mNum[1])).padStart(4, '0'), particella: String(Number(mNum[2])), sub: mNum[3] ? String(Number(mNum[3])) : '' };
    }
    return null;
  }

  function parseVcf(text) {
    const out = [];
    const cards = text.split(/BEGIN:VCARD/i);
    for (const card of cards) {
      const fnM = card.match(/^FN[^:]*:(.*)$/im);
      const name = fnM ? fnM[1].trim() : '';
      const tels = [...card.matchAll(/^TEL[^:]*:(.*)$/gim)].map((m) => m[1].replace(/[^\d\+]/g, '')).filter((t) => t.length >= 7);
      if (name && tels.length) {
        tels.forEach((tel) => out.push({ nome: name, tel, fonte: 'Rubrica Cellulare (.vcf)' }));
      }
    }
    return out;
  }

  function parseContactsCsv(text) {
    const out = [];
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return out;
    const delim = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    const headers = lines[0].split(delim).map((h) => h.replace(/"/g, '').trim().toLowerCase());
    const idxName = headers.findIndex((h) => h.includes('name') || h.includes('nome') || h.includes('cognome'));
    const idxTel = headers.findIndex((h) => h.includes('phone') || h.includes('tel') || h.includes('cell') || h.includes('num'));
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
      const name = idxName >= 0 ? cols[idxName] : cols[0];
      const telRaw = idxTel >= 0 ? cols[idxTel] : (cols.find((c) => /\d{7,}/.test(c.replace(/\D/g, ''))) || '');
      const tel = String(telRaw || '').replace(/[^\d\+]/g, '');
      if (name && tel.length >= 7) out.push({ nome: name, tel, fonte: 'Rubrica CSV importata' });
    }
    return out;
  }

  async function initFavaraMapsUI(containerId = 'favaraMapsRoot', opts = {}) {
    const root = document.getElementById(containerId);
    if (!root) return;
    if (root.dataset.gmInit === '1') return;
    root.dataset.gmInit = '1';

    const dataBase = opts.dataBase || './data';
    const standalone = Boolean(opts.standalone);

    root.innerHTML = `
      <div class="gm-wrap gm-luxury ${standalone ? 'gm-standalone' : ''}">
        <div class="gm-body">
          <div id="gmMapEl" class="gm-map"></div>

          <!-- Barra di ricerca flottante stile Google Maps + Stack avvisi senza sovrapposizioni -->
          <div class="gm-floating-top">
            <div class="gm-floating-search">
              <div class="gm-search-box">
                <span class="gm-search-icon-l">🔍</span>
                <input id="gmSearchInp" type="search" placeholder="Via, foglio, particella o cognome">
                <button type="button" id="gmBtnSearchPupino" class="gm-search-pupino-btn" title="Trova immobile col Pupino per Comune, Via, Foglio, Particella e Sub">
                  ${PUPINO_BTN_SVG}
                </button>
                <div id="gmSearchResults" class="gm-search-results"></div>
                <div id="gmPupinoPopover" class="gm-pupino-popover">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:12.5px;color:#0F2342;">🧍‍♂️ Trova Immobile col Pupino</strong>
                    <button type="button" id="gmClosePupinoPop" style="border:none;background:#f1f5f9;border-radius:6px;padding:2px 7px;cursor:pointer;font-weight:800;">✕</button>
                  </div>
                  <div>
                    <label>📍 Comune (11 Comuni — incl. San Leone, Vill. Mosè, Giardina Gallotti, Lampedusa)</label>
                    <select id="gmPopComune">
                      <option value="D514">Favara (D514)</option>
                      <option value="A089">Agrigento — San Leone / Vill. Mosè / Giardina G. (A089)</option>
                      <option value="A351">Aragona (A351)</option>
                      <option value="C928">Comitini (C928)</option>
                      <option value="E209">Grotte (E209)</option>
                      <option value="F299">Porto Empedocle (F299)</option>
                      <option value="H205">Realmonte (H205)</option>
                      <option value="I723">Siculiana (I723)</option>
                      <option value="G282">Palma di Montechiaro (G282)</option>
                      <option value="E573">Licata (E573)</option>
                      <option value="E431">Lampedusa e Linosa (E431)</option>
                    </select>
                  </div>
                  <div>
                    <label>🛣️ Oppure cerca per Via / Piazza / Frazione</label>
                    <input id="gmPopVia" type="text" placeholder="Es. San Leone, Villaggio Mosè, Viale Aldo Moro...">
                  </div>
                  <div style="text-align:center;font-size:10px;color:#64748b;font-weight:800;">— DATI CATASTALI ESATTI —</div>
                  <div class="gm-pupino-row3">
                    <div>
                      <label>📜 Foglio</label>
                      <input id="gmPopFoglio" type="number" min="1" max="400" placeholder="Es. 162">
                    </div>
                    <div>
                      <label>🔢 Particella</label>
                      <input id="gmPopPart" type="text" placeholder="Es. 318">
                    </div>
                    <div>
                      <label>🏢 Sub</label>
                      <input id="gmPopSub" type="text" placeholder="Opz.">
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
                    <button type="button" id="gmPopGoBtn" class="gm-act-btn" style="flex:1.4;justify-content:center;background:#0F2342;color:#D4A017;border-color:#D4A017;font-weight:900;padding:8px 10px;">🧍‍♂️ Vai all'Immobile</button>
                    <button type="button" id="gmPopDropMapBtn" class="gm-act-btn" style="flex:1;justify-content:center;background:#F4F6FA;color:#0F2342;border-color:#cbd5e1;">👆 Posa</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="gm-floating-alerts">
              <button type="button" id="gmVincoliPill" class="gm-vincoli-pill" title="Tocca per leggere tutti i vincoli storici, paesaggistici, marittimi e PAI di questa posizione"></button>
              <div id="gmGpsToast" class="gm-gps-toast"></div>
              <div id="gmModeBanner" class="gm-mode-banner"></div>
            </div>
          </div>

          <!-- 3 bottoni rotondi flottanti sulla destra -->
          <div class="gm-fab-stack">
            <button type="button" id="gmBtnGpsNow" class="gm-fab" title="Dove Sono — rileva GPS sul posto">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>
            </button>
            <button type="button" id="gmBtnUploadVisuraTop" class="gm-fab" title="Carica ed estrai Visura PDF dell'Agenzia delle Entrate">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
            </button>
            <button type="button" id="gmBtnToggleDrawer" class="gm-fab gm-fab-primary" title="Apri Menu Strumenti">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
            </button>
          </div>

          <button type="button" id="gmComuneBadge" class="gm-comune-pill" title="Tocca per saltare tra gli 11 Comuni e frazioni">
            <span class="gm-comune-dot"></span>
            <span id="gmComuneBadgeTxt">AG · 11 Comuni</span>
          </button>

          <div id="gmMeasureHud" class="gm-measure-hud">
            <div class="gm-measure-stats">
              <span id="gmMeasureArea" class="gm-measure-val">0 metri quadri</span>
              <span id="gmMeasurePerim" class="gm-measure-sub">Perimetro: 0 metri</span>
            </div>
            <div id="gmMeasureParcelList" style="font-size:10.5px;color:#e2e8f0;text-align:center;display:none;"></div>
            <div class="gm-measure-btns">
              <button type="button" id="gmBtnMeasureUndo">↩ Annulla punto</button>
              <button type="button" id="gmBtnMeasureClear">🧹 Cancella</button>
              <button type="button" id="gmBtnMeasureCopy">📋 Copia misura</button>
              <button type="button" id="gmBtnMeasureDone" class="gm-m-primary">✅ Fine</button>
            </div>
          </div>

          <button type="button" id="gmBtnLegendToggle" class="gm-legend-toggle">ℹ️ Legenda</button>
          <div id="gmLegendBox" class="gm-legend is-collapsed">
            <div class="gm-leg-row"><span class="gm-dot" style="background:#3b82f6;border:1px solid #1e3a8a;"></span> Fabbricato / Ente Urbano</div>
            <div class="gm-leg-row"><span class="gm-dot" style="background:#10b981;border:1px solid #064e3b;"></span> Terreno con proprietari</div>
            <div class="gm-leg-row"><span class="gm-dot" style="background:#fef3c7;border:1px solid #b45309;"></span> Terreno catastale</div>
            <div class="gm-leg-row"><span class="gm-dot" style="background:#dc2626;border:1px solid #7f1d1d;"></span> Atto pubblico / Vincolo critico</div>
          </div>

          <!-- Backdrop + Menu Strumenti Bottom Sheet in 3 sezioni -->
          <div id="gmSheetBackdrop" class="gm-sheet-backdrop"></div>
          <div id="gmToolsDrawer" class="gm-tools-sheet">
            <div class="gm-sheet-handle"></div>
            <div class="gm-sheet-head">
              <strong>Strumenti</strong>
              <button type="button" id="gmCloseToolsSheet" class="gm-panel-close">✕</button>
            </div>
            <div class="gm-sheet-scroll">
              <div>
                <div class="gm-sec-label">Mappa &amp; Zone</div>
                <div class="gm-tile-grid">
                  <button type="button" id="gmBtnComuniJump" class="gm-tile gm-tile-navy"><span class="gm-tile-ic">📍</span>11 Comuni</button>
                  <button type="button" class="gm-tile" data-gm-type-filter="fabbricato"><span class="gm-tile-ic">🏢</span>Fabbricati</button>
                  <button type="button" class="gm-tile" data-gm-type-filter="terreno"><span class="gm-tile-ic">🌿</span>Terreni</button>
                  <button type="button" class="gm-tile gm-tile-gold" id="gmChipPrgLive"><span class="gm-tile-ic">🏗️</span>PRG Live</button>
                  <button type="button" class="gm-tile" id="gmChipVincoliLive"><span class="gm-tile-ic">🛡️</span>Vincoli</button>
                  <button type="button" class="gm-tile" id="gmChipSaveOffline"><span class="gm-tile-ic">📥</span>Offline</button>
                </div>
              </div>
              <div>
                <div class="gm-sec-label">Acquisizione</div>
                <div class="gm-tile-grid">
                  <button type="button" id="gmBtnMultiMode" class="gm-tile"><span class="gm-tile-ic">✅</span>Più Part. (<span id="gmCntMulti">0</span>)</button>
                  <button type="button" id="gmBtnMeasureMode" class="gm-tile"><span class="gm-tile-ic">📐</span>Misura</button>
                  <button type="button" id="gmBtnZoneMode" class="gm-tile"><span class="gm-tile-ic">▭</span>Zona</button>
                  <button type="button" id="gmBtnSavedPins" class="gm-tile"><span class="gm-tile-ic">📌</span>Pallini (<span id="gmCntSavedPins">0</span>)</button>
                  <button type="button" id="gmBtnApriPrivati" class="gm-tile"><span class="gm-tile-ic">👤</span>Privati (<span id="gmCntPrivTop">…</span>)</button>
                  <button type="button" id="gmBtnMenuAgenzie" class="gm-tile"><span class="gm-tile-ic">🏢</span>Agenzie (<span id="gmCntAgTop">…</span>)</button>
                </div>
              </div>
              <div>
                <div class="gm-sec-label">Documenti &amp; Opportunità</div>
                <div class="gm-tile-grid">
                  <button type="button" id="gmBtnControllati" class="gm-tile gm-tile-gold"><span class="gm-tile-ic">📂</span>Controllati (<span id="gmCntControllati">…</span>)</button>
                  <button type="button" id="gmBtnSheetVisura" class="gm-tile gm-tile-navy"><span class="gm-tile-ic">📄</span>Visura PDF</button>
                  <label class="gm-tile" style="cursor:pointer;"><span class="gm-tile-ic">📒</span>Rubrica<input id="gmInpRubrica" type="file" accept=".vcf,.csv,.txt" style="display:none;"></label>
                  <button type="button" class="gm-tile" data-gm-filter="gt3"><span class="gm-tile-ic">👨‍👩‍👧‍👦</span>Eredità &gt;3</button>
                  <button type="button" class="gm-tile gm-tile-gold" data-gm-filter="estero"><span class="gm-tile-ic">🌍</span>Estero</button>
                  <button type="button" class="gm-tile" data-gm-filter="over75"><span class="gm-tile-ic">🎂</span>Over 75</button>
                </div>
                <div style="margin-top:8px;">
                  <button type="button" id="gmBtnExportCsv" class="gm-act-btn" style="width:100%;justify-content:center;background:#F4F6FA;color:#0F2342;border-color:#cbd5e1;font-weight:800;">💾 Esporta CSV Modifiche Telefoni</button>
                </div>
              </div>
              <div>
                <div class="gm-sec-label">Controlli Rapidi</div>
                <div class="gm-chips-row" style="flex-wrap:wrap;">
                  <button type="button" class="gm-chip" id="gmChipGpsLive">🛰️ Seguimi LIVE</button>
                  <button type="button" class="gm-chip on-amber" id="gmChipNumeriPart">🔢 Numeri Particelle ON</button>
                  <button type="button" class="gm-chip" id="gmBtnCatastoStyle">📜 Fogli Favara</button>
                  <button type="button" class="gm-chip" id="gmBtnPinMode">🧍‍♂️ Posa Pupino</button>
                  <button type="button" class="gm-chip on" data-gm-layer="owners">🏠 Proprietari (<span id="gmCntOwners">…</span>)</button>
                  <button type="button" class="gm-chip" data-gm-layer="cacciatori">📢 Annunci (<span id="gmCntCacc">…</span>)</button>
                  <button type="button" class="gm-chip" data-gm-layer="fogli">🗺️ Griglia Fogli</button>
                  <button type="button" class="gm-chip" id="gmChipResetAds">🔄 Reset Annunci</button>
                  <button type="button" class="gm-chip" data-gm-filter="tel">📞 Tel</button>
                  <button type="button" class="gm-chip" data-gm-filter="pub">🏛️ Atti</button>
                  <button type="button" class="gm-chip" data-gm-filter="sub">🏢 Sub</button>
                  <button type="button" class="gm-chip" id="gmChipResetView">🎯 Centro Favara</button>
                  <button type="button" class="gm-chip" id="gmChipGuida">❓ Guida</button>
                </div>
              </div>
              <div class="gm-brand-footer">— Immobiliare Giancani</div>
            </div>
          </div>

          <input id="gmInpVisuraPdf" type="file" accept=".pdf,.txt" style="display:none;">

          <aside id="gmPanel" class="gm-panel">
            <div class="gm-panel-head">
              <strong id="gmPanelTitle">Dettaglio Immobile / Zona</strong>
              <button type="button" id="gmPanelClose" class="gm-panel-close">✕</button>
            </div>
            <div id="gmPanelBody" class="gm-panel-body"></div>
          </aside>
        </div>
      </div>
    `;

    const $ = (sel) => root.querySelector(sel);

    // Stato
    let edits = loadJsonLS(EDITS_KEY, {});
    let userRubrica = loadJsonLS(RUBRICA_KEY, []);
    let localRubrica = [];
    let fogliData = null;
    let ownersGeo = null;
    let searchIdx = { fogli: [], particelle: [] };
    let cacciatoriList = [];
    let agenzieStats = null;
    let activeAgencyFilter = 'ALL'; // 'ALL' | 'privato' | '<agency-slug>'
    let tileCache = {};
    let loadedFogliLayers = new Map(); // fgCode -> L.GeoJSON
    let activeFoglioCode = null;
    let showParcelNumbers = true;
    let catastoAutoLoad = true;
    let selectedParcelKey = '';
    let selectedHighlightLayer = null;
    let currentActiveParcelGeom = null;
    let extTools = null;
    let mode = 'normal'; // 'normal' | 'pin' | 'zone' | 'measure'
    let zoneStart = null;
    let zoneRect = null;
    let pinMarker = null;
    let measurePoints = [];
    let measurePoly = null;
    let measureMarkers = [];
    let summedParcels = new Map(); // key "f_p" -> { f, p, mq }
    let sumHighlightLayer = null;
    let activeFilters = { tel: false, pub: false, sub: false, gt3: false, estero: false, over75: false };
    let parcelTypeFilter = 'ALL'; // 'ALL' | 'fabbricato' | 'terreno'
    let proSuite = null;
    let liveCatasto = null;
    let vincoliLive = null;
    let visibleLayers = { owners: true, cacciatori: false, fogli: false };
    let toastTimer = null;
    function showToast(msg) {
      const el = $('#gmGpsToast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
    }

    const map = L.map('gmMapEl', { preferCanvas: true }).setView(FAVARA_CENTER, 13);
    const osmBase = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap | Immobiliare Giancani',
    }).addTo(map);
    const satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri',
    });
    L.control.layers({ 'OpenStreetMap': osmBase, 'Satellite': satLayer }, null, { position: 'bottomleft' }).addTo(map);

    const fogliLayer = L.layerGroup().addTo(map);
    const ownersLayer = L.layerGroup().addTo(map);
    const caccLayer = L.layerGroup().addTo(map);
    const extraParcelGroup = L.layerGroup().addTo(map);
    const parcelNumbersGroup = L.layerGroup().addTo(map);
    const selectedParcelGroup = L.layerGroup().addTo(map);
    const measureGroup = L.layerGroup().addTo(map);
    sumHighlightLayer = L.layerGroup().addTo(map);

    // Rende stabile il rendering su Android WebView / cambio tab
    if (window.ResizeObserver) {
      new ResizeObserver(() => { try { map.invalidateSize(false); } catch {} }).observe($('#gmMapEl'));
    }

    function updateMeasureHud() {
      const hud = $('#gmMeasureHud');
      const areaEl = $('#gmMeasureArea');
      const perEl = $('#gmMeasurePerim');
      const listEl = $('#gmMeasureParcelList');

      let drawnArea = geodesicPolygonAreaMq(measurePoints);
      let drawnPerim = polygonPerimeterM(measurePoints, measurePoints.length >= 3);
      let sumArea = 0;
      for (const sp of summedParcels.values()) sumArea += Number(sp.mq || 0);

      const hasDraw = measurePoints.length > 0;
      const hasSum = summedParcels.size > 0;
      hud.classList.toggle('open', mode === 'measure' || hasDraw || hasSum);

      if (hasSum && !hasDraw) {
        areaEl.textContent = `Somma: ${formatAreaMq(sumArea)}`;
        perEl.textContent = `${summedParcels.size} particell${summedParcels.size === 1 ? 'a' : 'e'}`;
      } else if (measurePoints.length >= 3) {
        areaEl.textContent = formatAreaMq(drawnArea);
        perEl.textContent = `Perimetro: ${Math.round(drawnPerim).toLocaleString('it-IT')} metri${hasSum ? ` · +Somma: ${Math.round(sumArea).toLocaleString('it-IT')} metri quadri` : ''}`;
      } else if (measurePoints.length === 2) {
        areaEl.textContent = `Distanza: ${Math.round(drawnPerim).toLocaleString('it-IT')} metri`;
        perEl.textContent = 'Aggiungi un 3° punto per i metri quadri';
      } else if (measurePoints.length === 1) {
        areaEl.textContent = '1 punto selezionato';
        perEl.textContent = 'Tocca almeno altri 2 punti';
      } else {
        areaEl.textContent = '0 metri quadri';
        perEl.textContent = 'Tocca i vertici sulla mappa o somma le particelle';
      }

      if (hasSum) {
        listEl.style.display = 'block';
        listEl.textContent = 'Particelle sommate: ' + [...summedParcels.values()].map((s) => `Fg.${s.f} P.${s.p}`).join(' · ');
      } else {
        listEl.style.display = 'none';
      }
    }

    function redrawMeasureShape() {
      measureGroup.clearLayers();
      measureMarkers = [];
      for (const pt of measurePoints) {
        const m = L.marker([pt.lat, pt.lng], {
          icon: L.divIcon({ className: 'gm-measure-vertex', iconSize: [11, 11], iconAnchor: [5.5, 5.5] }),
          interactive: false,
        }).addTo(measureGroup);
        measureMarkers.push(m);
      }
      if (measurePoints.length >= 3) {
        measurePoly = L.polygon(measurePoints, { color: '#7c3aed', weight: 2.5, fillColor: '#a78bfa', fillOpacity: 0.28 }).addTo(measureGroup);
      } else if (measurePoints.length === 2) {
        measurePoly = L.polyline(measurePoints, { color: '#7c3aed', weight: 2.8, dashArray: '6 4' }).addTo(measureGroup);
      }
      updateMeasureHud();
    }

    function addParcelToSum(props, geom) {
      const key = `${props.f}_${props.p}`;
      if (summedParcels.has(key)) {
        summedParcels.delete(key);
      } else {
        summedParcels.set(key, { f: props.f, p: props.p, mq: Number(props.mq || 0), geom });
      }
      sumHighlightLayer.clearLayers();
      for (const sp of summedParcels.values()) {
        if (sp.geom) {
          L.geoJSON({ type: 'Feature', geometry: sp.geom, properties: {} }, {
            style: { color: '#6d28d9', weight: 3, fillColor: '#8b5cf6', fillOpacity: 0.42 },
          }).addTo(sumHighlightLayer);
        }
      }
      updateMeasureHud();
    }

    const openPanel = (title, html) => {
      $('#gmPanelTitle').textContent = title;
      $('#gmPanelBody').innerHTML = html;
      $('#gmPanel').classList.add('open');
    };
    const closePanel = () => $('#gmPanel').classList.remove('open');
    $('#gmPanelClose').onclick = closePanel;

    const getEditKey = (f, p, sub, cf, cognome) => `${f}_${p}_${sub || ''}_${cf || cognome || ''}`;
    const getAllRubrica = () => [...userRubrica, ...localRubrica];

    function findHomonyms(cognome, nome) {
      const c = normKey(cognome);
      const n = normKey(nome);
      if (!c) return [];
      const matches = [];
      const seen = new Set();

      // 1. Rubrica importata (.vcf / .csv) + Cacciatori Privati
      for (const r of getAllRubrica()) {
        const rn = normKey(r.nome);
        if (c.length >= 3 && rn.includes(c)) {
          const score = (n && rn.includes(n)) ? 2 : 1;
          const k = `${r.tel}_${r.nome}`;
          if (!seen.has(k)) {
            seen.add(k);
            matches.push({ nome: r.nome, tel: r.tel, fonte: r.fonte, score });
          }
        }
      }
      // 2. Omonimi già presenti in altri immobili di Favara con telefono
      for (const pt of (searchIdx.particelle || [])) {
        for (const ow of (pt.ow || [])) {
          if (!ow.tel1) continue;
          const oc = normKey(ow.cognome);
          const on = normKey(ow.nome);
          if (oc === c && (on !== n || !n)) {
            const k = `${ow.tel1}_${ow.cognome}_${ow.nome}`;
            if (!seen.has(k)) {
              seen.add(k);
              matches.push({
                nome: `${ow.cognome} ${ow.nome} (Fg ${pt.f} P.${pt.p})`,
                tel: ow.tel1,
                fonte: 'Archivio Catasto Favara',
                score: 1,
              });
            }
          }
        }
      }
      matches.sort((a, b) => b.score - a.score);
      return matches.slice(0, 5);
    }

    function findNearbyListings(lat, lon, foglioCode, maxDistM = 400) {
      if (lat == null || lon == null) return [];
      return cacciatoriList
        .map((ad) => ({ ad, dist: Math.round(haversineMeters(lat, lon, ad.lat, ad.lon)) }))
        .filter((x) => x.dist <= maxDistM || (foglioCode && x.ad.foglio_vicino === foglioCode && x.dist <= 850))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 8);
    }

    function buildPinActionsHtml(lat, lon, label) {
      const gmaps = `https://www.google.com/maps?q=${lat},${lon}`;
      const gdir = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
      const gsv = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`;
      const msg = `${label}\nIndicazioni Google Maps: ${gdir}\n— Immobiliare Giancani`;
      const tg = `https://t.me/share/url?url=${encodeURIComponent(gdir)}&text=${encodeURIComponent(msg)}`;
      const wa = `https://wa.me/?text=${encodeURIComponent(msg)}`;
      return `
        <div class="gm-actions">
          <a class="gm-act-btn gm-act-gmaps" href="${gdir}" target="_blank" rel="noopener">🧭 Indicazioni (Vai lì)</a>
          <a class="gm-act-btn" style="background:#fef3c7;border-color:#f59e0b;color:#78350f;" href="${gsv}" target="_blank" rel="noopener">🧍‍♂️ Street View</a>
          <a class="gm-act-btn" href="${gmaps}" target="_blank" rel="noopener">📍 Google Maps</a>
          <a class="gm-act-btn gm-act-tg" href="${tg}" target="_blank" rel="noopener">✈️ Invia Cellulare (TG)</a>
          <a class="gm-act-btn gm-act-wa" href="${wa}" target="_blank" rel="noopener">💬 WhatsApp</a>
          <button type="button" class="gm-act-btn" data-copy-coord="${lat},${lon}">📋 GPS</button>
        </div>
      `;
    }

    function bindDynamicPanelEvents() {
      $('#gmPanelBody').querySelectorAll('[data-copy-coord]').forEach((btn) => {
        btn.onclick = () => {
          navigator.clipboard?.writeText(btn.dataset.copyCoord);
          btn.textContent = '✅ Copiato!';
          setTimeout(() => { btn.textContent = '📋 Copia GPS'; }, 1600);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-save-edit]').forEach((btn) => {
        btn.onclick = () => {
          const ek = btn.dataset.saveEdit;
          const wrap = btn.closest('.gm-card');
          const t1 = wrap.querySelector('.inp-t1')?.value.trim() || '';
          const t2 = wrap.querySelector('.inp-t2')?.value.trim() || '';
          const note = wrap.querySelector('.inp-note')?.value.trim() || '';
          edits[ek] = { tel1: t1, tel2: t2, note, ts: new Date().toISOString(), f: btn.dataset.f, p: btn.dataset.p, sub: btn.dataset.sub, cognome: btn.dataset.cognome, nome: btn.dataset.nome, cf: btn.dataset.cf };
          saveJsonLS(EDITS_KEY, edits);
          btn.textContent = '✅ Salvato!';
          setTimeout(() => { btn.textContent = '💾 Salva Numero'; }, 1800);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-use-tel]').forEach((btn) => {
        btn.onclick = () => {
          const wrap = btn.closest('.gm-card');
          const inp = wrap.querySelector('.inp-t1');
          if (inp) inp.value = btn.dataset.useTel;
          const saveBtn = wrap.querySelector('[data-save-edit]');
          if (saveBtn) saveBtn.click();
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-open-parcel]').forEach((btn) => {
        btn.onclick = () => {
          const [f, p] = btn.dataset.openParcel.split('_');
          locateAndOpenParcel(f, p, '', true);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-load-foglio]').forEach((btn) => {
        btn.onclick = () => loadFoglioTile(btn.dataset.loadFoglio, true, true);
      });
      $('#gmPanelBody').querySelectorAll('[data-pick-foglio-explorer]').forEach((btn) => {
        btn.onclick = () => showFogliExplorerPanel(btn.dataset.pickFoglioExplorer);
      });
      $('#gmPanelBody').querySelectorAll('[data-goto-fp]').forEach((btn) => {
        btn.onclick = () => {
          const [fg, pt] = btn.dataset.gotoFp.split('_');
          locateAndOpenParcel(fg, pt, '', true);
        };
      });
      const inpFilterPart = $('#gmPanelBody').querySelector('#gmExplorerPartInp');
      if (inpFilterPart) {
        inpFilterPart.oninput = () => {
          const q = inpFilterPart.value.trim().toLowerCase();
          $('#gmPanelBody').querySelectorAll('[data-part-chip]').forEach((el) => {
            el.style.display = (!q || el.dataset.partChip.toLowerCase().startsWith(q)) ? 'inline-flex' : 'none';
          });
        };
      }
      $('#gmPanelBody').querySelectorAll('[data-add-multi]').forEach((btn) => {
        btn.onclick = () => {
          if (!extTools?.multi || !currentActiveParcelProp) return;
          extTools.multi.toggleParcel(currentActiveParcelProp, currentActiveParcelGeom ? currentActiveParcelGeom.geom : null);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-toggle-sum]').forEach((btn) => {
        btn.onclick = () => {
          const [f, p] = btn.dataset.toggleSum.split('_');
          const feat = currentActiveParcelGeom;
          const props = { f, p, mq: Number(btn.dataset.mq || 0) };
          addParcelToSum(props, feat && feat.f === f && feat.p === p ? feat.geom : null);
          const isIn = summedParcels.has(`${f}_${p}`);
          btn.textContent = isIn ? '✅ Rimuovi dalla Somma metri quadri' : '➕ Aggiungi a Somma metri quadri';
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-open-ade]').forEach((btn) => {
        btn.onclick = () => openAdeVisuraPanel(btn.dataset.f, btn.dataset.p, btn.dataset.sub || '', btn.dataset.mq || '', btn.dataset.comune || 'FAVARA', btn.dataset.cod || 'D514');
      });
      $('#gmPanelBody').querySelectorAll('[data-trigger-visura-pdf]').forEach((btn) => {
        btn.onclick = () => {
          const [fg, pt] = btn.dataset.triggerVisuraPdf.split('_');
          openVisuraImportPanel(fg, pt);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-copy-val]').forEach((btn) => {
        btn.onclick = () => {
          navigator.clipboard?.writeText(btn.dataset.copyVal).catch(() => {});
          const old = btn.textContent;
          btn.textContent = '✅ Copiato!';
          setTimeout(() => { btn.textContent = old; }, 1400);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-ask-muse]').forEach((btn) => {
        btn.onclick = () => openMuseAction(btn.dataset.askMuse, btn.dataset.museTitle || 'Verifica Contatto');
      });
      $('#gmPanelBody').querySelectorAll('[data-toggle-ag]').forEach((el) => {
        el.onclick = () => {
          const sub = el.closest('.gm-ag-card')?.querySelector('.gm-ag-sub');
          if (sub) sub.classList.toggle('open');
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-filter-ag]').forEach((btn) => {
        btn.onclick = () => {
          const slug = btn.dataset.filterAg;
          setAgencyFilter(slug, true);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-jump-ad]').forEach((el) => {
        el.onclick = () => {
          const ad = cacciatoriList.find((x) => x.id === el.dataset.jumpAd);
          if (!ad) return;
          map.setView([ad.lat, ad.lon], 17);
          openPanel('📢 Annuncio Selezionato', `${renderAdCard(ad)}<div class="gm-brand-footer">— Immobiliare Giancani</div>`);
          bindDynamicPanelEvents();
        };
      });
      const btnSaveMuseUrl = $('#gmPanelBody').querySelector('#gmSaveMuseUrlBtn');
      if (btnSaveMuseUrl) {
        btnSaveMuseUrl.onclick = () => {
          const u = $('#gmPanelBody').querySelector('#gmMuseUrlInp')?.value.trim() || '';
          localStorage.setItem(MUSE_URL_KEY, u);
          btnSaveMuseUrl.textContent = '✅ Link Muse Salvato!';
          setTimeout(() => { btnSaveMuseUrl.textContent = '💾 Salva Link Muse'; }, 1600);
        };
      }
    }

    function openAdeVisuraPanel(fgRaw, ptRaw, subRaw = '', mqRaw = '', comName = 'FAVARA', codCat = 'D514') {
      const fgNum = String(Number(fgRaw || 0));
      const ptTxt = String(ptRaw || '').trim();
      const subTxt = String(subRaw || '').trim();
      const comUp = String(comName || 'FAVARA').toUpperCase();
      const codUp = String(codCat || 'D514').toUpperCase();
      const summary = `Comune: ${comUp} (Cod. ${codUp}) | Provincia: AG | Foglio: ${fgNum} | Particella: ${ptTxt}${subTxt ? ' | Sub: ' + subTxt : ''}${mqRaw ? ' | Superficie: ' + normMq(mqRaw) + ' metri quadri' : ''}`;
      navigator.clipboard?.writeText(summary).catch(() => {});
      const adeAreaRiservata = 'https://www.agenziaentrate.gov.it/portale/area-riservata';
      const adeInfoUrl = 'https://www.agenziaentrate.gov.it/portale/web/guest/schede/fabbricatiterreni/visura-catastale/visura-catastale-online';
      openPanel(
        `🏛️ Visura AdE — ${comUp} Fg. ${fgNum} · Part. ${ptTxt}`,
        `
        <div class="gm-card" style="background:linear-gradient(135deg,#eff6ff,#dbeafe);border:1.5px solid #1d4ed8;">
          <div class="gm-card-title">
            <span style="color:#1e3a8a;">🏛️ Agenzia delle Entrate — Visura Diretta</span>
            <span class="gm-badge gm-badge-blue">${esc(codUp)}</span>
          </div>
          <div style="font-size:11.5px;color:#1e293b;margin-bottom:7px;">
            Dati catastali <strong>già copiati negli appunti</strong>! Tocca il pulsante blu qui sotto per aprire il sito ufficiale dell'Agenzia delle Entrate (accedi con <strong>SPID, CIE o CNS</strong>):
          </div>
          <div class="gm-actions" style="flex-direction:column;align-items:stretch;">
            <a class="gm-act-btn" style="background:#1d4ed8;color:#fff;border-color:#1e40af;justify-content:center;padding:10px 12px;font-size:12.5px;font-weight:900;" href="${adeAreaRiservata}" target="_blank" rel="noopener">🔐 Apri Area Riservata AdE (SPID / CIE)</a>
            <a class="gm-act-btn" style="background:#fff;color:#1e3a8a;border-color:#60a5fa;justify-content:center;padding:8px 10px;" href="${adeInfoUrl}" target="_blank" rel="noopener">📄 Pagina Servizio Visura Catastale Online</a>
          </div>
        </div>
        <div class="gm-card">
          <div class="gm-card-title"><span>📋 Copia rapida dei singoli campi</span></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
            <button type="button" class="gm-act-btn" style="justify-content:space-between;" data-copy-val="${esc(comUp)}"><span>Comune:</span><strong>${esc(comUp)}</strong></button>
            <button type="button" class="gm-act-btn" style="justify-content:space-between;" data-copy-val="${esc(codUp)}"><span>Cod. Cat.:</span><strong>${esc(codUp)}</strong></button>
            <button type="button" class="gm-act-btn" style="justify-content:space-between;" data-copy-val="${esc(fgNum)}"><span>Foglio:</span><strong>${esc(fgNum)}</strong></button>
            <button type="button" class="gm-act-btn" style="justify-content:space-between;" data-copy-val="${esc(ptTxt)}"><span>Particella:</span><strong>${esc(ptTxt)}</strong></button>
            ${subTxt ? `<button type="button" class="gm-act-btn" style="justify-content:space-between;grid-column:span 2;" data-copy-val="${esc(subTxt)}"><span>Subalterno:</span><strong>${esc(subTxt)}</strong></button>` : ''}
          </div>
          <button type="button" class="gm-act-btn" style="width:100%;justify-content:center;margin-top:7px;background:#0f172a;color:#fff;" data-copy-val="${esc(summary)}">📋 Copia Riga Completa</button>
          <div style="font-size:10.5px;color:#475569;margin-top:7px;line-height:1.45;">
            💡 <strong>Percorso rapido dentro l'Area Riservata AdE:</strong> <em>Servizi Catastali e Ipotecari</em> → <em>Consultazione personale / Visura catastale</em> → inserisci <strong>FAVARA (D514)</strong>, <strong>Foglio ${esc(fgNum)}</strong>, <strong>Particella ${esc(ptTxt)}</strong>${subTxt ? `, <strong>Sub ${esc(subTxt)}</strong>` : ''} e scarica il PDF.<br>
            Se la salvi in <code>catasto_favara_d514/visure_pdf/</code> l'app potrà collegare automaticamente tutti gli intestatari!
          </div>
        </div>
        <div class="gm-actions">
          <button type="button" class="gm-act-btn" style="background:#0f766e;color:#fff;border-color:#115e59;font-weight:900;" data-trigger-visura-pdf="${esc(fgRaw)}_${esc(ptRaw)}">📄 Ho scaricato il PDF — Estrai &amp; Cerca Proprietario</button>
          <button type="button" class="gm-act-btn" data-goto-fp="${esc(fgRaw)}_${esc(ptRaw)}">⬅️ Torna alla Scheda Immobile</button>
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
        `
      );
      bindDynamicPanelEvents();
    }

    let pendingVisuraTarget = { f: '', p: '' };
    function openVisuraImportPanel(fallbackFg = '', fallbackPt = '') {
      pendingVisuraTarget = { f: fallbackFg, p: fallbackPt };
      openPanel('📄 Estrai Visura PDF & Cerca Proprietario', `
        <div class="gm-card" style="background:linear-gradient(135deg,#f0fdfa,#ccfbf1);border:1.5px solid #0d9488;">
          <div class="gm-card-title">
            <span style="color:#115e59;">📄 Estrazione Automatica Visura (Sul Dispositivo)</span>
            <span class="gm-badge gm-badge-green">100% LOCALE</span>
          </div>
          <div style="font-size:11.5px;line-height:1.45;color:#134e4a;margin-bottom:8px;">
            Scegli il PDF della visura scaricato dall'Agenzia delle Entrate (o incolla il testo qui sotto). L'app estrarrà automaticamente:
            <strong>Cognome, Nome, Codice Fiscale, Data di nascita, Età presunta e Luogo di nascita</strong> (evidenziando se nato all'estero, es. <strong>🇧🇪 Belgio</strong>!) e cercherà subito nella tua <strong>Rubrica</strong> → <strong>Facebook / Google</strong>.
          </div>
          <button type="button" id="gmPickVisuraPdfBtn" class="gm-act-btn" style="width:100%;justify-content:center;padding:10px;background:#0f766e;color:#fff;border-color:#115e59;font-weight:900;font-size:12.5px;">📂 Scegli file Visura PDF / TXT dal Telefono</button>
        </div>
        <div class="gm-card">
          <div class="gm-card-title"><span>✏️ Oppure incolla il testo della Visura / Codice Fiscale</span></div>
          <textarea id="gmPasteVisuraTxt" rows="4" placeholder="Es. ROSSI MARIO (CF: RSSMRA66S05Z103X) nato in Belgio — Foglio 43 Particella 102..." style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;box-sizing:border-box;"></textarea>
          <button type="button" id="gmParsePastedVisuraBtn" class="gm-act-btn" style="width:100%;justify-content:center;margin-top:6px;background:#1b365d;color:#fff;font-weight:800;">⚡ Estrai Dati &amp; Avvia Ricerca Automatica</button>
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `);
      const pickBtn = $('#gmPanelBody').querySelector('#gmPickVisuraPdfBtn');
      if (pickBtn) pickBtn.onclick = () => $('#gmInpVisuraPdf')?.click();
      const pasteBtn = $('#gmPanelBody').querySelector('#gmParsePastedVisuraBtn');
      if (pasteBtn) {
        pasteBtn.onclick = () => {
          const txt = $('#gmPanelBody').querySelector('#gmPasteVisuraTxt')?.value || '';
          handleExtractedVisuraText(txt, fallbackFg, fallbackPt);
        };
      }
    }

    async function handleExtractedVisuraText(rawText, fallbackFg = '', fallbackPt = '') {
      const VP = window.FavaraVisuraParser;
      if (!VP) return;
      const parsed = VP.parseVisuraText(rawText, fallbackFg, fallbackPt);
      if (!parsed.owners.length) {
        openPanel('⚠️ Nessun Codice Fiscale trovato', `
          <div class="gm-card">Non sono riuscito a leggere un intestatario con Codice Fiscale dal testo del PDF (potrebbe essere un PDF scansionato come immagine). Prova a copiare e incollare il testo o solo il <strong>Cognome Nome e Codice Fiscale</strong> dalla visura.</div>
          <div class="gm-actions"><button type="button" class="gm-act-btn" id="gmRetryVisuraBtn">🔄 Riprova</button></div>
          <div class="gm-brand-footer">— Immobiliare Giancani</div>
        `);
        const rb = $('#gmPanelBody').querySelector('#gmRetryVisuraBtn');
        if (rb) rb.onclick = () => openVisuraImportPanel(fallbackFg, fallbackPt);
        return;
      }
      const targetFg = parsed.foglio || fallbackFg || '';
      const targetPt = parsed.particella || fallbackPt || '';
      if (targetFg && targetPt) {
        VP.saveImportedVisura(targetFg, targetPt, parsed.owners);
      }
      let cardsHtml = '';
      for (const ow of parsed.owners) {
        const matches = VP.searchPhonebookCascade(ow.cognome, ow.nome, getAllRubrica(), searchIdx.particelle);
        cardsHtml += `
          <div class="gm-card" style="border-left:4px solid #0d9488;">
            <div class="gm-card-title">
              <span style="font-size:13px;">${esc(`${ow.cognome} ${ow.nome}`.trim())}</span>
              ${ow.quota ? `<span class="gm-badge gm-badge-blue">${esc(ow.quota)}</span>` : ''}
            </div>
            ${VP.buildIdentityHighlightHtml(ow)}
            <div style="font-size:11px;color:#334155;"><strong>CF:</strong> <code>${esc(ow.cf)}</code></div>
            ${VP.buildOwnerSearchCascadeHtml(ow, targetFg || '0', targetPt || '0', parsed.mq ? normMq(parsed.mq) : 'n/d', matches)}
          </div>
        `;
      }
      openPanel(
        `✅ Visura Estratta (${parsed.owners.length} proprietari)`,
        `
          <div class="gm-card" style="background:#dcfce7;border-color:#059669;">
            <strong>🏛️ Collegamento completato!</strong> ${targetFg && targetPt ? `Salvato su <strong>Favara Foglio ${Number(targetFg)} · Particella ${esc(targetPt)}</strong>.` : ''} Controlla qui sotto la ricerca automatica in Rubrica → Facebook/Google:
          </div>
          ${cardsHtml}
          ${targetFg && targetPt ? `<div class="gm-actions"><button type="button" class="gm-act-btn" data-goto-fp="${esc(targetFg)}_${esc(targetPt)}">🗺️ Vai alla Particella Fg.${Number(targetFg)} P.${esc(targetPt)}</button></div>` : ''}
          <div class="gm-brand-footer">— Immobiliare Giancani</div>
        `
      );
      bindDynamicPanelEvents();
    }

    function openMuseAction(promptText, titleLabel) {
      const savedMuseUrl = (localStorage.getItem(MUSE_URL_KEY) || '').trim();
      navigator.clipboard?.writeText(promptText).catch(() => {});
      const tgShare = `https://t.me/share/url?url=${encodeURIComponent('https://www.immobiliaregiancani.it')}&text=${encodeURIComponent(promptText)}`;
      const waShare = `https://wa.me/?text=${encodeURIComponent(promptText)}`;
      openPanel(`✨ Chiedi a Muse — ${titleLabel}`, `
        <div class="gm-card">
          <div class="gm-card-title"><span>📋 Prompt pronto e copiato negli appunti!</span><span class="gm-badge gm-badge-blue">MUSE</span></div>
          <textarea rows="6" style="width:100%;font-size:11.5px;border:1px solid #cbd5e1;border-radius:8px;padding:7px;">${esc(promptText)}</textarea>
          <div class="gm-actions">
            ${savedMuseUrl ? `<a class="gm-act-btn gm-btn-muse" href="${esc(savedMuseUrl)}" target="_blank" rel="noopener">✨ Apri Muse Ora</a>` : ''}
            <a class="gm-act-btn gm-act-tg" href="${tgShare}" target="_blank" rel="noopener">✈️ Invia via Telegram</a>
            <a class="gm-act-btn gm-act-wa" href="${waShare}" target="_blank" rel="noopener">💬 Invia via WhatsApp</a>
          </div>
          <div style="margin-top:8px;border-top:1px dashed #cbd5e1;padding-top:7px;">
            <label style="font-size:10.5px;font-weight:700;color:#475569;display:block;margin-bottom:3px;">Link diretto alla tua chat/bot Muse (opzionale):</label>
            <input id="gmMuseUrlInp" type="url" placeholder="https://t.me/NomeTuoBotMuse o URL app Muse" value="${esc(savedMuseUrl)}" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;">
            <button type="button" id="gmSaveMuseUrlBtn" class="gm-act-btn" style="margin-top:5px;background:#1b365d;color:#fff;">💾 Salva Link Muse</button>
          </div>
          <div style="font-size:9.5px;color:#64748b;margin-top:6px;">Nota trasparenza: il prompt è pensato per aiutare Muse nelle verifiche pubbliche autorizzate e nella ricerca di omonimi, senza aggirare login o blocchi Facebook.</div>
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `);
      bindDynamicPanelEvents();
    }

    function highlightSelectedParcel(props, geom) {
      selectedParcelKey = `${props.f}_${props.p}`;
      selectedParcelGroup.clearLayers();
      if (geom) {
        L.geoJSON({ type: 'Feature', geometry: geom, properties: {} }, {
          style: { color: '#f59e0b', weight: 4, fillColor: '#fde047', fillOpacity: 0.34 },
        }).addTo(selectedParcelGroup);
      }
      renderParcelNumbersInView();
    }

    let currentActiveParcelProp = null;
    function showParcelPanel(props, geom = null, extraBannerHtml = '') {
      currentActiveParcelProp = props;
      currentActiveParcelGeom = geom ? { f: props.f, p: props.p, geom } : null;
      highlightSelectedParcel(props, geom);
      const isInSum = summedParcels.has(`${props.f}_${props.p}`);
      const f = props.f;
      const p = props.p;
      const comName = props.comune || 'Favara';
      const codCom = props.cod_com || 'D514';
      const lat = props.lat ?? FAVARA_CENTER[0];
      const lon = props.lon ?? FAVARA_CENTER[1];
      const VP = window.FavaraVisuraParser;
      const importedOwners = VP ? VP.getImportedOwnersForParcel(f, p) : [];
      const baseOwners = props.ow || [];
      const seenOwnKey = new Set(baseOwners.map((o) => `${o.cf}_${o.cognome}_${o.nome}`));
      const owners = [...baseOwners, ...importedOwners.filter((o) => !seenOwnKey.has(`${o.cf}_${o.cognome}_${o.nome}`))];
      const atti = props.at || [];
      const pType = VP ? VP.classifyParcelType({ ...props, ow: owners }) : 'terreno';
      const pTypeBadge = pType === 'pubblico'
        ? '<span class="gm-badge gm-badge-red">🏛️ Atto Pubblico</span>'
        : (pType === 'fabbricato' ? '<span class="gm-badge gm-badge-blue">🏢 Fabbricato</span>' : '<span class="gm-badge gm-badge-green">🌿 Terreno</span>');
      const nearby = findNearbyListings(lat, lon, f);

      const proBlockHtml = proSuite ? proSuite.buildParcelProBlockHtml({ ...props, ow: owners }, owners, pType) : '';
      const vincoliSlotHtml = vincoliLive ? `<div id="gmLiveVincoliSlot"><div class="gm-card" style="font-size:11px;color:#475569;">⏳ Verifica LIVE vincoli storici, paesaggistici, marittimi (150/300 metri) e PAI...</div></div>` : '';
      const omiQuick = window.FavaraProSuite ? window.FavaraProSuite.estimateParcelValue({ ...props, ow: owners }, pType) : null;
      const gdirQuick = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
      const waQuick = `https://wa.me/?text=${encodeURIComponent(`${comName} (${codCom}) · Fg. ${Number(f)} · Part. ${p} (${normMq(props.mq)} metri quadri)\nIndicazioni: ${gdirQuick}\n🌐 https://www.immobiliaregiancani.it/\n— Immobiliare Giancani`)}`;

      const museSubPrompt = [
        `Ciao Muse, ho bisogno di una scheda completa per questo immobile:`,
        `- Comune: ${comName} (Cod. Catastale ${codCom}, Prov. AG)`,
        `- Foglio: ${Number(f)} | Particella: ${p}`,
        `- Superficie catastale: ${normMq(props.mq)} metri quadri`,
        owners.length ? `- Intestatari già noti: ${owners.map((o) => `${o.cognome || ''} ${o.nome || ''}${o.cf ? ' (' + o.cf + ')' : ''}`).join(', ')}` : `- Intestatari già noti: nessuno ancora`,
        ``,
        `Esegui in ordine (o in parallelo):`,
        `1) Elenca TUTTI i SUBALTERNI presenti in questa particella (Foglio ${Number(f)}, Particella ${p}) con categoria e superficie.`,
        `2) Estrai TUTTI i nomi e cognomi dei proprietari / intestatari per ogni subalterno (con Codice Fiscale, quota, data e luogo di nascita).`,
        `3) Per ciascun proprietario, controlla possibili corrispondenze per trovare il contatto giusto (partendo da eventuali omonimi / conoscenze dirette e poi profili pubblici e web).`,
        `   ⚠️ IMPORTANTE: usa date di nascita e luoghi in modo INDICATIVO (tolleranza ±3–5 anni, perché online molti mettono date sfasate o nascoste). Se nato all'estero (es. Belgio, Germania, Francia, Regno Unito), controlla anche in quella nazione!`,
        `4) Dammi alla fine:`,
        `   - Un elenco ordinato dei possibili profili / contatti da verificare (con motivo della corrispondenza e livello di affidabilità).`,
        `   - Una riga CSV pronta da incollare in Giancani Maps:`,
        `     foglio;particella;subalterno;cognome;nome;codice_fiscale;data_nascita;luogo_nascita;telefono;note`,
        `   - Invia i PDF estratti a OpenClaw per l'archiviazione su Google Drive (Catasto Favara D514) e la conversione PDF → JPG per Google Foto.`,
        `— Immobiliare Giancani`,
      ].join('\n');

      const museBtnHtml = `<button type="button" class="gm-act-btn gm-btn-muse" style="width:100%;justify-content:center;padding:9px 10px;font-size:12px;font-weight:900;background:#0F2342;color:#D4A017;border:1.5px solid #D4A017;" data-ask-muse="${esc(museSubPrompt)}" data-muse-title="${esc(`${comName} Fg.${Number(f)} P.${p} — Tutti i Sub`)}">✨ Chiedi a Muse: Tutti i Sub + Proprietari + Ricerca FB</button>`;

      // Box alta visibilità Proprietari estratti direttamente dentro Panoramica (senza scorrere!)
      const ownersQuickPreviewHtml = owners.length
        ? `
          <div class="gm-owners-quick">
            <div class="gm-owners-quick-head">
              <span>👥 Proprietari Estratti (${owners.length})</span>
              <button type="button" class="gm-act-btn" style="padding:3px 8px;font-size:10.5px;background:#0F2342;color:#D4A017;" data-switch-tab="pro">Dettagli &amp; FB →</button>
            </div>
            ${owners.slice(0, 4).map((ow) => {
              const dec = VP ? VP.decodeCodiceFiscale(ow.cf, ow.dob) : null;
              const fullN = `${ow.cognome || ''} ${ow.nome || ''}`.trim() || 'Intestatario';
              const ek = getEditKey(f, p, ow.sub, ow.cf, ow.cognome);
              const t1 = (edits[ek] && edits[ek].tel1) ? edits[ek].tel1 : (ow.tel1 || '');
              const metaBits = [];
              if (dec?.dob) metaBits.push(`🎂 ${dec.dob}${dec.age != null ? ' (' + dec.age + ' anni)' : ''}`);
              if (dec?.luogo) metaBits.push(`${dec.flag} ${dec.luogo}`);
              return `
                <div class="gm-owner-row-bold ${dec?.isEstero ? 'is-estero' : ''}">
                  <div style="min-width:0;flex:1;">
                    <div class="gm-owner-name-big">${esc(fullN)}</div>
                    ${metaBits.length ? `<div class="gm-owner-meta-big">${esc(metaBits.join(' · '))}</div>` : ''}
                  </div>
                  ${t1 ? `<a class="gm-act-btn gm-act-wa" style="padding:6px 9px;font-size:12px;font-weight:900;shrink:0;" href="tel:${esc(t1)}">📞</a>` : (ow.quota ? `<span class="gm-badge gm-badge-blue">${esc(ow.quota)}</span>` : '')}
                </div>
              `;
            }).join('')}
            ${owners.length > 4 ? `<div style="text-align:center;font-size:11px;font-weight:800;color:#0F2342;margin-top:6px;cursor:pointer;" data-switch-tab="pro">+ altri ${owners.length - 4} proprietari (tocca per vederli tutti)</div>` : ''}
          </div>
        `
        : `
          <div class="gm-owners-quick" style="border-color:#D4A017;background:#fef9e7;">
            <div class="gm-owners-quick-head">
              <span>👥 Nessun proprietario ancora estratto</span>
            </div>
            <div style="font-size:11.5px;color:#0F2342;font-weight:600;">Tocca <strong>🏛️ Visura AdE</strong> o <strong>✨ Chiedi a Muse</strong> qui sotto per estrarre subito tutti i sub e i nomi dei proprietari!</div>
          </div>
        `;

      const heroCadHtml = `
        <div class="gm-hero-cad">
          <div class="gm-hero-cad-top">
            <span class="gm-hero-cad-com">${esc(comName)} (${esc(codCom)})</span>
            ${pTypeBadge}
          </div>
          <div class="gm-hero-cad-num">FG. ${Number(f)} · PART. ${esc(p)}${props.s && props.s.length ? ` · SUB ${esc(props.s[0])}` : ''}</div>
          <div class="gm-hero-cad-sub">📐 ${normMq(props.mq)} metri quadri${props.s && props.s.length > 1 ? ` · ${props.s.length} subalterni` : ''}</div>
        </div>
      `;

      const overviewTabHtml = `
        ${extraBannerHtml}
        ${heroCadHtml}
        ${ownersQuickPreviewHtml}
        ${omiQuick && omiQuick.estMed ? `
          <div class="gm-card" style="background:#ecfdf5;border:1.5px solid #34d399;">
            <div style="font-size:10px;font-weight:900;text-transform:uppercase;color:#047857;">Stima OMI · ${esc(omiQuick.zoneName)}</div>
            <div style="font-size:16px;font-weight:900;color:#064e3b;margin-top:2px;">${omiQuick.estMin.toLocaleString('it-IT')} € – ${omiQuick.estMax.toLocaleString('it-IT')} €</div>
            <div style="font-size:10.5px;font-weight:700;color:#059669;">Media ${omiQuick.medUnit} €/metro quadro</div>
          </div>
        ` : ''}
        <div id="gmOverviewVincoliSummary" class="gm-v-summary" data-switch-tab="vin">
          <span class="gm-v-pulse is-yellow"></span>
          <span>⏳ Verifica vincoli storici, paesaggistici e marittimi...</span>
        </div>
        <div class="gm-quick4">
          <a class="gm-qbtn" href="${gdirQuick}" target="_blank" rel="noopener"><span>🧭</span>Vai lì</a>
          <button type="button" class="gm-qbtn is-navy" data-open-ade="1" data-f="${esc(f)}" data-p="${esc(p)}" data-sub="${esc(props.s && props.s.length ? props.s[0] : '')}" data-mq="${esc(props.mq || '')}" data-comune="${esc(comName)}" data-cod="${esc(codCom)}"><span>🏛️</span>Visura AdE</button>
          <button type="button" class="gm-qbtn is-gold" data-trigger-visura-pdf="${esc(f)}_${esc(p)}"><span>📄</span>PDF</button>
          <a class="gm-qbtn is-green" href="${waQuick}" target="_blank" rel="noopener"><span>💬</span>WhatsApp</a>
        </div>
        ${museBtnHtml}
        <div class="gm-card">
          <div class="gm-card-title">
            <span>🏛️ ${esc(comName)} (${esc(codCom)}) · Fg. ${Number(f)} · Part. ${esc(p)}</span>
            ${pTypeBadge}
          </div>
          <div style="font-size:12px;font-weight:800;color:#0F2342;">📐 ${normMq(props.mq)} metri quadri</div>
          ${props.s && props.s.length ? `<div style="font-size:11px;margin-top:2px;"><strong>Subalterni:</strong> ${esc(props.s.join(', '))}</div>` : '<div style="color:#64748b;font-size:11px;">Subalterno non presente nella cartografia base</div>'}
          ${atti.map((a) => `<div style="margin-top:5px;padding:5px 7px;background:#fef2f2;border-radius:7px;color:#991b1b;font-size:11px;">⚠️ ${esc(normMq(a))}</div>`).join('')}
          <div style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="gm-act-btn" data-load-foglio="${esc(f)}">🗺️ Foglio ${Number(f)}</button>
            <button type="button" class="gm-act-btn" style="background:#F4F6FA;border-color:#0F2342;color:#0F2342;" data-add-multi="${esc(f)}_${esc(p)}">${extTools?.multi?.isSelected(f, p) ? '✅ In Più Part.' : '➕ Più Part.'}</button>
            <button type="button" class="gm-act-btn" data-toggle-sum="${esc(f)}_${esc(p)}" data-mq="${esc(props.mq || 0)}">${isInSum ? '✅ Togli Somma' : '➕ Somma m²'}</button>
          </div>
          ${buildPinActionsHtml(lat, lon, `${comName} Fg.${Number(f)} Part.${p}`)}
        </div>
      `;

      let ownersTabHtml = museBtnHtml;
      if (owners.length) {
        ownersTabHtml += `<div style="font-weight:900;color:#0F2342;font-size:12px;">👥 Proprietari / Intestatari (${owners.length})</div>`;
        for (const ow of owners) {
          const ek = getEditKey(f, p, ow.sub, ow.cf, ow.cognome);
          const ed = edits[ek] || {};
          const tel1 = ed.tel1 ?? ow.tel1 ?? '';
          const tel2 = ed.tel2 ?? ow.tel2 ?? '';
          const note = ed.note ?? '';
          const fullName = `${ow.cognome || ''} ${ow.nome || ''}`.trim();
          const rubMatches = VP
            ? VP.searchPhonebookCascade(ow.cognome, ow.nome, getAllRubrica(), searchIdx.particelle)
            : findHomonyms(ow.cognome, ow.nome);
          const idHtml = VP ? VP.buildIdentityHighlightHtml(ow) : (ow.dob ? `<div><strong>Nato/a:</strong> ${esc(ow.dob)}</div>` : '');
          const searchCascadeHtml = VP
            ? VP.buildOwnerSearchCascadeHtml(ow, f, p, normMq(props.mq), rubMatches)
            : '';

          ownersTabHtml += `
            <div class="gm-card" style="border:1.5px solid #cbd5e1;border-left:5px solid #D4A017;">
              <div class="gm-card-title">
                <span style="font-size:16px;font-weight:900;color:#0F2342;">${esc(fullName || 'Intestatario')}</span>
                ${ow.quota ? `<span class="gm-badge" style="background:#0F2342;color:#D4A017;font-size:11px;">${esc(ow.quota)}</span>` : ''}
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#0F2342;background:#F4F6FA;padding:4px 8px;border-radius:7px;margin-bottom:5px;">
                🏛️ ${esc(comName)} · <strong>FG. ${Number(f)} · PART. ${esc(p)}</strong>${ow.sub ? ` · SUB ${esc(ow.sub)}` : ''}
              </div>
              ${idHtml}
              <div style="font-size:11px;color:#334155;line-height:1.45;">
                ${ow.cf ? `<div><strong>CF / P.IVA:</strong> <code>${esc(ow.cf)}</code></div>` : ''}
                ${ow.sub ? `<div><strong>Subalterno:</strong> ${esc(ow.sub)}</div>` : ''}
                ${ow.cat ? `<div><strong>Qualità/Cat.:</strong> ${esc(normMq(ow.cat))}</div>` : ''}
                ${ow.fonte ? `<div style="color:#64748b;font-size:10px;margin-top:2px;">Fonte: ${esc(normMq(ow.fonte))}</div>` : ''}
              </div>
              <div class="gm-edit-grid">
                <input class="inp-t1" type="tel" placeholder="Telefono 1" value="${esc(tel1)}">
                <input class="inp-t2" type="tel" placeholder="Telefono 2" value="${esc(tel2)}">
              </div>
              <input class="gm-edit-note" style="margin-top:5px;" type="text" placeholder="Note contatto / esito chiamata..." value="${esc(note)}">
              <div class="gm-actions">
                <button type="button" class="gm-act-btn" style="background:#0F2342;color:#D4A017;" data-save-edit="${esc(ek)}" data-f="${esc(f)}" data-p="${esc(p)}" data-sub="${esc(ow.sub)}" data-cognome="${esc(ow.cognome)}" data-nome="${esc(ow.nome)}" data-cf="${esc(ow.cf)}">💾 Salva Numero</button>
                ${tel1 ? `<a class="gm-act-btn gm-act-wa" href="tel:${esc(tel1)}">📞 Chiama</a><a class="gm-act-btn gm-act-wa" href="https://wa.me/39${esc(tel1.replace(/\D/g, '').replace(/^39/, ''))}" target="_blank" rel="noopener">💬 WA</a>` : ''}
              </div>
              ${searchCascadeHtml}
            </div>
          `;
        }
      } else {
        ownersTabHtml = `<div class="gm-card" style="background:#fef9e7;border-color:#D4A017;color:#0F2342;">Nessun proprietario ancora collegato. Nella tab <strong>Panoramica</strong> premi <strong>🏛️ Visura AdE</strong> per scaricare il PDF e poi <strong>📄 PDF</strong> per estrarlo automaticamente con ricerca in Rubrica → Facebook/Google!</div>`;
      }

      const nearbyHtml = nearby.length
        ? nearby.map(({ ad, dist }) => renderAdCard(ad, dist)).join('')
        : `<div class="gm-card" style="color:#64748b;font-size:11px;">Nessun annuncio rilevato nel raggio di 400 metri o sullo stesso Foglio.</div>`;

      const html = `
        <div class="gm-p-tabs">
          <button type="button" class="gm-p-tab active" data-p-tab="pan">Panoramica</button>
          <button type="button" class="gm-p-tab" data-p-tab="pro">Proprietari${owners.length ? ` (${owners.length})` : ''}</button>
          <button type="button" class="gm-p-tab" data-p-tab="crm">CRM</button>
          <button type="button" class="gm-p-tab" data-p-tab="vin">Vincoli</button>
        </div>
        <div class="gm-p-tabpanel active" data-p-panel="pan">${overviewTabHtml}</div>
        <div class="gm-p-tabpanel" data-p-panel="pro">${ownersTabHtml}</div>
        <div class="gm-p-tabpanel" data-p-panel="crm">${proBlockHtml}</div>
        <div class="gm-p-tabpanel" data-p-panel="vin">
          ${vincoliSlotHtml}
          <div style="font-weight:900;color:#0F2342;font-size:12px;">📢 Annunci in zona (${nearby.length})</div>
          ${nearbyHtml}
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;

      openPanel(`${comName} · Fg. ${Number(f)} · Part. ${p}`, html);
      const pb = $('#gmPanelBody');
      const switchTab = (name) => {
        pb.querySelectorAll('.gm-p-tab').forEach((t) => t.classList.toggle('active', t.dataset.pTab === name));
        pb.querySelectorAll('.gm-p-tabpanel').forEach((pn) => pn.classList.toggle('active', pn.dataset.pPanel === name));
      };
      pb.querySelectorAll('.gm-p-tab').forEach((t) => { t.onclick = () => switchTab(t.dataset.pTab); });
      pb.querySelectorAll('[data-switch-tab]').forEach((el) => { el.onclick = () => switchTab(el.dataset.switchTab); });

      bindDynamicPanelEvents();
      if (proSuite) proSuite.bindParcelProEvents({ ...props, ow: owners }, owners, pType);
      if (vincoliLive) vincoliLive.inspectPoint(lat, lon, 'gmLiveVincoliSlot');
    }

    function renderAdCard(ad, dist = null) {
      const catBadge = ad.cat === 'privato' ? '<span class="gm-badge gm-badge-green">PRIVATO</span>'
        : ad.cat === 'immobiliare_giancani' ? '<span class="gm-badge gm-badge-blue">IMMOBILIARE GIANCANI</span>'
        : `<span class="gm-badge gm-badge-amber">${esc(ad.agenzia || ad.cat || 'AGENZIA')}</span>`;
      const omiEval = window.FavaraProSuite ? window.FavaraProSuite.evaluateListingPrice(ad) : null;
      const omiBadge = (omiEval && omiEval.perMq)
        ? `<span class="gm-badge" style="background:${omiEval.bg};color:${omiEval.color};border:1px solid ${omiEval.border};">${omiEval.icon} ${esc(omiEval.label)} (${omiEval.perMq} €/metro quadro)</span>`
        : '';
      const daysTxt = (omiEval && omiEval.days != null) ? ` · online da ${omiEval.days} gg` : '';
      return `
        <div class="gm-card" style="${omiEval && omiEval.border ? `border-left:4px solid ${omiEval.border};` : ''}">
          <div class="gm-card-title">
            <span style="font-size:11.5px;">${esc(ad.titolo)}</span>
            ${catBadge}
          </div>
          <div style="font-size:11px;line-height:1.45;">
            <div><strong>Zona/Via OSM:</strong> ${esc(ad.via_zona)} ${dist != null ? `(a ${dist} metri)` : ''}</div>
            <div><strong>Prezzo:</strong> ${esc(ad.prezzo || 'Su richiesta')} ${omiBadge} ${ad.ha_ribasso ? `<span class="gm-badge gm-badge-red">Ribasso da ${esc(ad.prezzo_iniziale)}</span>` : ''}</div>
            ${ad.superficie ? `<div><strong>Superficie:</strong> ${esc(normMq(ad.superficie))}</div>` : ''}
            <div><strong>Fonte:</strong> ${esc(ad.fonte)} ${ad.timestamp ? `· ${esc(ad.timestamp.slice(0, 10))}` : ''}${daysTxt}</div>
            ${ad.nome_contatto ? `<div><strong>Contatto / Con chi:</strong> ${esc(ad.nome_contatto)}</div>` : ''}
            ${ad.telefono ? `<div><strong>Telefono:</strong> ${esc(ad.telefono)}</div>` : ''}
            ${ad.descrizione ? `<div style="color:#475569;font-size:10.5px;margin-top:3px;">${esc(normMq(ad.descrizione))}</div>` : ''}
          </div>
          <div class="gm-actions">
            ${ad.url ? `<a class="gm-act-btn" href="${esc(ad.url)}" target="_blank" rel="noopener">🔗 Apri Annuncio</a>` : ''}
            ${ad.telefono ? `<a class="gm-act-btn gm-act-wa" href="tel:${esc(ad.telefono)}">📞 Chiama</a>` : ''}
            <a class="gm-act-btn gm-act-gmaps" href="https://www.google.com/maps?q=${ad.lat},${ad.lon}" target="_blank" rel="noopener">📍 Mappa</a>
          </div>
        </div>
      `;
    }

    async function fetchFoglioGeo(fgCode) {
      const fg = String(fgCode).padStart(4, '0');
      if (!tileCache[fg]) {
        const res = await fetch(`${dataBase}/favara_fogli_tiles/foglio_${fg}.geojson`);
        if (!res.ok) return null;
        tileCache[fg] = await res.json();
      }
      return tileCache[fg];
    }

    async function findExactParcelAtLatLon(lat, lon) {
      if (!fogliData) return null;
      // 1. Cerca i fogli il cui poligono/hull contiene il punto o i 2 fogli più vicini
      const candidates = [];
      for (const feat of (fogliData.features || [])) {
        const fg = feat.properties.f;
        if (pointInGeometry(lat, lon, feat.geometry)) {
          candidates.unshift(fg);
        } else {
          const d = haversineMeters(lat, lon, feat.properties.lat, feat.properties.lon);
          if (d < 2200) candidates.push(fg);
        }
      }
      const toCheck = [...new Set(candidates)].slice(0, 3);
      for (const fg of toCheck) {
        const geo = await fetchFoglioGeo(fg);
        if (!geo) continue;
        for (const feat of (geo.features || [])) {
          if (pointInGeometry(lat, lon, feat.geometry)) {
            return { fg, feat };
          }
        }
      }
      return null;
    }

    async function reverseGeocodeOSM(lat, lon) {
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`, {
          headers: { 'Accept-Language': 'it' },
        });
        if (!r.ok) return '';
        const d = await r.json();
        const a = d.address || {};
        const road = a.road || a.pedestrian || a.suburb || a.neighbourhood || a.hamlet || '';
        const num = a.house_number ? ` ${a.house_number}` : '';
        return road ? `${road}${num}, Favara` : (d.display_name || '').split(',').slice(0, 2).join(',');
      } catch {
        return '';
      }
    }

    function placeDraggablePupino(lat, lon) {
      if (pinMarker) map.removeLayer(pinMarker);
      pinMarker = L.marker([lat, lon], {
        draggable: true,
        icon: L.divIcon({
          className: '',
          html: `<div class="gm-pupino-marker" title="Trascina il Pupino su qualsiasi immobile o particella">${PUPINO_SVG}</div>`,
          iconSize: [40, 46],
          iconAnchor: [20, 42],
        }),
      }).addTo(map);
      pinMarker.on('dragend', () => {
        const pos = pinMarker.getLatLng();
        showPinPanel(pos.lat, pos.lng);
      });
    }

    async function showPinPanel(lat, lon, customHeader = '') {
      placeDraggablePupino(lat, lon);
      openPanel('🧍‍♂️ Pupino — Analisi Immobile & Indicazioni...', '<div class="gm-card">⏳ Identificazione particella catastale esatta e indirizzo stradale in corso...</div>');

      const [hit, streetAddr] = await Promise.all([
        findExactParcelAtLatLon(lat, lon),
        reverseGeocodeOSM(lat, lon),
      ]);

      if (hit && hit.feat) {
        await loadFoglioTile(hit.fg, false, false);
        const pr = hit.feat.properties;
        const banner = `
          <div class="gm-card" style="background:linear-gradient(135deg,#fffbeb,#fef3c7);border:1.5px solid #f59e0b;">
            <div class="gm-card-title">
              <span style="color:#92400e;">🧍‍♂️ ${esc(customHeader || 'Pupino posizionato sulla Particella!')}</span>
              <span class="gm-badge gm-badge-amber"> trascinabile</span>
            </div>
            ${streetAddr ? `<div style="font-size:11.5px;color:#0f172a;margin-bottom:3px;">🛣️ <strong>Indirizzo:</strong> ${esc(streetAddr)}</div>` : ''}
            <div style="font-size:11px;color:#78350f;">🎯 Particella rilevata sotto il Pupino: <strong>Favara · Foglio ${Number(pr.f)} · Particella ${esc(pr.p)}</strong> (${normMq(pr.mq)} metri quadri). Trascina il Pupino su un'altra casa!</div>
          </div>
        `;
        showParcelPanel(pr, hit.feat.geometry, banner);
        return;
      }

      // Fallback LIVE su TUTTA la Provincia di Agrigento (incl. San Leone, Vill. Mosè, Giardina Gallotti, Aragona, Comitini, Grotte, Porto Empedocle, Lampedusa e Linosa, Siculiana, Realmonte, Licata, Palma!)
      if (liveCatasto) {
        const sitrHit = await liveCatasto.identifyParcelLive(lat, lon).catch(() => null);
        if (sitrHit && sitrHit.props) {
          const pr = sitrHit.props;
          // Se è Favara e esiste nell'archivio proprietari, arricchisci automaticamente!
          if (pr.cod_com === 'D514') {
            const locOwner = (searchIdx.particelle || []).find((x) => Number(x.f) === Number(pr.f) && String(x.p) === String(pr.p));
            if (locOwner) {
              pr.ow = locOwner.ow || [];
              pr.o = pr.ow.length;
              pr.s = locOwner.s || [];
              pr.at = locOwner.at || [];
            }
          }
          const banner = `
            <div class="gm-card" style="background:linear-gradient(135deg,#eff6ff,#dbeafe);border:1.5px solid #2563eb;">
              <div class="gm-card-title">
                <span style="color:#1e3a8a;">🧍‍♂️ ${esc(customHeader || 'Particella Live Rilevata!')}</span>
                <span class="gm-badge gm-badge-blue">${esc(pr.comune)}</span>
              </div>
              ${streetAddr ? `<div style="font-size:11.5px;color:#0f172a;margin-bottom:3px;">🛣️ <strong>Indirizzo:</strong> ${esc(streetAddr)}</div>` : ''}
              <div style="font-size:11px;color:#1e3a8a;">🎯 <strong>${esc(pr.comune)} (${esc(pr.cod_com)}) · Foglio ${esc(pr.f_disp)} · Particella ${esc(pr.p)}</strong> (${normMq(pr.mq)} metri quadri) — caricato LIVE da SITR Sicilia!</div>
            </div>
          `;
          showParcelPanel(pr, sitrHit.geom, banner);
          return;
        }
      }

      let nearestFg = '';
      let minD = Infinity;
      for (const fm of (searchIdx.fogli || [])) {
        const d = haversineMeters(lat, lon, fm.lat, fm.lon);
        if (d < minD) { minD = d; nearestFg = fm.f; }
      }
      if (fogliData) {
        for (const feat of (fogliData.features || [])) {
          if (pointInGeometry(lat, lon, feat.geometry)) { nearestFg = feat.properties.f; break; }
        }
      }
      let adjParcels = [];
      if (nearestFg) {
        const nearGeo = await loadFoglioTile(nearestFg, false, true);
        if (nearGeo && nearGeo.features) {
          adjParcels = nearGeo.features
            .map((ft) => {
              const pr = ft.properties;
              let bestD = (pr.lat != null) ? haversineMeters(lat, lon, pr.lat, pr.lon) : 99999;
              const ring = ft.geometry?.type === 'Polygon' ? ft.geometry.coordinates?.[0]
                : (ft.geometry?.type === 'MultiPolygon' ? ft.geometry.coordinates?.[0]?.[0] : null);
              if (ring) {
                for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 24))) {
                  const vd = haversineMeters(lat, lon, ring[i][1], ring[i][0]);
                  if (vd < bestD) bestD = vd;
                }
              }
              return { pr, dist: Math.round(bestD) };
            })
            .filter((x) => x.dist <= 85)
            .sort((a, b2) => a.dist - b2.dist)
            .slice(0, 6);
        }
      }
      const nearAds = findNearbyListings(lat, lon, nearestFg, 450);
      const adjHtml = adjParcels.length ? `
        <div class="gm-card" style="background:#f0fdf4;border-color:#10b981;">
          <div class="gm-card-title">
            <span style="color:#065f46;">🏠 Particelle adiacenti sulla Via (Foglio ${Number(nearestFg)})</span>
            <span class="gm-badge gm-badge-green">${adjParcels.length} vicine</span>
          </div>
          <div style="font-size:11px;color:#065f46;margin-bottom:6px;">Il punto cade sulla sede stradale: ecco gli immobili/particelle subito a lato (clicca un numero o trascina il Pupino giallo sopra l'edificio esatto!):</div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${adjParcels.map(({ pr, dist }) => {
              const ownTxt = (pr.ow && pr.ow.length) ? ` — <strong>${esc(pr.ow[0].cognome)} ${esc(pr.ow[0].nome)}</strong>` : '';
              return `<button type="button" class="gm-act-btn" style="justify-content:space-between;text-align:left;padding:6px 9px;${pr.o > 0 ? 'background:#dcfce7;border-color:#059669;' : ''}" data-goto-fp="${esc(pr.f)}_${esc(pr.p)}"><span>📜 Fg. ${Number(pr.f)} · <strong>Part. ${esc(pr.p)}</strong> (${normMq(pr.mq)} metri quadri)${ownTxt}</span><span class="gm-badge gm-badge-amber">${dist} m</span></button>`;
            }).join('')}
          </div>
        </div>
      ` : '';
      const html = `
        <div class="gm-card" style="background:#fffbeb;border-color:#f59e0b;">
          <div class="gm-card-title"><span>🧍‍♂️ ${esc(customHeader || 'Pupino Posizionato')}</span><span class="gm-badge gm-badge-amber">GPS</span></div>
          ${streetAddr ? `<div><strong>🛣️ Indirizzo rilevato:</strong> ${esc(streetAddr)}</div>` : ''}
          <div><strong>Coordinate:</strong> <code>${lat.toFixed(6)}, ${lon.toFixed(6)}</code></div>
          <div><strong>Foglio Catastale caricato:</strong> Foglio ${Number(nearestFg || 0)} (numeri particelle visibili su mappa)</div>
          ${buildPinActionsHtml(lat, lon, streetAddr || `Posizione Favara (Fg. ${nearestFg})`)}
          <div style="margin-top:6px;"><button type="button" class="gm-act-btn" data-pick-foglio-explorer="${esc(nearestFg)}">📜 Elenco completo Foglio ${Number(nearestFg || 0)}</button></div>
        </div>
        ${adjHtml}
        <div style="font-weight:900;color:#92400e;font-size:12px;">📢 Annunci Cacciatori vicini (${nearAds.length})</div>
        ${nearAds.map((x) => renderAdCard(x.ad, x.dist)).join('') || '<div class="gm-card">Nessun annuncio entro 450 metri.</div>'}
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;
      openPanel('🧍‍♂️ Pupino & Indicazioni — Favara', html);
      bindDynamicPanelEvents();
    }

    function showZoneSelection(bounds) {
      const selParcels = (searchIdx.particelle || []).filter((pt) => pt.lat != null && bounds.contains([pt.lat, pt.lon]));
      const selAds = cacciatoriList.filter((ad) => bounds.contains([ad.lat, ad.lon]));
      const c = bounds.getCenter();
      let html = `
        <div class="gm-card">
          <div class="gm-card-title"><span>▭ Zona Selezionata</span><span class="gm-badge gm-badge-amber">${selParcels.length} particelle · ${selAds.length} annunci</span></div>
          ${buildPinActionsHtml(c.lat, c.lng, `Zona Selezionata Favara (${selParcels.length} particelle)`)}
        </div>
      `;
      if (selParcels.length) {
        html += `<div style="font-weight:900;color:#1b365d;">🏠 Immobili con Proprietari (${selParcels.length})</div>`;
        for (const pt of selParcels.slice(0, 60)) {
          const names = (pt.ow || []).map((o) => `${o.cognome} ${o.nome}`.trim()).slice(0, 3).join(', ');
          html += `
            <div class="gm-card" style="cursor:pointer;" data-open-parcel="${esc(pt.f)}_${esc(pt.p)}">
              <div class="gm-card-title">
                <span>Fg. ${esc(pt.f)} · Part. ${esc(pt.p)}</span>
                <span class="gm-badge gm-badge-green">${esc(pt.mq)} metri quadri</span>
              </div>
              <div style="font-size:11px;color:#334155;">${esc(names || 'Atto pubblico')}</div>
            </div>
          `;
        }
      }
      if (selAds.length) {
        html += `<div style="font-weight:900;color:#92400e;">📢 Annunci in Vendita nella Zona (${selAds.length})</div>`;
        for (const ad of selAds.slice(0, 40)) html += renderAdCard(ad);
      }
      html += `<div class="gm-brand-footer">— Immobiliare Giancani</div>`;
      openPanel(`Zona (${selParcels.length} Immobili · ${selAds.length} Annunci)`, html);
      bindDynamicPanelEvents();
    }

    function renderParcelNumbersInView() {
      parcelNumbersGroup.clearLayers();
      if (!showParcelNumbers) return;
      const z = map.getZoom();
      if (z < 16) return;
      const bounds = map.getBounds();
      const center = bounds.getCenter();
      const candidates = [];

      for (const fg of loadedFogliLayers.keys()) {
        const geo = tileCache[fg];
        if (!geo) continue;
        for (const feat of (geo.features || [])) {
          const pr = feat.properties;
          if (pr.lat == null || pr.lon == null) continue;
          if (!bounds.contains([pr.lat, pr.lon])) continue;
          const dist = Math.abs(pr.lat - center.lat) + Math.abs(pr.lon - center.lng);
          candidates.push({ feat, pr, dist });
        }
      }
      candidates.sort((a, b) => a.dist - b.dist);
      const maxLabels = z >= 18 ? 360 : (z === 17 ? 220 : 120);
      for (const { feat, pr } of candidates.slice(0, maxLabels)) {
        const isSel = selectedParcelKey === `${pr.f}_${pr.p}`;
        const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : 'terreno';
        const cls = `gm-parcel-num ${pr.o > 0 ? 'has-owner' : (pType === 'fabbricato' ? 'is-fabbricato' : '')} ${isSel ? 'is-selected' : ''}`;
        const mk = L.marker([pr.lat, pr.lon], {
          icon: L.divIcon({
            className: '',
            html: `<span class="${cls}" title="Foglio ${esc(pr.f)} · Particella ${esc(pr.p)}">${esc(pr.p)}</span>`,
            iconSize: [0, 0],
          }),
        }).addTo(parcelNumbersGroup);
        mk.on('click', (ev) => {
          if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
          if (mode === 'multi' && extTools?.multi) { L.DomEvent.stopPropagation(ev); extTools.multi.toggleParcel(pr, feat.geometry); return; }
          if (mode === 'measure') { L.DomEvent.stopPropagation(ev); measurePoints.push(ev.latlng); redrawMeasureShape(); return; }
          L.DomEvent.stopPropagation(ev);
          placeDraggablePupino(pr.lat, pr.lon);
          showParcelPanel(pr, feat.geometry);
        });
      }
    }

    async function loadFoglioTile(fgCode, fit = false, keepOthers = false) {
      const fg = String(fgCode).padStart(4, '0');
      if (!keepOthers) {
        for (const [k, lyr] of loadedFogliLayers.entries()) {
          if (k !== fg) {
            extraParcelGroup.removeLayer(lyr);
            loadedFogliLayers.delete(k);
          }
        }
      }
      activeFoglioCode = fg;
      const geo = await fetchFoglioGeo(fg);
      if (!geo) return null;

      if (!loadedFogliLayers.has(fg)) {
        const lyrFoglio = L.geoJSON(geo, {
          style: (feat) => {
            const pr = feat.properties;
            const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : (pr.a ? 'pubblico' : 'terreno');
            const crmCol = proSuite ? proSuite.getCrmColor(pr.f, pr.p) : '';
            if (crmCol) return { color: crmCol, weight: 2.6, fillColor: crmCol, fillOpacity: 0.48 };
            if (parcelTypeFilter !== 'ALL' && pType !== parcelTypeFilter) return { color: 'transparent', weight: 0, fillOpacity: 0 };
            if (pType === 'pubblico') return { color: '#991b1b', weight: 2.0, fillColor: '#dc2626', fillOpacity: 0.42 };
            if (pType === 'fabbricato') return pr.o > 0
              ? { color: '#1e3a8a', weight: 1.9, fillColor: '#2563eb', fillOpacity: 0.36 }
              : { color: '#1d4ed8', weight: 1.3, fillColor: '#93c5fd', fillOpacity: 0.24 };
            if (pr.o > 0) return { color: '#065f46', weight: 1.8, fillColor: '#10b981', fillOpacity: 0.34 };
            return { color: '#b45309', weight: 1.25, fillColor: '#fef3c7', fillOpacity: 0.22 };
          },
          onEachFeature: (feat, lyr) => {
            const pr = feat.properties;
            const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : 'terreno';
            const lblTipo = pType === 'pubblico' ? '🏛️' : (pType === 'fabbricato' ? '🏢' : '🌿');
            lyr.bindTooltip(`${lblTipo} Fg.${Number(pr.f)} · Part. ${pr.p} (${pr.mq} metri quadri)`, { sticky: true });
            lyr.on('click', (ev) => {
              if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
              if (mode === 'multi' && extTools?.multi) { L.DomEvent.stopPropagation(ev); extTools.multi.toggleParcel(pr, feat.geometry); return; }
              if (mode === 'measure') { L.DomEvent.stopPropagation(ev); measurePoints.push(ev.latlng); redrawMeasureShape(); return; }
              if (mode !== 'normal') return;
              L.DomEvent.stopPropagation(ev);
              if (pr.lat != null) placeDraggablePupino(pr.lat, pr.lon);
              showParcelPanel(pr, feat.geometry);
            });
          },
        }).addTo(extraParcelGroup);
        loadedFogliLayers.set(fg, lyrFoglio);
      }
      const targetLayer = loadedFogliLayers.get(fg);
      if (fit && targetLayer && targetLayer.getBounds().isValid()) {
        map.fitBounds(targetLayer.getBounds(), { padding: [20, 20], maxZoom: 17 });
      }
      renderParcelNumbersInView();
      return geo;
    }

    async function autoLoadVisibleFogli() {
      if (!catastoAutoLoad || !fogliData) return;
      if (map.getZoom() < 15) {
        renderParcelNumbersInView();
        return;
      }
      const b = map.getBounds();
      const center = b.getCenter();
      const visible = [];
      for (const feat of (fogliData.features || [])) {
        const p = feat.properties;
        const fgBounds = L.geoJSON(feat).getBounds();
        if (b.intersects(fgBounds)) {
          const d = haversineMeters(center.lat, center.lng, p.lat, p.lon);
          visible.push({ fg: p.f, d });
        }
      }
      visible.sort((a, b2) => a.d - b2.d);
      const topFogli = visible.slice(0, 3).map((x) => x.fg);
      // Rimuovi fogli lontani per tenere la memoria leggerissima
      for (const [k, lyr] of loadedFogliLayers.entries()) {
        if (!topFogli.includes(k) && k !== activeFoglioCode) {
          extraParcelGroup.removeLayer(lyr);
          loadedFogliLayers.delete(k);
        }
      }
      for (const fg of topFogli) {
        if (!loadedFogliLayers.has(fg)) {
          await loadFoglioTile(fg, false, true);
        }
      }
      renderParcelNumbersInView();
    }

    async function locateAndOpenParcel(fgRaw, partRaw, subRaw = '', dropPupino = true) {
      const fg = String(Number(fgRaw)).padStart(4, '0');
      const pt = String(partRaw || '').trim();
      const geo = await loadFoglioTile(fg, !pt, true);
      if (!geo) {
        openPanel('⚠️ Foglio non trovato', `<div class="gm-card">Il Foglio <strong>${esc(fg)}</strong> non esiste nel Comune di Favara (i fogli vanno da 1 a 80).</div>`);
        return;
      }
      if (!pt) {
        showFogliExplorerPanel(fg);
        return;
      }
      const feat = (geo.features || []).find((x) => String(x.properties.p).toLowerCase() === pt.toLowerCase());
      if (!feat) {
        openPanel('⚠️ Particella non trovata', `<div class="gm-card">Nel <strong>Foglio ${esc(fg)}</strong> non risulta la particella <strong>${esc(pt)}</strong>.<br><button type="button" class="gm-act-btn" style="margin-top:6px;" data-pick-foglio-explorer="${esc(fg)}">📜 Vedi tutte le particelle del Foglio ${esc(fg)}</button></div>`);
        bindDynamicPanelEvents();
        return;
      }
      const pr = feat.properties;
      const lat = pr.lat ?? FAVARA_CENTER[0];
      const lon = pr.lon ?? FAVARA_CENTER[1];
      map.setView([lat, lon], 18);
      if (dropPupino) placeDraggablePupino(lat, lon);
      const subNote = subRaw ? `<div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;font-size:11px;">🏢 Ricerca effettuata per <strong>Foglio ${esc(fg)} · Particella ${esc(pt)} · Sub ${esc(subRaw)}</strong> — Pupino posizionato sull'immobile!</div>` : '';
      showParcelPanel(pr, feat.geometry, subNote);
    }

    async function locateWithPupinoByStreetOrQuery(rawQuery, fgIn = '', ptIn = '', subIn = '', codComIn = 'D514') {
      $('#gmPupinoPopover').classList.remove('open');
      $('#gmSearchResults').style.display = 'none';

      if (fgIn) {
        if (codComIn && codComIn !== 'D514' && liveCatasto) {
          const comName = liveCatasto.getComuneName(codComIn);
          openPanel(`🔍 Ricerca ${comName} (${codComIn})...`, `<div class="gm-card">⏳ Interrogazione catastale LIVE su <strong>${esc(comName)} · Foglio ${esc(fgIn)}${ptIn ? ' · Particella ' + esc(ptIn) : ''}</strong>...</div>`);
          const res = await liveCatasto.queryParcelExact(codComIn, fgIn, ptIn).catch(() => null);
          if (!res) {
            openPanel('⚠️ Non trovato', `<div class="gm-card">Non risulta il Foglio <strong>${esc(fgIn)}</strong>${ptIn ? ` / Particella <strong>${esc(ptIn)}</strong>` : ''} in <strong>${esc(comName)} (${esc(codComIn)})</strong>.</div>`);
            return;
          }
          const pr = res.props;
          const lat = pr.lat ?? 37.3111;
          const lon = pr.lon ?? 13.5765;
          map.setView([lat, lon], res.type === 'foglio' ? 16 : 18);
          placeDraggablePupino(lat, lon);
          const subNote = subIn ? `<div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;font-size:11px;">🏢 Ricerca per <strong>${esc(comName)} · Fg. ${esc(pr.f_disp)} · Part. ${esc(pr.p)} · Sub ${esc(subIn)}</strong></div>` : '';
          showParcelPanel(pr, res.feat.geometry, subNote);
          return;
        }
        await locateAndOpenParcel(fgIn, ptIn, subIn, true);
        return;
      }
      const parsedCad = parseSmartCadastralQuery(rawQuery);
      if (parsedCad) {
        await locateAndOpenParcel(parsedCad.foglio, parsedCad.particella, parsedCad.sub, true);
        return;
      }

      const q = String(rawQuery || '').trim();
      if (!q) {
        $('#gmPupinoPopover').classList.toggle('open');
        return;
      }

      // Prima controlla se corrisponde a un Cognome/CF nell'indice proprietari
      const qNorm = normKey(q);
      const ownerHit = (searchIdx.particelle || []).find((pt) =>
        (pt.ow || []).some((o) => normKey(`${o.cognome} ${o.nome} ${o.cf} ${o.tel1}`).includes(qNorm))
      );
      if (ownerHit && !/^(?:via|viale|piazza|corso|contrada|c da|largo|vicolo)\b/i.test(q)) {
        await locateAndOpenParcel(ownerHit.f, ownerHit.p, '', true);
        return;
      }

      // Ricerca Via / Civico a Favara tramite OpenStreetMap Nominatim
      openPanel('🧍‍♂️ Ricerca Via col Pupino...', `<div class="gm-card">⏳ Cerco <strong>${esc(q)}</strong> a Favara su OpenStreetMap...</div>`);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=it&q=${encodeURIComponent(q + ', Favara, Agrigento, Italia')}`;
        const r = await fetch(url, { headers: { 'Accept-Language': 'it' } });
        const arr = r.ok ? await r.json() : [];
        if (arr && arr.length) {
          const lat = parseFloat(arr[0].lat);
          const lon = parseFloat(arr[0].lon);
          map.setView([lat, lon], 18);
          await showPinPanel(lat, lon, `Trovato: ${q}`);
          return;
        }
      } catch {}

      // Fallback su annunci Cacciatori
      const adHit = cacciatoriList.find((ad) => normKey(`${ad.via_zona} ${ad.titolo}`).includes(qNorm));
      if (adHit) {
        map.setView([adHit.lat, adHit.lon], 18);
        await showPinPanel(adHit.lat, adHit.lon, `Zona annuncio: ${adHit.via_zona}`);
        return;
      }

      openPanel('⚠️ Indirizzo non trovato', `<div class="gm-card">Non ho trovato <strong>${esc(q)}</strong> su OpenStreetMap a Favara. Prova a scrivere solo il nome della via (es. <em>Viale Aldo Moro</em> o <em>Via Empedocle</em>) oppure inserisci <strong>Foglio e Particella</strong>.</div>`);
    }

    async function showFogliExplorerPanel(selectedFg = '') {
      const fogli = searchIdx.fogli || [];
      let parcelsHtml = '';
      if (selectedFg) {
        const geo = await loadFoglioTile(selectedFg, true, true);
        const feats = (geo && geo.features) ? geo.features : [];
        const sortedFeats = [...feats].sort((a, b) => (parseInt(a.properties.p, 10) || 99999) - (parseInt(b.properties.p, 10) || 99999));
        parcelsHtml = `
          <div class="gm-card" style="background:#fffbeb;border-color:#f59e0b;">
            <div class="gm-card-title">
              <span>📜 Foglio ${esc(selectedFg)} — Seleziona Particella</span>
              <span class="gm-badge gm-badge-amber">${feats.length} particelle</span>
            </div>
            <input id="gmExplorerPartInp" type="search" placeholder="Filtra numero particella (es. 318)..." style="width:100%;padding:6px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;margin-bottom:7px;box-sizing:border-box;">
            <div style="display:flex;flex-wrap:wrap;gap:4px;max-height:220px;overflow-y:auto;">
              ${sortedFeats.map((ft) => {
                const pr = ft.properties;
                const bg = pr.o > 0 ? 'background:#d1fae5;border-color:#059669;color:#065f46;' : 'background:#fff;border-color:#cbd5e1;color:#1e293b;';
                return `<button type="button" class="gm-act-btn" style="padding:3px 7px;font-size:11px;${bg}" data-part-chip="${esc(pr.p)}" data-goto-fp="${esc(pr.f)}_${esc(pr.p)}">${esc(pr.p)}${pr.o > 0 ? ' 👤' : ''}</button>`;
              }).join('')}
            </div>
            <div style="font-size:10px;color:#78350f;margin-top:6px;">💡 Le particelle con <strong>👤 verde</strong> hanno già i proprietari collegati. Sulla mappa ora vedi anche tutti i <strong>numeri particella</strong>!</div>
          </div>
        `;
      }

      const html = `
        <div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;">
          <div class="gm-card-title">
            <span>🗺️ Mappa Catastale Fogli &amp; Numeri Particelle</span>
            <span class="gm-badge gm-badge-blue">80 Fogli</span>
          </div>
          <div style="font-size:11px;color:#1e3a8a;">Scegli un <strong>Foglio (1–80)</strong> per caricare tutte le sue particelle coi <strong>numeri stile mappa catastale</strong>, oppure zooma in qualsiasi punto di Favara: i fogli e i numeri particella compaiono in automatico!</div>
        </div>
        ${parcelsHtml}
        <div style="font-weight:900;color:#1b365d;font-size:12px;">📜 Scegli Foglio di Mappa (1 – 80):</div>
        <div class="gm-fogli-grid">
          ${fogli.map((fm) => `
            <button type="button" class="gm-foglio-tile-btn ${fm.f === selectedFg ? 'active' : ''}" data-pick-foglio-explorer="${esc(fm.f)}">
              Fg. ${Number(fm.f)}
              <small>${fm.n} part.${fm.ow ? ` · ${fm.ow}👤` : ''}</small>
            </button>
          `).join('')}
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;
      openPanel(selectedFg ? `📜 Catasto — Foglio ${Number(selectedFg)}` : '📜 Fogli & Particelle Catastali', html);
      bindDynamicPanelEvents();
    }

    function showGuidaPanel() {
      openPanel('❓ Come si usa Giancani Maps — Favara', `
        <div class="gm-card" style="background:#fffbeb;border-color:#f59e0b;">
          <div class="gm-card-title"><span>1️⃣ Il Pupino nella Barra Cerca (in alto a destra)</span></div>
          <div style="font-size:11.5px;line-height:1.5;">
            • Scrivi nella barra cerca una <strong>Via</strong> (es. <em>Viale Aldo Moro 15</em>) oppure <strong>Foglio e Particella</strong> (es. <em>11 318</em> o <em>Fg 8 Part 338</em>) e clicca il <strong>Pupino giallo 🧍‍♂️ a destra dentro la barra</strong>.<br>
            • Se clicchi il Pupino con la barra vuota, si apre la finestrella guidata con le caselle separate <strong>Via | Foglio | Particella | Sub</strong>!
          </div>
        </div>
        <div class="gm-card">
          <div class="gm-card-title"><span>2️⃣ Vedi Fogli e Numeri Particelle Stile Mappa</span></div>
          <div style="font-size:11.5px;line-height:1.5;">
            • Clicca <strong>📜 Fogli &amp; Particelle</strong> per scegliere uno degli 80 fogli e cliccare il numero della particella.<br>
            • Quando fai zoom avanti sulla mappa, i <strong>bordi catastali e i numeri delle particelle</strong> compaiono da soli!
          </div>
        </div>
        <div class="gm-card">
          <div class="gm-card-title"><span>3️⃣ Posa o Trascina il Pupino &amp; Indicazioni</span></div>
          <div style="font-size:11.5px;line-height:1.5;">
            • Clicca <strong>🧍‍♂️ Posa Pupino</strong> e tocca una casa o un terreno (oppure trascina il Pupino): ti dice subito <strong>che Foglio e Particella è</strong>, chi è il proprietario, e col tasto <strong>🧭 Indicazioni (Vai lì)</strong> avvia il navigatore o lo invia al cellulare!
          </div>
        </div>
        <div class="gm-card">
          <div class="gm-card-title"><span>4️⃣ Misura Metri Quadri, Privati &amp; Agenzie</span></div>
          <div style="font-size:11.5px;line-height:1.5;">
            • <strong>📐 Misura metri quadri</strong>: tocca 3 o più punti sulla mappa per misurare qualsiasi area, oppure apri più particelle e premi <strong>➕ Aggiungi a Somma metri quadri</strong>.<br>
            • <strong>👤 Apri Privati</strong> e <strong>🏢 Agenzie</strong>: filtra gli annunci in vendita con i rispettivi loghi, prezzi e tipologie.
          </div>
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `);
    }

    function renderOwnersLayer() {
      ownersLayer.clearLayers();
      if (!visibleLayers.owners || !ownersGeo) return;
      L.geoJSON(ownersGeo, {
        filter: (feat) => {
          const pr = feat.properties;
          if (activeFilters.tel && !pr.t) return false;
          if (activeFilters.pub && !pr.a) return false;
          if (activeFilters.sub && !(pr.s && pr.s.length)) return false;
          const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : 'terreno';
          if (parcelTypeFilter !== 'ALL' && pType !== parcelTypeFilter) return false;
          if (activeFilters.gt3 || activeFilters.estero || activeFilters.over75) {
            const op = window.FavaraProSuite ? window.FavaraProSuite.parcelOpportunities(pr) : {};
            if (activeFilters.gt3 && !op.gt3) return false;
            if (activeFilters.estero && !op.hasEstero) return false;
            if (activeFilters.over75 && !op.hasOver75) return false;
          }
          return true;
        },
        style: (feat) => {
          const pr = feat.properties;
          const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : (pr.a ? 'pubblico' : 'terreno');
          const isOpp = activeFilters.gt3 || activeFilters.estero || activeFilters.over75;
          const crmCol = proSuite ? proSuite.getCrmColor(pr.f, pr.p) : '';
          if (crmCol) return { color: crmCol, weight: 2.6, fillColor: crmCol, fillOpacity: 0.48 };
          if (isOpp) return { color: '#be185d', weight: 2.4, fillColor: '#f472b6', fillOpacity: 0.45 };
          if (pType === 'pubblico') return { color: '#991b1b', weight: 2, fillColor: '#dc2626', fillOpacity: 0.48 };
          if (pType === 'fabbricato') return { color: '#1e3a8a', weight: 1.9, fillColor: '#2563eb', fillOpacity: 0.38 };
          return { color: '#065f46', weight: 1.6, fillColor: '#10b981', fillOpacity: 0.38 };
        },
        onEachFeature: (feat, lyr) => {
          const pr = feat.properties;
          const pType = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : 'terreno';
          const lblTipo = pType === 'pubblico' ? '🏛️' : (pType === 'fabbricato' ? '🏢' : '🌿');
          const first = (pr.ow && pr.ow[0]) ? `${pr.ow[0].cognome} ${pr.ow[0].nome}`.trim() : 'Atto pubblico';
          lyr.bindTooltip(`${lblTipo} Fg.${Number(pr.f)} P.${pr.p} — ${first}`, { sticky: true });
          lyr.on('click', (ev) => {
            if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
            if (mode === 'multi' && extTools?.multi) { L.DomEvent.stopPropagation(ev); extTools.multi.toggleParcel(pr, feat.geometry); return; }
            if (mode === 'measure') { L.DomEvent.stopPropagation(ev); measurePoints.push(ev.latlng); redrawMeasureShape(); return; }
            if (mode !== 'normal') return;
            L.DomEvent.stopPropagation(ev);
            if (pr.lat != null) placeDraggablePupino(pr.lat, pr.lon);
            showParcelPanel(pr, feat.geometry);
          });
        },
      }).addTo(ownersLayer);
    }

    function renderCacciatoriLayer(fitToFiltered = false) {
      caccLayer.clearLayers();
      if (!visibleLayers.cacciatori) return;
      const filtered = cacciatoriList.filter((ad) => {
        if (activeAgencyFilter === 'ALL') return true;
        if (activeAgencyFilter === 'privato') return ad.agenzia_slug === 'privato';
        return ad.agenzia_slug === activeAgencyFilter;
      });
      const boundsPts = [];
      for (const ad of filtered) {
        const isPriv = ad.agenzia_slug === 'privato';
        const logoUrl = ad.logo_url || (isPriv ? './assets/agency_logos/privato.svg' : './assets/agency_logos/altra-agenzia.svg');
        const sz = isPriv ? 38 : 34;
        const icon = L.divIcon({
          className: '',
          html: `<div class="gm-logo-pin ${isPriv ? 'is-privato' : ''}" style="border-color:${esc(ad.badge_color || (isPriv ? '#059669' : '#1b365d'))};"><img src="${esc(logoUrl)}" alt="${esc(ad.agenzia_nome || 'Immobile')}"></div>`,
          iconSize: [sz, sz],
          iconAnchor: [sz / 2, sz / 2],
        });
        const mk = L.marker([ad.lat, ad.lon], { icon }).addTo(caccLayer);
        boundsPts.push([ad.lat, ad.lon]);
        mk.bindTooltip(`${isPriv ? '👤 PRIVATO' : '🏢 ' + (ad.agenzia_nome || 'AGENZIA')} · ${ad.titolo} · ${ad.prezzo || 'Su richiesta'}`);
        mk.on('click', (ev) => {
          if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
          L.DomEvent.stopPropagation(ev);
          const html = `${renderAdCard(ad)}
            <div class="gm-card">
              <div class="gm-card-title"><span>📍 Posizione &amp; Navigazione</span></div>
              ${buildPinActionsHtml(ad.lat, ad.lon, ad.titolo)}
              <div class="gm-actions">
                <button type="button" class="gm-act-btn" data-load-foglio="${esc(ad.foglio_vicino)}">🗺️ Apri Foglio Catastale ${esc(ad.foglio_vicino)}</button>
                <button type="button" class="gm-act-btn gm-btn-muse" data-ask-muse="${esc(`Ciao Muse, verifica questo annuncio immobiliare a Favara:\n- Titolo: ${ad.titolo}\n- Tipo: ${ad.agenzia_nome}\n- Zona/Via: ${ad.via_zona}\n- Prezzo: ${ad.prezzo || 'Su richiesta'}\n- Link: ${ad.url || 'n/d'}\nObiettivo: aiutarmi a risalire a possibili contatti pubblici del proprietario o dettagli utili.\n— Immobiliare Giancani`)}" data-muse-title="${esc(ad.titolo)}">✨ Chiedi a Muse</button>
              </div>
            </div>
            <div class="gm-brand-footer">— Immobiliare Giancani</div>`;
          openPanel(isPriv ? '👤 Immobile Privato' : `🏢 ${ad.agenzia_nome || 'Agenzia'}`, html);
          bindDynamicPanelEvents();
        });
      }
      if (fitToFiltered && boundsPts.length) {
        map.fitBounds(L.latLngBounds(boundsPts), { padding: [45, 45], maxZoom: 16 });
      }
    }

    function setAgencyFilter(slug, fit = true) {
      activeAgencyFilter = slug;
      visibleLayers.cacciatori = true;
      const chipCacc = root.querySelector('[data-gm-layer="cacciatori"]');
      if (chipCacc) chipCacc.classList.add('on-amber');
      const btnPriv = $('#gmBtnApriPrivati');
      if (btnPriv) btnPriv.classList.toggle('active-privati', slug === 'privato');
      renderCacciatoriLayer(fit);
    }

    function showPrivatiPanel() {
      setAgencyFilter('privato', true);
      const privs = cacciatoriList.filter((x) => x.agenzia_slug === 'privato');
      let html = `
        <div class="gm-card" style="background:#ecfdf5;border-color:#10b981;">
          <div class="gm-card-title">
            <span style="color:#065f46;">👤 Immobili di Venditori Privati a Favara</span>
            <span class="gm-badge gm-badge-green">${privs.length} immobili</span>
          </div>
          <div style="font-size:11px;color:#065f46;">Sulla mappa vedi ora <strong>solo i loghi verdi dei Privati</strong>. Clicca un annuncio per centrarlo e navigare.</div>
          <div class="gm-actions"><button type="button" class="gm-act-btn" data-filter-ag="ALL">🔄 Mostra di nuovo Agenzie + Privati</button></div>
        </div>
      `;
      for (const ad of privs) {
        html += `<div class="gm-card" style="cursor:pointer;" data-jump-ad="${esc(ad.id)}">
          <div class="gm-card-title"><span style="font-size:11.5px;">${esc(ad.titolo)}</span><span class="gm-badge gm-badge-green">${esc(ad.prezzo || 'Su richiesta')}</span></div>
          <div style="font-size:11px;color:#334155;">📍 ${esc(ad.via_zona)} · ${esc(normMq(ad.superficie || ''))} · Fg.${esc(ad.foglio_vicino)}</div>
          ${ad.telefono ? `<div style="font-size:11px;color:#047857;font-weight:700;">📞 ${esc(ad.telefono)}</div>` : ''}
        </div>`;
      }
      html += `<div class="gm-brand-footer">— Immobiliare Giancani</div>`;
      openPanel(`👤 Privati Favara (${privs.length})`, html);
      bindDynamicPanelEvents();
    }

    function showAgenzieMenuPanel() {
      if (!agenzieStats) return;
      const ags = agenzieStats.agenzie || [];
      let html = `
        <div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;">
          <div class="gm-card-title">
            <span>🏢 Quadro Agenzie Immobiliari Favara</span>
            <span class="gm-badge gm-badge-blue">${agenzieStats.totale_agenzie_immobili} immobili</span>
          </div>
          <div style="font-size:11px;color:#1e3a8a;">Clicca un'agenzia per aprire il <strong>sotto-menu dettagliato</strong> (tipologie, prezzi min/max/medio, ribassi) e filtrarla sulla mappa con il suo logo.</div>
          <div class="gm-actions">
            <button type="button" class="gm-act-btn" data-filter-ag="ALL">🔄 Mostra Tutte</button>
            <button type="button" class="gm-act-btn" style="background:#059669;color:#fff;border-color:#059669;" data-filter-ag="privato">👤 Solo Privati (${agenzieStats.privati.count})</button>
          </div>
        </div>
      `;
      for (const ag of ags) {
        const agItems = cacciatoriList.filter((x) => x.agenzia_slug === ag.slug);
        const tipsHtml = Object.entries(ag.tipologie || {}).map(([t, c]) => `<span class="gm-tip-pill">${esc(t)}: ${c}</span>`).join('');
        const branchesHtml = Object.entries(ag.branches || {}).map(([b, c]) => `<div>• ${esc(b)}: <strong>${c}</strong></div>`).join('');
        html += `
          <div class="gm-ag-card">
            <div class="gm-ag-head" data-toggle-ag="${esc(ag.slug)}">
              <img class="gm-ag-logo" src="${esc(ag.logo)}" alt="${esc(ag.name)}" style="border-color:${esc(ag.color)};">
              <div style="flex:1;min-width:0;">
                <strong style="font-size:12.5px;color:#0f172a;">${esc(ag.name)}</strong>
                <div style="font-size:10.5px;color:#475569;">${ag.count} immobili · Medio ${fmtEur(ag.prezzo_medio)}${ag.ribassi ? ` · 🔻${ag.ribassi} ribassi` : ''}</div>
              </div>
              <span class="gm-badge gm-badge-blue">▾</span>
            </div>
            <div class="gm-ag-sub">
              <div class="gm-price-grid">
                <div><strong>${fmtEur(ag.prezzo_min)}</strong><span>Minimo</span></div>
                <div><strong>${fmtEur(ag.prezzo_medio)}</strong><span>Medio</span></div>
                <div><strong>${fmtEur(ag.prezzo_max)}</strong><span>Massimo</span></div>
              </div>
              <div><strong>Tipologie:</strong><div class="gm-tip-pills" style="margin-top:3px;">${tipsHtml}</div></div>
              ${Object.keys(ag.branches || {}).length > 1 ? `<div><strong>Sedi / Profili rilevati:</strong>${branchesHtml}</div>` : ''}
              <div class="gm-actions">
                <button type="button" class="gm-act-btn" style="background:${esc(ag.color)};color:#fff;border-color:${esc(ag.color)};" data-filter-ag="${esc(ag.slug)}">🗺️ Mostra solo ${esc(ag.name)} su mappa (${ag.count})</button>
              </div>
              <div style="max-height:170px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-top:4px;">
                ${agItems.slice(0, 30).map((it) => `
                  <div style="padding:5px 7px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;cursor:pointer;font-size:10.5px;" data-jump-ad="${esc(it.id)}">
                    <strong>${esc(it.titolo)}</strong> — <span style="color:#047857;font-weight:700;">${esc(it.prezzo || 'Su richiesta')}</span> (${esc(it.tipologia_norm)})
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        `;
      }
      html += `<div class="gm-brand-footer">— Immobiliare Giancani</div>`;
      openPanel(`🏢 Agenzie Immobiliari (${ags.length})`, html);
      bindDynamicPanelEvents();
    }

    function renderFogliLayer() {
      fogliLayer.clearLayers();
      if (!visibleLayers.fogli || !fogliData) return;
      L.geoJSON(fogliData, {
        style: { color: '#1e3a8a', weight: 1.1, fillColor: '#3b82f6', fillOpacity: 0.05, dashArray: '4 4' },
        onEachFeature: (feat, lyr) => {
          const p = feat.properties;
          L.marker([p.lat, p.lon], {
            icon: L.divIcon({ className: '', html: `<div class="gm-foglio-label">Fg.${p.f}</div>`, iconSize: [42, 16] }),
            interactive: true,
          }).on('click', () => {
            if (mode === 'normal') loadFoglioTile(p.f, true);
          }).addTo(fogliLayer);
          lyr.on('click', (ev) => {
            if (mode === 'pin') { showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
            if (mode === 'normal') loadFoglioTile(p.f, false);
          });
        },
      }).addTo(fogliLayer);
    }

    // Modalità Pin Google Maps & Seleziona Zona
    function setMode(next) {
      mode = (mode === next) ? 'normal' : next;
      $('#gmBtnPinMode').classList.toggle('active-pin', mode === 'pin');
      $('#gmBtnMultiMode')?.classList.toggle('active-multi', mode === 'multi');
      $('#gmBtnZoneMode').classList.toggle('active-zone', mode === 'zone');
      $('#gmBtnMeasureMode').classList.toggle('active-measure', mode === 'measure');
      const mapEl = $('#gmMapEl');
      mapEl.classList.toggle('pin-cursor', mode === 'pin' || mode === 'multi');
      mapEl.classList.toggle('zone-cursor', mode === 'zone');
      mapEl.classList.toggle('measure-cursor', mode === 'measure');
      const banner = $('#gmModeBanner');
      if (mode === 'pin') {
        banner.style.display = 'block';
        banner.textContent = '🧍‍♂️ Tocca qualsiasi immobile o terreno per posare il Pupino (poi puoi anche trascinarlo!)';
        map.dragging.enable();
      } else if (mode === 'zone') {
        banner.style.display = 'block';
        banner.textContent = '▭ Trascina sul rettangolo per selezionare tutti gli immobili della zona';
        map.dragging.disable();
      } else if (mode === 'multi') {
        banner.style.display = 'block';
        banner.textContent = '✅ Modalità Più Particelle: tocca tutte le particelle o i numeri che vuoi unire!';
        map.dragging.enable();
        if (extTools?.multi) extTools.multi.renderMultiPanel();
      } else if (mode === 'measure') {
        banner.style.display = 'block';
        banner.textContent = '📐 Tocca i vertici sulla mappa per misurare metri quadri e perimetro';
        map.dragging.enable();
        updateMeasureHud();
      } else {
        banner.style.display = 'none';
        map.dragging.enable();
        updateMeasureHud();
      }
    }
    function getControllatiEntries() {
      const mapItems = new Map();
      const VP = window.FavaraVisuraParser;
      const imported = VP ? VP.loadImportedVisure() : {};
      let crm = {};
      try { crm = JSON.parse(localStorage.getItem('GIANCANI_FAVARA_CRM_PINS_V1') || '{}') || {}; } catch {}

      // 1. Visure PDF importate da Muse / OpenClaw / Telefono
      for (const [key, owList] of Object.entries(imported)) {
        const [f, p] = key.split('_');
        const dbMatch = (searchIdx.particelle || []).find((x) => Number(x.f) === Number(f) && String(x.p) === String(p));
        mapItems.set(key, {
          f, p,
          comune: dbMatch?.comune || 'Favara',
          mq: dbMatch?.mq || '',
          ow: owList || [],
          source: 'pdf',
          badge: '📄 Visura PDF',
          hasCrm: Boolean(crm[key]),
          note: crm[key]?.note || '',
          photo: crm[key]?.photo || '',
        });
      }
      // 2. Pallini / Foto / Note CRM salvati
      for (const [key, rec] of Object.entries(crm)) {
        if (!rec || !rec.f || !rec.p) continue;
        const prev = mapItems.get(key);
        if (prev) { prev.hasCrm = true; prev.note = rec.note || prev.note; prev.photo = rec.photo || prev.photo; }
        else {
          mapItems.set(key, {
            f: String(rec.f).padStart(4, '0'), p: String(rec.p),
            comune: 'Favara', mq: rec.mq || '',
            ow: rec.owner ? [{ cognome: rec.owner, nome: '' }] : [],
            source: 'crm', badge: '📌 Foto/Nota CRM', hasCrm: true,
            note: rec.note || '', photo: rec.photo || '',
          });
        }
      }
      // 3. Immobili già analizzati dal DB pubblico (810 particelle)
      for (const pt of (searchIdx.particelle || [])) {
        const key = `${pt.f}_${pt.p}`;
        if (mapItems.has(key)) continue;
        mapItems.set(key, {
          f: pt.f, p: pt.p, comune: 'Favara', mq: pt.mq || '',
          ow: pt.ow || [], source: 'db',
          badge: pt.a ? '🏛️ Atto Pubblico' : '📋 DB Analizzato',
          hasCrm: false, note: '', photo: '',
        });
      }
      return [...mapItems.values()];
    }

    function openControllatiPanel(subFilter = 'all') {
      const all = getControllatiEntries();
      const cntPdf = all.filter((x) => x.source === 'pdf').length;
      const cntCrm = all.filter((x) => x.hasCrm).length;
      const cntDb = all.filter((x) => x.source === 'db').length;
      const list = all.filter((x) => {
        if (subFilter === 'pdf') return x.source === 'pdf';
        if (subFilter === 'crm') return x.hasCrm;
        if (subFilter === 'db') return x.source === 'db';
        return true;
      });
      const shown = list.slice(0, 80);
      const html = `
        <div class="gm-card" style="background:#fef9e7;border:1.5px solid #D4A017;">
          <div class="gm-card-title">
            <span style="color:#0F2342;">📂 Immobili con Documenti Analizzati</span>
            <span class="gm-badge" style="background:#0F2342;color:#D4A017;">${all.length}</span>
          </div>
          <div style="font-size:11px;color:#334155;margin-bottom:6px;">
            Rivedi in 1 clic gli immobili già controllati (Visure PDF estratte, foto/note sul posto e archivio atti pubblici).
          </div>
          <div class="gm-actions">
            <a class="gm-act-btn" style="background:#0F2342;color:#fff;" href="https://drive.google.com/drive/folders/10JOsXlUnMn9KX0YtNjd5k2fbUo1qJchw" target="_blank" rel="noopener">📁 Archivio Drive</a>
            <a class="gm-act-btn" style="background:#fff;border-color:#D4A017;color:#0F2342;" href="https://photos.google.com/" target="_blank" rel="noopener">🖼️ Google Foto</a>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          <button type="button" class="gm-act-btn" style="${subFilter === 'all' ? 'background:#0F2342;color:#D4A017;' : ''}" data-ctrl-filter="all">Tutti (${all.length})</button>
          <button type="button" class="gm-act-btn" style="${subFilter === 'pdf' ? 'background:#0F2342;color:#D4A017;' : ''}" data-ctrl-filter="pdf">📄 Visure PDF (${cntPdf})</button>
          <button type="button" class="gm-act-btn" style="${subFilter === 'crm' ? 'background:#0F2342;color:#D4A017;' : ''}" data-ctrl-filter="crm">📌 Foto/CRM (${cntCrm})</button>
          <button type="button" class="gm-act-btn" style="${subFilter === 'db' ? 'background:#0F2342;color:#D4A017;' : ''}" data-ctrl-filter="db">📋 DB (${cntDb})</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${shown.length ? shown.map((it) => {
            const ownTxt = (it.ow || []).map((o) => `${o.cognome || ''} ${o.nome || ''}`.trim()).filter(Boolean).slice(0, 2).join(', ');
            return `
              <div class="gm-card" style="cursor:pointer;border:1.5px solid #e2e8f0;border-left:5px solid ${it.source === 'pdf' ? '#16a34a' : (it.hasCrm ? '#D4A017' : '#0F2342')};" data-goto-fp="${esc(it.f)}_${esc(it.p)}">
                <div class="gm-card-title">
                  <span style="font-size:14.5px;font-weight:900;color:#0F2342;">${esc(it.comune)} · FG. ${Number(it.f)} · PART. ${esc(it.p)}</span>
                  <span class="gm-badge" style="background:#0F2342;color:#D4A017;">${esc(it.badge)}</span>
                </div>
                <div style="font-size:13px;font-weight:800;color:#0F2342;margin-top:2px;">
                  👤 ${esc(ownTxt || 'Apri per vedere i dati')}
                </div>
                <div style="font-size:11.5px;color:#475569;font-weight:700;margin-top:2px;">
                  ${it.mq ? `📐 ${normMq(it.mq)} metri quadri` : ''}
                </div>
                ${it.note ? `<div style="font-size:10.5px;color:#475569;margin-top:2px;">📝 ${esc(it.note)}</div>` : ''}
                ${it.photo ? `<img src="${it.photo}" alt="Foto" style="width:100%;max-height:90px;object-fit:cover;border-radius:7px;margin-top:5px;">` : ''}
              </div>
            `;
          }).join('') : '<div class="gm-card" style="color:#64748b;">Nessun immobile in questo filtro. Carica una visura PDF o salva un pallino!</div>'}
          ${list.length > 80 ? `<div style="text-align:center;font-size:10.5px;color:#64748b;">Mostrati i primi 80 di ${list.length} immobili (usa i filtri sopra o la barra cerca).</div>` : ''}
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;
      openPanel(`📂 Immobili Controllati (${list.length})`, html);
      $('#gmPanelBody')?.querySelectorAll('[data-ctrl-filter]').forEach((b) => {
        b.onclick = () => openControllatiPanel(b.dataset.ctrlFilter);
      });
      bindDynamicPanelEvents();
    }

    const closeToolsSheet = () => {
      $('#gmToolsDrawer')?.classList.remove('open');
      $('#gmSheetBackdrop')?.classList.remove('open');
    };
    $('#gmBtnToggleDrawer').onclick = () => {
      const dr = $('#gmToolsDrawer');
      const open = dr.classList.toggle('open');
      $('#gmSheetBackdrop')?.classList.toggle('open', open);
    };
    if ($('#gmCloseToolsSheet')) $('#gmCloseToolsSheet').onclick = closeToolsSheet;
    if ($('#gmSheetBackdrop')) $('#gmSheetBackdrop').onclick = closeToolsSheet;
    if ($('#gmComuneBadge')) $('#gmComuneBadge').onclick = () => liveCatasto?.openComuniJumpPanel();
    if ($('#gmBtnControllati')) $('#gmBtnControllati').onclick = () => { closeToolsSheet(); openControllatiPanel('all'); };
    if ($('#gmBtnSheetVisura')) $('#gmBtnSheetVisura').onclick = () => { closeToolsSheet(); openVisuraImportPanel(currentActiveParcelProp?.f || '', currentActiveParcelProp?.p || ''); };
    ['#gmBtnComuniJump', '#gmBtnMultiMode', '#gmBtnSavedPins', '#gmBtnApriPrivati', '#gmBtnMenuAgenzie', '#gmBtnMeasureMode', '#gmBtnZoneMode', '#gmBtnPinMode', '#gmBtnCatastoStyle'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('click', () => setTimeout(closeToolsSheet, 60));
    });
    $('#gmBtnLegendToggle').onclick = () => {
      $('#gmLegendBox').classList.toggle('is-collapsed');
    };
    $('#gmBtnUploadVisuraTop').onclick = () => openVisuraImportPanel(currentActiveParcelProp?.f || '', currentActiveParcelProp?.p || '');
    $('#gmInpVisuraPdf').onchange = async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      if (!file || !window.FavaraVisuraParser) return;
      openPanel('⏳ Estrazione Visura PDF...', `<div class="gm-card">Lettura di <code>${esc(file.name)}</code> sul dispositivo in corso...</div>`);
      const txt = await window.FavaraVisuraParser.extractTextFromPdfFile(file);
      await handleExtractedVisuraText(txt, pendingVisuraTarget.f, pendingVisuraTarget.p);
    };
    $('#gmBtnPinMode').onclick = () => setMode('pin');
    if ($('#gmBtnMultiMode')) $('#gmBtnMultiMode').onclick = () => setMode('multi');
    $('#gmBtnMeasureMode').onclick = () => setMode('measure');
    $('#gmBtnZoneMode').onclick = () => setMode('zone');
    $('#gmBtnMeasureUndo').onclick = () => { measurePoints.pop(); redrawMeasureShape(); };
    $('#gmBtnMeasureClear').onclick = () => {
      measurePoints = [];
      summedParcels.clear();
      sumHighlightLayer.clearLayers();
      redrawMeasureShape();
    };
    $('#gmBtnMeasureCopy').onclick = () => {
      const txt = `${$('#gmMeasureArea').textContent} | ${$('#gmMeasurePerim').textContent} — Immobiliare Giancani`;
      navigator.clipboard?.writeText(txt).catch(() => {});
      const b = $('#gmBtnMeasureCopy');
      b.textContent = '✅ Copiato!';
      setTimeout(() => { b.textContent = '📋 Copia misura'; }, 1500);
    };
    $('#gmBtnMeasureDone').onclick = () => setMode('normal');
    $('#gmBtnApriPrivati').onclick = () => showPrivatiPanel();
    $('#gmBtnMenuAgenzie').onclick = () => showAgenzieMenuPanel();
    $('#gmBtnCatastoStyle').onclick = () => showFogliExplorerPanel(activeFoglioCode || '');
    $('#gmChipGuida').onclick = () => showGuidaPanel();
    $('#gmBtnComuniJump').onclick = () => liveCatasto?.openComuniJumpPanel();
    $('#gmBtnSavedPins').onclick = () => proSuite?.openSavedPinsListPanel();
    $('#gmChipPrgLive').onclick = () => proSuite?.togglePrgOverlay();
    $('#gmChipVincoliLive').onclick = () => vincoliLive?.toggleOverlay();
    $('#gmChipSaveOffline').onclick = () => proSuite?.cacheVisibleFogliOffline(loadedFogliLayers.keys());
    root.querySelectorAll('[data-gm-type-filter]').forEach((btn) => {
      btn.onclick = () => {
        const tf = btn.dataset.gmTypeFilter;
        parcelTypeFilter = (parcelTypeFilter === tf) ? 'ALL' : tf;
        root.querySelectorAll('[data-gm-type-filter]').forEach((b) => b.classList.toggle('on-amber', b.dataset.gmTypeFilter === parcelTypeFilter));
        renderOwnersLayer();
        if (liveCatasto) liveCatasto.setParcelTypeMode(parcelTypeFilter);
        // Ricarica i layer fogli caricati per riflettere il filtro Terreni/Fabbricati
        for (const lyr of loadedFogliLayers.values()) {
          lyr.setStyle((feat) => {
            const pr = feat.properties;
            const pt = window.FavaraVisuraParser ? window.FavaraVisuraParser.classifyParcelType(pr) : 'terreno';
            if (parcelTypeFilter !== 'ALL' && pt !== parcelTypeFilter) {
              return { color: 'transparent', weight: 0, fillOpacity: 0 };
            }
            if (pt === 'pubblico') return { color: '#991b1b', weight: 2.0, fillColor: '#dc2626', fillOpacity: 0.42 };
            if (pt === 'fabbricato') return pr.o > 0
              ? { color: '#1e3a8a', weight: 1.9, fillColor: '#2563eb', fillOpacity: 0.36 }
              : { color: '#1d4ed8', weight: 1.3, fillColor: '#93c5fd', fillOpacity: 0.24 };
            if (pr.o > 0) return { color: '#065f46', weight: 1.8, fillColor: '#10b981', fillOpacity: 0.34 };
            return { color: '#b45309', weight: 1.25, fillColor: '#fef3c7', fillOpacity: 0.22 };
          });
        }
        showToast(parcelTypeFilter === 'ALL' ? 'Tutti i terreni e fabbricati' : (parcelTypeFilter === 'fabbricato' ? '🏢 Visualizzo SOLO Fabbricati' : '🌿 Visualizzo SOLO Terreni'));
      };
    });
    $('#gmChipNumeriPart').onclick = () => {
      showParcelNumbers = !showParcelNumbers;
      $('#gmChipNumeriPart').classList.toggle('on-amber', showParcelNumbers);
      $('#gmChipNumeriPart').textContent = showParcelNumbers ? '🔢 Numeri Particelle ON' : '🔢 Numeri Particelle OFF';
      renderParcelNumbersInView();
    };
    $('#gmBtnSearchPupino').onclick = (ev) => {
      ev.stopPropagation();
      const val = $('#gmSearchInp').value.trim();
      if (val) locateWithPupinoByStreetOrQuery(val);
      else $('#gmPupinoPopover').classList.toggle('open');
    };
    $('#gmClosePupinoPop').onclick = () => $('#gmPupinoPopover').classList.remove('open');
    $('#gmPopGoBtn').onclick = () => {
      const cod = $('#gmPopComune')?.value || 'D514';
      const via = $('#gmPopVia').value.trim();
      const fg = $('#gmPopFoglio').value.trim();
      const pt = $('#gmPopPart').value.trim();
      const sb = $('#gmPopSub').value.trim();
      if (fg) locateWithPupinoByStreetOrQuery('', fg, pt, sb, cod);
      else if (via) locateWithPupinoByStreetOrQuery(via);
    };
    $('#gmPopDropMapBtn').onclick = () => {
      $('#gmPupinoPopover').classList.remove('open');
      setMode('pin');
    };
    map.on('moveend zoomend', () => { autoLoadVisibleFogli(); });
    $('#gmChipResetAds').onclick = () => { setAgencyFilter('ALL', false); map.setView(FAVARA_CENTER, 13); };
    $('#gmChipResetView').onclick = () => map.setView(FAVARA_CENTER, 13);

    map.on('click', async (ev) => {
      if (mode === 'pin') showPinPanel(ev.latlng.lat, ev.latlng.lng);
      else if (mode === 'normal' && map.getZoom() >= 15 && liveCatasto) {
        // Su qualsiasi Comune fuori Favara (San Leone, Vill. Mosè, Aragona, Licata, Lampedusa, ecc.) apre al tocco!
        const hit = await findExactParcelAtLatLon(ev.latlng.lat, ev.latlng.lng);
        if (!hit) showPinPanel(ev.latlng.lat, ev.latlng.lng, '📍 Particella Live');
      }
      else if (mode === 'multi' && extTools?.multi) {
        const hit = await findExactParcelAtLatLon(ev.latlng.lat, ev.latlng.lng);
        if (hit && hit.feat) {
          await loadFoglioTile(hit.fg, false, true);
          extTools.multi.toggleParcel(hit.feat.properties, hit.feat.geometry);
        } else if (liveCatasto) {
          const sHit = await liveCatasto.identifyParcelLive(ev.latlng.lat, ev.latlng.lng).catch(() => null);
          if (sHit) extTools.multi.toggleParcel(sHit.props, sHit.geom);
        }
      }
      else if (mode === 'measure') { measurePoints.push(ev.latlng); redrawMeasureShape(); }
    });
    map.on('mousedown', (ev) => {
      if (mode !== 'zone') return;
      zoneStart = ev.latlng;
      if (zoneRect) map.removeLayer(zoneRect);
      zoneRect = L.rectangle([zoneStart, zoneStart], { color: '#d97706', weight: 2, fillOpacity: 0.18 }).addTo(map);
    });
    map.on('mousemove', (ev) => {
      if (mode !== 'zone' || !zoneStart || !zoneRect) return;
      zoneRect.setBounds(L.latLngBounds(zoneStart, ev.latlng));
    });
    map.on('mouseup', () => {
      if (mode !== 'zone' || !zoneStart || !zoneRect) return;
      const b = zoneRect.getBounds();
      zoneStart = null;
      setMode('normal');
      showZoneSelection(b);
    });

    // Filtri chips
    root.querySelectorAll('[data-gm-layer]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.gmLayer;
        visibleLayers[k] = !visibleLayers[k];
        btn.classList.toggle(k === 'cacciatori' ? 'on-amber' : 'on', visibleLayers[k]);
        if (k === 'owners') renderOwnersLayer();
        if (k === 'cacciatori') renderCacciatoriLayer();
        if (k === 'fogli') renderFogliLayer();
      };
    });
    root.querySelectorAll('[data-gm-filter]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.gmFilter;
        activeFilters[k] = !activeFilters[k];
        btn.classList.toggle('on', activeFilters[k]);
        renderOwnersLayer();
      };
    });

    // Ricerca istantanea + Invio diretto col Pupino
    const inp = $('#gmSearchInp');
    const resBox = $('#gmSearchResults');
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        resBox.style.display = 'none';
        locateWithPupinoByStreetOrQuery(inp.value);
      }
    });
    inp.oninput = () => {
      $('#gmPupinoPopover').classList.remove('open');
      const rawVal = inp.value.trim();
      const q = normKey(rawVal);
      if (q.length < 1) { resBox.style.display = 'none'; return; }
      const hits = [];
      const parsedCad = parseSmartCadastralQuery(rawVal);
      if (parsedCad) {
        hits.push({
          label: `🧍‍♂️ Vai col Pupino a Foglio ${Number(parsedCad.foglio)}${parsedCad.particella ? ' · Particella ' + parsedCad.particella : ''}${parsedCad.sub ? ' · Sub ' + parsedCad.sub : ''} (tutte le 38.186 particelle)`,
          type: 'cad_exact',
          cad: parsedCad,
        });
      }
      if (rawVal.length >= 3) {
        hits.push({
          label: `🧍‍♂️ Cerca indirizzo "${rawVal}" a Favara col Pupino e trova Particella`,
          type: 'street_pupino',
          raw: rawVal,
        });
      }
      for (const fm of (searchIdx.fogli || [])) {
        if (`foglio ${fm.f} fg ${fm.f} ${Number(fm.f)}`.includes(q)) {
          hits.push({ label: `📜 Foglio ${fm.f} (${fm.n} particelle · ${fm.ow} con proprietari)`, type: 'foglio', f: fm.f });
        }
      }
      for (const pt of (searchIdx.particelle || [])) {
        const hay = normKey(`fg ${pt.f} ${Number(pt.f)} part ${pt.p} ${(pt.ow || []).map((o) => `${o.cognome} ${o.nome} ${o.cf} ${o.tel1}`).join(' ')}`);
        if (hay.includes(q)) {
          const own = (pt.ow || []).map((o) => `${o.cognome} ${o.nome}`.trim()).slice(0, 2).join(', ');
          hits.push({ label: `🏠 Fg.${pt.f} P.${pt.p} — ${own || 'Atto pubblico'} (${pt.mq} metri quadri)`, type: 'parcel', pt });
        }
        if (hits.length >= 22) break;
      }
      for (const ad of cacciatoriList) {
        if (normKey(`${ad.titolo} ${ad.via_zona} ${ad.nome_contatto} ${ad.telefono}`).includes(q)) {
          hits.push({ label: `📢 ${ad.titolo} — ${ad.via_zona} (${ad.prezzo || 'Su richiesta'})`, type: 'ad', ad });
        }
        if (hits.length >= 30) break;
      }
      if (!hits.length) {
        resBox.innerHTML = '<div class="gm-search-item" style="color:#64748b;">Premi il Pupino giallo a destra per cercare su tutte le vie e le 38.186 particelle.</div>';
      } else {
        resBox.innerHTML = hits.map((h, i) => `<div class="gm-search-item" data-hi="${i}"><strong>${esc(h.label)}</strong></div>`).join('');
        resBox.querySelectorAll('.gm-search-item').forEach((el) => {
          el.onclick = () => {
            const h = hits[Number(el.dataset.hi)];
            resBox.style.display = 'none';
            if (h.type === 'cad_exact') locateAndOpenParcel(h.cad.foglio, h.cad.particella, h.cad.sub, true);
            else if (h.type === 'street_pupino') locateWithPupinoByStreetOrQuery(h.raw);
            else if (h.type === 'foglio') showFogliExplorerPanel(h.f);
            else if (h.type === 'parcel') locateAndOpenParcel(h.pt.f, h.pt.p, '', true);
            else if (h.type === 'ad') {
              map.setView([h.ad.lat, h.ad.lon], 18);
              placeDraggablePupino(h.ad.lat, h.ad.lon);
              openPanel('📢 Annuncio Cacciatori / Vendita', `${renderAdCard(h.ad)}<div class="gm-brand-footer">— Immobiliare Giancani</div>`);
              bindDynamicPanelEvents();
            }
          };
        });
      }
      resBox.style.display = 'block';
    };

    // Importa Rubrica (.vcf / .csv) locale
    $('#gmInpRubrica').onchange = async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.vcf') ? parseVcf(text) : parseContactsCsv(text);
      userRubrica = parsed;
      saveJsonLS(RUBRICA_KEY, userRubrica);
      openPanel('📒 Rubrica Importata in Locale', `<div class="gm-card">Importati <strong>${parsed.length}</strong> contatti da <code>${esc(file.name)}</code>.<br>I dati restano <strong>solo su questo dispositivo</strong> e vengono usati automaticamente per i suggerimenti omonimi <em>"Forse è questo"</em> su ogni proprietario.</div><div class="gm-brand-footer">— Immobiliare Giancani</div>`);
    };

    // Esporta modifiche CSV compatibile con catasto_favara_d514/visure_csv/
    $('#gmBtnExportCsv').onclick = () => {
      const vals = Object.values(edits);
      if (!vals.length) {
        openPanel('💾 Esporta Modifiche', '<div class="gm-card">Non hai ancora aggiunto o modificato nessun numero di telefono sulla mappa. Clicca una particella per aggiungere un numero e poi esportalo!</div><div class="gm-brand-footer">— Immobiliare Giancani</div>');
        return;
      }
      const rows = ['foglio;particella;subalterno;cognome;nome;codice_fiscale;telefono_1;telefono_2;fonte'];
      for (const e of vals) {
        rows.push([e.f, e.p, e.sub || '', e.cognome || '', e.nome || '', e.cf || '', e.tel1 || '', e.tel2 || '', `Mappa Giancani (${e.note || ''})`].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';'));
      }
      const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `aggiornamenti_telefoni_favara_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    };

    // Carica dataset reali
    try {
      const [fgRes, owRes, idxRes, ccRes, rbRes, agRes] = await Promise.all([
        fetch(`${dataBase}/favara_fogli_bounds.geojson`),
        fetch(`${dataBase}/favara_particelle_owners.geojson`),
        fetch(`${dataBase}/favara_search_index.json`),
        fetch(`${dataBase}/favara_cacciatori_osm.json`),
        fetch(`${dataBase}/favara_rubrica_locale.json`),
        fetch(`${dataBase}/favara_agenzie_stats.json`),
      ]);
      fogliData = await fgRes.json();
      ownersGeo = await owRes.json();
      searchIdx = await idxRes.json();
      cacciatoriList = await ccRes.json();
      localRubrica = await rbRes.json();
      agenzieStats = await agRes.json();

      $('#gmCntOwners').textContent = String((searchIdx.particelle || []).length);
      if ($('#gmCntControllati')) $('#gmCntControllati').textContent = String(getControllatiEntries().length);
      $('#gmCntCacc').textContent = String(cacciatoriList.length);
      $('#gmCntPrivTop').textContent = String(agenzieStats.privati?.count || 0);
      $('#gmCntAgTop').textContent = String((agenzieStats.agenzie || []).length);

      renderFogliLayer();
      renderOwnersLayer();
      renderCacciatoriLayer();
      // Attiva streaming catastale LIVE su tutti gli 11 Comuni (0 MB in più sull'APK!)
      if (window.SitrMultiComune) {
        liveCatasto = window.SitrMultiComune.attachLiveProvinceCatasto({
          map, $, openPanel, showToast,
        });
      }
      if (window.SitrVincoliLive) {
        vincoliLive = window.SitrVincoliLive.attachVincoliLive({
          map, $, openPanel, showToast,
        });
      }
      if (window.FavaraProSuite) {
        proSuite = window.FavaraProSuite.attachProSuite({
          map, $, openPanel, locateAndOpenParcel, esc, showToast, dataBase,
        });
      }
      if (window.attachFavaraOnSiteAndMulti) {
        extTools = window.attachFavaraOnSiteAndMulti({
          map, $, openPanel, showPinPanel, bindDynamicPanelEvents,
          locateAndOpenParcel, esc, normMq, formatAreaMq, showToast,
          onGpsMoved: (lat, lon) => {
            proSuite?.checkProximityAlert(lat, lon);
            vincoliLive?.inspectPoint(lat, lon, '');
          },
        });
      }
      setTimeout(() => {
        map.invalidateSize();
        // Di base parte subito dove ti trovi col GPS (senza popup bloccanti se negato)
        if (extTools?.gps?.silentAutoLocateOnStart) {
          extTools.gps.silentAutoLocateOnStart();
        }
      }, 450);
    } catch (err) {
      openPanel('Errore Caricamento Mappa', `<div class="gm-card">Impossibile caricare i dati catastali: ${esc(err.message)}</div>`);
    }
  }

  window.initFavaraMapsUI = initFavaraMapsUI;
})();
