/**
 * Modulo GPS Sul Posto + Selezione Multi-Particella (Ollama Locale + Verifica Orchestratore)
 * — Immobiliare Giancani
 */
(function () {
  function setupOnSiteGps(ctx) {
    let gpsMarker = null;
    let gpsCircle = null;
    let watchId = null;
    let liveFollow = false;
    let lastTs = 0;
    let lastLat = 0;
    let lastLon = 0;

    let silentStartMode = false;

    function isNearFavara(lat, lon) {
      // Copre l'intera provincia di Agrigento incluse Lampedusa e Linosa + Sicilia
      return lat >= 35.35 && lat <= 38.40 && lon >= 12.20 && lon <= 15.80;
    }

    async function onFix(lat, lon, acc, isLive) {
      if (!isFinite(lat) || !isFinite(lon)) return;
      const radius = Math.max(Number(acc || 12), 6);
      if (!gpsCircle) {
        gpsCircle = L.circle([lat, lon], {
          radius,
          color: '#2563eb',
          weight: 1.6,
          fillColor: '#3b82f6',
          fillOpacity: 0.16,
        }).addTo(ctx.map);
      } else {
        gpsCircle.setLatLng([lat, lon]).setRadius(radius);
      }

      if (!gpsMarker) {
        gpsMarker = L.marker([lat, lon], {
          icon: L.divIcon({
            className: '',
            html: '<div class="gm-gps-dot" title="La tua posizione attuale sul posto"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        }).addTo(ctx.map);
      } else {
        gpsMarker.setLatLng([lat, lon]);
      }

      if (silentStartMode && !isNearFavara(lat, lon)) {
        silentStartMode = false;
        ctx.showToast?.('📍 GPS rilevato fuori Favara — mappa centrata su Favara');
        return;
      }
      silentStartMode = false;

      ctx.map.setView([lat, lon], Math.max(ctx.map.getZoom(), 18));
      ctx.onGpsMoved?.(lat, lon);

      const movedEnough = Math.hypot(lat - lastLat, lon - lastLon) > 0.00005;
      if (!isLive || (Date.now() - lastTs > 4000 && movedEnough)) {
        lastTs = Date.now();
        lastLat = lat;
        lastLon = lon;
        const header = isLive
          ? `🛰️ Sei QUI sul posto — Seguimi LIVE (±${Math.round(radius)} metri)`
          : `📍 Sei QUI sul posto (±${Math.round(radius)} metri)`;
        await ctx.showPinPanel(lat, lon, header);
      }
    }

    window.__onNativeGpsUpdate = (d) => {
      if (!d) return;
      if (!d.ok) {
        if (silentStartMode) {
          silentStartMode = false;
          ctx.showToast?.('🎯 Mappa centrata su Favara (attiva GPS per partire dalla tua posizione)');
          return;
        }
        ctx.openPanel(
          '⚠️ Posizione GPS Sul Posto',
          `<div class="gm-card">${ctx.esc(d.error || 'Attiva il GPS sul telefono e consenti la posizione all\'app.')}</div><div class="gm-brand-footer">— Immobiliare Giancani</div>`
        );
        return;
      }
      onFix(Number(d.lat), Number(d.lon), Number(d.acc || 12), Boolean(d.live));
    };

    function silentAutoLocateOnStart() {
      silentStartMode = true;
      ctx.showToast?.('📍 Ricerca posizione GPS sul posto...');
      const hasNative = Boolean(window.GiancaniNative && window.GiancaniNative.requestGpsOnSite);
      if (hasNative) {
        try {
          if (!window.GiancaniNative.hasLocationPermission || window.GiancaniNative.hasLocationPermission()) {
            window.GiancaniNative.requestGpsOnSite(false);
            return;
          }
        } catch {}
      }
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => onFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false),
          () => {
            silentStartMode = false;
            ctx.showToast?.('🎯 Favara — tocca 📍 per centrarti sul posto');
          },
          { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 }
        );
      } else {
        silentStartMode = false;
      }
    }

    function locateOnce() {
      ctx.openPanel(
        '📍 Rilevazione Posizione Sul Posto...',
        '<div class="gm-card">⏳ Lettura GPS ad alta precisione in corso per caricare tutti i dati dell\'immobile dove ti trovi...</div><div class="gm-brand-footer">— Immobiliare Giancani</div>'
      );
      const hasNative = Boolean(window.GiancaniNative && window.GiancaniNative.requestGpsOnSite);
      if (hasNative) {
        try { window.GiancaniNative.requestGpsOnSite(false); } catch (e) {
          window.__onNativeGpsUpdate({ ok: false, error: String(e) });
        }
        return;
      }
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => onFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false),
          (err) => {
            if (!hasNative) {
              window.__onNativeGpsUpdate({ ok: false, error: err.message || 'Permesso GPS negato o segnale assente.' });
            }
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
        );
      } else if (!hasNative) {
        window.__onNativeGpsUpdate({ ok: false, error: 'Geolocalizzazione non supportata su questo browser.' });
      }
    }

    function toggleLive() {
      liveFollow = !liveFollow;
      const chip = ctx.$('#gmChipGpsLive');
      if (chip) {
        chip.classList.toggle('active-gps-live', liveFollow);
        chip.textContent = liveFollow ? '🛰️ Seguimi LIVE: ON' : '🛰️ Seguimi LIVE';
      }
      const hasNative = Boolean(window.GiancaniNative && window.GiancaniNative.requestGpsOnSite);
      if (liveFollow) {
        if (hasNative) {
          try { window.GiancaniNative.requestGpsOnSite(true); } catch {}
        } else if (navigator.geolocation) {
          watchId = navigator.geolocation.watchPosition(
            (pos) => onFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true),
            () => {},
            { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
          );
        }
      } else {
        if (hasNative) {
          try { window.GiancaniNative.stopGpsOnSite(); } catch {}
        }
        if (watchId != null && navigator.geolocation) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
      }
    }

    const btnNow = ctx.$('#gmBtnGpsNow');
    if (btnNow) btnNow.onclick = locateOnce;
    const chipLive = ctx.$('#gmChipGpsLive');
    if (chipLive) chipLive.onclick = toggleLive;

    return { locateOnce, toggleLive, silentAutoLocateOnStart };
  }

  function setupMultiParcelSelector(ctx) {
    const multiGroup = L.layerGroup().addTo(ctx.map);
    const selected = new Map(); // "f_p" -> { props, geom }

    function redraw() {
      multiGroup.clearLayers();
      for (const { geom } of selected.values()) {
        if (geom) {
          L.geoJSON(
            { type: 'Feature', geometry: geom, properties: {} },
            { style: { color: '#7c3aed', weight: 3.5, fillColor: '#c084fc', fillOpacity: 0.44 } }
          ).addTo(multiGroup);
        }
      }
      const cntEl = ctx.$('#gmCntMulti');
      if (cntEl) cntEl.textContent = String(selected.size);
    }

    function renderMultiPanel() {
      if (selected.size === 0) {
        ctx.openPanel(
          '✅ Selezione Più Particelle',
          `<div class="gm-card" style="background:#f5f3ff;border-color:#8b5cf6;">
            <div class="gm-card-title"><span>✅ Come selezionare più particelle</span></div>
            <div style="font-size:11.5px;line-height:1.5;color:#3b0764;">
              Tocca direttamente sulla mappa (o sui <strong>numeri particella</strong>) tutti i terreni o fabbricati che vuoi unire: resteranno evidenziati in viola e qui vedrai <strong>la somma totale in metri quadri</strong> e <strong>tutti i proprietari e telefoni insieme</strong>!
            </div>
          </div>
          <div class="gm-brand-footer">— Immobiliare Giancani</div>`
        );
        return;
      }

      let totMq = 0;
      let totOwners = 0;
      const reportLines = ['📋 RIEPILOGO MULTI-PARTICELLA FAVARA (D514)'];

      for (const { props } of selected.values()) {
        totMq += Number(props.mq || 0);
        const ows = props.ow || [];
        totOwners += ows.length;
        const owNames = ows.map((o) => `${o.cognome || ''} ${o.nome || ''}${o.tel1 ? ' (' + o.tel1 + ')' : ''}`.trim()).join(', ');
        reportLines.push(`• Fg. ${Number(props.f)} Part. ${props.p} — ${ctx.normMq(props.mq)} metri quadri${owNames ? ' | Propr.: ' + owNames : ''}`);
      }
      reportLines.push(`📐 Superficie Totale: ${ctx.formatAreaMq(totMq)} (${selected.size} particelle)`);
      reportLines.push('— Immobiliare Giancani');
      const reportTxt = reportLines.join('\n');
      const tgUrl = `https://t.me/share/url?url=${encodeURIComponent('https://www.immobiliaregiancani.it')}&text=${encodeURIComponent(reportTxt)}`;
      const waUrl = `https://wa.me/?text=${encodeURIComponent(reportTxt)}`;

      let cardsHtml = '';
      for (const [key, { props }] of selected.entries()) {
        const ows = props.ow || [];
        const ownersHtml = ows.length
          ? ows.map((o) => `
              <div style="padding:4px 6px;background:#f8fafc;border-radius:6px;margin-top:4px;font-size:11px;">
                <strong>${ctx.esc((o.cognome || '') + ' ' + (o.nome || ''))}</strong>
                ${o.dob ? ` · Nato/a: ${ctx.esc(o.dob)}` : ''}
                ${o.cf ? `<br><code>${ctx.esc(o.cf)}</code>` : ''}
                ${o.tel1 ? `<br><a href="tel:${ctx.esc(o.tel1)}" style="color:#047857;font-weight:800;text-decoration:none;">📞 ${ctx.esc(o.tel1)}</a>` : ''}
              </div>
            `).join('')
          : '<div style="font-size:10.5px;color:#64748b;margin-top:3px;">Nessun intestatario pubblico ancora associato</div>';

        cardsHtml += `
          <div class="gm-card" style="border-left:4px solid #7c3aed;">
            <div class="gm-card-title">
              <span>📜 Fg. ${Number(props.f)} · Part. ${ctx.esc(props.p)}</span>
              <span class="gm-badge gm-badge-green">${ctx.normMq(props.mq)} metri quadri</span>
            </div>
            ${ownersHtml}
            <div class="gm-actions" style="margin-top:6px;">
              <button type="button" class="gm-act-btn" data-multi-open="${ctx.esc(key)}">🔍 Scheda &amp; Telefoni</button>
              <a class="gm-act-btn" style="background:#1d4ed8;color:#fff;border-color:#1e3a8a;" href="https://www.agenziaentrate.gov.it/portale/area-riservata" target="_blank" rel="noopener">🏛️ Visura AdE</a>
              <button type="button" class="gm-act-btn" style="color:#991b1b;border-color:#fca5a5;background:#fef2f2;" data-multi-rem="${ctx.esc(key)}">✕ Rimuovi</button>
            </div>
          </div>
        `;
      }

      const html = `
        <div class="gm-card" style="background:linear-gradient(135deg,#f5f3ff,#ede9fe);border:1.5px solid #8b5cf6;">
          <div class="gm-card-title">
            <span style="color:#5b21b6;">✅ ${selected.size} Particelle Selezionate</span>
            <span class="gm-badge gm-badge-blue">${totOwners} intestatari</span>
          </div>
          <div style="font-size:15px;font-weight:900;color:#1e1b4b;margin:3px 0;">${ctx.esc(ctx.formatAreaMq(totMq))}</div>
          <div class="gm-actions">
            <a class="gm-act-btn gm-act-tg" href="${tgUrl}" target="_blank" rel="noopener">✈️ Invia Riepilogo TG</a>
            <a class="gm-act-btn gm-act-wa" href="${waUrl}" target="_blank" rel="noopener">💬 WhatsApp</a>
            <button type="button" class="gm-act-btn" id="gmMultiCopyBtn">📋 Copia</button>
            <button type="button" class="gm-act-btn" id="gmMultiClearAll" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;">🧹 Svuota</button>
          </div>
        </div>
        ${cardsHtml}
        <div class="gm-brand-footer">— Immobiliare Giancani</div>
      `;

      ctx.openPanel(`✅ ${selected.size} Particelle (${ctx.formatAreaMq(totMq)})`, html);

      const panelBody = ctx.$('#gmPanelBody');
      if (!panelBody) return;
      const clearBtn = panelBody.querySelector('#gmMultiClearAll');
      if (clearBtn) {
        clearBtn.onclick = () => { selected.clear(); redraw(); renderMultiPanel(); };
      }
      const copyBtn = panelBody.querySelector('#gmMultiCopyBtn');
      if (copyBtn) {
        copyBtn.onclick = () => {
          navigator.clipboard?.writeText(reportTxt).catch(() => {});
          copyBtn.textContent = '✅ Copiato!';
          setTimeout(() => { copyBtn.textContent = '📋 Copia'; }, 1500);
        };
      }
      panelBody.querySelectorAll('[data-multi-rem]').forEach((b) => {
        b.onclick = () => {
          selected.delete(b.dataset.multiRem);
          redraw();
          renderMultiPanel();
        };
      });
      panelBody.querySelectorAll('[data-multi-open]').forEach((b) => {
        b.onclick = () => {
          const [f, p] = b.dataset.multiOpen.split('_');
          ctx.locateAndOpenParcel(f, p, '', true);
        };
      });
    }

    function toggleParcel(props, geom) {
      if (!props) return;
      const key = `${props.f}_${props.p}`;
      if (selected.has(key)) selected.delete(key);
      else selected.set(key, { props, geom });
      redraw();
      renderMultiPanel();
    }

    return {
      toggleParcel,
      renderMultiPanel,
      isSelected: (f, p) => selected.has(`${f}_${p}`),
      count: () => selected.size,
    };
  }

  window.attachFavaraOnSiteAndMulti = function (ctx) {
    return {
      gps: setupOnSiteGps(ctx),
      multi: setupMultiParcelSelector(ctx),
    };
  };
})();
