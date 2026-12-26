/* ============================================================================
 * 📡 XML & PORTALI MONDIALI VIEWER (Locale Android + Live Fallback)
 * Immobiliare Giancani
 * ============================================================================ */
(function () {
  const FEEDS = [
    { id: 'trovit', label: 'Feed Trovit XML', file: './data/feed-trovit.xml', live: 'https://www.immobiliaregiancani.it/feed-trovit.xml', tag: 'ad' },
    { id: 'kyero', label: 'Feed Kyero XML', file: './data/feed-kyero.xml', live: 'https://www.immobiliaregiancani.it/feed-kyero.xml', tag: 'property' },
    { id: 'openimmo', label: 'Feed OpenImmo XML', file: './data/feed-openimmo.xml', live: 'https://www.immobiliaregiancani.it/feed-openimmo.xml', tag: 'immobilie' },
    { id: 'caasa', label: 'Sitemap Caasa XML', file: './data/sitemap-caasa.xml', live: 'https://www.immobiliaregiancani.it/sitemap-caasa.xml', tag: 'url' }
  ];

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function fetchLocalOrLive(localUrl, liveUrl) {
    try {
      const r = await fetch(localUrl + '?t=' + Date.now());
      if (r.ok) return await r.text();
    } catch (_) {}
    if (liveUrl) {
      const r2 = await fetch(liveUrl + '?t=' + Date.now());
      if (r2.ok) return await r2.text();
    }
    throw new Error('Impossibile caricare ' + localUrl);
  }

  function parseFeedItems(xmlText, tag) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const nodes = Array.from(doc.querySelectorAll(tag));
    return nodes.map((n) => {
      const txt = (sel) => {
        const el = n.querySelector(sel);
        return el ? (el.textContent || '').trim() : '';
      };
      if (tag === 'ad') {
        return { title: txt('title'), price: txt('price'), city: txt('city'), mq: txt('floor_area'), url: txt('url'), pic: txt('picture_url') };
      }
      if (tag === 'property') {
        return { title: txt('title > it') || txt('ref') || 'Immobile Kyero', price: txt('price'), city: txt('town'), mq: txt('surface_area > built'), url: txt('url > it') || txt('url'), pic: txt('images > image > url') };
      }
      if (tag === 'immobilie') {
        return { title: txt('freitexte > objekttitel') || txt('verwaltung_techn > objektnr_extern'), price: txt('preise > kaufpreis'), city: txt('geo > ort'), mq: txt('flaechen > wohnflaeche'), url: txt('kontaktperson > url'), pic: '' };
      }
      return { title: txt('loc'), price: '', city: 'Caasa Sitemap', mq: '', url: txt('loc'), pic: '' };
    });
  }

  window.initXmlPortaliViewer = async function (containerId) {
    const root = document.getElementById(containerId);
    if (!root || root.dataset.init === '1') return;
    root.dataset.init = '1';

    root.innerHTML =
      '<div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;margin:10px 0 14px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
          '<strong style="font-size:13.5px;color:#0f172a;">📦 File XML &amp; Sheet Portali Offline/Live</strong>' +
          '<a href="./data/SHEET_ANNUNCI_PORTALI.html" target="_blank" rel="noopener" style="background:#0f172a;color:#fbbf24;padding:6px 10px;border-radius:8px;font-size:11.5px;font-weight:800;text-decoration:none;">📊 Apri Sheet Completo Portali</a>' +
        '</div>' +
        '<div id="' + containerId + '_feeds" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">' +
          FEEDS.map((f, i) => '<button type="button" data-feed-idx="' + i + '" style="padding:6px 10px;border-radius:999px;border:1px solid #cbd5e1;background:' + (i === 0 ? '#d97706;color:#fff' : '#fff;color:#0f172a') + ';font-size:11.5px;font-weight:700;cursor:pointer;">📡 ' + esc(f.label) + '</button>').join('') +
        '</div>' +
        '<div id="' + containerId + '_xmlStatus" style="font-size:11.5px;color:#334155;font-weight:700;margin-bottom:6px;">Caricamento feed XML...</div>' +
        '<div id="' + containerId + '_xmlPreview" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;max-height:260px;overflow-y:auto;"></div>' +
        '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">' +
            '<strong style="font-size:12.5px;color:#047857;">🌍 Riepilogo Portali &amp; Annunci (Sheet JSON)</strong>' +
            '<input id="' + containerId + '_search" type="text" placeholder="🔍 Filtra portale, paese o immobile..." style="padding:5px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;min-width:190px;">' +
          '</div>' +
          '<div id="' + containerId + '_sheetSummary" style="font-size:11.5px;color:#334155;max-height:220px;overflow-y:auto;">Caricamento dati portali...</div>' +
        '</div>' +
        '<div style="font-size:11px;font-weight:800;color:#b45309;margin-top:8px;">— Immobiliare Giancani</div>' +
      '</div>';

    const statusEl = document.getElementById(containerId + '_xmlStatus');
    const previewEl = document.getElementById(containerId + '_xmlPreview');
    const sheetEl = document.getElementById(containerId + '_sheetSummary');
    const searchEl = document.getElementById(containerId + '_search');
    const btns = Array.from(root.querySelectorAll('[data-feed-idx]'));

    async function loadFeed(idx) {
      const f = FEEDS[idx] || FEEDS[0];
      btns.forEach((b, bi) => {
        b.style.background = bi === idx ? '#d97706' : '#ffffff';
        b.style.color = bi === idx ? '#ffffff' : '#0f172a';
      });
      statusEl.textContent = '⏳ Lettura ' + f.label + '...';
      try {
        const xml = await fetchLocalOrLive(f.file, f.live);
        const items = parseFeedItems(xml, f.tag);
        statusEl.innerHTML = '✅ <strong>' + esc(f.label) + '</strong>: ' + items.length + ' elementi trovati (<a href="' + esc(f.file) + '" target="_blank" style="color:#1d4ed8;">Apri file XML</a>)';
        previewEl.innerHTML = items.slice(0, 20).map((it) =>
          '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px;font-size:11.5px;">' +
            '<div style="font-weight:800;color:#0f172a;line-height:1.25;">' + esc(it.title || 'Immobile') + '</div>' +
            (it.price ? '<div style="color:#047857;font-weight:800;margin-top:2px;">€ ' + esc(it.price) + '</div>' : '') +
            '<div style="color:#64748b;font-size:11px;">' + esc(it.city) + (it.mq ? ' • ' + esc(it.mq) + ' metri quadri' : '') + '</div>' +
            (it.url ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener" style="display:inline-block;margin-top:4px;color:#d97706;font-weight:700;text-decoration:none;">Apri scheda →</a>' : '') +
          '</div>'
        ).join('') || '<div class="muted">Nessun elemento trovato.</div>';
      } catch (e) {
        statusEl.textContent = '⚠️ Errore caricamento ' + f.label + ': ' + e.message;
      }
    }

    btns.forEach((b) => {
      b.addEventListener('click', () => loadFeed(Number(b.dataset.feedIdx)));
    });
    loadFeed(0);

    try {
      const sheetRaw = await fetchLocalOrLive('./data/annunci_portali_sheet.json', '');
      const sheetData = JSON.parse(sheetRaw);
      const rows = Array.isArray(sheetData.rows) ? sheetData.rows : [];
      const renderRows = () => {
        const q = (searchEl?.value || '').trim().toLowerCase();
        const filtered = q ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)) : rows;
        const head = '<div style="margin-bottom:6px;font-weight:700;">🏠 ' + (sheetData.total_properties || 0) + ' immobili × portali = <strong>' + filtered.length + '</strong> righe mostrate (totale ' + rows.length + ')</div>';
        const cards = filtered.slice(0, 60).map((r) =>
          '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<div><strong>' + esc(r.portale || '') + '</strong> <span style="color:#64748b;">(' + esc(r.paese_portale || '') + ')</span><br>' +
            '<span style="color:#334155;">' + esc(r.titolo || '') + (r.superficie ? ' • ' + esc(r.superficie) : '') + '</span></div>' +
            '<span style="font-size:10.5px;font-weight:800;color:#047857;background:#ecfdf5;padding:2px 7px;border-radius:999px;">' + esc(r.stato_portale || 'Attivo') + '</span>' +
          '</div>'
        ).join('');
        sheetEl.innerHTML = head + cards;
      };
      if (searchEl) searchEl.addEventListener('input', renderRows);
      renderRows();
    } catch (err) {
      sheetEl.textContent = '⚠️ Sheet JSON non disponibile: ' + err.message;
    }
  };
})();
