(() => {
  'use strict';

  const COMUNI_AG = [
    'Agrigento', 'Alessandria della Rocca', 'Aragona', 'Bivona', 'Burgio', 'Calamonaci',
    'Caltabellotta', 'Camastra', 'Cammarata', 'Campobello di Licata', 'Canicattì',
    'Casteltermini', 'Castrofilippo', 'Cattolica Eraclea', 'Cianciana', 'Comitini',
    'Favara', 'Grotte', 'Joppolo Giancaxio', 'Lampedusa e Linosa', 'Licata',
    'Lucca Sicula', 'Menfi', 'Montallegro', 'Montevago', 'Naro', 'Palma di Montechiaro',
    'Porto Empedocle', 'Racalmuto', 'Raffadali', 'Ravanusa', 'Realmonte', 'Ribera',
    'Sambuca di Sicilia', 'San Biagio Platani', 'San Giovanni Gemini', 'Santa Elisabetta',
    'Santa Margherita di Belice', 'Sant\'Angelo Muxaro', 'Santo Stefano Quisquina',
    'Sciacca', 'Siculiana', 'Villafranca Sicula'
  ];

  const getGasUrl = () => {
    const u = localStorage.getItem('giancani_gas_url');
    return (u && u.includes('/exec'))
      ? u
      : 'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';
  };

  async function callRpc(fn, args = []) {
    const res = await fetch(getGasUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'fv_rpc', fn, args })
    });
    const j = await res.json();
    if (!j || j.ok === false) throw new Error(j?.error || 'Errore RPC');
    return j.result;
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function fmtSize(bytes) {
    const b = Number(bytes || 0);
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }

  function nowIt() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function readFileForBot(entry) {
    const file = entry.file;
    return new Promise((resolve, reject) => {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
      const r = new FileReader();
      r.onerror = () => reject(new Error('Errore lettura ' + file.name));
      r.onload = (ev) => {
        const sizeKb = Math.max(1, Math.round((file.size || 0) / 1024));
        if (isPdf) {
          resolve({ name: file.name, mimeType: 'application/pdf', base64: ev.target.result, sizeKb, uploadedAt: entry.addedAt });
          return;
        }
        const img = new Image();
        img.onerror = () => resolve({ name: file.name, mimeType: file.type || 'image/jpeg', base64: ev.target.result, sizeKb, uploadedAt: entry.addedAt });
        img.onload = () => {
          const maxW = 1400;
          let w = img.width, h = img.height;
          if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve({ name: file.name, mimeType: 'image/jpeg', base64: cv.toDataURL('image/jpeg', 0.78), sizeKb, uploadedAt: entry.addedAt });
        };
        img.src = ev.target.result;
      };
      r.readAsDataURL(file);
    });
  }

  let lastReportText = '';
  let selectedFilesQueue = []; // [{ file, addedAt }]
  let wired = false;

  function renderFilesQueue() {
    const box = document.getElementById('agAnFilesQueue');
    const clrBtn = document.getElementById('btnAgAnClearFiles');
    if (!box) return;
    if (!selectedFilesQueue.length) {
      box.innerHTML = '<div class="muted" style="font-size:11px;">Nessun file selezionato. Seleziona più file insieme o aggiungili da cartelle diverse (conteggio, peso e data visibili qui).</div>';
      if (clrBtn) clrBtn.style.display = 'none';
      return;
    }
    if (clrBtn) clrBtn.style.display = 'inline-flex';
    const totBytes = selectedFilesQueue.reduce((s, e) => s + (e.file.size || 0), 0);
    const summaryBar = `<div style="background:#e0e7ff;color:#1e3a8a;border-radius:8px;padding:6px 9px;font-size:11.5px;font-weight:800;margin-bottom:4px;">`
      + `📊 ${selectedFilesQueue.length} file selezionati / Peso totale: ${fmtSize(totBytes)} / Data: ${esc(selectedFilesQueue[selectedFilesQueue.length - 1].addedAt)}`
      + `</div>`;

    box.innerHTML = summaryBar + selectedFilesQueue.map((entry, idx) => {
      const f = entry.file;
      const icon = /\.pdf$/i.test(f.name) ? '📄' : '🖼️';
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;font-size:11.5px;">`
        + `<div style="min-width:0;overflow:hidden;">`
        + `<strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${icon} ${esc(f.name)}</strong>`
        + `<span style="font-size:10.5px;color:#64748b;">Peso: ${fmtSize(f.size)} • Inserito: ${esc(entry.addedAt)}</span>`
        + `</div>`
        + `<button type="button" data-ag-rm="${idx}" style="border:none;background:#fee2e2;color:#b91c1c;border-radius:6px;padding:3px 8px;font-weight:800;cursor:pointer;flex-shrink:0;">✕</button>`
        + `</div>`;
    }).join('');

    box.querySelectorAll('[data-ag-rm]').forEach((b) => {
      b.onclick = () => {
        selectedFilesQueue.splice(Number(b.dataset.agRm), 1);
        renderFilesQueue();
      };
    });
  }

  function renderStructuredReportHtml(res, totBytes) {
    const s = res.structured || {};
    const nonVa = Array.isArray(s.nonVa) ? s.nonVa : [];
    const vaBene = Array.isArray(s.vaBene) ? s.vaBene : [];
    const consigli = Array.isArray(s.altriConsigli) ? s.altriConsigli : [];
    const mancanti = Array.isArray(s.documentiMancanti) ? s.documentiMancanti : [];
    const savedFiles = Array.isArray(res.savedFiles) ? res.savedFiles : [];

    const slashBar = `<div class="ag-slash-bar">`
      + `<span>🔴 ${nonVa.length} NON VA / 🟢 ${vaBene.length} VA BENE / 📄 ${res.filesAnalizzati || 0} file (${fmtSize(totBytes)})</span>`
      + `</div>`;

    const folderBar = `<div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:12px;padding:9px 10px;margin-bottom:10px;font-size:12px;">`
      + `<strong>📁 Cartella Drive:</strong> <span class="ag-hl-green">${esc(res.folderName || 'Archivio')}</span>`
      + (res.folderUrl ? ` <a href="${esc(res.folderUrl)}" target="_blank" rel="noopener" style="margin-left:6px;font-weight:800;color:#1d4ed8;">↗ Apri Cartella</a>` : '')
      + (res.mergedPdfUrl ? `<div style="margin-top:7px;background:#dcfce7;border:1.5px solid #16a34a;border-radius:9px;padding:7px 9px;"><strong>📑 PDF Unico Fascicolo (${res.mergedPages || '?'} pag. • ${res.mergedSizeKb || '?'} KB):</strong> <a href="${esc(res.mergedPdfUrl)}" target="_blank" rel="noopener" style="font-weight:800;color:#166534;">📄 Apri / Invia PDF Unico</a></div>` : '')
      + (savedFiles.length ? `<div style="margin-top:6px;display:flex;flex-direction:column;gap:3px;">` + savedFiles.map((sf) =>
          `<div style="font-size:11px;color:#475569;">• <strong>${esc(sf.name)}</strong> (${sf.sizeKb || 1} KB • ${esc(sf.uploadedAt || '')})${sf.url ? ` — <a href="${esc(sf.url)}" target="_blank" rel="noopener">Apri File</a>` : ''}</div>`
        ).join('') + `</div>` : '')
      + `</div>`;

    const nonVaHtml = `<div style="margin-bottom:12px;">`
      + `<h4 style="margin:0 0 6px;color:#b91c1c;font-size:13.5px;">❌ PRIMA: COSA NON VA / INCONGRUENZE / DIFFICOLTÀ DI VISIONE (${nonVa.length})</h4>`
      + (nonVa.length ? nonVa.map((item) => {
          const isYellow = item.tipoEvidenza === 'giallo';
          const hlCls = isYellow ? 'ag-hl-yellow' : 'ag-hl-red';
          const linkedFile = savedFiles.find((sf) => sf.name.toLowerCase() === String(item.file || '').toLowerCase());
          return `<div class="ag-issue-card ${isYellow ? 'is-yellow' : ''}">`
            + `<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px;">`
            + `<strong>${isYellow ? '🟡' : '🔴'} ${esc(item.file)} • ${esc(item.pagina || 'Pag. 1')}</strong>`
            + `<span class="${hlCls}">${esc(item.gravita || 'VERIFICA')}</span>`
            + `</div>`
            + (item.estratto ? `<div style="margin:5px 0;line-height:1.45;">Punto evidenziato: <span class="${hlCls}">«${esc(item.estratto)}»</span></div>` : '')
            + `<div><strong>Problema:</strong> ${esc(item.problema)}</div>`
            + `<div style="margin-top:3px;"><strong>Soluzione:</strong> ${esc(item.soluzione)}</div>`
            + `<div style="margin-top:3px;color:#475569;"><strong>Professionista:</strong> ${esc(item.professionista)}${linkedFile?.url ? ` • <a href="${esc(linkedFile.url)}" target="_blank" rel="noopener" style="font-weight:800;color:#b91c1c;">📄 Apri file incriminato</a>` : ''}</div>`
            + `</div>`;
        }).join('') : '<div class="ag-ok-card">🟢 Nessuna incongruenza grave rilevata nei file letti.</div>')
      + `</div>`;

    const vaBeneHtml = `<div style="margin-bottom:12px;">`
      + `<h4 style="margin:0 0 6px;color:#15803d;font-size:13.5px;">✅ POI: COSA VA BENE (${vaBene.length})</h4>`
      + (vaBene.length ? vaBene.map((ok) =>
          `<div class="ag-ok-card"><span class="ag-hl-green">✓ ${esc(ok.punto)}</span> <span style="font-size:11px;color:#475569;">(${esc(ok.file)})</span><div style="margin-top:2px;">${esc(ok.nota)}</div></div>`
        ).join('') : '<div class="muted" style="font-size:12px;">In attesa di verifica completa documentale.</div>')
      + `</div>`;

    const schedaHtml = `<div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:10px;margin-bottom:10px;font-size:12px;line-height:1.45;">`
      + `<div><strong>🏠 Scheda:</strong> ${esc(s.schedaSintetica || '')}</div>`
      + `<div style="margin-top:4px;"><strong>👥 Proprietari &amp; Poteri:</strong> ${esc(s.quadroProprietari || '')}</div>`
      + (mancanti.length ? `<div style="margin-top:6px;"><strong>📋 Documenti Mancanti:</strong> ${mancanti.map((m) => `<span class="ag-hl-yellow">${esc(m)}</span>`).join(' • ')}</div>` : '')
      + `</div>`;

    const consigliHtml = `<div class="ag-tip-card">`
      + `<strong style="display:block;margin-bottom:5px;font-size:13px;">💡 Altri Consigli Operativi</strong>`
      + consigli.map((c) => `<div style="margin-bottom:4px;">• ${esc(c)}</div>`).join('')
      + `</div>`;

    const mapsHtml = `<div style="background:#eff6ff;border:1.5px solid #3b82f6;border-radius:12px;padding:10px;margin:10px 0;">`
      + `<strong style="font-size:12.5px;color:#1e3a8a;display:block;margin-bottom:6px;">📍 Verifica Visiva &amp; Catastale: È questo l'immobile oggetto di controllo?</strong>`
      + (res.streetImgUrl ? `<img src="${esc(res.streetImgUrl)}" alt="Street View" style="width:100%;max-height:170px;object-fit:cover;border-radius:10px;margin-bottom:8px;">` : '')
      + `<div style="display:flex;gap:6px;flex-wrap:wrap;">`
      + `<a href="${esc(res.streetViewUrl)}" target="_blank" rel="noopener" class="btn btn-cyan btn-sm" style="flex:1;text-decoration:none;">🚶 Street View</a>`
      + `<a href="${esc(res.mapsUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="flex:1;text-decoration:none;">🗺️ Maps</a>`
      + `<a href="${esc(res.catastoUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="flex:1;text-decoration:none;">🏛️ Catasto</a>`
      + `<button type="button" id="btnAgConfirmImm" class="btn btn-emerald btn-sm" style="width:auto;">✅ Confermo</button>`
      + `</div></div>`;

    const disclaimerHtml = `<div style="background:#fef3c7;border:2px solid #f59e0b;border-radius:12px;padding:10px;margin-top:10px;font-size:12px;font-weight:700;color:#92400e;">`
      + `${esc(s.avvisoProfessionista || '⚠️ CONTROLLO PROFESSIONISTA OBBLIGATORIO: È sempre necessario il controllo finale di un professionista abilitato. — Immobiliare Giancani')}`
      + `</div>`;

    const actionsHtml = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">`
      + `<button type="button" id="btnAgCopyRep" class="btn btn-outline btn-sm" style="flex:1;">📋 Copia Report</button>`
      + `<button type="button" id="btnAgWaRep" class="btn btn-emerald btn-sm" style="flex:1;">💬 Invia WhatsApp</button>`
      + `</div>`;

    return slashBar + folderBar + nonVaHtml + vaBeneHtml + schedaHtml + consigliHtml + mapsHtml + disclaimerHtml + actionsHtml;
  }

  window.initAnalisiAgrigento = function () {
    const selComune = document.getElementById('agAnComune');
    if (selComune && selComune.options.length <= 1) {
      selComune.innerHTML = COMUNI_AG.map((c) => `<option value="${esc(c)}" ${c === 'Favara' ? 'selected' : ''}>${esc(c)}</option>`).join('');
    }
    renderFilesQueue();
    if (wired) return;
    wired = true;

    const btnRun = document.getElementById('btnAgAnRun');
    const inpFiles = document.getElementById('inpAgAnFiles');
    const btnAdd = document.getElementById('btnAgAnAddFiles');
    const btnClr = document.getElementById('btnAgAnClearFiles');
    const stEl = document.getElementById('agAnStatus');
    const outBox = document.getElementById('agAnResultBox');

    btnAdd?.addEventListener('click', () => inpFiles?.click());
    btnClr?.addEventListener('click', () => { selectedFilesQueue = []; renderFilesQueue(); });

    const eseguiUnionePdf = async (showStatusEl) => {
      const files = selectedFilesQueue.map((e) => e.file);
      if (!files.length) throw new Error('Seleziona prima uno o più file (PDF / JPG / PNG).');
      const nomeCliente = (document.getElementById('agAnCliente')?.value || '').trim() || 'Proprietario';
      const indirizzo = (document.getElementById('agAnIndirizzo')?.value || '').trim();
      const comune = document.getElementById('agAnComune')?.value || 'Favara';
      const nomeImmobile = (document.getElementById('agAnNomeImmobile')?.value || '').trim() || indirizzo || comune;
      const folderName = `${nomeCliente} - ${nomeImmobile}`;
      if (showStatusEl) {
        showStatusEl.style.color = '#1d4ed8';
        showStatusEl.textContent = `⏳ Unificazione di ${files.length} file in un unico PDF...`;
      }
      const merged = await window.unificaFilesInUnicoPdf(files, folderName);
      window.scaricaBlobPdfLocale(merged.blob, merged.fileName);
      let cloudRes = null;
      try {
        cloudRes = await callRpc('salvaPdfUnificatoDrive', [{
          base64: merged.base64,
          fileName: merged.fileName,
          folderName
        }]);
      } catch (_) {}
      return { merged, cloudRes };
    };

    document.getElementById('btnAgMergeOnly')?.addEventListener('click', async () => {
      const btn = document.getElementById('btnAgMergeOnly');
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ Unione PDF...';
      try {
        const { merged, cloudRes } = await eseguiUnionePdf(stEl);
        const linkHtml = cloudRes?.fileUrl
          ? `<a href="${esc(cloudRes.fileUrl)}" target="_blank" rel="noopener" style="font-weight:800;color:#166534;">↗ Apri su Drive / Condividi</a>`
          : 'Scaricato sul dispositivo!';
        if (stEl) {
          stEl.style.color = '#059669';
          stEl.innerHTML = `✅ Creato <strong>${esc(merged.fileName)}</strong> (${merged.totalPages} pag., ${merged.sizeKb} KB) • ${linkHtml}`;
        }
        if (cloudRes?.fileUrl && outBox) {
          outBox.style.display = 'block';
          outBox.insertAdjacentHTML('afterbegin',
            `<div style="background:#dcfce7;border:2px solid #16a34a;border-radius:12px;padding:10px;margin-bottom:10px;font-size:12px;">`
            + `<strong>📑 PDF Unico Pronto (${merged.totalPages} pagine • ${merged.sizeKb} KB)</strong><br>`
            + `<a href="${esc(cloudRes.fileUrl)}" target="_blank" rel="noopener" style="color:#166534;font-weight:800;">📄 Apri PDF Unico</a> • `
            + `<a href="https://wa.me/?text=${encodeURIComponent(`📄 Ecco il fascicolo unico PDF (${merged.fileName}): ${cloudRes.fileUrl}\n\n— Immobiliare Giancani`)}" target="_blank" rel="noopener" style="color:#047857;font-weight:800;">💬 Invia su WhatsApp</a>`
            + `</div>`
          );
        }
      } catch (e) {
        if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ ' + (e.message || e); }
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });
    inpFiles?.addEventListener('change', () => {
      const added = Array.from(inpFiles.files || []);
      const ts = nowIt();
      added.forEach((f) => {
        if (selectedFilesQueue.length >= 12) return;
        const dup = selectedFilesQueue.some((x) => x.file.name === f.name && x.file.size === f.size);
        if (!dup) selectedFilesQueue.push({ file: f, addedAt: ts });
      });
      inpFiles.value = '';
      renderFilesQueue();
    });

    btnRun?.addEventListener('click', async () => {
      const entries = selectedFilesQueue.slice(0, 12);
      const totBytes = entries.reduce((s, e) => s + (e.file.size || 0), 0);
      const comune = document.getElementById('agAnComune')?.value || 'Favara';
      const indirizzo = (document.getElementById('agAnIndirizzo')?.value || '').trim();
      const nomeCliente = (document.getElementById('agAnCliente')?.value || '').trim() || 'Proprietario';
      const nomeImmobile = (document.getElementById('agAnNomeImmobile')?.value || '').trim() || indirizzo || comune;
      const foglio = (document.getElementById('agAnFoglio')?.value || '').trim();
      const particella = (document.getElementById('agAnParticella')?.value || '').trim();
      const sub = (document.getElementById('agAnSub')?.value || '').trim();
      const noteLibere = (document.getElementById('agAnNote')?.value || '').trim();

      const orig = btnRun.textContent;
      btnRun.disabled = true;
      btnRun.textContent = '⏳ Analisi & Archiviazione Drive...';
      if (stEl) {
        stEl.style.color = '#1d4ed8';
        stEl.textContent = `⏳ Lettura OCR (${entries.length} file, ${fmtSize(totBytes)}) e creazione cartella "${nomeCliente} - ${nomeImmobile}"...`;
      }

      try {
        const encodedFiles = [];
        for (const e of entries) encodedFiles.push(await readFileForBot(e));
        const res = await callRpc('analizzaDocumentiAgrigentoBot', [{
          nomeCliente, nomeImmobile, comune, indirizzo, foglio, particella, sub, noteLibere, files: encodedFiles
        }]);
        if (!res || !res.successo) throw new Error(res?.messaggio || 'Errore analisi');

        // Unificazione automatica in un unico PDF se la casella è attiva e ci sono file
        const autoMerge = document.getElementById('chkAgAnAutoMergePdf')?.checked !== false;
        if (autoMerge && entries.length > 0 && typeof window.unificaFilesInUnicoPdf === 'function') {
          try {
            const { merged, cloudRes } = await eseguiUnionePdf(stEl);
            res.mergedPages = merged.totalPages;
            res.mergedSizeKb = merged.sizeKb;
            res.mergedPdfUrl = cloudRes?.fileUrl || '';
            if (res.mergedPdfUrl) {
              res.report = (res.report || '') + `\n\n📑 PDF UNICO FASCICOLO (${merged.totalPages} pag., ${merged.sizeKb} KB): ${res.mergedPdfUrl}`;
            }
          } catch (_) {}
        }
        lastReportText = res.report || '';

        if (outBox) {
          outBox.style.display = 'block';
          outBox.innerHTML = renderStructuredReportHtml(res, totBytes);
          document.getElementById('btnAgConfirmImm')?.addEventListener('click', (e) => {
            e.target.textContent = '✅ Confermato';
            e.target.disabled = true;
          });
          document.getElementById('btnAgCopyRep')?.addEventListener('click', () => {
            navigator.clipboard?.writeText(lastReportText);
            if (typeof window.showToast === 'function') window.showToast('📋 Report copiato!');
          });
          document.getElementById('btnAgWaRep')?.addEventListener('click', () => {
            window.open(`https://wa.me/?text=${encodeURIComponent(lastReportText)}`, '_blank');
          });
        }
        if (stEl) { stEl.style.color = '#059669'; stEl.textContent = `✅ Analisi completata! Cartella Drive: "${res.folderName}"`; }
      } catch (err) {
        if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ Errore: ' + (err?.message || err); }
      } finally {
        btnRun.disabled = false;
        btnRun.textContent = orig;
      }
    });
  };
})();
