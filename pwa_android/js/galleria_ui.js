import { GAS_WEBAPP_URL, state, uiHooks, $, $$, showToast, escapeHtml } from './app_core.js';
import { getSettings } from './storage.js';
import { normalizzaMetriQuadri } from './gemini_client.js';
import { formatGiancaniMq } from './video_engine.js';
import { parseMqNumerico, valutaPrezzoMetroQuadro, renderBadgeValutazioneMqHtml } from './crm_venditori_acquirenti.js';
import {
  TIPO_IMMOBILE_LIST, STATO_IMMOBILE_LIST, SMART_STANZE_CONFIG, FOTO_PRESETS,
  WATERMARK_POSIZIONI, FRASI_PRESTIGIO_STORIE, normalizzaMetriQuadriStr, normalizzaPrezzoStr, forzaBrandingChiusura,
  estraiTipoImmobileDaNomeCartella, deduciStanzaOImmobile, getSottoDettagliStanza,
  generaTestoDescrittivoStanza, analizzaFotoConGeminiVision,
  applicaFiltroEFotoEditorCanvas, preparaFileBase64ConEditorOpts, leggiFraseConTTS
} from './generator_engine.js';

const goStep = (n) => uiHooks.goStep(n);
const aggiornaGlobalKpiStrip = () => uiHooks.aggiornaGlobalKpiStrip();
const ponteImmobileAMontaVideo = (imm) => uiHooks.ponteImmobileAMontaVideo(imm);
const ponteImmobileAAcquirenti = (imm) => uiHooks.ponteImmobileAAcquirenti(imm);
const popolaSelectLiveImmobili = () => uiHooks.popolaSelectLiveImmobili();
const aggiornaListaMedia = () => uiHooks.aggiornaListaMedia();

async function chiamaRegiaLiveGet(qs, toastMsg = '✅ Comando inviato alla Regia!') {
  try {
    const raw = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?${qs}`, false);
    const data = JSON.parse(raw || '{}');
    showToast(data?.message || toastMsg);
    return data;
  } catch (err) {
    showToast(`⚠️ Errore Regia: ${err.message}`);
    return null;
  }
}

function selezionaInsSubTab(sub) {
  $$('#insSubNav .sub-pill').forEach((b) => b.classList.toggle('active', b.dataset.insSub === sub));
  if ($('#insPanelGrafiche0840')) $('#insPanelGrafiche0840').style.display = sub === 'grafiche0840' ? 'block' : 'none';
  if ($('#insPanelUpload')) $('#insPanelUpload').style.display = sub === 'upload' ? 'block' : 'none';
  if ($('#insPanelGalleria')) $('#insPanelGalleria').style.display = sub === 'galleria' ? 'block' : 'none';
  if ($('#insPanelCartelle')) $('#insPanelCartelle').style.display = sub === 'cartelle' ? 'block' : 'none';
  if ($('#insPanelStorieDrive')) $('#insPanelStorieDrive').style.display = sub === 'storie' ? 'block' : 'none';
  if ($('#insPanelElencoXml')) $('#insPanelElencoXml').style.display = sub === 'elenco_xml' ? 'block' : 'none';
  if ($('#insPanelGalleryScanner')) $('#insPanelGalleryScanner').style.display = sub === 'galleryscanner' ? 'block' : 'none';
  if (sub === 'galleryscanner') {
    try { window.__onOpenGalleryScannerTab?.(); } catch {}
  }
  if (sub === 'elenco_xml') {
    caricaElencoImmobiliOnlineEXml();
  }
  if (sub === 'grafiche0840') {
    try {
      localStorage.setItem('GIANCANI_GRAFICHE_SEEN_DAY', new Date().toISOString().slice(0, 10));
      window.GiancaniNative?.clearSeenNotification?.('novita');
      aggiornaGlobalKpiStrip();
    } catch {}
  }
  if (sub === 'storie') {
    caricaBasiMusicaliGalleriaDrive();
    popolaStorieDriveGalleriaUI();
  }
}

function initInserzioniGeneratorUI() {
  const tipoOptsHtml = TIPO_IMMOBILE_LIST.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  const statoOptsHtml = STATO_IMMOBILE_LIST.map((s) => `<option value="${escapeHtml(s.val)}">${escapeHtml(s.label)}</option>`).join('');
  if ($('#drvTipo')) $('#drvTipo').innerHTML = tipoOptsHtml;
  if ($('#drvStato')) $('#drvStato').innerHTML = statoOptsHtml;
  if ($('#modSchedaTipo')) $('#modSchedaTipo').innerHTML = tipoOptsHtml;
  if ($('#modSchedaStato')) $('#modSchedaStato').innerHTML = statoOptsHtml;

  const wmOptsHtml = WATERMARK_POSIZIONI.map((w) => `<option value="${escapeHtml(w.val)}">${escapeHtml(w.label)}</option>`).join('');
  if ($('#drvWatermarkPos')) $('#drvWatermarkPos').innerHTML = wmOptsHtml;
  if ($('#selEdWatermarkPos')) $('#selEdWatermarkPos').innerHTML = wmOptsHtml;

  // Render Smart Stanze Bar (20 Top + Catalogo 6 Categorie)
  const bar = $('#drvSmartStanzeBar');
  if (bar) {
    bar.innerHTML = SMART_STANZE_CONFIG.topList.map((s) =>
      `<button type="button" class="smart-chip" data-smart-stanza="${escapeHtml(s.n)}">${s.i} ${escapeHtml(s.n)}</button>`
    ).join('') + `<button type="button" class="smart-chip" id="btnOpenAllStanzeCat" style="border-color:var(--gold-dark); color:var(--gold-dark); font-weight:800;">➕ Tutte (6 Categorie)</button>`;

    bar.querySelectorAll('[data-smart-stanza]').forEach((btn) => {
      btn.onclick = () => {
        const stName = btn.dataset.smartStanza;
        const subBar = $('#drvSmartSubDetailsBar');
        const details = getSottoDettagliStanza(stName);
        subBar.style.display = 'flex';
        subBar.innerHTML = `<span style="font-size:10.5px; color:#047857; font-weight:800;">✨ Particolari ${escapeHtml(stName)}:</span>` +
          details.map((d) => `<button type="button" class="smart-subchip" data-subdet="${escapeHtml(d)}">+ ${escapeHtml(d)}</button>`).join('');
        subBar.querySelectorAll('[data-subdet]').forEach((sb) => {
          sb.onclick = () => {
            const scheda = leggiSchedaDrivePayload();
            $('#drvDescGenerale').value = generaTestoDescrittivoStanza(`${stName} ${sb.dataset.subdet}`, scheda, $('#drvUploadFolderName').value);
            showToast(`✨ Aggiunto particolare: ${stName} ${sb.dataset.subdet}`);
          };
        });
        const scheda = leggiSchedaDrivePayload();
        $('#drvDescGenerale').value = generaTestoDescrittivoStanza(stName, scheda, $('#drvUploadFolderName').value);
        showToast(`🪄 Testo Colonna F generato per: ${stName}`);
      };
    });
    if ($('#btnOpenAllStanzeCat')) {
      $('#btnOpenAllStanzeCat').onclick = () => apriCatalogoStanzeModal((stName) => {
        const scheda = leggiSchedaDrivePayload();
        $('#drvDescGenerale').value = generaTestoDescrittivoStanza(stName, scheda, $('#drvUploadFolderName').value);
      });
    }
  }
  popolaStorieDriveGalleriaUI();
  // Inizializza 1 stile random all'apertura dell'app (resta coerente durante la sessione finché non si riapre o si preme Nuova Grafica Random)
  getOrInitAppOpenStyleId();
}

function apriCatalogoStanzeModal(onPick) {
  state.smartTargetSetter = onPick;
  const body = $('#smartStanzeCatalogBody');
  const renderCat = (q) => {
    const ql = (q || '').toLowerCase().trim();
    let html = '';
    for (const [cat, list] of Object.entries(SMART_STANZE_CONFIG.categorie)) {
      const m = list.filter((it) => !ql || it.n.toLowerCase().includes(ql) || cat.toLowerCase().includes(ql));
      if (!m.length) continue;
      html += `<div class="sheet-item-card"><div style="font-size:12px; font-weight:800; color:#b45309; margin-bottom:6px;">${escapeHtml(cat)}</div><div class="chips">` +
        m.map((it) => `<button type="button" class="smart-chip" data-pick-st="${escapeHtml(it.n)}">${it.i} ${escapeHtml(it.n)}</button>`).join('') +
        `</div></div>`;
    }
    if (!html) html = `<button type="button" class="btn btn-gold btn-sm" data-pick-st="${escapeHtml(q)}">Usa "${escapeHtml(q)}"</button>`;
    body.innerHTML = html;
    body.querySelectorAll('[data-pick-st]').forEach((b) => {
      b.onclick = () => {
        if (state.smartTargetSetter) state.smartTargetSetter(b.dataset.pickSt);
        $('#modalSmartStanzeCatalog').classList.remove('open');
      };
    });
  };
  $('#inpSmartStanzeSearch').value = '';
  $('#inpSmartStanzeSearch').oninput = (e) => renderCat(e.target.value);
  renderCat('');
  $('#modalSmartStanzeCatalog').classList.add('open');
}

function leggiSchedaDrivePayload() {
  return {
    tipoImmobile: ($('#drvTipo')?.value) || 'Appartamento',
    metriQuadri: normalizzaMetriQuadriStr($('#drvMq')?.value.trim() || '120'),
    prezzo: normalizzaPrezzoStr($('#drvPrezzo')?.value.trim()),
    zona: $('#drvZona')?.value.trim() || 'Favara',
    stato: $('#drvStato')?.value || 'rifinito e ristrutturato a nuovo',
    statoDettaglio: $('#drvStatoDettaglio')?.value.trim() || '',
    noteDaria: normalizzaMetriQuadri($('#drvNoteDaria')?.value.trim() || '')
  };
}

function renderSmartStanzeChipsInlineHtml(idx, prefix = 'que') {
  return `
    <div class="smart-stanze-scroll" style="margin-top:4px;">
      ${SMART_STANZE_CONFIG.topList.slice(0, 10).map((s) =>
        `<button type="button" class="smart-chip" data-${prefix}-quickst="${idx}" data-stname="${escapeHtml(s.n)}">${s.i} ${escapeHtml(s.n)}</button>`
      ).join('')}
      <button type="button" class="smart-chip" data-${prefix}smart="${idx}" style="border-color:#d97706; font-weight:800;">➕ Tutte (6 Cat.)</button>
    </div>
    <div id="${prefix}-subbar-${idx}" class="smart-subdetails-bar" style="display:none;"></div>
  `;
}

function renderUploadQueueList() {
  const box = $('#drvUploadFilesList');
  if (!box) return;
  if (!state.uploadQueueFiles.length) { box.innerHTML = ''; return; }
  const { geminiKey } = getSettings();

  box.innerHTML = state.uploadQueueFiles.map((item, idx) => {
    const isVid = (item.file.type || '').startsWith('video/');
    const is360 = item.tipoMedia === '360';
    const mb = (item.file.size / (1024 * 1024)).toFixed(2);
    if (!item.thumbUrl && !isVid) {
      try { item.thumbUrl = URL.createObjectURL(item.file); } catch {}
    }
    return `
      <div class="sheet-item-card" style="border:1.5px solid #fcd34d; background:#ffffff;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
            ${isVid
              ? `<div class="upload-queue-thumb" style="display:flex;align-items:center;justify-content:center;font-size:26px;color:#fff;">🎥</div>`
              : `<img src="${escapeHtml(item.thumbUrl || '')}" class="upload-queue-thumb" alt="">`
            }
            <div style="min-width:0; flex:1;">
              <strong style="font-size:13px; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                #${idx + 1} ${isVid ? '🎥 VIDEO' : (is360 ? '🌐 FOTO 360°' : '🖼️ FOTO')} — ${escapeHtml(item.file.name)}
              </strong>
              <span class="muted">${mb} MB • Watermark: ${escapeHtml(item.editorOpts?.logoPosition || 'centrale_semitrasparente')}</span>
            </div>
          </div>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${!isVid ? `<button type="button" class="btn btn-outline btn-sm" data-quetoggle360="${idx}">${is360 ? '🌐 360° Attiva' : '🌐 Imposta 360°'}</button>` : ''}
            ${is360 && !isVid ? `<button type="button" class="btn btn-cyan btn-sm" data-quepano="${idx}">🌐 Vista 360°</button>` : ''}
            ${!isVid ? `<button type="button" class="btn btn-cyan btn-sm" data-queedit="${idx}">🎨 Editor/Privacy</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" data-querm="${idx}">✕</button>
          </div>
        </div>

        <label style="margin-top:8px;">🏠 Nome Stanza / Ambiente (Colonna D) — Riconosciuta o personalizzata coi chip sotto:</label>
        <div style="display:flex; gap:6px;">
          <input type="text" data-questanza="${idx}" value="${escapeHtml(item.stanza)}" style="flex:1; font-weight:700;" placeholder="Es. Bagno, Cucina, Salotto, Terrazzo...">
          <button type="button" class="btn btn-gold btn-sm" style="width:auto;" data-quetpl="${idx}" title="Rigenera Descrizione Emozionale Colonna F per questa stanza">💾 Genera Colonna F</button>
        </div>
        ${renderSmartStanzeChipsInlineHtml(idx, 'que')}

        ${isVid ? `
          <label style="margin-top:6px;">🎥 Didascalia / Nota Regia Video (come Generator.html):</label>
          <input type="text" data-quenotevid="${idx}" value="${escapeHtml(item.noteVideo || 'Panoramica interni ed esterni con ripresa fluida')}" placeholder="Es. Vista cucina drone, balcone e vista panoramica">
        ` : ''}

        <label style="margin-top:6px;">🎙️ Descrizione Parlata DarIA (Colonna F — "metri quadri" + "— Immobiliare Giancani"):</label>
        <textarea style="min-height:70px;" data-quecolf="${idx}">${escapeHtml(item.colonnaF)}</textarea>

        <div class="row-actions" style="margin-top:6px;">
          ${!isVid ? `<button type="button" class="btn btn-cyan btn-sm" style="flex:1;" data-quevis="${idx}">🤖 Analizza con Gemini Vision AI</button>` : ''}
          <button type="button" class="btn btn-outline btn-sm" style="flex:1;" data-quetpl2="${idx}">🪄 11 Template Emozionali</button>
          <button type="button" class="btn btn-outline btn-sm" data-quetts="${idx}">🔊 Ascolta Voce</button>
        </div>
      </div>
    `;
  }).join('');

  const bindSubDetailsForQueue = (idx, stName) => {
    const subBar = $(`#que-subbar-${idx}`);
    if (!subBar) return;
    const details = getSottoDettagliStanza(stName);
    subBar.style.display = 'flex';
    subBar.innerHTML = `<span style="font-size:10px; color:#047857; font-weight:800;">✨ Particolari:</span>` +
      details.map((d) => `<button type="button" class="smart-subchip" data-quesubdet="${escapeHtml(d)}">+ ${escapeHtml(d)}</button>`).join('');
    subBar.querySelectorAll('[data-quesubdet]').forEach((sb) => {
      sb.onclick = () => {
        const it = state.uploadQueueFiles[idx];
        const combined = `${stName} ${sb.dataset.quesubdet}`.trim();
        it.stanza = combined;
        it.colonnaF = generaTestoDescrittivoStanza(combined, leggiSchedaDrivePayload(), $('#drvUploadFolderName').value);
        const inp = box.querySelector(`[data-questanza="${idx}"]`);
        const ta = box.querySelector(`[data-quecolf="${idx}"]`);
        if (inp) inp.value = it.stanza;
        if (ta) ta.value = it.colonnaF;
        showToast(`✨ Stanza aggiornata: ${combined}`);
      };
    });
  };

  box.querySelectorAll('[data-querm]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.querm);
      const rem = state.uploadQueueFiles[idx];
      if (rem?.thumbUrl) URL.revokeObjectURL(rem.thumbUrl);
      state.uploadQueueFiles.splice(idx, 1);
      renderUploadQueueList();
    };
  });
  box.querySelectorAll('[data-questanza]').forEach((inp) => {
    inp.oninput = () => { state.uploadQueueFiles[Number(inp.dataset.questanza)].stanza = inp.value; };
    inp.onfocus = () => bindSubDetailsForQueue(Number(inp.dataset.questanza), inp.value);
  });
  box.querySelectorAll('[data-quecolf]').forEach((ta) => {
    ta.oninput = () => { state.uploadQueueFiles[Number(ta.dataset.quecolf)].colonnaF = ta.value; };
  });
  box.querySelectorAll('[data-quenotevid]').forEach((inp) => {
    inp.oninput = () => { state.uploadQueueFiles[Number(inp.dataset.quenotevid)].noteVideo = inp.value; };
  });
  box.querySelectorAll('[data-que-quickst]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.queQuickst);
      const stName = b.dataset.stname;
      const it = state.uploadQueueFiles[idx];
      it.stanza = stName;
      it.colonnaF = generaTestoDescrittivoStanza(stName, leggiSchedaDrivePayload(), $('#drvUploadFolderName').value);
      const inp = box.querySelector(`[data-questanza="${idx}"]`);
      const ta = box.querySelector(`[data-quecolf="${idx}"]`);
      if (inp) inp.value = stName;
      if (ta) ta.value = it.colonnaF;
      bindSubDetailsForQueue(idx, stName);
      showToast(`🏠 Stanza "${stName}" e descrizione Colonna F impostate!`);
    };
  });
  box.querySelectorAll('[data-quesmart]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.quesmart);
      apriCatalogoStanzeModal((stName) => {
        state.uploadQueueFiles[idx].stanza = stName;
        state.uploadQueueFiles[idx].colonnaF = generaTestoDescrittivoStanza(stName, leggiSchedaDrivePayload(), $('#drvUploadFolderName').value);
        renderUploadQueueList();
        bindSubDetailsForQueue(idx, stName);
      });
    };
  });
  box.querySelectorAll('[data-quetpl], [data-quetpl2]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.quetpl ?? b.dataset.quetpl2);
      const it = state.uploadQueueFiles[idx];
      it.colonnaF = generaTestoDescrittivoStanza(it.stanza, leggiSchedaDrivePayload(), $('#drvUploadFolderName').value);
      const ta = box.querySelector(`[data-quecolf="${idx}"]`);
      if (ta) ta.value = it.colonnaF;
      showToast('🪄 Descrizione emozionale Colonna F generata!');
    };
  });
  box.querySelectorAll('[data-quevis]').forEach((b) => {
    b.onclick = async () => {
      const idx = Number(b.dataset.quevis);
      const it = state.uploadQueueFiles[idx];
      b.disabled = true; b.textContent = '⏳ Vision AI...';
      const res = await analizzaFotoConGeminiVision(it.file, it.stanza, leggiSchedaDrivePayload(), geminiKey);
      it.colonnaF = res.testo;
      b.disabled = false; b.textContent = '🤖 Analizza con Gemini Vision AI';
      renderUploadQueueList();
      showToast(res.motivo);
    };
  });
  box.querySelectorAll('[data-quetts]').forEach((b) => {
    b.onclick = () => {
      const it = state.uploadQueueFiles[Number(b.dataset.quetts)];
      leggiFraseConTTS(it.colonnaF || it.stanza);
    };
  });
  box.querySelectorAll('[data-queedit]').forEach((b) => {
    b.onclick = () => apriModalPhotoEditor(Number(b.dataset.queedit), -1);
  });
  box.querySelectorAll('[data-quetoggle360]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.quetoggle360);
      const it = state.uploadQueueFiles[idx];
      const next360 = it.tipoMedia !== '360';
      it.tipoMedia = next360 ? '360' : 'foto';
      if (!it.editorOpts) it.editorOpts = {};
      it.editorOpts.logoPosition = next360 ? '360_nadir' : ($('#drvWatermarkPos')?.value || 'centrale_semitrasparente');
      renderUploadQueueList();
      showToast(next360 ? '🌐 Impostata come Foto 360° Sferica (con Cerchio Nadir sul fondo)!' : '🖼️ Impostata come Foto Standard.');
    };
  });
  box.querySelectorAll('[data-quepano]').forEach((b) => {
    b.onclick = () => {
      const it = state.uploadQueueFiles[Number(b.dataset.quepano)];
      if (it?.thumbUrl) apriVistaSferica360Modal(it.thumbUrl, it.stanza);
    };
  });
}

function apriModalPhotoEditor(queueIdx = -1, sheetIdx = -1) {
  state.editorQueueIdx = queueIdx;
  state.editorSheetIdx = sheetIdx;
  const item = queueIdx >= 0 ? state.uploadQueueFiles[queueIdx] : state.activeSheetItems[sheetIdx];
  if (!item) return;

  const is360 = (item.tipoMedia === '360' || item.tipo === '360' || (item.file?.name || '').toLowerCase().includes('360'));
  const defPos = item.editorOpts?.logoPosition || $('#drvWatermarkPos')?.value || (is360 ? '360_nadir' : 'centrale_semitrasparente');
  state.editorOpts = {
    brightness: 100, contrast: 100, saturation: 100,
    maskEnabled: false, maskX: 50, maskY: 50, maskSize: 80, maskOpacity: 95,
    logoPosition: defPos,
    ...(item.editorOpts || {})
  };

  $('#rngEdBright').value = state.editorOpts.brightness;
  $('#rngEdContrast').value = state.editorOpts.contrast;
  $('#rngEdSat').value = state.editorOpts.saturation;
  $('#selEdWatermarkPos').value = state.editorOpts.logoPosition;
  $('#chkEdPrivacyMask').checked = Boolean(state.editorOpts.maskEnabled);
  $('#edPrivacyControls').style.display = state.editorOpts.maskEnabled ? 'grid' : 'none';
  $('#rngEdMaskX').value = state.editorOpts.maskX;
  $('#rngEdMaskY').value = state.editorOpts.maskY;
  $('#rngEdMaskSize').value = state.editorOpts.maskSize;
  $('#rngEdMaskOp').value = state.editorOpts.maskOpacity;

  const pRow = $('#editorPresetsRow');
  pRow.innerHTML = FOTO_PRESETS.map((p) =>
    `<button type="button" class="chip" data-preset="${p.id}">${escapeHtml(p.label)}</button>`
  ).join('');
  pRow.querySelectorAll('[data-preset]').forEach((pb) => {
    pb.onclick = () => {
      const found = FOTO_PRESETS.find((x) => x.id === pb.dataset.preset);
      if (!found) return;
      state.editorOpts.brightness = found.b;
      state.editorOpts.contrast = found.c;
      state.editorOpts.saturation = found.s;
      $('#rngEdBright').value = found.b;
      $('#rngEdContrast').value = found.c;
      $('#rngEdSat').value = found.s;
      aggiornaPreviewPhotoEditor();
    };
  });

  if (item.file instanceof Blob) {
    const url = URL.createObjectURL(item.file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      state.editorImgObj = img;
      $('#modalPhotoEditor').classList.add('open');
      aggiornaPreviewPhotoEditor();
    };
    img.src = url;
  } else if (item.url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      state.editorImgObj = img;
      $('#modalPhotoEditor').classList.add('open');
      aggiornaPreviewPhotoEditor();
    };
    img.onerror = () => {
      showToast('ℹ️ Immagine Drive aperta in modalità configurazione Watermark/Preset.');
      state.editorImgObj = null;
      $('#modalPhotoEditor').classList.add('open');
    };
    img.src = item.url;
  }
}

function aggiornaPreviewPhotoEditor() {
  state.editorOpts.brightness = Number($('#rngEdBright').value || 100);
  state.editorOpts.contrast = Number($('#rngEdContrast').value || 100);
  state.editorOpts.saturation = Number($('#rngEdSat').value || 100);
  state.editorOpts.logoPosition = $('#selEdWatermarkPos').value || 'centrale_semitrasparente';
  state.editorOpts.maskEnabled = $('#chkEdPrivacyMask').checked;
  state.editorOpts.maskX = Number($('#rngEdMaskX').value || 50);
  state.editorOpts.maskY = Number($('#rngEdMaskY').value || 50);
  state.editorOpts.maskSize = Number($('#rngEdMaskSize').value || 80);
  state.editorOpts.maskOpacity = Number($('#rngEdMaskOp').value || 95);

  $('#valEdBright').textContent = `${state.editorOpts.brightness}%`;
  $('#valEdContrast').textContent = `${state.editorOpts.contrast}%`;
  $('#valEdSat').textContent = `${state.editorOpts.saturation}%`;
  $('#valEdMaskX').textContent = `${state.editorOpts.maskX}%`;
  $('#valEdMaskY').textContent = `${state.editorOpts.maskY}%`;
  $('#valEdMaskSize').textContent = `${state.editorOpts.maskSize}px`;
  $('#valEdMaskOp').textContent = `${state.editorOpts.maskOpacity}%`;
  $('#edPrivacyControls').style.display = state.editorOpts.maskEnabled ? 'grid' : 'none';

  const cvs = $('#editorFotoCanvas');
  if (cvs && state.editorImgObj) {
    applicaFiltroEFotoEditorCanvas(cvs, state.editorImgObj, state.logoImgObj, {
      ...state.editorOpts,
      applyWatermark: true,
      showMaskGuide: true,
      maxDim: 1000
    });
  }
}

// 🌐 VISTA SFERICA 360° INTERATTIVA (CANVAS 360° PANORAMA)
function apriVistaSferica360Modal(imgUrl, title = 'Ambiente 360°') {
  if (!imgUrl) return;
  if ($('#lblPano360Title')) $('#lblPano360Title').textContent = title || 'Ambiente 360°';
  $('#modalPanorama360').classList.add('open');
  const cvs = $('#pano360Canvas');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⏳ Caricamento Panorama Sferico 360°...', cvs.width / 2, cvs.height / 2);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    state.pano360Img = img;
    state.pano360Yaw = 0;
    state.pano360Pitch = 0;
    state.pano360AutoSpin = true;
    avviaLoopPanorama360();
  };
  img.onerror = () => {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, cvs.width, cvs.height);
    ctx.fillStyle = '#0369a1';
    ctx.fillText('🌐 Foto 360° Registrata su Google Drive', cvs.width / 2, cvs.height / 2);
  };
  img.src = imgUrl;
}

function disegnaFramePanorama360() {
  const cvs = $('#pano360Canvas');
  const img = state.pano360Img;
  if (!cvs || !img) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width;
  const h = cvs.height;
  const iw = img.naturalWidth || img.width || 1200;
  const ih = img.naturalHeight || img.height || 600;

  const fovW = Math.min(iw, Math.round(iw * 0.48));
  const fovH = Math.min(ih, Math.round(ih * 0.62));
  let sx = ((state.pano360Yaw % 360) + 360) % 360 / 360 * iw;
  const sy = Math.max(0, Math.min(ih - fovH, (ih - fovH) / 2 + (state.pano360Pitch / 90) * ((ih - fovH) / 2)));

  ctx.clearRect(0, 0, w, h);
  if (sx + fovW <= iw) {
    ctx.drawImage(img, sx, sy, fovW, fovH, 0, 0, w, h);
  } else {
    const firstW = iw - sx;
    const secondW = fovW - firstW;
    const destFirstW = Math.round((firstW / fovW) * w);
    ctx.drawImage(img, sx, sy, firstW, fovH, 0, 0, destFirstW, h);
    ctx.drawImage(img, 0, sy, secondW, fovH, destFirstW, 0, w - destFirstW, h);
  }
  // Bussola 360° in sovrimpressione
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(12, 12, 165, 28);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🌐 360° • Angolo: ${Math.round(((state.pano360Yaw % 360) + 360) % 360)}°`, 20, 30);
}

function avviaLoopPanorama360() {
  cancelAnimationFrame(state.pano360Raf);
  const step = () => {
    if (!$('#modalPanorama360')?.classList.contains('open')) return;
    if (state.pano360AutoSpin) state.pano360Yaw = (state.pano360Yaw + 0.35) % 360;
    disegnaFramePanorama360();
    state.pano360Raf = requestAnimationFrame(step);
  };
  state.pano360Raf = requestAnimationFrame(step);
}

function formatSpeedReadable(bytesPerSec) {
  const bps = Math.max(0, Number(bytesPerSec) || 0);
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${Math.max(1, Math.round(bps / 1024))} KB/s`;
}

function formatBytesMB(bytes) {
  return `${((Math.max(0, Number(bytes) || 0)) / (1024 * 1024)).toFixed(2)} MB`;
}

const _nativeUploadPending = new Map();
const _nativeFetchPending = new Map();
let _nativeReqCounter = 1;

function decodeBase64Utf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean) return '';
  const binStr = atob(clean);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

if (typeof window !== 'undefined') {
  window.__onNativeUploadProgress = (reqId, sent, total, speedBps) => {
    const entry = _nativeUploadPending.get(reqId);
    if (!entry || typeof entry.onProgress !== 'function') return;
    const tot = Math.max(1, Number(total) || entry.totalBytes || 1);
    const loaded = Math.min(tot, Number(sent) || 0);
    const pct = Math.min(99, Math.round((loaded / tot) * 100));
    entry.onProgress({ loaded, total: tot, pct, speedBps: Number(speedBps) || 0 });
  };

  window.__onNativeUploadDone = (reqId, ok, b64Payload) => {
    const entry = _nativeUploadPending.get(reqId);
    if (!entry) return;
    _nativeUploadPending.delete(reqId);
    clearTimeout(entry.timer);
    let text = '';
    try { text = decodeBase64Utf8(b64Payload); } catch { text = ''; }
    if (!ok) {
      entry.reject(new Error(text || 'Errore connessione Google Drive'));
      return;
    }
    try {
      entry.resolve(JSON.parse(text || '{}'));
    } catch {
      entry.reject(new Error('Risposta non valida dal server Apps Script'));
    }
  };

  window.__onNativeFetchDone = (reqId, ok, val) => {
    const entry = _nativeFetchPending.get(reqId);
    if (!entry) return;
    _nativeFetchPending.delete(reqId);
    clearTimeout(entry.timer);
    if (!ok) {
      entry.reject(new Error('Risorsa non raggiungibile'));
      return;
    }
    if (entry.asDataUrl) {
      entry.resolve(String(val || ''));
    } else {
      try { entry.resolve(decodeBase64Utf8(val)); } catch { entry.resolve(''); }
    }
  };
}

async function nativeOrWebFetchText(url, asDataUrl = false) {
  const isRemote = /^https?:\/\//i.test(String(url || ''));
  if (isRemote && typeof window !== 'undefined' && window.GiancaniNative && typeof window.GiancaniNative.fetchUrlAsync === 'function') {
    const reqId = `nf_${Date.now()}_${_nativeReqCounter++}`;
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        _nativeFetchPending.delete(reqId);
        reject(new Error('Timeout caricamento risorsa'));
      }, 35000);
      _nativeFetchPending.set(reqId, { resolve, reject, timer, asDataUrl: Boolean(asDataUrl) });
      window.GiancaniNative.fetchUrlAsync(reqId, url, Boolean(asDataUrl));
    });
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!asDataUrl) return await res.text();
  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  if (ctype.startsWith('text/html')) throw new Error('File privato (HTML)');
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const rd = new FileReader();
    rd.onload = () => resolve(String(rd.result || ''));
    rd.onerror = reject;
    rd.readAsDataURL(blob);
  });
}

async function gasPostJsonWithProgress(payload, onProgress) {
  const bodyStr = JSON.stringify(payload);
  const totalPayloadBytes = new Blob([bodyStr]).size;

  if (typeof window !== 'undefined' && window.GiancaniNative && typeof window.GiancaniNative.uploadJsonToGasWithProgress === 'function') {
    const runNative = () => new Promise((resolve, reject) => {
      const reqId = `nu_${Date.now()}_${_nativeReqCounter++}`;
      const timer = setTimeout(() => {
        _nativeUploadPending.delete(reqId);
        reject(new Error('Timeout invio a Google Drive'));
      }, 240000);
      _nativeUploadPending.set(reqId, { resolve, reject, timer, onProgress, totalBytes: totalPayloadBytes });
      window.GiancaniNative.uploadJsonToGasWithProgress(reqId, GAS_WEBAPP_URL, bodyStr);
    });
    try {
      return await runNative();
    } catch (firstErr) {
      if (totalPayloadBytes > 4 * 1024 * 1024) throw firstErr;
      // Un retry automatico solo per payload leggeri su errore transitorio di rete
      return await runNative();
    }
  }

  // Fallback Web senza header non-simple e senza xhr.upload (zero CORS OPTIONS preflight!)
  const execFetch = async () => {
    const startTs = performance.now();
    let estPct = 8;
    const estTimer = setInterval(() => {
      if (typeof onProgress !== 'function') return;
      estPct = Math.min(92, estPct + (estPct < 55 ? 9 : 4));
      const elapsedSec = Math.max(0.2, (performance.now() - startTs) / 1000);
      const approxLoaded = Math.round(totalPayloadBytes * (estPct / 100));
      onProgress({ loaded: approxLoaded, total: totalPayloadBytes, pct: estPct, speedBps: approxLoaded / elapsedSec });
    }, 180);

    try {
      const res = await fetch(GAS_WEBAPP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
        redirect: 'follow'
      });
      clearInterval(estTimer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const elapsedSec = Math.max(0.1, (performance.now() - startTs) / 1000);
      if (typeof onProgress === 'function') {
        onProgress({ loaded: totalPayloadBytes, total: totalPayloadBytes, pct: 100, speedBps: totalPayloadBytes / elapsedSec });
      }
      return await res.json();
    } catch (err) {
      clearInterval(estTimer);
      throw err;
    }
  };

  try {
    return await execFetch();
  } catch (e1) {
    return await execFetch();
  }
}

