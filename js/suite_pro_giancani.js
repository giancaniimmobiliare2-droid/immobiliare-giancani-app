/* ============================================================================
 * 🚀 SUITE PRO GIANCANI — APP AGENTE
 * #1 Follow-up Esito Visita WhatsApp (1-5)
 * #2 Allerta Scadenze (60 / 30 / 15 giorni: Incarichi, CDU, APE)
 * #4 Preventivo Spese Acquisto & Stima Comparativa PDF/WhatsApp
 * #5 Regia Tappa Percorso Vendita (sincronizzata con App Venditori)
 * #7 Storico Cartelle Analizzate (AG)
 * #8 Invio 1-Click al Geometra / Notaio / Avvocato
 * — Immobiliare Giancani
 * ============================================================================ */
(() => {
  'use strict';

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

  const esc = (s) => String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  // #2: SCADENZE AGENZIA (60 / 30 / 15 gg)
  async function loadScadenze() {
    const listEl = document.getElementById('spScadenzeList');
    const badgeHome = document.getElementById('badgeScadenzeUrgentiHome');
    if (!listEl) return;
    listEl.innerHTML = '<div class="muted" style="font-size:12px;">⏳ Verifica scadenze...</div>';
    try {
      const r = await callRpc('leggiScadenzeAgenzia', []);
      const items = Array.isArray(r?.scadenze) ? r.scadenze : [];
      const urg = items.filter((x) => x.giorniRimanenti <= 60).length;
      if (badgeHome) {
        badgeHome.textContent = String(urg);
        badgeHome.style.display = urg > 0 ? 'inline-flex' : 'none';
      }
      if (!items.length) {
        listEl.innerHTML = '<div class="muted" style="font-size:12px;">Nessuna scadenza registrata. Aggiungi qui incarichi, CDU o APE.</div>';
        return;
      }
      listEl.innerHTML = items.slice(0, 30).map((s) => {
        const col = s.fascia === 'SCADUTO' ? '#b91c1c' : s.fascia === '15GG' ? '#dc2626' : s.fascia === '30GG' ? '#d97706' : s.fascia === '60GG' ? '#0284c7' : '#059669';
        const bg = s.fascia === 'SCADUTO' || s.fascia === '15GG' ? '#fef2f2' : s.fascia === '30GG' ? '#fffbeb' : '#f8fafc';
        const tag = s.giorniRimanenti < 0 ? `SCADUTO (${Math.abs(s.giorniRimanenti)}gg fa)` : `Tra ${s.giorniRimanenti} gg`;
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:${bg};border:1.5px solid ${col};border-radius:10px;padding:8px 10px;margin-bottom:6px;">`
          + `<div style="min-width:0;"><strong style="font-size:12.5px;color:#0f172a;">[${esc(s.tipo)}] ${esc(s.titolo)}</strong>`
          + `<div style="font-size:11px;color:#475569;">📅 ${esc(s.dataScadenza)}${s.note ? ' • ' + esc(s.note) : ''}</div></div>`
          + `<span style="background:${col};color:#fff;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px;white-space:nowrap;">${esc(tag)}</span></div>`;
      }).join('');
    } catch (e) {
      listEl.innerHTML = `<div class="muted" style="color:#dc2626;font-size:12px;">❌ ${esc(e.message)}</div>`;
    }
  }

  // #4: PREVENTIVO SPESE ACQUISTO & STIMA COMPARATIVA PDF
  function calcPreventivoHtml() {
    const prezzo = Number(document.getElementById('spPrevPrezzo')?.value || 0);
    const mq = Number(document.getElementById('spPrevMq')?.value || 0);
    const citta = (document.getElementById('spPrevCitta')?.value || 'Favara').trim();
    const primaCasa = document.getElementById('spPrevPrimaCasa')?.checked !== false;
    const rendita = Number(document.getElementById('spPrevRendita')?.value || 0);
    if (!prezzo || prezzo <= 0) return { html: '', text: '' };

    const euroMq = mq > 0 ? Math.round(prezzo / mq) : 0;
    const quotDefault = { san: 1380, sciacca: 1060, realmonte: 870, empedocle: 855, agrigento: 835, licata: 805, palma: 750, favara: 720, canicatti: 670, aragona: 650 };
    let mediaZona = 750;
    try {
      const saved = JSON.parse(localStorage.getItem('GIANCANI_QUOTAZIONI_ZONA_V1') || 'null');
      if (Array.isArray(saved)) {
        const hit = saved.find((q) => String(q.citta || '').toLowerCase().includes(citta.toLowerCase()) || citta.toLowerCase().includes(String(q.citta || '').toLowerCase()));
        if (hit?.prezzoMq) mediaZona = Number(hit.prezzoMq);
      }
    } catch (_) {}
    if (mediaZona === 750) {
      const k = Object.keys(quotDefault).find((x) => citta.toLowerCase().includes(x));
      if (k) mediaZona = quotDefault[k];
    }

    const baseImp = rendita > 0 ? Math.round(rendita * (primaCasa ? 115.5 : 126)) : Math.round(prezzo * 0.72);
    const imposta = Math.max(1000, Math.round(baseImp * (primaCasa ? 0.02 : 0.09)));
    const ipoCat = 100;
    const notaio = Math.round(prezzo <= 85000 ? 1900 : prezzo <= 150000 ? 2500 : 3200);
    const provvigione = prezzo < 85000 ? 2500 : Math.round(prezzo * 0.03);
    const totSpese = imposta + ipoCat + notaio + provvigione;
    const diffPct = euroMq > 0 ? Math.round(((euroMq - mediaZona) / mediaZona) * 100) : 0;

    const html = `
      <div style="background:#f8fafc;border:1.5px solid #0f766e;border-radius:12px;padding:12px;font-size:12.5px;line-height:1.5;">
        <strong style="color:#0f766e;font-size:13.5px;">📋 Stima &amp; Preventivo Spese — ${esc(citta)}</strong>
        <div>Prezzo immobile: <strong>€ ${prezzo.toLocaleString('it-IT')}</strong>${mq > 0 ? ` • <strong>${mq} metri quadri</strong> (${euroMq} €/metro quadro)` : ''}</div>
        ${mq > 0 ? `<div>Media zona (${esc(citta)}): <strong>${mediaZona} €/metro quadro</strong> (${diffPct >= 0 ? '+' : ''}${diffPct}% rispetto alla media)</div>` : ''}
        <hr style="border:none;border-top:1px solid #cbd5e1;margin:6px 0;">
        <div>• Imposta registro (${primaCasa ? 'Prima Casa 2%' : 'Seconda Casa 9%'}): <strong>€ ${imposta.toLocaleString('it-IT')}</strong></div>
        <div>• Ipotecaria &amp; Catastale fisse: <strong>€ ${ipoCat}</strong></div>
        <div>• Onorario Notaio stimato: <strong>€ ${notaio.toLocaleString('it-IT')}</strong></div>
        <div>• Mediazione Immobiliare Giancani: <strong>€ ${provvigione.toLocaleString('it-IT')}</strong></div>
        <div style="margin-top:6px;background:#ccfbf1;padding:6px 9px;border-radius:8px;font-weight:900;color:#0f766e;">
          Totale Spese Stimate: € ${totSpese.toLocaleString('it-IT')} • Totale Chiavi in Mano: € ${(prezzo + totSpese).toLocaleString('it-IT')}
        </div>
        <div style="font-size:10.5px;color:#64748b;margin-top:4px;">Stima orientativa non vincolante. Verificare sempre i conteggi definitivi con il Notaio. — Immobiliare Giancani</div>
      </div>`;

    const text = `🏡 *STIMA & PREVENTIVO SPESE — IMMOBILIARE GIANCANI*\n`
      + `📍 Zona: ${citta}\n`
      + `💶 Prezzo: € ${prezzo.toLocaleString('it-IT')}` + (mq > 0 ? ` (${mq} metri quadri • ${euroMq} €/metro quadro | media zona ${mediaZona} €/metro quadro)` : '') + `\n`
      + `• Imposta registro (${primaCasa ? 'Prima Casa' : 'Seconda Casa'}): € ${imposta.toLocaleString('it-IT')}\n`
      + `• Ipotecaria/Catastale: € ${ipoCat}\n`
      + `• Notaio stimato: € ${notaio.toLocaleString('it-IT')}\n`
      + `• Provvigione agenzia: € ${provvigione.toLocaleString('it-IT')}\n`
      + `💰 *Totale spese:* € ${totSpese.toLocaleString('it-IT')}\n`
      + `✅ *Totale chiavi in mano:* € ${(prezzo + totSpese).toLocaleString('it-IT')}\n\n`
      + `_Stima orientativa: confermare sempre i conteggi con il Notaio._\n— Immobiliare Giancani`;

    return { html, text };
  }

  // #7 & #8: STORICO CARTELLE AG + INVIO 1-CLICK PROFESSIONISTA
  async function loadStoricoAg() {
    const box = document.getElementById('agStoricoBox');
    if (!box) return;
    box.style.display = 'block';
    box.innerHTML = '<div class="muted" style="font-size:12px;">⏳ Caricamento storico cartelle da ANALISI_TECNICO_LEGALE_AG...</div>';
    try {
      const r = await callRpc('leggiStoricoAnalisiAg', []);
      const items = Array.isArray(r?.items) ? r.items : [];
      if (!items.length) {
        box.innerHTML = '<div class="muted" style="font-size:12px;">Nessuna analisi salvata nello storico.</div>';
        return;
      }
      box.innerHTML = items.map((it, idx) => {
        const msgProf = `🏛️ *PRATICA TECNICO-LEGALE — ${it.cliente} (${it.comune})*\n`
          + `🏠 Indirizzo: ${it.indirizzo || '-'}\n📐 Catasto: ${it.catasto || '-'}\n`
          + (it.cartellaUrl ? `📁 Cartella Drive: ${it.cartellaUrl}\n` : '')
          + `\n${it.report.substring(0, 1200)}\n\n— Immobiliare Giancani`;
        return `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:9px;margin-bottom:6px;font-size:12px;">`
          + `<strong>📁 ${esc(it.cliente)} — ${esc(it.comune)}</strong> <span style="color:#64748b;font-size:10.5px;">(${esc(it.dataOra)} • ${it.numFile} file)</span>`
          + `<div style="font-size:11px;color:#475569;margin:3px 0;">${esc(it.indirizzo)} • ${esc(it.catasto)}</div>`
          + `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">`
          + (it.cartellaUrl ? `<a href="${esc(it.cartellaUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="width:auto;text-decoration:none;">📁 Drive</a>` : '')
          + `<button type="button" class="btn btn-emerald btn-sm" style="width:auto;" data-sp-prof-wa="${idx}">💬 Invia a Tecnico/Notaio</button>`
          + `<button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-sp-prof-em="${idx}">✉️ Email Prof.</button>`
          + `</div></div>`;
      }).join('');
      box.querySelectorAll('[data-sp-prof-wa]').forEach((b) => {
        b.onclick = () => {
          const it = items[Number(b.dataset.spProfWa)];
          const msg = `Gentile Professionista,\ninoltro la pratica *${it.cliente} (${it.comune})* per controllo definitivo.\n📁 Cartella Drive: ${it.cartellaUrl || 'Da allegare'}\n\n${it.report.substring(0, 1200)}\n\n— Immobiliare Giancani`;
          window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
        };
      });
      box.querySelectorAll('[data-sp-prof-em]').forEach((b) => {
        b.onclick = () => {
          const it = items[Number(b.dataset.spProfEm)];
          const subj = `Pratica tecnico-legale ${it.cliente} - ${it.comune} — Immobiliare Giancani`;
          const body = `Gentile Professionista,\ninoltro la pratica per il controllo finale:\nCartella Drive: ${it.cartellaUrl || 'In allegato'}\n\n${it.report}\n\n— Immobiliare Giancani`;
          window.location.href = `mailto:?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
        };
      });
    } catch (e) {
      box.innerHTML = `<div class="muted" style="color:#dc2626;font-size:12px;">❌ ${esc(e.message)}</div>`;
    }
  }

  let wired = false;
  window.initSuiteProGiancani = function () {
    loadScadenze();
    if (wired) return;
    wired = true;

    // Salva nuova scadenza
    document.getElementById('btnSpAddScad')?.addEventListener('click', async () => {
      const tipo = document.getElementById('spScadTipo')?.value || 'INCARICO';
      const titolo = document.getElementById('spScadTitolo')?.value || '';
      const dataScadenza = document.getElementById('spScadData')?.value || '';
      const note = document.getElementById('spScadNote')?.value || '';
      const st = document.getElementById('spScadStatus');
      if (st) st.textContent = '⏳ Salvataggio...';
      try {
        const r = await callRpc('salvaScadenzaAgenzia', [{ tipo, titolo, dataScadenza, note }]);
        if (!r?.successo) throw new Error(r?.messaggio || 'Errore');
        if (st) { st.style.color = '#059669'; st.textContent = '✅ Scadenza salvata!'; }
        if (document.getElementById('spScadTitolo')) document.getElementById('spScadTitolo').value = '';
        loadScadenze();
      } catch (e) {
        if (st) { st.style.color = '#dc2626'; st.textContent = '❌ ' + e.message; }
      }
    });

    // Follow-up esito visita WhatsApp
    document.getElementById('btnSpSendEsitoWa')?.addEventListener('click', () => {
      const imm = (document.getElementById('spEsitoImmobile')?.value || '').trim() || 'Immobile visitato';
      const tel = (document.getElementById('spEsitoTel')?.value || '').replace(/\D/g, '');
      const telFull = (tel.length === 10 && !tel.startsWith('39')) ? ('39' + tel) : tel;
      const link = `${getGasUrl()}?page=esito_visita&imm=${encodeURIComponent(imm)}`;
      const msg = `Buongiorno! Grazie per aver visitato *${imm}* con noi.\nPuoi lasciarci un feedback rapido (1–5) in 10 secondi qui?\n${link}\n\n— Immobiliare Giancani`;
      window.open(telFull ? `https://wa.me/${telFull}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    });

    // Registra esito rapido a voce
    document.getElementById('btnSpSaveEsitoNow')?.addEventListener('click', async () => {
      const imm = (document.getElementById('spEsitoImmobile')?.value || '').trim();
      const lvl = Number(document.getElementById('spEsitoLivello')?.value || 3);
      const st = document.getElementById('spEsitoStatus');
      try {
        const r = await callRpc('salvaEsitoVisitaDaCliente', [{ immobile: imm, livello: lvl }]);
        if (st) { st.style.color = '#059669'; st.textContent = r?.messaggio || '✅ Salvato!'; }
      } catch (e) {
        if (st) { st.style.color = '#dc2626'; st.textContent = '❌ ' + e.message; }
      }
    });

    // Aggiorna tappa Percorso di Vendita per App Venditori (#5)
    document.getElementById('btnSpSavePercorso')?.addEventListener('click', async () => {
      const ref = (document.getElementById('spPercClienteRef')?.value || 'DEFAULT').trim();
      const step = Number(document.getElementById('spPercStep')?.value || 3);
      const nota = (document.getElementById('spPercNota')?.value || '').trim();
      const st = document.getElementById('spPercStatus');
      try {
        const r = await callRpc('salvaStatoPercorsoVendita', [{ clienteRef: ref, step, nota }]);
        if (st) { st.style.color = r?.successo ? '#059669' : '#dc2626'; st.textContent = r?.successo ? `✅ Tappa ${step}/5 inviata all'App Venditori!` : '❌ Errore'; }
      } catch (e) {
        if (st) { st.style.color = '#dc2626'; st.textContent = '❌ ' + e.message; }
      }
    });

    // Preventivo spese acquisto (#4)
    let lastPrev = { html: '', text: '' };
    document.getElementById('btnSpCalcPrev')?.addEventListener('click', () => {
      lastPrev = calcPreventivoHtml();
      const out = document.getElementById('spPrevResult');
      if (out) out.innerHTML = lastPrev.html || '<div class="muted">Inserisci un prezzo valido.</div>';
    });
    document.getElementById('btnSpWaPrev')?.addEventListener('click', () => {
      if (!lastPrev.text) lastPrev = calcPreventivoHtml();
      if (lastPrev.text) window.open(`https://wa.me/?text=${encodeURIComponent(lastPrev.text)}`, '_blank');
    });
    document.getElementById('btnSpPrintPrev')?.addEventListener('click', () => {
      if (!lastPrev.html) lastPrev = calcPreventivoHtml();
      if (!lastPrev.html) return;
      const w = window.open('', '_blank');
      if (w) {
        w.document.write(`<!DOCTYPE html><html><head><title>Stima & Preventivo — Immobiliare Giancani</title></head><body style="font-family:system-ui;padding:24px;">${lastPrev.html}<script>window.print();</script></body></html>`);
        w.document.close();
      }
    });

    // Storico Analisi AG (#7)
    document.getElementById('btnAgOpenStorico')?.addEventListener('click', loadStoricoAg);
  };

  async function loadQuarantena() {
    const box = document.getElementById('spQuarantenaList');
    if (!box) return;
    box.innerHTML = '<div class="muted" style="font-size:11.5px;">⏳ Controllo coda quarantena...</div>';
    try {
      const r = await callRpc('leggiQuarantenaUploadClienti', []);
      const items = Array.isArray(r?.items) ? r.items : [];
      if (!items.length) {
        box.innerHTML = '<div class="muted" style="font-size:11.5px;">✅ Nessun file in attesa di revisione.</div>';
        return;
      }
      box.innerHTML = items.map((it) =>
        `<div style="background:#fff;border:1px solid #f59e0b;border-radius:9px;padding:8px;margin-bottom:6px;font-size:11.5px;">`
        + `<strong>👤 ${esc(it.clienteRef)}</strong> • ${esc(it.tipoDoc)} (${it.sizeKb} KB)<br>`
        + `<span style="color:#64748b;font-size:10.5px;">${esc(it.nomeSicuro)} • ${esc(it.dataOra)}</span>`
        + `<div style="display:flex;gap:6px;margin-top:6px;">`
        + `<button type="button" class="btn btn-emerald btn-sm" style="flex:1;" data-qr-ok="${esc(it.id)}">✅ Approva</button>`
        + `<button type="button" class="btn btn-danger btn-sm" style="flex:1;" data-qr-del="${esc(it.id)}">🗑️ Elimina</button>`
        + `</div></div>`
      ).join('');
      box.querySelectorAll('[data-qr-ok]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true; b.textContent = '⏳...';
          await callRpc('aggiornaStatoQuarantenaUpload', [b.dataset.qrOk, 'APPROVA']);
          loadQuarantena();
        };
      });
      box.querySelectorAll('[data-qr-del]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true; b.textContent = '⏳...';
          await callRpc('aggiornaStatoQuarantenaUpload', [b.dataset.qrDel, 'RIFIUTA']);
          loadQuarantena();
        };
      });
    } catch (e) {
      box.innerHTML = `<div class="muted" style="color:#dc2626;font-size:11.5px;">❌ ${esc(e.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btnAgOpenStorico')?.addEventListener('click', loadStoricoAg);
    document.getElementById('btnSpLoadQuarantena')?.addEventListener('click', loadQuarantena);
    setTimeout(() => {
      callRpc('leggiScadenzeAgenzia', []).then((r) => {
        const urg = (r?.scadenze || []).filter((x) => x.giorniRimanenti <= 60).length;
        const badgeHome = document.getElementById('badgeScadenzeUrgentiHome');
        if (badgeHome) { badgeHome.textContent = String(urg); badgeHome.style.display = urg > 0 ? 'inline-flex' : 'none'; }
      }).catch(() => {});
    }, 1800);
  });
})();
