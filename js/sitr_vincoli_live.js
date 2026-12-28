/**
 * Immobiliare Giancani Maps — Rilevatore LIVE Vincoli Storici, Archeologici,
 * Paesaggistici, Marittimi/Costieri (150m/300m) e PAI/PGRA (0 MB nell'APK!)
 * Fonti ufficiali CORS: * SITR Regione Siciliana
 *
 * Semaforo pulsante:
 *   🔴 ROSSO  = Vincolo Critico / Storico-Archeologico / Inedificabilità 150m mare / Rischio Alto
 *   🟡 GIALLO = Vincolo Paesaggistico / Costa 300m / Fiumi 150m / Boschi / Attenzione Normativa
 *   🟢 VERDE  = Nessun vincolo bloccante rilevato dai servizi regionali (confermare col CDU)
 *
 * — Immobiliare Giancani
 */
(function () {
  const BASE = 'https://map.sitr.regione.sicilia.it/gis/rest/services';
  const SVC_AG_BENI = `${BASE}/piani_paesaggistici/ag_beni_paesaggistici/MapServer`;
  const SVC_AG_REGIMI = `${BASE}/piani_paesaggistici/ag_regimi_normativi/MapServer`;
  const SVC_PARCHI = `${BASE}/beni_culturali/parchi_archeologici/MapServer`;
  const SVC_COSTA_BUF = `${BASE}/tematismi/costa_buffer_150_300/MapServer`;
  const SVC_PAI_GEO = `${BASE}/pai/PAI_Geomorfologia_Pericolosita/MapServer`;
  const SVC_PAI_IDR = `${BASE}/pai/PAI_Idraulica_Pericolosita/MapServer`;
  const SVC_PAI_COSTA = `${BASE}/pai/PAI_Erosione_Costa_Pericolosita_Rischio/MapServer`;
  const SVC_PGRA_ALTO = `${BASE}/rischio_alluvione/PGRA_rischio_alto/MapServer`;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function identifyAll(svcUrl, lat, lon, layers = 'all') {
    const pad = 0.0035;
    const url = `${svcUrl}/identify?geometry=${lon},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=${layers}&tolerance=3&mapExtent=${lon - pad},${lat - pad},${lon + pad},${lat + pad}&imageDisplay=600,600,96&returnGeometry=false&f=pjson`;
    const r = await fetch(url);
    if (!r.ok) return [];
    const d = await r.json();
    return d.results || [];
  }

  function classifyConstraints(raw) {
    const items = [];
    const seen = new Set();
    const pushItem = (level, icon, category, title, detail) => {
      const k = `${category}_${title}`;
      if (seen.has(k)) return;
      seen.add(k);
      items.push({ level, icon, category, title, detail });
    };

    // 1. Beni paesaggistici AG (storici, archeologici, riserve, costa 300m, fiumi 150m, boschi, art.136)
    for (const hit of raw.agBeni) {
      const lid = Number(hit.layerId);
      const a = hit.attributes || {};
      const scheda = a['Numero scheda'] || a['NUMERO_SCHEDA'] || '';
      const nome = a['nome'] || a['NOME'] || '';
      if (lid === 2) pushItem('red', '🏛️', 'STORICO / ARCHEOLOGICO', 'Vincolo Archeologico (art. 10 D.lgs. 42/04)', scheda ? `Scheda: ${scheda}` : 'Tutela diretta Soprintendenza');
      else if (lid === 3) pushItem('red', '🏛️', 'STORICO / ARCHEOLOGICO', 'Area di interesse archeologico (art. 142 lett. m)', scheda ? `Scheda: ${scheda}` : 'D.lgs. 42/04');
      else if (lid === 5) pushItem('red', '🦅', 'RISERVA NATURALE', 'Riserva Regionale (art. 142 lett. f)', nome || 'Tutela massima naturalistica');
      else if (lid === 6) pushItem('yellow', '🌊', 'MARITTIMO / COSTIERO', 'Fascia Costiera 300 metri dal mare (art. 142 lett. a)', 'Richiede Autorizzazione Paesaggistica');
      else if (lid === 7) pushItem('yellow', '💧', 'IDRICO', 'Fascia Laghi 300 metri (art. 142 lett. b)', 'D.lgs. 42/04');
      else if (lid === 8) pushItem('yellow', '🏞️', 'FIUMI / TORRENTI', 'Fascia Fiumi 150 metri (art. 142 lett. c)', 'Tutela corso d\'acqua');
      else if (lid === 9) pushItem('yellow', '🌲', 'BOSCHI', 'Area Boscata (art. 142 lett. g)', 'D.lgs. 42/04');
      else if (lid === 10) pushItem('yellow', '🌿', 'PAESAGGISTICO', 'Area Tutelata di Notevole Interesse (art. 136)', nome || 'D.lgs. 42/04');
      else if (lid === 11) pushItem('yellow', '🌿', 'PAESAGGISTICO', 'Area Tutelata Piano Paesaggistico (art. 134 lett. c)', nome || 'D.lgs. 42/04');
    }

    // 2. Parchi Archeologici (es. Valle dei Templi)
    for (const hit of raw.parchi) {
      const a = hit.attributes || {};
      const nm = a.DENOMINAZIONE || a.NOME || a.Nome || a.PARCO || 'Parco Archeologico Regionale';
      pushItem('red', '🏛️', 'PARCO ARCHEOLOGICO', String(nm), 'Area archeologica protetta — vincolo severo!');
    }

    // 3. Fascia Costiera 150m (L.R. 78/76 inedificabilità assoluta) / 300m
    for (const hit of raw.costaBuf) {
      const ln = String(hit.layerName || '').toLowerCase();
      const a = hit.attributes || {};
      const rawTxt = JSON.stringify(a).toLowerCase();
      if (ln.includes('150') || rawTxt.includes('150')) {
        pushItem('red', '🌊', 'MARITTIMO CRITICO', 'Fascia 150 metri dalla battigia (L.R. 78/76)', 'Inedificabilità assoluta — solo interventi ammessi dalla norma');
      } else {
        pushItem('yellow', '🏖️', 'MARITTIMO / COSTIERO', 'Fascia Costiera 300 metri dal mare', 'Verifica autorizzazione paesaggistica e demanio marittimo');
      }
    }

    // 4. Erosione costiera PAI
    for (const hit of raw.paiCosta) {
      const lid = Number(hit.layerId);
      if (lid === 0 || lid === 1) {
        const a = hit.attributes || {};
        const pTxt = String(a.PERIC || a.RISCHIO || a.CLASSE || a.LIVELLO || '').toUpperCase();
        const isHigh = /P3|P4|R3|R4|ALT|MOLTO/.test(pTxt);
        pushItem(isHigh ? 'red' : 'yellow', '🌊', 'EROSIONE COSTIERA', `PAI Coste (${hit.layerName})`, pTxt || 'Zona costiera sensibile');
      }
    }

    // 5. PAI Geomorfologia (frane/dissesti)
    for (const hit of raw.paiGeo) {
      const a = hit.attributes || {};
      const pTxt = String(a.PERIC || a.PERICOLOSITA || a.CLASSE || a.LIVELLO || '').toUpperCase();
      const bac = a.BACINO || '';
      const isHigh = /P3|P4|ALT/.test(pTxt);
      pushItem(isHigh ? 'red' : 'yellow', '⛰️', 'FRANE / GEOMORFOLOGIA', `PAI Pericolosità Geomorfologica ${pTxt}`.trim(), bac || 'Verifica studio geologico');
    }

    // 6. PAI Idraulica & PGRA Alluvione Alto
    for (const hit of raw.paiIdr) {
      const a = hit.attributes || {};
      const pTxt = String(a.PERIC || a.CLASSE || '').toUpperCase();
      pushItem(/P3|P4|ALT/.test(pTxt) ? 'red' : 'yellow', '💧', 'ALLUVIONE / IDRAULICA', `PAI Pericolosità Idraulica ${pTxt}`.trim(), a.BACINO || 'Fascia fluviale a rischio');
    }
    if (raw.pgraAlto && raw.pgraAlto.length > 0) {
      pushItem('red', '🚨', 'ALLUVIONE ALTA (PGRA)', 'Rischio Alluvione Elevato (PGRA)', 'Rischio idraulico elevato — massima attenzione');
    }

    // 7. Regimi normativi / Paesaggio locale (informativo)
    let paesLocale = '';
    for (const hit of raw.agRegimi) {
      const a = hit.attributes || {};
      if (a['Paesaggio locale'] || a['Nome']) {
        paesLocale = `${a['Paesaggio locale'] || ''} ${a['Nome'] || ''}`.trim();
        break;
      }
    }

    const overall = items.some((i) => i.level === 'red') ? 'red' : (items.some((i) => i.level === 'yellow') ? 'yellow' : 'green');
    return { overall, items, paesLocale };
  }

  async function checkVincoliLive(lat, lon) {
    const [agBeni, agRegimi, parchi, costaBuf, paiGeo, paiIdr, paiCosta, pgraAlto] = await Promise.all([
      identifyAll(SVC_AG_BENI, lat, lon, 'visible:2,3,5,6,7,8,9,10,11').catch(() => []),
      identifyAll(SVC_AG_REGIMI, lat, lon, 'visible:0,2').catch(() => []),
      identifyAll(SVC_PARCHI, lat, lon, 'all').catch(() => []),
      identifyAll(SVC_COSTA_BUF, lat, lon, 'all').catch(() => []),
      identifyAll(SVC_PAI_GEO, lat, lon, 'all').catch(() => []),
      identifyAll(SVC_PAI_IDR, lat, lon, 'all').catch(() => []),
      identifyAll(SVC_PAI_COSTA, lat, lon, 'visible:0,1').catch(() => []),
      identifyAll(SVC_PGRA_ALTO, lat, lon, 'all').catch(() => []),
    ]);
    return classifyConstraints({ agBeni, agRegimi, parchi, costaBuf, paiGeo, paiIdr, paiCosta, pgraAlto });
  }

  function renderVincoliCardHtml(res) {
    const ovMeta = res.overall === 'red'
      ? { cls: 'is-red', badge: '🔴 VINCOLI CRITICI / STORICI / COSTIERI', desc: 'Attenzione massima: presenti vincoli storici, archeologici, riserve, fascia 150m mare o rischio elevato.' }
      : (res.overall === 'yellow'
        ? { cls: 'is-yellow', badge: '🟡 VINCOLI PAESAGGISTICI / ATTENZIONE', desc: 'Presenti vincoli paesaggistici o costieri: di norma serve autorizzazione Soprintendenza / Ente.' }
        : { cls: 'is-green', badge: '🟢 NESSUN VINCOLO RILEVATO', desc: 'Nessun vincolo critico restituito dai layer SITR ufficiali (confermare sempre con CDU comunale).' });

    const rowsHtml = res.items.length
      ? res.items.map((it) => `
          <div class="gm-vincolo-row is-${it.level}">
            <span class="gm-v-dot is-${it.level}"></span>
            <div style="flex:1;min-width:0;">
              <div style="font-size:10px;font-weight:900;opacity:0.8;">${esc(it.icon)} ${esc(it.category)}</div>
              <div style="font-size:11.5px;font-weight:800;">${esc(it.title)}</div>
              ${it.detail ? `<div style="font-size:10.5px;opacity:0.85;">${esc(it.detail)}</div>` : ''}
            </div>
          </div>
        `).join('')
      : `<div class="gm-vincolo-row is-green"><span class="gm-v-dot is-green"></span><div><strong>Area apparentemente libera da vincoli SITR</strong><br><span style="font-size:10.5px;">Verifica finale consigliata presso l'Ufficio Urbanistica / SUE.</span></div></div>`;

    return `
      <div class="gm-vincoli-box ${ovMeta.cls}">
        <div class="gm-vincoli-head">
          <span class="gm-v-pulse ${ovMeta.cls}"></span>
          <strong>${ovMeta.badge}</strong>
        </div>
        <div style="font-size:10.5px;margin:3px 0 6px 0;opacity:0.9;">${ovMeta.desc}</div>
        ${res.paesLocale ? `<div style="font-size:10.5px;font-weight:800;margin-bottom:5px;">🗺️ Paesaggio Locale: ${esc(res.paesLocale)}</div>` : ''}
        <div style="display:flex;flex-direction:column;gap:4px;">${rowsHtml}</div>
      </div>
    `;
  }

  function attachVincoliLive(ctx) {
    let overlayEnabled = false;
    let overlayBeni = null;
    let overlayCosta = null;
    let beaconMarker = null;

    function updateOverlays() {
      if (overlayBeni) { ctx.map.removeLayer(overlayBeni); overlayBeni = null; }
      if (overlayCosta) { ctx.map.removeLayer(overlayCosta); overlayCosta = null; }
      if (!overlayEnabled) return;
      const b = ctx.map.getBounds();
      const sz = ctx.map.getSize();
      const w = Math.max(300, Math.min(1200, Math.round(sz.x)));
      const h = Math.max(300, Math.min(1000, Math.round(sz.y)));
      const bbox = `${b.getWest().toFixed(6)},${b.getSouth().toFixed(6)},${b.getEast().toFixed(6)},${b.getNorth().toFixed(6)}`;
      const urlBeni = `${SVC_AG_BENI}/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=${w},${h}&layers=show:2,3,5,6,8,9,10&format=png32&transparent=true&f=image`;
      const urlCosta = `${SVC_COSTA_BUF}/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=${w},${h}&format=png32&transparent=true&f=image`;
      overlayBeni = L.imageOverlay(urlBeni, [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]], { opacity: 0.45, interactive: false }).addTo(ctx.map);
      overlayCosta = L.imageOverlay(urlCosta, [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]], { opacity: 0.50, interactive: false }).addTo(ctx.map);
    }

    let deb = null;
    ctx.map.on('moveend zoomend', () => {
      if (!overlayEnabled) return;
      clearTimeout(deb);
      deb = setTimeout(updateOverlays, 220);
    });

    function toggleOverlay() {
      overlayEnabled = !overlayEnabled;
      const chip = ctx.$('#gmChipVincoliLive');
      if (chip) {
        chip.classList.toggle('on-amber', overlayEnabled);
        chip.textContent = overlayEnabled ? '🛡️ Vincoli Live: ON' : '🛡️ Vincoli Live';
      }
      if (overlayEnabled) ctx.showToast?.('🛡️ Overlay Vincoli Storici / Paesaggistici / Costa 150-300m attivo!');
      updateOverlays();
    }

    function updateStatusPillAndBeacon(lat, lon, res) {
      // Pillola pulsante fissa in alto sulla mappa
      const pill = ctx.$('#gmVincoliPill');
      if (pill) {
        pill.className = `gm-vincoli-pill is-${res.overall} show`;
        const icon = res.overall === 'red' ? '🔴' : (res.overall === 'yellow' ? '🟡' : '🟢');
        const label = res.overall === 'red'
          ? `${icon} ${res.items.length} Vincoli CRITICI`
          : (res.overall === 'yellow' ? `${icon} ${res.items.length} Vincoli Paesagg./Costa` : `${icon} Area Libera SITR`);
        pill.textContent = label;
        pill.onclick = () => {
          ctx.openPanel('🛡️ Vincoli Sul Posto', `${renderVincoliCardHtml(res)}<div class="gm-brand-footer">— Immobiliare Giancani</div>`);
        };
      }
      // Segnale pulsante direttamente sulla mappa
      if (beaconMarker) ctx.map.removeLayer(beaconMarker);
      beaconMarker = L.marker([lat, lon], {
        interactive: true,
        zIndexOffset: 900,
        icon: L.divIcon({
          className: '',
          html: `<div class="gm-beacon is-${res.overall}" title="Stato vincoli sul posto">${res.overall === 'red' ? '⚠️' : (res.overall === 'yellow' ? '🛡️' : '✓')}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(ctx.map);
      beaconMarker.on('click', () => {
        ctx.openPanel('🛡️ Vincoli Sul Posto', `${renderVincoliCardHtml(res)}<div class="gm-brand-footer">— Immobiliare Giancani</div>`);
      });
    }

    async function inspectPoint(lat, lon, targetElId = '') {
      try {
        const res = await checkVincoliLive(lat, lon);
        updateStatusPillAndBeacon(lat, lon, res);
        if (targetElId) {
          const el = ctx.$(`#${targetElId}`);
          if (el) el.innerHTML = renderVincoliCardHtml(res);
        }
        // Aggiorna anche la pillola riassuntiva dentro la tab Panoramica (v73)
        const sumEl = ctx.$('#gmOverviewVincoliSummary');
        if (sumEl) {
          sumEl.className = `gm-v-summary is-${res.overall}`;
          const dot = `<span class="gm-v-pulse is-${res.overall}"></span>`;
          if (res.overall === 'red') {
            sumEl.innerHTML = `${dot}<div><div style="font-size:10px;opacity:0.85;text-transform:uppercase;">Vincoli critici attivi (${res.items.length})</div><div style="font-size:11.5px;">${esc(res.items.slice(0, 2).map((x) => x.title).join(' · '))}</div></div>`;
          } else if (res.overall === 'yellow') {
            sumEl.innerHTML = `${dot}<div><div style="font-size:10px;opacity:0.85;text-transform:uppercase;">Vincoli paesaggistici / costa (${res.items.length})</div><div style="font-size:11.5px;">${esc(res.items.slice(0, 2).map((x) => x.title).join(' · '))}</div></div>`;
          } else {
            sumEl.innerHTML = `${dot}<div><div style="font-size:10px;opacity:0.85;text-transform:uppercase;">Area libera SITR</div><div style="font-size:11.5px;">Nessun vincolo critico rilevato</div></div>`;
          }
        }
        return res;
      } catch {
        return null;
      }
    }

    return { toggleOverlay, inspectPoint, checkVincoliLive, renderVincoliCardHtml };
  }

  window.SitrVincoliLive = { checkVincoliLive, renderVincoliCardHtml, attachVincoliLive };
})();