async function gasPostJson(payload) {
  return await gasPostJsonWithProgress(payload, null);
}

async function fetchTextWithSpeedMonitor(url, onProgress) {
  const startTs = performance.now();
  const isRemote = /^https?:\/\//i.test(String(url || ''));
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const totalHeader = Number(res.headers.get('Content-Length') || 0);
    if (!res.body || !res.body.getReader) {
      const txt = await res.text();
      const elapsed = Math.max(0.05, (performance.now() - startTs) / 1000);
      if (onProgress) onProgress({ loaded: txt.length, total: txt.length, pct: 100, speedBps: txt.length / elapsed });
      return txt;
    }
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      const elapsed = Math.max(0.08, (performance.now() - startTs) / 1000);
      const total = totalHeader > 0 ? totalHeader : Math.max(loaded, 32768);
      const pct = totalHeader > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : Math.min(95, Math.round((loaded / (loaded + 8192)) * 100));
      if (onProgress) onProgress({ loaded, total, pct, speedBps: loaded / elapsed });
    }
    const merged = new Uint8Array(loaded);
    let pos = 0;
    for (const c of chunks) { merged.set(c, pos); pos += c.byteLength; }
    const elapsed = Math.max(0.05, (performance.now() - startTs) / 1000);
    if (onProgress) onProgress({ loaded, total: loaded, pct: 100, speedBps: loaded / elapsed });
    return new TextDecoder('utf-8').decode(merged);
  } catch (err) {
    if (isRemote && typeof window !== 'undefined' && window.GiancaniNative?.fetchUrlAsync) {
      const txt = await nativeOrWebFetchText(url, false);
      const elapsed = Math.max(0.05, (performance.now() - startTs) / 1000);
      if (onProgress) onProgress({ loaded: txt.length, total: txt.length, pct: 100, speedBps: txt.length / elapsed });
      return txt;
    }
    throw err;
  }
}

async function controllaSheetECartelleVuote() {
  const box = $('#drvEmptyCheckBox');
  const btn = $('#btnDrvCheckEmpty');
  if (!box) return;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Analisi...'; }
  box.style.display = 'block';
  box.innerHTML = '<div class="info-banner">⏳ Analisi dei fogli Google Sheet e delle cartelle Google Drive con lo stesso nome...</div>';

  try {
    const raw = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=analizza_vuoti`, false);
    const res = JSON.parse(raw || '{}');
    if (!res || !res.success) {
      box.innerHTML = `<div class="info-banner" style="border-color:#ef4444;">❌ Errore analisi: ${escapeHtml(res?.error || 'Risposta non valida')}</div>`;
      return;
    }

    const vuoti = Array.isArray(res.vuoti) ? res.vuoti : [];
    if (!vuoti.length) {
      box.innerHTML = `<div class="info-banner gold-banner" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <span>✅ Nessuno Sheet o cartella vuota trovata su ${res.totalAnalizzati || 0} immobili controllati! — Immobiliare Giancani</span>
        <button type="button" id="btnCloseEmptyBox" class="btn btn-outline btn-sm" style="width:auto;">✕</button>
      </div>`;
      if ($('#btnCloseEmptyBox')) $('#btnCloseEmptyBox').onclick = () => { box.style.display = 'none'; };
      return;
    }

    const renderVuotiList = (items) => {
      if (!items.length) {
        box.innerHTML = '<div class="info-banner gold-banner">✅ Tutti gli Sheet vuoti sono stati sistemati! — Immobiliare Giancani</div>';
        return;
      }
      box.innerHTML = `<div style="background:#fffbeb; border:1.5px solid #f59e0b; border-radius:12px; padding:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
          <strong style="color:#92400e; font-size:13.5px;">🧹 Trovati ${items.length} Sheet / Cartelle da sistemare (su ${res.totalAnalizzati || 0}):</strong>
          <button type="button" id="btnCloseEmptyBox" class="btn btn-outline btn-sm" style="width:auto;">✕ Chiudi</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${items.map((it, idx) => `
            <div class="sheet-item-card" data-empty-row="${idx}" style="background:#fff; border:1px solid #fcd34d; border-radius:10px; padding:10px;">
              <div style="font-weight:800; color:#1e293b; font-size:13px;">📄 ${escapeHtml(it.cleanName)} <small style="color:#64748b;">(${escapeHtml(it.tabName)})</small></div>
              <div style="font-size:12px; color:#b45309; margin:4px 0 8px; line-height:1.4;">
                ${it.sheetMediaCount === 0
                  ? `⚠️ <strong>C'è questo Sheet vuoto:</strong> 0 foto nello Sheet • ${it.driveExists ? `Cartella Drive trovata (${it.driveMediaCount} file)` : 'Cartella Drive vuota/assente'}.<br><em>Carichi le foto o cancelliamo il foglio Sheet?</em>`
                  : `📂 <strong>Cartella Drive vuota:</strong> ${it.sheetMediaCount} foto già nello Sheet, ma 0 file nella cartella Drive omonima.<br><em>Vuoi caricare le foto in questa cartella?</em>`}
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="btn btn-emerald btn-sm" data-empty-load="${idx}" style="flex:1;">📸 Carica le Foto</button>
                ${it.driveExists && it.driveMediaCount > 0 ? `<button type="button" class="btn btn-cyan btn-sm" data-empty-sync="${idx}" style="flex:1;">🔄 Importa da Drive (${it.driveMediaCount})</button>` : ''}
                ${it.sheetMediaCount === 0 ? `<button type="button" class="btn btn-danger btn-sm" data-empty-del="${idx}" style="flex:1;">🗑️ Cancella Sheet</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>`;

      if ($('#btnCloseEmptyBox')) $('#btnCloseEmptyBox').onclick = () => { box.style.display = 'none'; };

      box.querySelectorAll('[data-empty-load]').forEach((b) => {
        b.onclick = async () => {
          const it = items[Number(b.dataset.emptyLoad)];
          if (!it) return;
          if ($('#drvUploadFolderName')) $('#drvUploadFolderName').value = it.cleanName;
          await caricaSchedaEsistentePerUpload(it.tabName);
          showToast(`📸 Immobile "${it.cleanName}" pronto: scegli le foto!`);
          $('#drvUploadFiles')?.click();
        };
      });

      box.querySelectorAll('[data-empty-sync]').forEach((b) => {
        b.onclick = async () => {
          const it = items[Number(b.dataset.emptySync)];
          if (!it) return;
          b.disabled = true; b.textContent = '⏳ Importo...';
          try {
            const rSync = await gasPostJson({
              action: 'sincronizza_cartella_drive',
              tabName: it.tabName,
              folderInput: it.driveFolderId || it.cleanName,
              logoPos: $('#drvWatermarkPos')?.value || 'centrale_semitrasparente',
              datiScheda: leggiSchedaDrivePayload()
            });
            if (rSync && rSync.success) {
              showToast(`✅ Importate ${rSync.nuoviCaricati || it.driveMediaCount} foto da Drive in "${it.cleanName}"!`);
              items.splice(Number(b.dataset.emptySync), 1);
              renderVuotiList(items);
              caricaElencoFogliSheet();
            } else {
              b.disabled = false; b.textContent = `🔄 Importa da Drive (${it.driveMediaCount})`;
              showToast(`⚠️ ${rSync?.error || 'Errore sincronizzazione'}`);
            }
          } catch (eSy) {
            b.disabled = false; b.textContent = `🔄 Importa da Drive (${it.driveMediaCount})`;
            showToast(`❌ ${eSy.message}`);
          }
        };
      });

      box.querySelectorAll('[data-empty-del]').forEach((b) => {
        b.onclick = async () => {
          const idxDel = Number(b.dataset.emptyDel);
          const it = items[idxDel];
          if (!it) return;
          const warnDrive = it.driveExists && it.driveMediaCount === 0 ? ' e la relativa cartella Drive vuota' : '';
          if (!confirm(`Vuoi cancellare definitivamente il foglio "${it.cleanName}"${warnDrive}?`)) return;
          b.disabled = true; b.textContent = '⏳ Eliminazione...';
          try {
            const rDel = await gasPostJson({
              action: 'elimina_sheet_vuoto',
              tabName: it.tabName,
              driveFolderId: it.driveFolderId || ''
            });
            if (rDel && rDel.success) {
              showToast(`🗑️ Foglio "${it.cleanName}" cancellato!`);
              items.splice(idxDel, 1);
              renderVuotiList(items);
              caricaElencoFogliSheet();
              caricaCartelleDrive();
            } else {
              b.disabled = false; b.textContent = '🗑️ Cancella Sheet';
              alert('❌ Errore eliminazione: ' + (rDel?.error || 'Sconosciuto'));
            }
          } catch (eDel) {
            b.disabled = false; b.textContent = '🗑️ Cancella Sheet';
            alert('❌ Errore connessione: ' + eDel.message);
          }
        };
      });
    };

    renderVuotiList(vuoti);
  } catch (err) {
    box.innerHTML = `<div class="info-banner" style="border-color:#ef4444;">❌ Errore controllo vuoti: ${escapeHtml(err.message)}</div>`;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🧹 Controlla Sheet Vuoti'; }
  }
}

let _elencoXmlData = null;
let _elencoXmlFilterMode = 'tutti';

async function caricaElencoImmobiliOnlineEXml() {
  const listEl = $('#elencoXmlList');
  const stEl = $('#elencoXmlStatus');
  const btn = $('#btnRefreshElencoXml');
  if (!listEl) return;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Verifica...'; }
  if (stEl) stEl.textContent = '⏳ Scansione Google Sheet e verifica Feed XML in corso...';

  try {
    const raw = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_stato_immobili_xml`, false);
    const data = JSON.parse(raw || '{}');
    if (!data || !data.success) {
      if (stEl) stEl.textContent = `⚠️ Errore verifica XML: ${data?.error || 'risposta non valida'}`;
      return;
    }
    _elencoXmlData = data;
    const q = data.quantita || {};
    if ($('#kpiXmlTotImmobili')) $('#kpiXmlTotImmobili').textContent = String(q.totaleImmobili ?? 0);
    if ($('#kpiXmlOkCount')) $('#kpiXmlOkCount').textContent = `${q.okInXml ?? 0} / ${q.totaleAnnunciXml ?? 0} XML`;
    if ($('#kpiXmlTotFoto')) $('#kpiXmlTotFoto').textContent = String(q.totaleFoto ?? 0);
    if ($('#kpiXmlWarnCount')) $('#kpiXmlWarnCount').textContent = `${q.nonInXml ?? 0} • (${q.senzaFoto ?? 0} vuoti)`;
    if (stEl) {
      stEl.textContent = `✅ ${q.totaleImmobili ?? 0} immobili caricati • ${q.okInXml ?? 0} OK online in XML • ${q.totaleFoto ?? 0} foto totali — Immobiliare Giancani`;
    }
    renderElencoImmobiliOnlineEXml();
  } catch (err) {
    if (stEl) stEl.textContent = `❌ Errore caricamento elenco XML: ${err.message}`;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Aggiorna & Verifica XML'; }
  }
}

function renderElencoImmobiliOnlineEXml() {
  const listEl = $('#elencoXmlList');
  if (!listEl || !_elencoXmlData) return;
  const qText = ($('#inpSearchElencoXml')?.value || '').trim().toLowerCase();
  const rows = (_elencoXmlData.immobili || []).filter((im) => {
    if (_elencoXmlFilterMode === 'xml_ok' && !im.xmlOk) return false;
    if (_elencoXmlFilterMode === 'xml_no' && im.xmlOk) return false;
    if (_elencoXmlFilterMode === 'no_foto' && im.numeroFoto > 0) return false;
    if (qText) {
      const hay = `${im.cleanName} ${im.tabName} ${im.zona} ${im.prezzo}`.toLowerCase();
      if (!hay.includes(qText)) return false;
    }
    return true;
  });

  if (!rows.length) {
    listEl.innerHTML = '<div class="muted" style="padding:14px; text-align:center;">Nessun immobile corrisponde al filtro selezionato.</div>';
    return;
  }

  listEl.innerHTML = rows.map((im) => {
    const xmlBadge = im.xmlOk
      ? '<span style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;">✅ OK IN XML</span>'
      : '<span style="background:#fef2f2;color:#991b1b;border:1px solid #fecaca;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;">❌ NON IN XML</span>';
    const fotoTxt = im.numeroFoto > 0
      ? `📸 <strong>${im.numeroFoto}</strong> foto sullo Sheet${im.xmlOk && im.xmlFotoCount ? ` (${im.xmlFotoCount} in XML)` : ''}`
      : '<span style="color:#dc2626;font-weight:800;">📭 0 foto</span>';
    const evalItem = { titolo: im.cleanName, comune: im.zona || 'Favara', via_zona: im.cleanName, prezzo: im.prezzo, superficie: im.metriQuadri };
    const evalMq = valutaPrezzoMetroQuadro(evalItem);
    const badgeMqHtml = renderBadgeValutazioneMqHtml(evalItem);
    const lowCardCls = evalMq && evalMq.status === 'basso' ? ' mq-card-low-blink' : '';
    return `
      <div class="sheet-item-card${lowCardCls}" style="background:#fff;border:1px solid ${im.xmlOk ? '#bbf7d0' : '#fde68a'};border-radius:12px;padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:800;font-size:14px;color:#0f172a;">🏠 ${escapeHtml(im.cleanName)}</div>
            <div style="font-size:11px;color:#64748b;">Tab: ${escapeHtml(im.tabName)}${im.zona ? ` • 📍 ${escapeHtml(im.zona)}` : ''}</div>
          </div>
          ${xmlBadge}
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;font-size:12.5px;color:#334155;">
          <span>${fotoTxt}</span>
          <span>💰 <strong>${escapeHtml(im.prezzo)}</strong></span>
          <span>📐 <strong>${escapeHtml(im.metriQuadri)}</strong></span>
        </div>
        ${badgeMqHtml}
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${im.xmlUrl ? `<a href="${escapeHtml(im.xmlUrl)}" target="_blank" class="btn btn-emerald btn-sm" style="text-decoration:none;flex:1;text-align:center;">🌐 Vedi Online ↗</a>` : ''}
          <button type="button" class="btn btn-cyan btn-sm" data-xml-gal="${escapeHtml(im.tabName)}" style="flex:1;">🖼️ Galleria</button>
          <button type="button" class="btn btn-outline btn-sm" data-xml-addfoto="${escapeHtml(im.cleanName)}" style="flex:1;">📸 Carica Foto</button>
          <a href="${GAS_WEBAPP_URL}?page=report_proprietario&tab=${encodeURIComponent(im.tabName)}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;flex:1;text-align:center;">📊 Report ↗</a>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-xml-gal]').forEach((b) => {
    b.onclick = () => {
      selezionaInsSubTab('galleria');
      caricaMediaFoglioSheet(b.dataset.xmlGal);
    };
  });
  listEl.querySelectorAll('[data-xml-addfoto]').forEach((b) => {
    b.onclick = () => {
      const name = b.dataset.xmlAddfoto;
      selezionaInsSubTab('upload');
      if ($('#drvUploadFolderName')) $('#drvUploadFolderName').value = name;
      caricaSchedaEsistentePerUpload(name.replace(/\s+/g, '_'));
      showToast(`📸 Pronto per caricare foto in "${name}"!`);
    };
  });
}

async function creaSoloFoglioECartella() {
  const folderName = $('#drvUploadFolderName').value.trim();
  if (!folderName) { showToast('Inserisci nome cartella / nuovo Foglio Sheet!'); return; }
  const resBox = $('#drvUploadResultBox');
  resBox.innerHTML = '<div class="info-banner">⏳ Creazione cartella Drive e Foglio Sheet...</div>';
  try {
    const datiScheda = leggiSchedaDrivePayload();
    const descColF = $('#drvDescGenerale').value.trim() ? forzaBrandingChiusura($('#drvDescGenerale').value) : generaTestoDescrittivoStanza(datiScheda.tipoImmobile, datiScheda, folderName);
    const out = await gasPostJson({ action: 'crea_foglio_sheet', nomeCartella: folderName, datiScheda, descrizioneColonnaF: descColF });
    if (out.success) {
      const botHtml = out.bot48h && out.bot48h.ownerReportUrl
        ? `<br>⏰ <strong>Bot Report 48h XML attivato</strong> (${escapeHtml(out.bot48h.dueAtStr || 'tra 48 ore')}): <a href="${escapeHtml(out.bot48h.ownerReportUrl)}" target="_blank" style="color:#047857;font-weight:800;">📊 Pagina Proprietario ↗</a>`
        : '';
      resBox.innerHTML = `<div class="info-banner gold-banner">✅ <strong>Creato!</strong> Foglio: <strong>${escapeHtml(out.tabName)}</strong>${botHtml}<br>— Immobiliare Giancani</div>`;
      caricaCartelleDrive();
      caricaElencoFogliSheet();
    } else {
      resBox.innerHTML = `<div class="info-banner" style="border-color:#fb7185;">⚠️ ${escapeHtml(out.error || 'Errore')}</div>`;
    }
  } catch (err) {
    resBox.innerHTML = `<div class="info-banner" style="border-color:#fb7185;">❌ Errore: ${escapeHtml(err.message)}</div>`;
  }
}

let _pendingUploadSchedaConfirm = false;

