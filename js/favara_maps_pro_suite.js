/**
 * Immobiliare Giancani Maps — Favara (D514) Pro Suite
 * 1) Stima OMI colorata (Verde/Giallo/Rosso)  2) CRM Semaforo Acquisizione
 * 3) Foto facciata + Nota Vocale + Pallini salvati su Google Sheet / Locale
 * 4) Filtri Opportunità (>3 comproprietari, Estero, Over 75)
 * 5) PRG Zonizzazione + Paesaggio + PAI Live da SITR Regione Siciliana (zero peso APK!)
 * 6) Messaggio WhatsApp con emoticon & link agenzia + Lettera PDF stampabile
 * 7) Cronologia giorni in vendita / ribassi + avviso di prossimità
 * 8) Filtri Solo Terreni / Solo Fabbricati + Cache Offline Fogli
 *
 * — Immobiliare Giancani
 */
(function () {
  const CRM_KEY = 'GIANCANI_FAVARA_CRM_PINS_V1';
  const OFFLINE_CACHE = 'giancani-favara-offline-fogli-v1';
  const AGENCY_URL = 'https://www.immobiliaregiancani.it/';
  const SHEET_ID = '1bLh1hx34-M0nVuPYwonsczfLAMYYZp-wQAxVTrm6HVY';
  const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
  // Webhook Google Apps Script (sincronizzazione automatica foglio MAPPA_SOPRALLUOGHI_FAVARA)
  const GAS_SYNC_URL = 'https://script.google.com/macros/s/AKfycbybBrjtTKwxkIBqe-pt0M9QYnkvzEYOjiu63X8HvnEXDP4VfrSb2T8kOu-8pVVNhKJhng/exec';
  const PRG_DRIVE_PNG = 'https://drive.google.com/file/d/1UJogSHV06dX81-YXFhgISNKcoltT_uLC/view';
  const PRG_DRIVE_JSON = 'https://drive.google.com/file/d/1y49jeSlEybiAjeEhN3ehNWNhy0fEFDzx/view';
  const SITR_PRG_URL = 'https://map.sitr.regione.sicilia.it/gis/rest/services/piani_regolatori/omogeneizzazione_prg_nodi/MapServer';
  const SITR_PAES_URL = 'https://map.sitr.regione.sicilia.it/gis/rest/services/piani_paesaggistici/ag_regimi_normativi/MapServer';
  const SITR_PAI_GEO = 'https://map.sitr.regione.sicilia.it/gis/rest/services/pai/PAI_Geomorfologia_Pericolosita/MapServer';
  const SITR_PAI_IDR = 'https://map.sitr.regione.sicilia.it/gis/rest/services/pai/PAI_Idraulica_Pericolosita/MapServer';
  const SITR_ARCHIVE_URL = 'https://www.sitr.regione.sicilia.it/download/archivio-prg/archivio-prg-agrigento/archivio-del-comune-di-favara/';

  const CRM_STATES = {
    da_contattare: { label: 'Da contattare', icon: '⚪', color: '#64748b', bg: '#f1f5f9' },
    chiamato: { label: 'Chiamato / Non risponde', icon: '🟡', color: '#d97706', bg: '#fef3c7' },
    appuntamento: { label: 'Appuntamento fissato', icon: '🔵', color: '#2563eb', bg: '#dbeafe' },
    incarico: { label: 'Incarico / Trattativa', icon: '🟢', color: '#16a34a', bg: '#dcfce7' },
    escludi: { label: 'Non vende / Escludi', icon: '🔴', color: '#dc2626', bg: '#fee2e2' },
  };

  // Fasce ufficiali OMI Favara (Agenzia delle Entrate) integrate con la mediana reale (486 €/metro quadro)
  function getOmiZone(lat, lon) {
    const dCenter = Math.hypot((lat - 37.3175) * 111.3, (lon - 13.6612) * 88.5);
    if (dCenter <= 0.75) {
      return { name: 'Zona Centrale (B1 — Centro Storico / Via Roma)', fabMin: 440, fabMed: 550, fabMax: 660, terMin: 18, terMed: 35, terMax: 65 };
    }
    if (dCenter <= 1.9) {
      return { name: 'Zona Semicentrale (C1 — Zona Nuova / Viale Aldo Moro)', fabMin: 390, fabMed: 525, fabMax: 650, terMin: 10, terMed: 22, terMax: 45 };
    }
    return { name: 'Zona Periferica / Contrade (D1/E1)', fabMin: 280, fabMed: 450, fabMax: 580, terMin: 3, terMed: 9, terMax: 18 };
  }

  function formatEur(n) {
    if (n == null || isNaN(n)) return '—';
    return `${Math.round(n).toLocaleString('it-IT')} €`;
  }

  function estimateParcelValue(props, parcelType) {
    const lat = props.lat ?? 37.3175;
    const lon = props.lon ?? 13.6612;
    const mq = Number(props.mq || 0);
    const zone = getOmiZone(lat, lon);
    const isTer = parcelType === 'terreno';
    const minUnit = isTer ? zone.terMin : zone.fabMin;
    const medUnit = isTer ? zone.terMed : zone.fabMed;
    const maxUnit = isTer ? zone.terMax : zone.fabMax;
    // Per fabbricati con lotto grande (>400 metri quadri) il valore di riferimento tipico di un piano è limitato o indicato come lordo terreno+fabbricato
    return {
      zoneName: zone.name,
      isTerreno: isTer,
      minUnit,
      medUnit,
      maxUnit,
      estMin: mq > 0 ? Math.round((mq * minUnit) / 100) * 100 : null,
      estMed: mq > 0 ? Math.round((mq * medUnit) / 100) * 100 : null,
      estMax: mq > 0 ? Math.round((mq * maxUnit) / 100) * 100 : null,
    };
  }

  function evaluateListingPrice(ad) {
    const price = Number(ad.prezzo_num || 0);
    const m = String(ad.superficie || '').match(/(\d+(?:[.,]\d+)?)/);
    const mq = m ? parseFloat(m[1].replace(',', '.')) : 0;
    const days = ad.timestamp
      ? Math.max(0, Math.floor((Date.now() - new Date(ad.timestamp.replace(' ', 'T')).getTime()) / 86400000))
      : null;
    if (!price || ad.is_affitto || !mq || mq < 10) {
      return { color: '#64748b', bg: '#f1f5f9', label: 'Prezzo su richiesta', icon: '⚪', perMq: null, days, tier: 'na' };
    }
    const perMq = Math.round(price / mq);
    const isTerreno = /terren|agricol|lott/i.test(`${ad.tipologia_norm || ''} ${ad.titolo || ''}`);
    const zone = getOmiZone(ad.lat || 37.3175, ad.lon || 13.6612);
    const low = isTerreno ? zone.terMed : zone.fabMin;
    const high = isTerreno ? zone.terMax : zone.fabMax;
    if (perMq <= low) {
      return { color: '#166534', bg: '#dcfce7', border: '#22c55e', label: 'Prezzo Ottimo', icon: '🟢', perMq, days, tier: 'ottimo', zone: zone.name };
    }
    if (perMq <= high) {
      return { color: '#854d0e', bg: '#fef9c3', border: '#eab308', label: 'In Linea OMI', icon: '🟡', perMq, days, tier: 'linea', zone: zone.name };
    }
    return { color: '#991b1b', bg: '#fee2e2', border: '#ef4444', label: 'Prezzo Alto', icon: '🔴', perMq, days, tier: 'alto', zone: zone.name };
  }

  function loadCrmStore() {
    try { return JSON.parse(localStorage.getItem(CRM_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveCrmStore(store) {
    try { localStorage.setItem(CRM_KEY, JSON.stringify(store)); } catch {}
  }

  function parcelOpportunities(props) {
    const ows = props.ow || [];
    const VP = window.FavaraVisuraParser;
    const imported = VP ? VP.getImportedOwnersForParcel(props.f, props.p) : [];
    const all = [...ows, ...imported];
    const gt3 = all.length > 3;
    let hasEstero = false;
    let hasOver75 = false;
    const esteriList = [];
    for (const o of all) {
      const dec = VP ? VP.decodeCodiceFiscale(o.cf, o.dob) : null;
      if (dec?.isEstero) {
        hasEstero = true;
        if (dec.luogo && !esteriList.includes(dec.luogo)) esteriList.push(dec.luogo);
      }
      if (dec?.age != null && dec.age >= 75) hasOver75 = true;
      else if (o.dob) {
        const ym = String(o.dob).match(/(\d{4})/);
        if (ym && new Date().getFullYear() - Number(ym[1]) >= 75) hasOver75 = true;
      }
    }
    return { gt3, hasEstero, hasOver75, esteriList, ownerCount: all.length };
  }

  function buildWhatsappMessage(props, owner, est) {
    const f = Number(props.f);
    const p = props.p;
    const mq = String(props.mq || '').replace(/\bmq\.?|\bm²/gi, 'metri quadri');
    const name = owner ? `${owner.nome || ''} ${owner.cognome || ''}`.trim() : '';
    const saluto = name ? `Gentile *${name}*` : 'Gentile Proprietario';
    const valLine = est && est.estMed ? `\n📊 Stima di riferimento zona: da *${formatEur(est.estMin)}* a *${formatEur(est.estMax)}*` : '';
    return [
      `Buongiorno! 👋🏠`,
      `${saluto}, sono *Immobiliare Giancani* di Favara.`,
      ``,
      `Le scrivo per una comunicazione riservata relativa all'immobile sito a *Favara* identificato al:`,
      `📜 *Foglio ${f} · Particella ${p}*${props.s && props.s.length ? ` · Sub ${props.s[0]}` : ''}`,
      `📐 Superficie catastale: *${mq} metri quadri*${valLine}`,
      ``,
      `Abbiamo diversi clienti seriamente interessati nella zona. ✨`,
      `Se stesse valutando una vendita o una *stima gratuita e senza impegno*, risponda pure a questo messaggio o visiti il nostro sito ufficiale:`,
      `🌐 ${AGENCY_URL}`,
      ``,
      `Cordiali saluti,`,
      `⭐ *Immobiliare Giancani*`,
    ].join('\n');
  }

  async function querySitrIdentify(baseUrl, lat, lon) {
    const pad = 0.004;
    const url = `${baseUrl}/identify?geometry=${lon},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=4&mapExtent=${lon - pad},${lat - pad},${lon + pad},${lat + pad}&imageDisplay=600,600,96&returnGeometry=false&f=pjson`;
    const r = await fetch(url);
    if (!r.ok) return [];
    const d = await r.json();
    return d.results || [];
  }

  async function downloadAcquisitionLetterPdf(props, owner, est) {
    const msgPlain = buildWhatsappMessage(props, owner, est)
      .replace(/\*/g, '')
      .replace(/[^\x00-\xFF€•·°–—]/g, '');
    if (window.PDFLib && window.PDFLib.PDFDocument) {
      try {
        const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
        const pdfDoc = await PDFDocument.create();
        const page = pdfDoc.addPage([595.28, 841.89]);
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

        page.drawRectangle({ x: 0, y: 760, width: 595.28, height: 82, color: rgb(0.11, 0.21, 0.36) });
        page.drawText('IMMOBILIARE GIANCANI', { x: 48, y: 798, size: 22, font: fontBold, color: rgb(0.98, 0.75, 0.14) });
        page.drawText('Comunicazione Riservata di Acquisizione — Favara (AG)', { x: 48, y: 776, size: 11, font, color: rgb(1, 1, 1) });

        let y = 710;
        const lines = [];
        for (const para of msgPlain.split('\n')) {
          if (!para.trim()) { lines.push(''); continue; }
          let cur = '';
          for (const w of para.split(' ')) {
            if ((cur + ' ' + w).length > 74) {
              lines.push(cur);
              cur = w;
            } else cur = cur ? `${cur} ${w}` : w;
          }
          if (cur) lines.push(cur);
        }
        for (const line of lines) {
          page.drawText(line, { x: 48, y, size: 12, font: line.includes('Immobiliare Giancani') ? fontBold : font, color: rgb(0.1, 0.14, 0.2) });
          y -= 20;
          if (y < 90) break;
        }
        page.drawLine({ start: { x: 48, y: 72 }, end: { x: 547, y: 72 }, thickness: 1, color: rgb(0.8, 0.84, 0.9) });
        page.drawText('Sito ufficiale: https://www.immobiliaregiancani.it/ — Immobiliare Giancani', { x: 48, y: 50, size: 10, font: fontBold, color: rgb(0.11, 0.21, 0.36) });

        const bytes = await pdfDoc.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Lettera_Immobiliare_Giancani_Fg${Number(props.f)}_P${props.p}.pdf`;
        a.click();
        return true;
      } catch {}
    }
    // Fallback stampa diretta
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(`<pre style="font-family:system-ui;white-space:pre-wrap;padding:30px;max-width:680px;margin:auto;line-height:1.6;">${msgPlain}</pre>`);
      w.document.close();
      w.print();
    }
    return false;
  }

  function compressImageFile(file, maxW = 640, quality = 0.65) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve('');
        img.src = reader.result;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  function syncPinToGoogleSheet(record) {
    const payload = {
      action: 'salva_pallino_mappa_favara',
      sheetId: SHEET_ID,
      tabName: 'MAPPA_SOPRALLUOGHI_FAVARA',
      row: [
        record.ts,
        record.f ? Number(record.f) : '',
        record.p || '',
        record.status || 'da_contattare',
        record.lat,
        record.lon,
        record.note || '',
        record.owner || '',
        record.mq ? `${record.mq} metri quadri` : '',
        `https://www.google.com/maps?q=${record.lat},${record.lon}`,
        'Immobiliare Giancani',
      ],
    };
    return fetch(GAS_SYNC_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    }).then(() => true).catch(() => false);
  }

  function attachProSuite(ctx) {
    let crmStore = loadCrmStore();
    const crmMarkersLayer = L.layerGroup().addTo(ctx.map);
    let prgOverlay = null;
    let prgActive = false;
    let lastNotifiedPinKey = '';

    function renderCrmMarkers() {
      crmMarkersLayer.clearLayers();
      for (const [k, rec] of Object.entries(crmStore)) {
        if (!rec || rec.lat == null || rec.lon == null) continue;
        const st = CRM_STATES[rec.status] || CRM_STATES.da_contattare;
        const mk = L.marker([rec.lat, rec.lon], {
          icon: L.divIcon({
            className: '',
            html: `<div class="gm-crm-pin" style="background:${st.color};" title="${ctx.esc(st.label)}${rec.note ? ': ' + ctx.esc(rec.note) : ''}">${st.icon}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
        }).addTo(crmMarkersLayer);
        mk.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (rec.f && rec.p) ctx.locateAndOpenParcel(rec.f, rec.p, '', true);
          else openSavedPinModal(k);
        });
      }
      const cnt = ctx.$('#gmCntSavedPins');
      if (cnt) cnt.textContent = String(Object.keys(crmStore).length);
    }

    function updatePrgOverlay() {
      if (!prgActive) {
        if (prgOverlay) { ctx.map.removeLayer(prgOverlay); prgOverlay = null; }
        return;
      }
      const b = ctx.map.getBounds();
      const sz = ctx.map.getSize();
      const w = Math.max(300, Math.min(1200, Math.round(sz.x)));
      const h = Math.max(300, Math.min(1000, Math.round(sz.y)));
      const bbox = `${b.getWest().toFixed(6)},${b.getSouth().toFixed(6)},${b.getEast().toFixed(6)},${b.getNorth().toFixed(6)}`;
      const url = `${SITR_PRG_URL}/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=${w},${h}&layers=show:4&format=png32&transparent=true&f=image`;
      if (prgOverlay) ctx.map.removeLayer(prgOverlay);
      prgOverlay = L.imageOverlay(url, [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]], {
        opacity: 0.62,
        interactive: false,
      }).addTo(ctx.map);
    }

    ctx.map.on('moveend zoomend', () => {
      if (prgActive) updatePrgOverlay();
    });

    function togglePrgOverlay() {
      prgActive = !prgActive;
      const chip = ctx.$('#gmChipPrgLive');
      if (chip) {
        chip.classList.toggle('on-amber', prgActive);
        chip.textContent = prgActive ? '🏗️ PRG Zona Live: ON' : '🏗️ PRG Zona Live';
      }
      if (prgActive) {
        ctx.showToast?.('🏗️ PRG Zonizzazione Live attivo (solo zona visibile, 0 MB in app!)');
      }
      updatePrgOverlay();
    }

    function checkProximityAlert(lat, lon) {
      for (const [k, rec] of Object.entries(crmStore)) {
        if (!rec || rec.status === 'escludi' || rec.status === 'incarico') continue;
        const d = Math.hypot((lat - rec.lat) * 111320, (lon - rec.lon) * 88500);
        if (d <= 65 && lastNotifiedPinKey !== k) {
          lastNotifiedPinKey = k;
          const st = CRM_STATES[rec.status] || CRM_STATES.da_contattare;
          ctx.showToast?.(`🔔 Sei vicino a ${rec.f ? 'Fg.' + Number(rec.f) + ' P.' + rec.p : 'Pallino salvato'} (${st.icon} ${st.label})!`);
          break;
        }
      }
    }

    async function saveCurrentPin(key, rec, syncRemote = true) {
      crmStore[key] = { ...crmStore[key], ...rec, ts: new Date().toISOString() };
      saveCrmStore(crmStore);
      renderCrmMarkers();
      let synced = false;
      if (syncRemote) synced = await syncPinToGoogleSheet(crmStore[key]);
      return synced;
    }

    function openSavedPinsListPanel() {
      const entries = Object.entries(crmStore).sort((a, b) => String(b[1].ts || '').localeCompare(String(a[1].ts || '')));
      let html = `
        <div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;">
          <div class="gm-card-title"><span>📌 I Miei Pallini &amp; Sopralluoghi (${entries.length})</span><span class="gm-badge gm-badge-blue">CRM</span></div>
          <div style="font-size:11px;color:#1e3a8a;">Ogni pallino salvato resta memorizzato per sempre qui e viene inviato al tuo <strong>Google Sheet</strong>. Clicca un pallino per centrare la mappa esatta!</div>
          <div class="gm-actions">
            <a class="gm-act-btn" href="${SHEET_URL}" target="_blank" rel="noopener">📊 Apri Google Sheet</a>
            <button type="button" class="gm-act-btn gm-btn-gold" id="gmExportPinsCsvBtn">💾 Esporta CSV Pallini</button>
          </div>
        </div>
      `;
      if (!entries.length) {
        html += `<div class="gm-card" style="color:#64748b;">Non hai ancora salvato nessun pallino. Apri una particella e scegli lo stato CRM o premi <strong>📸 Foto / Nota / Salva Pallino</strong>!</div>`;
      } else {
        for (const [k, rec] of entries) {
          const st = CRM_STATES[rec.status] || CRM_STATES.da_contattare;
          html += `
            <div class="gm-card" style="border-left:4px solid ${st.color};cursor:pointer;" data-center-pin="${ctx.esc(k)}">
              <div class="gm-card-title">
                <span>${st.icon} ${rec.f ? `Fg. ${Number(rec.f)} · Part. ${ctx.esc(rec.p)}` : 'Pallino GPS'}</span>
                <span class="gm-badge" style="background:${st.bg};color:${st.color};">${ctx.esc(st.label)}</span>
              </div>
              ${rec.owner ? `<div style="font-size:11px;"><strong>Proprietario:</strong> ${ctx.esc(rec.owner)}</div>` : ''}
              ${rec.note ? `<div style="font-size:11px;color:#334155;">📝 ${ctx.esc(rec.note)}</div>` : ''}
              ${rec.photo ? `<img src="${rec.photo}" alt="Foto immobile" style="width:100%;max-height:120px;object-fit:cover;border-radius:8px;margin-top:5px;">` : ''}
              <div style="font-size:10px;color:#64748b;margin-top:3px;">${ctx.esc(String(rec.ts || '').slice(0, 16).replace('T', ' '))}</div>
            </div>
          `;
        }
      }
      html += `<div class="gm-brand-footer">— Immobiliare Giancani</div>`;
      ctx.openPanel(`📌 Pallini Salvati (${entries.length})`, html);
      const pb = ctx.$('#gmPanelBody');
      if (!pb) return;
      pb.querySelectorAll('[data-center-pin]').forEach((el) => {
        el.onclick = () => {
          const rec = crmStore[el.dataset.centerPin];
          if (!rec) return;
          ctx.map.setView([rec.lat, rec.lon], 19);
          if (rec.f && rec.p) ctx.locateAndOpenParcel(rec.f, rec.p, '', true);
          else openSavedPinModal(el.dataset.centerPin);
        };
      });
      const expBtn = pb.querySelector('#gmExportPinsCsvBtn');
      if (expBtn) {
        expBtn.onclick = () => {
          const rows = ['data;foglio;particella;stato;lat;lon;proprietario;superficie;note;link_maps'];
          for (const rec of Object.values(crmStore)) {
            rows.push([rec.ts, rec.f, rec.p, rec.status, rec.lat, rec.lon, rec.owner || '', rec.mq ? `${rec.mq} metri quadri` : '', rec.note || '', `https://www.google.com/maps?q=${rec.lat},${rec.lon}`].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'));
          }
          const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `pallini_sopralluoghi_favara_${new Date().toISOString().slice(0, 10)}.csv`;
          a.click();
        };
      }
    }

    function openSavedPinModal(key) {
      const rec = crmStore[key];
      if (!rec) return;
      const st = CRM_STATES[rec.status] || CRM_STATES.da_contattare;
      ctx.openPanel(`📌 Pallino Salvato`, `
        <div class="gm-card" style="border-left:4px solid ${st.color};">
          <div class="gm-card-title"><span>${st.icon} ${ctx.esc(st.label)}</span></div>
          ${rec.note ? `<div style="margin:5px 0;">📝 ${ctx.esc(rec.note)}</div>` : ''}
          ${rec.photo ? `<img src="${rec.photo}" alt="Foto" style="width:100%;border-radius:8px;margin-top:6px;">` : ''}
          <div class="gm-actions" style="margin-top:7px;">
            <a class="gm-act-btn gm-act-gmaps" href="https://www.google.com/maps/dir/?api=1&destination=${rec.lat},${rec.lon}" target="_blank" rel="noopener">🧭 Vai lì</a>
            <button type="button" class="gm-act-btn" style="color:#991b1b;background:#fee2e2;" id="gmDelPinBtn">🗑️ Elimina</button>
          </div>
        </div>
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `);
      const db = ctx.$('#gmPanelBody')?.querySelector('#gmDelPinBtn');
      if (db) {
        db.onclick = () => { delete crmStore[key]; saveCrmStore(crmStore); renderCrmMarkers(); openSavedPinsListPanel(); };
      }
    }

    async function openPrgCheckPanel(props, lat, lon) {
      ctx.openPanel(`🏗️ PRG & Vincoli — Fg.${Number(props.f)} P.${props.p}`, `
        <div class="gm-card">⏳ Interrogazione in tempo reale di <strong>SITR Regione Siciliana</strong> (PRG, Piano Paesaggistico e Rischio PAI) solo per questo immobile...</div>
      `);
      if (!prgActive) togglePrgOverlay();
      try {
        const [prgRes, paesRes, geoRes, idrRes] = await Promise.all([
          querySitrIdentify(SITR_PRG_URL, lat, lon).catch(() => []),
          querySitrIdentify(SITR_PAES_URL, lat, lon).catch(() => []),
          querySitrIdentify(SITR_PAI_GEO, lat, lon).catch(() => []),
          querySitrIdentify(SITR_PAI_IDR, lat, lon).catch(() => []),
        ]);

        const prgFirst = prgRes[0]?.attributes || null;
        const paesFirst = paesRes[0]?.attributes || null;
        const geoRisk = geoRes[0]?.attributes || null;
        const idrRisk = idrRes[0]?.attributes || null;

        ctx.openPanel(`🏗️ PRG & Vincoli — Fg.${Number(props.f)} P.${props.p}`, `
          <div class="gm-card" style="background:#eff6ff;border-color:#3b82f6;">
            <div class="gm-card-title"><span>🏗️ Zonizzazione PRG (Favara)</span><span class="gm-badge gm-badge-blue">LIVE SITR</span></div>
            ${prgFirst
              ? `<div style="font-size:12.5px;line-height:1.5;">
                  <div><strong>Destinazione:</strong> ${ctx.esc(prgFirst['Destinazione'] || prgFirst['Omog. provinciale'] || 'n/d')}</div>
                  <div><strong>Classificazione:</strong> ${ctx.esc(prgFirst['Omog. comunale'] || prgFirst['Omog. regionale'] || 'n/d')}</div>
                  <div style="font-size:10.5px;color:#475569;">Strumento: ${ctx.esc(prgFirst['Strum.Urb.'] || 'PRG')} (${ctx.esc(prgFirst['Stum. Urb. data approvazione'] || '')})</div>
                </div>`
              : `<div style="font-size:11.5px;color:#475569;">Nessun poligono PRG restituito esattamente su questo punto. Apri le tavole ufficiali qui sotto.</div>`}
          </div>
          <div class="gm-card">
            <div class="gm-card-title"><span>🌿 Piano Paesaggistico Agrigento</span></div>
            ${paesFirst
              ? `<div style="font-size:11.5px;"><strong>${ctx.esc(paesFirst['Paesaggio locale'] || '')}</strong> — ${ctx.esc(paesFirst['Nome'] || '')} (Ambito ${ctx.esc(paesFirst['Ambito'] || '')})</div>`
              : `<div style="font-size:11px;color:#64748b;">Nessun vincolo paesaggistico specifico rilevato qui.</div>`}
          </div>
          <div class="gm-card" style="background:${(geoRisk || idrRisk) ? '#fef2f2' : '#f0fdf4'};border-color:${(geoRisk || idrRisk) ? '#ef4444' : '#22c55e'};">
            <div class="gm-card-title"><span>⚠️ Rischio Idrogeologico (PAI Sicilia)</span></div>
            <div style="font-size:11.5px;">
              <div><strong>Geomorfologia (frane):</strong> ${geoRisk ? '⚠️ ' + ctx.esc(JSON.stringify(geoRisk).slice(0, 110)) : '✅ Nessuna pericolosità segnalata'}</div>
              <div><strong>Idraulica (esondazioni):</strong> ${idrRisk ? '⚠️ ' + ctx.esc(JSON.stringify(idrRisk).slice(0, 110)) : '✅ Nessuna pericolosità segnalata'}</div>
            </div>
          </div>
          <div class="gm-card" style="background:#fffbeb;border-color:#f59e0b;font-size:10.5px;color:#78350f;">
            <strong>Archivio su Google Drive (0 MB nell'app):</strong>
            <div class="gm-actions" style="margin-top:5px;">
              <a class="gm-act-btn" href="${PRG_DRIVE_PNG}" target="_blank" rel="noopener">🗺️ Panoramica PRG (Drive)</a>
              <a class="gm-act-btn" href="${PRG_DRIVE_JSON}" target="_blank" rel="noopener">📄 Indice PRG (Drive)</a>
              <a class="gm-act-btn" href="${SITR_ARCHIVE_URL}" target="_blank" rel="noopener">🏛️ Archivio SITR Favara</a>
            </div>
            <div style="margin-top:5px;">Nota: verifica sempre il CDU aggiornato presso l'Ufficio Urbanistica / SUE del Comune di Favara (PRG DDG n.4/2019).</div>
          </div>
          <div class="gm-brand-footer">— Immobiliare Giancani</div>
        `);
      } catch (err) {
        ctx.openPanel('⚠️ PRG Live', `<div class="gm-card">Errore di rete verso SITR Sicilia: ${ctx.esc(err.message)}</div>`);
      }
    }

    function buildParcelProBlockHtml(props, ownerList, parcelType) {
      const key = `${props.f}_${props.p}`;
      const rec = crmStore[key] || {};
      const st = CRM_STATES[rec.status] || CRM_STATES.da_contattare;
      const est = estimateParcelValue(props, parcelType);
      const opps = parcelOpportunities(props);
      const firstOw = ownerList && ownerList[0] ? ownerList[0] : null;
      const waMsg = buildWhatsappMessage(props, firstOw, est);
      const waUrl = `https://wa.me/${firstOw?.tel1 ? '39' + firstOw.tel1.replace(/\D/g, '').replace(/^39/, '') : ''}?text=${encodeURIComponent(waMsg)}`;

      return `
        <div class="gm-card" style="background:linear-gradient(135deg,#f0fdf4,#ecfdf5);border:1.5px solid #16a34a;">
          <div class="gm-card-title">
            <span style="color:#166534;">🟢 Stima OMI Favara</span>
            <span class="gm-badge gm-badge-green">${est.medUnit} €/metro quadro</span>
          </div>
          <div style="font-size:10.5px;color:#14532d;">${ctx.esc(est.zoneName)}</div>
          ${est.estMed ? `<div style="font-size:12.5px;font-weight:900;color:#052e16;margin-top:3px;">${formatEur(est.estMin)} – ${formatEur(est.estMax)} <span style="font-size:10.5px;font-weight:700;color:#15803d;">(medio ${formatEur(est.estMed)})</span></div>` : ''}
          ${(opps.gt3 || opps.hasEstero || opps.hasOver75) ? `
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;">
              ${opps.gt3 ? `<span class="gm-badge gm-badge-amber">👨‍👩‍👧‍👦 Eredità (${opps.ownerCount} propr.)</span>` : ''}
              ${opps.hasEstero ? `<span class="gm-badge gm-badge-blue">🌍 Estero (${ctx.esc(opps.esteriList.join(', '))})</span>` : ''}
              ${opps.hasOver75 ? `<span class="gm-badge gm-badge-red">🎂 Over 75</span>` : ''}
            </div>
          ` : ''}
        </div>

        <div class="gm-card" style="border-left:4px solid ${st.color};background:#f8fafc;">
          <div class="gm-card-title">
            <span>🚦 Stato Acquisizione &amp; Pallino</span>
            <span class="gm-badge" style="background:${st.bg};color:${st.color};">${st.icon} ${ctx.esc(st.label)}</span>
          </div>
          <div class="gm-crm-row">
            ${Object.entries(CRM_STATES).map(([sk, sv]) => `
              <button type="button" class="gm-crm-btn ${rec.status === sk ? 'active' : ''}" style="${rec.status === sk ? `border-color:${sv.color};background:${sv.bg};color:${sv.color};` : ''}" data-set-crm="${sk}" title="${ctx.esc(sv.label)}">${sv.icon}</button>
            `).join('')}
          </div>
          <div style="display:flex;gap:5px;margin-top:6px;">
            <input id="gmProNoteInp" type="text" placeholder="Nota sopralluogo (o tocca 🎤)..." value="${ctx.esc(rec.note || '')}" style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;">
            <button type="button" class="gm-act-btn" id="gmProVoiceBtn" title="Detta nota vocale in italiano">🎤</button>
            <label class="gm-act-btn" title="Scatta o scegli foto della facciata" style="cursor:pointer;">
              📸
              <input id="gmProPhotoInp" type="file" accept="image/*" capture="environment" style="display:none;">
            </label>
          </div>
          ${rec.photo ? `<img id="gmProPhotoPrev" src="${rec.photo}" alt="Foto facciata" style="width:100%;max-height:110px;object-fit:cover;border-radius:8px;margin-top:5px;">` : '<img id="gmProPhotoPrev" style="display:none;width:100%;max-height:110px;object-fit:cover;border-radius:8px;margin-top:5px;">'}
          <div class="gm-actions" style="margin-top:6px;">
            <button type="button" class="gm-act-btn" style="background:#0f172a;color:#fef08a;font-weight:900;flex:1;justify-content:center;" id="gmProSavePinBtn">📍 Centra &amp; Salva Pallino (Sheet)</button>
            <button type="button" class="gm-act-btn" style="background:#eff6ff;color:#1e3a8a;border-color:#60a5fa;font-weight:800;" id="gmProPrgBtn">🏗️ PRG &amp; PAI</button>
          </div>
          <div class="gm-actions" style="margin-top:5px;">
            <a class="gm-act-btn gm-act-wa" style="flex:1;justify-content:center;font-weight:900;" href="${waUrl}" target="_blank" rel="noopener">💬 WhatsApp Acquisizione</a>
            <button type="button" class="gm-act-btn" style="flex:1;justify-content:center;background:#fef3c7;color:#78350f;border-color:#f59e0b;font-weight:800;" id="gmProLetterPdfBtn">🖨️ Lettera PDF</button>
          </div>
        </div>
      `;
    }

    function bindParcelProEvents(props, ownerList, parcelType) {
      const pb = ctx.$('#gmPanelBody');
      if (!pb) return;
      const key = `${props.f}_${props.p}`;
      const lat = props.lat ?? 37.3175;
      const lon = props.lon ?? 13.6612;
      const firstOw = ownerList && ownerList[0] ? ownerList[0] : null;
      const ownerLabel = firstOw ? `${firstOw.cognome || ''} ${firstOw.nome || ''}`.trim() : '';
      const est = estimateParcelValue(props, parcelType);
      let stagedPhoto = crmStore[key]?.photo || '';

      pb.querySelectorAll('[data-set-crm]').forEach((btn) => {
        btn.onclick = async () => {
          const stKey = btn.dataset.setCrm;
          const note = pb.querySelector('#gmProNoteInp')?.value.trim() || crmStore[key]?.note || '';
          await saveCurrentPin(key, { f: props.f, p: props.p, lat, lon, status: stKey, note, photo: stagedPhoto, owner: ownerLabel, mq: props.mq }, false);
          ctx.showToast?.(`🚦 Stato aggiornato: ${CRM_STATES[stKey].icon} ${CRM_STATES[stKey].label}`);
          pb.querySelectorAll('[data-set-crm]').forEach((b) => {
            const active = b.dataset.setCrm === stKey;
            b.classList.toggle('active', active);
          });
        };
      });

      const voiceBtn = pb.querySelector('#gmProVoiceBtn');
      if (voiceBtn) {
        voiceBtn.onclick = () => {
          const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!SR) { ctx.showToast?.('🎤 Dettatura vocale non supportata su questo browser'); return; }
          const rec = new SR();
          rec.lang = 'it-IT';
          voiceBtn.textContent = '🔴';
          rec.onresult = (e) => {
            const txt = e.results?.[0]?.[0]?.transcript || '';
            const inp = pb.querySelector('#gmProNoteInp');
            if (inp && txt) inp.value = (inp.value ? inp.value + ' ' : '') + txt;
          };
          rec.onend = () => { voiceBtn.textContent = '🎤'; };
          rec.start();
        };
      }

      const photoInp = pb.querySelector('#gmProPhotoInp');
      if (photoInp) {
        photoInp.onchange = async (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          stagedPhoto = await compressImageFile(file);
          const prev = pb.querySelector('#gmProPhotoPrev');
          if (prev && stagedPhoto) { prev.src = stagedPhoto; prev.style.display = 'block'; }
        };
      }

      const savePinBtn = pb.querySelector('#gmProSavePinBtn');
      if (savePinBtn) {
        savePinBtn.onclick = async () => {
          savePinBtn.textContent = '⏳ Salvataggio...';
          const note = pb.querySelector('#gmProNoteInp')?.value.trim() || '';
          const status = crmStore[key]?.status || 'da_contattare';
          await saveCurrentPin(key, { f: props.f, p: props.p, lat, lon, status, note, photo: stagedPhoto, owner: ownerLabel, mq: props.mq }, true);
          ctx.map.setView([lat, lon], 19);
          savePinBtn.textContent = '✅ Salvato + Inviato a Sheet!';
          setTimeout(() => { savePinBtn.textContent = '📍 Centra & Salva Pallino (Sheet)'; }, 2200);
        };
      }

      const prgBtn = pb.querySelector('#gmProPrgBtn');
      if (prgBtn) prgBtn.onclick = () => openPrgCheckPanel(props, lat, lon);

      const pdfBtn = pb.querySelector('#gmProLetterPdfBtn');
      if (pdfBtn) pdfBtn.onclick = () => downloadAcquisitionLetterPdf(props, firstOw, est);
    }

    async function cacheVisibleFogliOffline(loadedFoglioCodes) {
      if (!('caches' in window)) { ctx.showToast?.('Cache offline non supportata'); return; }
      const codes = [...loadedFoglioCodes];
      if (!codes.length) { ctx.showToast?.('Zooma su una zona di Favara prima di salvarla offline'); return; }
      const cache = await caches.open(OFFLINE_CACHE);
      let ok = 0;
      for (const fg of codes) {
        try {
          const url = `${ctx.dataBase}/favara_fogli_tiles/foglio_${String(fg).padStart(4, '0')}.geojson`;
          const resp = await fetch(url);
          if (resp.ok) { await cache.put(url, resp); ok++; }
        } catch {}
      }
      ctx.showToast?.(`📥 Salvati offline ${ok} fogli catastali per le zone senza segnale!`);
    }

    renderCrmMarkers();
    return {
      getCrmStatus: (f, p) => crmStore[`${f}_${p}`]?.status || '',
      getCrmColor: (f, p) => {
        const s = crmStore[`${f}_${p}`]?.status;
        return s && CRM_STATES[s] ? CRM_STATES[s].color : '';
      },
      togglePrgOverlay,
      openSavedPinsListPanel,
      checkProximityAlert,
      buildParcelProBlockHtml,
      bindParcelProEvents,
      cacheVisibleFogliOffline,
      parcelOpportunities,
      evaluateListingPrice,
      CRM_STATES,
    };
  }

  window.FavaraProSuite = {
    attachProSuite,
    evaluateListingPrice,
    estimateParcelValue,
    parcelOpportunities,
    CRM_STATES,
  };
})();
