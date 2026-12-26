import { state, uiHooks, $, $$, showToast, escapeHtml } from './app_core.js';
import { normalizzaMetriQuadriStr, forzaBrandingChiusura } from './generator_engine.js';
import {
  caricaAcquirentiCRM, salvaAcquirentiCRM,
  calcolaIncrociPerAcquirente, trovaAcquirentiCompatibiliPerImmobile,
  costruisciMessaggioPropostaAcquirente
} from './crm_venditori_acquirenti.js';

const goStep = (n) => uiHooks.goStep(n);
const aggiornaGlobalKpiStrip = () => uiHooks.aggiornaGlobalKpiStrip();
const ponteImmobileAMontaVideo = (imm) => uiHooks.ponteImmobileAMontaVideo(imm);

export function ponteImmobileAAcquirenti(imm) {
  state.acqMatchContext = imm;
  renderAcquirentiAll();
  goStep(2);
}

function renderAcquirentiAll() {
  const ctxBanner = $('#acqMatchContextBanner');
  const box = $('#acqListContainer');
  if (!box) return;

  if (state.acqMatchContext) {
    const imm = state.acqMatchContext;
    ctxBanner.style.display = 'block';
    ctxBanner.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          🎯 <strong>Incrocio Attivo per Immobile:</strong> ${escapeHtml(imm.titolo || imm.tipologia || 'Immobile')} (${escapeHtml(imm.comune || imm.zona || '')}) • ${escapeHtml(normalizzaMetriQuadriStr(imm.superficie || imm.metriQuadri))} • ${escapeHtml(imm.prezzo || '')}
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="btnClearAcqContext">✕ Mostra Tutti</button>
      </div>
    `;
    if ($('#btnClearAcqContext')) {
      $('#btnClearAcqContext').onclick = () => { state.acqMatchContext = null; renderAcquirentiAll(); };
    }
  } else {
    ctxBanner.style.display = 'none';
  }

  if (!state.acquirenti.length) {
    box.innerHTML = '<div class="card muted">Nessun acquirente registrato. Clicca "➕ Nuovo Acquirente" sopra! — Immobiliare Giancani</div>';
    return;
  }

  let listToRender = state.acquirenti.map((acq) => {
    const incroci = calcolaIncrociPerAcquirente(acq, {
      cacciatori: state.cacciatoriList,
      sheetImmobili: state.sheetImmobili,
      archivio: state.archivio
    });
    let ctxScore = 0;
    if (state.acqMatchContext) {
      const mCtx = trovaAcquirentiCompatibiliPerImmobile(state.acqMatchContext, [acq]);
      ctxScore = mCtx.length ? mCtx[0].score : 0;
    }
    return { acq, incroci, ctxScore };
  });

  if (state.acqMatchContext) {
    listToRender.sort((a, b) => b.ctxScore - a.ctxScore);
  }

  box.innerHTML = listToRender.map(({ acq, incroci, ctxScore }) => {
    const budgetTxt = Number(acq.budgetMax) > 0 ? `${Number(acq.budgetMax).toLocaleString('it-IT')} €` : 'Qualsiasi';
    const matchesHtml = incroci.slice(0, 4).map((m, mi) => `
      <div class="match-row">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
          <strong style="font-size:12.5px; color:#0f172a;">${escapeHtml(m.badgeFonte)} • ${escapeHtml(m.titolo)}</strong>
          <span class="score-pill">${m.score}% Compatibile</span>
        </div>
        <div style="font-size:11.5px; color:#b45309; font-weight:700; margin-top:3px;">
          📍 ${escapeHtml(m.comune)} • 📐 ${escapeHtml(m.superficie)} • 💰 ${escapeHtml(m.prezzo)}
        </div>
        <div class="muted" style="margin-top:3px;">${escapeHtml((m.testoColonnaF || '').slice(0, 120))}...</div>
        <div class="row-actions" style="margin-top:6px;">
          <button type="button" class="btn btn-emerald btn-sm" style="flex:2;" data-acq-wa="${escapeHtml(acq.id)}" data-match-idx="${mi}">📲 Invia Proposta WhatsApp</button>
          <button type="button" class="btn btn-cyan btn-sm" style="flex:1;" data-acq-vid="${escapeHtml(acq.id)}" data-match-idx="${mi}">🎬 Video</button>
          <button type="button" class="btn btn-outline btn-sm" data-acq-tts="${escapeHtml(acq.id)}" data-match-idx="${mi}">🔊</button>
        </div>
      </div>
    `).join('');

    const ctxWaBtn = (state.acqMatchContext && ctxScore >= 40)
      ? `<button type="button" class="btn btn-emerald" style="margin-top:8px;" data-acq-ctx-wa="${escapeHtml(acq.id)}">📲 INVIA SUBITO QUESTO IMMOBILE A ${escapeHtml(acq.nome.toUpperCase())} (${ctxScore}% Match)</button>`
      : '';

    return `
      <div class="card${ctxScore >= 60 ? ' priority-card' : ''}" data-acq-card="${escapeHtml(acq.id)}" style="cursor:pointer;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <div>
            <h3 style="margin:0; color:var(--gold);">👤 ${escapeHtml(acq.nome)} ${ctxScore > 0 ? `<span class="score-pill">${ctxScore}% Match Immobile Attivo</span>` : ''}</h3>
            <div style="font-size:12px; color:var(--cyan); margin-top:3px;">
              📞 ${escapeHtml(acq.telefono || 'N/D')} • ${escapeHtml(acq.urgenza || '')}
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="btn btn-cyan btn-sm" data-acq-preview="${escapeHtml(acq.id)}">👁️ Vedi / Modifica</button>
            <button type="button" class="btn btn-outline btn-sm" data-acq-edit="${escapeHtml(acq.id)}">✏️</button>
            <button type="button" class="btn btn-danger btn-sm" data-acq-del="${escapeHtml(acq.id)}">🗑️</button>
          </div>
        </div>
        <div class="crm-meta-row" style="margin-top:8px;">
          <span class="crm-tag">📍 ${escapeHtml(acq.comune || 'Tutti')}</span>
          <span class="crm-tag">🏠 ${escapeHtml(acq.tipologia || 'Tutte')}</span>
          <span class="crm-tag">💰 Max ${escapeHtml(budgetTxt)}</span>
          <span class="crm-tag">📐 Min ${escapeHtml(acq.mqMin || 0)} metri quadri</span>
        </div>
        ${acq.note ? `<div class="muted">📝 ${escapeHtml(acq.note)}</div>` : ''}
        ${ctxWaBtn}
        <div style="margin-top:10px; font-size:11.5px; font-weight:800; color:var(--emerald);">
          ✨ ${incroci.length} Immobili Compatibili (Inserzioni + Cacciatori):
        </div>
        ${matchesHtml || '<div class="muted" style="margin-top:4px;">Nessun immobile compatibile sopra soglia per i filtri attuali.</div>'}
      </div>
    `;
  }).join('');

  const openBuyerPreviewModal = (acq, incroci) => {
    const modal = $('#modalClientPreviewEdit');
    const titleEl = $('#cliPrevTitle');
    const bodyEl = $('#cliPrevBody');
    const closeBtn = $('#btnCliPrevClose');
    if (!acq || !modal || !bodyEl) return;
    if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');
    if (titleEl) titleEl.textContent = `👁️ Ciò che vede l'Acquirente: ${acq.nome}`;

    const topMatch = incroci && incroci[0] ? incroci[0] : null;
    const previewMsg = topMatch
      ? costruisciMessaggioPropostaAcquirente(acq, topMatch)
      : `Gentile ${acq.nome}, stiamo selezionando nuovi immobili a ${acq.comune || 'Agrigento'} (${acq.tipologia || 'tutte le tipologie'}) entro ${Number(acq.budgetMax || 0).toLocaleString('it-IT')} €.\n— Immobiliare Giancani`;

    const cardsHtml = (incroci || []).slice(0, 5).map((m) => `
      <div style="background:#1e293b;border:1px solid #334155;border-radius:10px;padding:8px 10px;font-size:11.5px;color:#f8fafc;">
        <div style="display:flex;justify-content:space-between;gap:6px;">
          <strong>${escapeHtml(m.titolo)}</strong>
          <span style="color:#34d399;font-weight:800;">${m.score}%</span>
        </div>
        <div style="color:#fbbf24;">📍 ${escapeHtml(m.comune)} • 📐 ${escapeHtml(m.superficie)} • 💰 ${escapeHtml(m.prezzo)}</div>
        <div style="color:#cbd5e1;margin-top:3px;">${escapeHtml((m.testoColonnaF || '').slice(0, 140))}</div>
      </div>
    `).join('');

    bodyEl.innerHTML = `
      <div style="background:#0f172a;color:#f8fafc;border-radius:14px;padding:12px;border:2px solid #10b981;">
        <span style="background:#10b981;color:#0f172a;padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:900;">👁️ ANTEPRIMA PROPOSTA CLIENTE (${incroci.length} immobili)</span>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">${cardsHtml || '<div style="font-size:11.5px;color:#94a3b8;">Nessun immobile compatibile sopra soglia.</div>'}</div>
        <label style="color:#fde68a;margin-top:10px;display:block;font-size:11.5px;">💬 Testo Proposta (modificabile prima dell'invio al cliente)</label>
        <textarea id="acqPrevWaText" style="min-height:110px;margin-top:4px;">${escapeHtml(previewMsg)}</textarea>
        <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <button type="button" id="btnAcqPrevSendWa" class="btn btn-emerald btn-sm" style="flex:1.5;">📲 Invia al Cliente su WhatsApp</button>
          <button type="button" id="btnAcqPrevCopy" class="btn btn-outline btn-sm" style="flex:1;">📋 Copia Testo</button>
        </div>
      </div>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:12px;">
        <strong style="font-size:13px;color:#0f172a;display:block;margin-bottom:8px;">✏️ Modifica Dati &amp; Ricerca Cliente</strong>
        <div class="grid-2">
          <div><label>Nome</label><input id="acqM_Nome" type="text" value="${escapeHtml(acq.nome || '')}"></div>
          <div><label>Telefono</label><input id="acqM_Tel" type="text" value="${escapeHtml(acq.telefono || '')}"></div>
          <div><label>Comune</label><input id="acqM_Com" type="text" value="${escapeHtml(acq.comune || '')}"></div>
          <div><label>Tipologia</label><input id="acqM_Tip" type="text" value="${escapeHtml(acq.tipologia || '')}"></div>
          <div><label>Budget Max €</label><input id="acqM_Bud" type="number" value="${escapeHtml(acq.budgetMax || 0)}"></div>
          <div><label>Min metri quadri</label><input id="acqM_Mq" type="number" value="${escapeHtml(acq.mqMin || 0)}"></div>
        </div>
        <label style="margin-top:6px;">📝 Note</label>
        <textarea id="acqM_Note" style="min-height:60px;">${escapeHtml(acq.note || '')}</textarea>
        <button type="button" id="btnAcqM_Save" class="btn btn-gold" style="margin-top:8px;">💾 Salva Modifiche Acquirente</button>
      </div>
    `;
    modal.classList.remove('hidden');

    $('#btnAcqPrevCopy').onclick = () => {
      const txt = $('#acqPrevWaText')?.value || '';
      navigator.clipboard?.writeText(txt).then(() => showToast('📋 Testo proposta copiato!'));
    };
    $('#btnAcqPrevSendWa').onclick = () => {
      const txt = $('#acqPrevWaText')?.value || '';
      let tel = String($('#acqM_Tel')?.value || acq.telefono || '').replace(/\D/g, '');
      if (tel.length >= 8) {
        if (!tel.startsWith('39')) tel = '39' + tel;
        window.open(`https://api.whatsapp.com/send?phone=${tel}&text=${encodeURIComponent(txt)}`, '_blank');
      } else {
        navigator.clipboard?.writeText(txt).catch(() => {});
        showToast('📋 Numero mancante: testo copiato negli appunti!');
      }
    };
    $('#btnAcqM_Save').onclick = () => {
      acq.nome = $('#acqM_Nome')?.value.trim() || acq.nome;
      acq.telefono = $('#acqM_Tel')?.value.trim() || '';
      acq.comune = $('#acqM_Com')?.value.trim() || acq.comune;
      acq.tipologia = $('#acqM_Tip')?.value.trim() || acq.tipologia;
      acq.budgetMax = Number($('#acqM_Bud')?.value || 0);
      acq.mqMin = Number($('#acqM_Mq')?.value || 0);
      acq.note = normalizzaMetriQuadriStr($('#acqM_Note')?.value.trim() || '');
      salvaAcquirentiCRM(state.acquirenti);
      renderAcquirentiAll();
      modal.classList.add('hidden');
      showToast('✅ Dati acquirente aggiornati!');
    };
  };

  // Bind events acquirenti
  listToRender.forEach(({ acq, incroci }) => {
    box.querySelectorAll(`[data-acq-card="${acq.id}"]`).forEach((cardEl) => {
      cardEl.onclick = (e) => {
        if (e.target.closest('button, a, input, select')) return;
        openBuyerPreviewModal(acq, incroci);
      };
    });
    box.querySelectorAll(`[data-acq-preview="${acq.id}"]`).forEach((b) => {
      b.onclick = () => openBuyerPreviewModal(acq, incroci);
    });
    box.querySelectorAll(`[data-acq-wa="${acq.id}"]`).forEach((b) => {
      b.onclick = () => {
        const m = incroci[Number(b.dataset.matchIdx)];
        if (!m) return;
        const msg = costruisciMessaggioPropostaAcquirente(acq, m);
        let tel = String(acq.telefono || '').replace(/\D/g, '');
        if (!tel || tel.length < 8) tel = prompt('Inserisci WhatsApp Acquirente:', '')?.replace(/\D/g, '') || '';
        if (tel.length >= 8) {
          if (!tel.startsWith('39')) tel = '39' + tel;
          window.open(`https://api.whatsapp.com/send?phone=${tel}&text=${encodeURIComponent(msg)}`, '_blank');
        } else {
          navigator.clipboard.writeText(msg).catch(() => {});
          showToast('📋 Proposta Colonna F copiata negli appunti!');
        }
      };
    });
    box.querySelectorAll(`[data-acq-vid="${acq.id}"]`).forEach((b) => {
      b.onclick = () => {
        const m = incroci[Number(b.dataset.matchIdx)];
        if (m) ponteImmobileAMontaVideo(m);
      };
    });
    box.querySelectorAll(`[data-acq-tts="${acq.id}"]`).forEach((b) => {
      b.onclick = () => {
        const m = incroci[Number(b.dataset.matchIdx)];
        if (m) leggiFraseConTTS(m.testoColonnaF || m.titolo);
      };
    });
    box.querySelectorAll(`[data-acq-ctx-wa="${acq.id}"]`).forEach((b) => {
      b.onclick = () => {
        const msg = costruisciMessaggioPropostaAcquirente(acq, state.acqMatchContext);
        let tel = String(acq.telefono || '').replace(/\D/g, '');
        if (tel.length >= 8) {
          if (!tel.startsWith('39')) tel = '39' + tel;
          window.open(`https://api.whatsapp.com/send?phone=${tel}&text=${encodeURIComponent(msg)}`, '_blank');
        } else {
          navigator.clipboard.writeText(msg).catch(() => {});
          showToast('📋 Proposta Colonna F copiata!');
        }
      };
    });
  });

  box.querySelectorAll('[data-acq-edit]').forEach((b) => {
    b.onclick = () => {
      const a = state.acquirenti.find((x) => x.id === b.dataset.acqEdit);
      if (!a) return;
      $('#acqEditId').value = a.id;
      $('#acqNome').value = a.nome || '';
      $('#acqTel').value = a.telefono || '';
      $('#acqComune').value = a.comune || 'Favara';
      $('#acqTipo').value = a.tipologia || 'Appartamento';
      $('#acqBudget').value = a.budgetMax || 140000;
      $('#acqMqMin').value = a.mqMin || 100;
      $('#acqUrgenza').value = a.urgenza || '⚡ Ricerca attiva';
      $('#acqNote').value = a.note || '';
      $('#acqFormBox').style.display = 'block';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });
  box.querySelectorAll('[data-acq-del]').forEach((b) => {
    b.onclick = () => {
      if (!confirm('Eliminare questa richiesta acquirente?')) return;
      state.acquirenti = state.acquirenti.filter((x) => x.id !== b.dataset.acqDel);
      salvaAcquirentiCRM(state.acquirenti);
      renderAcquirentiAll();
      aggiornaGlobalKpiStrip();
      showToast('🗑️ Acquirente rimosso.');
    };
  });
}



export function bindAcquirentiEvents() {
  // BIND CATEGORIA 2 (ACQUIRENTI)
  $('#btnToggleAcqForm').onclick = () => {
    $('#acqEditId').value = '';
    const f = $('#acqFormBox');
    f.style.display = f.style.display === 'none' ? 'block' : 'none';
  };
  $('#btnAcqCancel').onclick = () => { $('#acqFormBox').style.display = 'none'; };
  $('#btnAcqSave').onclick = () => {
    const nome = $('#acqNome').value.trim();
    if (!nome) { showToast('Inserisci il nome dell\'acquirente!'); return; }
    const editId = $('#acqEditId').value.trim();
    const rec = {
      id: editId || `ACQ-${Date.now()}`,
      nome,
      telefono: $('#acqTel').value.trim(),
      comune: $('#acqComune').value.trim() || 'Favara',
      tipologia: $('#acqTipo').value.trim() || 'Appartamento',
      budgetMax: parseNumeroPulito($('#acqBudget').value) || 0,
      mqMin: parseMqNumerico($('#acqMqMin').value) || 0,
      urgenza: $('#acqUrgenza').value,
      note: $('#acqNote').value.trim()
    };
    if (editId) {
      const idx = state.acquirenti.findIndex((x) => x.id === editId);
      if (idx >= 0) state.acquirenti[idx] = rec;
    } else {
      state.acquirenti.unshift(rec);
    }
    salvaAcquirentiCRM(state.acquirenti);
    $('#acqFormBox').style.display = 'none';
    renderAcquirentiAll();
    aggiornaGlobalKpiStrip();
    showToast('💾 Acquirente salvato con incroci aggiornati!');
  };


}

export { renderAcquirentiAll };