async function avviaUploadSuDriveESheet(retryOnlyFailed = false) {
  const folderName = $('#drvUploadFolderName').value.trim();
  if (!folderName) { showToast('Inserisci il nome della proprietà o cartella (es. Casa Poggio)!'); return; }

  const targetQueue = (retryOnlyFailed && Array.isArray(state.lastFailedUploadItems) && state.lastFailedUploadItems.length)
    ? state.lastFailedUploadItems
    : state.uploadQueueFiles;

  if (!targetQueue.length) { showToast('Seleziona almeno una foto o video dallo smartphone!'); return; }

  // Se Zona è vuota, imposta predefinito Favara (Prezzo vuoto = Trattativa Riservata, zero blocchi modale!)
  if ($('#drvZona') && !$('#drvZona').value.trim()) {
    $('#drvZona').value = 'Favara';
  }
  _pendingUploadSchedaConfirm = false;

  const progWrap = $('#drvUploadProgress');
  const pBar = $('#drvUploadBar');
  const pPct = $('#drvUploadPct');
  const pLbl = $('#drvUploadStatus');
  const pSpeed = $('#drvUploadSpeedBadge');
  const pTransferred = $('#drvUploadTransferred');
  const pEta = $('#drvUploadEta');
  const reportBox = $('#drvUploadFilesReportBox');
  const resBox = $('#drvUploadResultBox');
  const btn = $('#btnDrvUploadAll');

  progWrap.style.display = 'block';
  pBar.style.width = '2%';
  if (pPct) pPct.textContent = '0%';
  if (pSpeed) pSpeed.textContent = '⚡ Preparazione...';
  if (pTransferred) pTransferred.textContent = '0.00 MB';
  if (pEta) pEta.textContent = '⏱️ Calcolo tempo...';
  btn.disabled = true;
  resBox.innerHTML = '';

  const total = targetQueue.length;
  const totalBytesAll = targetQueue.reduce((acc, it) => acc + (it.file?.size || 0), 0);
  if (reportBox) {
    reportBox.innerHTML = targetQueue.map((it, idx) => {
      const mb = (it.file.size / (1024 * 1024)).toFixed(2);
      const fTypeLow = String(it.file.type || '').toLowerCase();
      const fNameLow = String(it.file.name || '').toLowerCase();
      const isVid = fTypeLow.startsWith('video/') || /\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(fNameLow);
      const icon = isVid ? '🎥' : (it.tipoMedia === '360' ? '🌐' : '🖼️');
      return `<div class="upload-report-row" id="up-rep-row-${idx}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:62%;font-weight:700;">${icon} ${escapeHtml(it.file.name)} <small class="muted">(${mb} MB)</small></span>
        <span id="up-rep-status-${idx}" style="color:#d97706;font-weight:800;">⏳ In attesa...</span>
      </div>`;
    }).join('');
  }

  const datiScheda = leggiSchedaDrivePayload();
  const applyWm = $('#drvChkWatermark').checked;
  const defLogoPos = $('#drvWatermarkPos')?.value || 'centrale_semitrasparente';

  const hasNativeBgService = typeof window !== 'undefined'
    && window.GiancaniNative
    && typeof window.GiancaniNative.enqueueBackgroundUploadItem === 'function'
    && typeof window.GiancaniNative.startBackgroundUploadService === 'function';

  if (hasNativeBgService) {
    state.activeBgUploadTargetQueue = targetQueue.slice();
    try {
      window.GiancaniNative.acquireUploadPrepLock?.();
      window.GiancaniNative.clearBackgroundUploadQueue?.();
      let enqueuedCount = 0;
      const prepFails = [];

      for (let i = 0; i < total; i++) {
        const item = targetQueue[i];
        const stEl = $(`#up-rep-status-${i}`);
        pLbl.textContent = `⚙️ Preparazione coda background ${i + 1} di ${total}: ${item.file.name}...`;
        if (stEl) stEl.innerHTML = '🎨 Preparazione coda...';
        try {
          const edOpts = {
            brightness: 100, contrast: 100, saturation: 100, maskEnabled: false,
            logoPosition: item.tipoMedia === '360' ? '360_nadir' : defLogoPos,
            applyWatermark: applyWm,
            ...(item.editorOpts || {})
          };
          const b64 = await preparaFileBase64ConEditorOpts(item.file, edOpts, state.logoImgObj);
          const fTypeLow = String(item.file.type || '').toLowerCase();
          const fNameLow = String(item.file.name || '').toLowerCase();
          const isVid = fTypeLow.startsWith('video/') || /\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(fNameLow);
          const b64MimeMatch = String(b64 || '').match(/^data:([^;]+);base64,/i);
          const resolvedMime = (b64MimeMatch && b64MimeMatch[1]) ? b64MimeMatch[1] : (isVid ? (item.file.type || 'video/mp4') : 'image/jpeg');
          const colF = item.colonnaF?.trim() ? forzaBrandingChiusura(item.colonnaF) : generaTestoDescrittivoStanza(item.stanza, datiScheda, folderName);

          const payloadStr = JSON.stringify({
            action: 'carica_singolo_file',
            nomeCartella: folderName,
            datiScheda,
            file: {
              fileName: item.file.name,
              mimeType: resolvedMime,
              base64Data: b64,
              noteVideo: item.noteVideo || '',
              tipoMedia: isVid ? 'video' : (item.tipoMedia || (fNameLow.includes('360') ? '360' : 'foto')),
              stanzaCustom: item.stanza,
              descrizioneColonnaF: colF
            }
          });
          if (payloadStr.length > 8 * 1024 * 1024) {
            throw new Error('BRIDGE_TOO_LARGE');
          }
          const enqRes = window.GiancaniNative.enqueueBackgroundUploadItem(
            i,
            item.file.name,
            Number(item.file?.size || 0),
            folderName,
            GAS_WEBAPP_URL,
            payloadStr
          );
          if (enqRes !== 'OK') throw new Error(enqRes || 'Errore salvataggio coda');
          enqueuedCount++;
          if (stEl) stEl.innerHTML = '📡 Pronto in coda background...';
        } catch (prepErr) {
          prepFails.push({ idx: i, name: item.file.name, err: prepErr.message });
          if (stEl) stEl.innerHTML = prepErr.message === 'BRIDGE_TOO_LARGE'
            ? '⚡ Invio diretto ad alta capacità...'
            : `<span style="color:#d97706;">⚠️ Passo a invio diretto (${escapeHtml(prepErr.message)})</span>`;
        }
      }

      if (enqueuedCount === total) {
        window.GiancaniNative.startBackgroundUploadService(folderName);
        pBar.style.width = '6%';
        if (pPct) pPct.textContent = '6%';
        pLbl.textContent = `📡 Upload attivo in background (${enqueuedCount} file): puoi anche spegnere lo schermo o cambiare app!`;
        showToast('📡 Upload avviato in background: continua anche a schermo spento!');
        return;
      }

      if (enqueuedCount > 0) {
        window.GiancaniNative.clearBackgroundUploadQueue?.();
      }
      window.GiancaniNative.releaseUploadPrepLock?.();
    } catch (bgErr) {
      window.GiancaniNative.releaseUploadPrepLock?.();
      console.warn('Fallback upload foreground:', bgErr);
    }
  }

  const successes = [];
  const fails = [];
  const failedItemsToRetry = [];
  let completedBytesBefore = 0;
  let speedSamples = [];
  const batchStartTs = performance.now();

  for (let i = 0; i < total; i++) {
    const item = targetQueue[i];
    const fileSize = item.file?.size || 0;
    const pctStart = Math.round((i / total) * 100);
    pBar.style.width = `${Math.max(4, pctStart)}%`;
    if (pPct) pPct.textContent = `${pctStart}%`;
    pLbl.textContent = `Elaborazione ${i + 1} di ${total}: ${item.file.name}...`;
    const stEl = $(`#up-rep-status-${i}`);
    if (stEl) stEl.innerHTML = '🎨 Watermark & Ridimensionamento...';

    try {
      const edOpts = {
        brightness: 100, contrast: 100, saturation: 100, maskEnabled: false,
        logoPosition: item.tipoMedia === '360' ? '360_nadir' : defLogoPos,
        applyWatermark: applyWm,
        ...(item.editorOpts || {})
      };
      const b64 = await preparaFileBase64ConEditorOpts(item.file, edOpts, state.logoImgObj);
      const fTypeLow = String(item.file.type || '').toLowerCase();
      const fNameLow = String(item.file.name || '').toLowerCase();
      const isVid = fTypeLow.startsWith('video/') || /\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(fNameLow);
      const colF = item.colonnaF?.trim() ? forzaBrandingChiusura(item.colonnaF) : generaTestoDescrittivoStanza(item.stanza, datiScheda, folderName);
      if (stEl) stEl.innerHTML = '🚀 Invio a Google Drive...';

      const out = await gasPostJsonWithProgress({
        action: 'carica_singolo_file',
        nomeCartella: folderName,
        datiScheda,
        file: {
          fileName: item.file.name,
          mimeType: isVid ? (item.file.type || 'video/mp4') : 'image/jpeg',
          base64Data: b64,
          noteVideo: item.noteVideo || '',
          tipoMedia: isVid ? 'video' : (item.tipoMedia || ((item.file.name || '').toLowerCase().includes('360') ? '360' : 'foto')),
          stanzaCustom: item.stanza,
          descrizioneColonnaF: colF
        }
      }, ({ pct, speedBps }) => {
        speedSamples.push(speedBps);
        const globalPct = Math.min(99, Math.round(((i + (pct / 100)) / total) * 100));
        const curLoadedApprox = completedBytesBefore + Math.round(fileSize * (pct / 100));
        const remainingBytes = Math.max(0, totalBytesAll - curLoadedApprox);
        const etaSec = speedBps > 0 ? Math.max(1, Math.round(remainingBytes / speedBps)) : 0;
        pBar.style.width = `${Math.max(4, globalPct)}%`;
        if (pPct) pPct.textContent = `${globalPct}%`;
        if (pSpeed) pSpeed.textContent = `⚡ ${formatSpeedReadable(speedBps)}`;
        if (pTransferred) pTransferred.textContent = `📦 ${formatBytesMB(curLoadedApprox)} / ${formatBytesMB(totalBytesAll)}`;
        if (pEta) pEta.textContent = etaSec > 0 ? `⏱️ ~${etaSec}s rimasti` : '⏱️ Quasi finito...';
        if (stEl) stEl.innerHTML = `🚀 Invio ${pct}% (${formatSpeedReadable(speedBps)})`;
      });

      completedBytesBefore += fileSize;
      if (out && out.success) {
        successes.push(out);
        if (stEl) stEl.innerHTML = `<span style="color:#059669;">✅ Caricato (${escapeHtml(out.stanza || item.stanza)})</span>`;
      } else {
        const errMsg = out?.error || 'Errore Apps Script';
        fails.push({ name: item.file.name, err: errMsg });
        failedItemsToRetry.push(item);
        if (stEl) stEl.innerHTML = `<span style="color:#dc2626;">❌ ${escapeHtml(errMsg)}</span>`;
      }
    } catch (err) {
      completedBytesBefore += fileSize;
      fails.push({ name: item.file.name, err: err.message });
      failedItemsToRetry.push(item);
      if (stEl) stEl.innerHTML = `<span style="color:#dc2626;">❌ ${escapeHtml(err.message)}</span>`;
    }
  }

  state.lastFailedUploadItems = failedItemsToRetry;
  if (successes.length > 0) {
    state.uploadQueueFiles = failedItemsToRetry.slice();
    state.grafiche0840Items = [];
    renderUploadQueueList();
    aggiornaGlobalKpiStrip();
  }
  const totalSec = Math.max(0.2, (performance.now() - batchStartTs) / 1000);
  const avgSpeedBps = speedSamples.length
    ? speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length
    : (totalBytesAll / totalSec);

  const last = successes[successes.length - 1] || {};
  const cleanTabTarget = last.tabName || folderName.replace(/[\[\]\*?:/\\']/g, '').replace(/\s+/g, '_').trim();
  const uploadedItems = successes.map((s) => ({
    name: s.fileName || s.stanza || 'Foto',
    url: s.url || '',
    stanza: s.stanza || 'Immobile',
    tipo: s.tipo || 'foto'
  }));
  renderUploadFinalSummaryUI({
    total,
    successCount: successes.length,
    fails,
    totalBytesAll,
    avgSpeedBps,
    totalSec,
    cleanTabTarget,
    cartellaImmobileUrl: last.cartellaImmobileUrl || '',
    sheetUrl: last.sheetUrl || '',
    uploadedItems
  });
}

function renderUploadedThumbsHtml(list = []) {
  if (!list.length) {
    return '<div class="muted" style="font-size:12px;">Nessuna miniatura disponibile al momento.</div>';
  }
  return list.map((it, idx) => {
    const url = String(it.url || '').trim();
    const tipo = String(it.tipo || 'foto').toLowerCase();
    const isVid = tipo === 'video' || /\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(String(it.name || ''));
    const is360 = tipo === '360' || String(it.stanza || '').toLowerCase().includes('360');
    const badge = isVid ? '🎥 VIDEO' : (is360 ? '🌐 360°' : '📷');
    const lbl = it.stanza || it.name || `Media ${idx + 1}`;
    const mediaHtml = isVid
      ? (url
          ? `<video src="${escapeHtml(url)}" muted playsinline preload="metadata"></video>`
          : '<span style="font-size:28px;">🎥</span>')
      : (url
          ? `<img src="${escapeHtml(url)}" data-drive-thumb-url="${escapeHtml(url)}" referrerpolicy="no-referrer" loading="lazy" alt="${escapeHtml(lbl)}">`
          : '<span style="font-size:24px;">🖼️</span>');
    return `
      <a class="uploaded-thumb-card" href="${escapeHtml(url || '#')}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(lbl)}">
        <div class="uploaded-thumb-media">
          ${mediaHtml}
          <span class="uploaded-thumb-badge">${badge}</span>
        </div>
        <div class="uploaded-thumb-label">${escapeHtml(lbl)}</div>
      </a>
    `;
  }).join('');
}

function hydrateUploadedDriveThumbs(container) {
  if (!container) return;
  container.querySelectorAll('img[data-drive-thumb-url]').forEach((img) => {
    img.onerror = async () => {
      if (img.dataset.retried) return;
      img.dataset.retried = '1';
      const u = img.dataset.driveThumbUrl;
      try {
        const dataUrl = await nativeOrWebFetchText(u, true);
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          img.src = dataUrl;
        }
      } catch {}
    };
  });
}

function renderUploadFinalSummaryUI({ total, successCount, fails, totalBytesAll, avgSpeedBps, totalSec, cleanTabTarget, cartellaImmobileUrl, sheetUrl, uploadedItems = [] }) {
  const progWrap = $('#drvUploadProgress');
  const pBar = $('#drvUploadBar');
  const pPct = $('#drvUploadPct');
  const pLbl = $('#drvUploadStatus');
  const pSpeed = $('#drvUploadSpeedBadge');
  const pTransferred = $('#drvUploadTransferred');
  const pEta = $('#drvUploadEta');
  const resBox = $('#drvUploadResultBox');
  const btn = $('#btnDrvUploadAll');

  if (progWrap) progWrap.style.display = 'block';
  if (pBar) pBar.style.width = '100%';
  if (pPct) pPct.textContent = '100%';
  if (pSpeed) pSpeed.textContent = `⚡ Media ${formatSpeedReadable(avgSpeedBps || 0)}`;
  if (pTransferred) pTransferred.textContent = `📦 ${formatBytesMB(totalBytesAll || 0)}`;
  if (pEta) pEta.textContent = `⏱️ Completato in ${Number(totalSec || 0).toFixed(1)}s`;
  if (pLbl) {
    pLbl.textContent = fails.length === 0
      ? `✅ OK! Tutti i ${total} file caricati su Drive!`
      : `⚠️ Attenzione: ${fails.length} su ${total} foto/video NON caricati su Drive!`;
  }
  if (btn) btn.disabled = false;

  if (fails.length > 0) {
    showToast(`⚠️ Vedi che ${fails.length} foto/video non sono state caricate su Drive!`);
  } else {
    showToast(`✅ Caricamento su Drive completato: ${successCount}/${total} OK!`);
  }

  const failsHtml = fails.length > 0
    ? `<div style="background:#fef2f2; border:1.5px solid #ef4444; color:#991b1b; padding:12px; border-radius:12px; margin-bottom:10px;">
        <strong>⚠️ ATTENZIONE: vedi che ${fails.length} su ${total} foto/video NON sono state caricate su Drive!</strong>
        <ul style="margin:6px 0 8px 18px; padding:0; font-size:12px;">
          ${fails.map(f => `<li><strong>${escapeHtml(f.name)}</strong>: ${escapeHtml(f.err || 'Errore')}</li>`).join('')}
        </ul>
        <button type="button" id="btnRetryFailedUploads" class="btn btn-danger btn-sm" style="width:100%;">🔄 Riprova SOLO le ${fails.length} foto non caricate</button>
      </div>`
    : '';
  const initialThumbs = uploadedItems.filter((x) => x && (x.url || x.name));
  if (resBox) {
    resBox.innerHTML = `<div class="info-banner ${fails.length ? '' : 'gold-banner'}">
      ${failsHtml}
      ${fails.length === 0 ? `✅ <strong>Drive: ${successCount}/${total} Foto/Video Caricati OK</strong> (velocità media ${formatSpeedReadable(avgSpeedBps || 0)})` : '⚠️ <strong>CARICAMENTO PARZIALE SU GOOGLE DRIVE</strong>'}<br>
      Archiviati <strong>${successCount}/${total}</strong> file sul Foglio <strong>${escapeHtml(cleanTabTarget)}</strong> con testi descrittivi da Colonna F per DarIA!
      <div class="uploaded-thumbs-wrap" id="drvUploadedThumbsBox">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <strong style="font-size:13px; color:#92400e;" id="drvUploadedThumbsTitle">📸 Miniature su Google Drive (${initialThumbs.length})</strong>
          <span class="muted" style="font-size:11px;">Tocca una miniatura per aprirla</span>
        </div>
        <div class="uploaded-thumbs-grid" id="drvUploadedThumbsGrid">${renderUploadedThumbsHtml(initialThumbs)}</div>
      </div>
      <div style="display:flex; gap:12px; flex-wrap:wrap; margin:8px 0;">
        ${cartellaImmobileUrl ? `<a href="${cartellaImmobileUrl}" target="_blank" style="color:#0284c7; font-weight:800;">📂 Apri Cartella Immobile Drive ↗</a>` : ''}
        ${sheetUrl ? `<a href="${sheetUrl}" target="_blank" style="color:#b45309; font-weight:800;">📊 Apri Foglio Google Sheet ↗</a>` : ''}
        ${cleanTabTarget ? `<a href="${GAS_WEBAPP_URL}?page=report_proprietario&tab=${encodeURIComponent(cleanTabTarget)}" target="_blank" style="color:#047857; font-weight:800;">🤖 Pagina Proprietario XML (Bot 48h) ↗</a>` : ''}
      </div>
      <div class="row-actions" style="margin-top:8px;">
        <button type="button" class="btn btn-emerald btn-sm" id="btnPostUpOpenGal" style="flex:1;">🖼️ Apri in Galleria Foto</button>
        <button type="button" class="btn btn-cyan btn-sm" id="btnPostUpOpenReel" style="flex:1;">🎬 Genera Subito Video Reel 9:16</button>
        <button type="button" class="btn btn-gold btn-sm" id="btnPostUpOpenSuno" style="width:auto; flex:1;">🎵 Crea Canzone 3+ Min</button>
      </div>
      <div style="margin-top:6px; font-weight:800;">— Immobiliare Giancani</div>
    </div>`;
    hydrateUploadedDriveThumbs($('#drvUploadedThumbsGrid'));
  }

  if (cleanTabTarget) {
    nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(cleanTabTarget)}`, false)
      .then((txt) => {
        const parsed = JSON.parse(txt || '{}');
        const remoteItems = (parsed.items || [])
          .filter((x) => x && x.url)
          .map((x) => ({ name: x.stanza || 'Foto', url: x.url, stanza: x.stanza || 'Immobile', tipo: x.tipo || 'foto' }));
        if (!remoteItems.length) return;
        const merged = [];
        const seen = new Set();
        [...remoteItems, ...initialThumbs].forEach((m) => {
          const k = m.url || m.name;
          if (!k || seen.has(k)) return;
          seen.add(k);
          merged.push(m);
        });
        const gridEl = $('#drvUploadedThumbsGrid');
        const titleEl = $('#drvUploadedThumbsTitle');
        if (gridEl && merged.length) {
          gridEl.innerHTML = renderUploadedThumbsHtml(merged);
          hydrateUploadedDriveThumbs(gridEl);
        }
        if (titleEl && merged.length) {
          titleEl.textContent = `📸 Tutte le Foto/Video su Google Drive (${merged.length})`;
        }
      })
      .catch(() => {});
  }

  if ($('#btnRetryFailedUploads')) {
    $('#btnRetryFailedUploads').onclick = () => avviaUploadSuDriveESheet(true);
  }
  if ($('#btnPostUpOpenGal')) {
    $('#btnPostUpOpenGal').onclick = () => {
      selezionaInsSubTab('galleria');
      caricaMediaFoglioSheet(cleanTabTarget);
    };
  }
  if ($('#btnPostUpOpenReel')) {
    $('#btnPostUpOpenReel').onclick = () => apriModalGeneraReelGalleria(cleanTabTarget);
  }
  if ($('#btnPostUpOpenSuno')) {
    $('#btnPostUpOpenSuno').onclick = () => $('#btnOpenSunoModal')?.click();
  }

  caricaCartelleDrive();
  caricaElencoFogliSheet();
}

function applicaStatoBgUploadNative(st, isFinalEvent = false) {
  if (!st || !st.total) return;
  const progWrap = $('#drvUploadProgress');
  const pBar = $('#drvUploadBar');
  const pPct = $('#drvUploadPct');
  const pLbl = $('#drvUploadStatus');
  const pSpeed = $('#drvUploadSpeedBadge');
  const pTransferred = $('#drvUploadTransferred');
  const pEta = $('#drvUploadEta');
  const reportBox = $('#drvUploadFilesReportBox');
  const btn = $('#btnDrvUploadAll');

  if (progWrap) progWrap.style.display = 'block';
  const items = Array.isArray(st.items) ? st.items : [];
  if (reportBox && !reportBox.children.length && items.length) {
    reportBox.innerHTML = items.map((it, idx) => {
      const mb = ((it.bytes || 0) / (1024 * 1024)).toFixed(2);
      return `<div class="upload-report-row" id="up-rep-row-${idx}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:62%;font-weight:700;">📤 ${escapeHtml(it.name || `file_${idx + 1}`)} <small class="muted">(${mb} MB)</small></span>
        <span id="up-rep-status-${idx}" style="color:#d97706;font-weight:800;">⏳ In attesa...</span>
      </div>`;
    }).join('');
  }

  items.forEach((it, i) => {
    const stEl = $(`#up-rep-status-${i}`);
    if (!stEl) return;
    if (it.status === 'ok') stEl.innerHTML = `<span style="color:#059669;">✅ Caricato (${escapeHtml(it.stanza || '')})</span>`;
    else if (it.status === 'fail') stEl.innerHTML = `<span style="color:#dc2626;">❌ ${escapeHtml(it.error || 'Errore')}</span>`;
    else if (it.status === 'uploading') stEl.innerHTML = `🚀 Invio ${st.currentPct || 0}% (${formatSpeedReadable(st.currentSpeedBps || 0)})`;
    else stEl.innerHTML = '📡 In coda background...';
  });

  if (st.running && !st.finished) {
    const pct = Math.min(99, Math.max(4, Math.round(((Number(st.doneCount || 0) + ((st.currentPct || 0) / 100)) / Math.max(1, st.total)) * 100)));
    const remaining = Math.max(0, (st.totalBytes || 0) - (st.uploadedBytes || 0));
    const spd = st.currentSpeedBps || st.avgSpeedBps || 0;
    const etaSec = spd > 0 ? Math.max(1, Math.round(remaining / spd)) : 0;
    if (pBar) pBar.style.width = `${pct}%`;
    if (pPct) pPct.textContent = `${pct}%`;
    if (pSpeed) pSpeed.textContent = `⚡ ${formatSpeedReadable(spd)}`;
    if (pTransferred) pTransferred.textContent = `📦 ${formatBytesMB(st.uploadedBytes || 0)} / ${formatBytesMB(st.totalBytes || 0)}`;
    if (pEta) pEta.textContent = etaSec > 0 ? `⏱️ ~${etaSec}s rimasti` : '⏱️ Background attivo...';
    if (pLbl) pLbl.textContent = `📡 Upload background ${(st.doneCount || 0) + 1}/${st.total} (anche a schermo spento)...`;
    if (btn) btn.disabled = true;
    return;
  }

  if (st.finished) {
    const fails = [];
    const failedQueue = [];
    const srcQueue = state.activeBgUploadTargetQueue || [];
    items.forEach((it, idx) => {
      if (it.status === 'fail') {
        fails.push({ name: it.name, err: it.error || 'Errore' });
        if (srcQueue[idx]) failedQueue.push(srcQueue[idx]);
      }
    });
    if (state._lastBgUploadFinishedTs === st.updatedAt && !isFinalEvent) return;
    state._lastBgUploadFinishedTs = st.updatedAt;

    if (st.successCount > 0 && srcQueue.length) {
      state.lastFailedUploadItems = failedQueue;
      state.uploadQueueFiles = failedQueue.slice();
      state.grafiche0840Items = [];
      renderUploadQueueList();
      aggiornaGlobalKpiStrip();
    }
    const uploadedItems = items
      .filter((it) => it && it.status === 'ok' && it.url)
      .map((it) => ({ name: it.name, url: it.url, stanza: it.stanza || 'Immobile', tipo: it.tipo || 'foto' }));
    const cleanTab = st.lastTabName || String(st.folderName || 'Immobile').replace(/[\[\]\*?:/\\']/g, '').replace(/\s+/g, '_').trim();
    renderUploadFinalSummaryUI({
      total: st.total,
      successCount: st.successCount || 0,
      fails,
      totalBytesAll: st.totalBytes || 0,
      avgSpeedBps: st.avgSpeedBps || 0,
      totalSec: st.elapsedSec || 1,
      cleanTabTarget: cleanTab,
      cartellaImmobileUrl: st.lastFolderUrl || '',
      sheetUrl: st.lastSheetUrl || '',
      uploadedItems
    });
  }
}

window.__onBgUploadProgress = (jsonStr) => {
  try { applicaStatoBgUploadNative(JSON.parse(jsonStr || '{}'), false); } catch {}
};
window.__onBgUploadComplete = (jsonStr) => {
  try { applicaStatoBgUploadNative(JSON.parse(jsonStr || '{}'), true); } catch {}
};

function syncBgUploadUiFromNative() {
  try {
    if (window.GiancaniNative && typeof window.GiancaniNative.getBackgroundUploadStatus === 'function') {
      const raw = window.GiancaniNative.getBackgroundUploadStatus();
      const st = JSON.parse(raw || '{}');
      if (st && st.total && (st.running || (st.finished && Date.now() - (st.updatedAt || 0) < 3600000))) {
        applicaStatoBgUploadNative(st, false);
      }
    }
  } catch {}
}

async function caricaCartelleDrive() {
  const grid = $('#drvFoldersGrid');
  const cnt = $('#drvFoldersCount');
  const selUp = $('#drvUploadSelectExisting');
  const selPick = $('#drvSelectFolderPicker');
  if (cnt) cnt.textContent = '⏳ Scansione cartelle Google Drive...';
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_drive_folders`);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.folders || []);
    state.driveFolders = list;
    if (cnt) cnt.textContent = `📂 ${list.length} cartelle Google Drive trovate`;
    if (selUp) {
      selUp.innerHTML = '<option value="">✨ Crea nuova cartella &amp; nuovo Foglio Sheet (scrivi il nome sotto)...</option>' +
        list.map((f) => `<option value="${escapeHtml(f.cleanName || f.name)}">📂 ${escapeHtml(f.cleanName || f.name)}</option>`).join('');
    }
    if (selPick) {
      selPick.innerHTML = '<option value="">📱 Scegli una Cartella Google Drive (1-Tap)...</option>' +
        list.map((f) => {
          const cCount = (typeof f.fileCount === 'number' && f.fileCount > 0) ? ` (${f.fileCount} file)` : '';
          return `<option value="${escapeHtml(f.id || f.name)}">📂 ${escapeHtml(f.cleanName || f.name)}${cCount}</option>`;
        }).join('');
    }
    renderGrigliaCartelleDrive($('#drvSearchFolder')?.value || '');
  } catch (err) {
    if (cnt) cnt.textContent = `⚠️ Drive offline o non connesso (${err.message})`;
    if (grid) grid.innerHTML = '';
  }
}

function renderGrigliaCartelleDrive(query) {
  const grid = $('#drvFoldersGrid');
  if (!grid) return;
  const q = (query || '').trim().toLowerCase();
  const list = state.driveFolders.filter((f) => !q || `${f.name} ${f.cleanName} ${f.id}`.toLowerCase().includes(q));
  if (!list.length) { grid.innerHTML = '<div class="muted" style="padding:8px;">Nessuna cartella trovata.</div>'; return; }
  grid.innerHTML = list.slice(0, 60).map((f) => {
    const isSel = state.selectedFolder && state.selectedFolder.id === f.id;
    const fCount = typeof f.fileCount === 'number' && f.fileCount > 0 ? `🖼️ ${f.fileCount} file` : '📁 Google Drive';
    return `<div class="drive-card${isSel ? ' selected' : ''}" data-fid="${escapeHtml(f.id)}">
      <div class="drive-card-title">${escapeHtml(f.cleanName || f.name)}</div>
      <div class="drive-card-sub" style="display:flex;justify-content:space-between;align-items:center;">
        <span>${fCount}</span>
        <strong>${isSel ? '✅ Selezionata' : '👁️ Anteprima'}</strong>
      </div>
    </div>`;
  }).join('');
  grid.querySelectorAll('.drive-card').forEach((card) => {
    card.onclick = () => {
      const fObj = state.driveFolders.find((x) => x.id === card.dataset.fid);
      if (fObj) selezionaCartellaDrive(fObj);
    };
  });
}

async function selezionaCartellaDrive(folder) {
  state.selectedFolder = folder;
  if ($('#drvSelectFolderPicker')) $('#drvSelectFolderPicker').value = folder.id || folder.name;
  if ($('#drvSyncManualFolderInput')) $('#drvSyncManualFolderInput').value = folder.id || folder.cleanName || folder.name;
  renderGrigliaCartelleDrive($('#drvSearchFolder')?.value || '');
  $('#drvFolderDetailBox').style.display = 'block';
  $('#drvSelectedFolderTitle').textContent = `📂 ${folder.cleanName || folder.name}`;
  $('#drvSelectedFolderLink').href = folder.url || `https://drive.google.com/drive/folders/${folder.id}`;
  $('#drvFolderPreviewGrid').innerHTML = '<span class="muted">⏳ Caricamento anteprima foto/video dalla cartella...</span>';
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_drive_folder_preview&id=${encodeURIComponent(folder.id)}`);
    const data = await res.json();
    const files = Array.isArray(data) ? data : (data.files || []);
    state.selectedFolderFiles = files;
    $('#drvSelectedFolderTitle').textContent = `📂 ${folder.cleanName || folder.name} (${files.length} file)`;
    $('#drvFolderPreviewGrid').innerHTML = files.length
      ? files.map((f) => {
          const url = f.url || (f.id ? `https://lh3.googleusercontent.com/d/${f.id}` : '');
          const isVid = f.tipo === 'video' || (f.mime && f.mime.includes('video'));
          const is360 = f.tipo === '360' || (f.name || '').toLowerCase().includes('360');
          return isVid
            ? `<div class="drive-thumb" style="display:flex;align-items:center;justify-content:center;font-size:24px;">🎥</div>`
            : `<div class="drive-thumb"><img src="${escapeHtml(url)}" alt="">${is360 ? '<span style="position:absolute;bottom:2px;right:2px;font-size:9px;background:#0284c7;color:#fff;padding:1px 4px;border-radius:4px;">360°</span>' : ''}</div>`;
        }).join('')
      : '<span class="muted">Cartella vuota.</span>';
  } catch (err) {
    $('#drvFolderPreviewGrid').innerHTML = `<span class="muted">Errore: ${escapeHtml(err.message)}</span>`;
  }
}

async function caricaElencoFogliSheet() {
  const sel = $('#drvSheetSelect');
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_elenco_immobili`);
    const data = await res.json();
    state.sheetImmobili = data.immobili || [];
    if (data.sheetUrl && $('#btnOpenMasterSheet')) $('#btnOpenMasterSheet').href = data.sheetUrl;
    const opts = '<option value="">-- Seleziona Foglio Immobile --</option>' +
      state.sheetImmobili.map((im) => `<option value="${escapeHtml(im.tabName || im.name)}">📄 ${escapeHtml(im.nome || im.label || im.tabName)}</option>`).join('');
    if (sel) sel.innerHTML = opts;
    if ($('#selLiveImmobile')) $('#selLiveImmobile').innerHTML = opts;
    aggiornaGlobalKpiStrip();
  } catch {
    if (sel) sel.innerHTML = '<option value="">⚠️ Errore caricamento fogli</option>';
  }
}

async function caricaMediaFoglioSheet(tabName) {
  state.activeSheetTab = tabName;
  state.galSelectedIndices.clear();
  if ($('#drvSheetSelect') && $('#drvSheetSelect').value !== tabName) $('#drvSheetSelect').value = tabName;
  const listBox = $('#drvSheetItemsList');
  const bar = $('#drvSheetActionsBar');
  const bottomBox = $('#galBottomSaveBox');
  listBox.innerHTML = '<div class="muted" style="padding:18px;text-align:center;">⏳ Caricamento media, stanze e testi Colonna F...</div>';
  if (bar) bar.style.display = 'none';
  if (bottomBox) bottomBox.style.display = 'none';
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(tabName)}`);
    const data = await res.json();
    const items = (data.items || []).map((it, i) => ({
      ...it,
      rowIndex: it.rowIndex || (i + 2),
      tipo: (it.tipo || 'foto').toLowerCase(),
      stanza: (!it.stanza || it.stanza.toLowerCase().startsWith('ambiente'))
        ? estraiTipoImmobileDaNomeCartella(tabName)
        : it.stanza,
      logoPos: it.tipo === '360' ? '360_nadir' : 'centrale_semitrasparente'
    }));
    state.activeSheetScheda = data.scheda || {
      tipoImmobile: estraiTipoImmobileDaNomeCartella(tabName),
      zona: tabName.replace(/_/g, ' '),
      metriQuadri: '120 metri quadri',
      prezzo: 'Trattativa Riservata',
      stato: 'rifinito e ristrutturato a nuovo',
      statoDettaglio: '',
      noteDaria: ''
    };
    state.activeSheetItems = items;
    aggiornaContatoriFiltriGalleria();
    if (!items.length) {
      listBox.innerHTML = '<div class="muted" style="padding:18px;text-align:center;">📭 Nessun media trovato in questo foglio.</div>';
      return;
    }
    if (bar) bar.style.display = 'flex';
    if (bottomBox) bottomBox.style.display = 'block';
    renderGalleriaSheetCards();
  } catch (err) {
    listBox.innerHTML = `<div class="muted">Errore caricamento galleria: ${escapeHtml(err.message)}</div>`;
  }
}

function aggiornaContatoriFiltriGalleria() {
  const all = state.activeSheetItems || [];
  if ($('#galCntTutti')) $('#galCntTutti').textContent = String(all.length);
  if ($('#galCntFoto')) $('#galCntFoto').textContent = String(all.filter((x) => x.tipo === 'foto').length);
  if ($('#galCntVideo')) $('#galCntVideo').textContent = String(all.filter((x) => x.tipo === 'video').length);
  if ($('#galCnt360')) $('#galCnt360').textContent = String(all.filter((x) => x.tipo === '360').length);
  if ($('#galSelCountLabel')) {
    const n = state.galSelectedIndices.size;
    $('#galSelCountLabel').textContent = `${n} selezionat${n === 1 ? 'o' : 'i'}`;
  }
}

function renderGalleriaSheetCards() {
  const listBox = $('#drvSheetItemsList');
  if (!listBox) return;
  const filtro = state.galFilterType || 'tutti';
  const schedaSheet = state.activeSheetScheda || { tipoImmobile: estraiTipoImmobileDaNomeCartella(state.activeSheetTab), zona: state.activeSheetTab.replace(/_/g, ' '), metriQuadri: '120 metri quadri' };
  const { geminiKey } = getSettings();

  const visible = state.activeSheetItems
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => filtro === 'tutti' || it.tipo === filtro);

  aggiornaContatoriFiltriGalleria();

  if (!visible.length) {
    listBox.innerHTML = `<div class="muted" style="padding:16px;text-align:center;">Nessun elemento per il filtro "${escapeHtml(filtro.toUpperCase())}".</div>`;
    return;
  }

  const wmOptsHtml = WATERMARK_POSIZIONI.map((w) => `<option value="${escapeHtml(w.val)}">${escapeHtml(w.label)}</option>`).join('');

  listBox.innerHTML = visible.map(({ it, idx }) => {
    const isSel = state.galSelectedIndices.has(idx);
    const isVid = it.tipo === 'video';
    const is360 = it.tipo === '360';
    const badgeCls = isVid ? 'video' : (is360 ? 's360' : 'foto');
    const badgeIcon = isVid ? '🎥 VIDEO' : (is360 ? '🌐 360°' : '📷 FOTO');
    const rowKey = `${state.activeSheetTab}_${it.rowIndex}`;
    const isEscluso = Boolean(state.galExcludedMap[rowKey]);

    return `
      <div class="gallery-card-gen${isSel ? ' selected' : ''}" id="gal-card-${idx}">
        <div class="gal-card-media-box">
          <input type="checkbox" class="gal-select-chk" data-galchk="${idx}" ${isSel ? 'checked' : ''}>
          <span class="gal-type-badge ${badgeCls}">${badgeIcon} • Riga ${it.rowIndex}</span>
          ${isVid
            ? `<video src="${escapeHtml(it.url)}" controls preload="metadata"></video>`
            : `<img src="${escapeHtml(it.url)}" alt="${escapeHtml(it.stanza)}">`
          }
        </div>
        <div class="gal-card-body">
          <div style="display:flex; gap:5px;">
            <input type="text" data-shstanza="${idx}" value="${escapeHtml(it.stanza)}" style="flex:1; font-weight:800;" placeholder="Nome Stanza (es. Bagno, Cucina...)">
            <button type="button" class="btn btn-gold btn-sm" style="width:auto;" data-shsavestanza="${idx}" title="Salva Nome Stanza e Genera Descrizione Emozionale Colonna F">💾</button>
          </div>
          ${renderSmartStanzeChipsInlineHtml(idx, 'sh')}

          <textarea style="min-height:76px; font-size:12.5px;" data-shcolf="${idx}">${escapeHtml(it.testo || '')}</textarea>

          <div class="gal-controls-row">
            <button type="button" class="gal-icon-btn" data-shtts="${idx}" title="Ascolta Lettura Voce">🔊</button>
            <button type="button" class="gal-icon-btn" data-shtpl="${idx}" title="11 Template Emozionali Colonna F">🪄</button>
            <button type="button" class="gal-icon-btn" data-shvis="${idx}" title="Analizza con Gemini Vision AI">🤖</button>
            ${!isVid ? `<button type="button" class="gal-icon-btn" data-shedit="${idx}" title="Editor Foto, Privacy & Nadir 360°">🎨</button>` : ''}
            <button type="button" class="gal-icon-btn" data-shadd="${idx}" title="Porta nello Studio Video">🎬</button>
            <button type="button" class="gal-icon-btn" style="color:#dc2626;" data-shdel="${idx}" title="Elimina Media">🗑️</button>
          </div>

          ${!isVid ? `
            <button type="button" class="btn ${is360 ? 'btn-cyan' : 'btn-outline'} btn-sm" data-shtoggle360="${idx}" style="width:100%;">
              ${is360 ? '🌐 360° ATTIVA (Tocca per Foto Standard)' : '🌐 TRASFORMA IN FOTO 360° SFERICA'}
            </button>
          ` : ''}
          ${is360 ? `
            <button type="button" class="btn btn-cyan btn-sm" data-shpano="${idx}" style="width:100%;">🌐 PROVA VISTA SFERICA 360° INTERATTIVA</button>
          ` : ''}

          <button type="button" class="btn-inonda-toggle ${isEscluso ? 'off' : 'on'}" data-shinonda="${idx}">
            ${isEscluso ? '🔴 ESCLUSO DALLA DIRETTA (Tocca per Abilitare)' : '🟢 IN ONDA NELLA DIRETTA (Tocca per Saltare)'}
          </button>

          <div>
            <label style="margin:2px 0;">🎨 Posizione Logo Watermark (Miniatura):</label>
            <select data-shlogopos="${idx}" style="padding:6px 8px; font-size:11.5px;">${wmOptsHtml}</select>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Imposta valore select watermark per ciascuna card
  visible.forEach(({ it, idx }) => {
    const sel = listBox.querySelector(`[data-shlogopos="${idx}"]`);
    if (sel) sel.value = it.logoPos || (it.tipo === '360' ? '360_nadir' : 'centrale_semitrasparente');
  });

  const bindSubDetailsForSheet = (idx, stName) => {
    const subBar = $(`#sh-subbar-${idx}`);
    if (!subBar) return;
    const details = getSottoDettagliStanza(stName);
    subBar.style.display = 'flex';
    subBar.innerHTML = `<span style="font-size:10px; color:#047857; font-weight:800;">✨ Particolari:</span>` +
      details.map((d) => `<button type="button" class="smart-subchip" data-shsubdet="${escapeHtml(d)}">+ ${escapeHtml(d)}</button>`).join('');
    subBar.querySelectorAll('[data-shsubdet]').forEach((sb) => {
      sb.onclick = () => {
        const it = state.activeSheetItems[idx];
        const combined = `${stName} ${sb.dataset.shsubdet}`.trim();
        it.stanza = combined;
        it.testo = generaTestoDescrittivoStanza(combined, schedaSheet, state.activeSheetTab);
        const inp = listBox.querySelector(`[data-shstanza="${idx}"]`);
        const ta = listBox.querySelector(`[data-shcolf="${idx}"]`);
        if (inp) inp.value = it.stanza;
        if (ta) ta.value = it.testo;
        showToast(`✨ Stanza e Colonna F aggiornate: ${combined}`);
      };
    });
  };

  listBox.querySelectorAll('[data-galchk]').forEach((chk) => {
    chk.onchange = () => {
      const idx = Number(chk.dataset.galchk);
      if (chk.checked) state.galSelectedIndices.add(idx);
      else state.galSelectedIndices.delete(idx);
      $(`#gal-card-${idx}`)?.classList.toggle('selected', chk.checked);
      aggiornaContatoriFiltriGalleria();
    };
  });
  listBox.querySelectorAll('[data-shstanza]').forEach((inp) => {
    inp.oninput = () => { state.activeSheetItems[Number(inp.dataset.shstanza)].stanza = inp.value; };
    inp.onfocus = () => bindSubDetailsForSheet(Number(inp.dataset.shstanza), inp.value);
  });
  listBox.querySelectorAll('[data-shcolf]').forEach((ta) => {
    ta.oninput = () => { state.activeSheetItems[Number(ta.dataset.shcolf)].testo = ta.value; };
  });
  listBox.querySelectorAll('[data-shlogopos]').forEach((sel) => {
    sel.onchange = () => { state.activeSheetItems[Number(sel.dataset.shlogopos)].logoPos = sel.value; };
  });
  listBox.querySelectorAll('[data-sh-quickst]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shQuickst);
      const stName = b.dataset.stname;
      const it = state.activeSheetItems[idx];
      it.stanza = stName;
      it.testo = generaTestoDescrittivoStanza(stName, schedaSheet, state.activeSheetTab);
      const inp = listBox.querySelector(`[data-shstanza="${idx}"]`);
      const ta = listBox.querySelector(`[data-shcolf="${idx}"]`);
      if (inp) inp.value = stName;
      if (ta) ta.value = it.testo;
      bindSubDetailsForSheet(idx, stName);
      showToast(`🏠 "${stName}" + Descrizione Colonna F generata!`);
    };
  });
  listBox.querySelectorAll('[data-shsmart]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shsmart);
      apriCatalogoStanzeModal((stName) => {
        state.activeSheetItems[idx].stanza = stName;
        state.activeSheetItems[idx].testo = generaTestoDescrittivoStanza(stName, schedaSheet, state.activeSheetTab);
        renderGalleriaSheetCards();
      });
    };
  });
  listBox.querySelectorAll('[data-shsavestanza], [data-shtpl]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shsavestanza ?? b.dataset.shtpl);
      const it = state.activeSheetItems[idx];
      it.testo = generaTestoDescrittivoStanza(it.stanza, schedaSheet, state.activeSheetTab);
      const ta = listBox.querySelector(`[data-shcolf="${idx}"]`);
      if (ta) ta.value = it.testo;
      showToast(`💾 Stanza "${it.stanza}" e Colonna F pronte!`);
    };
  });
  listBox.querySelectorAll('[data-shvis]').forEach((b) => {
    b.onclick = async () => {
      const idx = Number(b.dataset.shvis);
      const it = state.activeSheetItems[idx];
      b.disabled = true; b.textContent = '⏳';
      const resVis = await analizzaFotoConGeminiVision(it.url, it.stanza, schedaSheet, geminiKey);
      it.testo = resVis.testo;
      const ta = listBox.querySelector(`[data-shcolf="${idx}"]`);
      if (ta) ta.value = it.testo;
      b.disabled = false; b.textContent = '🤖';
      showToast(resVis.motivo);
    };
  });
  listBox.querySelectorAll('[data-shtts]').forEach((b) => {
    b.onclick = () => leggiFraseConTTS(state.activeSheetItems[Number(b.dataset.shtts)]?.testo || '');
  });
  listBox.querySelectorAll('[data-shedit]').forEach((b) => {
    b.onclick = () => apriModalPhotoEditor(-1, Number(b.dataset.shedit));
  });
  listBox.querySelectorAll('[data-shadd]').forEach((b) => {
    b.onclick = () => {
      const it = state.activeSheetItems[Number(b.dataset.shadd)];
      if (it?.url) {
        state.mediaFiles.push({ name: `${it.stanza || 'Clip'}.jpg`, url: it.url, tipo: it.tipo === 'video' ? 'video' : 'foto', fromDrive: true });
        state.mediaDurations.push(4);
        aggiornaListaMedia();
        showToast(`🎬 "${it.stanza}" aggiunta allo Studio Video!`);
      }
    };
  });
  listBox.querySelectorAll('[data-shdel]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shdel);
      const it = state.activeSheetItems[idx];
      if (!it || !confirm(`Rimuovere "${it.stanza}" dalla galleria?`)) return;
      state.activeSheetItems.splice(idx, 1);
      state.galSelectedIndices.clear();
      renderGalleriaSheetCards();
      showToast('🗑️ Elemento rimosso (clicca Salva Tutte le Modifiche per confermare su Sheet).');
    };
  });
  listBox.querySelectorAll('[data-shtoggle360]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shtoggle360);
      const it = state.activeSheetItems[idx];
      it.tipo = it.tipo === '360' ? 'foto' : '360';
      it.logoPos = it.tipo === '360' ? '360_nadir' : 'centrale_semitrasparente';
      renderGalleriaSheetCards();
      showToast(it.tipo === '360' ? '🌐 Trasformata in Foto 360° Sferica!' : '🖼️ Impostata come Foto Standard.');
    };
  });
  listBox.querySelectorAll('[data-shpano]').forEach((b) => {
    b.onclick = () => {
      const it = state.activeSheetItems[Number(b.dataset.shpano)];
      if (it?.url) apriVistaSferica360Modal(it.url, it.stanza);
    };
  });
  listBox.querySelectorAll('[data-shinonda]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.shinonda);
      const it = state.activeSheetItems[idx];
      const rowKey = `${state.activeSheetTab}_${it.rowIndex}`;
      state.galExcludedMap[rowKey] = !state.galExcludedMap[rowKey];
      renderGalleriaSheetCards();
      showToast(state.galExcludedMap[rowKey] ? '🔴 Ambiente escluso dalla Diretta Live' : '🟢 Ambiente abilitato In Onda nella Diretta Live');
    };
  });
}

async function avviaBulkVisionAIGalleria() {
  if (!state.activeSheetItems.length) { showToast('Carica prima un immobile in Galleria!'); return; }
  const { geminiKey } = getSettings();
  const schedaSheet = state.activeSheetScheda || { tipoImmobile: estraiTipoImmobileDaNomeCartella(state.activeSheetTab), zona: state.activeSheetTab.replace(/_/g, ' '), metriQuadri: '120 metri quadri' };
  const indices = state.galSelectedIndices.size > 0
    ? Array.from(state.galSelectedIndices)
    : state.activeSheetItems.map((_, i) => i);

  showToast(`🤖 Avvio AI Visione Stanze su ${indices.length} elementi...`);
  for (const idx of indices) {
    const it = state.activeSheetItems[idx];
    if (!it || it.tipo === 'video') continue;
    const resVis = await analizzaFotoConGeminiVision(it.url, it.stanza, schedaSheet, geminiKey);
    it.testo = resVis.testo;
  }
  renderGalleriaSheetCards();
  showToast(`✅ Visione AI completata su ${indices.length} stanze! Clicca Salva per registrare su Sheet.`);
}

