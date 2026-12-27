/**
 * Immobiliare Giancani Maps — Motore Multi-Comune LIVE (0 MB nell'APK!)
 * Streaming automatico on-demand via SITR Regione Siciliana (MapServer CORS: *)
 * Copre tutti gli 11 Comuni richiesti (952 fogli!) + tutte le frazioni/confini di Agrigento:
 *   Favara (D514), Agrigento (A089: San Leone, Villaggio Mosè, Giardina Gallotti,
 *   Villaggio Peruzzo, Monserrato, Fontanelle, Villaseta, Montaperto, San Michele,
 *   Maddalusa, Cannatello, Zingarello, Punta Bianca), Aragona (A351), Comitini (C928),
 *   Grotte (E209), Porto Empedocle (F299), Lampedusa e Linosa (E431),
 *   Siculiana (I723), Realmonte (H205), Licata (E573), Palma di Montechiaro (G282).
 *
 * — Immobiliare Giancani
 */
(function () {
  const SITR_CATASTO_BASE = 'https://map.sitr.regione.sicilia.it/gis/rest/services/catasto/cartografia_catastale/MapServer';

  const COMUNI_CATALOGO = [
    { cod: 'D514', nome: 'Favara', lat: 37.3175, lon: 13.6612, z: 16, fogli: 86 },
    { cod: 'A089', nome: 'Agrigento', lat: 37.3111, lon: 13.5765, z: 15, fogli: 234 },
    { cod: 'A351', nome: 'Aragona', lat: 37.4067, lon: 13.6194, z: 16, fogli: 79 },
    { cod: 'C928', nome: 'Comitini', lat: 37.4092, lon: 13.6439, z: 16, fogli: 20 },
    { cod: 'E209', nome: 'Grotte', lat: 37.4061, lon: 13.7011, z: 16, fogli: 22 },
    { cod: 'F299', nome: 'Porto Empedocle', lat: 37.2877, lon: 13.5269, z: 16, fogli: 37 },
    { cod: 'H205', nome: 'Realmonte', lat: 37.3106, lon: 13.4628, z: 16, fogli: 31 },
    { cod: 'I723', nome: 'Siculiana', lat: 37.3358, lon: 13.4214, z: 16, fogli: 40 },
    { cod: 'G282', nome: 'Palma di Montechiaro', lat: 37.1939, lon: 13.7658, z: 15, fogli: 104 },
    { cod: 'E573', nome: 'Licata', lat: 37.1030, lon: 13.9400, z: 15, fogli: 148 },
    { cod: 'E431', nome: 'Lampedusa e Linosa', lat: 35.5020, lon: 12.6050, z: 15, fogli: 51 },
  ];

  // Scorciatoie rapide per tutte le zone e frazioni limitrofe di Agrigento + isole Pelagie
  const ZONE_RAPIDE = [
    { label: '🏖️ San Leone (AG)', cod: 'A089', lat: 37.2665, lon: 13.5880, z: 16 },
    { label: '🏘️ Villaggio Mosè (AG)', cod: 'A089', lat: 37.2830, lon: 13.6060, z: 16 },
    { label: '🌾 Giardina Gallotti (AG)', cod: 'A089', lat: 37.3500, lon: 13.5400, z: 16 },
    { label: '🏡 Villaggio Peruzzo (AG)', cod: 'A089', lat: 37.2865, lon: 13.5750, z: 16 },
    { label: '🏘️ Villaseta / Monserrato (AG)', cod: 'A089', lat: 37.2975, lon: 13.5535, z: 16 },
    { label: '🏙️ Fontanelle / San Michele (AG)', cod: 'A089', lat: 37.3195, lon: 13.6005, z: 16 },
    { label: '⛰️ Montaperto (AG)', cod: 'A089', lat: 37.3540, lon: 13.5620, z: 16 },
    { label: '🌊 Cannatello / Maddalusa (AG)', cod: 'A089', lat: 37.2585, lon: 13.6060, z: 16 },
    { label: '🪨 Zingarello / Punta Bianca (AG)', cod: 'A089', lat: 37.2245, lon: 13.6435, z: 15 },
    { label: '🏝️ Lampedusa', cod: 'E431', lat: 35.5020, lon: 12.6050, z: 15 },
    { label: '🌋 Linosa', cod: 'E431', lat: 35.8645, lon: 12.8665, z: 15 },
  ];

  const COMUNE_BY_COD = Object.fromEntries(COMUNI_CATALOGO.map((c) => [c.cod, c]));

  function getComuneName(cod) {
    return COMUNE_BY_COD[String(cod || '').toUpperCase()]?.nome || String(cod || 'Favara');
  }

  // Costruisce una geometria GeoJSON valida da un Feature ArcGIS REST (f=geojson)
  function sitrFeatToParcelProps(feat, fallbackType = 'terreno') {
    const p = feat.properties || {};
    const cod = String(p.COMUNE || '').trim().toUpperCase();
    const nomeCom = String(p.COMUNE_T || getComuneName(cod)).trim();
    const fgRaw = String(p.FOGLIO || '').trim();
    const fgNum = fgRaw.replace(/^0+/, '') || fgRaw || '0';
    const fgPad = String(fgNum).match(/^\d+$/) ? fgNum.padStart(4, '0') : fgRaw;
    const part = String(p.NUMERO || '').trim() || 'n/d';
    const areaMq = p.Shape_Area != null ? Math.round(Number(p.Shape_Area) * 10) / 10 : 0;

    // Calcola centroide veloce del poligono
    let lat = null;
    let lon = null;
    try {
      const g = feat.geometry;
      const ring = g?.type === 'Polygon' ? g.coordinates?.[0] : (g?.type === 'MultiPolygon' ? g.coordinates?.[0]?.[0] : null);
      if (ring && ring.length) {
        let sx = 0, sy = 0;
        for (const pt of ring) { sx += pt[0]; sy += pt[1]; }
        lon = sx / ring.length;
        lat = sy / ring.length;
      }
    } catch {}

    return {
      f: fgPad,
      f_disp: fgNum,
      p: part,
      mq: areaMq,
      cod_com: cod,
      comune: nomeCom,
      allegato: String(p.ALLEGATO || '').trim(),
      sviluppo: String(p.SVILUPPO || '').trim(),
      tipo_sitr: fallbackType,
      o: 0,
      t: 0,
      a: 0,
      s: [],
      ow: [],
      at: [],
      lat,
      lon,
      fonte_mappa: 'SITR Regione Siciliana (Live)',
    };
  }

  async function queryParcelExact(codComune, foglio, particella) {
    const cod = String(codComune || 'D514').trim().toUpperCase();
    const fgClean = String(foglio || '').trim().replace(/^0+/, '') || '0';
    const fgCandidates = [fgClean, fgClean.padStart(4, '0'), fgClean.padStart(3, '0')];
    const ptClean = String(particella || '').trim();
    const whereFg = [...new Set(fgCandidates)].map((x) => `'${x.replace(/'/g, '')}'`).join(',');

    // Se non è indicata la particella, cerca il Foglio nel Layer 8
    if (!ptClean) {
      const url = `${SITR_CATASTO_BASE}/8/query?where=COMUNE='${cod}' AND FOGLIO IN (${whereFg})&outFields=COMUNE,COMUNE_T,FOGLIO,ALLEGATO,SVILUPPO,Shape_Area&outSR=4326&f=geojson`;
      const r = await fetch(url);
      if (!r.ok) return null;
      const gj = await r.json();
      if (!gj.features || !gj.features.length) return null;
      return { type: 'foglio', feat: gj.features[0], props: sitrFeatToParcelProps(gj.features[0], 'foglio') };
    }

    const ptSafe = ptClean.replace(/'/g, '');
    const url = `${SITR_CATASTO_BASE}/4/query?where=COMUNE='${cod}' AND FOGLIO IN (${whereFg}) AND NUMERO='${ptSafe}'&outFields=COMUNE,COMUNE_T,FOGLIO,NUMERO,ALLEGATO,SVILUPPO,Shape_Area&outSR=4326&f=geojson`;
    const r = await fetch(url);
    if (!r.ok) return null;
    const gj = await r.json();
    if (!gj.features || !gj.features.length) return null;
    const feat = gj.features[0];
    return { type: 'parcel', feat, props: sitrFeatToParcelProps(feat, 'terreno') };
  }

  async function identifyParcelLive(lat, lon) {
    const pad = 0.0025;
    const url = `${SITR_CATASTO_BASE}/identify?geometry=${lon},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=visible:4,7,8&tolerance=3&mapExtent=${lon - pad},${lat - pad},${lon + pad},${lat + pad}&imageDisplay=600,600,96&returnGeometry=true&f=pjson`;
    const r = await fetch(url);
    if (!r.ok) return null;
    const d = await r.json();
    const res = d.results || [];
    const hitFab = res.find((x) => Number(x.layerId) === 7);
    const hitPart = res.find((x) => Number(x.layerId) === 4);
    const hit = hitPart || hitFab;
    if (!hit) return null;

    const a = hit.attributes || {};
    const cod = String(a.COMUNE || '').trim().toUpperCase();
    const fgRaw = String(a.FOGLIO || '').trim();
    const fgClean = fgRaw.replace(/^0+/, '') || fgRaw || '0';
    const part = String(a.NUMERO || '').trim();
    // Se abbiamo hitGeo Esri, proviamo a recuperare GeoJSON preciso (incl. poligono)
    let geom = null;
    if (hit.geometry && hit.geometry.rings) {
      geom = { type: 'Polygon', coordinates: hit.geometry.rings };
    }
    const mqRaw = String(a.Shape_Area || '0').replace(',', '.');
    return {
      props: {
        f: fgClean.match(/^\d+$/) ? fgClean.padStart(4, '0') : fgClean,
        f_disp: fgClean,
        p: part || 'n/d',
        mq: Math.round((parseFloat(mqRaw) || 0) * 10) / 10,
        cod_com: cod,
        comune: String(a.COMUNE_T || getComuneName(cod)).trim(),
        allegato: String(a.ALLEGATO || '').trim(),
        sviluppo: String(a.SVILUPPO || '').trim(),
        tipo_sitr: hitFab ? 'fabbricato' : 'terreno',
        o: 0, t: 0, a: 0, s: [], ow: [], at: [],
        lat, lon,
        fonte_mappa: 'SITR Regione Siciliana (Live)',
      },
      geom,
    };
  }

  function attachLiveProvinceCatasto(ctx) {
    let enabled = true;
    let overlayLayer = null;
    let parcelTypeMode = 'ALL'; // 'ALL' | 'fabbricato' | 'terreno'

    function updateOverlay() {
      if (overlayLayer) {
        ctx.map.removeLayer(overlayLayer);
        overlayLayer = null;
      }
      if (!enabled) return;
      const z = ctx.map.getZoom();
      const b = ctx.map.getBounds();
      const sz = ctx.map.getSize();
      const w = Math.max(300, Math.min(1280, Math.round(sz.x)));
      const h = Math.max(300, Math.min(1024, Math.round(sz.y)));
      const bbox = `${b.getWest().toFixed(6)},${b.getSouth().toFixed(6)},${b.getEast().toFixed(6)},${b.getNorth().toFixed(6)}`;

      // Regola d'oro 2-livelli (LOD):
      // zoom < 15 -> SOLO confini Fogli (layer 8) leggerissimo
      // zoom >= 15 -> Particelle + Fabbricati + Numeri Particella ufficiali LIVE (tutta la Sicilia, zero problemi di confine!)
      let layersParam = 'show:8';
      if (z >= 15) {
        if (parcelTypeMode === 'fabbricato') layersParam = z >= 17 ? 'show:7,1' : 'show:7';
        else if (parcelTypeMode === 'terreno') layersParam = z >= 17 ? 'show:4,1' : 'show:4';
        else layersParam = z >= 17 ? 'show:4,7,1,8' : 'show:4,7,8';
      }

      const url = `${SITR_CATASTO_BASE}/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=${w},${h}&layers=${layersParam}&format=png32&transparent=true&f=image`;
      overlayLayer = L.imageOverlay(url, [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]], {
        opacity: z >= 15 ? 0.85 : 0.72,
        interactive: false,
        zIndex: 180,
      }).addTo(ctx.map);
    }

    let debTimer = null;
    ctx.map.on('moveend zoomend', () => {
      clearTimeout(debTimer);
      debTimer = setTimeout(updateOverlay, 160);
    });

    function openComuniJumpPanel() {
      const html = `
        <div class="gm-card" style="background:linear-gradient(135deg,#eff6ff,#dbeafe);border:1.5px solid #2563eb;">
          <div class="gm-card-title">
            <span style="color:#1e3a8a;">🗺️ Catasto Live — 11 Comuni (952 Fogli)</span>
            <span class="gm-badge gm-badge-blue">0 MB nell'app</span>
          </div>
          <div style="font-size:11px;color:#1e293b;line-height:1.45;">
            Muoviti o fai zoom in qualsiasi punto tra <strong>Favara, Agrigento, San Leone, Aragona, Comitini, Grotte, Porto Empedocle, Realmonte, Siculiana, Palma di Montechiaro, Licata, Lampedusa e Linosa</strong>: il foglio sotto i tuoi piedi si carica da solo anche a cavallo dei confini!
          </div>
        </div>
        <div style="font-weight:900;color:#1b365d;font-size:12px;">📍 Comuni Principali (11):</div>
        <div class="gm-fogli-grid" style="grid-template-columns:repeat(2,1fr);">
          ${COMUNI_CATALOGO.map((c) => `
            <button type="button" class="gm-foglio-tile-btn" style="text-align:left;padding:7px 9px;" data-jump-comune="${c.lat},${c.lon},${c.z},${c.cod}">
              ${c.nome} <small>${c.cod} · ${c.fogli} fogli</small>
            </button>
          `).join('')}
        </div>
        <div style="font-weight:900;color:#92400e;font-size:12px;margin-top:4px;">🏖️ Frazioni Agrigento &amp; Isole Pelagie:</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${ZONE_RAPIDE.map((z) => `
            <button type="button" class="gm-act-btn" style="font-size:11px;padding:5px 8px;" data-jump-comune="${z.lat},${z.lon},${z.z},${z.cod}">${z.label}</button>
          `).join('')}
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;
      ctx.openPanel('📍 Comuni & Frazioni (Live)', html);
      ctx.$('#gmPanelBody')?.querySelectorAll('[data-jump-comune]').forEach((btn) => {
        btn.onclick = () => {
          const [lat, lon, z, cod] = btn.dataset.jumpComune.split(',');
          ctx.map.setView([Number(lat), Number(lon)], Number(z));
          const sel = ctx.$('#gmPopComune');
          if (sel) sel.value = cod;
          ctx.showToast?.(`📍 ${getComuneName(cod)} (${cod}) — carica fogli in automatico!`);
          ctx.$('#gmPanel')?.classList.remove('open');
        };
      });
    }

    updateOverlay();
    return {
      updateOverlay,
      setEnabled: (v) => { enabled = Boolean(v); updateOverlay(); },
      setParcelTypeMode: (m) => { parcelTypeMode = m; updateOverlay(); },
      queryParcelExact,
      identifyParcelLive,
      openComuniJumpPanel,
      COMUNI_CATALOGO,
      ZONE_RAPIDE,
      getComuneName,
    };
  }

  window.SitrMultiComune = {
    COMUNI_CATALOGO,
    ZONE_RAPIDE,
    getComuneName,
    queryParcelExact,
    identifyParcelLive,
    attachLiveProvinceCatasto,
  };
})();
