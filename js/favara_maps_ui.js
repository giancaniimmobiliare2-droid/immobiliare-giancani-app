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
      <div class="gm-wrap ${standalone ? 'gm-standalone' : ''}">
        <div class="gm-topbar">
          <div class="gm-top-row">
            <div class="gm-brand">🗺️ Giancani Maps <span style="font-weight:600;color:#cbd5e1;font-size:11px;">Favara (D514)</span></div>
            <div class="gm-search-box">
              <input id="gmSearchInp" type="search" placeholder="Cerca Foglio, Particella, Cognome, CF, Via o Telefono...">
              <div id="gmSearchResults" class="gm-search-results"></div>
            </div>
            <button type="button" id="gmBtnApriPrivati" class="gm-btn gm-btn-privati" title="Mostra solo gli immobili di Venditori Privati su mappa">👤 Apri Privati (<span id="gmCntPrivTop">…</span>)</button>
            <button type="button" id="gmBtnMenuAgenzie" class="gm-btn gm-btn-agenzie" title="Apri Menu e Sotto-menu delle Agenzie Immobiliari con prezzi e tipologie">🏢 Agenzie (<span id="gmCntAgTop">…</span>)</button>
            <button type="button" id="gmBtnPinMode" class="gm-btn" title="Seleziona punto per mettere il pin Google Maps e inviarlo al cellulare">📍 Pin Google Maps</button>
            <button type="button" id="gmBtnMeasureMode" class="gm-btn" title="Disegna un poligono o una linea per misurare metri quadri e perimetro">📐 Misura metri quadri</button>
            <button type="button" id="gmBtnZoneMode" class="gm-btn" title="Trascina un rettangolo per vedere tutti gli immobili nella zona">▭ Seleziona Zona</button>
            <label class="gm-btn" title="Importa rubrica .vcf o .csv per suggerimenti omonimi 'Forse è questo'">
              📒 Rubrica
              <input id="gmInpRubrica" type="file" accept=".vcf,.csv,.txt" style="display:none;">
            </label>
            <button type="button" id="gmBtnExportCsv" class="gm-btn gm-btn-gold" title="Esporta telefoni e note salvati su mappa">💾 Esporta CSV</button>
          </div>
          <div class="gm-chips-row">
            <button type="button" class="gm-chip on" data-gm-layer="owners">🏠 Proprietari (<span id="gmCntOwners">…</span>)</button>
            <button type="button" class="gm-chip on-amber" data-gm-layer="cacciatori">📢 Tutti Annunci (<span id="gmCntCacc">…</span>)</button>
            <button type="button" class="gm-chip on" data-gm-layer="fogli">🗺️ 80 Fogli Mappa</button>
            <button type="button" class="gm-chip" id="gmChipResetAds">🔄 Mostra Tutte Agenzie + Privati</button>
            <button type="button" class="gm-chip" data-gm-filter="tel">📞 Solo con Telefono</button>
            <button type="button" class="gm-chip" data-gm-filter="pub">🏛️ Atti Pubblici Comune</button>
            <button type="button" class="gm-chip" data-gm-filter="sub">🏢 Con Subalterno</button>
            <button type="button" class="gm-chip" id="gmChipResetView">🎯 Centro Favara</button>
          </div>
        </div>
        <div class="gm-body">
          <div id="gmMapEl" class="gm-map"></div>
          <div id="gmModeBanner" class="gm-mode-banner"></div>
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
          <div class="gm-legend">
            <div class="gm-leg-row"><span class="gm-dot" style="background:#059669;border:1px solid #064e3b;"></span> Particella con proprietari</div>
            <div class="gm-leg-row"><span class="gm-dot" style="background:#dc2626;border:1px solid #7f1d1d;"></span> Atto pubblico comunale</div>
            <div class="gm-leg-row"><img src="./assets/agency_logos/privato.svg" style="width:14px;height:14px;border-radius:50%;" alt="Privato"> Immobili Privati (Logo Verde)</div>
            <div class="gm-leg-row"><img src="./assets/agency_logos/remax-platinum.svg" style="width:14px;height:14px;border-radius:50%;" alt="Agenzia"> Agenzie Immobiliari (Logo Agenzia)</div>
            <div class="gm-leg-row"><span class="gm-dot" style="background:#3b82f6;border:1px solid #1e3a8a;opacity:0.45;"></span> Confini Foglio (clic per tutte le particelle)</div>
          </div>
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
    let loadedFoglioLayer = null;
    let activeFoglioCode = null;
    let mode = 'normal'; // 'normal' | 'pin' | 'zone' | 'measure'
    let zoneStart = null;
    let zoneRect = null;
    let pinMarker = null;
    let measurePoints = [];
    let measurePoly = null;
    let measureMarkers = [];
    let summedParcels = new Map(); // key "f_p" -> { f, p, mq }
    let sumHighlightLayer = null;
    let activeFilters = { tel: false, pub: false, sub: false };
    let visibleLayers = { owners: true, cacciatori: true, fogli: true };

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

    const $ = (sel) => root.querySelector(sel);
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
      const gdir = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
      const msg = `${label}\nPosizione Google Maps: ${gmaps}\n— Immobiliare Giancani`;
      const tg = `https://t.me/share/url?url=${encodeURIComponent(gmaps)}&text=${encodeURIComponent(msg)}`;
      const wa = `https://wa.me/?text=${encodeURIComponent(msg)}`;
      return `
        <div class="gm-actions">
          <a class="gm-act-btn gm-act-gmaps" href="${gmaps}" target="_blank" rel="noopener">📍 Google Maps</a>
          <a class="gm-act-btn" href="${gdir}" target="_blank" rel="noopener">🧭 Naviga</a>
          <a class="gm-act-btn gm-act-tg" href="${tg}" target="_blank" rel="noopener">✈️ Telegram</a>
          <a class="gm-act-btn gm-act-wa" href="${wa}" target="_blank" rel="noopener">💬 WhatsApp</a>
          <button type="button" class="gm-act-btn" data-copy-coord="${lat},${lon}">📋 Copia GPS</button>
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
          const f = btn.dataset.openParcel.split('_')[0];
          const p = btn.dataset.openParcel.split('_')[1];
          const found = searchIdx.particelle.find((x) => x.f === f && x.p === p);
          if (found) showParcelPanel(found);
        };
      });
      $('#gmPanelBody').querySelectorAll('[data-load-foglio]').forEach((btn) => {
        btn.onclick = () => loadFoglioTile(btn.dataset.loadFoglio, true);
      });
      $('#gmPanelBody').querySelectorAll('[data-toggle-sum]').forEach((btn) => {
        btn.onclick = () => {
          const [f, p] = btn.dataset.toggleSum.split('_');
          const feat = currentActiveParcelGeom;
          const props = { f, p, mq: Number(btn.dataset.mq || 0) };
          addParcelToSum(props, feat && feat.f === f && feat.p === p ? feat.geom : null);
          const isIn = summedParcels.has(`${f}_${p}`);
          btn.textContent = isIn ? '✅ Rimuovi dalla Somma m²' : '➕ Aggiungi a Somma m²';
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

    let currentActiveParcelGeom = null;
    function showParcelPanel(props, geom = null) {
      currentActiveParcelGeom = geom ? { f: props.f, p: props.p, geom } : null;
      const isInSum = summedParcels.has(`${props.f}_${props.p}`);
      const f = props.f;
      const p = props.p;
      const lat = props.lat ?? FAVARA_CENTER[0];
      const lon = props.lon ?? FAVARA_CENTER[1];
      const owners = props.ow || [];
      const atti = props.at || [];
      const nearby = findNearbyListings(lat, lon, f);

      let html = `
        <div class="gm-card">
          <div class="gm-card-title">
            <span>🏛️ Favara (D514) — Foglio ${esc(f)} · Part. ${esc(p)}</span>
            <span class="gm-badge ${atti.length ? 'gm-badge-red' : 'gm-badge-green'}">${normMq(props.mq)} metri quadri</span>
          </div>
          ${props.s && props.s.length ? `<div><strong>Subalterni:</strong> ${esc(props.s.join(', '))}</div>` : '<div style="color:#64748b;font-size:11px;">Subalterno non presente nella cartografia base</div>'}
          ${atti.map((a) => `<div style="margin-top:5px;padding:5px 7px;background:#fef2f2;border-radius:7px;color:#991b1b;font-size:11px;">⚠️ ${esc(normMq(a))}</div>`).join('')}
          ${buildPinActionsHtml(lat, lon, `Immobile Favara Fg.${f} Part.${p}`)}
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="gm-act-btn" data-load-foglio="${esc(f)}">🗺️ Tutte le particelle Foglio ${esc(f)}</button>
            <button type="button" class="gm-act-btn gm-btn-muse" data-toggle-sum="${esc(f)}_${esc(p)}" data-mq="${esc(props.mq || 0)}">${isInSum ? '✅ Rimuovi dalla Somma m²' : '➕ Aggiungi a Somma m²'}</button>
          </div>
        </div>
      `;

      if (owners.length) {
        html += `<div style="font-weight:900;color:#1b365d;font-size:12px;">👥 Proprietari / Intestatari (${owners.length})</div>`;
        for (const ow of owners) {
          const ek = getEditKey(f, p, ow.sub, ow.cf, ow.cognome);
          const ed = edits[ek] || {};
          const tel1 = ed.tel1 ?? ow.tel1 ?? '';
          const tel2 = ed.tel2 ?? ow.tel2 ?? '';
          const note = ed.note ?? '';
          const fullName = `${ow.cognome || ''} ${ow.nome || ''}`.trim();
          const year = (ow.dob || '').slice(-4);
          const fbFav = `https://www.facebook.com/search/people/?q=${encodeURIComponent(fullName + ' Favara')}`;
          const fbDob = `https://www.facebook.com/search/people/?q=${encodeURIComponent(fullName + (year ? ' ' + year : ''))}`;
          const pbUrl = `https://www.paginebianche.it/ricerca?qs=${encodeURIComponent(fullName)}&dv=Favara`;
          const homonyms = findHomonyms(ow.cognome, ow.nome);

          html += `
            <div class="gm-card">
              <div class="gm-card-title">
                <span>${esc(fullName || 'Intestatario')}</span>
                ${ow.quota ? `<span class="gm-badge gm-badge-blue">${esc(ow.quota)}</span>` : ''}
              </div>
              <div style="font-size:11px;color:#334155;line-height:1.45;">
                ${ow.dob ? `<div><strong>Nato/a:</strong> ${esc(ow.dob)}</div>` : ''}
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
                <button type="button" class="gm-act-btn" style="background:#1b365d;color:#fff;" data-save-edit="${esc(ek)}" data-f="${esc(f)}" data-p="${esc(p)}" data-sub="${esc(ow.sub)}" data-cognome="${esc(ow.cognome)}" data-nome="${esc(ow.nome)}" data-cf="${esc(ow.cf)}">💾 Salva Numero</button>
                ${tel1 ? `<a class="gm-act-btn gm-act-wa" href="tel:${esc(tel1)}">📞 Chiama</a><a class="gm-act-btn gm-act-wa" href="https://wa.me/39${esc(tel1.replace(/\D/g, '').replace(/^39/, ''))}" target="_blank" rel="noopener">💬 WA</a>` : ''}
              </div>

              ${homonyms.length ? `
                <div style="margin-top:7px;font-size:10.5px;font-weight:800;color:#92400e;">🔎 Suggerimenti Omonimi in Rubrica / Archivio ("Forse è questo"):</div>
                ${homonyms.map((h) => `
                  <div class="gm-homonym">
                    <div>
                      <strong>${esc(h.nome)}</strong><br>
                      <span style="color:#64748b;">${esc(h.tel)} · ${esc(h.fonte)}</span>
                    </div>
                    <button type="button" class="gm-act-btn" data-use-tel="${esc(h.tel)}">Usa</button>
                  </div>
                `).join('')}
              ` : ''}

              <div class="gm-actions" style="margin-top:7px;border-top:1px dashed #cbd5e1;padding-top:6px;">
                <a class="gm-act-btn gm-act-fb" href="${fbFav}" target="_blank" rel="noopener">f Facebook Favara</a>
                <a class="gm-act-btn gm-act-fb" href="${fbDob}" target="_blank" rel="noopener">f Facebook ${year ? esc(year) : 'Nome'}</a>
                <a class="gm-act-btn" href="${pbUrl}" target="_blank" rel="noopener">☎️ PagineBianche</a>
                <button type="button" class="gm-act-btn gm-btn-muse" data-ask-muse="${esc(`Ciao Muse, controlla fonti pubbliche e possibili omonimi per questo proprietario a Favara (AG):\n- Nome e Cognome: ${fullName}\n- Data di nascita: ${ow.dob || 'n/d'}\n- Codice Fiscale: ${ow.cf || 'n/d'}\n- Immobile: Favara Foglio ${f}, Particella ${p}${ow.sub ? ', Sub ' + ow.sub : ''} (${normMq(props.mq)} metri quadri)\nObiettivo: suggerirmi eventuali numeri di telefono pubblici, zona di residenza o contatti ufficiali.\n— Immobiliare Giancani`)}" data-muse-title="${esc(fullName)}">✨ Chiedi a Muse</button>
              </div>
              <div style="font-size:9.5px;color:#64748b;margin-top:3px;">Nota privacy: la ricerca Facebook si apre nel tuo profilo personale senza estrazione automatica.</div>
            </div>
          `;
        }
      } else {
        html += `<div class="gm-card" style="color:#475569;">Nessun proprietario pubblico ancora collegato a questa particella. Puoi scaricare gratis la visura PDF con SPID sull'Agenzia delle Entrate e metterla in <code>catasto_favara_d514/visure_pdf/</code>.</div>`;
      }

      html += `<div style="font-weight:900;color:#92400e;font-size:12px;">📢 Immobili in Vendita / Cacciatori in zona (${nearby.length})</div>`;
      if (nearby.length) {
        for (const { ad, dist } of nearby) {
          html += renderAdCard(ad, dist);
        }
      } else {
        html += `<div class="gm-card" style="color:#64748b;font-size:11px;">Nessun annuncio di Cacciatori di Immobili rilevato nel raggio di 400 metri o sullo stesso Foglio.</div>`;
      }

      html += `<div class="gm-brand-footer">— Immobiliare Giancani</div>`;
      openPanel(`Fg. ${f} · Part. ${p} (${normMq(props.mq)} mq)`.replace('mq', 'metri quadri'), html);
      bindDynamicPanelEvents();
    }

    function renderAdCard(ad, dist = null) {
      const catBadge = ad.cat === 'privato' ? '<span class="gm-badge gm-badge-green">PRIVATO</span>'
        : ad.cat === 'immobiliare_giancani' ? '<span class="gm-badge gm-badge-blue">IMMOBILIARE GIANCANI</span>'
        : `<span class="gm-badge gm-badge-amber">${esc(ad.agenzia || ad.cat || 'AGENZIA')}</span>`;
      return `
        <div class="gm-card">
          <div class="gm-card-title">
            <span style="font-size:11.5px;">${esc(ad.titolo)}</span>
            ${catBadge}
          </div>
          <div style="font-size:11px;line-height:1.45;">
            <div><strong>Zona/Via OSM:</strong> ${esc(ad.via_zona)} ${dist != null ? `(a ${dist} metri)` : ''}</div>
            <div><strong>Prezzo:</strong> ${esc(ad.prezzo || 'Su richiesta')} ${ad.ha_ribasso ? `<span class="gm-badge gm-badge-red">Ribasso da ${esc(ad.prezzo_iniziale)}</span>` : ''}</div>
            ${ad.superficie ? `<div><strong>Superficie:</strong> ${esc(normMq(ad.superficie))}</div>` : ''}
            <div><strong>Fonte:</strong> ${esc(ad.fonte)} ${ad.timestamp ? `· ${esc(ad.timestamp.slice(0, 10))}` : ''}</div>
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

    function showPinPanel(lat, lon) {
      if (pinMarker) map.removeLayer(pinMarker);
      pinMarker = L.marker([lat, lon], {
        icon: L.divIcon({
          className: '',
          html: '<div style="font-size:28px;line-height:28px;transform:translate(-50%,-95%);filter:drop-shadow(0 3px 6px rgba(0,0,0,0.4));">📍</div>',
          iconSize: [28, 28],
        }),
      }).addTo(map);

      let nearestFg = '';
      let minD = Infinity;
      for (const fm of (searchIdx.fogli || [])) {
        const d = haversineMeters(lat, lon, fm.lat, fm.lon);
        if (d < minD) { minD = d; nearestFg = fm.f; }
      }
      const nearAds = findNearbyListings(lat, lon, nearestFg, 450);
      const html = `
        <div class="gm-card">
          <div class="gm-card-title"><span>📍 Pin Google Maps Selezionato</span><span class="gm-badge gm-badge-red">GPS</span></div>
          <div><strong>Latitudine:</strong> <code>${lat.toFixed(6)}</code></div>
          <div><strong>Longitudine:</strong> <code>${lon.toFixed(6)}</code></div>
          <div><strong>Foglio più vicino:</strong> ${esc(nearestFg)}</div>
          ${buildPinActionsHtml(lat, lon, `Posizione Favara (Fg. ${nearestFg})`)}
        </div>
        <div style="font-weight:900;color:#92400e;font-size:12px;">📢 Annunci Cacciatori vicini (${nearAds.length})</div>
        ${nearAds.map((x) => renderAdCard(x.ad, x.dist)).join('') || '<div class="gm-card">Nessun annuncio entro 450 metri.</div>'}
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;
      openPanel('📍 Pin Google Maps — Favara', html);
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

    async function loadFoglioTile(fgCode, fit = false) {
      if (loadedFoglioLayer) { extraParcelGroup.removeLayer(loadedFoglioLayer); loadedFoglioLayer = null; }
      activeFoglioCode = fgCode;
      if (!tileCache[fgCode]) {
        const res = await fetch(`${dataBase}/favara_fogli_tiles/foglio_${fgCode}.geojson`);
        if (!res.ok) return;
        tileCache[fgCode] = await res.json();
      }
      loadedFoglioLayer = L.geoJSON(tileCache[fgCode], {
        style: (feat) => {
          const pr = feat.properties;
          if (pr.a) return { color: '#991b1b', weight: 1.8, fillColor: '#dc2626', fillOpacity: 0.42 };
          if (pr.o > 0) return { color: '#065f46', weight: 1.6, fillColor: '#10b981', fillOpacity: 0.36 };
          return { color: '#475569', weight: 0.9, fillColor: '#94a3b8', fillOpacity: 0.14 };
        },
        onEachFeature: (feat, lyr) => {
          lyr.on('click', (ev) => {
            if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
            if (mode === 'measure') { L.DomEvent.stopPropagation(ev); measurePoints.push(ev.latlng); redrawMeasureShape(); return; }
            if (mode !== 'normal') return;
            L.DomEvent.stopPropagation(ev);
            showParcelPanel(feat.properties, feat.geometry);
          });
        },
      }).addTo(extraParcelGroup);
      if (fit && loadedFoglioLayer.getBounds().isValid()) {
        map.fitBounds(loadedFoglioLayer.getBounds(), { padding: [24, 24] });
      }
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
          return true;
        },
        style: (feat) => feat.properties.a
          ? { color: '#991b1b', weight: 2, fillColor: '#dc2626', fillOpacity: 0.48 }
          : { color: '#065f46', weight: 1.6, fillColor: '#10b981', fillOpacity: 0.38 },
        onEachFeature: (feat, lyr) => {
          const pr = feat.properties;
          const first = (pr.ow && pr.ow[0]) ? `${pr.ow[0].cognome} ${pr.ow[0].nome}`.trim() : 'Atto pubblico';
          lyr.bindTooltip(`Fg.${pr.f} P.${pr.p} — ${first}`, { sticky: true });
          lyr.on('click', (ev) => {
            if (mode === 'pin') { L.DomEvent.stopPropagation(ev); showPinPanel(ev.latlng.lat, ev.latlng.lng); return; }
            if (mode === 'measure') { L.DomEvent.stopPropagation(ev); measurePoints.push(ev.latlng); redrawMeasureShape(); return; }
            if (mode !== 'normal') return;
            L.DomEvent.stopPropagation(ev);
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
      $('#gmBtnZoneMode').classList.toggle('active-zone', mode === 'zone');
      $('#gmBtnMeasureMode').classList.toggle('active-measure', mode === 'measure');
      const mapEl = $('#gmMapEl');
      mapEl.classList.toggle('pin-cursor', mode === 'pin');
      mapEl.classList.toggle('zone-cursor', mode === 'zone');
      mapEl.classList.toggle('measure-cursor', mode === 'measure');
      const banner = $('#gmModeBanner');
      if (mode === 'pin') {
        banner.style.display = 'block';
        banner.textContent = '📍 Tocca qualsiasi punto della mappa per mettere il Pin Google Maps';
        map.dragging.enable();
      } else if (mode === 'zone') {
        banner.style.display = 'block';
        banner.textContent = '▭ Trascina sul rettangolo per selezionare tutti gli immobili della zona';
        map.dragging.disable();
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
    $('#gmBtnPinMode').onclick = () => setMode('pin');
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
    $('#gmChipResetAds').onclick = () => { setAgencyFilter('ALL', false); map.setView(FAVARA_CENTER, 13); };
    $('#gmChipResetView').onclick = () => map.setView(FAVARA_CENTER, 13);

    map.on('click', (ev) => {
      if (mode === 'pin') showPinPanel(ev.latlng.lat, ev.latlng.lng);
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

    // Ricerca istantanea
    const inp = $('#gmSearchInp');
    const resBox = $('#gmSearchResults');
    inp.oninput = () => {
      const q = normKey(inp.value);
      if (q.length < 2) { resBox.style.display = 'none'; return; }
      const hits = [];
      for (const fm of (searchIdx.fogli || [])) {
        if (`foglio ${fm.f} fg ${fm.f} ${Number(fm.f)}`.includes(q)) {
          hits.push({ label: `🗺️ Foglio ${fm.f} (${fm.n} particelle · ${fm.ow} con proprietari)`, type: 'foglio', f: fm.f });
        }
      }
      for (const pt of (searchIdx.particelle || [])) {
        const hay = normKey(`fg ${pt.f} ${Number(pt.f)} part ${pt.p} ${(pt.ow || []).map((o) => `${o.cognome} ${o.nome} ${o.cf} ${o.tel1}`).join(' ')}`);
        if (hay.includes(q)) {
          const own = (pt.ow || []).map((o) => `${o.cognome} ${o.nome}`.trim()).slice(0, 2).join(', ');
          hits.push({ label: `🏠 Fg.${pt.f} P.${pt.p} — ${own || 'Atto pubblico'} (${pt.mq} metri quadri)`, type: 'parcel', pt });
        }
        if (hits.length >= 20) break;
      }
      for (const ad of cacciatoriList) {
        if (normKey(`${ad.titolo} ${ad.via_zona} ${ad.nome_contatto} ${ad.telefono}`).includes(q)) {
          hits.push({ label: `📢 ${ad.titolo} — ${ad.via_zona} (${ad.prezzo || 'Su richiesta'})`, type: 'ad', ad });
        }
        if (hits.length >= 28) break;
      }
      if (!hits.length) {
        resBox.innerHTML = '<div class="gm-search-item" style="color:#64748b;">Nessun risultato trovato.</div>';
      } else {
        resBox.innerHTML = hits.map((h, i) => `<div class="gm-search-item" data-hi="${i}"><strong>${esc(h.label)}</strong></div>`).join('');
        resBox.querySelectorAll('.gm-search-item').forEach((el) => {
          el.onclick = () => {
            const h = hits[Number(el.dataset.hi)];
            resBox.style.display = 'none';
            if (h.type === 'foglio') loadFoglioTile(h.f, true);
            else if (h.type === 'parcel') {
              if (h.pt.lat != null) map.setView([h.pt.lat, h.pt.lon], 17);
              showParcelPanel(h.pt);
            } else if (h.type === 'ad') {
              map.setView([h.ad.lat, h.ad.lon], 17);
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
      $('#gmCntCacc').textContent = String(cacciatoriList.length);
      $('#gmCntPrivTop').textContent = String(agenzieStats.privati?.count || 0);
      $('#gmCntAgTop').textContent = String((agenzieStats.agenzie || []).length);

      renderFogliLayer();
      renderOwnersLayer();
      renderCacciatoriLayer();
      setTimeout(() => map.invalidateSize(), 250);
    } catch (err) {
      openPanel('Errore Caricamento Mappa', `<div class="gm-card">Impossibile caricare i dati catastali: ${esc(err.message)}</div>`);
    }
  }

  window.initFavaraMapsUI = initFavaraMapsUI;
})();