async function salvaModificheColonnaFSuSheet() {
  if (!state.activeSheetTab || !state.activeSheetItems.length) return;
  showToast('💾 Salvataggio di tutte le modifiche su Google Sheets...');
  const modifiche = state.activeSheetItems.map((it) => ({
    rowIndex: it.rowIndex,
    stanza: it.stanza,
    testo: forzaBrandingChiusura(it.testo),
    tipo: it.tipo || 'foto'
  }));
  try {
    const res = await gasPostJson({ action: 'salva_modifiche_galleria', tabName: state.activeSheetTab, modifiche });
    showToast(res?.success ? `🎉 Tutte le ${modifiche.length} modifiche (Stanze, Colonna F e 360°) salvate su Sheet!` : '⚠️ Errore salvataggio');
  } catch (err) { showToast('❌ Errore: ' + err.message); }
}

function importaFoglioSheetNelMontaggio() {
  if (!state.activeSheetItems.length) return;
  const colFAll = [];
  let added = 0;
  state.activeSheetItems.forEach((it) => {
    if (it.testo) colFAll.push(formatGiancaniMq(it.testo));
    if (it.url && it.tipo !== 'video') {
      state.mediaFiles.push({ name: `${it.stanza || 'Stanza'}.jpg`, url: it.url, tipo: 'foto', fromDrive: true });
      state.mediaDurations.push(4);
      added++;
    }
  });
  if (colFAll.length) {
    $('#inpZona').value = state.activeSheetTab.replace(/_/g, ' ');
    $('#inpTipo').value = estraiTipoImmobileDaNomeCartella(state.activeSheetTab);
    $('#inpDesc').value = colFAll[0];
    $('#txtCanzone').value = colFAll.map((t) => t.replace(/—\s*Immobiliare Giancani\s*$/i, '').trim()).join('\n');
    $('#txtDescrizione').value = colFAll.join('\n\n');
  }
  aggiornaListaMedia();
  showToast(`✅ Importate ${added} foto e testi Colonna F!`);
  goStep(4);
}

async function caricaSchedaEsistentePerUpload(folderName) {
  if (!folderName) return;
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(folderName)}`);
    const data = await res.json();
    const scheda = data?.scheda || data;
    if (scheda && typeof scheda === 'object' && (scheda.tipoImmobile || scheda.metriQuadri || scheda.prezzo || scheda.zona)) {
      if (scheda.tipoImmobile && $('#drvTipo')) $('#drvTipo').value = scheda.tipoImmobile;
      if (scheda.metriQuadri && $('#drvMq')) $('#drvMq').value = String(scheda.metriQuadri).replace(/\s*metri quadri/gi, '').trim();
      if (scheda.prezzo && $('#drvPrezzo')) $('#drvPrezzo').value = scheda.prezzo;
      if (scheda.zona && $('#drvZona')) $('#drvZona').value = scheda.zona;
      if (scheda.stato && $('#drvStato')) $('#drvStato').value = scheda.stato;
      if (scheda.statoDettaglio && $('#drvStatoDettaglio')) $('#drvStatoDettaglio').value = scheda.statoDettaglio;
      if (scheda.noteDaria && $('#drvNoteDaria')) $('#drvNoteDaria').value = scheda.noteDaria;
      aggiornaBadgeMqLive();
      showToast(`📋 Scheda "${folderName}" caricata da Google Sheets!`);
    }
  } catch {}
}

function aggiornaBadgeMqLive() {
  const v = ($('#drvMq')?.value || '').replace(/m[q²]/gi, '').trim();
  if ($('#drvMq') && v !== $('#drvMq').value) $('#drvMq').value = v;
  if ($('#drvMqLiveHint')) {
    const num = v.replace(/[^\d.,]/g, '').trim() || '120';
    $('#drvMqLiveHint').textContent = `→ salvato come: ${num} metri quadri`;
  }
}

function applicaSchedaAllaCodaUpload() {
  const folderName = $('#drvUploadFolderName')?.value.trim() || '';
  const scheda = leggiSchedaDrivePayload();
  if (!state.uploadQueueFiles.length) {
    $('#drvDescGenerale').value = generaTestoDescrittivoStanza(scheda.tipoImmobile, scheda, folderName);
    showToast('🪄 Descrizione principale rigenerata dalla Scheda!');
    return;
  }
  state.uploadQueueFiles.forEach((it) => {
    it.colonnaF = generaTestoDescrittivoStanza(it.stanza || scheda.tipoImmobile, scheda, folderName);
  });
  renderUploadQueueList();
  showToast(`🔄 Scheda applicata a ${state.uploadQueueFiles.length} foto/video in coda (Colonna F)!`);
}

const MUSICA_BOT_LIST = [
  { id: './assets/musica/ambient_ispirazione.mp3', label: '☀️ Ambient Ispirazione Solare' },
  { id: './assets/musica/jazz_eleganza.mp3', label: '🎷 Jazz Eleganza Luxury' },
  { id: './assets/musica/pianoforte_armonia.mp3', label: '🎹 Pianoforte Armonia' },
  { id: './assets/musica/cinematic_emozione.mp3', label: '🎻 Cinematic Emozione' },
  { id: './assets/musica/ambient_calma.mp3', label: '🌊 Ambient Calma & Relax' },
  { id: './assets/musica/electronic_modern.mp3', label: '⚡ Electronic Modern House' },
  { id: './assets/musica/sole_di_sicilia.mp3', label: '☀️ Sole di Sicilia (Allegra Pop)' },
  { id: './assets/musica/casa_felice.mp3', label: '🎸 Casa Felice (Sunny Folk & Archi)' },
  { id: './assets/musica/nuova_vita.mp3', label: '🎉 Nuova Vita (Upbeat Piano & Marimba)' },
  { id: './assets/musica/chiavi_in_mano.mp3', label: '🎺 Chiavi in Mano (Brass Funk & Piano)' },
  { id: './assets/musica/festa_in_terrazza.mp3', label: '🥂 Festa in Terrazza (Acoustic & Vibrafono)' },
  { id: './assets/musica/vendita_record.mp3', label: '🚀 Vendita Record (Fanfara Pop Energetica)' }
];

const STILI_BOT_10 = [
  { id: 'collage_5foto_editorial', label: '🏡 Collage 5 Foto Editorial (Logo Alto Destra)' },
  { id: 'investimento_navy_gold', label: '💼 Investimento Navy & Gold' },
  { id: 'esigenze_emerald_clean', label: '🌿 Cornice Smeraldo & Panna' },
  { id: 'scheda_diagonale', label: '📐 Scheda Diagonale Multi-Foto' },
  { id: 'una_casa_esigenze', label: '🏡 Cornice Aperta • Esigenze' },
  { id: 'cornice_immobile', label: '🏛️ Cornice Aperta • Immobile' },
  { id: 'cb_curved_wave', label: '🌊 Curved Wave (Lunedì)' },
  { id: 'metroquadro_gradient', label: '🖤 Metroquadro Noir & Oro (Martedì)' },
  { id: 'professionecasa_sidebar', label: '🟥 Sidebar Corsa Prestige (Mercoledì)' },
  { id: 'luxury_glass', label: '✨ Luxury Glass (Giovedì)' },
  { id: 'arco_architettonico', label: '🏛️ Arco Architettonico (Venerdì)' },
  { id: 'gabetti_diagonal', label: '📐 Gabetti Diagonal (Sabato)' },
  { id: 'minimal_clean', label: '🤍 Minimal Clean (Domenica)' },
  { id: 'twilight_penthouse', label: '🌆 Twilight Penthouse' },
  { id: 'tech_card_modern', label: '💠 Tech Card Ciano Modern' },
  { id: 'mediterranean_coastal', label: '🏖️ Mediterranean Coastal' },
  { id: 'vogue_editorial', label: '👑 Vogue Cover Oro Antico' },
  { id: 'diamond_prestige', label: '💎 Diamond Prestige Carbone' },
  { id: 'country_chic_sage', label: '🫒 Country Chic Salvia & Lino' },
  { id: 'cinematic_hero', label: '🎬 Cinematic Hero Anamorphic' },
  { id: 'split_screen', label: '🪟 Split-Screen 3D' },
  { id: 'capellupo_sidebar', label: '📋 Sidebar Tecnica' },
  { id: 'editorial', label: '📰 Editorial Chic' },
  { id: 'marketing_banner', label: '📢 Marketing Banner' },
  { id: 'cam_hero_badge', label: '🎯 Hero Badge Prestige' },
  { id: 'visibilita_portali', label: '🌐 Più Visibilità Portali' },
  { id: 'terrazzo_prezzo_badge', label: '🏡 Terrazzo & Prezzo Hero' },
  { id: 'appartamento_palazzina_trapezio', label: '🏢 Palazzina Trapezio' },
  { id: 'immobile_al_meglio_scatto', label: '📸 Al Meglio in Ogni Scatto' },
  { id: 'valutazione_gratuita_modern', label: '📊 Valutazione Gratuita' },
  { id: 'cornice_zona_pin', label: '📍 Cornice Zona & Pin' },
  { id: 'editorial_copertina_minimal', label: '🏛️ Editorial Copertina' },
  { id: 'doppia_foto_split_etichette', label: '🖼️ Doppia Foto Split' },
  { id: 'sidebar_vetro_dettagli', label: '🪟 Sidebar Vetro Dettagli' },
  { id: 'footer_brand_panorama', label: '🌄 Footer Brand Panorama' },
  { id: 'nuova_costruzione_pillole', label: '🏗️ Vendesi Pillole Hero' },
  { id: 'in_vendita_banner_tab', label: '🏷️ In Vendita Banner Tab' },
  { id: 'sicilia_collage_curva', label: '🌴 Collage Curva Sicilia' },
  { id: 'nuova_acquisizione_scheda', label: '🆕 Scheda Nuova Acquisizione' },
  { id: 'pellicola_6foto_stagger', label: '🎞️ Pellicola 6 Foto Sfalsate' },
  { id: 'fascia_bassa_ambiente', label: '🛋️ Fascia Bassa Ambiente' },
  { id: 'banda_laterale_prezzo', label: '📌 Banda Laterale Prezzo' },
  { id: 'scheda_agenzia_colonna', label: '🏛️ Scheda Agenzia Colonna' },
  { id: 'vendesi_onda_diagonale', label: '🌊 Vendesi Onda Diagonale' },
  { id: 'riquadro_vetro_offerta', label: '🪟 Riquadro Vetro Offerta' },
  { id: 'tempocasa_multiphoto', label: '🖼️ Multi-Foto Galleria' },
  { id: 'al_tuo_fianco_passo_dopo_passo', label: '🤝 Al Tuo Fianco' },
  { id: 'servizi_360', label: '⭐ Servizi 360° Giancani' }
];

const PALETTE_STORIE_7 = [
  { name: 'Blu Oltremare & Oro', primary: '#1e3a8a', accent: '#f59e0b', bg: '#eff6ff', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(15,23,42,0.82)' },
  { name: 'Luxury Nero & Oro Reale', primary: '#18181b', accent: '#d97706', bg: '#fef3c7', card: 'rgba(255,255,255,0.93)', darkCard: 'rgba(18,16,14,0.84)' },
  { name: 'Verde Smeraldo & Champagne', primary: '#047857', accent: '#f59e0b', bg: '#ecfdf5', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(6,78,59,0.82)' },
  { name: 'Bordeaux Prestige', primary: '#881337', accent: '#fbbf24', bg: '#fff1f2', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(74,4,4,0.84)' },
  { name: 'Turchese Mediterraneo & Sabbia', primary: '#0284c7', accent: '#f59e0b', bg: '#f0f9ff', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(12,74,110,0.82)' },
  { name: 'Terracotta Tramonto', primary: '#c2410c', accent: '#fbbf24', bg: '#fff7ed', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(67,20,7,0.84)' },
  { name: 'Royal Indigo & Ambra', primary: '#4338ca', accent: '#f59e0b', bg: '#eef2ff', card: 'rgba(255,255,255,0.92)', darkCard: 'rgba(30,27,75,0.84)' }
];

const _fotoImgCache = new Map();
const _fotoImgPromiseCache = new Map();
const _tabMediaCache = new Map();
const _audioBufferCache = new Map();
let _grafAudioCtx = null;
let _grafPreviewAudioEl = null;
let _grafPreviewRafId = 0;
let _grafPreviewActiveIdx = -1;

const LS_GRAFICHE_SEED_KEY = 'GIANCANI_GRAFICHE_DAY_SEED_V1';
const LS_LAST_OPEN_STYLE_KEY = 'GIANCANI_LAST_OPEN_STYLE_V1';
let _appOpenRandomStyleId = '';

function pickRandomStyleId(excludeId = '') {
  const pool = excludeId && STILI_BOT_10.length > 1
    ? STILI_BOT_10.filter((s) => s.id !== excludeId)
    : STILI_BOT_10;
  const chosen = pool[Math.floor(Math.random() * pool.length)] || STILI_BOT_10[0];
  return chosen.id;
}

function getOrInitAppOpenStyleId() {
  if (_appOpenRandomStyleId && STILI_BOT_10.some((s) => s.id === _appOpenRandomStyleId)) {
    return _appOpenRandomStyleId;
  }
  let lastId = '';
  try { lastId = localStorage.getItem(LS_LAST_OPEN_STYLE_KEY) || ''; } catch {}
  _appOpenRandomStyleId = pickRandomStyleId(lastId);
  try { localStorage.setItem(LS_LAST_OPEN_STYLE_KEY, _appOpenRandomStyleId); } catch {}
  return _appOpenRandomStyleId;
}

function hashStr32(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function getOggiRomaStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getGraficheSeedState(bumpRoll = false, currentItems = null) {
  const oggi = getOggiRomaStr();
  let saved = { day: oggi, roll: 0, prevPics: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(LS_GRAFICHE_SEED_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (raw.day === oggi) {
        saved = { day: oggi, roll: Number(raw.roll || 0), prevPics: raw.prevPics || {} };
      } else {
        // Nuovo giorno: salva foto di ieri in prevPics per evitarne la ripetizione
        saved = { day: oggi, roll: 0, prevPics: raw.lastShownPics || raw.prevPics || {} };
      }
    }
  } catch {}

  if (bumpRoll) {
    if (Array.isArray(currentItems) && currentItems.length) {
      const nextPrev = { ...(saved.prevPics || {}) };
      for (const it of currentItems) {
        if (it?.tabName && it?.pic) nextPrev[it.tabName] = it.pic;
      }
      saved.prevPics = nextPrev;
    }
    saved.roll = (saved.roll || 0) + 1;
  }

  localStorage.setItem(LS_GRAFICHE_SEED_KEY, JSON.stringify(saved));
  return { ...saved, seed: `${saved.day}::r${saved.roll}` };
}

function salvaUltimeFotoMostrateGrafiche(items) {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_GRAFICHE_SEED_KEY) || 'null') || { day: getOggiRomaStr(), roll: 0, prevPics: {} };
    const shown = {};
    for (const it of items || []) {
      if (it?.tabName && it?.pic) shown[it.tabName] = it.pic;
    }
    raw.lastShownPics = shown;
    localStorage.setItem(LS_GRAFICHE_SEED_KEY, JSON.stringify(raw));
  } catch {}
}

function getPaletteGiornoCorrente(_unusedOffset = 0) {
  const selPal = $('#selGrafichePalette0840')?.value || 'auto';
  if (selPal !== 'auto') {
    const pIdx = Number(selPal);
    if (!Number.isNaN(pIdx) && PALETTE_STORIE_7[pIdx]) return PALETTE_STORIE_7[pIdx];
  }
  const st = getGraficheSeedState(false);
  const idx = hashStr32(`${st.seed}::palette`) % PALETTE_STORIE_7.length;
  return PALETTE_STORIE_7[idx] || PALETTE_STORIE_7[0];
}

function getGraficaMusicChoice(idx = 0) {
  const selVal = $('#selGraficheMusica0840')?.value || 'auto';
  if (selVal === 'custom_file' && state.graficheCustomMusicDataUrl) {
    return {
      url: state.graficheCustomMusicDataUrl,
      label: `🎵 ${state.graficheCustomMusicName || 'MP3 Personalizzato'}`
    };
  }
  if (selVal !== 'auto' && selVal !== 'custom_file') {
    const found = MUSICA_BOT_LIST.find((m) => m.id === selVal);
    return { url: selVal, label: found ? found.label : '🎵 Base Selezionata' };
  }
  const picked = MUSICA_BOT_LIST[idx % MUSICA_BOT_LIST.length];
  return { url: picked.id, label: picked.label };
}

function stopGraficaMusicPreview() {
  if (_grafPreviewRafId) {
    cancelAnimationFrame(_grafPreviewRafId);
    _grafPreviewRafId = 0;
  }
  if (_grafPreviewAudioEl) {
    try { _grafPreviewAudioEl.pause(); _grafPreviewAudioEl.currentTime = 0; } catch {}
  }
  const prevIdx = _grafPreviewActiveIdx;
  _grafPreviewActiveIdx = -1;
  if ($('#btnGrafichePlayMusicPreview')) $('#btnGrafichePlayMusicPreview').textContent = '🎵 Ascolta Musica';
  $$('[data-graf-play]').forEach((b) => {
    b.classList.remove('playing');
    b.textContent = '🎵 Prova Storia con Musica';
  });
  if (prevIdx >= 0 && state.grafiche0840Items?.[prevIdx]) {
    const cvs = $(`#grafica-cvs-${prevIdx}`);
    const item = state.grafiche0840Items[prevIdx];
    const stKey = getResolvedStyleKey(prevIdx);
    const pal = getPaletteGiornoCorrente(prevIdx);
    if (cvs) disegnaGraficaSocialCanvas(cvs, item, stKey, pal, item.imgObj || null, 1.0);
  }
}

function toggleGraficaMusicPreview(idx = -1) {
  const wasSame = idx >= 0 ? (_grafPreviewActiveIdx === idx && _grafPreviewAudioEl && !_grafPreviewAudioEl.paused) : (_grafPreviewAudioEl && !_grafPreviewAudioEl.paused);
  stopGraficaMusicPreview();
  if (wasSame) return;

  const music = getGraficaMusicChoice(Math.max(0, idx));
  if (!_grafPreviewAudioEl) {
    _grafPreviewAudioEl = new Audio();
    _grafPreviewAudioEl.loop = true;
  }
  _grafPreviewAudioEl.src = music.url;
  _grafPreviewAudioEl.volume = 0.72;
  _grafPreviewAudioEl.play().catch((err) => showToast(`⚠️ Audio non avviato: ${err.message}`));

  if ($('#btnGrafichePlayMusicPreview')) $('#btnGrafichePlayMusicPreview').textContent = '⏹️ Ferma Musica';

  if (idx >= 0 && state.grafiche0840Items?.[idx]) {
    _grafPreviewActiveIdx = idx;
    const btn = document.querySelector(`[data-graf-play="${idx}"]`);
    if (btn) {
      btn.classList.add('playing');
      btn.textContent = '⏹️ Ferma Anteprima Musica';
    }
    const cvs = $(`#grafica-cvs-${idx}`);
    const item = state.grafiche0840Items[idx];
    const stKey = getResolvedStyleKey(idx);
    const pal = getPaletteGiornoCorrente(idx);
    const t0 = performance.now();
    const tick = (now) => {
      if (_grafPreviewActiveIdx !== idx) return;
      const cycle = ((now - t0) % 10000) / 10000;
      const zoom = 1.0 + 0.08 * cycle;
      if (cvs) disegnaGraficaSocialCanvas(cvs, item, stKey, pal, item.imgObj || null, zoom);
      _grafPreviewRafId = requestAnimationFrame(tick);
    };
    _grafPreviewRafId = requestAnimationFrame(tick);
  }
  showToast(`🎵 In riproduzione: ${music.label}`);
}

function getResolvedStyleKey(_unusedIdx = 0) {
  const selStyle = $('#selGraficheStile0840')?.value || 'auto';
  if (selStyle !== 'auto') return selStyle;
  return getOrInitAppOpenStyleId();
}

async function decodeImageFromUrl(url) {
  if (!url) return null;
  if (_fotoImgCache.has(url)) return _fotoImgCache.get(url);

  const loadFromSrc = (srcStr, useCors = false) => new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => reject(new Error('Timeout immagine')), 14000);
    img.onload = () => {
      clearTimeout(timer);
      if ((img.naturalWidth || img.width) > 10) resolve(img);
      else reject(new Error('Immagine vuota'));
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Errore caricamento immagine'));
    };
    img.src = srcStr;
  });

  const isData = String(url).startsWith('data:') || String(url).startsWith('blob:');
  if (isData) {
    const im = await loadFromSrc(url, false);
    _fotoImgCache.set(url, im);
    return im;
  }

  // Su Android evita CORS e scarta pagine HTML Drive private grazie al bridge nativo
  if (typeof window !== 'undefined' && window.GiancaniNative?.fetchUrlAsync) {
    try {
      const dataUrl = await nativeOrWebFetchText(url, true);
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        const im = await loadFromSrc(dataUrl, false);
        _fotoImgCache.set(url, im);
        return im;
      }
    } catch {}
  }

  // Fallback Web: fetch blob -> DataURL per Canvas non tainted
  try {
    const dataUrl = await nativeOrWebFetchText(url, true);
    if (dataUrl && dataUrl.startsWith('data:image/')) {
      const im = await loadFromSrc(dataUrl, false);
      _fotoImgCache.set(url, im);
      return im;
    }
  } catch {}

  // Ultimo tentativo Image tag CORS
  const im = await loadFromSrc(url, true);
  _fotoImgCache.set(url, im);
  return im;
}

async function loadFotoImmagineGarantita(url, tabName = '') {
  const key = `${url || ''}__${tabName || ''}`;
  if (_fotoImgPromiseCache.has(key)) return await _fotoImgPromiseCache.get(key);

  const task = (async () => {
    if (url && !String(url).includes('unsplash.com')) {
      try {
        const img = await decodeImageFromUrl(url);
        if (img) return { img, url };
      } catch {}
    }

    if (tabName) {
      try {
        let mediaItems = _tabMediaCache.get(tabName);
        if (!mediaItems) {
          const txt = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(tabName)}`, false);
          const parsed = JSON.parse(txt || '{}');
          mediaItems = parsed.items || [];
          _tabMediaCache.set(tabName, mediaItems);
        }
        const candidates = mediaItems
          .filter((x) => (x.tipo || 'foto').toLowerCase() !== 'video' && x.url && x.url !== url && !String(x.url).includes('unsplash.com'))
          .slice(0, 6);
        for (const cand of candidates) {
          try {
            const img2 = await decodeImageFromUrl(cand.url);
            if (img2) return { img: img2, url: cand.url };
          } catch {}
        }
      } catch {}
    }
    return { img: null, url: url || '' };
  })();

  _fotoImgPromiseCache.set(key, task);
  return await task;
}

const DEFAULT_TG_BOT_TOKEN = '8671578336:AAEHI-s-2g3dY9qnIIVc_hWzDdOuHm-MS6M';
const LS_BOT_CHANNELS_KEY = 'GIANCANI_BOT_CHANNELS_CFG_V1';

function getBotChannelsCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_BOT_CHANNELS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        tgChats: raw.tgChats || '1723292483',
        tgToken: raw.tgToken || DEFAULT_TG_BOT_TOKEN,
        waChannelUrl: raw.waChannelUrl || '',
        waWebhook: raw.waWebhook || ''
      };
    }
  } catch {}
  return { tgChats: '1723292483', tgToken: DEFAULT_TG_BOT_TOKEN, waChannelUrl: '', waWebhook: '' };
}

function saveBotChannelsCfg(cfg) {
  localStorage.setItem(LS_BOT_CHANNELS_KEY, JSON.stringify(cfg));
}

function popolaBotChannelsInputs() {
  const c = getBotChannelsCfg();
  if ($('#inpBotTgChats')) $('#inpBotTgChats').value = c.tgChats;
  if ($('#inpBotTgToken')) $('#inpBotTgToken').value = c.tgToken;
  if ($('#inpBotWaChannelUrl')) $('#inpBotWaChannelUrl').value = c.waChannelUrl;
  if ($('#inpBotWaWebhook')) $('#inpBotWaWebhook').value = c.waWebhook;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

function drawCoverPhoto(ctx, imgObj, x, y, w, h, radius = 0, zoom = 1.0) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  if (imgObj && (imgObj.naturalWidth || imgObj.width)) {
    const iw = imgObj.naturalWidth || imgObj.width;
    const ih = imgObj.naturalHeight || imgObj.height;
    const scale = Math.max(w / iw, h / ih) * Math.max(1.0, zoom);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(imgObj, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#e2e8f0');
    g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏡 CARICAMENTO FOTO IMMOBILE...', x + w / 2, y + h / 2);
  }
  ctx.restore();
}

function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 6) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return y;
  const lines = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const wd = words[i];
    const test = line ? `${line} ${wd}` : wd;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = wd;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  // Se il testo è stato troncato rispetto alle parole originali, aggiungi ellipsis pulita
  const renderedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  if (renderedWords < words.length && lines.length) {
    let last = lines[lines.length - 1];
    while (last.length > 4 && ctx.measureText(`${last}…`).width > maxW) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }
  let curY = y;
  for (const ln of lines) {
    ctx.fillText(ln, x, curY);
    curY += lineH;
  }
  return curY - lineH;
}

function drawRoomPill(ctx, label, x, y, bgColor, textColor) {
  if (!label) return 0;
  ctx.save();
  ctx.font = 'bold 18px sans-serif';
  const txt = `📸 ${String(label).toUpperCase().slice(0, 26)}`;
  const padX = 16;
  const pillW = Math.min(390, ctx.measureText(txt).width + padX * 2);
  ctx.fillStyle = bgColor || 'rgba(15,23,42,0.82)';
  roundRectPath(ctx, x, y, pillW, 34, 17);
  ctx.fill();
  ctx.fillStyle = textColor || '#fef08a';
  ctx.textAlign = 'left';
  ctx.fillText(txt, x + padX, y + 23);
  ctx.restore();
  return pillW;
}

function drawAgencyFooterLine(ctx, xLeft, xRight, y, accentColor, subColor) {
  ctx.save();
  ctx.fillStyle = subColor || 'rgba(100,116,139,0.92)';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('📞 320 166 7156 • immobiliaregiancani.it', xLeft, y);
  ctx.fillStyle = accentColor || '#1e3a8a';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('— Immobiliare Giancani', xRight, y);
  ctx.restore();
}

function drawLogoProtetto(ctx, x, y, maxW = 190, withPlate = true) {
  if (withPlate) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundRectPath(ctx, x - 8, y - 6, maxW + 16, 60, 14);
    ctx.fill();
    ctx.restore();
  }
  if (state.logoImgObj && (state.logoImgObj.naturalWidth || state.logoImgObj.width)) {
    try {
      const lw = maxW;
      const lh = Math.min(48, (state.logoImgObj.height / state.logoImgObj.width) * lw);
      ctx.drawImage(state.logoImgObj, x, y + (48 - lh) / 2, lw, lh);
      return;
    } catch {}
  }
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('IMMOBILIARE GIANCANI', x + 4, y + 32);
}

function drawLogoProporzionatoClean(ctx, x, y, maxW = 265, maxH = 74) {
  if (state.logoImgObj && (state.logoImgObj.naturalWidth || state.logoImgObj.width)) {
    try {
      const iw = state.logoImgObj.naturalWidth || state.logoImgObj.width;
      const ih = state.logoImgObj.naturalHeight || state.logoImgObj.height;
      const sc = Math.min(maxW / iw, maxH / ih);
      const dw = Math.round(iw * sc);
      const dh = Math.round(ih * sc);
      ctx.drawImage(state.logoImgObj, x, y + Math.max(0, (maxH - dh) / 2), dw, dh);
      return;
    } catch {}
  }
  ctx.save();
  ctx.fillStyle = '#3e1908';
  ctx.font = '900 28px "Segoe UI", Roboto, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('immobiliare', x, y + 34);
  ctx.fillStyle = '#7a0c10';
  ctx.font = 'italic 700 24px Georgia, serif';
  ctx.fillText('Giancani', x + 78, y + 60);
  ctx.restore();
}

function getArchitecturalBrandColor(primaryHex) {
  const p = String(primaryHex || '').toLowerCase();
  if (p === '#047857') return '#0b5d38'; // Verde Smeraldo profondo editoriale
  if (p === '#0284c7') return '#0369a1'; // Blu Mediterraneo intenso per contrasto bianco netto
  return primaryHex || '#0b5d38';
}

function drawVectorCapsuleIcon(ctx, kind, cx, cy, cutoutColor) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  if (kind === 'home') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 12, cy - 1);
    ctx.lineTo(cx + 8.5, cy - 1);
    ctx.lineTo(cx + 8.5, cy + 10);
    ctx.lineTo(cx + 2.8, cy + 10);
    ctx.lineTo(cx + 2.8, cy + 3);
    ctx.lineTo(cx - 2.8, cy + 3);
    ctx.lineTo(cx - 2.8, cy + 10);
    ctx.lineTo(cx - 8.5, cy + 10);
    ctx.lineTo(cx - 8.5, cy - 1);
    ctx.lineTo(cx - 12, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'tag') {
    ctx.beginPath();
    ctx.moveTo(cx - 9.5, cy - 9.5);
    ctx.lineTo(cx - 1, cy - 9.5);
    ctx.lineTo(cx + 10.5, cy + 2);
    ctx.lineTo(cx + 2, cy + 10.5);
    ctx.lineTo(cx - 9.5, cy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cutoutColor || '#0b5d38';
    ctx.beginPath();
    ctx.arc(cx - 4.8, cy - 4.8, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'user') {
    ctx.beginPath();
    ctx.arc(cx, cy - 5.2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 9.8, cy + 10);
    ctx.quadraticCurveTo(cx - 9.8, cy + 1.8, cx, cy + 1.8);
    ctx.quadraticCurveTo(cx + 9.8, cy + 1.8, cx + 9.8, cy + 10);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'area') {
    ctx.lineWidth = 2.4;
    roundRectPath(ctx, cx - 9, cy - 9, 18, 18, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 1);
    ctx.lineTo(cx + 2, cy - 1);
    ctx.lineTo(cx + 2, cy + 9);
    ctx.stroke();
  }
  ctx.restore();
}

function splitArchitecturalHeadline(titoloClean, zonaStr) {
  const raw = String(titoloClean || 'Immobile Esclusivo')
    .replace(/—\s*Immobiliare Giancani/gi, '')
    .trim()
    .toUpperCase();
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return [words[0] || 'IMMOBILE,', `A ${String(zonaStr || 'FAVARA').toUpperCase()}`];
  }
  if (words.length === 2) {
    return [`${words[0]},`, `${words[1]} • ${String(zonaStr || 'FAVARA').toUpperCase()}`];
  }
  let l1 = words[0];
  let idx = 1;
  while (idx < words.length - 1 && (l1.length + 1 + words[idx].length) <= 12) {
    l1 += ` ${words[idx]}`;
    idx++;
  }
  const rest = words.slice(idx).join(' ');
  return [l1, rest || `A ${String(zonaStr || 'FAVARA').toUpperCase()}`];
}

function drawCondensedFittedLine(ctx, text, x, y, maxVisualW, startPx = 76, minPx = 38, scaleX = 0.81, color = '#0b5d38') {
  const str = String(text || '').trim();
  if (!str) return;
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(scaleX, 1);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  const maxUnscaledW = maxVisualW / scaleX;
  let px = startPx;
  ctx.font = `900 ${px}px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  while (px > minPx && ctx.measureText(str).width > maxUnscaledW) {
    px -= 1.5;
    ctx.font = `900 ${px}px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  }
  let finalStr = str;
  while (finalStr.length > 4 && ctx.measureText(finalStr).width > maxUnscaledW) {
    finalStr = `${finalStr.slice(0, -2).trimEnd()}…`;
  }
  ctx.fillText(finalStr, 0, y);
  ctx.restore();
}

function extractDiagonalFeatures(colF, mqStr, zonaStr, prezzoStr, stanzaStr) {
  const txt = String(colF || '').toLowerCase();
  const candidates = [];
  if (/(garage|box|posto auto|parcheggio)/.test(txt)) candidates.push('Posto Auto / Box');
  if (/(terrazz|veranda|balcon)/.test(txt)) candidates.push('Terrazza / Balconi');
  if (/(ristrutturat|nuovo|rifinit)/.test(txt)) candidates.push('Ottime Rifiniture');
  if (/(ascensor)/.test(txt)) candidates.push('Con Ascensore');
  if (/(giardin|cortile|spazio esterno)/.test(txt)) candidates.push('Spazio Esterno');
  if (/(indipendent|autonom)/.test(txt)) candidates.push('Indipendente');
  if (/(luminos|panoramic|vista)/.test(txt)) candidates.push('Molto Luminoso');

  const base = [
    mqStr,
    zonaStr.slice(0, 18),
    prezzoStr.replace('Trattativa Riservata', 'Trattativa').slice(0, 18),
    (stanzaStr || candidates.shift() || 'Ambienti Ampi').slice(0, 18),
    (candidates.shift() || 'Ottima Posizione').slice(0, 18),
    (candidates.shift() || 'Pronta Consulenza').slice(0, 18)
  ];
  return base.map((v) => normalizzaMetriQuadri(String(v || '').trim() || 'Immobiliare Giancani'));
}

async function caricaFotoExtraPerSchedaDiagonale(item, idx) {
  if (!item || !item.tabName || item._extraImgsLoaded) return;
  item._extraImgsLoaded = true;
  try {
    let mediaItems = _tabMediaCache.get(item.tabName);
    if (!mediaItems) {
      const txt = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(item.tabName)}`, false);
      const parsed = JSON.parse(txt || '{}');
      mediaItems = parsed.items || [];
      _tabMediaCache.set(item.tabName, mediaItems);
    }
    const extras = mediaItems
      .filter((x) => {
        const t = String(x.tipo || 'foto').toLowerCase();
        return t !== 'video' && x.url && x.url !== item.pic && !String(x.url).includes('unsplash.com') && !String(x.url).match(/\.(mp4|mov|avi|mkv|webm)(\?|$)/i);
      })
      .slice(0, 4);
    if (!extras.length) return;
    const loadedImgs = [];
    for (const ex of extras) {
      try {
        const im = await decodeImageFromUrl(ex.url);
        if (im) loadedImgs.push(im);
      } catch {}
    }
    if (loadedImgs.length) {
      item.extraImgs = loadedImgs;
      const liveCvs = $(`#grafica-cvs-${idx}`);
      const curStyle = getResolvedStyleKey(idx);
      if (liveCvs && ['scheda_diagonale', 'investimento_navy_gold', 'tempocasa_multiphoto', 'collage_5foto_editorial'].includes(curStyle)) {
        disegnaGraficaSocialCanvas(liveCvs, item, curStyle, getPaletteGiornoCorrente(idx), item.imgObj || null, 1.0);
      }
    }
  } catch {}
}

function disegnaGraficaSocialCanvas(canvas, item, styleKey, palette, imgObjOverride = null, zoomFactor = 1.0) {
  if (!canvas) return;
  const w = 720;
  const h = 1280; // Storia 9:16
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  const pal = palette || PALETTE_STORIE_7[0];
  const imgObj = imgObjOverride || item.imgObj || (item.pic ? _fotoImgCache.get(item.pic) : null) || null;

  const titoloClean = normalizzaMetriQuadri(item.titolo || 'Immobile Esclusivo');
  const prezzoStr = String(item.prezzo || 'Trattativa Riservata').slice(0, 22);
  const mqStr = normalizzaMetriQuadriStr(item.mq || '120');
  const zonaStr = String(item.zona || 'Favara').slice(0, 26);
  const stanzaStr = String(item.stanza || '').trim();
  const colF = forzaBrandingChiusura(normalizzaMetriQuadri(item.colonnaF || `${titoloClean} a ${zonaStr} di ${mqStr}.`));

  // Sfondo base
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);

  const drawCardShadow = (x, y, cw, ch, r, fill, stroke, lineW = 0) => {
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = fill;
    roundRectPath(ctx, x, y, cw, ch, r);
    ctx.fill();
    ctx.restore();
    if (stroke && lineW > 0) {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      roundRectPath(ctx, x, y, cw, ch, r);
      ctx.stroke();
      ctx.restore();
    }
  };

  if (styleKey === 'scheda_diagonale') {
    const heroH = 472;
    const bannerH = 76;
    const footerH = 96;
    const midTop = heroH + bannerH; // 548
    const midBottom = h - footerH; // 1184
    const midH = midBottom - midTop; // 636

    // 1. Foto principale Hero nella parte destra
    drawCoverPhoto(ctx, imgObj, 210, 0, w - 210, heroH, 0, zoomFactor);

    // 2. Pannello diagonale scuro a sinistra
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(396, 0);
    ctx.lineTo(252, heroH);
    ctx.lineTo(0, heroH);
    ctx.closePath();
    ctx.fillStyle = pal.primary;
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 18, 34, 0.34)';
    ctx.fill();
    ctx.restore();

    // Logo protetto + dicitura agenzia nel pannello scuro
    drawLogoProtetto(ctx, 24, 22, 178, true);
    ctx.save();
    ctx.fillStyle = pal.accent;
    ctx.font = '800 13.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('IMMOBILIARE GIANCANI', 26, 108);
    ctx.restore();

    // Titolo grande bicolore (bianco + accent)
    const [hl1, hl2] = splitArchitecturalHeadline(titoloClean, zonaStr);
    drawCondensedFittedLine(ctx, hl1, 24, 170, 286, 56, 28, 0.84, '#ffffff');
    drawCondensedFittedLine(ctx, hl2, 24, 232, 250, 54, 26, 0.84, pal.accent);

    // Zona e dettaglio stanza nel pannello scuro
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 19.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.textAlign = 'left';
    drawWrappedText(ctx, `📍 ${zonaStr}`, 26, 276, 218, 25, 2);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
    ctx.font = '600 17px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(`📐 ${mqStr}`, 26, 346);
    ctx.restore();

    if (stanzaStr) {
      drawRoomPill(ctx, stanzaStr, 366, heroH - 48, 'rgba(15, 23, 42, 0.84)', pal.accent);
    }

    // 3. Angolo diagonale oro in alto a destra con Prezzo
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(388, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 210);
    ctx.closePath();
    ctx.fillStyle = pal.accent;
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'right';
    ctx.font = '700 16px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Prezzo richiesto', w - 20, 40);

    let pSize = 33;
    ctx.font = `900 ${pSize}px "Segoe UI", Roboto, Arial, sans-serif`;
    while (pSize > 16.5 && ctx.measureText(prezzoStr).width > 168) {
      pSize -= 1;
      ctx.font = `900 ${pSize}px "Segoe UI", Roboto, Arial, sans-serif`;
    }
    ctx.fillText(prezzoStr, w - 20, 86);
    ctx.restore();

    // 4. Fascia centrale orizzontale a tutta larghezza
    ctx.save();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(0, heroH, w, bannerH);
    const upTitle = titoloClean.toUpperCase();
    const bannerTxt = /(VENDITA|AFFITTO|PROPOSTA)/.test(upTitle) ? upTitle : `${upTitle} IN VENDITA`;
    let bSize = 33;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = `900 ${bSize}px "Segoe UI", Roboto, Arial, sans-serif`;
    while (bSize > 19 && ctx.measureText(bannerTxt).width > w - 48) {
      bSize -= 1;
      ctx.font = `900 ${bSize}px "Segoe UI", Roboto, Arial, sans-serif`;
    }
    ctx.fillText(bannerTxt, w / 2, heroH + bannerH / 2 + bSize * 0.35);
    ctx.restore();

    // 5. Sezione centrale divisa: Colonna sinistra scheda + Colonna destra 3 foto impilate
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, midTop, 436, midH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(436, midTop, w - 436, midH);

    // Colonna sinistra: Titolo, Colonna F, Opportunità, Caratteristiche (2 colonne con spunte)
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.font = '900 25px "Segoe UI", Roboto, Arial, sans-serif';
    const endH1 = drawWrappedText(ctx, `${titoloClean} a ${zonaStr}`, 28, midTop + 44, 384, 30, 2);

    ctx.fillStyle = '#1e293b';
    ctx.font = '500 18px "Segoe UI", Roboto, Arial, sans-serif';
    const colFY = Math.max(midTop + 98, endH1 + 36);
    const endColF = drawWrappedText(ctx, colF, 28, colFY, 384, 24.5, 6);

    const oppY = Math.min(midTop + 286, Math.max(midTop + 258, endColF + 40));
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 22.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Ottima Opportunità', 28, oppY);

    ctx.fillStyle = '#334155';
    ctx.font = '600 17px "Segoe UI", Roboto, Arial, sans-serif';
    drawWrappedText(ctx, `Soluzione di ${mqStr} in zona ${zonaStr} seguita da Immobiliare Giancani.`, 28, oppY + 30, 384, 22.5, 2);

    const featTitleY = oppY + 92;
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 22.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Caratteristiche', 28, featTitleY);

    const features = extractDiagonalFeatures(colF, mqStr, zonaStr, prezzoStr, stanzaStr);
    const gridStartY = featTitleY + 34;
    features.forEach((feat, fIdx) => {
      const col = fIdx % 2;
      const row = Math.floor(fIdx / 2);
      const fx = col === 0 ? 28 : 226;
      const fy = gridStartY + row * 50;
      if (fy > midBottom - 16) return;

      // Cerchio accent con spunta bianca vettoriale
      ctx.beginPath();
      ctx.arc(fx + 11, fy - 5, 11, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(fx + 6, fy - 5);
      ctx.lineTo(fx + 9.5, fy - 1.5);
      ctx.lineTo(fx + 16, fy - 9);
      ctx.stroke();

      // Testo caratteristica
      ctx.fillStyle = '#0f172a';
      let fFont = 15;
      ctx.font = `700 ${fFont}px "Segoe UI", Roboto, Arial, sans-serif`;
      while (fFont > 11.5 && ctx.measureText(feat).width > 156) {
        fFont -= 0.5;
        ctx.font = `700 ${fFont}px "Segoe UI", Roboto, Arial, sans-serif`;
      }
      ctx.fillText(feat, fx + 28, fy);
    });
    ctx.restore();

    // Colonna destra: 3 Foto impilate con cornice bianca pulita
    const extra0 = Array.isArray(item.extraImgs) && item.extraImgs[0] ? item.extraImgs[0] : null;
    const extra1 = Array.isArray(item.extraImgs) && item.extraImgs[1] ? item.extraImgs[1] : null;
    const stackPhotos = [
      { img: imgObj, z: zoomFactor },
      { img: extra0 || imgObj, z: extra0 ? zoomFactor : Math.max(1.18, zoomFactor * 1.18) },
      { img: extra1 || extra0 || imgObj, z: (extra1 || extra0) ? zoomFactor : Math.max(1.08, zoomFactor * 1.08) }
    ];
    const px = 448;
    const pw = 250;
    const ph = 194;
    const pGap = 12;
    const pStartY = midTop + 16;
    stackPhotos.forEach((sp, spIdx) => {
      const py = pStartY + spIdx * (ph + pGap);
      drawCoverPhoto(ctx, sp.img, px, py, pw, ph, 4, sp.z);
      ctx.save();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, px, py, pw, ph, 4);
      ctx.stroke();
      ctx.restore();
    });

    // 6. Footer scuro con recapiti e Personal Branding obbligatorio
    ctx.save();
    ctx.fillStyle = pal.primary;
    ctx.fillRect(0, midBottom, w, footerH);
    ctx.fillStyle = 'rgba(10, 18, 34, 0.34)';
    ctx.fillRect(0, midBottom, w, footerH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 17px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Contattaci - Corso Vittorio Veneto 151, Favara - 320 166 7156', w / 2, midBottom + 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 15.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('giancaniimmobiliare@gmail.com  •  www.immobiliaregiancani.it', w / 2, midBottom + 56);
    ctx.fillStyle = pal.accent;
    ctx.font = '900 18.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('— Immobiliare Giancani', w / 2, midBottom + 84);
    ctx.restore();
  } else if (styleKey === 'investimento_navy_gold') {
    const navy = '#0b1d36';
    const gold = '#d4af37';
    const goldSoft = '#f3d273';
    ctx.fillStyle = navy;
    ctx.fillRect(0, 0, w, h);

    // Hero photo alta con sfumatura sinistra verso Navy
    const heroH = 560;
    drawCoverPhoto(ctx, imgObj, 0, 0, w, heroH, 0, zoomFactor);
    const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
    sideGrad.addColorStop(0.0, 'rgba(11, 29, 54, 0.96)');
    sideGrad.addColorStop(0.48, 'rgba(11, 29, 54, 0.90)');
    sideGrad.addColorStop(0.84, 'rgba(11, 29, 54, 0.25)');
    sideGrad.addColorStop(1.0, 'rgba(11, 29, 54, 0.08)');
    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, w, heroH);

    drawLogoProtetto(ctx, 26, 24, 180, true);

    // Bollino circolare oro in alto a destra
    const cx = w - 92;
    const cy = 94;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 66, 0, Math.PI * 2);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = navy;
    ctx.textAlign = 'center';
    ctx.font = '800 13px sans-serif';
    ctx.fillText('PROPOSTA', cx, cy - 22);
    ctx.font = '900 21px sans-serif';
    ctx.fillText(prezzoStr.slice(0, 12), cx, cy + 12);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('OPPORTUNITÀ', 28, 128);
    ctx.font = '900 31px sans-serif';
    ctx.fillText(titoloClean.toUpperCase().slice(0, 22), 28, 166);
    ctx.fillStyle = goldSoft;
    ctx.font = '900 24px sans-serif';
    ctx.fillText((stanzaStr || 'IMMOBILE ESCLUSIVO').slice(0, 24), 28, 198);

    // Barra Oro Località
    drawCardShadow(28, 214, 430, 38, 19, gold);
    ctx.fillStyle = navy;
    ctx.font = '900 16px sans-serif';
    ctx.fillText(`📍 ${zonaStr.toUpperCase().slice(0, 32)}`, 44, 239);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px sans-serif';
    ctx.fillText(`📐 SUPERFICIE: ${mqStr.toUpperCase()}`, 28, 286);
    ctx.fillStyle = goldSoft;
    ctx.font = '800 16px sans-serif';
    ctx.fillText(`💰 VALORE: ${prezzoStr}`, 28, 314);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '18px sans-serif';
    drawWrappedText(ctx, colF, 28, 352, 430, 26, 6);

    // Fascia Oro Centrale
    ctx.fillStyle = gold;
    ctx.fillRect(0, heroH, w, 50);
    ctx.fillStyle = navy;
    ctx.textAlign = 'center';
    ctx.font = '900 17px sans-serif';
    ctx.fillText('🔒 VALUTAZIONE CERTIFICATA • VISITA CONSIGLIATA', w / 2, heroH + 31);

    // Striscia 3 foto affiancate
    const stripY = heroH + 50;
    const stripH = 276;
    const cellW = Math.floor(w / 3);
    const e0 = Array.isArray(item.extraImgs) && item.extraImgs[0] ? item.extraImgs[0] : imgObj;
    const e1 = Array.isArray(item.extraImgs) && item.extraImgs[1] ? item.extraImgs[1] : imgObj;
    [
      { img: imgObj, z: zoomFactor },
      { img: e0, z: e0 !== imgObj ? zoomFactor : Math.max(1.22, zoomFactor * 1.2) },
      { img: e1, z: e1 !== imgObj ? zoomFactor : Math.max(1.36, zoomFactor * 1.32) }
    ].forEach((cell, i) => {
      drawCoverPhoto(ctx, cell.img, i * cellW, stripY, cellW + 2, stripH, 0, cell.z);
      if (i > 0) {
        ctx.fillStyle = navy;
        ctx.fillRect(i * cellW - 2, stripY, 4, stripH);
      }
    });

    // 4 colonne bottom perks
    const barY = stripY + stripH;
    ctx.fillStyle = navy;
    ctx.fillRect(0, barY, w, h - barY - 120);
    const colW = w / 4;
    [
      { k: 'SUPERFICIE', v: mqStr.slice(0, 15) },
      { k: 'ZONA', v: zonaStr.slice(0, 15) },
      { k: 'PREZZO', v: prezzoStr.slice(0, 15) },
      { k: 'CONTATTO', v: '320 166 7156' }
    ].forEach((p, idxC) => {
      const xC = idxC * colW;
      if (idxC > 0) {
        ctx.strokeStyle = 'rgba(212,175,55,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(xC, barY + 24);
        ctx.lineTo(xC, h - 138);
        ctx.stroke();
      }
      ctx.fillStyle = goldSoft;
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.k, xC + colW / 2, barY + 62);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px sans-serif';
      drawWrappedText(ctx, p.v, xC + colW / 2, barY + 100, colW - 14, 20, 2);
    });

    // Barra Finale Oro + Targa Immobiliare Giancani
    ctx.fillStyle = gold;
    ctx.fillRect(0, h - 120, w, 120);
    drawCardShadow(24, h - 104, w - 48, 88, 16, navy);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('Corso Vittorio Veneto 151, Favara • 320 166 7156', w / 2, h - 68);
    ctx.fillStyle = goldSoft;
    ctx.font = '900 21px sans-serif';
    ctx.fillText('— Immobiliare Giancani', w / 2, h - 34);
  } else if (styleKey === 'esigenze_emerald_clean' || styleKey === 'una_casa_esigenze' || styleKey === 'cornice_immobile') {
    const isCleanEmerald = styleKey === 'esigenze_emerald_clean';
    const isEsigenze = isCleanEmerald || styleKey === 'una_casa_esigenze';
    const archColor = isCleanEmerald ? '#065f46' : getArchitecturalBrandColor(pal.primary);
    const ivoryHex = '#f7f8f4';

    // 1. Sfondo avorio architettonico superiore + Foto Immobile nitida nella metà medio-inferiore
    ctx.fillStyle = ivoryHex;
    ctx.fillRect(0, 0, w, h);
    drawCoverPhoto(ctx, imgObj, 0, 480, w, h - 480, 0, zoomFactor);

    // Sfumatura morbida senza cuciture tra avorio superiore e soggiorno/immobile
    const seamGrad = ctx.createLinearGradient(0, 476, 0, 650);
    seamGrad.addColorStop(0.0, 'rgba(247, 248, 244, 1)');
    seamGrad.addColorStop(0.28, 'rgba(247, 248, 244, 0.95)');
    seamGrad.addColorStop(0.62, 'rgba(247, 248, 244, 0.52)');
    seamGrad.addColorStop(0.86, 'rgba(247, 248, 244, 0.14)');
    seamGrad.addColorStop(1.0, 'rgba(247, 248, 244, 0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, 476, w, 174);

    // Leggera velatura alla base per massima leggibilità del banner agenzia
    const footVignette = ctx.createLinearGradient(0, 1010, 0, h);
    footVignette.addColorStop(0, 'rgba(15, 23, 42, 0)');
    footVignette.addColorStop(1, 'rgba(15, 23, 42, 0.24)');
    ctx.fillStyle = footVignette;
    ctx.fillRect(0, 1010, w, h - 1010);

    // 2. Logo Ufficiale Immobiliare Giancani in alto a sinistra
    drawLogoProporzionatoClean(ctx, 56, 36, 268, 72);

    // 3. Cornice Architettonica Aperta a C ([ con terminali verticali a destra)
    const bx1 = 56;
    const bx2 = 540;
    const by1 = 142;
    const by2 = 496;
    const tickH = 52;
    ctx.save();
    ctx.strokeStyle = archColor;
    ctx.lineWidth = 7.5;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(bx2, by1 + tickH);
    ctx.lineTo(bx2, by1);
    ctx.lineTo(bx1, by1);
    ctx.lineTo(bx1, by2);
    ctx.lineTo(bx2, by2);
    ctx.lineTo(bx2, by2 - tickH);
    ctx.stroke();
    ctx.restore();

    // 4. Headline Condensato Uppercase che sfonda l'apertura destra + Testo interno
    if (isEsigenze) {
      drawCondensedFittedLine(ctx, 'UNA CASA,', 88, 244, bx2 - 88 - 22, 84, 52, 0.81, archColor);
      drawCondensedFittedLine(ctx, 'TANTE ESIGENZE', 88, 328, w - 88 - 38, 84, 52, 0.81, archColor);

      ctx.save();
      ctx.fillStyle = '#111827';
      ctx.font = '700 24.5px "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Ti ascoltiamo e costruiamo', 90, 386);
      ctx.fillText('un percorso su misura.', 90, 419);

      // Riga immobile & metri quadri dentro la cornice aperta
      const detLine = `🏡 ${zonaStr} • ${mqStr} • ${prezzoStr}`;
      ctx.fillStyle = archColor;
      ctx.font = '700 16.5px "Segoe UI", Roboto, Arial, sans-serif';
      drawWrappedText(ctx, detLine, 90, 464, 426, 22, 1);
      ctx.restore();
    } else {
      const [hl1, hl2] = splitArchitecturalHeadline(titoloClean, zonaStr);
      drawCondensedFittedLine(ctx, hl1, 88, 228, bx2 - 88 - 22, 68, 38, 0.81, archColor);
      drawCondensedFittedLine(ctx, hl2, 88, 296, w - 88 - 36, 68, 38, 0.81, archColor);

      ctx.save();
      ctx.fillStyle = '#111827';
      ctx.font = '600 19.5px "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = 'left';
      drawWrappedText(ctx, colF, 90, 344, 426, 26.5, 5);
      ctx.restore();
    }

    // 5. Le 3 Pillole Orizzontali Fluttuanti sull'orizzonte della foto
    const pillY = 532;
    const pillH = 54;
    const pillW = 192;
    const pillGap = 16;
    const pillStartX = 56;
    const pillsCfg = isEsigenze
      ? [
          { icon: 'home', text: 'ACQUISTO' },
          { icon: 'tag', text: 'VENDITA' },
          { icon: 'user', text: 'CONSULENZA' }
        ]
      : [
          { icon: 'home', text: zonaStr.toUpperCase().slice(0, 12) },
          { icon: 'area', text: mqStr.toUpperCase() },
          { icon: 'tag', text: prezzoStr.toUpperCase().replace('TRATTATIVA RISERVATA', 'TRATTATIVA').slice(0, 13) }
        ];

    pillsCfg.forEach((p, idxP) => {
      const px = pillStartX + idxP * (pillW + pillGap);
      drawCardShadow(px, pillY, pillW, pillH, 27, archColor);
      const iconX = px + 28;
      const iconY = pillY + pillH / 2;
      drawVectorCapsuleIcon(ctx, p.icon, iconX, iconY, archColor);

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      let fSize = 18.5;
      ctx.font = `800 ${fSize}px "Segoe UI", Roboto, Arial, sans-serif`;
      const availW = pillW - 54;
      while (fSize > 12.5 && ctx.measureText(p.text).width > availW) {
        fSize -= 0.8;
        ctx.font = `800 ${fSize}px "Segoe UI", Roboto, Arial, sans-serif`;
      }
      ctx.fillText(p.text, px + 44 + availW / 2, pillY + pillH / 2 + fSize * 0.35);
      ctx.restore();
    });

    // 6. Card Arrotondata Fluttuante Inferiore con Dati Ufficiali Immobiliare Giancani
    const ctaX = 68;
    const ctaY = 1046;
    const ctaW = w - 136; // 584px
    const ctaH = 152;
    drawCardShadow(ctaX, ctaY, ctaW, ctaH, 34, archColor);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '800 24.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('PASSA A TROVARCI IN AGENZIA', w / 2, ctaY + 46);
    ctx.font = '500 20.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Corso Vittorio Veneto 151, Favara', w / 2, ctaY + 84);
    ctx.font = '500 18.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('320 166 7156  •  giancaniimmobiliare@gmail.com', w / 2, ctaY + 119);
    ctx.restore();

    // Firma istituzionale obbligatoria in chiusura
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('www.immobiliaregiancani.it  •  — Immobiliare Giancani', w / 2, 1242);
    ctx.restore();
  } else if (styleKey === 'luxury_glass' || styleKey === 'twilight_penthouse') {
    const isTwilight = styleKey === 'twilight_penthouse';
    drawCoverPhoto(ctx, imgObj, 0, 0, w, h, 0, zoomFactor);
    const topGrad = ctx.createLinearGradient(0, 0, 0, 240);
    topGrad.addColorStop(0, isTwilight ? 'rgba(15,23,42,0.9)' : 'rgba(0,0,0,0.78)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, 240);

    const botGrad = ctx.createLinearGradient(0, 740, 0, h);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, 'rgba(15,23,42,0.75)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 740, w, h - 740);

    drawLogoProtetto(ctx, 28, 34, 190, true);
    drawCardShadow(w - 266, 36, 238, 54, 27, isTwilight ? '#fbbf24' : pal.accent);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prezzoStr, w - 147, 71);

    const cardY = 800;
    if (stanzaStr) drawRoomPill(ctx, stanzaStr, 30, cardY - 46, isTwilight ? 'rgba(251,191,36,0.94)' : pal.primary, '#ffffff');
    drawCardShadow(26, cardY, w - 52, 446, 26, isTwilight ? 'rgba(15,23,42,0.88)' : pal.darkCard, isTwilight ? '#fbbf24' : pal.accent, 3);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, 52, cardY + 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px sans-serif';
    ctx.fillText(titoloClean.slice(0, 34), 52, cardY + 88);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20.5px sans-serif';
    drawWrappedText(ctx, colF, 52, cardY + 132, w - 104, 29, 7);
    drawAgencyFooterLine(ctx, 52, w - 52, cardY + 416, '#fbbf24', '#cbd5e1');
  } else if (styleKey === 'cb_curved_wave' || styleKey === 'mediterranean_coastal') {
    const wavePrimary = styleKey === 'mediterranean_coastal' ? '#0284c7' : pal.primary;
    const waveAccent = styleKey === 'mediterranean_coastal' ? '#fef3c7' : pal.accent;
    drawCoverPhoto(ctx, imgObj, 0, 0, w, 830, 0, zoomFactor);

    const topGrad = ctx.createLinearGradient(0, 0, 0, 170);
    topGrad.addColorStop(0, 'rgba(15,23,42,0.58)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, 170);

    ctx.save();
    ctx.fillStyle = wavePrimary;
    ctx.beginPath();
    ctx.moveTo(0, 756);
    ctx.bezierCurveTo(220, 675, 480, 840, w, 740);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = waveAccent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 756);
    ctx.bezierCurveTo(220, 675, 480, 840, w, 740);
    ctx.stroke();
    ctx.restore();

    drawLogoProtetto(ctx, 26, 30, 185, true);
    drawCardShadow(w - 262, 32, 236, 54, 27, waveAccent);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prezzoStr, w - 144, 67);

    if (stanzaStr) drawRoomPill(ctx, stanzaStr, 30, 692, 'rgba(15,23,42,0.85)', waveAccent);

    const cardY = 810;
    drawCardShadow(26, cardY, w - 52, 438, 24, 'rgba(255,255,255,0.96)', waveAccent, 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titoloClean.slice(0, 34), 50, cardY + 50);
    ctx.fillStyle = wavePrimary;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, 50, cardY + 88);
    ctx.fillStyle = '#334155';
    ctx.font = '20.5px sans-serif';
    drawWrappedText(ctx, colF, 50, cardY + 132, w - 100, 29, 7);
    drawAgencyFooterLine(ctx, 50, w - 50, cardY + 408, wavePrimary, '#475569');
  } else if (styleKey === 'gabetti_diagonal') {
    drawCoverPhoto(ctx, imgObj, 0, 0, w, 860, 0, zoomFactor);
    const topGrad = ctx.createLinearGradient(0, 0, 0, 170);
    topGrad.addColorStop(0, 'rgba(15,23,42,0.58)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, 170);

    ctx.save();
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.moveTo(0, 820);
    ctx.lineTo(w, 710);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(0, 820);
    ctx.lineTo(w, 710);
    ctx.lineTo(w, 728);
    ctx.lineTo(0, 838);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawLogoProtetto(ctx, 24, 28, 185, true);
    if (stanzaStr) drawRoomPill(ctx, stanzaStr, w - 340, 34, 'rgba(15,23,42,0.86)', '#fde68a');
    drawCardShadow(30, 742, 255, 56, 14, pal.accent);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 25px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prezzoStr, 157, 779);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titoloClean.slice(0, 34), 38, 876);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, 38, 914);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '20.5px sans-serif';
    drawWrappedText(ctx, colF, 38, 960, w - 76, 30, 7);
    drawAgencyFooterLine(ctx, 38, w - 38, 1244, '#fbbf24', '#e2e8f0');
  } else if (styleKey === 'capellupo_sidebar') {
    ctx.fillStyle = pal.primary;
    ctx.fillRect(0, 0, 210, h);
    drawCoverPhoto(ctx, imgObj, 210, 0, w - 210, 830, 0, zoomFactor);

    drawLogoProtetto(ctx, 14, 28, 178, true);
    if (stanzaStr) drawRoomPill(ctx, stanzaStr, 224, 28, 'rgba(15,23,42,0.85)', '#fde68a');
    const pills = [
      { k: 'PREZZO', v: prezzoStr },
      { k: 'SUPERFICIE', v: mqStr },
      { k: 'ZONA', v: zonaStr },
      { k: 'CONTATTO', v: '320 166 7156' }
    ];
    pills.forEach((p, i) => {
      const py = 136 + i * 158;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundRectPath(ctx, 16, py, 178, 132, 16);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.k, 105, py + 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      drawWrappedText(ctx, p.v, 105, py + 74, 158, 25, 2);
    });

    const cardY = 846;
    drawCardShadow(224, cardY, w - 244, 410, 22, '#ffffff', pal.accent, 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 27px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titoloClean.slice(0, 26), 244, cardY + 46);
    ctx.fillStyle = '#334155';
    ctx.font = '20px sans-serif';
    drawWrappedText(ctx, colF, 244, cardY + 86, w - 284, 28, 8);
    ctx.fillStyle = pal.primary;
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('— Immobiliare Giancani', w - 40, cardY + 384);
  } else if (styleKey === 'editorial' || styleKey === 'minimal_clean') {
    const isEd = styleKey === 'editorial';
    ctx.fillStyle = isEd ? '#fdfbf7' : '#ffffff';
    ctx.fillRect(0, 0, w, h);
    drawLogoProtetto(ctx, 32, 26, 185, false);

    drawCardShadow(w - 270, 28, 238, 48, 24, pal.primary);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prezzoStr, w - 151, 59);

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    roundRectPath(ctx, 28, 98, w - 56, 700, isEd ? 6 : 22);
    ctx.stroke();
    drawCoverPhoto(ctx, imgObj, 32, 102, w - 64, 692, isEd ? 4 : 18, zoomFactor);
    if (stanzaStr) drawRoomPill(ctx, stanzaStr, 46, 118, 'rgba(15,23,42,0.82)', '#fde68a');

    const cardY = 820;
    drawCardShadow(28, cardY, w - 56, 430, isEd ? 10 : 22, isEd ? '#f8f4eb' : '#f8fafc', pal.accent, 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = isEd ? 'bold 31px Georgia, serif' : 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titoloClean.slice(0, 32), 52, cardY + 50);
    ctx.fillStyle = pal.primary;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, 52, cardY + 88);
    ctx.fillStyle = '#334155';
    ctx.font = isEd ? '20.5px Georgia, serif' : '20.5px sans-serif';
    drawWrappedText(ctx, colF, 52, cardY + 132, w - 104, 29, 7);
    drawAgencyFooterLine(ctx, 52, w - 52, cardY + 402, pal.primary, '#64748b');
  } else if (
    ['metroquadro_gradient', 'professionecasa_sidebar', 'arco_architettonico', 'tech_card_modern',
     'vogue_editorial', 'diamond_prestige', 'country_chic_sage', 'cinematic_hero',
     'cam_hero_badge', 'tempocasa_multiphoto', 'al_tuo_fianco_passo_dopo_passo', 'servizi_360'].includes(styleKey)
  ) {
    // Rendering dedicato per gli stili Bot Unificati
    const isSage = styleKey === 'country_chic_sage';
    const isEmeraldArco = styleKey === 'arco_architettonico';
    const isRedBar = styleKey === 'professionecasa_sidebar';
    const isCinema = styleKey === 'cinematic_hero' || styleKey === 'vogue_editorial';
    const isDiamond = styleKey === 'diamond_prestige';
    const isTech = styleKey === 'tech_card_modern';

    const bgHex = isSage ? '#3f6212' : (isEmeraldArco ? '#065f46' : (isDiamond ? '#18181b' : '#0f172a'));
    const accHex = isTech ? '#06b6d4' : (isSage ? '#fef3c7' : (isRedBar ? '#ef4444' : '#d4af37'));

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    if (isRedBar) {
      drawCoverPhoto(ctx, imgObj, 195, 0, w - 195, 840, 0, zoomFactor);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, 195, h);
      drawLogoProtetto(ctx, 12, 26, 170, true);
    } else if (isDiamond) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w / 2, 130);
      ctx.lineTo(w - 46, 470);
      ctx.lineTo(w / 2, 810);
      ctx.lineTo(46, 470);
      ctx.closePath();
      ctx.clip();
      drawCoverPhoto(ctx, imgObj, 0, 120, w, 700, 0, zoomFactor);
      ctx.restore();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w / 2, 130);
      ctx.lineTo(w - 46, 470);
      ctx.lineTo(w / 2, 810);
      ctx.lineTo(46, 470);
      ctx.closePath();
      ctx.stroke();
      drawLogoProtetto(ctx, (w - 190) / 2, 26, 190, true);
    } else {
      const padFrame = isCinema ? 0 : 28;
      const topFrame = isCinema ? 132 : 124;
      const hFrame = isCinema ? 690 : 690;
      drawCoverPhoto(ctx, imgObj, padFrame, topFrame, w - padFrame * 2, hFrame, isCinema ? 0 : 22, zoomFactor);
      drawLogoProtetto(ctx, 28, 28, 185, true);
      drawCardShadow(w - 266, 32, 238, 52, 26, accHex);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(prezzoStr, w - 147, 65);
    }

    if (stanzaStr && !isRedBar) {
      drawRoomPill(ctx, stanzaStr, 34, 748, 'rgba(15,23,42,0.86)', accHex);
    }

    const cardLeft = isRedBar ? 212 : 28;
    const cardW = w - cardLeft - 28;
    const cardY = 824;
    const cardFill = isSage ? 'rgba(254,243,199,0.96)' : (isTech || isDiamond || isCinema || styleKey === 'metroquadro_gradient' ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.96)');
    const titleInk = (cardFill.includes('255') || isSage) ? '#0f172a' : '#ffffff';
    const bodyInk = (cardFill.includes('255') || isSage) ? '#334155' : '#e2e8f0';

    drawCardShadow(cardLeft, cardY, cardW, 424, 22, cardFill, accHex, 3);
    ctx.textAlign = 'left';
    ctx.fillStyle = isSage ? '#3f6212' : accHex;
    ctx.font = '800 18px sans-serif';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, cardLeft + 22, cardY + 42);
    ctx.fillStyle = titleInk;
    ctx.font = '900 28px sans-serif';
    ctx.fillText(titoloClean.slice(0, 30), cardLeft + 22, cardY + 80);
    ctx.fillStyle = bodyInk;
    ctx.font = '20px sans-serif';
    drawWrappedText(ctx, colF, cardLeft + 22, cardY + 122, cardW - 44, 28, 7);
    drawAgencyFooterLine(ctx, cardLeft + 22, cardLeft + cardW - 22, cardY + 394, isSage ? '#3f6212' : accHex, bodyInk);
  } else if (styleKey === 'collage_5foto_editorial') {
    // Layout Collage 5 Foto Editorial: Header Località a sinistra, Logo Agenzia in alto a destra, 1 Hero + Griglia 2x2, Fascia Verde Foresta 3 KPI, Footer Colonna F
    const bgCream = '#f4f2ed';
    const forest = '#1c352d';
    const forestSoft = '#2f483f';
    ctx.fillStyle = bgCream;
    ctx.fillRect(0, 0, w, h);

    // 1. Header in alto: Località + Sottotitolo a sinistra, LOGO UFFICIALE AGENZIA in alto a destra
    ctx.textAlign = 'left';
    ctx.fillStyle = forest;
    ctx.font = '900 36px "Segoe UI", Roboto, Arial, sans-serif';
    const headlineTop = (zonaStr || titoloClean || 'IMMOBILE ESCLUSIVO').toUpperCase().slice(0, 17);
    ctx.fillText(headlineTop, 26, 54);
    ctx.fillStyle = forestSoft;
    ctx.font = '600 18.5px "Segoe UI", Roboto, Arial, sans-serif';
    const subTop = `${(titoloClean || 'Proposta selezionata').slice(0, 26)} · Spazio, luce e panorama`;
    ctx.fillText(subTop, 26, 84);

    // Logo Immobiliare Giancani posizionato esattamente in alto a destra
    drawLogoProporzionatoClean(ctx, w - 216, 16, 192, 66);

    // 2. Collage 5 Foto Reali dell'Immobile (1 Hero larga sopra + Griglia 2x2 sotto con bordo netto)
    const ex = Array.isArray(item.extraImgs) ? item.extraImgs : [];
    const f0 = imgObj;
    const f1 = ex[0] || imgObj;
    const f2 = ex[1] || ex[0] || imgObj;
    const f3 = ex[2] || ex[1] || imgObj;
    const f4 = ex[3] || ex[0] || imgObj;

    const padX = 20;
    const gap = 8;
    const heroY = 104;
    const heroH = 348;
    drawCoverPhoto(ctx, f0, padX, heroY, w - padX * 2, heroH, 3, zoomFactor);

    // Badge SI VENDE ad alto contrasto in alto a sinistra sulla foto Hero
    ctx.save();
    drawCardShadow(padX + 14, heroY + 14, 150, 40, 20, '#dc2626', '#ffffff', 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SI VENDE', padX + 14 + 75, heroY + 40);
    ctx.restore();

    const cellW = Math.floor((w - padX * 2 - gap) / 2);
    const cellH = 186;
    const r1Y = heroY + heroH + gap;
    const r2Y = r1Y + cellH + gap;
    drawCoverPhoto(ctx, f1, padX, r1Y, cellW, cellH, 3, f1 === imgObj ? Math.max(1.12, zoomFactor * 1.12) : zoomFactor);
    drawCoverPhoto(ctx, f2, padX + cellW + gap, r1Y, cellW, cellH, 3, f2 === imgObj ? Math.max(1.22, zoomFactor * 1.22) : zoomFactor);
    drawCoverPhoto(ctx, f3, padX, r2Y, cellW, cellH, 3, f3 === imgObj ? Math.max(1.16, zoomFactor * 1.16) : zoomFactor);
    drawCoverPhoto(ctx, f4, padX + cellW + gap, r2Y, cellW, cellH, 3, f4 === imgObj ? Math.max(1.28, zoomFactor * 1.28) : zoomFactor);

    // 3. Fascia Verde Foresta Scuro con 3 KPI ben leggibili (sempre "metri quadri" per esteso!)
    const barY = r2Y + cellH + 14; // ~854
    const barH = 102;
    ctx.fillStyle = forest;
    ctx.fillRect(0, barY, w, barH);

    const colSpecs = [
      { val: mqStr, lbl: 'SUPERFICIE' },
      { val: prezzoStr, lbl: 'PREZZO' },
      { val: (stanzaStr || item.tipo || 'Esclusiva').slice(0, 18), lbl: 'TIPOLOGIA' }
    ];
    const kpiW = (w - 52) / 3;
    colSpecs.forEach((sp, kIdx) => {
      const kx = 26 + kIdx * kpiW;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      const valStr = String(sp.val || '').trim();
      ctx.font = valStr.length > 14 ? '900 21px "Segoe UI", Roboto, Arial, sans-serif' : '900 28px "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillText(valStr.slice(0, 20), kx, barY + 46);
      ctx.fillStyle = '#d1fae5';
      ctx.font = '700 13px "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillText(sp.lbl, kx, barY + 76);
    });

    // 4. Footer Editoriale in basso con Titolo + Colonna F + Branding Immobiliare Giancani
    const footY = barY + barH + 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = forest;
    ctx.font = '900 25px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(`${titoloClean.slice(0, 34)}`, 26, footY);

    ctx.fillStyle = '#1f2937';
    ctx.font = '500 20px "Segoe UI", Roboto, Arial, sans-serif';
    drawWrappedText(ctx, colF, 26, footY + 34, w - 52, 27, 5);

    ctx.fillStyle = forest;
    ctx.font = '900 20px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('— Immobiliare Giancani', 26, h - 30);
    ctx.textAlign = 'right';
    ctx.fillStyle = forestSoft;
    ctx.font = '700 15.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('www.immobiliaregiancani.it  •  320 166 7156', w - 26, h - 30);
    ctx.textAlign = 'left';
  } else {
    // split_screen & marketing_banner
    const isBanner = styleKey === 'marketing_banner';
    ctx.fillStyle = pal.primary;
    ctx.fillRect(0, 0, w, 112);
    drawLogoProtetto(ctx, 22, 28, 175, true);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('IMMOBILIARE GIANCANI', w - 28, 65);

    const imgTop = isBanner ? 132 : 112;
    const imgH = isBanner ? 672 : 684;
    const padX = isBanner ? 24 : 0;
    drawCoverPhoto(ctx, imgObj, padX, imgTop, w - padX * 2, imgH, isBanner ? 24 : 0, zoomFactor);

    if (stanzaStr) drawRoomPill(ctx, stanzaStr, padX + 22, imgTop + 20, 'rgba(15,23,42,0.85)', '#fde68a');

    drawCardShadow(w - 266, imgTop + 18, 238, 54, 27, pal.accent);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prezzoStr, w - 147, imgTop + 53);

    const cardY = 816;
    drawCardShadow(24, cardY, w - 48, 434, 26, pal.card, isBanner ? pal.accent : pal.primary, 4);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titoloClean.slice(0, 34), 48, cardY + 50);
    ctx.fillStyle = pal.primary;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`📍 ${zonaStr} • 📐 ${mqStr}`, 48, cardY + 88);
    ctx.fillStyle = '#334155';
    ctx.font = '20.5px sans-serif';
    drawWrappedText(ctx, colF, 48, cardY + 132, w - 96, 29, 7);
    drawAgencyFooterLine(ctx, 48, w - 48, cardY + 404, pal.primary, '#475569');
  }
}

function getCaptionGraficaColF(item) {
  const base = item.colonnaF && item.colonnaF.trim()
    ? item.colonnaF
    : `${item.titolo || 'Immobile'} a ${item.zona || 'Favara'} (${normalizzaMetriQuadriStr(item.mq || '120')}) - ${item.prezzo || 'Trattativa Riservata'}.`;
  return forzaBrandingChiusura(normalizzaMetriQuadri(base));
}

async function decodeMusicAudioBuffer(musicUrl, actx) {
  if (_audioBufferCache.has(musicUrl)) return _audioBufferCache.get(musicUrl);
  const res = await fetch(musicUrl);
  if (!res.ok) throw new Error(`Audio HTTP ${res.status}`);
  const ab = await res.arrayBuffer();
  const decoded = await actx.decodeAudioData(ab);
  _audioBufferCache.set(musicUrl, decoded);
  return decoded;
}

async function generaVideoStoriaConMusicaBlob(idx, durationSec = 10) {
  const item = (state.grafiche0840Items || [])[idx];
  if (!item) throw new Error('Grafica non trovata');
  const styleKey = getResolvedStyleKey(idx);
  const palette = getPaletteGiornoCorrente(idx);
  const music = getGraficaMusicChoice(idx);
  const cacheKey = `${idx}|${styleKey}|${music.url}|${item.titolo}|${item.pic}`;
  if (item._cachedVideo && item._cachedVideo.key === cacheKey) {
    return item._cachedVideo;
  }

  const progBox = $('#graficheDownloadProgress');
  const pBar = $('#graficheDownloadBar');
  const pPct = $('#graficheDownloadPct');
  const pLbl = $('#graficheDownloadStatus');
  if (progBox) progBox.style.display = 'block';
  if (pLbl) pLbl.textContent = `🎬 Creazione Storia Video con Musica (${music.label})...`;

  if (!item.imgObj && item.pic) {
    try {
      const loaded = await loadFotoImmagineGarantita(item.pic, item.tabName);
      if (loaded?.img) {
        item.imgObj = loaded.img;
        item.pic = loaded.url || item.pic;
      }
    } catch {}
  }

  const offCvs = document.createElement('canvas');
  offCvs.width = 720;
  offCvs.height = 1280;
  disegnaGraficaSocialCanvas(offCvs, item, styleKey, palette, item.imgObj || null, 1.0);

  if (!_grafAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    _grafAudioCtx = new AC();
  }
  if (_grafAudioCtx.state === 'suspended') {
    await _grafAudioCtx.resume();
  }

  const dest = _grafAudioCtx.createMediaStreamDestination();
  const masterGain = _grafAudioCtx.createGain();
  const nowA = _grafAudioCtx.currentTime;
  masterGain.gain.setValueAtTime(0.01, nowA);
  masterGain.gain.linearRampToValueAtTime(0.75, nowA + 0.4);
  masterGain.gain.setValueAtTime(0.75, nowA + Math.max(0.6, durationSec - 1.2));
  masterGain.gain.linearRampToValueAtTime(0.01, nowA + durationSec);
  masterGain.connect(dest);

  let audioSrcNode = null;
  let synthTimer = null;
  try {
    const audioBuf = await decodeMusicAudioBuffer(music.url, _grafAudioCtx);
    audioSrcNode = _grafAudioCtx.createBufferSource();
    audioSrcNode.buffer = audioBuf;
    audioSrcNode.loop = true;
    audioSrcNode.connect(masterGain);
    audioSrcNode.start(nowA);
    audioSrcNode.stop(nowA + durationSec + 0.1);
  } catch {
    // Fallback accordo morbido 124 BPM
    const freqs = [261.63, 329.63, 392.0, 523.25];
    let step = 0;
    synthTimer = setInterval(() => {
      try {
        const osc = _grafAudioCtx.createOscillator();
        const g = _grafAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freqs[step++ % freqs.length];
        g.gain.setValueAtTime(0.18, _grafAudioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, _grafAudioCtx.currentTime + 0.45);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(_grafAudioCtx.currentTime + 0.48);
      } catch {}
    }, 480);
  }

  const vStream = offCvs.captureStream(24);
  const combined = new MediaStream([...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];
  const chosenMime = mimeCandidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const mr = chosenMime ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: 2400000 }) : new MediaRecorder(combined);
  const chunks = [];
  mr.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

  const videoBlob = await new Promise((resolve, reject) => {
    mr.onerror = (e) => reject(e?.error || new Error('Errore MediaRecorder'));
    mr.onstop = () => {
      if (synthTimer) clearInterval(synthTimer);
      try { audioSrcNode?.stop(); } catch {}
      const outMime = mr.mimeType || chosenMime || 'video/webm';
      resolve(new Blob(chunks, { type: outMime }));
    };
    mr.start(250);
    const startTs = performance.now();
    const totalMs = durationSec * 1000;
    const renderTimer = setInterval(() => {
      const elapsed = performance.now() - startTs;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      const zoom = 1.0 + 0.08 * Math.min(1, elapsed / totalMs);
      disegnaGraficaSocialCanvas(offCvs, item, styleKey, palette, item.imgObj || null, zoom);
      if (pBar) pBar.style.width = `${pct}%`;
      if (pPct) pPct.textContent = `${pct}%`;
      if (pLbl) pLbl.textContent = `🎬 Generazione Video Storia 9:16 + Musica... ${pct}%`;
      if (elapsed >= totalMs) {
        clearInterval(renderTimer);
        if (mr.state !== 'inactive') mr.stop();
      }
    }, 42);
  });

  const finalMime = videoBlob.type || 'video/webm';
  const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
  const dataUrl = await new Promise((resolve, reject) => {
    const rd = new FileReader();
    rd.onload = () => resolve(String(rd.result || ''));
    rd.onerror = reject;
    rd.readAsDataURL(videoBlob);
  });

  if (pLbl) pLbl.textContent = `✅ Video Storia 9:16 con Musica pronto (${formatBytesMB(videoBlob.size)})!`;
  const result = { key: cacheKey, blob: videoBlob, mimeType: finalMime, ext, dataUrl };
  item._cachedVideo = result;
  return result;
}

function exportCanvasImageSafe(cvs, idx, item) {
  try {
    return cvs.toDataURL('image/jpeg', 0.93);
  } catch {
    const tmp = document.createElement('canvas');
    tmp.width = cvs.width || 720;
    tmp.height = cvs.height || 1280;
    disegnaGraficaSocialCanvas(tmp, item, getResolvedStyleKey(idx), getPaletteGiornoCorrente(idx), null, 1.0);
    return tmp.toDataURL('image/jpeg', 0.93);
  }
}

async function condividiGraficaSuStoriaApp(idx, target) {
  const item = (state.grafiche0840Items || [])[idx];
  const cvs = $(`#grafica-cvs-${idx}`);
  if (!cvs || !item) return;
  const caption = getCaptionGraficaColF(item);
  const formato = $('#selGraficheFormatoInvio')?.value || 'foto_png';
  const isSocialStoryApp = ['facebook_stories', 'instagram_stories', 'whatsapp', 'whatsapp_channel', 'tiktok'].includes(target);

  let shareDataUrl = '';
  let shareBlob = null;
  let shareExt = 'jpg';
  let shareMime = 'image/jpeg';

  if (formato === 'video_musica') {
    try {
      showToast('🎬 Preparazione Video Storia 9:16 con musica...');
      const vid = await generaVideoStoriaConMusicaBlob(idx, 10);
      if (isSocialStoryApp && !String(vid.mimeType || '').includes('mp4')) {
        showToast('ℹ️ Storie Social: uso Immagine HD (formato WebM compatibile solo con Telegram/Download)');
        shareDataUrl = exportCanvasImageSafe(cvs, idx, item);
      } else {
        shareDataUrl = vid.dataUrl;
        shareBlob = vid.blob;
        shareExt = vid.ext;
        shareMime = vid.mimeType;
      }
    } catch (errVid) {
      showToast(`ℹ️ Fallback immagine HD (${errVid.message})`);
      shareDataUrl = exportCanvasImageSafe(cvs, idx, item);
    }
  } else {
    shareDataUrl = exportCanvasImageSafe(cvs, idx, item);
  }

  if (window.GiancaniNative && typeof window.GiancaniNative.shareStoryToApp === 'function') {
    window.GiancaniNative.shareStoryToApp(shareDataUrl, caption, target);
    showToast(`📲 Apertura ${target.replace(/_/g, ' ')} con testo Colonna F copiato!`);
    return;
  }

  try {
    const blob = shareBlob || await new Promise((res) => cvs.toBlob(res, 'image/jpeg', 0.93));
    const file = new File([blob], `immobiliare_giancani_storia_${idx + 1}.${shareExt}`, { type: shareMime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: item.titolo, text: caption, files: [file] });
      return;
    }
  } catch {}

  const a = document.createElement('a');
  a.href = shareDataUrl;
  a.download = `storia_giancani_${idx + 1}.${shareExt}`;
  a.click();
  try { await navigator.clipboard.writeText(caption); } catch {}
  showToast('⬇️ Storia salvata e testo Colonna F copiato negli appunti!');
}

async function inviaGraficaBotCanali(idx, silentBatch = false) {
  const item = (state.grafiche0840Items || [])[idx];
  const cvs = $(`#grafica-cvs-${idx}`);
  if (!cvs || !item) return { tgOk: 0, tgFail: 0, waAuto: false };

  const cfg = getBotChannelsCfg();
  const caption = getCaptionGraficaColF(item).slice(0, 1000);
  const formato = $('#selGraficheFormatoInvio')?.value || 'video_musica';
  const pngBlob = await new Promise((res) => cvs.toBlob(res, 'image/png'));
  const pngDataUrl = cvs.toDataURL('image/png');

  let vidOut = null;
  if (formato === 'video_musica') {
    try { vidOut = await generaVideoStoriaConMusicaBlob(idx, 10); } catch {}
  }

  const chats = String(cfg.tgChats || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
  let tgOk = 0;
  let tgFail = 0;
  if (cfg.tgToken && chats.length) {
    for (const chatId of chats) {
      let sentThis = false;
      if (vidOut?.blob) {
        try {
          const fdV = new FormData();
          fdV.append('chat_id', chatId);
          fdV.append('video', vidOut.blob, `storia_giancani_${idx + 1}.${vidOut.ext}`);
          fdV.append('caption', caption);
          const rV = await fetch(`https://api.telegram.org/bot${cfg.tgToken}/sendVideo`, { method: 'POST', body: fdV });
          const jV = await rV.json();
          if (jV && jV.ok) sentThis = true;
        } catch {}
      }
      if (!sentThis) {
        try {
          const fd = new FormData();
          fd.append('chat_id', chatId);
          fd.append('photo', pngBlob, `grafica_giancani_${idx + 1}.png`);
          fd.append('caption', caption);
          const r = await fetch(`https://api.telegram.org/bot${cfg.tgToken}/sendPhoto`, { method: 'POST', body: fd });
          const j = await r.json();
          if (j && j.ok) sentThis = true;
        } catch {}
      }
      if (sentThis) tgOk++;
      else tgFail++;
    }
  }

  let waAuto = false;
  if (cfg.waWebhook) {
    try {
      const r = await fetch(cfg.waWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: vidOut?.dataUrl || pngDataUrl,
          caption,
          channelUrl: cfg.waChannelUrl || '',
          title: item.titolo || 'Immobile Giancani'
        })
      });
      if (r.ok) waAuto = true;
    } catch {}
  }

  if (!silentBatch) {
    const stBox = $('#graficheBotStatusBanner');
    if (stBox) {
      stBox.style.display = 'block';
      stBox.innerHTML = `🤖 <strong>Bot Canali:</strong> Telegram <strong>${tgOk}</strong> inviati${tgFail ? ` (${tgFail} errori)` : ''}${waAuto ? ' • WhatsApp Webhook <strong>OK</strong>' : ' • Ora puoi scegliere il tuo Canale WhatsApp!'}`;
    }
    showToast(tgOk > 0 ? `✅ Storia inviata dal Bot su ${tgOk} canali Telegram!` : '⚠️ Controlla ID canale o token Telegram in ⚙️ Canali Bot.');
    if (!waAuto) {
      await condividiGraficaSuStoriaApp(idx, 'whatsapp_channel');
    }
  }
  return { tgOk, tgFail, waAuto };
}

async function rerollSingolaFotoCard(idx) {
  const items = state.grafiche0840Items || [];
  const item = items[idx];
  if (!item || !item.tabName) {
    showToast('ℹ️ Questa card non ha un foglio Google Sheet associato.');
    return;
  }
  showToast(`🎲 Ricerca nuova foto & riga Colonna F per ${item.titolo}...`);
  try {
    let mediaItems = _tabMediaCache.get(item.tabName);
    if (!mediaItems) {
      const txt = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(item.tabName)}`, false);
      const parsed = JSON.parse(txt || '{}');
      mediaItems = parsed.items || [];
      _tabMediaCache.set(item.tabName, mediaItems);
    }
    const validPhotos = mediaItems.filter((x) => {
      const t = String(x.tipo || 'foto').toLowerCase();
      return t !== 'video' && x.url && !String(x.url).includes('unsplash.com') && !String(x.url).match(/\.(mp4|mov|avi|mkv|webm)(\?|$)/i);
    });
    if (!validPhotos.length) {
      showToast('⚠️ Nessuna altra foto trovata per questo immobile.');
      return;
    }
    const pool = validPhotos.length > 1 ? validPhotos.filter((p) => p.url !== item.pic) : validPhotos;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || validPhotos[0];
    item.pic = chosen.url;
    item.imgObj = null;
    item.stanza = chosen.stanza || item.stanza || 'Ambiente';
    item.rowIndex = chosen.rowIndex || '';
    item.totFoto = validPhotos.length;
    if (chosen.testo && String(chosen.testo).trim()) {
      item.colonnaF = forzaBrandingChiusura(normalizzaMetriQuadri(String(chosen.testo).trim()));
    }
    delete item._cachedVideo;
    delete item.extraImgs;
    delete item._extraImgsLoaded;
    const loaded = await loadFotoImmagineGarantita(item.pic, item.tabName);
    if (loaded?.img) {
      item.imgObj = loaded.img;
      item.pic = loaded.url || item.pic;
    }
    renderGrafiche0840Cards(items);
    if (['scheda_diagonale', 'investimento_navy_gold', 'tempocasa_multiphoto', 'collage_5foto_editorial'].includes(getResolvedStyleKey(idx))) {
      caricaFotoExtraPerSchedaDiagonale(item, idx);
    }
    salvaUltimeFotoMostrateGrafiche(items);
    showToast(`✅ Nuova foto estratta (${item.stanza} — riga ${item.rowIndex || '-'})!`);
  } catch (err) {
    showToast(`⚠️ Errore cambio foto: ${err.message}`);
  }
}

function renderGrafiche0840Cards(items) {
  const grid = $('#grafiche0840Grid');
  if (!grid) return;
  state.grafiche0840Items = items;
  state.grafiche0840Count = items.length;
  aggiornaGlobalKpiStrip();

  const palToday = getPaletteGiornoCorrente(0);
  const stUnifiedKey = getResolvedStyleKey(0);
  const stUnifiedObj = STILI_BOT_10.find((s) => s.id === stUnifiedKey);
  if ($('#grafichePaletteLabel')) {
    $('#grafichePaletteLabel').textContent = `🎨 Grafica Unica (${items.length} immobili): ${stUnifiedObj?.label || stUnifiedKey} • ${palToday.name}`;
  }

  if (!items.length) {
    grid.innerHTML = '<div class="card muted" style="grid-column:1/-1;text-align:center;">Nessun annuncio con foto disponibile al momento. Controlla la connessione e premi 🔄 Aggiorna oppure carica una foto dal telefono qui sopra.</div>';
    return;
  }

  grid.innerHTML = items.map((it, idx) => {
    const stKey = getResolvedStyleKey(idx);
    const stLabel = STILI_BOT_10.find((s) => s.id === stKey)?.label || stKey;
    const music = getGraficaMusicChoice(idx);
    const rowBadge = it.rowIndex ? `Riga ${it.rowIndex}/${it.totFoto || 1}` : (it.totFoto ? `${it.totFoto} foto` : 'Live');
    return `
      <div class="grafica-card">
        <canvas id="grafica-cvs-${idx}"></canvas>
        <div class="grafica-card-body">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; flex-wrap:wrap;">
            <span class="grafica-style-pill">${escapeHtml(stLabel)} • ${escapeHtml(music.label)}</span>
          </div>
          <strong style="font-size:13.5px; color:#0f172a;">${escapeHtml(normalizzaMetriQuadri(it.titolo))}</strong>
          <span class="muted">${escapeHtml(it.prezzo)} • ${escapeHtml(normalizzaMetriQuadriStr(it.mq))}</span>
          <span style="font-size:11.5px; color:#047857; font-weight:700;">📸 ${escapeHtml(it.stanza || 'Ambiente Principale')} • ${escapeHtml(rowBadge)}</span>
          <button type="button" class="btn-story-music" data-graf-play="${idx}">🎵 Prova Storia con Musica</button>
          <div class="graf-stories-row">
            <button type="button" class="btn-story-social btn-story-fb" data-graf-story="facebook_stories" data-graf-idx="${idx}">📘 Storia FB</button>
            <button type="button" class="btn-story-social btn-story-ig" data-graf-story="instagram_stories" data-graf-idx="${idx}">📸 Storia IG</button>
            <button type="button" class="btn-story-social btn-story-wa" data-graf-story="whatsapp" data-graf-idx="${idx}">💬 Stato WA</button>
            <button type="button" class="btn-story-social btn-story-tt" data-graf-story="tiktok" data-graf-idx="${idx}">🎵 TikTok</button>
          </div>
          <div class="row-actions" style="margin-top:6px;">
            <button type="button" class="btn btn-emerald btn-sm" data-graf-pub-now="${idx}" style="flex:1.4;font-weight:900;">📤 Invia</button>
            <button type="button" class="btn-bot-channels" data-graf-bot="${idx}" style="flex:1.3;">🤖 Canali</button>
            ${it.tabName ? `<button type="button" class="btn btn-outline btn-sm" data-graf-reroll="${idx}" style="flex:0.9;">🎲 Foto</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" data-graf-dlvid="${idx}" style="flex:0.8;">🎬</button>
            <button type="button" class="btn btn-outline btn-sm" data-graf-dl="${idx}" style="flex:0.7;">🖼️</button>
          </div>
          ${it.tabName ? `<div style="margin-top:6px;"><button type="button" class="btn btn-outline btn-sm" data-graf-del-imm="${idx}" style="width:100%;border-color:#dc2626;color:#dc2626;background:rgba(220,38,38,0.06);font-weight:800;">🗑️ Elimina da Sheet &amp; Galleria</button></div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  items.forEach((it, idx) => {
    const cvs = $(`#grafica-cvs-${idx}`);
    const stKey = getResolvedStyleKey(idx);
    const pal = getPaletteGiornoCorrente(idx);
    disegnaGraficaSocialCanvas(cvs, it, stKey, pal, it.imgObj || null, 1.0);
    if (['scheda_diagonale', 'investimento_navy_gold', 'tempocasa_multiphoto', 'collage_5foto_editorial'].includes(stKey) && it.tabName && !it._extraImgsLoaded) {
      caricaFotoExtraPerSchedaDiagonale(it, idx);
    }
  });

  grid.querySelectorAll('[data-graf-play]').forEach((b) => {
    b.onclick = () => toggleGraficaMusicPreview(Number(b.dataset.grafPlay));
  });
  grid.querySelectorAll('[data-graf-story]').forEach((b) => {
    b.onclick = () => condividiGraficaSuStoriaApp(Number(b.dataset.grafIdx), b.dataset.grafStory);
  });
  grid.querySelectorAll('[data-graf-pub-now]').forEach((b) => {
    b.onclick = () => pubblicaSingolaGraficaInviaOra(Number(b.dataset.grafPubNow), b);
  });
  grid.querySelectorAll('[data-graf-bot]').forEach((b) => {
    b.onclick = () => inviaGraficaBotCanali(Number(b.dataset.grafBot), false);
  });
  grid.querySelectorAll('[data-graf-reroll]').forEach((b) => {
    b.onclick = () => rerollSingolaFotoCard(Number(b.dataset.grafReroll));
  });
  grid.querySelectorAll('[data-graf-dlvid]').forEach((b) => {
    b.onclick = async () => {
      const idx = Number(b.dataset.grafDlvid);
      try {
        const vid = await generaVideoStoriaConMusicaBlob(idx, 10);
        const a = document.createElement('a');
        a.href = vid.dataUrl;
        a.download = `storia_giancani_musica_${idx + 1}.${vid.ext}`;
        a.click();
        showToast('🎬 Video Storia con Musica scaricato!');
      } catch (err) {
        showToast(`⚠️ Errore video: ${err.message}`);
      }
    };
  });
  grid.querySelectorAll('[data-graf-dl]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.grafDl);
      const cvs = $(`#grafica-cvs-${idx}`);
      if (!cvs) return;
      const a = document.createElement('a');
      a.href = cvs.toDataURL('image/png');
      a.download = `grafica_giancani_${idx + 1}.png`;
      a.click();
      showToast('🖼️ Grafica 9:16 HD scaricata!');
    };
  });
  grid.querySelectorAll('[data-graf-del-imm]').forEach((b) => {
    b.onclick = () => eliminaImmobileDaGrafiche0840(Number(b.dataset.grafDelImm), b);
  });
}

async function eliminaImmobileDaGrafiche0840(idx, btn) {
  const list = Array.isArray(state.grafiche0840Items) ? state.grafiche0840Items : [];
  const it = list[idx];
  if (!it || !it.tabName) return;
  const titolo = normalizzaMetriQuadri(it.titolo || it.tabName.replace(/_/g, ' '));
  const numFoto = Number(it.totFoto || 0);

  // 1a Finestra di OK (Prima Autorizzazione)
  const auth1 = window.confirm(
    `⚠️ AUTORIZZAZIONE 1 di 2 — ELIMINAZIONE IMMOBILE\n\n` +
    `Vuoi eliminare l'immobile:\n"${titolo}" (${it.tabName})\n\nsia dal foglio Google Sheet che dalla Galleria Drive?\n\n` +
    `Premi OK per procedere alla seconda conferma oppure Annulla per fermarti.`
  );
  if (!auth1) return;

  // 2a Finestra di OK (Seconda Autorizzazione Definitiva)
  const auth2 = window.confirm(
    `🛑 AUTORIZZAZIONE 2 di 2 — CONFERMA DEFINITIVA\n\n` +
    `Stai per eliminare DEFINITIVAMENTE "${titolo}":\n` +
    `• Foglio Google Sheet: ${it.tabName}\n` +
    `• Cartella e foto in Galleria Drive (${numFoto} foto)\n\n` +
    `Questa operazione rimuove l'immobile da Sheet e Galleria.\nPremi OK per confermare l'eliminazione definitiva.`
  );
  if (!auth2) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Eliminazione da Sheet & Galleria...';
  }
  try {
    const res = await gasPostJson({
      action: 'elimina_immobile_sheet_e_galleria',
      tabName: it.tabName
    });
    if (res && res.success) {
      _tabMediaCache.delete(it.tabName);
      state.grafiche0840Items = list.filter((x) => x && x.tabName !== it.tabName);
      if (state.sheetTab === it.tabName) state.sheetTab = '';
      renderGrafiche0840Cards(state.grafiche0840Items);
      try { await caricaListaImmobiliSheet(); } catch {}
      try { caricaCartelleDrive(); } catch {}
      showToast(`🗑️ "${titolo}" eliminato da Sheet e Galleria — Immobiliare Giancani`);
    } else {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🗑️ Elimina da Sheet & Galleria';
      }
      alert('❌ Errore eliminazione: ' + (res?.error || 'Sconosciuto') + ' — Immobiliare Giancani');
    }
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🗑️ Elimina da Sheet & Galleria';
    }
    alert('❌ Errore rete durante eliminazione: ' + (err?.message || err) + ' — Immobiliare Giancani');
  }
}

function isFoglioImmobileValido(im) {
  const tab = String(im?.tabName || im?.name || '').trim();
  const up = tab.toUpperCase();
  if (!tab) return false;
  if (up.startsWith('DIALOGHI_') || up.startsWith('POST_') || up.startsWith('STATISTICHE_') || up.startsWith('TEST_')) return false;
  if (up.includes('POSE_AVATAR') || up.includes('PUBBLICITA') || up.includes('FRASI_PRESTIGIO') || up.includes('IMPOSTAZIONI')) return false;
  if (Number(im?.totFoto || 0) <= 0) return false;
  return true;
}

async function caricaFeedXmlGraficheFallback() {
  try {
    const xmlTxt = await nativeOrWebFetchText(`https://www.immobiliaregiancani.it/feed-trovit.xml?t=${Date.now()}`, false);
    const doc = new DOMParser().parseFromString(xmlTxt, 'text/xml');
    const ads = Array.from(doc.querySelectorAll('ad'));
    const out = [];
    for (const ad of ads) {
      const getTxt = (tag) => (ad.querySelector(tag)?.textContent || '').trim();
      const pic = getTxt('picture_url');
      if (!pic) continue;
      const title = getTxt('title') || 'Immobile Esclusivo';
      const city = getTxt('city') || 'Favara';
      const priceNum = getTxt('price');
      const price = priceNum ? `€ ${Number(priceNum).toLocaleString('it-IT')}` : 'Trattativa Riservata';
      const mq = getTxt('floor_area') || '120';
      const content = getTxt('content') || `${title} a ${city} (${mq} metri quadri) — Immobiliare Giancani`;
      out.push({
        tabName: '',
        titolo: title,
        prezzo: price,
        mq: normalizzaMetriQuadriStr(mq),
        zona: city,
        colonnaF: content,
        pic
      });
    }
    return out;
  } catch {
    return [];
  }
}

const LS_BOT_ORARIO_CFG = 'GIANCANI_BOT_GRAFICHE_ORARIO_V1';
const LS_PROMO_PORTALI_CFG = 'GIANCANI_PROMO_PORTALI_REMINDER_V1';

function aggiornaBadgeThreadsApp(liveStato) {
  const isOk = !!(liveStato && liveStato.threads_ok === true);
  const msg = isOk
    ? '🧵 Threads @giancani_immobiliare: ATTIVO'
    : '🧵 Threads @giancani_immobiliare: TOKEN DA RINNOVARE (rispondi su Telegram)';
  const bg = isOk ? '#065f46' : '#7f1d1d';
  const fg = isOk ? '#6ee7b7' : '#fecaca';
  ['#badgeThreadsTokenStato', '#homeBadgeThreadsToken'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.textContent = msg;
    el.style.background = bg;
    el.style.color = fg;
  });
}

function aggiornaUiPromoPortaliReminder(cfg, liveStato = null) {
  const inpM = $('#inpPromoOrarioMattina');
  const inpS = $('#inpPromoOrarioSera');
  const chk = $('#chkPromoPortaliAttivo');
  const chkTh = $('#chkPromoPortaliThreads');
  const txtNota = $('#txtPromoPortaliNota');
  const lbl = $('#lblPromoPortaliStato');
  const homeSum = $('#homePromoPortaliSummary');
  const homeNota = $('#homePromoPortaliNotaPreview');

  const m = cfg?.orario_mattina || '10:00';
  const s = cfg?.orario_sera || '19:00';
  const att = cfg?.attivo !== false;
  const thAtt = cfg?.pubblica_threads !== false;
  const nota = String(cfg?.nota_modifica || '').trim();

  if (inpM && !inpM.matches(':focus')) inpM.value = m;
  if (inpS && !inpS.matches(':focus')) inpS.value = s;
  if (chk) chk.checked = att;
  if (chkTh) chkTh.checked = thAtt;
  if (txtNota && !txtNota.matches(':focus')) txtNota.value = nota;

  aggiornaBadgeThreadsApp(liveStato);

  if (lbl) {
    const extra = liveStato?.ultimo_esito ? ` • Ultimo: ${liveStato.ultimo_esito}` : '';
    lbl.textContent = `${att ? '✅ Attivo' : '⏸️ Sospeso'} alle ${m} e ${s} (Storie${thAtt ? ' + Threads' : ''}) • 14 Grafiche • IT/EN/FR/DE/ES${extra}`;
  }
  if (homeSum) {
    const ult = liveStato?.ultimo_esito ? `<br><span style="color:#6ee7b7;">Ultimo invio: ${escapeHtml(liveStato.ultimo_esito)}</span>` : '';
    homeSum.innerHTML = `${att ? '✅' : '⏸️'} Pubblica 2 volte al giorno (ore <strong>${escapeHtml(m)}</strong> e <strong>${escapeHtml(s)}</strong>) nelle Storie${thAtt ? ' + <strong>Meta Threads (@giancani_immobiliare)</strong>' : ''} con le <strong>14 grafiche</strong> (incluse le 3 nuove 48 Nazioni), colori diversi, link portali, <strong>5 lingue (IT/EN/FR/DE/ES)</strong> e immobile random dallo Sheet (Colonna F).${ult}`;
  }
  if (homeNota) {
    if (nota) {
      homeNota.style.display = 'block';
      homeNota.textContent = `📝 Tuo promemoria: ${nota}`;
    } else {
      homeNota.style.display = 'none';
    }
  }
}

async function caricaPromoPortaliReminderCfg() {
  let cfg = { attivo: true, pubblica_threads: true, orario_mattina: '10:00', orario_sera: '19:00', nota_modifica: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(LS_PROMO_PORTALI_CFG) || 'null');
    if (saved && typeof saved === 'object') cfg = { ...cfg, ...saved };
  } catch {}
  aggiornaUiPromoPortaliReminder(cfg, null);

  let liveStato = null;
  try {
    const rawSt = await nativeOrWebFetchText(
      `https://raw.githubusercontent.com/giancaniimmobiliare2-droid/tv-immobiliare-giancani/main/stato_promo_portali.json?ts=${Date.now()}`,
      false
    );
    if (rawSt && rawSt.trim().startsWith('{')) liveStato = JSON.parse(rawSt);
  } catch {}
  try {
    const rawCfg = await nativeOrWebFetchText(
      `https://raw.githubusercontent.com/giancaniimmobiliare2-droid/tv-immobiliare-giancani/main/config_promo_portali.json?ts=${Date.now()}`,
      false
    );
    if (rawCfg && rawCfg.trim().startsWith('{')) {
      const rem = JSON.parse(rawCfg);
      cfg = {
        ...rem,
        ...cfg,
        orario_mattina: cfg.orario_mattina || rem.orario_mattina || '10:00',
        orario_sera: cfg.orario_sera || rem.orario_sera || '19:00',
        nota_modifica: cfg.nota_modifica || rem.nota_modifica || ''
      };
    }
  } catch {}
  aggiornaUiPromoPortaliReminder(cfg, liveStato);
}

async function salvaPromoPortaliReminderDaApp() {
  const cfg = {
    attivo: $('#chkPromoPortaliAttivo') ? $('#chkPromoPortaliAttivo').checked : true,
    pubblica_threads: $('#chkPromoPortaliThreads') ? $('#chkPromoPortaliThreads').checked : true,
    orario_mattina: $('#inpPromoOrarioMattina')?.value || '10:00',
    orario_sera: $('#inpPromoOrarioSera')?.value || '19:00',
    nota_modifica: String($('#txtPromoPortaliNota')?.value || '').trim()
  };
  const btn = $('#btnSalvaPromoPortaliCfg');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Salvataggio...'; }
  try {
    localStorage.setItem(LS_PROMO_PORTALI_CFG, JSON.stringify(cfg));
    aggiornaUiPromoPortaliReminder(cfg, null);
    await gasPostJson({
      action: 'salva_config_promo_portali',
      ...cfg
    }).catch(() => null);
    showToast(`💾 Promemoria Portali salvato (${cfg.orario_mattina} / ${cfg.orario_sera}) — Immobiliare Giancani`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '💾 Salva Orari & Promemoria'; }
  }
}

async function pubblicaPromoPortaliOraDaApp() {
  const btn = $('#btnPubblicaPromoPortaliOra');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Invio in corso...'; }
  try {
    const resCloud = await gasPostJson({
      action: 'pubblica_promo_portali_ora'
    }).catch(() => null);
    showToast(resCloud?.messaggio || '🚀 Richiesta pubblicazione Portali 48 Nazioni inviata! — Immobiliare Giancani');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🚀 Pubblica Portali Ora'; }
  }
}

async function caricaConfigOrarioBotGrafiche() {
  const inpTime = $('#inpBotOrarioAvvio');
  const chkAtt = $('#chkBotAttivoOrario');
  const lblSt = $('#lblBotOrarioStatus');
  if (!inpTime) return;
  try {
    const localCfg = JSON.parse(localStorage.getItem(LS_BOT_ORARIO_CFG) || 'null');
    if (localCfg?.ora_inizio) inpTime.value = localCfg.ora_inizio;
    if (chkAtt && localCfg?.attivo !== undefined) chkAtt.checked = !!localCfg.attivo;
  } catch {}
  try {
    const raw = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_orario_bot_grafiche&ts=${Date.now()}`, false);
    const data = JSON.parse(raw || '{}');
    if (data && data.ora_inizio) {
      inpTime.value = data.ora_inizio;
      if (chkAtt && data.attivo !== undefined) chkAtt.checked = !!data.attivo;
      localStorage.setItem(LS_BOT_ORARIO_CFG, JSON.stringify(data));
      if (lblSt) {
        lblSt.textContent = `⏰ Programmato alle ${data.ora_inizio} (${data.attivo !== false ? 'Attivo' : 'Sospeso'}) • Stile: ${data.stile || 'auto'} — 27 grafiche unificate`;
      }
    }
  } catch {}
}

async function salvaOrarioBotGraficheDaApp() {
  const oraInizio = $('#inpBotOrarioAvvio')?.value || '08:00';
  const attivo = $('#chkBotAttivoOrario') ? $('#chkBotAttivoOrario').checked : true;
  const stile = $('#selGraficheStile0840')?.value || 'auto';
  const btn = $('#btnSalvaOrarioBot');
  const lblSt = $('#lblBotOrarioStatus');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Salvataggio...'; }
  try {
    localStorage.setItem(LS_BOT_ORARIO_CFG, JSON.stringify({ ora_inizio: oraInizio, attivo, stile }));
    const res = await gasPostJson({
      action: 'salva_orario_bot_grafiche',
      ora_inizio: oraInizio,
      attivo,
      stile
    });
    const m = oraInizio.match(/^(\d{1,2}):(\d{2})$/);
    if (m && window.GiancaniNative?.scheduleDailyNovita) {
      try { window.GiancaniNative.scheduleDailyNovita(Number(m[1]), Number(m[2])); } catch {}
    }
    if (lblSt) {
      lblSt.textContent = `✅ Salvato: Avvio alle ${oraInizio} (${attivo ? 'Attivo' : 'Sospeso'}) • Stile: ${stile}`;
    }
    showToast(res?.messaggio || `⏰ Orario bot impostato alle ${oraInizio}!`);
  } catch (err) {
    showToast(`⚠️ Salvato sul dispositivo (${oraInizio}), errore sync server: ${err.message}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⏰ Imposta Orario'; }
  }
}

async function pubblicaSingolaGraficaInviaOra(idx, btn) {
  const item = (state.grafiche0840Items || [])[idx];
  if (!item) return;
  const styleKey = getResolvedStyleKey(idx);
  const origTxt = btn ? btn.textContent : '📤 Invia';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Invio...'; }
  try {
    const [resBotCanali, resCloud] = await Promise.all([
      inviaGraficaBotCanali(idx, true).catch(() => ({ tgOk: 0 })),
      gasPostJson({
        action: 'pubblica_bot_grafiche_ora',
        soloSingolaCard: true,
        stile: styleKey,
        fotoUrl: item.pic || '',
        titolo: item.titolo || '',
        stanza: item.stanza || '',
        mq: normalizzaMetriQuadriStr(item.mq || '120'),
        prezzo: item.prezzo || '',
        testoF: getCaptionGraficaColF(item)
      }).catch(() => null)
    ]);
    const stBox = $('#graficheBotStatusBanner');
    if (stBox) {
      stBox.style.display = 'block';
      stBox.innerHTML = `📤 <strong>Inviato Ora (${escapeHtml(item.titolo)}):</strong> Telegram OK (${resBotCanali?.tgOk || 0})${resCloud?.success ? ' • Social FB/Storie avviati' : ''}. — Immobiliare Giancani`;
    }
    showToast(`📤 "${item.titolo}" inviato sui canali!`);
  } catch (err) {
    showToast(`⚠️ Errore invio: ${err.message}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = origTxt; }
  }
}

async function pubblicaBotGraficheTuttoOra() {
  const btn = $('#btnInviaBotPubblicaOra');
  const stile = $('#selGraficheStile0840')?.value || getResolvedStyleKey(0) || 'auto';
  const list = state.grafiche0840Items || [];
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Avvio Bot...'; }
  try {
    const resCloud = await gasPostJson({
      action: 'pubblica_bot_grafiche_ora',
      stile,
      forzaReset: false
    }).catch(() => null);
    let tgCount = 0;
    for (let i = 0; i < Math.min(list.length, 3); i++) {
      const r = await inviaGraficaBotCanali(i, true).catch(() => ({ tgOk: 0 }));
      tgCount += Number(r?.tgOk || 0);
    }
    const stBox = $('#graficheBotStatusBanner');
    if (stBox) {
      stBox.style.display = 'block';
      stBox.innerHTML = `🚀 <strong>Invio Avviato!</strong> ${escapeHtml(resCloud?.messaggio || 'Bot Automatico in esecuzione su FB, IG, YouTube e Telegram.')} (${tgCount} invii diretti da App) — Immobiliare Giancani`;
    }
    showToast(resCloud?.messaggio || '🚀 Bot Grafiche avviato adesso!');
  } catch (err) {
    showToast(`⚠️ Errore avvio bot: ${err.message}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '📤 INVIA / PUBBLICA BOT ORA'; }
  }
}

async function caricaGraficheDelGiorno0840(force = false, bumpRoll = false) {
  const grid = $('#grafiche0840Grid');
  const progBox = $('#graficheDownloadProgress');
  const pBar = $('#graficheDownloadBar');
  const pPct = $('#graficheDownloadPct');
  const pSpeed = $('#graficheDownloadSpeed');
  const pLbl = $('#graficheDownloadStatus');
  if (!grid) return;

  stopGraficaMusicPreview();
  const selTab = $('#selGraficheImmobileFilter')?.value || 'TUTTI';

  if (!force && !bumpRoll && state.grafiche0840Items?.length && state.graficheLoadedForTab === selTab) {
    renderGrafiche0840Cards(state.grafiche0840Items);
    return;
  }

  if (bumpRoll) {
    _appOpenRandomStyleId = pickRandomStyleId(_appOpenRandomStyleId);
    try { localStorage.setItem(LS_LAST_OPEN_STYLE_KEY, _appOpenRandomStyleId); } catch {}
  }

  const seedState = getGraficheSeedState(bumpRoll, state.grafiche0840Items || []);

  if (progBox) progBox.style.display = 'block';
  if (pBar) pBar.style.width = '12%';
  if (pPct) pPct.textContent = '12%';
  if (pSpeed) pSpeed.textContent = '⚡ Connessione...';
  if (pLbl) pLbl.textContent = 'Estrazione di TUTTI gli immobili dallo Sheet con foto & riga Colonna F random...';

  const palToday = getPaletteGiornoCorrente(0);
  const stToday = STILI_BOT_10.find((s) => s.id === getResolvedStyleKey(0));
  if ($('#grafichePaletteLabel')) {
    $('#grafichePaletteLabel').textContent = `🎨 Grafica Unica di Oggi: ${stToday?.label || ''} • ${palToday.name}`;
  }

  let items = [];

  if (selTab === 'TUTTI') {
    // 1A) Endpoint veloce dedicato: legge TUTTI i fogli immobili e per ciascuno sceglie 1 foto random + descrizione della stessa riga
    try {
      const excludeJson = JSON.stringify(seedState.prevPics || {});
      const rawRandJson = await fetchTextWithSpeedMonitor(
        `${GAS_WEBAPP_URL}?action=get_grafiche_random_tutti&seed=${encodeURIComponent(seedState.seed)}&exclude=${encodeURIComponent(excludeJson)}`,
        ({ pct, speedBps, loaded }) => {
          if (pBar) pBar.style.width = `${Math.max(15, Math.min(50, pct / 2))}%`;
          if (pPct) pPct.textContent = `${Math.min(50, Math.round(pct / 2))}%`;
          if (pSpeed) pSpeed.textContent = `⚡ ${formatSpeedReadable(speedBps)}`;
          if (pLbl) pLbl.textContent = `Lettura righe random da tutti gli immobili (${formatBytesMB(loaded)})...`;
        }
      );
      const randData = JSON.parse(rawRandJson || '{}');
      const allRand = Array.isArray(randData.immobili) ? randData.immobili : [];
      if (allRand.length) {
        state.sheetImmobili = allRand;
        const selImmEl = $('#selGraficheImmobileFilter');
        if (selImmEl) {
          const prevVal = selImmEl.value || 'TUTTI';
          selImmEl.innerHTML = '<option value="TUTTI">🏠 Tutti gli Immobili Presenti in Sheet (' + allRand.length + ')</option>' +
            allRand.map((im) => `<option value="${escapeHtml(im.tabName)}">🏡 ${escapeHtml((im.nome || im.tabName).replace(/_/g, ' '))} (${im.totFoto} foto)</option>`).join('');
          if (Array.from(selImmEl.options).some((o) => o.value === prevVal)) selImmEl.value = prevVal;
        }
        items = allRand.map((im) => ({
          tabName: im.tabName,
          titolo: (im.nome || im.tabName).replace(/_/g, ' '),
          stanza: im.stanza || 'Ambiente Principale',
          rowIndex: im.rowIndex || '',
          totFoto: im.totFoto || 1,
          prezzo: im.prezzo || 'Trattativa Riservata',
          mq: im.mq || '120 metri quadri',
          zona: im.zona || (im.nome || im.tabName).replace(/_/g, ' '),
          colonnaF: im.testoColonnaF || `${(im.nome || im.tabName).replace(/_/g, ' ')} — Immobiliare Giancani`,
          pic: im.fotoUrl
        }));
      }
    } catch {}
  }

  // 1B) Filtro su singolo immobile O fallback completo su TUTTI i fogli se endpoint 1A non disponibile
  if (!items.length) {
    try {
      const rawListJson = await fetchTextWithSpeedMonitor(
        `${GAS_WEBAPP_URL}?action=get_elenco_immobili`,
        ({ pct, speedBps, loaded }) => {
          if (pBar) pBar.style.width = `${Math.max(15, Math.min(45, pct / 2))}%`;
          if (pPct) pPct.textContent = `${Math.min(45, Math.round(pct / 2))}%`;
          if (pSpeed) pSpeed.textContent = `⚡ ${formatSpeedReadable(speedBps)}`;
          if (pLbl) pLbl.textContent = `Lettura elenco completo Google Sheet (${formatBytesMB(loaded)})...`;
        }
      );
      const listData = JSON.parse(rawListJson || '{}');
      const allSheet = listData.immobili || [];
      if (allSheet.length) state.sheetImmobili = allSheet;
      const validImmobili = allSheet.filter(isFoglioImmobileValido);

      const selImmEl = $('#selGraficheImmobileFilter');
      if (selImmEl) {
        const prevVal = selImmEl.value || 'TUTTI';
        selImmEl.innerHTML = '<option value="TUTTI">🏠 Tutti gli Immobili Presenti in Sheet (' + validImmobili.length + ')</option>' +
          validImmobili.map((im) => `<option value="${escapeHtml(im.tabName)}">🏡 ${escapeHtml((im.nome || im.tabName).replace(/_/g, ' '))} (${im.totFoto} foto)</option>`).join('');
        if (Array.from(selImmEl.options).some((o) => o.value === prevVal)) selImmEl.value = prevVal;
      }

      if (selTab !== 'TUTTI') {
        const mediaTxt = await fetchTextWithSpeedMonitor(
          `${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(selTab)}`,
          ({ speedBps }) => { if (pSpeed) pSpeed.textContent = `⚡ ${formatSpeedReadable(speedBps)}`; }
        );
        const mediaData = JSON.parse(mediaTxt || '{}');
        const scheda = mediaData.scheda || {};
        const validPhotos = (mediaData.items || []).filter((x) => (x.tipo || 'foto').toLowerCase() !== 'video' && x.url && !String(x.url).includes('unsplash.com'));
        _tabMediaCache.set(selTab, mediaData.items || []);
        items = validPhotos.map((m) => ({
          tabName: selTab,
          titolo: selTab.replace(/_/g, ' ').trim(),
          stanza: m.stanza || 'Ambiente',
          rowIndex: m.rowIndex || '',
          totFoto: validPhotos.length,
          prezzo: scheda.prezzo || (m.rowValues?.[1]) || m.prezzo || 'Trattativa Riservata',
          mq: scheda.metriQuadri || (m.rowValues?.[2]) || m.mq || '120 metri quadri',
          zona: scheda.zona || (m.rowValues?.[7]) || selTab.replace(/_/g, ' '),
          colonnaF: m.testo || `${selTab.replace(/_/g, ' ')} — Immobiliare Giancani`,
          pic: m.url
        }));
      } else {
        // Fallback: elabora TUTTI gli immobili (nessun limite slice(0,10)!) scegliendo 1 foto random + descrizione della stessa riga
        const pickedAll = [];
        for (let start = 0; start < validImmobili.length; start += 4) {
          const chunk = validImmobili.slice(start, start + 4);
          const chunkRes = await Promise.all(chunk.map(async (im) => {
            try {
              let mItems = _tabMediaCache.get(im.tabName);
              let scheda = {};
              if (!mItems) {
                const mTxt = await nativeOrWebFetchText(`${GAS_WEBAPP_URL}?action=get_immobile_media&tab=${encodeURIComponent(im.tabName)}`, false);
                const mData = JSON.parse(mTxt || '{}');
                mItems = mData.items || [];
                scheda = mData.scheda || {};
                _tabMediaCache.set(im.tabName, mItems);
              }
              const validPhotos = mItems.filter((x) => (x.tipo || 'foto').toLowerCase() !== 'video' && x.url && !String(x.url).includes('unsplash.com'));
              if (!validPhotos.length) return null;
              const prevUrl = seedState.prevPics?.[im.tabName] || '';
              const pool = (prevUrl && validPhotos.length > 1) ? validPhotos.filter((p) => p.url !== prevUrl) : validPhotos;
              const pickIdx = hashStr32(`${seedState.seed}::${im.tabName}`) % pool.length;
              const chosen = pool[pickIdx] || validPhotos[0];
              return {
                tabName: im.tabName,
                titolo: (im.nome || im.tabName).replace(/_/g, ' '),
                stanza: chosen.stanza || im.primaStanza || 'Ambiente',
                rowIndex: chosen.rowIndex || '',
                totFoto: validPhotos.length,
                prezzo: (chosen.rowValues?.[1]) || scheda.prezzo || im.prezzo || 'Trattativa Riservata',
                mq: (chosen.rowValues?.[2]) || scheda.metriQuadri || im.mq || '120 metri quadri',
                zona: (chosen.rowValues?.[7]) || scheda.zona || im.zona || (im.nome || im.tabName).replace(/_/g, ' '),
                colonnaF: (chosen.testo && chosen.testo.trim()) || im.testoColonnaF || `${(im.nome || im.tabName).replace(/_/g, ' ')} — Immobiliare Giancani`,
                pic: chosen.url
              };
            } catch {
              if (!im.fotoUrl || String(im.fotoUrl).includes('unsplash.com')) return null;
              return {
                tabName: im.tabName,
                titolo: (im.nome || im.tabName).replace(/_/g, ' '),
                stanza: im.primaStanza || 'Ambiente',
                totFoto: im.totFoto || 1,
                prezzo: im.prezzo || 'Trattativa Riservata',
                mq: im.mq || '120 metri quadri',
                zona: im.zona || (im.nome || im.tabName).replace(/_/g, ' '),
                colonnaF: im.testoColonnaF || `${(im.nome || im.tabName).replace(/_/g, ' ')} — Immobiliare Giancani`,
                pic: im.fotoUrl
              };
            }
          }));
          chunkRes.filter(Boolean).forEach((x) => pickedAll.push(x));
          if (pLbl) pLbl.textContent = `Estratte foto random ${pickedAll.length}/${validImmobili.length} immobili...`;
        }
        items = pickedAll;
      }
    } catch {}
  }

  // 2) Solo se Google Sheet non è raggiungibile / completamente vuoto, usa Feed XML ufficiale
  if (selTab === 'TUTTI' && items.length === 0) {
    if (pLbl) pLbl.textContent = 'Fallback: caricamento annunci dal Feed XML ufficiale...';
    items = await caricaFeedXmlGraficheFallback();
  }

  // 3) Mostra subito le card + carica le foto reali in batch da 4 senza bloccare Android WebView
  state.graficheLoadedForTab = selTab;
  renderGrafiche0840Cards(items);
  salvaUltimeFotoMostrateGrafiche(items);

  if (items.length) {
    let loadedCount = 0;
    for (let start = 0; start < items.length; start += 4) {
      const batch = items.slice(start, start + 4);
      await Promise.allSettled(batch.map(async (it, bIdx) => {
        const idx = start + bIdx;
        try {
          const resImg = await loadFotoImmagineGarantita(it.pic, it.tabName);
          if (resImg?.img) {
            it.imgObj = resImg.img;
            it.pic = resImg.url || it.pic;
            const liveCvs = $(`#grafica-cvs-${idx}`);
            if (liveCvs) {
              disegnaGraficaSocialCanvas(liveCvs, it, getResolvedStyleKey(idx), getPaletteGiornoCorrente(idx), resImg.img, 1.0);
            }
          }
        } catch {}
        loadedCount++;
        const pct = 50 + Math.round((loadedCount / items.length) * 50);
        if (pBar) pBar.style.width = `${pct}%`;
        if (pPct) pPct.textContent = `${pct}%`;
        if (pLbl) pLbl.textContent = `Scaricate foto reali ${loadedCount}/${items.length}...`;
      }));
    }
    salvaUltimeFotoMostrateGrafiche(items);
  }

  if (pBar) pBar.style.width = '100%';
  if (pPct) pPct.textContent = '100%';
  if (pSpeed) pSpeed.textContent = '⚡ Pronto';
  if (pLbl) {
    const stName = STILI_BOT_10.find((s) => s.id === getResolvedStyleKey(0))?.label || '';
    pLbl.textContent = items.length
      ? `✅ ${items.length} immobili reali caricati! Stessa grafica (${stName}) + foto random & riga Colonna F dedicata.`
      : '⚠️ Nessun annuncio con foto trovato. Controlla la connessione e premi 🔄 Aggiorna.';
  }
}

function apriModalModificaImmobileSheet() {
  const modal = $('#modalModificaImmobileSheet');
  if (!modal) return;
  const sel = $('#modEditSheetSelect');
  if (sel) {
    sel.innerHTML = '<option value="">-- Seleziona Immobile Sheet --</option>' +
      state.sheetImmobili.map((im) => `<option value="${escapeHtml(im.tabName || im.name)}">${escapeHtml(im.nome || im.label || im.tabName)}</option>`).join('');
    if (state.activeSheetTab) sel.value = state.activeSheetTab;
  }
  const s = state.activeSheetScheda || leggiSchedaDrivePayload();
  if ($('#modEditPrezzo')) $('#modEditPrezzo').value = s.prezzo || '';
  if ($('#modEditMq')) $('#modEditMq').value = String(s.metriQuadri || '120').replace(/\s*metri quadri/gi, '').trim();
  if ($('#modEditZona')) $('#modEditZona').value = s.zona || '';
  if ($('#modEditColF')) $('#modEditColF').value = state.activeSheetItems[0]?.testo || $('#drvDescGenerale')?.value || '';
  modal.classList.add('open');
}

async function salvaModalModificaImmobileSheet() {
  const tabName = $('#modEditSheetSelect')?.value || state.activeSheetTab || $('#drvUploadFolderName')?.value.trim();
  if (!tabName) { showToast('Seleziona un immobile da aggiornare!'); return; }
  const prezzo = normalizzaPrezzoStr($('#modEditPrezzo')?.value.trim());
  const metriQuadri = normalizzaMetriQuadriStr($('#modEditMq')?.value.trim() || '120');
  const zona = $('#modEditZona')?.value.trim() || 'Favara';
  const testoF = forzaBrandingChiusura(normalizzaMetriQuadri($('#modEditColF')?.value.trim() || ''));
  const stBox = $('#modEditSheetStatus');
  if (stBox) { stBox.style.display = 'block'; stBox.textContent = '⏳ Salvataggio su Google Sheets in corso...'; }
  try {
    await gasPostJson({
      action: 'salva_dati_immobile',
      tabName,
      prezzo,
      mq: metriQuadri,
      zona,
      testoColonnaF: testoF
    });
    if (stBox) stBox.innerHTML = '✅ Dati aggiornati su Google Sheets (Colonna B, C, F, H)! — Immobiliare Giancani';
    showToast('✅ Immobile aggiornato su Google Sheets!');
    setTimeout(() => $('#modalModificaImmobileSheet')?.classList.remove('open'), 900);
  } catch (err) {
    if (stBox) stBox.textContent = `⚠️ ${err.message}`;
  }
}

// 📋 MODALE SCHEDA IMMOBILE & REGIA DARIA + MODALE REEL 9:16 + SUB 4 STORIE DRIVE
function apriModalSchedaImmobileDarIA() {
  const s = state.activeSheetScheda || leggiSchedaDrivePayload();
  if ($('#modSchedaTipo')) $('#modSchedaTipo').value = s.tipoImmobile || 'Appartamento';
  if ($('#modSchedaMq')) $('#modSchedaMq').value = String(s.metriQuadri || '120').replace(/\s*metri quadri/i, '').trim();
  if ($('#modSchedaPrezzo')) $('#modSchedaPrezzo').value = s.prezzo || '';
  if ($('#modSchedaZona')) $('#modSchedaZona').value = s.zona || 'Favara';
  if ($('#modSchedaStato')) $('#modSchedaStato').value = s.stato || 'rifinito e ristrutturato a nuovo';
  if ($('#modSchedaStatoDettaglio')) $('#modSchedaStatoDettaglio').value = s.statoDettaglio || '';
  if ($('#modSchedaNoteDaria')) $('#modSchedaNoteDaria').value = s.noteDaria || '';
  $('#modalSchedaImmobileStudio').classList.add('open');
}

async function salvaModalSchedaImmobileDarIA() {
  const nuovaScheda = {
    tipoImmobile: $('#modSchedaTipo')?.value || 'Appartamento',
    metriQuadri: normalizzaMetriQuadriStr($('#modSchedaMq')?.value || '120'),
    prezzo: normalizzaPrezzoStr($('#modSchedaPrezzo')?.value),
    zona: $('#modSchedaZona')?.value.trim() || 'Favara',
    stato: $('#modSchedaStato')?.value || 'rifinito e ristrutturato a nuovo',
    statoDettaglio: $('#modSchedaStatoDettaglio')?.value.trim() || '',
    noteDaria: normalizzaMetriQuadri($('#modSchedaNoteDaria')?.value.trim() || '')
  };
  state.activeSheetScheda = nuovaScheda;
  // Allinea anche il form di upload
  if ($('#drvTipo')) $('#drvTipo').value = nuovaScheda.tipoImmobile;
  if ($('#drvMq')) $('#drvMq').value = nuovaScheda.metriQuadri.replace(/\s*metri quadri/i, '');
  if ($('#drvPrezzo')) $('#drvPrezzo').value = nuovaScheda.prezzo;
  if ($('#drvZona')) $('#drvZona').value = nuovaScheda.zona;
  if ($('#drvStato')) $('#drvStato').value = nuovaScheda.stato;
  if ($('#drvStatoDettaglio')) $('#drvStatoDettaglio').value = nuovaScheda.statoDettaglio;
  if ($('#drvNoteDaria')) $('#drvNoteDaria').value = nuovaScheda.noteDaria;

  $('#modalSchedaImmobileStudio').classList.remove('open');
  if (state.schedaModalAction === 'upload') {
    state.schedaModalAction = null;
    _pendingUploadSchedaConfirm = true;
    avviaUploadSuDriveESheet(false);
    return;
  }
  if (state.activeSheetTab) {
    try {
      await gasPostJson({ action: 'salva_modifiche_galleria', tabName: state.activeSheetTab, datiScheda: nuovaScheda, modifiche: [] });
    } catch {}
  }
  showToast('✅ Scheda Immobile & Istruzioni Regia DarIA salvate!');
}

function apriModalGeneraReelGalleria(tabOverride = '') {
  const tab = tabOverride || state.activeSheetTab || $('#drvSheetSelect')?.value || $('#drvUploadFolderName')?.value.trim() || 'Immobile Giancani';
  if ($('#modReelImmobileNome')) $('#modReelImmobileNome').value = tab.replace(/_/g, ' ');
  const firstColF = state.activeSheetItems[0]?.testo
    || $('#drvDescGenerale')?.value.trim()
    || `Splendido ${tab.replace(/_/g, ' ')} in vendita. Ampia metratura di oltre 120 metri quadri, vani luminosi e rifiniture curate. Per info: 320 1667156 — Immobiliare Giancani`;
  if ($('#modReelTestoF')) $('#modReelTestoF').value = forzaBrandingChiusura(firstColF);
  caricaBasiMusicaliGalleriaDrive();
  if ($('#modReelStatusMsg')) $('#modReelStatusMsg').style.display = 'none';
  $('#modalGeneraReelStudio').classList.add('open');
}

async function caricaBasiMusicaliGalleriaDrive() {
  try {
    const res = await fetch(`${GAS_WEBAPP_URL}?action=get_musica`);
    const data = await res.json();
    const tracks = data.playlist || data.brani || data.tracks || [];
    state.basiMusicaliDrive = tracks;
    if ($('#badgeBasiMusicaliGal')) $('#badgeBasiMusicaliGal').textContent = `🎵 ${tracks.length} brani MP3`;
    const opts = '<option value="">Traccia Predefinita (Sicilian Sunset)</option>' +
      tracks.map((t) => `<option value="${escapeHtml(t.id || t.name || '')}">${escapeHtml(t.titolo || t.name || 'Brano Drive')}</option>`).join('');
    if ($('#selBasiMusicaliGal')) $('#selBasiMusicaliGal').innerHTML = opts;
    if ($('#modReelMusicaSelect')) $('#modReelMusicaSelect').innerHTML = opts;
  } catch {
    if ($('#badgeBasiMusicaliGal')) $('#badgeBasiMusicaliGal').textContent = '🎵 Cartella Drive MP3';
  }
}

function popolaStorieDriveGalleriaUI() {
  const selF = $('#selFraseStoriaGal');
  if (selF && !selF.options.length) {
    selF.innerHTML = '<option value="">🎲 Selezione Casuale Automatica da Colonna F</option>' +
      FRASI_PRESTIGIO_STORIE.map((f) => `<option value="${escapeHtml(f.id)}">[${escapeHtml(f.categoria)}] ${escapeHtml(f.titolo)}</option>`).join('');
    const updPreview = () => {
      const box = $('#boxAnteprimaColonnaFGal');
      if (!box) return;
      const custom = $('#inpFraseCustomStoriaGal')?.value.trim();
      if (custom) {
        box.innerHTML = `✍️ <strong>Frase Personalizzata Colonna F:</strong> "${escapeHtml(forzaBrandingChiusura(custom))}"`;
        return;
      }
      const found = FRASI_PRESTIGIO_STORIE.find((x) => x.id === selF.value) || FRASI_PRESTIGIO_STORIE[0];
      box.innerHTML = `📜 <strong>${escapeHtml(found.titolo)} (Colonna F):</strong> "${escapeHtml(found.colonnaF)}"`;
    };
    selF.onchange = updPreview;
    if ($('#inpFraseCustomStoriaGal')) $('#inpFraseCustomStoriaGal').oninput = updPreview;
    updPreview();
  }
}



export function bindGalleriaEvents() {
  // BIND CATEGORIA 3 (STUDIO GALLERIA & FOTO — SISTEMA TOTALE GENERATOR.HTML DARIA)
  $$('#insSubNav .sub-pill').forEach((b) => {
    b.onclick = () => {
      selezionaInsSubTab(b.dataset.insSub);
      if (b.dataset.insSub === 'grafiche0840') caricaGraficheDelGiorno0840(false);
    };
  });
  if ($('#btnRollGrafiche0840')) $('#btnRollGrafiche0840').onclick = () => caricaGraficheDelGiorno0840(true, true);
  if ($('#btnRefreshGrafiche0840')) $('#btnRefreshGrafiche0840').onclick = () => caricaGraficheDelGiorno0840(true, false);
  if ($('#btnSalvaOrarioBot')) $('#btnSalvaOrarioBot').onclick = salvaOrarioBotGraficheDaApp;
  if ($('#btnInviaBotPubblicaOra')) $('#btnInviaBotPubblicaOra').onclick = pubblicaBotGraficheTuttoOra;
  if ($('#btnSalvaPromoPortaliCfg')) $('#btnSalvaPromoPortaliCfg').onclick = salvaPromoPortaliReminderDaApp;
  if ($('#btnPubblicaPromoPortaliOra')) $('#btnPubblicaPromoPortaliOra').onclick = pubblicaPromoPortaliOraDaApp;
  if ($('#btnHomeOpenPromoPortaliReminder')) {
    $('#btnHomeOpenPromoPortaliReminder').onclick = () => {
      try {
        if (uiHooks.goStep) uiHooks.goStep(3);
        selezionaInsSubTab('grafiche0840');
        setTimeout(() => {
          $('#promoPortaliControlBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      } catch {}
    };
  }
  caricaConfigOrarioBotGrafiche();
  caricaPromoPortaliReminderCfg();
  if ($('#selGraficheStile0840')) $('#selGraficheStile0840').onchange = () => {
    stopGraficaMusicPreview();
    (state.grafiche0840Items || []).forEach((it) => { delete it._cachedVideo; });
    renderGrafiche0840Cards(state.grafiche0840Items || []);
  };
  if ($('#selGrafichePalette0840')) $('#selGrafichePalette0840').onchange = () => {
    stopGraficaMusicPreview();
    (state.grafiche0840Items || []).forEach((it) => { delete it._cachedVideo; });
    renderGrafiche0840Cards(state.grafiche0840Items || []);
  };
  if ($('#selGraficheImmobileFilter')) $('#selGraficheImmobileFilter').onchange = () => caricaGraficheDelGiorno0840(true);
  if ($('#selGraficheMusica0840')) $('#selGraficheMusica0840').onchange = (e) => {
    stopGraficaMusicPreview();
    if (e.target.value === 'custom_file') {
      $('#inpGraficheCustomMp3')?.click();
      return;
    }
    (state.grafiche0840Items || []).forEach((it) => { delete it._cachedVideo; });
    renderGrafiche0840Cards(state.grafiche0840Items || []);
  };
  if ($('#inpGraficheCustomMp3')) $('#inpGraficheCustomMp3').onchange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    state.graficheCustomMusicName = f.name;
    try {
      if (state.graficheCustomMusicDataUrl && state.graficheCustomMusicDataUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.graficheCustomMusicDataUrl);
      }
      state.graficheCustomMusicDataUrl = URL.createObjectURL(f);
    } catch {}
    (state.grafiche0840Items || []).forEach((it) => { delete it._cachedVideo; });
    renderGrafiche0840Cards(state.grafiche0840Items || []);
    showToast(`🎵 Base caricata: ${f.name}`);
  };
  if ($('#btnGrafichePlayMusicPreview')) $('#btnGrafichePlayMusicPreview').onclick = () => toggleGraficaMusicPreview(-1);
  if ($('#btnToggleBotChannelsCfg')) {
    $('#btnToggleBotChannelsCfg').onclick = () => {
      const box = $('#graficheBotCfgBox');
      if (!box) return;
      const show = box.style.display === 'none';
      box.style.display = show ? 'block' : 'none';
      if (show) popolaBotChannelsInputs();
    };
  }
  if ($('#btnSaveBotChannelsCfg')) {
    $('#btnSaveBotChannelsCfg').onclick = () => {
      saveBotChannelsCfg({
        tgChats: $('#inpBotTgChats')?.value.trim() || '1723292483',
        tgToken: $('#inpBotTgToken')?.value.trim() || DEFAULT_TG_BOT_TOKEN,
        waChannelUrl: $('#inpBotWaChannelUrl')?.value.trim() || '',
        waWebhook: $('#inpBotWaWebhook')?.value.trim() || ''
      });
      $('#graficheBotCfgBox').style.display = 'none';
      showToast('💾 Canali Bot Telegram & WhatsApp salvati!');
    };
  }
  if ($('#btnBotSendAllGrafiche')) {
    $('#btnBotSendAllGrafiche').onclick = async () => {
      const list = state.grafiche0840Items || [];
      if (!list.length) { showToast('Carica prima le grafiche!'); return; }
      const btn = $('#btnBotSendAllGrafiche');
      btn.disabled = true;
      let okAll = 0;
      let waCount = 0;
      for (let i = 0; i < list.length; i++) {
        const res = await inviaGraficaBotCanali(i, true);
        okAll += res.tgOk;
        if (res.waAuto) waCount++;
      }
      btn.disabled = false;
      const stBox = $('#graficheBotStatusBanner');
      if (stBox) {
        stBox.style.display = 'block';
        stBox.innerHTML = `🤖 <strong>Invio Bot Completato!</strong> Inviate <strong>${okAll}</strong> grafiche sui canali Telegram${waCount ? ` e <strong>${waCount}</strong> su WhatsApp Bot` : ' (per il Canale WhatsApp puoi toccare 🤖 Bot sulla singola card per aprire subito il canale con foto e testo)'}. — Immobiliare Giancani`;
      }
      showToast(`🤖 Bot completato: ${okAll} invii su Telegram!`);
    };
  }
  if ($('#inpQuickCustomGraficaFoto')) {
    $('#inpQuickCustomGraficaFoto').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const s = leggiSchedaDrivePayload();
        const customItem = {
          titolo: $('#drvUploadFolderName')?.value.trim() || `${s.tipoImmobile} ${s.zona}`,
          prezzo: s.prezzo || 'Trattativa Riservata',
          mq: s.metriQuadri || '120 metri quadri',
          zona: s.zona || 'Favara',
          colonnaF: $('#drvDescGenerale')?.value.trim() || generaTestoDescrittivoStanza(s.tipoImmobile, s),
          pic: reader.result
        };
        const current = Array.isArray(state.grafiche0840Items) ? state.grafiche0840Items : [];
        current.unshift(customItem);
        renderGrafiche0840Cards(current, getPaletteGiornoCorrente());
        showToast('🎨 Grafica Storia 9:16 creata dalla tua foto!');
      };
      reader.readAsDataURL(f);
      e.target.value = '';
    };
  }

  $('#drvUploadSelectExisting').onchange = (e) => {
    if (e.target.value) {
      $('#drvUploadFolderName').value = e.target.value;
      const det = estraiTipoImmobileDaNomeCartella(e.target.value);
      if ($('#drvTipo') && TIPO_IMMOBILE_LIST.includes(det)) $('#drvTipo').value = det;
      caricaSchedaEsistentePerUpload(e.target.value);
    }
  };
  if ($('#drvMq')) {
    $('#drvMq').oninput = aggiornaBadgeMqLive;
    $('#drvMq').onblur = aggiornaBadgeMqLive;
  }
  if ($('#btnDrvOpenSchedaFull')) {
    $('#btnDrvOpenSchedaFull').onclick = () => {
      state.schedaModalAction = 'sync_form';
      apriModalSchedaImmobileDarIA();
    };
  }
  if ($('#btnDrvApplySchedaCoda')) $('#btnDrvApplySchedaCoda').onclick = applicaSchedaAllaCodaUpload;
  if ($('#btnDrvCheckEmpty')) $('#btnDrvCheckEmpty').onclick = controllaSheetECartelleVuote;
  if ($('#btnRefreshElencoXml')) $('#btnRefreshElencoXml').onclick = caricaElencoImmobiliOnlineEXml;
  if ($('#inpSearchElencoXml')) $('#inpSearchElencoXml').oninput = renderElencoImmobiliOnlineEXml;
  $$('#elencoXmlFilters [data-xml-filter]').forEach((btn) => {
    btn.onclick = () => {
      _elencoXmlFilterMode = btn.dataset.xmlFilter || 'tutti';
      $$('#elencoXmlFilters [data-xml-filter]').forEach((x) => x.classList.toggle('active', x.dataset.xmlFilter === _elencoXmlFilterMode));
      renderElencoImmobiliOnlineEXml();
    };
  });
  if ($('#btnOpenModificaImmobileSheet')) $('#btnOpenModificaImmobileSheet').onclick = apriModalModificaImmobileSheet;
  if ($('#btnOpenModificaImmobileGal')) $('#btnOpenModificaImmobileGal').onclick = apriModalModificaImmobileSheet;
  if ($('#btnCloseModEditSheet')) $('#btnCloseModEditSheet').onclick = () => $('#modalModificaImmobileSheet')?.classList.remove('open');
  if ($('#btnSaveModEditSheet')) $('#btnSaveModEditSheet').onclick = salvaModalModificaImmobileSheet;
  $('#drvUploadFolderName').oninput = (e) => {
    const det = estraiTipoImmobileDaNomeCartella(e.target.value);
    if ($('#drvTipo') && TIPO_IMMOBILE_LIST.includes(det)) $('#drvTipo').value = det;
  };
  $('#btnDrvAutoDescGen').onclick = () => {
    const scheda = leggiSchedaDrivePayload();
    $('#drvDescGenerale').value = generaTestoDescrittivoStanza(scheda.tipoImmobile, scheda, $('#drvUploadFolderName').value);
    showToast('🪄 Descrizione Colonna F generata!');
  };
  $('#btnDrvTtsDescGen').onclick = () => leggiFraseConTTS($('#drvDescGenerale').value);
  $('#drvUploadFiles').onchange = (e) => {
    const files = Array.from(e.target.files || []);
    const tipoDef = $('#drvTipo')?.value || 'Appartamento';
    const sched = leggiSchedaDrivePayload();
    const defPos = $('#drvWatermarkPos')?.value || 'centrale_semitrasparente';
    files.forEach((f) => {
      const isVid = (f.type || '').startsWith('video/');
      const is360 = !isVid && (f.name || '').toLowerCase().includes('360');
      const st = deduciStanzaOImmobile(f.name, tipoDef);
      const colF = $('#drvDescGenerale').value.trim()
        ? forzaBrandingChiusura($('#drvDescGenerale').value)
        : generaTestoDescrittivoStanza(st, sched, $('#drvUploadFolderName').value);
      state.uploadQueueFiles.push({
        file: f,
        stanza: st,
        colonnaF: colF,
        tipoMedia: isVid ? 'video' : (is360 ? '360' : 'foto'),
        noteVideo: isVid ? 'Panoramica interni ed esterni con ripresa fluida' : '',
        editorOpts: {
          brightness: 100, contrast: 100, saturation: 100, maskEnabled: false,
          logoPosition: is360 ? '360_nadir' : defPos
        }
      });
    });
    renderUploadQueueList();
    e.target.value = '';
  };
  $('#btnDrvCreateSheetOnly').onclick = creaSoloFoglioECartella;
  $('#btnDrvUploadAll').onclick = () => avviaUploadSuDriveESheet(false);
  $('#btnDrvSendToMontaggio').onclick = () => {
    if (!state.uploadQueueFiles.length) { showToast('Seleziona prima foto o video!'); return; }
    state.uploadQueueFiles.forEach((it) => { state.mediaFiles.push(it.file); state.mediaDurations.push(4); });
    const s = leggiSchedaDrivePayload();
    $('#inpZona').value = s.zona; $('#inpTipo').value = s.tipologia || s.tipoImmobile; $('#inpMq').value = parseMqNumerico(s.metriQuadri);
    if ($('#drvDescGenerale').value.trim()) $('#inpDesc').value = $('#drvDescGenerale').value.trim();
    aggiornaListaMedia();
    goStep(4);
    showToast(`🎬 ${state.uploadQueueFiles.length} file portati nella Timeline Video!`);
  };
  $('#btnDrvMatchBuyers').onclick = () => {
    const s = leggiSchedaDrivePayload();
    ponteImmobileAAcquirenti({
      titolo: $('#drvUploadFolderName').value.trim() || `${s.tipoImmobile} a ${s.zona}`,
      comune: s.zona, tipologia: s.tipoImmobile, superficie: s.metriQuadri, prezzo: s.prezzo,
      testoColonnaF: $('#drvDescGenerale').value.trim() || generaTestoDescrittivoStanza(s.tipoImmobile, s)
    });
  };
  if ($('#btnDrvUploadOpenSuno')) {
    $('#btnDrvUploadOpenSuno').onclick = () => $('#btnOpenSunoModal')?.click();
  }

  // Galleria: Filtri, Azioni Bulk, Vision AI Massiva, Scheda DarIA, Reel 9:16
  $$('#galMediaTypeFilters [data-gal-filter]').forEach((btn) => {
    btn.onclick = () => {
      state.galFilterType = btn.dataset.galFilter || 'tutti';
      $$('#galMediaTypeFilters [data-gal-filter]').forEach((x) => x.classList.toggle('active', x.dataset.galFilter === state.galFilterType));
      renderGalleriaSheetCards();
    };
  });
  if ($('#btnGalBulkVisionAI')) $('#btnGalBulkVisionAI').onclick = avviaBulkVisionAIGalleria;
  if ($('#btnGalSelectAll')) {
    $('#btnGalSelectAll').onclick = () => {
      state.activeSheetItems.forEach((it, idx) => {
        if (state.galFilterType === 'tutti' || it.tipo === state.galFilterType) state.galSelectedIndices.add(idx);
      });
      renderGalleriaSheetCards();
    };
  }
  if ($('#btnGalSelectNone')) {
    $('#btnGalSelectNone').onclick = () => {
      state.galSelectedIndices.clear();
      renderGalleriaSheetCards();
    };
  }
  if ($('#btnGalDeleteSelected')) {
    $('#btnGalDeleteSelected').onclick = () => {
      if (!state.galSelectedIndices.size) { showToast('Seleziona almeno un elemento!'); return; }
      if (!confirm(`Rimuovere ${state.galSelectedIndices.size} elementi selezionati?`)) return;
      state.activeSheetItems = state.activeSheetItems.filter((_, idx) => !state.galSelectedIndices.has(idx));
      state.galSelectedIndices.clear();
      renderGalleriaSheetCards();
      showToast('🗑️ Elementi rimossi. Clicca Salva Tutte le Modifiche per aggiornare Google Sheet.');
    };
  }
  if ($('#btnGalEditSchedaDaria')) $('#btnGalEditSchedaDaria').onclick = apriModalSchedaImmobileDarIA;
  if ($('#btnCloseSchedaStudio')) $('#btnCloseSchedaStudio').onclick = () => $('#modalSchedaImmobileStudio').classList.remove('open');
  if ($('#btnCancelSchedaStudio')) $('#btnCancelSchedaStudio').onclick = () => $('#modalSchedaImmobileStudio').classList.remove('open');
  if ($('#btnConfirmSchedaStudio')) $('#btnConfirmSchedaStudio').onclick = salvaModalSchedaImmobileDarIA;

  if ($('#btnGalOpenReelModal')) $('#btnGalOpenReelModal').onclick = () => apriModalGeneraReelGalleria();
  if ($('#btnCloseReelStudio')) $('#btnCloseReelStudio').onclick = () => $('#modalGeneraReelStudio').classList.remove('open');
  if ($('#btnGalOpenSunoModal')) $('#btnGalOpenSunoModal').onclick = () => $('#btnOpenSunoModal')?.click();
  if ($('#btnOpenReelInStudioLoc')) {
    $('#btnOpenReelInStudioLoc').onclick = () => {
      $('#modalGeneraReelStudio').classList.remove('open');
      if (state.activeSheetItems.length) importaFoglioSheetNelMontaggio();
      else goStep(4);
    };
  }
  if ($('#btnAvviaReelCloudEmail')) {
    $('#btnAvviaReelCloudEmail').onclick = async () => {
      const tabName = state.activeSheetTab || $('#modReelImmobileNome')?.value || 'Immobile';
      const testoF = forzaBrandingChiusura($('#modReelTestoF')?.value || '');
      const musicaDriveId = $('#modReelMusicaSelect')?.value || '';
      const email = $('#modReelEmailDest')?.value.trim() || 'giancaniimmobiliare@gmail.com';
      const stBox = $('#modReelStatusMsg');
      if (stBox) { stBox.style.display = 'block'; stBox.textContent = '⏳ Invio richiesta generazione Reel 9:16 a Cloud / GitHub Actions...'; }
      try {
        await gasPostJson({ action: 'genera_reel_galleria', tabName, testoF, musicaDriveId, email });
        if (stBox) stBox.innerHTML = `✅ <strong>Richiesta Reel 9:16 inviata!</strong> Riceverai l'MP4 via email su ${escapeHtml(email)} — Immobiliare Giancani`;
        showToast('🎬 Generazione Reel 9:16 avviata!');
      } catch {
        if (stBox) stBox.innerHTML = `✅ <strong>Reel pronto per lo Studio Video locale!</strong> Clicca "Apri in Studio Video" per renderizzarlo subito sul telefono.`;
      }
    };
  }

  // Cartelle Google Drive & Sync 1-Tap
  $('#btnDrvRefreshFolders').onclick = caricaCartelleDrive;
  $('#drvSearchFolder').oninput = (e) => renderGrigliaCartelleDrive(e.target.value);
  if ($('#drvSelectFolderPicker')) {
    $('#drvSelectFolderPicker').onchange = (e) => {
      const val = e.target.value;
      if (!val) return;
      const found = state.driveFolders.find((f) => f.id === val || f.name === val);
      if (found) selezionaCartellaDrive(found);
      else if ($('#drvSyncManualFolderInput')) $('#drvSyncManualFolderInput').value = val;
    };
  }
  $('#btnDrvLoadSheetMedia').onclick = () => { const tab = $('#drvSheetSelect').value; if (tab) caricaMediaFoglioSheet(tab); };
  $('#drvSheetSelect').onchange = () => { const tab = $('#drvSheetSelect').value; if (tab) caricaMediaFoglioSheet(tab); };
  $('#btnDrvSaveColF').onclick = salvaModificheColonnaFSuSheet;
  if ($('#btnDrvSaveColFBottom')) $('#btnDrvSaveColFBottom').onclick = salvaModificheColonnaFSuSheet;
  $('#btnDrvUseSheetInMontaggio').onclick = importaFoglioSheetNelMontaggio;
  $('#btnDrvSheetMatchBuyers').onclick = () => {
    const tab = state.activeSheetTab || $('#drvSheetSelect').value;
    if (!tab) return;
    ponteImmobileAAcquirenti({
      tabName: tab, titolo: tab.replace(/_/g, ' '), comune: tab.replace(/_/g, ' '),
      tipologia: estraiTipoImmobileDaNomeCartella(tab),
      superficie: state.activeSheetScheda?.metriQuadri || '120 metri quadri',
      prezzo: state.activeSheetScheda?.prezzo || 'Trattativa Riservata',
      testoColonnaF: state.activeSheetItems[0]?.testo || ''
    });
  };
  $('#btnDrvSendSheetToLive').onclick = () => {
    const tab = state.activeSheetTab || $('#drvSheetSelect').value;
    if (!tab) { showToast('Apri prima un Foglio Sheet!'); return; }
    chiamaRegiaLiveGet(`action=set_immobile_attivo&tab=${encodeURIComponent(tab)}`, `📺 "${tab}" mandato in Diretta Live!`);
  };
  $('#btnDrvSyncSelected').onclick = async () => {
    const folderInput = $('#drvSyncManualFolderInput')?.value.trim() || state.selectedFolder?.id || '';
    if (!folderInput) { showToast('Seleziona una cartella Drive o inserisci nome/ID!'); return; }
    const logoPos = $('#drvSyncLogoPos')?.value || 'centrale_semitrasparente';
    const msgBox = $('#drvSyncStatusMsg');
    if (msgBox) { msgBox.style.display = 'block'; msgBox.textContent = `⏳ Scansione cartella Drive "${folderInput}" e sincronizzazione Sheet con testi Colonna F...`; }
    showToast('⏳ Sincronizzazione Drive → Foglio Sheet...');
    try {
      const res = await gasPostJson({ action: 'sincronizza_cartella_drive', folderInput, logoPos, datiScheda: leggiSchedaDrivePayload() });
      if (res?.success) {
        if (msgBox) msgBox.innerHTML = `🎉 <strong>SINCRONIZZAZIONE COMPLETATA!</strong> Foglio: <strong>${escapeHtml(res.tabName || folderInput)}</strong> (testi Colonna F, superfici in metri quadri) — Immobiliare Giancani`;
        showToast(`✅ Sincronizzato su "${res.tabName || folderInput}"!`);
        await caricaElencoFogliSheet();
        if (res.tabName) {
          selezionaInsSubTab('galleria');
          caricaMediaFoglioSheet(res.tabName);
        }
      } else {
        if (msgBox) msgBox.textContent = `⚠️ ${res?.error || 'Errore sincronizzazione'}`;
      }
    } catch (e) {
      if (msgBox) msgBox.textContent = `❌ Errore: ${e.message}`;
      showToast('❌ Errore: ' + e.message);
    }
  };
  $('#btnDrvImportFolderToMontaggio').onclick = () => {
    if (!state.selectedFolderFiles.length) { showToast('Seleziona una cartella con foto.'); return; }
    state.selectedFolderFiles.forEach((f) => {
      const url = f.url || (f.id ? `https://lh3.googleusercontent.com/d/${f.id}` : '');
      if (url) { state.mediaFiles.push({ name: f.name || 'Drive.jpg', url, tipo: 'foto', fromDrive: true }); state.mediaDurations.push(4); }
    });
    aggiornaListaMedia(); goStep(4); showToast('🎬 File cartella Drive aggiunti alla Timeline!');
  };

  // Sub 4: Storie 9:16 & Basi Musicali Drive
  if ($('#btnRefreshBasiGal')) $('#btnRefreshBasiGal').onclick = caricaBasiMusicaliGalleriaDrive;
  if ($('#btnRefreshStorieDriveGal')) $('#btnRefreshStorieDriveGal').onclick = () => { caricaBasiMusicaliGalleriaDrive(); popolaStorieDriveGalleriaUI(); showToast('🔄 Dati Storie & Frasi Colonna F aggiornati!'); };
  if ($('#btnUseFraseInStudioVideo')) {
    $('#btnUseFraseInStudioVideo').onclick = () => {
      const custom = $('#inpFraseCustomStoriaGal')?.value.trim();
      const selId = $('#selFraseStoriaGal')?.value;
      const found = FRASI_PRESTIGIO_STORIE.find((x) => x.id === selId) || FRASI_PRESTIGIO_STORIE[0];
      const fTxt = forzaBrandingChiusura(custom || found.colonnaF);
      $('#txtCanzone').value = fTxt;
      $('#txtSocial').value = fTxt;
      goStep(4);
      showToast('🎬 Frase Colonna F applicata ai Sottotitoli dello Studio Video!');
    };
  }
  if ($('#btnAvviaStoria916Drive')) {
    $('#btnAvviaStoria916Drive').onclick = async () => {
      const custom = $('#inpFraseCustomStoriaGal')?.value.trim();
      const selId = $('#selFraseStoriaGal')?.value;
      const found = FRASI_PRESTIGIO_STORIE.find((x) => x.id === selId) || FRASI_PRESTIGIO_STORIE[0];
      const fraseColF = forzaBrandingChiusura(custom || found.colonnaF);
      const stMsg = $('#storiaDriveStatusMsg');
      if (stMsg) { stMsg.style.display = 'block'; stMsg.innerHTML = `⏳ Avvio generazione Storia 9:16 con frase Colonna F:<br><em>"${escapeHtml(fraseColF)}"</em>`; }
      try {
        await gasPostJson({
          action: 'genera_storia_galleria',
          videoDrive: $('#selVideoSenzaTestoGal')?.value || '',
          fraseId: selId || '',
          customPhrase: fraseColF,
          musicaDrive: $('#selBasiMusicaliGal')?.value || ''
        });
        if (stMsg) stMsg.innerHTML = `✅ <strong>Workflow Storia 9:16 avviato!</strong> Riceverai l'MP4 via email — Immobiliare Giancani`;
      } catch {
        $('#txtCanzone').value = fraseColF;
        $('#txtSocial').value = fraseColF;
        if (stMsg) stMsg.innerHTML = `✅ <strong>Frase Colonna F caricata nello Studio Video!</strong> Passa al tab Video per esportare subito l'MP4 9:16.`;
      }
      showToast('🎬 Storia 9:16 Colonna F pronta!');
    };
  }

  // BIND MODALI GENERATOR (STANZE 6 CAT + EDITOR FOTO PRIVACY + PANORAMA 360° + BASI DRIVE)
  $('#btnCloseSmartStanze').onclick = () => $('#modalSmartStanzeCatalog').classList.remove('open');
  $('#btnClosePhotoEditor').onclick = () => $('#modalPhotoEditor').classList.remove('open');
  ['#rngEdBright', '#rngEdContrast', '#rngEdSat', '#selEdWatermarkPos', '#chkEdPrivacyMask', '#rngEdMaskX', '#rngEdMaskY', '#rngEdMaskSize', '#rngEdMaskOp'].forEach((id) => {
    const el = $(id);
    if (el) el.oninput = el.onchange = aggiornaPreviewPhotoEditor;
  });
  if ($('#btnEdAutoEnhance')) {
    $('#btnEdAutoEnhance').onclick = () => {
      $('#rngEdBright').value = 104;
      $('#rngEdContrast').value = 103;
      $('#rngEdSat').value = 102;
      aggiornaPreviewPhotoEditor();
      showToast('✨ Miglioramento Grafico Automatico Calibrato applicato!');
    };
  }
  $('#btnEdReset').onclick = () => {
    $('#rngEdBright').value = 100; $('#rngEdContrast').value = 100; $('#rngEdSat').value = 100;
    $('#chkEdPrivacyMask').checked = false; aggiornaPreviewPhotoEditor();
  };
  $('#btnEdApply').onclick = () => {
    if (state.editorQueueIdx >= 0 && state.uploadQueueFiles[state.editorQueueIdx]) {
      state.uploadQueueFiles[state.editorQueueIdx].editorOpts = { ...state.editorOpts, applyWatermark: true };
      renderUploadQueueList();
      showToast('✅ Modifiche foto, Watermark & Privacy salvate per l\'upload Drive!');
    } else if (state.editorSheetIdx >= 0 && state.activeSheetItems[state.editorSheetIdx]) {
      state.activeSheetItems[state.editorSheetIdx].logoPos = state.editorOpts.logoPosition;
      state.activeSheetItems[state.editorSheetIdx].editorOpts = { ...state.editorOpts };
      renderGalleriaSheetCards();
      showToast('✅ Impostazioni Watermark & Foto salvate sulla scheda Galleria!');
    }
    $('#modalPhotoEditor').classList.remove('open');
  };
  $('#btnEdDownload').onclick = () => {
    const cvs = $('#editorFotoCanvas');
    if (!cvs) return;
    const a = document.createElement('a'); a.href = cvs.toDataURL('image/jpeg', 0.92); a.download = 'foto_giancani_editor.jpg'; a.click();
    showToast('⬇️ Foto modificata scaricata!');
  };

  // Panorama 360° interactive drag & spin
  if ($('#btnClosePanorama360')) {
    $('#btnClosePanorama360').onclick = () => {
      state.pano360AutoSpin = false;
      cancelAnimationFrame(state.pano360Raf);
      $('#modalPanorama360').classList.remove('open');
    };
  }
  if ($('#btnPano360AutoSpin')) {
    $('#btnPano360AutoSpin').onclick = () => {
      state.pano360AutoSpin = !state.pano360AutoSpin;
      showToast(state.pano360AutoSpin ? '🔄 Rotazione automatica 360° attiva' : '⏸️ Rotazione automatica in pausa');
    };
  }
  if ($('#btnPano360Reset')) {
    $('#btnPano360Reset').onclick = () => {
      state.pano360Yaw = 0;
      state.pano360Pitch = 0;
      disegnaFramePanorama360();
    };
  }
  if ($('#pano360Canvas')) {
    const pCvs = $('#pano360Canvas');
    let pDrag = false;
    let lx = 0;
    let ly = 0;
    pCvs.addEventListener('pointerdown', (e) => {
      pDrag = true;
      state.pano360AutoSpin = false;
      lx = e.clientX;
      ly = e.clientY;
      pCvs.setPointerCapture(e.pointerId);
    });
    pCvs.addEventListener('pointermove', (e) => {
      if (!pDrag) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      state.pano360Yaw = (state.pano360Yaw - dx * 0.45) % 360;
      state.pano360Pitch = Math.max(-75, Math.min(75, state.pano360Pitch - dy * 0.35));
      disegnaFramePanorama360();
    });
    pCvs.addEventListener('pointerup', () => { pDrag = false; });
  }

  // Basi Drive modal
  const caricaBasiDrive = async () => {
    const listEl = $('#basiDriveList');
    listEl.innerHTML = '<div class="muted">⏳ Caricamento Basi Musicali da Google Drive...</div>';
    try {
      const res = await fetch(`${GAS_WEBAPP_URL}?action=get_musica`);
      const data = await res.json();
      const tracks = data.playlist || data.brani || data.tracks || [];
      listEl.innerHTML = tracks.length
        ? tracks.map((t) => `<div class="audio-track-row"><span class="track-pos-badge">🎵</span><div class="track-meta"><div class="track-name">${escapeHtml(t.titolo || t.name || 'Brano Drive')}</div><div class="track-dur">${escapeHtml(t.autore || t.size || 'Royalty-Free Drive')}</div></div><a href="${escapeHtml(t.url || '#')}" target="_blank" class="btn btn-outline btn-sm">Apri ↗</a></div>`).join('')
        : '<div class="muted">Carica i tuoi MP3 nella cartella Google Drive "02_MUSICA_IA_STORIE" con il pulsante sotto, oppure scegli dal telefono.</div>';
    } catch {
      listEl.innerHTML = '<div class="muted">Usa il pulsante "Apri Cartella Drive" qui sotto per accedere alle basi MP3 dell\'agenzia.</div>';
    }
  };
  $('#btnOpenBasiDriveModal').onclick = () => { $('#modalBasiDrive').classList.add('open'); caricaBasiDrive(); };
  $('#btnBasiDriveRefresh').onclick = caricaBasiDrive;
  $('#btnCloseBasiDrive').onclick = () => $('#modalBasiDrive').classList.remove('open');

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncBgUploadUiFromNative();
  });
  syncBgUploadUiFromNative();
}

export {
  selezionaInsSubTab, initInserzioniGeneratorUI, caricaCartelleDrive,
  caricaElencoFogliSheet, caricaMediaFoglioSheet, renderGalleriaSheetCards,
  caricaGraficheDelGiorno0840, leggiSchedaDrivePayload, renderUploadQueueList,
  avviaUploadSuDriveESheet
};
